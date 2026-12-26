// @ts-check
// Moving a value from one engine to another, as a report: the converted numbers, the swap of
// axes that produced them, and the code that writes them in the destination engine.

import { parseText } from './parse.js';
import { readMat4, readMat3x4 } from './reading.js';
import { decomposeAffine, composeTRS } from './affine.js';
import { readPerspective, readOrthographic } from './projection.js';
import { mat3FromQuat, mat3FromEuler, quatLength, quatFromMat3 } from './rotation.js';
import { m4mul } from './linalg.js';
import { findSpace, findApi, SPACES, APIS, eulerToCanonical, eulerConventionFor, unusedOrder } from './spaces.js';
import { axisMap, cameraAxisMap, convertPoint, convertDirection, convertQuat, convertRotation, convertMatrix, convertScale, describeMap, mapLandmarks, clipFix } from './convert.js';
import { fmtVec } from './numfmt.js';
import { matrixCode, transformCode, eulerCode, quatCode } from './codegen.js';
import { msg, row, block, finding, emptyReport, sortFindings } from './report.js';
import { layoutOption } from './explain.js';
import { guessAngleUnit } from './explain-rotation.js';
import { eulerIn, v3 } from './explain-common.js';

/** @typedef {import('./report.js').Report} Report */
/** @typedef {import('./report.js').Row} Row */
/** @typedef {import('./spaces.js').Space} Space */
/** @typedef {import('./convert.js').AxisMap} AxisMap */

/**
 * @typedef {object} ConvertOptions
 * @property {string} from   the engine the numbers are in
 * @property {string} to     the engine (or, for a projection matrix, the graphics API) to move them to
 * @property {'front' | 'look'} [mode]   what must survive the swap: models keep facing forward ('front', the default), or the view into the scene stays the same ('look')
 * @property {string} [as]   'point' | 'direction' | 'quaternion' | 'euler' | 'camera' (a camera or light: converts its own pointing axis too)
 * @property {string} [layout]
 * @property {'deg' | 'rad'} [unit]
 * @property {'xyzw' | 'wxyz'} [quatOrder]
 * @property {string} [eulerOrder]
 */

/** @param {number[]} q @param {Space} sp */
const quatText = (q, sp) => fmtVec(sp.quat === 'wxyz' ? [q[3], q[0], q[1], q[2]] : q, 7, 5e-10);
/** @param {Space} sp */
const quatLabel = (sp) => msg('label.quaternion', { order: sp.quat === 'wxyz' ? 'w, x, y, z' : 'x, y, z, w' });

/** @param {AxisMap} map @param {Space} from @param {Space} to */
function swapRows(map, from, to) {
  const d = describeMap(map), lm = mapLandmarks(map);
  /** @type {Row[]} */
  const rows = [row('label.swap', d.axes + (d.unit ? `   ${d.unit}` : ''), d.unit ? msg('hint.units', { a: from.unitName, b: to.unitName }) : undefined)];
  const ax = (/** @type {string} */ a) => a.toUpperCase().replace('-', '−');
  rows.push(row('label.swap-check', msg('value.swap-check', { up: `${ax(from.up)} → ${ax(lm.up)}`, front: `${ax(from.front)} → ${ax(lm.front)}`, right: `${ax(from.right)} → ${ax(lm.right)}` })));
  rows.push(row('label.handedness', msg(map.det < 0 ? 'value.hand-changes' : 'value.hand-same', { a: msg(`word.${from.hand}-handed`), b: msg(`word.${to.hand}-handed`) })));
  return rows;
}

/**
 * @param {string | ArrayLike<number>} input
 * @param {ConvertOptions} opts
 * @returns {Report}
 */
