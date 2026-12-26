// @ts-check
// Moving numbers from one engine's world to another's.
//
// Two engines disagree about three things: which way the axes point, whether the axes are right-
// or left-handed, and how long one unit is. A conversion is therefore one signed swap of axes (C)
// and one unit ratio (u):
//
//     point         p' = u · C · p
//     direction     d' = C · d
//     matrix        M' = S · M · S⁻¹        with S = u · C   (the mesh's own points are converted too)
//     quaternion    (x, y, z)' = det(C) · C · (x, y, z),  w' = w
//     scale         s' = |C| · s           (the same numbers on the renamed axes)
//
// Which swap is "the" swap depends on what must survive it:
//   'front'  models keep facing forward — a character that faces the engine's forward axis in one
//            engine faces the other engine's forward axis afterwards. The usual choice for assets.
//   'look'   what was "into the scene" stays into the scene — the default view shows the same picture.
// For engines where a model's front and the viewing direction are the same axis, the two agree.
//
// Cameras and lights are the exception to "the mesh is converted too": the thing itself points along
// a different local axis in each engine (+Z in Unity, −Z in Blender and three.js, +X in Unreal).
// For those, `local: 'camera'` converts the world side with C and the local side with the engines'
// camera axes, so the camera ends up looking at the same thing.

import { cross, m3mul, m3transpose, m3det, m3mulVec, m3fromCols, m4upper, m4translation, m3inverse } from './linalg.js';
import { axisVector, axisName } from './spaces.js';
import { mat3FromQuat, quatFromMat3 } from './rotation.js';

/** @typedef {import('./linalg.js').Mat3} Mat3 */
/** @typedef {import('./linalg.js').Mat4} Mat4 */
/** @typedef {import('./linalg.js').Vec3} Vec3 */
/** @typedef {import('./rotation.js').Quat} Quat */
/** @typedef {import('./spaces.js').Space} Space */
/** @typedef {'front' | 'look'} ConvertMode */

/**
 * The frame of a space: its right, up and forward directions as the columns of a matrix.
 * "Right" follows from the other two and the handedness.
 * @param {'left' | 'right'} hand @param {string} upAxis @param {string} forwardAxis
 * @returns {Mat3}
 */
export function frame(hand, upAxis, forwardAxis) {
  const up = axisVector(upAxis), fwd = axisVector(forwardAxis);
  const right = hand === 'right' ? cross(fwd, up) : cross(up, fwd);
  return m3fromCols(right, up, fwd);
}

/**
 * @typedef {object} AxisMap
 * @property {Space} from
 * @property {Space} to
 * @property {ConvertMode} mode
 * @property {Mat3} C          the signed swap of axes
 * @property {Mat3} Cinv
 * @property {number} unit     how many destination units one source unit is
 * @property {-1 | 1} det      −1 when the handedness changes
 * @property {[string, string, string]} formula  each destination coordinate in terms of the source's, e.g. ['-x', 'z', '-y']
 * @property {boolean} identity  nothing changes at all
 */

/**
 * @param {Space} from @param {Space} to @param {ConvertMode} [mode]
 * @returns {AxisMap}
 */
export function axisMap(from, to, mode = 'front') {
  const S = frame(from.hand, from.up, mode === 'look' ? from.look : from.front);
  const D = frame(to.hand, to.up, mode === 'look' ? to.look : to.front);
  return mapFromFrames(from, to, mode, S, D, from.meters / to.meters);
}

/**
 * The swap between the two engines' camera (and light) axes: where the object points, and its top.
 * @param {Space} from @param {Space} to
 * @returns {AxisMap}
 */
export function cameraAxisMap(from, to) {
  const S = frame(from.hand, from.camera.up, from.camera.look);
  const D = frame(to.hand, to.camera.up, to.camera.look);
  return mapFromFrames(from, to, 'look', S, D, 1);
}

/** @param {Space} from @param {Space} to @param {ConvertMode} mode @param {Mat3} S @param {Mat3} D @param {number} unit @returns {AxisMap} */
function mapFromFrames(from, to, mode, S, D, unit) {
  const C = m3mul(D, m3transpose(S)).map((x) => Math.round(x) + 0);
  const names = ['x', 'y', 'z'];
  /** @type {string[]} */
  const formula = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) if (C[r * 3 + c] !== 0) formula.push((C[r * 3 + c] < 0 ? '-' : '') + names[c]);
  }
  const u = Math.abs(unit - Math.round(unit)) < 1e-9 ? Math.round(unit) : unit;
  return {
    from, to, mode, C, Cinv: m3transpose(C), unit: u, det: m3det(C) < 0 ? -1 : 1,
    formula: /** @type {[string, string, string]} */ (formula),
    identity: C.every((x, i) => x === (i % 4 === 0 ? 1 : 0)) && u === 1,
  };
}

