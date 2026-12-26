// @ts-check
// Saying what a pasted set of numbers is, and what is wrong with it.
//
// explain() reads the text (parse.js), decides which way round a matrix is written (reading.js),
// works out what kind of thing it is — a transform, a projection, a whole camera, a rotation — and
// builds a report: rows of plain facts, the working behind them, and findings for the mistakes
// that can be seen in the numbers themselves.

import { parseText } from './parse.js';
import { readMat4, readMat3x4, mat4FromMat3 } from './reading.js';
import { decomposeAffine, cameraOfView } from './affine.js';
import { readPerspective, readOrthographic, depthResolution, depthRange } from './projection.js';
import { readCamera } from './camera.js';
import { m4upper, m4det, m3det, maxAbs, neg } from './linalg.js';
import { fmt, fmtVec, fmtDeg, float32Step, roundSig } from './numfmt.js';
import { findSpace, findApi, SPACES } from './spaces.js';
import { matrixCode, transformCode, eulerCode, fixCode, CODE_ENGINES } from './codegen.js';
import { msg, row, block, finding, emptyReport, sortFindings } from './report.js';
import { rotationRows, n, v3, aspectName, unitFactor, readViewport } from './explain-common.js';
import { explainQuat, explainEuler, explainVector, explainTRS } from './explain-rotation.js';

/** @typedef {import('./linalg.js').Mat4} Mat4 */

/** Formats that label their columns, and the note that says so. @type {Record<string, string>} */
const AXES_NOTE = { 'godot-transform3d': 'note.layout.godot-transform3d', 'godot-basis': 'note.layout.godot-basis', 'godot-projection': 'note.layout.godot-projection' };
/** @typedef {import('./report.js').Report} Report */
/** @typedef {import('./report.js').Msg} Msg */
/** @typedef {import('./report.js').Row} Row */
/** @typedef {import('./spaces.js').Space} Space */
/** @typedef {import('./parse.js').Parsed} Parsed */

/**
 * @typedef {object} ExplainOptions
 * @property {string} [as]      what the numbers are, when you know: 'model' | 'view' | 'projection' | 'mvp' | 'quaternion' | 'euler' | 'point' | 'direction'
 * @property {string} [from]    the engine or library they come from: 'unity' | 'unreal' | 'blender' | 'three' | 'godot' | 'opengl' | 'directx' | 'roblox' | 'gltf'
 * @property {string} [layout]  for a matrix: 'row-major' (as on paper, translation in the right-hand column) or 'column-major' (translation in the last four numbers)
 * @property {string} [api]     the graphics API a projection is used with: 'opengl' | 'directx' | 'vulkan' | 'metal' | 'webgpu'
 * @property {'deg' | 'rad'} [unit]   for angles
 * @property {'xyzw' | 'wxyz'} [quatOrder]
 * @property {string} [eulerOrder]    an order such as 'YXZ', in the engine's own notation
 * @property {string | { width: number, height: number }} [viewport]  the size of the picture, e.g. "1920x1080": checked against a projection's aspect ratio
 * @property {string[] | string} [code]  the engines to write code for: names, one name, or 'all'
 *
 * @typedef {object} Context
 * @property {Parsed} parsed
 * @property {ExplainOptions} opts
 * @property {Space | null} space
 * @property {boolean} spaceTold     the engine was named, not guessed from the look of the text
 * @property {import('./spaces.js').Api | null} api
 * @property {number} noise          how far each number may be off
 * @property {string[]} codeEngines
 */

/** @param {string | undefined} layout @returns {'as-written' | 'transposed' | null} */
export function layoutOption(layout) {
  if (!layout) return null;
  const k = String(layout).toLowerCase().replace(/[\s_-]+/g, '');
  if (['rows', 'row', 'rowmajor', 'aswritten', 'paper'].includes(k)) return 'as-written';
  if (['columns', 'column', 'columnmajor', 'colmajor', 'cols', 'transposed', 'gl', 'opengl'].includes(k)) return 'transposed';
  throw new RangeError(`Unknown layout "${layout}". Use row-major or column-major.`);
}

/**
 * @param {string | ArrayLike<number>} input  pasted text, or the numbers themselves
 * @param {ExplainOptions} [opts]
 * @returns {Report}
 */
