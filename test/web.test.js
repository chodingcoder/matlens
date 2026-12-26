// @ts-check
// The page's own logic (web/logic.js) and its examples, run without a browser.
// What needs a real browser — drawing, clicking, copying — is in scripts/browser-check.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { EXAMPLES } from '../web/examples.js';
import { DEFAULTS, TABS, AS_EXPLAIN, AS_CONVERT, PROBLEMS, freshState, applyExample, exampleStillLoaded, readHash, hashOf, compute, problemKey } from '../web/logic.js';
import { hashFor } from '../src/serve.js';
import { LANGUAGES } from '../src/i18n.js';
import { buildScene, verdict, toText, explain, convert, trace } from '../src/index.js';

const { en, ko } = LANGUAGES;
const read = (/** @type {string} */ rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
/** @param {string} id */
const load = (id) => { const s = freshState(); applyExample(s, /** @type {any} */ (EXAMPLES.find((e) => e.id === id))); return s; };

test('every example shows what its title promises', () => {
  assert.ok(EXAMPLES.length >= 15);
  assert.equal(new Set(EXAMPLES.map((e) => e.id)).size, EXAMPLES.length, 'ids are unique');
  for (const e of EXAMPLES) {
    assert.match(e.id, /^[a-z0-9-]+$/);
    assert.ok(TABS.includes(e.tab), e.id);
    for (const lang of /** @type {const} */ (['en', 'ko'])) {
      assert.ok(e.title[lang].length > 3 && e.title[lang].length <= 40, `${e.id}: title (${lang})`);
      assert.ok(e.blurb[lang].length > 10 && e.blurb[lang].length <= 90, `${e.id}: blurb (${lang})`);
    }
    assert.match(e.title.ko + e.blurb.ko, /[가-힣]/, `${e.id}: the Korean is Korean`);
    for (const key of Object.keys(e.state)) assert.ok(key in DEFAULTS[e.tab], `${e.id}: the ${e.tab} form has no field "${key}"`);
    const report = compute(load(e.id));
    assert.ok(report, e.id);
    const ids = report.findings.map((f) => f.id);
    for (const want of e.expect) assert.ok(ids.includes(want), `${e.id}: expected ${want}, got ${ids.join(', ')}`);
    if (e.what) assert.equal(report.what.id, e.what, e.id);
    assert.equal(!!buildScene(report), !e.noPicture, `${e.id}: ${e.noPicture ? 'has no picture' : 'has a picture'}`);
    for (const lang of ['en', 'ko']) assert.doesNotMatch(toText(report, { lang, math: true, code: true }), /undefined|\[object Object\]/, e.id);
  }
  for (const tab of TABS) assert.ok(EXAMPLES.filter((e) => e.tab === tab).length >= 3, `${tab} has examples`);
  // the gallery shows all three outcomes
  const verdicts = new Set(EXAMPLES.map((e) => verdict(/** @type {any} */ (compute(load(e.id))))));
  assert.deepEqual([...verdicts].sort(), ['error', 'ok', 'warn']);
});

test('an empty form gives nothing; unreadable input gives a known problem', () => {
  for (const tab of TABS) assert.equal(compute({ ...freshState(), tab }), null);
  const s = freshState();
  s.explain.q = '   \n ';
  assert.equal(compute(s), null);
  s.tab = 'trace';
  s.trace.projection = '1 2 3';
  assert.throws(() => compute(s), RangeError);
  /** @param {() => unknown} f */
  const key = (f) => { try { f(); } catch (err) { return problemKey(err); } return 'no error'; };
  assert.equal(key(() => compute(s)), 'problem.matrix16');
  assert.equal(key(() => trace({ mvp: '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1', viewport: 'big' })), 'problem.viewport');
  assert.equal(key(() => trace({ mvp: '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1', point: '1 2' })), 'problem.point3');
  assert.equal(key(() => convert('1 2', { from: 'unity', to: 'unreal' })), 'problem.convert-input');
  assert.equal(key(() => convert('1 2 3', { from: 'unity', to: '' })), 'problem.convert-engine');
  assert.equal(key(() => convert('1 0 0 0 0 1 0 0 0 0 -1 -1 0 0 -0.2 0', { from: 'blender', to: 'roblox', as: 'projection' })), 'problem.convert-projection');
  assert.equal(problemKey(new Error('something else entirely')), null);
  for (const [, k] of PROBLEMS) { assert.ok(k in en.ui, k); assert.ok(k in ko.ui, k); }
  // one triangle corner left empty is a problem the page can name, not a crash
  const t3 = load('culled');
  t3.trace.t2 = '';
  assert.equal(key(() => compute(t3)), 'problem.point3');
});

test('the trace form sends what is on show: parts or the combined matrix, a point or a triangle', () => {
  const s = load('on-screen');
  const parts = /** @type {any} */ (compute(s));
  assert.equal(parts.data.trace.points.length, 1);
  s.trace.shape = 'triangle';
  assert.equal(/** @type {any} */ (compute(s)).data.trace.points.length, 3);
  // switching to "one combined matrix" with nothing in it: nothing to read, whatever the other boxes hold
  s.trace.mode = 'one';
  assert.equal(compute(s), null);
  s.trace.mvp = s.trace.projection;
  assert.ok(compute(s));
  // the point box left empty means the origin
  s.trace.shape = 'point';
  s.trace.point = '';
  assert.deepEqual(/** @type {any} */ (compute(s)).data.trace.points[0].steps[0].value.slice(0, 3), [0, 0, 0]);
  // without a picture size there are no pixels
  s.trace.viewport = '  ';
  assert.equal(/** @type {any} */ (compute(s)).data.viewport ?? null, null);
});

test('a link brings back exactly what was on the page', () => {
  // every example, as its short link and as a full link after one edit
  for (const e of EXAMPLES) {
    const a = load(e.id);
    assert.equal(hashOf(a), `ex=${e.id}`, 'an untouched example is just its name');
    const b = freshState();
    readHash(b, `#${hashOf(a)}`);
    assert.deepEqual(b, a, e.id);
    assert.ok(exampleStillLoaded(b));
    // edit one field: the link now carries the whole form
    const field = e.tab === 'trace' ? 'viewport' : 'q';
    a[e.tab][field] += ' ';
    assert.ok(!exampleStillLoaded(a));
    const link = hashOf(a);
    assert.doesNotMatch(link, /(^|&)ex=/);
    const c = freshState();
    readHash(c, link);
    assert.deepEqual(c[e.tab], a[e.tab], `${e.id}: edited`);
    assert.equal(c.tab, e.tab);
    assert.equal(c.example, null);
  }
});

test('links are read carefully', () => {
  const s = freshState();
  // text with every awkward character survives
  const q = '[1, 2; 3]\n4 & "5" #6 +7 %20 <b>8</b> é 한';
  const a = freshState();
  a.explain.q = q;
  a.explain.from = 'unity';
  readHash(s, hashOf(a));
  assert.equal(s.explain.q, q);
  assert.equal(s.explain.from, 'unity');
  // the link `matlens open` makes is one the page reads
  const opened = freshState();
  readHash(opened, hashFor({ q: '1 0 0', from: 'unreal', api: 'vulkan', as: 'point', layout: 'row', lang: 'ko' }));
  assert.deepEqual({ ...opened.explain }, { ...DEFAULTS.explain, q: '1 0 0', from: 'unreal', api: 'vulkan', as: 'point', layout: 'row' });
  assert.equal(opened.lang, 'ko');
  // a link names one tab; that tab starts from its defaults, the others are left alone
  const t = freshState();
  t.trace.viewport = '800x600';
  t.convert.q = 'kept';
  readHash(t, '#tab=trace&mvp=1+2+3');
  assert.equal(t.tab, 'trace');
  assert.equal(t.trace.viewport, DEFAULTS.trace.viewport);
  assert.equal(t.trace.mode, 'one', 'only a combined matrix was given');
  assert.equal(t.convert.q, 'kept');
  readHash(t, '#tab=trace&projection=1&mvp=2');
  assert.equal(t.trace.mode, 'parts');
  // unknown things are ignored, not stored
  const u = freshState();
  readHash(u, '#tab=settings&lang=fr&ex=no-such-example&__proto__=x&constructor=y&q=1&nonsense=2');
  assert.equal(u.tab, 'explain');
  assert.equal(u.lang, 'en');
  assert.equal(u.example, null);
  assert.deepEqual(Object.keys(u.explain).sort(), Object.keys(DEFAULTS.explain).sort());
  assert.equal(u.explain.q, '1');
  assert.equal(/** @type {any} */ ({}).x, undefined);
  // an empty address leaves the page as it is
  const kept = freshState();
  kept.explain.q = 'typing';
  readHash(kept, '');
  assert.equal(kept.explain.q, 'typing');
  // a huge field is cut, not fed to the reader whole
  const big = freshState();
  readHash(big, `#q=${'9 '.repeat(50000)}`);
  assert.equal(big.explain.q.length, 20000);
  // a field emptied on purpose stays empty: the link says so instead of bringing the default back
  const cleared = freshState();
  cleared.tab = 'trace';
  cleared.trace.projection = '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1';
  cleared.trace.viewport = '';
  cleared.trace.point = '';
  const back = freshState();
  readHash(back, hashOf(cleared));
  assert.deepEqual(back.trace, cleared.trace);
  assert.match(hashOf(cleared), /viewport=(&|$)/);
  // the defaults cannot be changed through a state
  assert.throws(() => { /** @type {any} */ (DEFAULTS.explain).q = 'x'; }, TypeError);
  assert.equal(freshState().explain.q, '');
});

test('every word the page shows exists in both languages, and none is left over', () => {
  const web = readdirSync(new URL('../web/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => read(`../web/${f}`)).join('\n');
  const src = readdirSync(new URL('../src/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => read(`../src/${f}`)).join('\n');
  const all = `${web}\n${src}`;
  // t.ui('name') and t.ui(test ? 'one' : 'other')
  const literal = [...all.matchAll(/\bt\.ui\(([^()`]*)\)/g)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((q) => q[1]));
  assert.ok(literal.length > 60);
  for (const key of literal) { assert.ok(key in en.ui, `ui string "${key}" (en)`); assert.ok(key in ko.ui, `ui string "${key}" (ko)`); }
  // strings whose name is put together on the page
  const built = [
    ...TABS.flatMap((tab) => [`tab.${tab}`, `tab.${tab}.about`, `empty.${tab}.title`, `empty.${tab}.body`, `empty.${tab}.1`, `empty.${tab}.2`, `empty.${tab}.3`]),
    ...[...AS_EXPLAIN, ...AS_CONVERT].map((a) => `as.${a}`),
    ...['error', 'warn', 'ok', 'info'].map((l) => `level.${l}`), ...['error', 'warn', 'ok'].map((v) => `verdict.${v}`),
    ...PROBLEMS.map(([, k]) => k),
  ];
  for (const key of built) { assert.ok(key in en.ui, `ui string "${key}" (en)`); assert.ok(key in ko.ui, `ui string "${key}" (ko)`); }
  const used = new Set([...literal, ...built]);
  assert.deepEqual(Object.keys(en.ui).filter((k) => !used.has(k)), [], 'ui strings nothing shows');
  // the same blanks in both
  for (const k of Object.keys(en.ui)) assert.deepEqual([...ko.ui[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(), [...en.ui[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(), k);
  // every id the page looks up in index.html is there
  const html = read('../index.html');
  for (const m of web.matchAll(/\$\('([a-z-]+)'\)/g)) assert.match(html, new RegExp(`id="${m[1]}"`), `index.html has no element with id "${m[1]}"`);
});

test('pasted text can never be read as HTML by the page', () => {
  for (const f of readdirSync(new URL('../web/', import.meta.url)).filter((x) => x.endsWith('.js'))) {
    const text = read(`../web/${f}`);
    assert.doesNotMatch(text, /\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function\(/, `${f} builds HTML from text`);
  }
  const html = read('../index.html');
  assert.doesNotMatch(html, /https?:\/\/(?!github\.com\/chodingcoder\/matlens)[^"'\s]+\.(?:js|css)/, 'no script or style from another site');
  // the browser itself is told: only this page's own files, no inline code, and no sending anything anywhere
  const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html);
  assert.ok(csp, 'index.html states a content security policy');
  for (const rule of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'none'", "form-action 'none'", "base-uri 'none'"]) assert.ok(csp[1].split(/;\s*/).includes(rule), rule);
  assert.doesNotMatch(csp[1], /unsafe|\*|https?:/, 'no exceptions');
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, 'no inline script');
  assert.doesNotMatch(html, /\sstyle="|<style[\s>]|\son[a-z]+="/, 'no inline style or handler');
  for (const f of readdirSync(new URL('../web/', import.meta.url)).filter((x) => x.endsWith('.js'))) assert.doesNotMatch(read(`../web/${f}`), /setAttribute\(\s*'style'|\bstyle:\s*['`]|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/, `${f}: an inline style, or something that talks to a server`);
  // and the reading code treats markup as text with no numbers in it
  assert.equal(explain('<img src=x onerror=alert(1)>').what.id, 'what.nothing');
});
