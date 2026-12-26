// @ts-check
// Explaining rotations and vectors: four numbers that are a quaternion, three that are angles,
// and position + rotation + scale given separately.

import { mat3FromQuat, mat3FromEuler, quatLength, quatFromMat3, axisAngleFromQuat, eulerFromMat3 } from './rotation.js';
import { m3mulVec, len } from './linalg.js';
import { composeTRS } from './affine.js';
import { fmt, fmtVec, fmtDeg } from './numfmt.js';
import { SPACES, axisVector, axisName, eulerToCanonical, eulerConventionFor, unusedOrder } from './spaces.js';
import { fixCode, eulerCode, quatCode } from './codegen.js';
import { msg, row, block, finding, emptyReport } from './report.js';
import { rotationRows, n, v3 } from './explain-common.js';

/** @typedef {import('./report.js').Report} Report */
/** @typedef {import('./report.js').Row} Row */
/** @typedef {import('./explain.js').Context} Context */
/** @typedef {import('./linalg.js').Mat3} Mat3 */
/** @typedef {import('./linalg.js').Mat4} Mat4 */

/** Where the engine's forward and up directions end up. @param {Mat3} R @param {import('./spaces.js').Space} space @returns {Row[]} */
function pointingRows(R, space) {
  const show = (/** @type {number[]} */ v) => axisName(v, 1e-6) || v3(v, 5e-7, 4);
  return [
    row(msg('label.forward-to', { axis: space.front.toUpperCase() }), show(m3mulVec(R, axisVector(space.front)))),
    row(msg('label.up-to', { axis: space.up.toUpperCase() }), show(m3mulVec(R, axisVector(space.up)))),
  ];
}

/** @param {Context} ctx @param {Mat3} R @param {number[]} q */
function rotationCode(ctx, R, q) {
  /** @type {import('./report.js').Code[]} */
  const out = [];
  for (const id of ctx.codeEngines) {
    const c = quatCode(q, id);
    if (c) out.push(c);
    const sp = SPACES[id];
    const e = sp ? eulerCode(R, sp) : null;
    if (e) out.push(e);
  }
  return out;
}

/** @param {Context} ctx @returns {Report} */
export function explainQuat(ctx) {
  const { parsed, opts } = ctx;
  const nums = parsed.numbers;
  const report = emptyReport('rotation', msg('what.quat'));
  if (nums.some((x) => !Number.isFinite(x))) {
    report.findings.push(finding('value.not-finite', 'error', { count: nums.filter((x) => !Number.isFinite(x)).length, cells: '', what: nums.some((x) => Number.isNaN(x)) ? 'NaN' : '∞' }));
    return report;
  }
  const known = opts.quatOrder || parsed.quatOrder || (ctx.space && (ctx.spaceTold || parsed.format) ? ctx.space.quat : null);
  const order = known || 'xyzw';
  const pick = (/** @type {'xyzw' | 'wxyz'} */ o) => (o === 'wxyz' ? [nums[1], nums[2], nums[3], nums[0]] : nums.slice());
  const q = pick(order);
  const length = quatLength(/** @type {any} */ (q));
  report.data.quat = { order, known: !!known, value: q, length };
  if (!(length > 1e-12)) {
    report.findings.push(finding('quat.zero', 'error'));
    return report;
  }
  const qn = q.map((x) => x / length);
  const R = mat3FromQuat(/** @type {any} */ (qn));
  const engine = ctx.space ? ctx.space.id : null;

  report.notes.push(known ? msg('note.quat.order', { order: order === 'wxyz' ? 'w, x, y, z' : 'x, y, z, w' }) : msg('note.quat.order-assumed'));
  if (ctx.noise > 0) report.notes.push(msg('note.noise', { noise: fmt(ctx.noise, 1) }));
  const r = rotationRows(R, { space: ctx.space, namedOrder: opts.eulerOrder || null, quatOrder: order });
  /** @type {Row[]} */
  const rows = [
    row('label.components', `x=${n(q[0], 6)}  y=${n(q[1], 6)}  z=${n(q[2], 6)}  w=${n(q[3], 6)}`),
    row('label.length', n(length, 7)),
    ...r.rows.filter((x) => x.label.id !== 'label.quaternion'),
  ];
  if (ctx.space) rows.push(...pointingRows(R, ctx.space));
  report.blocks.push(block('rotation', 'block.rotation', { rows, math: [msg('math.quat.axis-angle'), msg('math.quat.matrix')], grid: { size: 3, values: R } }));

  // the same four numbers with w first (or last): a different rotation altogether
  if (!known) {
    const other = pick('wxyz');
    const ol = quatLength(/** @type {any} */ (other));
    if (ol > 1e-12) {
      const aa = axisAngleFromQuat(/** @type {any} */ (other.map((x) => x / ol)));
      report.blocks.push(block('other-order', 'block.quat-w-first', {
        rows: [
          row('label.components', `w=${n(nums[0], 6)}  x=${n(nums[1], 6)}  y=${n(nums[2], 6)}  z=${n(nums[3], 6)}`),
          row('label.rotation', aa.angle < 1e-7 ? msg('value.none') : msg('value.axis-angle', { angle: fmtDeg(aa.angle), axis: fmtVec(aa.axis, 4, 5e-7) })),
        ],
        alternative: true,
      }));
    }
  }

  const f = report.findings;
  const err = Math.abs(length - 1);
  // four numbers rounded to d decimals can miss length 1 by about that much
  const allowed = Math.max(4 * ctx.noise, 2e-6);
  if (err > 0.05) f.push(finding('quat.far-from-unit', 'warn', { length: n(length, 6) }, fixCode('normalize-quat', engine)));
  else if (err > allowed) f.push(finding('quat.not-unit', 'warn', { length: n(length, 8), off: fmt(err, 2) }, fixCode('normalize-quat', engine)));
  if (q[3] < 0) f.push(finding('quat.negative-w', 'info'));
  if (!known) f.push(finding('quat.order-unknown', 'info'));
  if (r.gimbal.length) f.push(finding('euler.gimbal', 'info', { engines: r.gimbal.join(', ') }));
  if (!f.some((x) => x.level === 'warn' || x.level === 'error')) f.push(finding(r.axisAngle.angle < 1e-7 ? 'quat.identity' : 'quat.ok', 'ok'));
  report.data.rotation = R;
  report.code = rotationCode(ctx, R, qn);
  return report;
}

