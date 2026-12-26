// @ts-check
// A report as text for a terminal: plain sentences first, the working only when asked for.

import { translator } from './i18n.js';
import { verdict } from './report.js';
import { fmtClean } from './numfmt.js';
import { byEngine } from './codegen.js';

/** @typedef {import('./report.js').Report} Report */

/**
 * @typedef {object} TextOptions
 * @property {string} [lang]     'en' | 'ko'
 * @property {boolean} [color]   ANSI colours
 * @property {boolean} [math]    show the working behind each block and finding
 * @property {boolean} [code]    show the numbers as code
 * @property {number} [width]    wrap at this many columns (default 88)
 * @property {boolean} [ascii]   plain marks instead of ✖ ⚠ ✔ (for consoles without those glyphs)
 * @property {string} [command]  how the program was called, for the hints ("npx matlens")
 */

/** How many columns a string takes: Korean, Chinese and Japanese characters are two wide. @param {string} s */
export function columns(s) {
  let w = 0;
  // eslint-disable-next-line no-control-regex
  for (const ch of s.replace(/\x1b\[[0-9;]*m/g, '')) {
    const c = /** @type {number} */ (ch.codePointAt(0));
    if (c === 0x200b || (c >= 0x300 && c <= 0x36f)) continue;
    w += (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) ? 2 : 1;
  }
  return w;
}

/**
 * Break text at spaces so that no line is wider than `width` columns.
 * @param {string} text @param {number} width
 * @returns {string[]}
 */
export function wrap(text, width) {
  /** @type {string[]} */
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      if (!line) line = word;
      else if (columns(line) + 1 + columns(word) <= width) line += ` ${word}`;
      else { out.push(line.trimEnd()); line = word; }
    }
    out.push(line.trimEnd());
  }
  return out;
}

/** @param {string} s @param {number} w */
const padEnd = (s, w) => s + ' '.repeat(Math.max(0, w - columns(s)));
/** @param {string} s @param {number} w */
const padStart = (s, w) => ' '.repeat(Math.max(0, w - columns(s))) + s;

/**
 * A matrix as aligned rows of numbers.
 * @param {{ size: 3 | 4, values: number[] }} grid
 * @returns {string[]}
 */
export function gridLines(grid) {
  const size = Math.max(...grid.values.map((x) => (Number.isFinite(x) ? Math.abs(x) : 0)), 1e-30);
  const cells = grid.values.map((x) => (Number.isFinite(x) ? fmtClean(x, 1e-12 * size, 5).replace('-', '−') : Number.isNaN(x) ? 'NaN' : x > 0 ? '∞' : '−∞'));
  const n = grid.size;
  const widths = Array.from({ length: n }, (_, c) => Math.max(...Array.from({ length: n }, (_, r) => columns(cells[r * n + c]))));
  return Array.from({ length: n }, (_, r) => `[ ${Array.from({ length: n }, (_, c) => padStart(cells[r * n + c], widths[c])).join('  ')} ]`);
}

/**
 * @param {Report} report
 * @param {TextOptions} [opts]
 * @returns {string}
 */
