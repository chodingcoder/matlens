// @ts-check
// The matlens page. Everything is computed here, in the browser, by the same code the command uses.

import { toText, buildScene, verdict, translator, pickLanguage, engines, graphicsApis, byEngine, VERSION } from '../src/index.js';
import { createViewer } from './view3d.js';
import { EXAMPLES } from './examples.js';
import { DEFAULTS, TABS, AS_EXPLAIN, AS_CONVERT, freshState, applyExample, exampleStillLoaded, readHash as readHashInto, hashOf, compute, problemKey } from './logic.js';

/** @typedef {import('../src/report.js').Report} Report */


// ── state ──
const state = { ...freshState(), code: 'three' };
let t = translator('en');
/** @type {ReturnType<typeof createViewer> | null} */
let viewer = null;
/** @type {Report | null} */
let lastReport = null;
let renders = 0;

const stored = (/** @type {string} */ key) => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (/** @type {string} */ key, /** @type {string} */ value) => { try { localStorage.setItem(key, value); } catch { /* private mode */ } };

/**
 * A DOM element. Text always goes in as text: nothing pasted into the page is ever read as HTML.
 * @param {string} tag @param {Record<string, any> | null} [attrs] @param {...(Node | string | null | undefined | false)} children
 */
function h(tag, attrs, ...children) {
  const svg = ['svg', 'rect', 'circle', 'line', 'polygon', 'path', 'text', 'g'].includes(tag);
  const el = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.setAttribute('class', v);
    else if (k === 'value' && !svg) /** @type {any} */ (el).value = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}
const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

// ── the address after "#" carries the whole form, so a link reproduces what you see ──
function readHash() { readHashInto(state, location.hash); }
function writeHash() {
  if (state.example && !exampleStillLoaded(state)) state.example = null;
  const s = hashOf(state);
  history.replaceState(null, '', s ? `#${s}` : location.pathname + location.search);
}

// ── the form ──
/** @param {string} label @param {Node} control */
const field = (label, control) => h('label', { class: 'field' }, h('span', null, label), control);

/** @param {Record<string, string>} form @param {string} key @param {[string, string][]} options */
function select(form, key, options) {
  const el = h('select', { onchange: (/** @type {Event} */ e) => { form[key] = /** @type {HTMLSelectElement} */ (e.target).value; changed(); } },
    ...options.map(([value, text]) => h('option', { value, selected: form[key] === value }, text)));
  /** @type {HTMLSelectElement} */ (el).value = form[key];
  return el;
}
/** @param {Record<string, string>} form @param {string} key @param {{ small?: boolean, placeholder?: string, rows?: number }} [o] */
function area(form, key, o = {}) {
  return h('textarea', {
    class: o.small ? 'small' : '', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', placeholder: o.placeholder || '', rows: o.rows || null, value: form[key],
    oninput: (/** @type {Event} */ e) => { form[key] = /** @type {HTMLTextAreaElement} */ (e.target).value; changed(true); },
  });
}
/** @param {Record<string, string>} form @param {string} key @param {string} [placeholder] */
function input(form, key, placeholder) {
  return h('input', {
    type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: placeholder || '', value: form[key], class: 'mono',
    oninput: (/** @type {Event} */ e) => { form[key] = /** @type {HTMLInputElement} */ (e.target).value; changed(true); },
  });
}
/** @param {Record<string, string>} form @param {string} key @param {[string, string][]} options */
function segmented(form, key, options) {
  return h('div', { class: 'seg', role: 'group' }, ...options.map(([value, text]) => h('button', {
    type: 'button', 'aria-pressed': String(form[key] === value),
    onclick: () => { form[key] = value; renderForm(); changed(); },
  }, text)));
}
const engineOptions = () => /** @type {[string, string][]} */ ([['', t.ui('opt.unknown')], ...engines().map((e) => /** @type {[string, string]} */ ([e.id, e.name]))]);
const apiOptions = () => /** @type {[string, string][]} */ ([['', t.ui('opt.unknown')], ...graphicsApis().filter((a) => a.id !== 'unreal').map((a) => /** @type {[string, string]} */ ([a.id, a.name]))]);
const layoutOptions = () => /** @type {[string, string][]} */ ([['', t.ui('opt.auto')], ['row', t.ui('opt.layout.row')], ['column', t.ui('opt.layout.column')]]);