/**
 * Whether three numbers are degrees or radians, when nothing says.
 * @param {number[]} v
 * @returns {{ unit: 'deg' | 'rad', sure: boolean }}
 */
export function guessAngleUnit(v) {
  const big = Math.max(...v.map(Math.abs));
  if (big > 2 * Math.PI + 1e-6) return { unit: 'deg', sure: true };
  // 1.5708, 0.7854, 3.14159…: a fraction of π written out
  const piish = v.some((x) => {
    if (x === 0 || Number.isInteger(x)) return false;
    const k = (Math.abs(x) * 12) / Math.PI;
    return Math.abs(k - Math.round(k)) < 2e-3 * Math.max(1, Math.round(k)) && Math.round(k) >= 1;
  });
  if (piish) return { unit: 'rad', sure: true };
  if (v.every(Number.isInteger) && big >= 4) return { unit: 'deg', sure: false };
  return { unit: 'rad', sure: false };
}

/** @param {Context} ctx @returns {Report} */
export function explainEuler(ctx) {
  const { parsed, opts } = ctx;
  const nums = parsed.numbers;
  const report = emptyReport('rotation', msg('what.euler'));
  if (nums.some((x) => !Number.isFinite(x))) {
    report.findings.push(finding('value.not-finite', 'error', { count: nums.filter((x) => !Number.isFinite(x)).length, cells: '', what: nums.some((x) => Number.isNaN(x)) ? 'NaN' : '∞' }));
    return report;
  }
  const space = ctx.space && ctx.space.euler ? ctx.space : null;
  const guess = guessAngleUnit(nums);
  const toldUnit = opts.unit || parsed.angleUnit || null;
  const f = report.findings;

  if (space) {
    const c = /** @type {import('./spaces.js').EulerConvention} */ (eulerConventionFor(space, opts.eulerOrder || parsed.eulerOrder || null));
    const unit = toldUnit || c.unit;
    const R = mat3FromEuler(eulerToCanonical(nums, c, unit), c.order);
    report.what = msg('what.euler-engine', { engine: space.name });
    report.notes.push(msg(toldUnit ? 'note.euler.unit' : 'note.euler.unit-engine', { unit: msg(`unit.${unit}`), engine: space.name }));
    report.notes.push(msg('note.euler.order', { engine: space.name, order: c.native }));
    const unused = unusedOrder(space, opts.eulerOrder || parsed.eulerOrder || null);
    if (unused) report.notes.push(msg('note.euler.order-fixed', { engine: space.name, asked: unused }));
    const r = rotationRows(R, { space: null });
    const q = quatFromMat3(R);
    const written = c.labels.map((l, i) => `${l}=${n(nums[i], 6)}${unit === 'deg' ? '°' : ''}`).join('  ') + (unit === 'rad' ? ' rad' : '');
    /** @type {Row[]} */
    const rows = [
      row('label.as-given', written),
      r.rows[0],
      row(msg('label.quaternion', { order: space.quat === 'wxyz' ? 'w, x, y, z' : 'x, y, z, w' }), fmtVec(space.quat === 'wxyz' ? [q[3], q[0], q[1], q[2]] : q, 6, 5e-9)),
      ...pointingRows(R, space),
    ];
    report.blocks.push(block('rotation', 'block.rotation', { rows, math: [msg('math.euler.order', { engine: space.name, order: c.native, product: c.order.split('').map((l) => `R${l.toLowerCase()}`).join(' · ') })], grid: { size: 3, values: R } }));
    // the unit the engine takes, against what the numbers look like
    if (!toldUnit && guess.sure && guess.unit !== c.unit) f.push(finding(c.unit === 'rad' ? 'euler.degrees-in-radians' : 'euler.radians-in-degrees', 'warn', { engine: space.name, values: fmtVec(nums, 5, 0) }, c.unit === 'rad' ? fixCode('radians', space.id, { degrees: nums.find((x) => x !== 0) }) : []));
    if (eulerFromMat3(R, c.order).gimbal) f.push(finding('euler.gimbal', 'info', { engines: space.name }));
    if (!f.some((x) => x.level === 'warn' || x.level === 'error')) f.push(finding('euler.ok', 'ok'));
    report.data.rotation = R;
    report.data.euler = { engine: space.id, unit, order: c.native };
    report.code = rotationCode(ctx, R, q);
    return report;
  }

  // no engine: the same three numbers are a different rotation in each
  const unit = toldUnit || guess.unit;
  report.notes.push(msg(toldUnit ? 'note.euler.unit' : guess.sure ? 'note.euler.unit-guessed' : 'note.euler.unit-assumed', { unit: msg(`unit.${unit}`), engine: '' }));
  /** @type {Row[]} */
  const rows = [];
  /** @type {Record<string, number[]>} */
  const readings = {};
  const seen = new Set();
  for (const id of ['three', 'unity', 'unreal', 'blender', 'godot', 'roblox']) {
    const sp = SPACES[id];
    const c = /** @type {import('./spaces.js').EulerConvention} */ (sp.euler);
    const R = mat3FromEuler(eulerToCanonical(nums, c, unit), c.order);
    const q = quatFromMat3(R);
    const aa = axisAngleFromQuat(q);
    readings[id] = q;
    seen.add(q.map((x) => x.toFixed(6)).join());
    rows.push(row(msg('label.euler-reading', { engine: sp.name, order: c.native }), aa.angle < 1e-7 ? msg('value.none') : msg('value.axis-angle', { angle: fmtDeg(aa.angle), axis: fmtVec(aa.axis, 4, 5e-7) }), msg('hint.quat', { q: fmtVec(sp.quat === 'wxyz' ? [q[3], q[0], q[1], q[2]] : q, 5, 5e-9), order: sp.quat === 'wxyz' ? 'w, x, y, z' : 'x, y, z, w' })));
  }
  report.blocks.push(block('readings', 'block.euler-readings', { rows, math: [msg('math.euler.orders')] }));
  f.push(finding(seen.size === 1 ? 'euler.same-everywhere' : 'euler.engine-needed', 'info', { count: seen.size }));
  report.data.readings = readings;
  report.data.euler = { engine: null, unit };
  return report;
}

