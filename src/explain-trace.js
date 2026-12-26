// @ts-check
// "Why is it not on screen?" as a report: reads the matrices, follows the point, and says in
// plain words where it ended up and which single mistake would explain it.

import { parseText, parseNumbers } from './parse.js';
import { m4transpose } from './linalg.js';
import { readMat4, readMat3x4 } from './reading.js';
import { trace, matchProduct } from './trace.js';
import { findSpace, findApi } from './spaces.js';
import { fmt, fmtVec } from './numfmt.js';
import { fixCode } from './codegen.js';
import { msg, row, block, finding, emptyReport, sortFindings } from './report.js';
import { layoutOption } from './explain.js';
import { n, readViewport } from './explain-common.js';

/** @typedef {import('./linalg.js').Mat4} Mat4 */
/** @typedef {import('./report.js').Report} Report */

/**
 * @typedef {object} TraceOptions
 * @property {string | ArrayLike<number>} [model]
 * @property {string | ArrayLike<number>} [view]
 * @property {string | ArrayLike<number>} [projection]
 * @property {string | ArrayLike<number>} [mvp]     everything in one matrix; used instead of the three above
 * @property {string | ArrayLike<number>} [point]   default 0 0 0
 * @property {(string | ArrayLike<number>)[]} [triangle]  three points, in the order they are drawn
 * @property {string | { width: number, height: number }} [viewport]  e.g. "1920x1080"
 * @property {string} [from]    the engine the matrices come from
 * @property {string} [api]     the graphics API: sets the depth range, which way Y points and the default culling
 * @property {string} [layout]  'row-major' | 'column-major', for all the matrices
 * @property {'ccw' | 'cw'} [frontFace]
 * @property {'none' | 'back' | 'front'} [cull]
 */

/**
 * @param {string | ArrayLike<number>} input @param {string} name
 * @param {{ told: 'as-written' | 'transposed' | null, spacePrinted: 'as-written' | 'transposed' | null }} o
 */
function readMatrix(input, name, o) {
  const parsed = typeof input === 'string' ? parseText(input) : parseText(Array.from(input, (x) => String(x)).join(' '));
  if (parsed.kind === 'mat3x4') {
    const r = readMat3x4(parsed.numbers, { format: parsed.format, noise: parsed.epsilon });
    return { m: r.m, layout: /** @type {string} */ (r.layout), confidence: r.confidence, mismatch: false, parsed };
  }
  if (parsed.kind !== 'mat4') throw new RangeError(`The ${name} matrix needs 16 numbers (or 12); got ${parsed.numbers.length}.`);
  const told = o.told || parsed.layout || o.spacePrinted;
  const r = readMat4(parsed.numbers, { layout: told, noise: parsed.epsilon });
  const m = r.mismatch && r.other ? r.other : r.m;
  return { m, layout: r.mismatch ? (r.layout === 'as-written' ? 'transposed' : 'as-written') : r.layout, confidence: r.confidence, mismatch: r.mismatch, parsed };
}

/** @param {string | ArrayLike<number> | undefined} p @param {string} what */
function readPoint(p, what) {
  if (p === undefined || p === null) return [0, 0, 0];
  const v = parseNumbers(p, 3);
  if (!v) throw new RangeError(`${what} needs three numbers, like "0 1.5 -3".`);
  return v;
}

/**
 * @param {TraceOptions} opts
 * @returns {Report}
 */
