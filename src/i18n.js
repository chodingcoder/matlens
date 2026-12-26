// @ts-check
// Turning a report's message ids into sentences, in English or Korean.

import en from './lang/en.js';
import ko from './lang/ko.js';

/** @typedef {import('./report.js').Msg} Msg */
/** @typedef {import('./report.js').Finding} Finding */
/** @typedef {import('./report.js').Report} Report */
/** @typedef {{ name: string, ui: Record<string, string>, messages: Record<string, string>, findings: Record<string, { title: string, body: string | string[], math?: string }> }} Language */

/** @type {Record<string, Language>} */
export const LANGUAGES = { en, ko };

/**
 * The language to use for a locale string such as "ko-KR" or "en_US.UTF-8".
 * @param {string | null | undefined} locale
 * @returns {'en' | 'ko'}
 */
export function pickLanguage(locale) {
  return /^ko(?![a-z])/i.test(String(locale || '').trim()) ? 'ko' : 'en';
}

const DIGIT_FINAL = { 0: 'o', 1: 'l', 2: '', 3: 'o', 4: '', 5: '', 6: 'o', 7: 'l', 8: 'l', 9: '' }; // 영 일 이 삼 사 오 육 칠 팔 구

/**
 * How a value sounds at its end when read aloud in Korean: '' (open syllable), 'l' (ends in ㄹ) or
 * 'o' (ends in another consonant). Numbers are read as numbers, "°" as 도, Latin words by their last sound.
 * @param {string} value
 * @returns {'' | 'l' | 'o'}
 */
export function koreanEnding(value) {
  const s = value.replace(/[\s)\]}"'”’.,:;!?…]+$/u, '');
  if (!s) return '';
  const ch = s[s.length - 1];
  if (ch >= '0' && ch <= '9') return /** @type {'' | 'l' | 'o'} */ (DIGIT_FINAL[/** @type {'0'} */ (ch)]);
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) { const f = (code - 0xac00) % 28; return f === 0 ? '' : f === 8 ? 'l' : 'o'; }
  if (/[a-z]/i.test(ch)) {
    let w = s.toLowerCase().replace(/[^a-z]+$/, '');
    if (/[nml]e$/.test(w)) w = w.slice(0, -1); // engine, frame, angle: the e is silent
    if (w.endsWith('l')) return 'l';
    if (/(?:m|n|ng)$/.test(w)) return 'o';
    return '';
  }
  return ''; // °(도), %(퍼센트), ∞(무한대)
}

const PARTICLES = { 을: ['을', '를'], 를: ['을', '를'], 이: ['이', '가'], 가: ['이', '가'], 은: ['은', '는'], 는: ['은', '는'], 과: ['과', '와'], 와: ['과', '와'] };

/**
 * The Korean particle that fits after a value: josa('45', '을') is '를', josa('100', '을') is '을'.
 * Forms that begin with 이 (이라서, 이고) lose it after an open syllable.
 * @param {string} value @param {string} particle
 */
export function josa(value, particle) {
  const end = koreanEnding(value);
  if (particle === '으로' || particle === '로') return end === 'o' ? '으로' : '로';
  const pair = PARTICLES[/** @type {'을'} */ (particle)];
  if (pair) return end ? pair[0] : pair[1];
  if (particle.startsWith('이') && particle.length > 1) return end ? particle : particle.slice(1);
  return particle;
}

/**
 * @typedef {object} Translator
 * @property {string} lang
 * @property {(m: Msg | string | number | null | undefined) => string} text   a message as a sentence
 * @property {(f: Finding) => { title: string, body: string[], math: string | null }} finding
 * @property {(key: string) => string} ui   fixed words of the interface
 * @property {(id: string) => boolean} has
 */

/**
 * @param {string} [lang]  'en' or 'ko'
 * @returns {Translator}
 */
export function translator(lang = 'en') {
  /** @type {{ messages: Record<string, string>, findings: Record<string, { title: string, body: string | string[], math?: string }>, ui: Record<string, string> }} */
  const L = pickLanguage(lang) === 'ko' ? ko : en;
  /** @type {typeof L} */
  const fallback = en;

  /**
   * {name} is replaced by the value; {name:을} also appends the Korean particle that fits the value.
   * @param {string} template @param {Msg['p']} p
   */
  const fill = (template, p) => template.replace(/\{(\w+)(?::([^}]+))?\}/g, (_, key, particle) => {
    const value = p && p[key] !== null && p[key] !== undefined ? text(/** @type {any} */ (p[key])) : '';
    return particle && value ? value + josa(value, particle) : value;
  });

  /** @type {Translator['text']} */
  function text(m) {
    if (m === null || m === undefined) return '';
    if (typeof m !== 'object') return String(m);
    const template = L.messages[m.id] ?? fallback.messages[m.id];
    return template === undefined ? m.id : fill(template, m.p);
  }

  /** @type {Translator['finding']} */
  function finding(f) {
    const entry = L.findings[f.id] ?? fallback.findings[f.id];
    if (!entry) return { title: f.id, body: [], math: null };
    const body = (Array.isArray(entry.body) ? entry.body : [entry.body]).map((b) => fill(b, f.p).trim()).filter(Boolean);
    return { title: fill(entry.title, f.p).trim(), body, math: entry.math ? fill(entry.math, f.p) : null };
  }

  return {
    lang: L === ko ? 'ko' : 'en',
    text,
    finding,
    ui: (key) => L.ui[key] ?? fallback.ui[key] ?? key,
    has: (id) => id in L.messages || id in L.findings,
  };
}

/**
 * Every message id and finding id a report uses. For checking that the language files are complete.
 * @param {Report} report
 * @returns {{ messages: Set<string>, findings: Set<string> }}
 */
export function idsIn(report) {
  const messages = new Set(), findings = new Set();
  /** @param {any} v */
  const walk = (v) => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (typeof v.id === 'string' && Object.keys(v).every((k) => k === 'id' || k === 'p')) messages.add(v.id);
    for (const k of Object.keys(v)) walk(v[k]);
  };
  walk(report.what); walk(report.notes);
  for (const b of report.blocks) { walk(b.title); walk(b.rows); walk(b.lines); walk(b.math); }
  for (const f of report.findings) { findings.add(f.id); walk(f.p); }
  return { messages, findings };
}

/**
 * A report with every message written out in one language: plain data, ready for JSON.
 * @param {Report} report @param {string} [lang]
 */
export function spell(report, lang = 'en') {
  const t = translator(lang);
  const verdict = report.findings.some((f) => f.level === 'error') ? 'error' : report.findings.some((f) => f.level === 'warn') ? 'warn' : 'ok';
  return {
    kind: report.kind,
    what: t.text(report.what),
    verdict,
    summary: t.ui(`verdict.${verdict}`),
    notes: report.notes.map((x) => t.text(x)).filter(Boolean),
    blocks: report.blocks.map((b) => ({
      id: b.id, title: t.text(b.title), alternative: b.alternative,
      rows: b.rows.map((r) => ({ label: t.text(r.label), value: t.text(r.value), ...(r.hint ? { hint: t.text(r.hint) } : {}) })),
      lines: b.lines.map((x) => t.text(x)), math: b.math.map((x) => t.text(x)),
      ...(b.grid ? { grid: b.grid } : {}),
    })),
    findings: report.findings.map((f) => ({ id: f.id, level: f.level, ...t.finding(f), fix: f.code })),
    code: report.code,
    data: report.data,
  };
}