/** @param {Context} ctx @param {boolean} direction @returns {Report} */
export function explainVector(ctx, direction) {
  const nums = ctx.parsed.numbers;
  const report = emptyReport('vector', msg(nums.length === 4 ? 'what.vec4' : direction ? 'what.direction' : 'what.vec3'));
  if (nums.some((x) => !Number.isFinite(x))) {
    report.findings.push(finding('value.not-finite', 'error', { count: nums.filter((x) => !Number.isFinite(x)).length, cells: '', what: nums.some((x) => Number.isNaN(x)) ? 'NaN' : '∞' }));
    return report;
  }
  const v = nums.slice(0, 3);
  const l = len(/** @type {any} */ (v));
  /** @type {Row[]} */
  const rows = [row('label.components', fmtVec(nums, 6, 0)), row('label.length', n(l, 6))];
  if (l > 0) {
    const u = v.map((x) => x / l);
    const name = axisName(u, 1e-6);
    rows.push(row('label.unit-vector', v3(u, 5e-9, 5), name ? msg('hint.along-axis', { axis: name }) : undefined));
  }
  if (nums.length === 4) {
    const w = nums[3];
    if (Math.abs(w) < 1e-12) rows.push(row('label.w', '0', msg('hint.w-zero')));
    else if (Math.abs(w - 1) < 1e-12) rows.push(row('label.w', '1', msg('hint.w-one')));
    else rows.push(row('label.w', n(w), msg('hint.w-divide', { p: v3(v.map((x) => x / w), 1e-12, 5) })));
  }
  report.blocks.push(block('vector', 'block.vector', { rows }));
  if (ctx.space) {
    const sp = ctx.space;
    const dot = (/** @type {string} */ axis) => { const a = axisVector(axis); return a[0] * v[0] + a[1] * v[1] + a[2] * v[2]; };
    report.blocks.push(block('in-engine', msg('block.in-engine', { engine: sp.name }), {
      rows: [
        row(msg('label.amount-right', { axis: sp.right.toUpperCase() }), n(dot(sp.right))),
        row(msg('label.amount-up', { axis: sp.up.toUpperCase() }), n(dot(sp.up))),
        row(msg('label.amount-front', { axis: sp.front.toUpperCase() }), n(dot(sp.front))),
      ],
      lines: sp.meters !== 1 ? [msg('line.unit-length', { engine: sp.name, unit: sp.unitName, m: n(l * sp.meters, 5) })] : [],
    }));
  }
  if (direction && !(l > 0)) report.findings.push(finding('vec.zero', 'error'));
  else if (direction && Math.abs(l - 1) > Math.max(4 * ctx.noise, 1e-6)) report.findings.push(finding('vec.not-unit', 'info', { length: n(l, 6) }));
  else report.findings.push(finding('vec.plain', 'info'));
  report.data.vector = nums;
  return report;
}