export function renderText(report, opts = {}) {
  const t = translator(opts.lang);
  const width = Math.max(40, opts.width || 88);
  const paint = (/** @type {string} */ code, /** @type {string} */ s) => (opts.color ? `\x1b[${code}m${s}\x1b[0m` : s);
  const bold = (/** @type {string} */ s) => paint('1', s);
  const dim = (/** @type {string} */ s) => paint('2', s);
  const LEVEL = {
    error: { mark: opts.ascii ? 'x' : '✖', color: '31' },
    warn: { mark: opts.ascii ? '!' : '⚠', color: '33' },
    ok: { mark: opts.ascii ? 'v' : '✔', color: '32' },
    info: { mark: opts.ascii ? '-' : '•', color: '36' },
  };
  /** @type {string[]} */
  const out = [];
  /** @param {string} text @param {number} indent @param {(s: string) => string} [style] */
  const para = (text, indent, style) => { for (const l of wrap(text, width - indent)) out.push(' '.repeat(indent) + (style ? style(l) : l)); };

  const v = verdict(report);
  out.push(bold(t.text(report.what)));
  out.push(paint(LEVEL[v].color, `${LEVEL[v].mark} ${t.ui(`verdict.${v}`)}`));

  const notes = report.notes.map((x) => t.text(x)).filter(Boolean);
  if (notes.length) {
    out.push('');
    for (const note of notes) { const lines = wrap(note, width - 4); lines.forEach((l, i) => out.push(dim(`${i ? '    ' : '  · '}${l}`))); }
  }

  let hiddenMath = false;
  for (const b of report.blocks) {
    if (!b.rows.length && !b.lines.length && !b.grid && !(opts.math && b.math.length)) continue;
    out.push('');
    out.push(`${bold(t.text(b.title))}${b.alternative ? dim(`  (${t.ui('other')})`) : ''}`);
    if (b.grid) for (const l of gridLines(b.grid)) out.push(`  ${l}`);
    if (b.rows.length) {
      const labels = b.rows.map((r) => t.text(r.label));
      const lw = Math.min(Math.max(...labels.map(columns)), 34);
      b.rows.forEach((r, i) => {
        const value = t.text(r.value);
        const head = `  ${padEnd(labels[i], lw)}  `;
        const room = Math.max(20, width - columns(head));
        const lines = wrap(value, room);
        const hint = r.hint ? t.text(r.hint) : '';
        // a short remark goes on the same line; a long one gets lines of its own
        const inline = hint && lines.length === 1 && columns(value) + 5 + columns(hint) <= room;
        lines.forEach((l, j) => out.push((j ? ' '.repeat(columns(head)) : head.replace(labels[i], dim(labels[i]))) + l + (inline ? dim(`   (${hint})`) : '')));
        if (hint && !inline) for (const l of wrap(hint, room)) out.push(' '.repeat(columns(head)) + dim(l));
      });
    }
    for (const line of b.lines) para(t.text(line), 2);
    if (b.math.length) {
      if (opts.math) for (const m of b.math) { const lines = wrap(t.text(m), width - 6); lines.forEach((l, i) => out.push(dim(`${i ? '      ' : '  ∵  '}${l}`))); }
      else hiddenMath = true;
    }
  }

  if (report.findings.length) {
    out.push('');
    out.push(bold(t.ui('checks')));
    for (const f of report.findings) {
      const x = t.finding(f);
      const L = LEVEL[f.level];
      const head = `${L.mark} ${t.ui(`level.${f.level}`)}`;
      const titleLines = wrap(x.title, width - 4 - columns(head) - 2);
      out.push(`  ${paint(L.color, head)}  ${bold(titleLines[0])}`);
      for (const l of titleLines.slice(1)) out.push(' '.repeat(4 + columns(head)) + bold(l));
      for (const body of x.body) para(body, 6);
      if (x.math) { if (opts.math) para(x.math, 6, dim); else hiddenMath = true; }
      for (const c of byEngine(f.code)) {
        out.push(`      ${dim(`${t.ui('fix')} · ${c.name}`)}`);
        for (const l of c.text.split('\n')) out.push(l ? `        ${paint('36', l)}` : '');
      }
    }
  }

  if (opts.code && report.code.length) {
    out.push('');
    out.push(bold(t.ui('code')));
    const groups = byEngine(report.code);
    if (groups.length > 1) para(t.ui('code.note'), 2, dim);
    for (const c of groups) {
      out.push(`  ${dim(c.name)}`);
      for (const l of c.text.split('\n')) out.push(l ? `    ${paint('36', l)}` : '');
    }
  }

  const hints = [];
  if (hiddenMath) hints.push(t.ui('hint.math'));
  if (!opts.code && report.code.length) hints.push(t.ui('hint.code'));
  if (hints.length) { out.push(''); for (const h of hints) out.push(dim(h.replaceAll('{cmd}', opts.command || 'matlens'))); }
  return `${out.join('\n')}\n`;
}