export function explain(input, opts = {}) {
  /** @type {Parsed} */
  let parsed;
  if (typeof input === 'string') parsed = parseText(input);
  else {
    const numbers = Array.from(input, Number);
    parsed = parseText(numbers.map((x) => (Number.isFinite(x) ? String(x) : Number.isNaN(x) ? 'nan' : x > 0 ? 'inf' : '-inf')).join(' '));
  }
  if (opts.from && !findSpace(opts.from)) throw new RangeError(`Unknown engine "${opts.from}". Known: ${Object.keys(SPACES).join(', ')}.`);
  if (opts.api && !findApi(opts.api)) throw new RangeError(`Unknown graphics API "${opts.api}". Known: opengl, directx, vulkan, metal, webgpu.`);
  const told = findSpace(opts.from);
  const space = told || findSpace(parsed.space);
  /** @type {Context} */
  const ctx = {
    parsed, opts, space, spaceTold: !!told,
    api: findApi(opts.api),
    noise: parsed.epsilon || 0,
    codeEngines: codeEnginesFor(opts.code, space),
  };
  const as = (opts.as || '').toLowerCase();
  const want = { quaternion: 'quat', quat: 'quat', euler: 'euler', angles: 'euler', rotation: 'euler', point: 'vec3', position: 'vec3', direction: 'vec3', vector: 'vec3', vec: 'vec3' }[as];

  /** @type {Report} */
  let report;
  const count = parsed.numbers.length;
  let kind = parsed.kind;
  if (want === 'quat' && count === 4) kind = 'quat';
  if (want === 'euler' && count === 3) kind = 'euler';
  if (want === 'vec3' && (count === 3 || count === 4)) kind = count === 3 ? 'vec3' : 'vec4';

  if (kind === 'empty' || kind === 'unknown') report = explainNothing(ctx);
  else if (kind === 'mat4') report = explainMat4(ctx, parsed.numbers, opts.layout ? layoutOption(opts.layout) : parsed.layout || (told ? told.printed : null), opts.layout ? 'option' : parsed.layout ? 'format' : told ? 'engine' : null);
  else if (kind === 'mat3') report = explainMat3(ctx);
  else if (kind === 'mat3x4') report = explainMat3x4(ctx);
  else if (kind === 'quat') report = explainQuat(ctx);
  else if (kind === 'euler') report = explainEuler(ctx);
  else if (kind === 'vec3' || kind === 'vec4') report = explainVector(ctx, as === 'direction');
  else if (kind === 'trs' || kind === 'pose') report = explainTRS(ctx, (m) => affinePart(ctx, emptyReport('matrix', msg('what.matrix')), m, 'model'));
  else if (kind === 'mat2d') report = explain2d(ctx);
  else report = explainNothing(ctx);

  report.findings = sortFindings(report.findings);
  report.data.input = { kind: parsed.kind, count, format: parsed.format, engine: space ? space.id : null, numbers: parsed.numbers };
  return report;
}

// ───────────────────────────────────────── nothing usable ─────────────────────────────────────────

/** @param {Context} ctx @returns {Report} */
function explainNothing(ctx) {
  const { parsed } = ctx;
  const report = emptyReport('none', msg('what.nothing'));
  if (parsed.problems.includes('collapsed')) report.findings.push(finding('input.collapsed', 'error'));
  else if (parsed.problems.includes('empty')) report.findings.push(finding('input.empty', 'error'));
  else if (parsed.problems.includes('no-numbers')) report.findings.push(finding('input.no-numbers', 'error'));
  else report.findings.push(finding('input.count', 'error', { count: parsed.numbers.length }));
  return report;
}

// ───────────────────────────────────────────── matrices ─────────────────────────────────────────────

/** @param {'as-written' | 'transposed'} l */
const layoutMsg = (l) => msg(l === 'as-written' ? 'layout.as-written' : 'layout.transposed');

/**
 * @param {Context} ctx @param {number[]} numbers
 * @param {'as-written' | 'transposed' | null} told
 * @param {'option' | 'format' | 'engine' | null} source
 * @returns {Report}
 */
function explainMat4(ctx, numbers, told, source) {
  const report = emptyReport('matrix', msg('what.matrix'));
  const bad = numbers.map((x, i) => (Number.isFinite(x) ? -1 : i)).filter((i) => i >= 0);
  if (bad.length) {
    report.what = msg('what.matrix-broken');
    report.blocks.push(block('grid', 'block.as-written', { grid: { size: 4, values: numbers.slice() } }));
    report.findings.push(finding('value.not-finite', 'error', {
      count: bad.length,
      cells: bad.slice(0, 6).map((i) => `[${Math.floor(i / 4) + 1}, ${(i % 4) + 1}]`).join(' ') + (bad.length > 6 ? ' …' : ''),
      what: numbers.some((x) => Number.isNaN(x)) ? 'NaN' : '∞',
    }));
    return report;
  }

  const reading = readMat4(numbers, { layout: told, noise: ctx.noise });
  let M = reading.m;
  // a format that names its columns (Godot's X, Y, Z, O) cannot be "the other way round"
  const axesNote = AXES_NOTE[ctx.parsed.format || ''];
  const sourceMsg = source === 'option' ? msg('source.option') : source === 'format' ? msg('source.format', { format: ctx.parsed.format || '' }) : source === 'engine' ? msg('source.engine', { engine: ctx.space ? ctx.space.name : '' }) : null;

  if (axesNote) report.notes.push(msg(axesNote));
  else if (reading.confidence === 'same') report.notes.push(msg('note.layout.same'));
  else if (reading.mismatch && reading.other) {
    // the numbers plainly say the opposite of what they were described as
    M = reading.other;
    report.notes.push(msg('note.layout.mismatch', { used: layoutMsg(reading.layout === 'as-written' ? 'transposed' : 'as-written') }));
    report.findings.push(finding('layout.mismatch', 'error', {
      source: sourceMsg, told: msg(`layout.short.${reading.layout}`), found: msg(`layout.short.${reading.layout === 'as-written' ? 'transposed' : 'as-written'}`),
      row: fmtVec([reading.m[12], reading.m[13], reading.m[14], reading.m[15]], 5, 0),
    }, fixCode('transpose', ctx.space ? ctx.space.id : null)));
  } else if (reading.confidence === 'told') report.notes.push(msg('note.layout.told', { how: layoutMsg(reading.layout), source: sourceMsg }));
  else if (reading.confidence === 'assumed') report.notes.push(msg('note.layout.assumed', { how: layoutMsg(reading.layout) }));
  else report.notes.push(msg('note.layout.detected', { how: layoutMsg(reading.layout), evidence: msg(`evidence.${reading.evidence}`) }));
  if (ctx.noise > 0) report.notes.push(msg('note.noise', { noise: fmt(ctx.noise, 1) }));

  report.data.matrix = M;
  report.data.layout = { layout: reading.mismatch ? (reading.layout === 'as-written' ? 'transposed' : 'as-written') : reading.layout, confidence: reading.confidence, mismatch: reading.mismatch };
  junkCheck(report, numbers);
  return classify(ctx, report, M);
}