function renderForm() {
  const root = $('form');
  root.replaceChildren();
  root.append(h('p', { class: 'tab-about' }, t.ui(`tab.${state.tab}.about`)));
  if (state.tab === 'explain') {
    const f = state.explain;
    root.append(
      field(t.ui('input.numbers'), area(f, 'q', { placeholder: t.ui('input.placeholder') })),
      h('div', { class: 'row2' }, field(t.ui('opt.engine'), select(f, 'from', engineOptions())), field(t.ui('opt.api'), select(f, 'api', apiOptions()))),
      h('div', { class: 'row2' },
        field(t.ui('opt.as'), select(f, 'as', [['', t.ui('opt.auto')], ...AS_EXPLAIN.map((a) => /** @type {[string, string]} */ ([a, t.ui(`as.${a}`)]))])),
        field(t.ui('opt.layout'), select(f, 'layout', layoutOptions()))),
      h('details', { open: !!(f.unit || f.quat) },
        h('summary', null, t.ui('opt.more')),
        h('div', { class: 'row2 more-row' },
          field(t.ui('opt.unit'), select(f, 'unit', [['', t.ui('opt.auto')], ['deg', t.ui('opt.unit.deg')], ['rad', t.ui('opt.unit.rad')]])),
          field(t.ui('opt.quat'), select(f, 'quat', [['', t.ui('opt.auto')], ['xyzw', 'x, y, z, w'], ['wxyz', 'w, x, y, z']])))),
    );
  } else if (state.tab === 'trace') {
    const f = state.trace;
    root.append(segmented(f, 'mode', [['parts', t.ui('trace.mode.parts')], ['one', t.ui('trace.mode.one')]]));
    if (f.mode === 'one') root.append(field(t.ui('trace.mvp'), area(f, 'mvp', { small: true, placeholder: t.ui('trace.placeholder') })));
    else {
      root.append(
        field(t.ui('trace.projection'), area(f, 'projection', { small: true, placeholder: t.ui('trace.placeholder') })),
        field(t.ui('trace.view'), area(f, 'view', { small: true, placeholder: t.ui('trace.placeholder') })),
        field(t.ui('trace.model'), area(f, 'model', { small: true, placeholder: t.ui('trace.placeholder.optional') })),
      );
    }
    root.append(segmented(f, 'shape', [['point', t.ui('trace.shape.point')], ['triangle', t.ui('trace.shape.triangle')]]));
    if (f.shape === 'triangle') root.append(h('div', { class: 'row3' }, field(`${t.ui('trace.corner')} 1`, input(f, 't1', '0 0 0')), field(`${t.ui('trace.corner')} 2`, input(f, 't2', '1 0 0')), field(`${t.ui('trace.corner')} 3`, input(f, 't3', '0 1 0'))));
    else root.append(field(t.ui('trace.point'), input(f, 'point', '0 0 0')));
    root.append(
      h('div', { class: 'row2' }, field(t.ui('trace.viewport'), input(f, 'viewport', '1920x1080')), field(t.ui('opt.api'), select(f, 'api', apiOptions()))),
      h('div', { class: 'row2' }, field(t.ui('opt.engine'), select(f, 'from', engineOptions())), field(t.ui('opt.layout'), select(f, 'layout', layoutOptions()))),
    );
    if (f.shape === 'triangle') root.append(field(t.ui('trace.cull'), select(f, 'cull', [['', t.ui('trace.cull.default')], ['back', t.ui('trace.cull.back')], ['front', t.ui('trace.cull.front')], ['none', t.ui('trace.cull.none')]])));
  } else {
    const f = state.convert;
    const spaces = /** @type {[string, string][]} */ ([...engines().map((e) => /** @type {[string, string]} */ ([e.id, e.name])), ...graphicsApis().filter((a) => !engines().some((e) => e.id === a.id)).map((a) => /** @type {[string, string]} */ ([a.id, `${a.name} · ${t.ui('convert.api-only')}`]))]);
    root.append(
      field(t.ui('input.numbers'), area(f, 'q', { small: true, placeholder: t.ui('convert.placeholder') })),
      h('div', { class: 'fromto' },
        field(t.ui('convert.from'), select(f, 'from', spaces)),
        h('button', { type: 'button', class: 'ghost arrow', title: t.ui('convert.swap'), 'aria-label': t.ui('convert.swap'), onclick: () => { [f.from, f.to] = [f.to, f.from]; renderForm(); changed(); } }, '⇄'),
        field(t.ui('convert.to'), select(f, 'to', spaces))),
      h('div', { class: 'row2' },
        field(t.ui('opt.as'), select(f, 'as', [['', t.ui('opt.auto')], ...AS_CONVERT.map((a) => /** @type {[string, string]} */ ([a, t.ui(`as.${a}`)]))])),
        field(t.ui('convert.mode'), select(f, 'mode', [['front', t.ui('convert.mode.front')], ['look', t.ui('convert.mode.look')]]))),
    );
  }
  const clear = h('button', { type: 'button', class: 'ghost small-btn', onclick: () => { state[state.tab] = { ...DEFAULTS[state.tab] }; state.example = null; renderForm(); changed(); } }, t.ui('clear'));
  root.append(h('div', { class: 'form-actions' }, clear));
}