export function explainConvert(input, opts) {
  const from = findSpace(opts.from), to = findSpace(opts.to);
  const parsed = typeof input === 'string' ? parseText(input) : parseText(Array.from(input, (x) => String(x)).join(' '));
  const as = (opts.as || '').toLowerCase();

  // a projection matrix moves between graphics APIs, not between worlds
  if (parsed.kind === 'mat4') {
    const apiTo = findApi(opts.to) || (to && to.api ? findApi(to.api) : null);
    const apiFrom = findApi(opts.from) || (from && from.api ? findApi(from.api) : null);
    const told = layoutOption(opts.layout) || parsed.layout || (from ? from.printed : null);
    const r = readMat4(parsed.numbers, { layout: told, noise: parsed.epsilon });
    const M = r.mismatch && r.other ? r.other : r.m;
    const bottomAffine = Math.abs(M[12]) + Math.abs(M[13]) + Math.abs(M[14]) < 1e-9 && Math.abs(M[15] - 1) < 1e-9;
    if (!bottomAffine || as === 'projection') {
      if (!apiFrom || !apiTo) throw new RangeError(`To convert a projection matrix, --from and --to must name graphics APIs or engines that have one (${Object.keys(APIS).join(', ')}).`);
      return convertProjection(M, apiFrom, apiTo, to);
    }
  }
  if (!from) throw new RangeError(`convert needs --from: one of ${Object.keys(SPACES).join(', ')}.`);
  if (!to) throw new RangeError(`convert needs --to: one of ${Object.keys(SPACES).join(', ')}.`);
  const mode = opts.mode === 'look' ? 'look' : 'front';
  const map = axisMap(from, to, mode);
  const otherMap = axisMap(from, to, mode === 'look' ? 'front' : 'look');
  const twoWays = otherMap.formula.join() !== map.formula.join();
  const camera = as === 'camera' || as === 'light';
  const local = camera ? cameraAxisMap(from, to) : null;

  const report = emptyReport('convert', msg('what.convert', { from: from.name, to: to.name }));
  report.data.spaces = { from: from.id, to: to.id };
  report.notes.push(msg(mode === 'look' ? 'note.convert.mode-look' : 'note.convert.mode-front'));
  if (camera) report.notes.push(msg('note.convert.camera', { a: `${from.name} ${from.camera.look.toUpperCase()}`, b: `${to.name} ${to.camera.look.toUpperCase()}` }));
  const f = report.findings;
  const count = parsed.numbers.length;
  let kind = parsed.kind;
  if ((as === 'quaternion' || as === 'quat') && count === 4) kind = 'quat';
  if ((as === 'euler' || as === 'angles' || as === 'rotation') && count === 3) kind = 'euler';
  if ((as === 'point' || as === 'position' || as === 'direction' || as === 'vector') && count === 3) kind = 'vec3';
  if (parsed.numbers.some((x) => !Number.isFinite(x)) || !count) throw new RangeError('convert needs finite numbers: a point, a quaternion, three angles or a matrix.');

  /** @param {import('./linalg.js').Mat3} R  the rotation in the destination engine */
  const rotationOut = (R) => {
    const q = quatFromMat3(R);
    /** @type {Row[]} */
    const rows = [row(quatLabel(to), quatText(q, to))];
    const e = eulerIn(R, to);
    if (e) rows.push(row(msg('label.euler-in', { engine: to.name, order: e.order }), e.text));
    return { rows, q, gimbal: !!(e && e.gimbal) };
  };
  /** @type {import('./report.js').Code[]} */
  const code = [];

  if (kind === 'vec3') {
    const p = parsed.numbers;
    const direction = as === 'direction' || as === 'vector';
    const out = direction ? convertDirection(p, map) : convertPoint(p, map);
    report.blocks.push(block('result', msg('block.in-engine', { engine: to.name }), { rows: [row(direction ? 'label.direction' : 'label.position', v3(out, 1e-12, 7))] }));
    if (twoWays) {
      const alt = direction ? convertDirection(p, otherMap) : convertPoint(p, otherMap);
      report.blocks.push(block('other-mode', msg(mode === 'look' ? 'block.convert-front' : 'block.convert-look'), { rows: [row(direction ? 'label.direction' : 'label.position', v3(alt, 1e-12, 7)), row('label.swap', describeMap(otherMap).axes)], alternative: true }));
    }
    if (!direction && map.unit !== 1) f.push(finding('convert.units', 'info', { a: from.unitName, b: to.unitName, factor: String(+map.unit.toPrecision(6)) }));
    report.data.converted = { [direction ? 'direction' : 'position']: out };
  } else if (kind === 'quat' || kind === 'euler') {
    /** @type {import('./linalg.js').Mat3} */
    let R;
    if (kind === 'quat') {
      const order = opts.quatOrder || parsed.quatOrder || from.quat;
      const raw = parsed.numbers;
      const q = order === 'wxyz' ? [raw[1], raw[2], raw[3], raw[0]] : raw.slice();
      const l = quatLength(/** @type {any} */ (q));
      if (!(l > 1e-12)) throw new RangeError('A quaternion of all zeros is not a rotation.');
      if (Math.abs(l - 1) > Math.max(4 * parsed.epsilon, 2e-6)) f.push(finding('quat.not-unit', 'warn', { length: String(+l.toPrecision(8)), off: String(+Math.abs(l - 1).toPrecision(2)) }));
      report.notes.push(msg('note.quat.order', { order: order === 'wxyz' ? 'w, x, y, z' : 'x, y, z, w' }));
      R = mat3FromQuat(/** @type {any} */ (q.map((x) => x / l)));
    } else {
      const c = eulerConventionFor(from, opts.eulerOrder || parsed.eulerOrder || null);
      if (!c) throw new RangeError(`${from.name} has no Euler-angle convention of its own; give a quaternion instead.`);
      const unit = opts.unit || parsed.angleUnit || c.unit;
      const guess = guessAngleUnit(parsed.numbers);
      if (!opts.unit && !parsed.angleUnit && guess.sure && guess.unit !== c.unit) f.push(finding(c.unit === 'rad' ? 'euler.degrees-in-radians' : 'euler.radians-in-degrees', 'warn', { engine: from.name, values: fmtVec(parsed.numbers, 5, 0) }));
      report.notes.push(msg('note.euler.unit-engine', { unit: msg(`unit.${unit}`), engine: from.name }), msg('note.euler.order', { engine: from.name, order: c.native }));
      const unused = unusedOrder(from, opts.eulerOrder || parsed.eulerOrder || null);
      if (unused) report.notes.push(msg('note.euler.order-fixed', { engine: from.name, asked: unused }));
      R = mat3FromEuler(eulerToCanonical(parsed.numbers, c, unit), c.order);
    }
    const R2 = convertRotation(R, map, local);
    const out = rotationOut(R2);
    report.blocks.push(block('result', msg('block.in-engine', { engine: to.name }), { rows: out.rows, grid: { size: 3, values: R2 } }));
    if (twoWays && !camera) {
      const alt = quatFromMat3(convertRotation(R, otherMap));
      report.blocks.push(block('other-mode', msg(mode === 'look' ? 'block.convert-front' : 'block.convert-look'), { rows: [row(quatLabel(to), quatText(alt, to)), row('label.swap', describeMap(otherMap).axes)], alternative: true }));
    }
    if (out.gimbal) f.push(finding('euler.gimbal', 'info', { engines: to.name }));
    const qc = quatCode(out.q, to.id); if (qc) code.push(qc);
    const ec = eulerCode(R2, to); if (ec) code.push(ec);
    report.data.converted = { quat: out.q, rotation: R2 };
  } else if (kind === 'mat4' || kind === 'mat3x4' || kind === 'trs' || kind === 'pose') {
    /** @type {import('./linalg.js').Mat4} */
    let M;
    if (kind === 'mat4') {
      const told = layoutOption(opts.layout) || parsed.layout || from.printed;
      const r = readMat4(parsed.numbers, { layout: told, noise: parsed.epsilon });
      M = r.mismatch && r.other ? r.other : r.m;
      if (r.mismatch) f.push(finding('layout.mismatch', 'error', { source: msg('source.engine', { engine: from.name }), told: msg(`layout.short.${r.layout}`), found: msg(`layout.short.${r.layout === 'as-written' ? 'transposed' : 'as-written'}`), row: fmtVec([r.m[12], r.m[13], r.m[14], r.m[15]], 5, 0) }));
    } else if (kind === 'mat3x4') M = readMat3x4(parsed.numbers, { format: parsed.format, noise: parsed.epsilon }).m;
    else {
      const position = kind === 'pose' ? parsed.numbers.slice(0, 3) : parsed.fields.position || [0, 0, 0];
      const rot = kind === 'pose' ? parsed.numbers.slice(3, 7) : parsed.fields.rotation || [0, 0, 0, 1];
      const scale = kind === 'pose' ? [1, 1, 1] : parsed.fields.scale || [1, 1, 1];
      const order = opts.quatOrder || parsed.quatOrder || from.quat;
      const q = rot.length === 4 ? (order === 'wxyz' ? [rot[1], rot[2], rot[3], rot[0]] : rot) : null;
      const l = q ? quatLength(/** @type {any} */ (q)) : 1;
      const c = eulerConventionFor(from, opts.eulerOrder || null);
      const R = q ? mat3FromQuat(/** @type {any} */ (q.map((x) => x / (l || 1)))) : c ? mat3FromEuler(eulerToCanonical(rot, c, opts.unit || c.unit), c.order) : [1, 0, 0, 0, 1, 0, 0, 0, 1];
      M = composeTRS(/** @type {any} */ (position), R, /** @type {any} */ (scale));
    }
    const M2 = convertMatrix(M, map, local);
    const a = decomposeAffine(M2, { noise: parsed.epsilon * Math.max(1, map.unit) });
    /** @type {Row[]} */
    const rows = [row('label.position', v3(a.translation, 1e-12, 7))];
    if (a.rotation) {
      const out = rotationOut(a.rotation);
      rows.push(...out.rows, row('label.scale', v3(a.scale, 1e-12, 6)));
      if (out.gimbal) f.push(finding('euler.gimbal', 'info', { engines: to.name }));
      if (a.quat && !a.shear) { const tc = transformCode({ position: a.translation, quat: a.quat, scale: a.scale }, to); if (tc) code.push(tc); }
    }
    report.blocks.push(block('result', msg('block.in-engine', { engine: to.name }), { rows, grid: { size: 4, values: M2.slice() } }));
    const mc = matrixCode(M2, to.id); if (mc) code.push(mc);
    if (twoWays && !camera) {
      const alt = decomposeAffine(convertMatrix(M, otherMap));
      report.blocks.push(block('other-mode', msg(mode === 'look' ? 'block.convert-front' : 'block.convert-look'), {
        rows: [row('label.position', v3(alt.translation, 1e-12, 7)), ...(alt.quat ? [row(quatLabel(to), quatText(alt.quat, to))] : []), row('label.swap', describeMap(otherMap).axes)], alternative: true,
      }));
    }
    if (a.shear || a.kind === 'singular') f.push(finding(a.kind === 'singular' ? 'affine.singular' : 'affine.shear', 'warn', { axes: null, det: String(+a.det.toPrecision(4)), xy: '', xz: '', yz: '' }));
    report.data.converted = { matrix: M2, position: a.translation, quat: a.quat, scale: a.scale };
    report.data.matrix = M2;
  } else throw new RangeError(`convert understands a point (3 numbers), a quaternion (4), three angles, or a matrix (12 or 16); got ${count} numbers.`);

  report.blocks.push(block('swap', 'block.swap', { rows: swapRows(map, from, to), math: [msg('math.convert.point'), msg('math.convert.matrix'), msg('math.convert.quat')] }));
  // Blender → Unreal through an FBX file is its own thing: the importer negates Y instead
  if (from.id === 'blender' && to.id === 'unreal' && !camera) f.push(finding('convert.fbx-unreal', 'info'));
  if (twoWays && !camera) f.push(finding('convert.two-ways', 'info', { mode: msg(mode === 'look' ? 'word.mode-look' : 'word.mode-front'), other: msg(mode === 'look' ? 'word.mode-front' : 'word.mode-look') }));
  if (map.identity) f.push(finding('convert.same', 'info', { a: from.name, b: to.name }));
  if (!f.some((x) => x.level === 'error' || x.level === 'warn')) f.push(finding('convert.ok', 'ok', { a: from.name, b: to.name }));
  report.code = code;
  report.findings = sortFindings(f);
  report.data.map = { formula: map.formula, unit: map.unit, handednessChanges: map.det < 0, mode };
  return report;
}