/** Values that no one types and no formula makes: the mark of memory that was never set. @param {Report} report @param {number[]} numbers */
function junkCheck(report, numbers) {
  const huge = numbers.filter((x) => Math.abs(x) > 1e18).length;
  const tiny = numbers.filter((x) => x !== 0 && Math.abs(x) < 1e-30).length;
  if (huge || tiny) report.findings.push(finding('value.junk', 'warn', { huge, tiny }));
}

/** @param {Context} ctx @param {Report} report @param {Mat4} M @returns {Report} */
function classify(ctx, report, M) {
  const as = (ctx.opts.as || '').toLowerCase();
  const size = Math.max(maxAbs(M), 1e-30);
  const tol = Math.max(1.2 * ctx.noise, 4e-7 * size);
  const bottomZero = Math.abs(M[12]) <= tol && Math.abs(M[13]) <= tol && Math.abs(M[14]) <= tol;
  const grid = () => block('grid', 'block.matrix', { grid: { size: 4, values: M.slice() } });

  if (bottomZero) {
    if (Math.abs(M[15]) <= tol) {
      report.what = msg('what.matrix-broken');
      report.blocks.push(grid());
      report.findings.push(finding('matrix.w-zero', 'error'));
      return report;
    }
    if (Math.abs(M[15] - 1) > tol) {
      report.findings.push(finding('affine.w-not-one', 'warn', { w: n(M[15]), inv: n(1 / M[15]) }));
      M = /** @type {Mat4} */ (M.map((x) => x / M[15]));
    }
    report.blocks.push(grid());
    if (as === 'projection' || as === 'mvp' || as === 'viewprojection' || as === 'vp') {
      const look = ctx.spaceTold && ctx.space ? ctx.space.viewLook : null;
      const o = as === 'projection' ? pickProjection(ctx, (depth) => readOrthographic(M, { noise: ctx.noise, depth, look })) : null;
      if (o) return projectionPart(ctx, report, M, o.p, o.mismatch);
      const cam = readCamera(M, { noise: ctx.noise, depth: ctx.api ? ctx.api.depth : null });
      if (cam) return cameraPart(ctx, report, M, cam);
    }
    return affinePart(ctx, report, M, as === 'view' ? 'view' : as === 'model' || as === 'world' ? 'model' : 'auto');
  }

  report.blocks.push(grid());
  const p = pickProjection(ctx, (depth) => readPerspective(M, { noise: ctx.noise, depth }));
  if (p) return projectionPart(ctx, report, M, p.p, p.mismatch);
  const cam = readCamera(M, { noise: ctx.noise, depth: ctx.api ? ctx.api.depth : null });
  // crooked axes and a depth row that points somewhere else: nothing about it says camera
  if (cam && !(cam.issues.includes('skewed') && cam.issues.includes('depth-unusual'))) return cameraPart(ctx, report, M, cam);
  report.what = msg('what.matrix-unknown');
  report.findings.push(finding('matrix.unknown', 'warn', { row: fmtVec([M[12], M[13], M[14], M[15]], 5, tol), det: n(m4det(M)) }));
  return report;
}

/**
 * Read a projection twice: by its own numbers, and as the graphics API will treat it. When the
 * numbers clearly belong to the other depth range, the matrix's own reading is the one to show —
 * and the difference is the finding.
 * @param {Context} ctx
 * @param {(depth: 'gl' | 'zo' | null) => import('./projection.js').Projection | null} read
 * @returns {{ p: import('./projection.js').Projection, mismatch: 'gl-on-zo' | 'zo-on-gl' | null } | null}
 */
function pickProjection(ctx, read) {
  const free = read(null);
  if (!free) return null;
  if (!ctx.api) return { p: free, mismatch: null };
  const own = free.depth.confidence === 'likely' && Number.isFinite(free.depth.near) && !free.issues.length ? (free.depth.convention.startsWith('gl') ? 'gl' : 'zo') : null;
  if (own && own !== ctx.api.depth) return { p: free, mismatch: own === 'gl' ? 'gl-on-zo' : 'zo-on-gl' };
  return { p: read(ctx.api.depth) || free, mismatch: null };
}

/**
 * The engines to write code for: the ones asked for, else the one the numbers come from, else three common ones.
 * @param {string[] | string | undefined} code @param {import('./spaces.js').Space | null} space
 */