function renderChrome() {
  document.documentElement.lang = state.lang;
  document.title = t.ui('app.title');
  $('tagline').textContent = t.ui('app.tagline');
  $('lang-toggle').textContent = state.lang === 'ko' ? 'English' : '한국어';
  $('lang-toggle').setAttribute('aria-label', state.lang === 'ko' ? 'Switch to English' : '한국어로 보기');
  const dark = currentTheme() === 'dark';
  $('theme-toggle').textContent = dark ? '☀' : '☾';
  $('theme-toggle').setAttribute('aria-label', t.ui(dark ? 'theme.light' : 'theme.dark'));
  $('theme-toggle').title = t.ui(dark ? 'theme.light' : 'theme.dark');
  $('examples-title').textContent = t.ui('examples.title');
  $('examples-hint').textContent = t.ui('examples.hint');
  $('privacy').textContent = `${t.ui('foot.privacy')}  ·  matlens ${VERSION}`;
  $('cli-hint').textContent = `${t.ui('foot.cli')}  npx matlens "<${t.ui('foot.numbers')}>"`;
  const tabs = $('tabs');
  tabs.replaceChildren(...TABS.map((id) => h('button', {
    type: 'button', class: 'tab', role: 'tab', id: `tab-${id}`, 'aria-selected': String(state.tab === id),
    onclick: () => { if (state.tab === id) return; state.tab = id; state.example = null; renderChrome(); renderForm(); changed(); },
  }, t.ui(`tab.${id}`))));
  const list = $('examples');
  list.replaceChildren(...EXAMPLES.filter((e) => e.tab === state.tab).map((e) => h('button', {
    type: 'button', class: 'chip', 'data-example': e.id, 'aria-current': String(state.example === e.id),
    onclick: () => loadExample(e.id),
  }, h('b', null, e.title[state.lang]), h('span', null, e.blurb[state.lang]))));
}

/** @param {string} id */
function loadExample(id) {
  const e = EXAMPLES.find((x) => x.id === id);
  if (!e) return;
  applyExample(state, e);
  renderChrome();
  renderForm();
  changed();
  // on a narrow screen the answer sits below the form: bring it into view
  if (matchMedia('(max-width: 900px)').matches) setTimeout(() => $('result').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
}

function currentTheme() {
  return document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
}

// ── working it out ──
/** What went wrong, in the page's language where the message is a known one. @param {unknown} err */
function problemText(err) {
  const key = problemKey(err);
  return { text: key ? t.ui(key) : '', raw: err instanceof Error ? err.message : String(err) };
}

let timer = 0;
/** @param {boolean} [typing]  wait for a pause in the typing before working it out */
function changed(typing) {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    writeHash();
    // the example stays marked only while the form still holds exactly what it put there
    for (const chip of document.querySelectorAll('.chip')) chip.setAttribute('aria-current', String(/** @type {HTMLElement} */ (chip).dataset.example === state.example));
    renderResult();
  }, typing ? 140 : 0);
}

// ── the result ──
const MARK = { error: '✕', warn: '!', ok: '✓', info: 'i' };

/** @param {string} text @param {HTMLElement} button */
async function copy(text, button) {
  let done = false;
  try { await navigator.clipboard.writeText(text); done = true; } catch {
    const ta = h('textarea', { value: text, class: 'offscreen', 'aria-hidden': 'true', tabindex: '-1' });
    document.body.append(ta);
    /** @type {HTMLTextAreaElement} */ (ta).select();
    try { done = document.execCommand('copy'); } catch { done = false; }
    ta.remove();
  }
  const before = button.textContent;
  button.textContent = t.ui(done ? 'copied' : 'copy.failed');
  setTimeout(() => { button.textContent = before; }, 1400);
}

/** The code for the engine chosen on the page, or for the first engine there is code for. @param {import('../src/codegen.js').Code[]} list */
const pickCode = (list) => { const groups = byEngine(list); return groups.find((c) => c.engine === state.code) || groups[0] || null; };