/**
 * Position, rotation and scale given as separate values (a glTF node, a pose, ten bare numbers).
 * @param {Context} ctx @param {(m: Mat4) => Report} affine
 * @returns {Report}
 */
export function explainTRS(ctx, affine) {
  const { parsed, opts } = ctx;
  let position, rotation, scale;
  if (parsed.kind === 'pose') { position = parsed.numbers.slice(0, 3); rotation = parsed.numbers.slice(3, 7); scale = [1, 1, 1]; }
  else { position = parsed.fields.position || [0, 0, 0]; rotation = parsed.fields.rotation || [0, 0, 0, 1]; scale = parsed.fields.scale || [1, 1, 1]; }
  const all = [...position, ...rotation, ...scale];
  if (all.some((x) => !Number.isFinite(x))) {
    const report = emptyReport('matrix', msg('what.matrix-broken'));
    report.findings.push(finding('value.not-finite', 'error', { count: all.filter((x) => !Number.isFinite(x)).length, cells: '', what: all.some((x) => Number.isNaN(x)) ? 'NaN' : '∞' }));
    return report;
  }
  /** @type {import('./report.js').Finding[]} */
  const extra = [];
  /** @type {import('./report.js').Msg[]} */
  const notes = [];
  /** @type {Mat3} */
  let R;
  if (rotation.length === 4) {
    const order = opts.quatOrder || parsed.quatOrder || (ctx.space ? ctx.space.quat : 'xyzw');
    const q = order === 'wxyz' ? [rotation[1], rotation[2], rotation[3], rotation[0]] : rotation;
    const l = quatLength(/** @type {any} */ (q));
    notes.push(msg('note.quat.order', { order: order === 'wxyz' ? 'w, x, y, z' : 'x, y, z, w' }));
    if (!(l > 1e-12)) { extra.push(finding('quat.zero', 'error')); R = [1, 0, 0, 0, 1, 0, 0, 0, 1]; }
    else {
      if (Math.abs(l - 1) > Math.max(4 * ctx.noise, 2e-6)) extra.push(finding(Math.abs(l - 1) > 0.05 ? 'quat.far-from-unit' : 'quat.not-unit', 'warn', { length: n(l, 8), off: fmt(Math.abs(l - 1), 2) }, fixCode('normalize-quat', ctx.space ? ctx.space.id : null)));
      R = mat3FromQuat(/** @type {any} */ (q.map((x) => x / l)));
    }
  } else {
    const sp = ctx.space && ctx.space.euler ? ctx.space : SPACES.three;
    const c = /** @type {import('./spaces.js').EulerConvention} */ (eulerConventionFor(sp, opts.eulerOrder || parsed.eulerOrder || null));
    const unit = opts.unit || parsed.angleUnit || c.unit;
    R = mat3FromEuler(eulerToCanonical(rotation, c, unit), c.order);
    notes.push(msg('note.trs.euler', { engine: sp.name, order: c.native, unit: msg(`unit.${unit}`) }));
    const unused = unusedOrder(sp, opts.eulerOrder || parsed.eulerOrder || null);
    if (unused) notes.push(msg('note.euler.order-fixed', { engine: sp.name, asked: unused }));
  }
  const M = composeTRS(/** @type {any} */ (position), R, /** @type {any} */ (scale));
  const report = affine(M);
  report.notes.unshift(msg('note.trs.composed'), ...notes);
  report.blocks.unshift(block('grid', 'block.matrix-built', { grid: { size: 4, values: M.slice() } }));
  report.findings.push(...extra);
  if (extra.some((x) => x.level !== 'info')) report.findings = report.findings.filter((x) => x.id !== 'affine.ok');
  report.data.matrix = M;
  return report;
}