/**
 * @param {import('./linalg.js').Mat4} M @param {import('./spaces.js').Api} apiFrom @param {import('./spaces.js').Api} apiTo @param {Space | null} to
 * @returns {Report}
 */
function convertProjection(M, apiFrom, apiTo, to) {
  const report = emptyReport('convert', msg('what.convert-projection', { from: apiFrom.name, to: apiTo.name }));
  const fix = clipFix(apiFrom, apiTo);
  const out = m4mul(fix, M);
  const rows = [
    row('label.depth-range', msg('value.depth-change', { a: msg(`value.depth.${apiFrom.depth}`), b: msg(`value.depth.${apiTo.depth}`) })),
    row('label.ndc-y', msg(apiFrom.ndcY === apiTo.ndcY ? 'value.y-same' : 'value.y-flipped')),
  ];
  report.blocks.push(block('result', msg('block.for-api', { api: apiTo.name }), { rows, grid: { size: 4, values: out.slice() } }));
  report.blocks.push(block('fix', 'block.clip-fix', { grid: { size: 4, values: fix.slice() }, lines: [msg('line.clip-fix')], math: [msg('math.clipfix')] }));
  const f = report.findings;
  const p = readPerspective(M);
  if (p && p.depth.confidence === 'likely' && (p.depth.convention.startsWith('gl') ? 'gl' : 'zo') !== apiFrom.depth) f.push(finding('convert.projection-not-from', 'warn', { api: apiFrom.name, found: msg(`value.depth.${p.depth.convention}`) }));
  if (apiFrom.ndcY !== apiTo.ndcY) f.push(finding('convert.y-flip-winding', 'info'));
  if (apiFrom.depth === apiTo.depth && apiFrom.ndcY === apiTo.ndcY) f.push(finding('convert.same', 'info', { a: apiFrom.name, b: apiTo.name }));
  if (!f.some((x) => x.level === 'warn')) f.push(finding('convert.projection-ok', 'ok', { a: apiFrom.name, b: apiTo.name }));
  const code = [];
  for (const id of to ? [to.id] : ['opengl', 'three']) { const c = matrixCode(out, id); if (c) code.push(c); }
  report.code = code;
  report.findings = sortFindings(f);
  report.data.converted = { matrix: out, fix };
  report.data.matrix = out;
  // what the camera sees is the same before and after: only the numbering of depth and the direction of y change
  const shape = p && !p.issues.length ? p : readOrthographic(M);
  if (shape && !shape.issues.length && shape.depth && shape.depth.near !== shape.depth.far) report.data.projection = shape;
  return report;
}