function codeEnginesFor(code, space) {
  const names = (Array.isArray(code) ? code : String(code ?? '').split(',')).map((s) => String(s).trim().toLowerCase()).filter(Boolean);
  if (!names.length) return space ? [space.id] : ['three', 'unity', 'opengl'];
  if (names.includes('all')) return [...CODE_ENGINES];
  return [...new Set(names.map((name) => {
    const sp = findSpace(name);
    const id = sp ? sp.id : name;
    if (!CODE_ENGINES.includes(id)) throw new RangeError(`Unknown engine "${name}" to write code for. Known: ${CODE_ENGINES.join(', ')}, or all.`);
    return id;
  }))];
}

/** @param {Context} ctx @param {Mat4} M @param {{ position: number[], quat: number[], scale: number[] } | null} trs */
function codeFor(ctx, M, trs) {
  /** @type {import('./report.js').Code[]} */
  const out = [];
  for (const id of ctx.codeEngines) {
    const sp = findSpace(id);
    const t = trs && sp ? transformCode(trs, sp) : null;
    if (t) out.push(t);
    const c = matrixCode(M, sp ? sp.id : id);
    if (c) out.push(c);
  }
  return out;
}

/**
 * A matrix whose bottom row is (0, 0, 0, 1): it moves, turns and stretches, nothing else.
 * @param {Context} ctx @param {Report} report @param {Mat4} M @param {'auto' | 'model' | 'view'} role
 * @returns {Report}
 */
export function affinePart(ctx, report, M, role) {
  const a = decomposeAffine(M, { noise: ctx.noise });
  const engine = ctx.space ? ctx.space.id : null;
  const clean = Math.max(4 * ctx.noise, 1e-9 * Math.max(maxAbs(M), 1));
  report.data.affine = a;
  report.what = role === 'view' ? msg('what.view') : msg(`what.affine.${a.kind}`);

  // ── the transform itself ──
  /** @type {Row[]} */
  const rows = [row('label.position', v3(a.translation, clean, 6))];
  /** @type {string[]} */
  let gimbal = [];
  if (a.rotation) {
    const r = rotationRows(a.rotation, { space: ctx.space, namedOrder: ctx.opts.eulerOrder || null });
    rows.push(...r.rows);
    gimbal = r.gimbal;
    rows.push(row('label.scale', v3(a.scale, clean, 6), a.mirrored ? msg('hint.mirrored') : a.uniform && a.hasScale ? msg('hint.uniform') : undefined));
    if (a.shear) rows.push(row('label.shear', `xy=${n(a.shear.xy, 4)}  xz=${n(a.shear.xz, 4)}  yz=${n(a.shear.yz, 4)}`));
  }
  const math = [msg('math.affine.parts'), msg('math.affine.det', { det: n(a.det) })];
  if (a.rotation) math.push(msg('math.affine.scale'), msg('math.affine.rotation'));
  const transformBlock = block('transform', 'block.transform', { rows, math });

  // ── the same numbers as a view matrix ──
  const cam = cameraOfView(a);
  /** @type {import('./report.js').Block | null} */
  let viewBlock = null;
  if (cam && (role !== 'model') && (a.hasTranslation || a.hasRotation)) {
    const look = ctx.spaceTold && ctx.space ? ctx.space.viewLook : -1;
    const toward = look < 0 ? neg(cam.back) : cam.back;
    viewBlock = block('view', 'block.as-view', {
      rows: [
        row('label.camera-position', v3(cam.position, clean, 6)),
        row('label.looks-toward', v3(toward, 5e-7, 4), ctx.spaceTold && ctx.space ? msg(look < 0 ? 'hint.look-neg-z-engine' : 'hint.look-pos-z-engine', { engine: ctx.space.name }) : msg('hint.look-neg-z')),
        row('label.up', v3(cam.up, 5e-7, 4)),
        row('label.right', v3(cam.right, 5e-7, 4)),
      ],
      math: [msg('math.view.position'), msg('math.view.axes')],
      alternative: role !== 'view',
    });
    report.data.viewCamera = { position: cam.position, toward, up: cam.up, right: cam.right };
  }
  if (role === 'view' && viewBlock) report.blocks.push(viewBlock, { ...transformBlock, alternative: true, title: msg('block.as-transform') });
  else { report.blocks.push(transformBlock); if (viewBlock) report.blocks.push(viewBlock); }

  // ── an axis-aligned stretch and move is also what an orthographic projection looks like ──
  if (role !== 'view' && role !== 'model' && !a.hasRotation && a.rotation && (!a.uniform || a.mirrored)) {
    const o = readOrthographic(M, { noise: ctx.noise, depth: ctx.api ? ctx.api.depth : null });
    if (o && o.depth.far > o.depth.near) {
      report.blocks.push(block('ortho', 'block.as-orthographic', {
        rows: [
          row('label.box-x', `${n(o.left)} … ${n(o.right)}`), row('label.box-y', `${n(o.bottom)} … ${n(o.top)}`),
          row('label.near', n(o.depth.near)), row('label.far', n(o.depth.far)),
          row('label.depth-range', msg(`value.depth.${o.depth.convention}`)),
        ],
        alternative: true,
      }));
      report.findings.push(finding('affine.maybe-orthographic', 'info'));
    }
  }

  // ── what the numbers give away ──
  const f = report.findings;
  const before = f.length;
  if (a.kind === 'singular') {
    const flat = [0, 1, 2].filter((i) => Math.abs(a.scale[i]) <= 1e-9 * Math.max(...a.scale.map(Math.abs), 1e-30)).map((i) => 'XYZ'[i]);
    f.push(finding('affine.singular', 'error', { axes: flat.length ? msg('affine.singular.axes', { axes: flat.join(', ') }) : null, det: n(a.det) }));
  } else {
    if (a.shear) {
      if (a.rowsOrthogonal) f.push(finding('affine.scale-after-rotation', 'warn'));
      else f.push(finding('affine.shear', 'warn', { xy: n(a.shear.xy, 4), xz: n(a.shear.xz, 4), yz: n(a.shear.yz, 4) }));
    }
    if (a.drift > 0) f.push(finding('affine.drift', 'warn', { drift: fmt(a.drift, 2) }, fixCode('orthonormalize', engine)));
    if (a.mirrored) {
      const axis = 'XYZ'[a.scale.findIndex((s) => s < 0)] || '?';
      if (role === 'view') f.push(finding('view.mirrored', 'warn', { axis }));
      else f.push(finding('affine.mirrored', 'warn', { axis }, fixCode('flip-winding', engine)));
    }
    if (role === 'view' && a.hasScale && !a.mirrored) f.push(finding('view.scaled', 'warn', { scale: v3(a.scale, clean, 5) }));
    if (role !== 'view' && a.hasScale && !a.uniform && !a.shear) f.push(finding('affine.nonuniform', 'info', { scale: v3(a.scale, clean, 5) }, fixCode('normal-matrix', engine)));
    if (a.uniform && a.hasScale && !a.mirrored) {
      const u = unitFactor(Math.abs(a.scale[0]));
      if (u) f.push(finding('affine.unit-scale', 'info', { factor: n(Math.abs(a.scale[0])), from: u.from, to: u.to }));
    }
  }
  const far = Math.max(...a.translation.map(Math.abs));
  if (far >= 1e4) {
    const step = float32Step(far);
    f.push(finding('affine.far-origin', far >= 1e5 ? 'warn' : 'info', { distance: fmt(far, 3), step: fmt(step, 2), mm: fmt(step * 1000, 2) }));
  }
  if (gimbal.length) f.push(finding('euler.gimbal', 'info', { engines: gimbal.join(', ') }));
  if (f.length === before && !f.some((x) => x.level === 'error' || x.level === 'warn')) f.push(finding(role === 'view' ? 'view.ok' : 'affine.ok', 'ok'));

  const trs = a.rotation && !a.shear && a.quat ? { position: a.translation, quat: a.quat, scale: a.scale } : null;
  report.code = codeFor(ctx, M, trs);
  if (a.rotation && ctx.space && !a.shear && ctx.codeEngines.includes(ctx.space.id)) { const e = eulerCode(a.rotation, ctx.space); if (e) report.code.push(e); }
  return report;
}