/** @param {ArrayLike<number>} p @param {AxisMap} map @returns {Vec3} */
export function convertPoint(p, map) {
  const v = m3mulVec(map.C, [p[0], p[1], p[2]]);
  return [v[0] * map.unit + 0, v[1] * map.unit + 0, v[2] * map.unit + 0];
}

/** @param {ArrayLike<number>} d @param {AxisMap} map @returns {Vec3} */
export function convertDirection(d, map) {
  const v = m3mulVec(map.C, [d[0], d[1], d[2]]);
  return [v[0] + 0, v[1] + 0, v[2] + 0];
}

/**
 * A scale vector: the same amounts, on the axes' new names.
 * @param {ArrayLike<number>} s @param {AxisMap} map @returns {Vec3}
 */
export function convertScale(s, map) {
  const v = m3mulVec(map.C.map(Math.abs), [s[0], s[1], s[2]]);
  return [v[0], v[1], v[2]];
}

/**
 * A rotation as a quaternion [x, y, z, w].
 * @param {ArrayLike<number>} q @param {AxisMap} map
 * @param {AxisMap | null} [local]  the map for the object's own axes, when it is not the same as the world's (cameras, lights)
 * @returns {Quat}
 */
export function convertQuat(q, map, local = null) {
  if (local) return quatFromMat3(convertRotation(mat3FromQuat([q[0], q[1], q[2], q[3]]), map, local));
  const v = m3mulVec(map.C, [q[0], q[1], q[2]]);
  return [map.det * v[0] + 0, map.det * v[1] + 0, map.det * v[2] + 0, q[3]];
}

/**
 * A rotation (or any 3×3) between spaces.
 * @param {Mat3} R @param {AxisMap} map @param {AxisMap | null} [local]
 * @returns {Mat3}
 */
export function convertRotation(R, map, local = null) {
  return m3mul(m3mul(map.C, R), (local || map).Cinv).map((x) => x + 0);
}

/**
 * A 4×4 transform (in matlens's form) between spaces.
 * @param {Mat4} m @param {AxisMap} map @param {AxisMap | null} [local]
 * @returns {Mat4}
 */
export function convertMatrix(m, map, local = null) {
  const L = convertRotation(m4upper(m), map, local);
  const t = convertPoint(m4translation(m), map);
  return [L[0], L[1], L[2], t[0], L[3], L[4], L[5], t[1], L[6], L[7], L[8], t[2], 0, 0, 0, 1];
}

/**
 * The swap as words: "x' = −x, y' = z, z' = −y, then × 100".
 * @param {AxisMap} map
 * @returns {{ axes: string, unit: string | null }}
 */
export function describeMap(map) {
  const pretty = (/** @type {string} */ f) => f.replace('-', '−');
  return {
    axes: `(x, y, z) → (${map.formula.map(pretty).join(', ')})`,
    unit: map.unit === 1 ? null : `× ${+map.unit.toPrecision(6)}`,
  };
}

/**
 * Where each of the source's named directions ends up, for showing the swap is the intended one.
 * @param {AxisMap} map
 * @returns {{ up: string, front: string, right: string }}  destination axes such as '+Z'
 */
export function mapLandmarks(map) {
  const name = (/** @type {string} */ axis) => axisName(convertDirection(axisVector(axis), map)) || '?';
  return { up: name(map.from.up), front: name(map.from.front), right: name(map.from.right) };
}

// ───────────────────────── projection matrices between graphics APIs ─────────────────────────

/**
 * The matrix that turns clip space made for one API into clip space for another:
 * multiply it on the left of the projection (fix · projection).
 *
 *   depth −1…1 → 0…1    z' = (z + w) / 2
 *   depth 0…1 → −1…1    z' = 2z − w
 *   +Y up ↔ +Y down     y' = −y     (this also reverses the winding of every triangle)
 *
 * @param {{ depth: 'gl' | 'zo', ndcY: 'up' | 'down' }} from
 * @param {{ depth: 'gl' | 'zo', ndcY: 'up' | 'down' }} to
 * @returns {Mat4}
 */
export function clipFix(from, to) {
  const y = from.ndcY === to.ndcY ? 1 : -1;
  let a = 1, b = 0;
  if (from.depth === 'gl' && to.depth === 'zo') { a = 0.5; b = 0.5; }
  if (from.depth === 'zo' && to.depth === 'gl') { a = 2; b = -1; }
  return [1, 0, 0, 0, 0, y, 0, 0, 0, 0, a, b, 0, 0, 0, 1];
}

/**
 * The inverse of a swap, for going back.
 * @param {AxisMap} map @returns {AxisMap}
 */
export function invertMap(map) {
  const C = map.Cinv, names = ['x', 'y', 'z'];
  /** @type {string[]} */
  const formula = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (C[r * 3 + c] !== 0) formula.push((C[r * 3 + c] < 0 ? '-' : '') + names[c]);
  const inv = m3inverse(C);
  return { ...map, from: map.to, to: map.from, C, Cinv: inv || map.C, unit: 1 / map.unit, formula: /** @type {[string, string, string]} */ (formula) };
}