/** @param {{ engine: string, name: string, text: string }} c @param {string} [title] */
function codeBlock(c, title) {
  const btn = h('button', { type: 'button', class: 'ghost small-btn', onclick: () => copy(c.text, /** @type {HTMLElement} */ (btn)) }, t.ui('copy'));
  return h('div', { class: 'code' },
    h('div', { class: 'bar' }, h('span', null, `${title ? `${title} · ` : ''}${c.name}`), btn),
    h('pre', null, h('code', null, c.text)));
}

/** @param {{ size: 3 | 4, values: number[] }} grid */
function gridTable(grid) {
  const n = grid.size;
  const fmt = (/** @type {number} */ x) => (Number.isNaN(x) ? 'NaN' : !Number.isFinite(x) ? (x > 0 ? '∞' : '−∞') : String(Number(x.toPrecision(5))).replace('-', '−'));
  return h('div', { class: 'scroll-x' }, h('table', { class: 'grid' }, ...Array.from({ length: n }, (_, r) => h('tr', null,
    ...Array.from({ length: n }, (_, c) => h('td', { class: n === 4 && c === 3 && r < 3 ? 't' : n === 4 && r === 3 ? 'w' : '' }, fmt(grid.values[r * n + c])))))));
}

/** @param {Report['blocks'][number]} b */
function blockCard(b) {
  const card = h('section', { class: `card${b.alternative ? ' alt' : ''}`, 'data-block': b.id },
    h('h3', null, t.text(b.title), b.alternative ? h('span', { class: 'badge' }, t.ui('other')) : null));
  if (b.grid) card.append(gridTable(b.grid));
  if (b.rows.length) {
    const dl = h('dl', { class: 'rows' });
    for (const r of b.rows) dl.append(h('dt', null, t.text(r.label)), h('dd', null, h('span', { class: 'value' }, t.text(r.value)), r.hint ? h('span', { class: 'hint' }, t.text(r.hint)) : null));
    card.append(dl);
  }
  if (b.lines.length) card.append(h('div', { class: 'lines' }, ...b.lines.map((l) => h('p', null, t.text(l)))));
  if (b.math.length) card.append(h('details', null, h('summary', null, t.ui('working')), h('ul', { class: 'math' }, ...b.math.map((m) => h('li', null, t.text(m))))));
  return card;
}

/** @param {Report['findings'][number]} f */
function findingCard(f) {
  const x = t.finding(f);
  const el = h('article', { class: `finding ${f.level}`, 'data-finding': f.id },
    h('h4', null, h('span', { class: 'lvl' }, t.ui(`level.${f.level}`)), x.title),
    ...x.body.map((p) => h('p', null, p)));
  if (x.math) el.append(h('details', null, h('summary', null, t.ui('working')), h('ul', { class: 'math' }, h('li', null, x.math))));
  const c = pickCode(f.code);
  if (c) el.append(codeBlock(c, t.ui('fix')));
  return el;
}