/**
 * @param {Context} ctx @param {Report} report @param {Mat4} M @param {import('./projection.js').Projection} p
 * @param {'gl-on-zo' | 'zo-on-gl' | null} mismatch  the graphics API clips a different depth range from the one this matrix fills
 * @returns {Report}
 */
function projectionPart(ctx, report, M, p, mismatch) {
  const engine = ctx.space ? ctx.space.id : null;
  const d = p.depth;
  const persp = p.type === 'perspective';
  report.what = msg(persp ? 'what.perspective' : 'what.orthographic');
  report.data.projection = p;
  /** @type {Row[]} */
  const rows = [];
  const hasDepth = Number.isFinite(d.near);
  if (persp) {
    rows.push(row('label.fov-vertical', fmtDeg(p.fovY, 4)), row('label.fov-horizontal', fmtDeg(p.fovX, 4)));
    const name = aspectName(p.aspect);
    rows.push(row('label.aspect', n(p.aspect, 4), name ? msg('hint.aspect-name', { name }) : undefined));
  } else {
    rows.push(row('label.box-x', `${n(p.left)} … ${n(p.right)}`, msg('hint.width', { w: n(p.right - p.left) })));
    rows.push(row('label.box-y', `${n(p.bottom)} … ${n(p.top)}`, msg('hint.height', { h: n(p.top - p.bottom) })));
  }
  if (hasDepth) {
    rows.push(row('label.near', n(d.near)));
    rows.push(row('label.far', d.far === Infinity ? msg('value.infinite') : d.rough ? `≈ ${n(roundSig(d.far, 2))}` : n(d.far), d.rough ? msg('hint.rough') : undefined));
    rows.push(row('label.depth-range', msg(`value.depth.${d.convention}`), d.confidence === 'told' ? msg('hint.told-by-api') : d.confidence === 'assumed' ? msg('hint.assumed') : undefined));
  }
  rows.push(row('label.looks-down', msg(p.look < 0 ? 'value.look-neg-z' : 'value.look-pos-z')));
  if (persp && p.offCenter) rows.push(row('label.off-center', `(${n(p.ox, 4)}, ${n(p.oy, 4)})`, msg('hint.off-center')));

  const math = persp
    ? [msg('math.proj.shape'), msg('math.proj.fov', { sy: n(Math.abs(p.sy)), fov: fmtDeg(p.fovY, 4) }), msg('math.proj.aspect', { sx: n(Math.abs(p.sx)), sy: n(Math.abs(p.sy)), aspect: n(p.aspect, 4) }), msg('math.proj.depth', { k: n(d.k), B: n(d.B) }), msg(`math.proj.planes.${d.convention}`)]
    : [msg('math.ortho.shape'), msg('math.ortho.box')];
  report.blocks.push(block('projection', 'block.projection', { rows, math }));

  const f = report.findings;
  const before = f.length;
  if (p.issues.includes('depth-constant')) f.push(finding('proj.depth-constant', 'error'));
  if (p.issues.includes('near-not-positive')) f.push(finding('proj.near-not-positive', 'error', { near: n(d.near) }));
  if (p.issues.includes('far-not-beyond-near') && !p.issues.includes('near-not-positive')) f.push(finding('proj.far-not-beyond-near', 'error', { near: n(d.near), far: n(d.far) }));
  if (p.issues.includes('w-scale')) f.push(finding('proj.w-scale', 'info', { w: n(p.wScale) }));
  if (p.fovDegreesBug !== null) f.push(finding('proj.fov-degrees', 'error', { deg: n(p.fovDegreesBug), got: fmtDeg(p.fovY, 4), flipped: p.flipY ? msg('proj.fov-degrees.flipped') : null }, fixCode('radians', engine, { degrees: p.fovDegreesBug })));
  else if (persp) {
    if (p.fovY < (3 * Math.PI) / 180) f.push(finding('proj.fov-narrow', 'warn', { fov: fmtDeg(p.fovY, 3) }));
    if (p.fovY > (150 * Math.PI) / 180) f.push(finding('proj.fov-wide', 'warn', { fov: fmtDeg(p.fovY, 4) }));
  }
  if (p.fovDegreesBug === null) {
    const yDown = ctx.api && ctx.api.ndcY === 'down';
    if (p.flipY && !yDown) f.push(finding('proj.flip-y', ctx.api ? 'warn' : 'info'));
    if (!p.flipY && yDown) f.push(finding('proj.vulkan-no-flip', 'warn'));
    if (p.flipX) f.push(finding('proj.flip-x', 'warn'));
  }
  if (persp && p.offCenter) {
    const big = Math.max(Math.abs(p.ox), Math.abs(p.oy));
    f.push(finding(big < 0.01 ? 'proj.jitter' : 'proj.off-center', 'info', { ox: n(p.ox, 3), oy: n(p.oy, 3) }));
  }
  const viewport = readViewport(ctx.opts.viewport);
  if (viewport) {
    const va = viewport.width / viewport.height;
    if (Math.abs(va - p.aspect) > 0.01 * va) f.push(finding('proj.aspect-mismatch', 'warn', { aspect: n(p.aspect, 4), viewport: `${viewport.width}×${viewport.height}`, va: n(va, 4), stretch: n(va / p.aspect, 3) }));
  }
  if (hasDepth && !p.issues.length) {
    if (mismatch && ctx.api) {
      // where the depth this matrix produces crosses the edge of the range the API keeps
      const edge = mismatch === 'gl-on-zo' ? 0 : -1;
      const at = persp ? d.B / (edge - d.k) : (edge - d.B) / d.k;
      f.push(finding(`proj.${mismatch}`, 'warn', { api: ctx.api.name, near: n(d.near), at: n(at) }, mismatch === 'gl-on-zo' ? fixCode('depth-zo', engine) : []));
    }
    if (d.reversed) f.push(finding('proj.reversed', 'info'));
    if (persp && d.far === Infinity) f.push(finding('proj.infinite-far', 'info'));
    if (d.alternatives.length && d.confidence !== 'told' && !mismatch) {
      const alt = d.alternatives[0];
      f.push(finding('proj.convention-ambiguous', 'info', { now: msg(`value.depth.${d.convention}`), alt: msg(`value.depth.${alt.convention}`), near: n(alt.near), far: alt.far === Infinity ? '∞' : n(alt.far) }));
    }
    depthPrecision(report, p);
    if (ctx.spaceTold && ctx.space && persp && ctx.space.viewLook !== p.look) f.push(finding('proj.look-mismatch', 'warn', { engine: ctx.space.name, engineAxis: ctx.space.viewLook < 0 ? '−Z' : '+Z', axis: p.look < 0 ? '−Z' : '+Z' }));
  }
  if (!f.slice(before).some((x) => x.level === 'error' || x.level === 'warn')) f.push(finding('proj.ok', 'ok'));
  report.code = codeFor(ctx, M, null);
  return report;
}