export function explainTrace(opts) {
  const space = findSpace(opts.from);
  if (opts.from && !space) throw new RangeError(`Unknown engine "${opts.from}".`);
  const api = findApi(opts.api) || (space && space.api ? findApi(space.api) : null);
  if (opts.api && !findApi(opts.api)) throw new RangeError(`Unknown graphics API "${opts.api}".`);
  const told = layoutOption(opts.layout);
  const o = { told, spacePrinted: space ? space.printed : null };
  const viewport = readViewport(opts.viewport);

  /** @type {Record<string, ReturnType<typeof readMatrix>>} */
  const mats = {};
  for (const name of /** @type {const} */ (['model', 'view', 'projection', 'mvp'])) {
    const v = opts[name];
    if (v !== undefined && v !== null && v !== '') mats[name] = readMatrix(v, name, o);
  }
  if (!Object.keys(mats).length) throw new RangeError('trace needs at least one matrix: --mvp, or --projection with --view and --model.');
  // A combined matrix pasted next to its parts came from the same place, so it is written the same
  // way round as they are. Its own numbers cannot always say which way that is: a product
  // multiplied in the wrong order does not look like anything in particular.
  if (mats.mvp && mats.projection && mats.mvp.parsed.kind === 'mat4' && !['told', 'certain', 'same'].includes(mats.mvp.confidence)) {
    const parts = [mats.model, mats.view, mats.projection].filter((p) => p && p.parsed.kind === 'mat4' && p.confidence !== 'same');
    const layouts = [...new Set(parts.map((p) => p.layout))];
    if (layouts.length === 1) {
      const raw = /** @type {Mat4} */ (mats.mvp.parsed.numbers);
      mats.mvp = { ...mats.mvp, m: layouts[0] === 'as-written' ? raw.slice() : m4transpose(raw), layout: layouts[0], mismatch: false, confidence: /** @type {any} */ ('matched') };
    }
  }
  const useCombined = !!mats.mvp && !mats.projection;
  const points = opts.triangle ? opts.triangle.map((p, i) => readPoint(p, `Corner ${i + 1}`)) : [readPoint(opts.point, 'The point')];
  if (opts.triangle && points.length !== 3) throw new RangeError('A triangle needs exactly three points.');

  const frontFace = opts.frontFace !== undefined ? opts.frontFace : api ? api.frontFace : undefined;
  const cull = opts.cull || (opts.api && api ? api.cull : 'none');
  const t = trace({
    model: useCombined ? undefined : mats.model?.m, view: useCombined ? undefined : mats.view?.m, projection: useCombined ? undefined : mats.projection?.m,
    combined: useCombined ? mats.mvp.m : undefined,
    points, viewport: viewport || undefined,
    depth: opts.api && api ? api.depth : undefined, ndcY: opts.api && api ? api.ndcY : undefined,
    frontFace: frontFace === undefined ? undefined : frontFace, cull,
  });

  const tri = points.length === 3;
  const what = !t.points.length ? 'what.trace' : t.notes.includes('no-projection') ? 'what.trace.no-projection' : t.visible ? (t.inside === 'all' ? 'what.trace.visible' : 'what.trace.partly') : t.facing && t.facing.culled && t.sharedOutside.length === 0 ? 'what.trace.culled' : 'what.trace.hidden';
  const report = emptyReport('trace', msg(tri ? `${what}.triangle` : what));
  const f = report.findings;

  // how each matrix was read
  for (const [name, r] of Object.entries(mats)) {
    if (useCombined && name !== 'mvp') continue;
    report.notes.push(msg('note.trace.matrix', { name: msg(`stage.${name}`), how: msg(`layout.short.${r.layout}`), confidence: msg(`confidence.${r.confidence}`) }));
    if (r.mismatch) f.push(finding('trace.layout-mismatch', 'error', { name: msg(`stage.${name}`), found: msg(`layout.short.${r.layout}`) }, fixCode('transpose', space ? space.id : null)));
  }
  if (!t.notes.includes('no-projection')) report.notes.push(msg(t.setup.depthAssumed ? 'note.trace.depth-assumed' : 'note.trace.depth-told', { range: msg(`value.depth.${t.setup.depth}`), api: api ? api.name : '' }));
  if (!viewport && !t.notes.includes('no-projection')) report.notes.push(msg('note.trace.no-viewport'));

  // the journey of each point
  t.points.forEach((pt, i) => {
    const rows = pt.steps.map((s) => row(msg(`space.${s.space}`), fmtVec(s.space === 'pixel' ? s.value.slice(0, 2) : s.value, 5, 1e-12), s.by ? msg(`by.${s.by}`) : undefined));
    if (pt.relative) rows.push(row('label.from-camera', msg('value.from-camera', { ahead: n(Math.abs(pt.relative.ahead), 4), side: msg(pt.relative.ahead >= 0 ? 'word.ahead' : 'word.behind'), right: n(pt.relative.right, 4), up: n(pt.relative.up, 4) })));
    if (pt.depth !== null && pt.inside) rows.push(row('label.depth-value', n(pt.depth, 6)));
    report.blocks.push(block(`point-${i + 1}`, tri ? msg('block.corner', { i: i + 1 }) : msg('block.journey'), { rows, math: i === 0 ? [msg('math.trace.clip', { zmin: t.setup.depth === 'gl' ? '−w' : '0' }), msg('math.trace.pixel')] : [] }));
  });

  // the verdict, in words
  const shown = new Set();
  t.points.forEach((pt, i) => {
    for (const out of pt.outside) {
      const key = tri ? `${out.id}` : `${i}-${out.id}`;
      if (tri && !t.sharedOutside.includes(out.id)) continue; // a corner off screen does not hide a triangle
      if (shown.has(key)) continue;
      shown.add(key);
      const p = { which: tri ? msg('word.whole-triangle') : msg('word.the-point') };
      if (out.id === 'left' || out.id === 'right' || out.id === 'top' || out.id === 'bottom') {
        const horizontal = out.id === 'left' || out.id === 'right';
        const px = viewport ? out.by * (horizontal ? viewport.width : viewport.height) : null;
        f.push(finding(`trace.outside.${out.id}`, 'error', { ...p, percent: fmt(out.by * 100, 3), pixels: px !== null ? msg('trace.outside.pixels', { px: fmt(px, 3) }) : null }));
      } else if (out.id === 'behind') f.push(finding('trace.outside.behind', 'error', { ...p, by: Number.isFinite(out.by) ? msg('trace.outside.by', { d: n(out.by, 4) }) : null }));
      else if (out.id === 'near') f.push(finding('trace.outside.near', 'error', { ...p, near: t.setup.near !== null ? n(t.setup.near) : '?', by: Number.isFinite(out.by) ? msg('trace.outside.by', { d: n(out.by, 4) }) : null }));
      else if (out.id === 'far') f.push(finding('trace.outside.far', 'error', { ...p, far: t.setup.far !== null ? n(t.setup.far) : '?', by: Number.isFinite(out.by) ? msg('trace.outside.by', { d: n(out.by, 4) }) : null }));
      else if (out.id === 'not-finite') f.push(finding('trace.outside.not-finite', 'error', { at: out.at ? msg(`stage.${out.at === 'combined' ? 'mvp' : out.at}`) : msg('word.the-point') }));
      else f.push(finding('trace.outside.w-zero', 'error', p));
    }
  });
  if (tri && t.inside !== 'all' && t.sharedOutside.length === 0 && !t.notes.includes('no-projection')) f.push(finding('trace.triangle.partly', 'info'));

  if (t.facing) {
    const fc = t.facing;
    if (fc.winding === 'edge-on') f.push(finding('trace.triangle.edge-on', 'error'));
    else {
      const p = { winding: msg(`word.${fc.winding}`), front: msg(frontFace ? `word.${frontFace}` : 'word.unset'), cull: msg(`word.cull-${cull}`), mirrored: fc.mirrored ? msg('trace.triangle.mirrored') : null };
      if (fc.culled) f.push(finding('trace.triangle.culled', 'error', p, fixCode('flip-winding', space ? space.id : null)));
      else f.push(finding(fc.front === null ? 'trace.triangle.winding' : fc.front ? 'trace.triangle.front' : 'trace.triangle.back', 'info', p));
    }
  }

  for (const w of t.whatIf) {
    const px = w.pixels[0];
    const code = w.id.startsWith('transpose') ? fixCode('transpose', space ? space.id : null) : w.id === 'invert-view' ? fixCode('invert-view', space ? space.id : null) : [];
    const stage = w.id.startsWith('transpose-') ? w.id.slice(10) : null;
    f.push(finding(stage ? 'trace.whatif.transpose' : `trace.whatif.${w.id}`, 'warn', {
      name: stage ? msg(`stage.${stage === 'combined' ? 'mvp' : stage}`) : null,
      pixel: px ? msg('trace.whatif.pixel', { x: fmt(px[0], 4), y: fmt(px[1], 4) }) : null,
    }, code));
  }
  if (t.notes.includes('depth-mismatch-gl-on-zo')) f.push(finding('trace.depth-gl-on-zo', 'warn', { api: api ? api.name : '' }, fixCode('depth-zo', space ? space.id : null)));
  if (t.notes.includes('depth-mismatch-zo-on-gl')) f.push(finding('trace.depth-zo-on-gl', 'warn', { api: api ? api.name : '' }));
  if (t.notes.includes('no-projection')) f.push(finding('trace.no-projection', 'info'));

  // a combined matrix given together with its parts: is it the product it should be?
  if (mats.mvp && mats.projection && (mats.view || mats.model)) {
    /** @type {Record<string, Mat4>} */
    const parts = { projection: mats.projection.m };
    if (mats.view) parts.view = mats.view.m;
    if (mats.model) parts.model = mats.model.m;
    const found = matchProduct(mats.mvp.m, parts, 1e-4);
    const names = (/** @type {string[]} */ list) => list.map((x) => x[0].toUpperCase() + x.slice(1)).join(' × ');
    if (!found.length) f.push(finding('trace.product.none', 'warn'));
    else if (found[0].verdict === 'pipeline') f.push(finding('trace.product.ok', 'ok', { order: names(found[0].order) }));
    else if (found[0].verdict === 'reversed') f.push(finding('trace.product.reversed', 'error', { order: names(found[0].order), right: names(found[0].order.slice().reverse()) }));
    else if (found[0].verdict === 'pipeline-transposed') f.push(finding('trace.product.transposed', 'warn', { order: names(found[0].order.slice().reverse()) }));
    else f.push(finding('trace.product.other', 'warn', { order: names(found[0].order), transposed: found[0].transposed.join(', ') || '—' }));
    report.data.product = found.slice(0, 3);
  }

  if (t.visible && !f.some((x) => x.level === 'error')) {
    const pt = t.points[0];
    f.push(finding(tri ? 'trace.visible.triangle' : 'trace.visible', 'ok', { pixel: pt.pixel ? msg('trace.visible.pixel', { x: fmt(pt.pixel[0], 5), y: fmt(pt.pixel[1], 5) }) : null, depth: pt.depth !== null ? n(pt.depth, 5) : '?' }));
    f.push(finding('trace.still-invisible', 'info'));
  }
  report.findings = sortFindings(f);
  report.data.trace = t;
  report.data.matrices = Object.fromEntries(Object.entries(mats).map(([k, v]) => [k, v.m]));
  report.data.points = points;
  report.data.viewport = viewport;
  report.data.space = space ? space.id : null;
  return report;
}