/** Where the traced points land in the picture, edges and all. @param {Report} report */
function screenMap(report) {
  const d = report.data;
  if (!d.trace || !d.viewport || !d.trace.points.length) return null;
  const vw = d.viewport.width, vh = d.viewport.height;
  const aspect = Math.max(0.45, Math.min(3, vw / vh));
  const W = 320, m = 30, sw = W - 2 * m, sh = sw / aspect, H = sh + 2 * m;
  const svg = h('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': t.ui('screen.title') });
  svg.append(h('rect', { x: m, y: m, width: sw, height: sh, rx: 3, fill: 'var(--panel)', stroke: 'var(--muted)', 'stroke-width': 1.2 }));
  svg.append(h('text', { x: m + 4, y: m - 7, fill: 'var(--muted)' }, `${vw} × ${vh}`));
  /** @type {([number, number] | null)[]} */
  const at = d.trace.points.map((/** @type {any} */ p) => {
    if (!p.pixel || !p.pixel.every(Number.isFinite)) return null;
    return [m + (p.pixel[0] / vw) * sw, m + (p.pixel[1] / vh) * sh];
  });
  const clamp = (/** @type {[number, number]} */ p) => /** @type {[number, number]} */ ([Math.max(7, Math.min(W - 7, p[0])), Math.max(7, Math.min(H - 7, p[1]))]);
  if (at.length === 3 && at.every(Boolean)) {
    const culled = d.trace.facing && d.trace.facing.culled;
    svg.append(h('polygon', { points: at.map((p) => clamp(/** @type {[number, number]} */ (p)).join(',')).join(' '), fill: culled ? 'var(--error)' : 'var(--accent)', 'fill-opacity': 0.16, stroke: culled ? 'var(--error)' : 'var(--accent)', 'stroke-width': 1.4, 'stroke-dasharray': culled ? '4 3' : null }));
  }
  // labels go on the side away from the middle of the shape, so that those of a small triangle do not pile up
  const shown = /** @type {[number, number][]} */ (at.filter(Boolean)).map(clamp);
  const mid = shown.length > 1 ? [shown.reduce((a, p) => a + p[0], 0) / shown.length, shown.reduce((a, p) => a + p[1], 0) / shown.length] : null;
  at.forEach((p, i) => {
    if (!p) return;
    const inside = d.trace.points[i].inside;
    const c = clamp(p);
    const off = c[0] !== p[0] || c[1] !== p[1];
    svg.append(h('circle', { cx: c[0], cy: c[1], r: off ? 4 : 5, fill: inside ? 'var(--ok)' : 'var(--error)', stroke: 'var(--panel)', 'stroke-width': 1.5 }));
    const px = d.trace.points[i].pixel;
    const label = `${at.length > 1 ? `${i + 1}: ` : ''}(${Math.round(px[0])}, ${Math.round(px[1])})${off ? ' →' : ''}`;
    const right = c[0] < 75 ? true : c[0] > W - 75 ? false : mid ? c[0] >= mid[0] : c[0] < W * 0.6;
    const below = c[1] < 22 ? true : c[1] > H - 14 ? false : mid ? c[1] > mid[1] : false;
    svg.append(h('text', { x: c[0] + (right ? 8 : -8), y: c[1] + (below ? 14 : -7), 'text-anchor': right ? 'start' : 'end', fill: inside ? 'var(--ok)' : 'var(--error)' }, label));
  });
  const lost = at.filter((p) => !p).length;
  // behind the camera there is nothing to mark: a sentence says so, without an empty frame
  if (lost === at.length) return h('div', { class: 'screen' }, h('p', { class: 'caption' }, t.ui('screen.none')));
  return h('div', { class: 'screen' }, svg, h('p', { class: 'caption' }, t.ui(lost ? 'screen.some' : 'screen.caption')));
}