/** How finely the depth buffer separates surfaces, as rows and — when it is coarse — as a finding. @param {Report} report @param {import('./projection.js').Projection} p */
function depthPrecision(report, p) {
  const d = p.depth;
  if (!(d.near > 0)) return;
  const persp = p.type === 'perspective';
  const farEnd = Number.isFinite(d.far) ? d.far : d.near * 1e5;
  /** @type {number[]} */
  const at = [];
  if (persp) { for (let x = d.near * 10; x < farEnd * 0.999; x *= 10) at.push(x); at.push(farEnd); }
  else at.push((d.near + d.far) / 2);
  const bits = d.reversed ? 32 : 24;
  const rows = at.slice(-5).map((x) => row(msg('label.at-distance', { d: fmt(x, 3) }), msg('value.depth-step', { step: fmt(depthResolution(p, x, bits), 2) })));
  report.blocks.push(block('depth', msg(d.reversed ? 'block.depth-precision-float' : 'block.depth-precision'), { rows, math: [msg(persp ? 'math.depth.step' : 'math.depth.step-ortho')] }));
  // without a far plane there is no intended range to judge the near plane against
  if (!persp || d.reversed || !Number.isFinite(d.far)) return;
  const ratio = d.far / d.near;
  const stepFar = depthResolution(p, farEnd, 24);
  const range = depthRange(d.convention);
  // the distance by which half of all depth values are used up
  const mid = (range.near + range.far) / 2;
  const half = d.B / (mid - d.k);
  if (ratio >= 5e3) report.findings.push(finding('proj.depth-precision', ratio >= 5e4 ? 'warn' : 'info', { ratio: fmt(roundSig(ratio, d.rough ? 2 : 3), 3), far: fmt(d.rough ? roundSig(farEnd, 2) : farEnd, 3), step: fmt(stepFar, 2), half: fmt(half, 3), near: n(d.near), near10: n(d.near * 10) }));
}

