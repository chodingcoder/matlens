// @ts-check
// The parts of the page that need no page: what the form holds, how it is written into the address
// after "#", and how a report is worked out from it. Kept apart from the drawing so that the same
// code runs under Node in the tests.

import { explain, trace, convert } from '../src/index.js';
import { EXAMPLES } from './examples.js';

/** @typedef {'explain' | 'trace' | 'convert'} Tab */
/** @typedef {{ tab: Tab, lang: 'en' | 'ko', example: string | null, explain: Record<string, string>, trace: Record<string, string>, convert: Record<string, string> }} PageState */

export const TABS = /** @type {const} */ (['explain', 'trace', 'convert']);
export const AS_EXPLAIN = ['model', 'view', 'projection', 'mvp', 'quaternion', 'euler', 'point', 'direction'];
export const AS_CONVERT = ['point', 'direction', 'quaternion', 'euler', 'camera', 'projection'];

/** What each form holds before anything is typed. A link only carries what differs from this. */
export const DEFAULTS = Object.freeze({
  explain: Object.freeze({ q: '', from: '', api: '', as: '', layout: '', unit: '', quat: '' }),
  trace: Object.freeze({ mode: 'parts', projection: '', view: '', model: '', mvp: '', shape: 'point', point: '0 0 0', t1: '0 0 0', t2: '1 0 0', t3: '0 1 0', viewport: '1920x1080', from: '', api: '', layout: '', cull: '' }),
  convert: Object.freeze({ q: '', from: 'blender', to: 'unity', as: '', mode: 'front' }),
});

// the longest text a link may put into one field: far more than any matrix, far less than would stall the page
const LONGEST = 20000;

/** @returns {PageState} */
export function freshState() {
  return { tab: 'explain', lang: 'en', example: null, explain: { ...DEFAULTS.explain }, trace: { ...DEFAULTS.trace }, convert: { ...DEFAULTS.convert } };
}

/** Put an example into the form. @param {PageState} state @param {import('./examples.js').Example} e */
export function applyExample(state, e) {
  state.tab = e.tab;
  state[e.tab] = { ...DEFAULTS[e.tab], ...e.state };
  if (e.tab === 'trace') state.trace.mode = e.state.mvp ? 'one' : 'parts';
  state.example = e.id;
}

/** Whether the form still holds exactly what the chosen example put there. @param {PageState} state */
export function exampleStillLoaded(state) {
  const e = EXAMPLES.find((x) => x.id === state.example);
  if (!e || e.tab !== state.tab) return false;
  /** @type {Record<string, string>} */
  const want = { ...DEFAULTS[e.tab], ...e.state };
  if (e.tab === 'trace') want.mode = e.state.mvp ? 'one' : 'parts';
  const form = state[e.tab];
  return Object.keys(want).every((k) => form[k] === want[k]);
}

/**
 * Read the part of the address after "#" into the state. The tab it names starts from its
 * defaults, so a link always shows the same thing whatever was on the page before.
 * @param {PageState} state @param {string} hash  with or without the leading "#"
 */
export function readHash(state, hash) {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const tab = q.get('tab');
  state.tab = tab === 'trace' || tab === 'convert' ? tab : 'explain';
  const lang = q.get('lang');
  if (lang === 'ko' || lang === 'en') state.lang = lang;
  state.example = null;
  // a link to an example carries only its name
  const e = EXAMPLES.find((x) => x.id === q.get('ex'));
  if (e) { applyExample(state, e); return; }
  /** @type {Record<string, string>} */
  const form = { ...DEFAULTS[state.tab] };
  let any = false;
  for (const key of Object.keys(form)) {
    const v = q.get(key);
    if (v !== null) { form[key] = v.slice(0, LONGEST); any = true; }
  }
  if (state.tab === 'trace' && q.get('mode') === null && form.mvp && !form.projection && !form.view && !form.model) form.mode = 'one';
  // an address with nothing for this tab leaves what was typed there alone
  if (any) state[state.tab] = form;
}

/**
 * The part of the address after "#" that brings this state back. An untouched example is written
 * as its name alone, which keeps the link short.
 * @param {PageState} state
 */
export function hashOf(state) {
  const q = new URLSearchParams();
  if (state.example && exampleStillLoaded(state)) q.set('ex', state.example);
  else {
    if (state.tab !== 'explain') q.set('tab', state.tab);
    const form = state[state.tab], base = /** @type {Record<string, string>} */ (DEFAULTS[state.tab]);
    // a field emptied on purpose is written too (as "viewport="), or the link would bring its default back
    for (const [k, v] of Object.entries(form)) if (v !== base[k]) q.set(k, v);
  }
  return q.toString();
}

/**
 * Work out the report for what the form holds. Null when there is nothing to read yet.
 * Throws a RangeError when the input cannot be read at all (not enough numbers, a bad picture size).
 * @param {PageState} state
 * @returns {import('../src/report.js').Report | null}
 */
export function compute(state) {
  if (state.tab === 'explain') {
    const f = state.explain;
    if (!f.q.trim()) return null;
    return explain(f.q, { from: f.from || undefined, api: f.api || undefined, as: f.as || undefined, layout: f.layout || undefined, unit: /** @type {any} */ (f.unit || undefined), quatOrder: /** @type {any} */ (f.quat || undefined), code: 'all' });
  }
  if (state.tab === 'trace') {
    const f = state.trace;
    const one = f.mode === 'one';
    if (one ? !f.mvp.trim() : !f.projection.trim() && !f.view.trim() && !f.model.trim()) return null;
    return trace({
      mvp: one ? f.mvp : undefined, projection: one ? undefined : f.projection || undefined, view: one ? undefined : f.view || undefined, model: one ? undefined : f.model || undefined,
      point: f.shape === 'triangle' ? undefined : f.point || '0 0 0', triangle: f.shape === 'triangle' ? [f.t1, f.t2, f.t3] : undefined,
      viewport: f.viewport.trim() || undefined, from: f.from || undefined, api: f.api || undefined, layout: f.layout || undefined, cull: /** @type {any} */ (f.cull || undefined),
    });
  }
  const f = state.convert;
  if (!f.q.trim()) return null;
  return convert(f.q, { from: f.from, to: f.to, as: f.as || undefined, mode: /** @type {any} */ (f.mode) });
}

/** The messages the reading code gives when input cannot be read, and the page's own words for them. */
export const PROBLEMS = /** @type {[RegExp, string][]} */ ([
  [/needs 16 numbers/, 'problem.matrix16'], [/needs three numbers|exactly three points/, 'problem.point3'], [/should look like 1920x1080/, 'problem.viewport'],
  [/convert understands|convert needs finite/, 'problem.convert-input'], [/To convert a projection matrix/, 'problem.convert-projection'], [/convert needs --/, 'problem.convert-engine'],
]);

/** The interface string for an error, or null when it is not one of the known ones. @param {unknown} err */
export function problemKey(err) {
  const m = err instanceof Error ? err.message : String(err);
  for (const [re, key] of PROBLEMS) if (re.test(m)) return key;
  return null;
}