function renderResult() {
  const root = $('result');
  /** @type {Report | null} */
  let report = null;
  /** @type {unknown} */
  let failure = null;
  try { report = compute(state); } catch (err) { failure = err; }
  lastReport = report;
  viewer = null;
  renders++;
  root.replaceChildren();

  if (failure) {
    const p = problemText(failure);
    root.append(h('section', { class: 'card problem', 'data-state': 'problem' }, h('h3', null, t.ui('problem.title')), p.text ? h('p', null, p.text) : null, h('pre', null, p.raw)));
    return;
  }
  if (!report) {
    root.append(h('section', { class: 'card empty', 'data-state': 'empty' },
      h('h2', null, t.ui(`empty.${state.tab}.title`)), h('p', null, t.ui(`empty.${state.tab}.body`)),
      h('ul', null, ...[1, 2, 3].map((i) => h('li', null, t.ui(`empty.${state.tab}.${i}`))))));
    return;
  }

  const v = verdict(report);
  const shareBtn = h('button', { type: 'button', class: 'ghost small-btn', onclick: () => copy(location.href, /** @type {HTMLElement} */ (shareBtn)) }, t.ui('share'));
  const textBtn = h('button', { type: 'button', class: 'ghost small-btn', onclick: () => copy(toText(/** @type {Report} */ (lastReport), { lang: state.lang, math: true, code: true, width: 100 }), /** @type {HTMLElement} */ (textBtn)) }, t.ui('copy.text'));
  root.append(h('section', { class: `card headline level-${v}`, 'data-verdict': v, 'data-what': report.what.id },
    h('div', { class: 'mark', 'aria-hidden': 'true' }, MARK[v]),
    h('div', null, h('h2', null, t.text(report.what)), h('p', null, t.ui(`verdict.${v}`))),
    h('div', { class: 'tools' }, shareBtn, textBtn)));

  // the picture
  const scene = buildScene(report);
  const screen = screenMap(report);
  if (scene || screen) {
    const card = h('section', { class: 'card', 'data-part': 'picture' }, h('h3', null, t.ui('picture.title')));
    const wrap = h('div', { class: `picture${scene && screen && screen.querySelector('svg') ? ' with-screen' : ''}` });
    if (scene) {
      const caption = `${t.text(scene.caption)} ${scene.space ? t.text({ id: 'scene.axes-of', p: { space: scene.caption.p ? scene.caption.p.space : scene.space } }) : t.text({ id: 'scene.axes-default' })}`;
      const canvas = /** @type {HTMLCanvasElement} */ (h('canvas', { class: 'view', tabindex: '0', role: 'img', 'aria-label': caption }));
      const reset = h('button', { type: 'button', class: 'ghost reset', onclick: () => viewer && viewer.reset() }, t.ui('picture.reset'));
      wrap.append(h('div', null,
        h('div', { class: 'stage' }, canvas, reset, h('div', { class: 'legend', 'aria-hidden': 'true' }, h('span', { class: 'x' }, 'X'), h('span', { class: 'y' }, 'Y'), h('span', { class: 'z' }, 'Z'))),
        h('p', { class: 'caption' }, `${caption} ${t.ui('picture.hint')}`)));
      viewer = createViewer(canvas);
      viewer.setScene(scene, (x) => t.text(x));
    }
    if (screen) wrap.append(h('div', null, screen));
    card.append(wrap);
    root.append(card);
  }

  if (report.findings.length) root.append(h('section', { class: 'findings', 'aria-label': t.ui('checks') }, ...report.findings.map(findingCard)));

  const notes = report.notes.map((n) => t.text(n)).filter(Boolean);
  const shown = report.blocks.filter((b) => b.rows.length || b.lines.length || b.grid || b.math.length);
  if (shown.length) root.append(h('div', { class: 'blocks' }, ...shown.map(blockCard)));
  if (notes.length) root.append(h('section', { class: 'card', 'data-part': 'notes' }, h('h3', null, t.ui('read')), h('ul', { class: 'notes' }, ...notes.map((n) => h('li', null, n)))));

  if (report.code.length) {
    const groups = byEngine(report.code);
    const have = groups.map((c) => c.engine);
    const chosen = /** @type {{ engine: string, name: string, text: string }} */ (pickCode(report.code));
    // choosing an engine changes the fixes above as well, so the whole answer is drawn again, from the same angle
    const pick = h('select', { 'aria-label': t.ui('code.engine'), onchange: (/** @type {Event} */ e) => {
      state.code = /** @type {HTMLSelectElement} */ (e.target).value;
      store('matlens.code', state.code);
      const angle = viewer ? viewer.view() : null;
      renderResult();
      if (angle && viewer) viewer.setView(angle);
      /** @type {HTMLElement | null} */ (document.querySelector('[data-part="code"] select'))?.focus();
    } }, ...groups.map((c) => h('option', { value: c.engine, selected: c.engine === chosen.engine }, c.name)));
    /** @type {HTMLSelectElement} */ (pick).value = chosen.engine;
    const holder = h('div', null, codeBlock(chosen));
    root.append(h('section', { class: 'card', 'data-part': 'code' }, h('div', { class: 'code-head' }, h('h3', null, t.ui('code')), have.length > 1 ? pick : null), have.length > 1 ? h('p', { class: 'caption' }, t.ui('code.note')) : null, holder));
  }
}

// ── start ──
function start() {
  const fromHash = new URLSearchParams(location.hash.replace(/^#/, '')).get('lang');
  state.lang = fromHash === 'ko' || fromHash === 'en' ? fromHash : /** @type {'en' | 'ko'} */ (stored('matlens.lang') === 'ko' || stored('matlens.lang') === 'en' ? stored('matlens.lang') : pickLanguage(navigator.language));
  state.code = stored('matlens.code') || 'three';
  readHash();
  t = translator(state.lang);
  $('lang-toggle').addEventListener('click', () => {
    state.lang = state.lang === 'ko' ? 'en' : 'ko';
    store('matlens.lang', state.lang);
    t = translator(state.lang);
    renderChrome(); renderForm(); renderResult();
  });
  $('theme-toggle').addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    store('matlens.theme', next);
    renderChrome();
    if (viewer) viewer.redraw();
  });
  window.addEventListener('hashchange', () => { readHash(); t = translator(state.lang); renderChrome(); renderForm(); renderResult(); });
  renderChrome();
  renderForm();
  renderResult();
  // for the browser check and for anyone curious in the console
  /** @type {any} */ (window).matlens = { state, report: () => lastReport, viewer: () => viewer, get renders() { return renders; }, ready: true };
}
start();