/**
 * A matrix with a whole camera inside: projection × view, perhaps × model.
 * @param {Context} ctx @param {Report} report @param {Mat4} M @param {import('./camera.js').Camera} cam
 * @returns {Report}
 */
function cameraPart(ctx, report, M, cam) {
  const persp = cam.type === 'perspective';
  const scaled = Math.abs(cam.unitScale - 1) > 1e-5;
  report.what = msg(persp ? (scaled ? 'what.mvp' : 'what.viewprojection') : 'what.viewprojection-ortho');
  report.data.camera = cam;
  /** @type {Row[]} */
  const rows = [];
  if (cam.position) rows.push(row(persp ? 'label.camera-position' : 'label.box-centre', v3(cam.position, 1e-9, 6)));
  rows.push(row('label.looks-toward', v3(cam.forward, 5e-7, 4)), row('label.up', v3(cam.up, 5e-7, 4)), row('label.right', v3(cam.right, 5e-7, 4)));
  if (persp) {
    rows.push(row('label.fov-vertical', fmtDeg(cam.fovY, 4)), row('label.fov-horizontal', fmtDeg(cam.fovX, 4)));
    const name = aspectName(cam.aspect);
    rows.push(row('label.aspect', n(cam.aspect, 4), name ? msg('hint.aspect-name', { name }) : undefined));
  } else rows.push(row('label.box-size', `${n(2 / cam.sx)} × ${n(2 / cam.sy)}`));
  const d = cam.depth;
  if (d && Number.isFinite(d.near)) {
    const u = cam.unitScale;
    rows.push(row('label.near', n(d.near * u), scaled ? msg('hint.object-units', { v: n(d.near) }) : undefined));
    rows.push(row('label.far', d.far === Infinity ? msg('value.infinite') : n(d.far * u), scaled && d.far !== Infinity ? msg('hint.object-units', { v: n(d.far) }) : undefined));
    rows.push(row('label.depth-range', msg(`value.depth.${d.convention}`), d.confidence === 'told' ? msg('hint.told-by-api') : d.confidence === 'assumed' ? msg('hint.assumed') : undefined));
  }
  if (scaled) rows.push(row('label.includes-scale', n(cam.unitScale), msg('hint.includes-scale')));
  rows.push(row('label.handedness', msg(cam.parity === 'right' ? 'value.parity-right' : 'value.parity-left')));
  report.blocks.push(block('camera', 'block.camera', { rows, math: [msg('math.cam.rows'), msg('math.cam.position'), msg('math.cam.fov'), msg('math.cam.depth')] }));

  const f = report.findings;
  const before = f.length;
  if (cam.issues.includes('skewed')) f.push(finding('cam.skewed', 'warn'));
  if (cam.issues.includes('depth-unusual')) f.push(finding('cam.depth-unusual', 'info'));
  if (cam.issues.includes('depth-constant')) f.push(finding('proj.depth-constant', 'error'));
  if (cam.issues.includes('near-not-positive')) f.push(finding('proj.near-not-positive', 'error', { near: d ? n(d.near) : '?' }));
  if (cam.issues.includes('far-not-beyond-near') && !cam.issues.includes('near-not-positive')) f.push(finding('proj.far-not-beyond-near', 'error', { near: d ? n(d.near) : '?', far: d ? n(d.far) : '?' }));
  if (!cam.position) f.push(finding('cam.no-position', 'warn'));
  if (scaled) f.push(finding('cam.scaled', 'info', { scale: n(cam.unitScale) }));
  if (d && d.reversed) f.push(finding('proj.reversed', 'info'));
  if (persp && d && Number.isFinite(d.near) && d.near > 0 && !d.reversed && Number.isFinite(d.far)) {
    const ratio = d.far / d.near;
    if (ratio >= 5e4) f.push(finding('cam.depth-ratio', 'warn', { ratio: fmt(ratio, 2), near: n(d.near * cam.unitScale) }));
  }
  if (persp) {
    if (cam.fovY < (3 * Math.PI) / 180) f.push(finding('proj.fov-narrow', 'warn', { fov: fmtDeg(cam.fovY, 3) }));
    if (cam.fovY > (150 * Math.PI) / 180) f.push(finding('proj.fov-wide', 'warn', { fov: fmtDeg(cam.fovY, 4) }));
  }
  if (!f.slice(before).some((x) => x.level === 'error' || x.level === 'warn')) f.push(finding('cam.ok', 'ok'));
  report.code = codeFor(ctx, M, null);
  return report;
}

// ─────────────────────────────────── nine and twelve numbers ───────────────────────────────────

/** @param {Context} ctx @returns {Report} */
function explainMat3(ctx) {
  const { parsed } = ctx;
  const told = ctx.opts.layout ? layoutOption(ctx.opts.layout) : parsed.layout || (ctx.spaceTold && ctx.space ? ctx.space.printed : null);
  const nine = parsed.numbers;
  const asRows = mat4FromMat3(nine);
  const M = told === 'transposed' ? mat4FromMat3([nine[0], nine[3], nine[6], nine[1], nine[4], nine[7], nine[2], nine[5], nine[8]]) : asRows;
  const report = emptyReport('matrix', msg('what.matrix'));
  if (nine.some((x) => !Number.isFinite(x))) {
    report.what = msg('what.matrix-broken');
    report.findings.push(finding('value.not-finite', 'error', { count: nine.filter((x) => !Number.isFinite(x)).length, cells: '', what: nine.some((x) => Number.isNaN(x)) ? 'NaN' : '∞' }));
    return report;
  }
  const symmetric = [1, 2, 5].every((i, k) => Math.abs(nine[i] - nine[[3, 6, 7][k]]) <= Math.max(8 * ctx.noise, 1e-9));
  const axesNote = AXES_NOTE[parsed.format || ''];
  report.notes.push(axesNote ? msg(axesNote) : symmetric ? msg('note.layout.same') : told ? msg('note.layout.told', { how: told === 'transposed' ? msg('layout3.transposed') : msg('layout3.as-written'), source: ctx.opts.layout ? msg('source.option') : parsed.layout ? msg('source.format', { format: parsed.format || '' }) : msg('source.engine', { engine: ctx.space ? ctx.space.name : '' }) }) : msg('note.layout.assumed-3x3'));
  report.blocks.push(block('grid', 'block.matrix', { grid: { size: 3, values: m4upper(M) } }));
  report.data.matrix = M;
  const out = affinePart(ctx, report, M, 'model');
  out.blocks = out.blocks.filter((b) => b.id !== 'view');
  // a 3x3 has no position to show
  for (const b of out.blocks) b.rows = b.rows.filter((r) => r.label.id !== 'label.position');
  if (m3det(m4upper(M)) !== 0) out.what = msg(`what.mat3.${/** @type {any} */ (out.data.affine).kind}`);
  // nine numbers have no bottom row to praise
  for (const f of out.findings) if (f.id === 'affine.ok') f.id = 'mat3.ok';
  return out;
}

/** @param {Context} ctx @returns {Report} */
function explainMat3x4(ctx) {
  const { parsed } = ctx;
  const report = emptyReport('matrix', msg('what.matrix'));
  if (parsed.numbers.some((x) => !Number.isFinite(x))) {
    report.what = msg('what.matrix-broken');
    report.findings.push(finding('value.not-finite', 'error', { count: parsed.numbers.filter((x) => !Number.isFinite(x)).length, cells: '', what: parsed.numbers.some((x) => Number.isNaN(x)) ? 'NaN' : '∞' }));
    return report;
  }
  const shape = parsed.rows && parsed.rows.length === 3 && parsed.rows.every((r) => r.length === 4) ? [3, 4] : parsed.rows && parsed.rows.length === 4 && parsed.rows.every((r) => r.length === 3) ? [4, 3] : null;
  const r = readMat3x4(parsed.numbers, { format: parsed.format, shape: /** @type {any} */ (shape), noise: ctx.noise });
  report.notes.push(msg(`note.layout12.${r.layout}`, { confidence: msg(`confidence.${r.confidence}`) }));
  report.blocks.push(block('grid', 'block.matrix', { grid: { size: 4, values: r.m.slice() } }));
  report.data.matrix = r.m;
  report.data.layout = { layout: r.layout, confidence: r.confidence };
  return affinePart(ctx, report, r.m, (ctx.opts.as || '') === 'view' ? 'view' : 'auto');
}

/** A CSS / canvas 2D matrix(a, b, c, d, e, f). @param {Context} ctx @returns {Report} */
function explain2d(ctx) {
  const [a, b, c, d, e, f] = ctx.parsed.numbers;
  const report = emptyReport('matrix', msg('what.matrix2d'));
  const sx = Math.hypot(a, b), det = a * d - b * c;
  const sy = sx > 0 ? det / sx : 0;
  const skew = sx > 0 ? Math.atan2(a * c + b * d, sx * sx) : 0;
  report.blocks.push(block('transform', 'block.transform', {
    rows: [
      row('label.position', `(${n(e)}, ${n(f)})`),
      row('label.rotation', fmtDeg(Math.atan2(b, a), 5)),
      row('label.scale', `(${n(sx)}, ${n(sy)})`, det < 0 ? msg('hint.mirrored') : undefined),
      ...(Math.abs(skew) > 1e-9 ? [row('label.shear', fmtDeg(skew, 4))] : []),
    ],
    math: [msg('math.2d')],
  }));
  if (Math.abs(det) < 1e-12 * Math.max(sx * sx, 1e-30)) report.findings.push(finding('affine.singular', 'error', { axes: null, det: n(det) }));
  else report.findings.push(finding('affine.ok', 'ok'));
  report.data.matrix2d = { a, b, c, d, e, f };
  return report;
}

