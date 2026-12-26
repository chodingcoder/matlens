// @ts-check
// Taking a transform apart: where it moves things, how it turns them, how it sizes them — and
// whether it can be written as position + rotation + scale at all.

import { m4upper, m4translation, m3det, m3col, m3row, m3fromCols, m3inverse, m3mulVec, m3transpose, len, dot, unit, neg, gramSchmidt, maxAbs } from './linalg.js';
import { quatFromMat3, axisAngleFromQuat, nearestOrthonormal } from './rotation.js';

/** @typedef {import('./linalg.js').Mat3} Mat3 */
/** @typedef {import('./linalg.js').Mat4} Mat4 */
/** @typedef {import('./linalg.js').Vec3} Vec3 */

/**
 * @typedef {'identity' | 'translation' | 'rotation' | 'scale' | 'rigid' | 'similarity' | 'trs' | 'sheared' | 'singular'} AffineKind
 *
 * @typedef {object} Affine
 * @property {AffineKind} kind
 *   identity · translation (a move only) · rotation · scale · rigid (move + turn) ·
 *   similarity (move + turn + the same scale on every axis) · trs (different scale per axis) ·
 *   sheared (the axes are not at right angles: no position/rotation/scale can hold it) ·
 *   singular (it flattens space: at least one axis has no length or the axes are in one plane)
 * @property {Vec3} translation
 * @property {Mat3} linear        the 3x3 part
 * @property {number} det         determinant of the 3x3 part
 * @property {boolean} mirrored   determinant below zero: left and right are swapped
 * @property {Vec3} scale         length of each axis; one is negative when mirrored
 * @property {boolean} uniform    the three scales are equal in size
 * @property {Mat3 | null} rotation   a pure rotation (null when singular)
 * @property {import('./rotation.js').Quat | null} quat
 * @property {{ axis: Vec3, angle: number, any: boolean } | null} axisAngle
 * @property {{ xy: number, xz: number, yz: number } | null} shear  how much each later axis leans into the earlier ones (0 when clean)
 * @property {boolean} columnsOrthogonal  the axes are at right angles (rotation applied after scale: R·S)
 * @property {boolean} rowsOrthogonal     the rows are at right angles (scale applied after rotation: S·R)
 * @property {boolean} hasTranslation
 * @property {boolean} hasRotation
 * @property {boolean} hasScale
 * @property {number} drift    how far the rotation part is from exact, when it is close but not exact (else 0)
 * @property {Mat3 | null} repaired  the rotation part made exact, when there is drift
 * @property {number} noise    the tolerance the decisions were made with
 */

/**
 * @param {Mat4} m  a matrix whose last row is 0 0 0 1, in matlens's form
 * @param {{ noise?: number }} [opts] noise: how far each entry may be off
 * @returns {Affine}
 */
export function decomposeAffine(m, opts = {}) {
  const L = m4upper(m);
  const t = m4translation(m);
  const size = Math.max(maxAbs(L), 1e-30);
  // the tolerance, as a fraction of the size of the entries; never tighter than a few float32 steps
  // One noise-width, as a fraction of the entries. The checks below allow four: rounding every entry
  // of two unit vectors by ±ε moves their dot product by at most 2√3·ε ≈ 3.5ε. Capped, so that
  // coarsely written numbers cannot hide a real shear or a real rotation.
  const rel = Math.min(Math.max((opts.noise || 0) / size, 5e-7), 0.0075);
  // a printed entry is either 0 or at least two noise-widths away from it
  const noiseT = Math.max(1.2 * (opts.noise || 0), 1e-9 * Math.max(maxAbs(t), size));
  const DRIFT = 2e-3; // off by less than this: rounding that has piled up, not something meant

  const det = m3det(L);
  const cols = [m3col(L, 0), m3col(L, 1), m3col(L, 2)];
  const rows = [m3row(L, 0), m3row(L, 1), m3row(L, 2)];
  const cl = cols.map(len);
  const maxLen = Math.max(...cl);
  const cosOf = (/** @type {Vec3} */ a, /** @type {Vec3} */ b) => { const la = len(a), lb = len(b); return la > 0 && lb > 0 ? Math.abs(dot(a, b)) / (la * lb) : 0; };
  const worstCol = Math.max(cosOf(cols[0], cols[1]), cosOf(cols[0], cols[2]), cosOf(cols[1], cols[2]));
  const worstRow = Math.max(cosOf(rows[0], rows[1]), cosOf(rows[0], rows[2]), cosOf(rows[1], rows[2]));
  const flat = !(maxLen > 0) || cl.some((l) => l <= rel * maxLen) || Math.abs(det) <= rel * cl[0] * cl[1] * cl[2];

  const hasTranslation = Math.abs(t[0]) > noiseT || Math.abs(t[1]) > noiseT || Math.abs(t[2]) > noiseT;
  /** @type {Affine} */
  const out = {
    kind: 'singular', translation: t, linear: L, det, mirrored: det < 0, scale: [cl[0], cl[1], cl[2]], uniform: false,
    rotation: null, quat: null, axisAngle: null, shear: null, columnsOrthogonal: worstCol <= 4 * rel, rowsOrthogonal: worstRow <= 4 * rel,
    hasTranslation, hasRotation: false, hasScale: false, drift: 0, repaired: null, noise: rel,
  };
  if (flat) return out;

  // 1. the axes: clean right angles, right angles that have wandered a little, or a real shear
  const angles = worstCol <= 4 * rel ? 'clean' : worstCol <= DRIFT ? 'drift' : 'shear';
  let raw = m3fromCols(unit(cols[0]), unit(cols[1]), unit(cols[2]));
  /** @type {number[]} */
  let scale = [cl[0], cl[1], cl[2]];
  if (angles === 'shear') {
    const gs = gramSchmidt(L);
    raw = gs.q;
    scale = gs.scale.slice();
    out.shear = gs.shear;
  }

  // 2. mirrored: one axis has to carry a minus sign. Choose the one that leaves the smallest turn.
  if (m3det(raw) < 0) {
    let best = 0, bestAngle = Infinity;
    for (let a = 0; a < 3; a++) {
      const c = [m3col(raw, 0), m3col(raw, 1), m3col(raw, 2)];
      c[a] = neg(c[a]);
      const fixed = nearestOrthonormal(m3fromCols(c[0], c[1], c[2]));
      const angle = fixed ? axisAngleFromQuat(quatFromMat3(fixed)).angle : Infinity;
      if (angle < bestAngle - 1e-9) { bestAngle = angle; best = a; }
    }
    const c = [m3col(raw, 0), m3col(raw, 1), m3col(raw, 2)];
    c[best] = neg(c[best]);
    raw = m3fromCols(c[0], c[1], c[2]);
    scale[best] = -scale[best];
  }
  const R = nearestOrthonormal(raw) || raw;

  // 3. a rotation whose lengths or angles are a hair off is a rotation that has drifted
  const sizes = scale.map(Math.abs);
  const unitExact = sizes.every((x) => Math.abs(x - 1) <= 4 * rel);
  const unitNear = sizes.every((x) => Math.abs(x - 1) <= DRIFT);
  const withScale = (/** @type {number[]} */ sc) => [R[0] * sc[0], R[1] * sc[1], R[2] * sc[2], R[3] * sc[0], R[4] * sc[1], R[5] * sc[2], R[6] * sc[0], R[7] * sc[1], R[8] * sc[2]];
  if (angles !== 'shear' && unitNear && !(angles === 'clean' && unitExact)) {
    scale = scale.map((x) => Math.sign(x));
    out.repaired = withScale(scale);
    out.drift = Math.max(...L.map((x, i) => Math.abs(x - /** @type {Mat3} */ (out.repaired)[i])));
  } else if (angles === 'drift') {
    out.repaired = withScale(scale);
    out.drift = Math.max(...L.map((x, i) => Math.abs(x - /** @type {Mat3} */ (out.repaired)[i])));
  }
  if (angles === 'drift') { out.columnsOrthogonal = true; if (worstRow <= DRIFT && unitNear) out.rowsOrthogonal = true; }
  // lengths that are 1 (or all the same) as far as the digits can tell are written as exactly that
  if (angles !== 'shear' && unitExact) scale = scale.map((x) => Math.sign(x));
  else {
    const mean = (Math.abs(scale[0]) + Math.abs(scale[1]) + Math.abs(scale[2])) / 3;
    if (scale.every((x) => Math.abs(Math.abs(x) - mean) <= 4 * rel * mean) && Math.max(...scale.map(Math.abs)) !== Math.min(...scale.map(Math.abs))) scale = scale.map((x) => Math.sign(x) * mean);
  }

  out.scale = /** @type {Vec3} */ (scale);
  out.rotation = R;
  out.quat = quatFromMat3(R);
  out.axisAngle = axisAngleFromQuat(out.quat);
  const sAbs = scale.map(Math.abs);
  const sMax = Math.max(...sAbs), sMin = Math.min(...sAbs);
  out.uniform = sMax - sMin <= 4 * rel * sMax;
  out.hasScale = out.mirrored || !(Math.abs(sMax - 1) <= 4 * rel && Math.abs(sMin - 1) <= 4 * rel);
  out.hasRotation = out.axisAngle.angle > Math.max(8 * rel, 1e-7);

  if (out.shear) out.kind = 'sheared';
  else if (!out.hasScale && !out.hasRotation) out.kind = hasTranslation ? 'translation' : 'identity';
  else if (!out.hasScale) out.kind = hasTranslation ? 'rigid' : 'rotation';
  else if (!out.hasRotation && !hasTranslation) out.kind = 'scale';
  else out.kind = out.uniform && !out.mirrored ? 'similarity' : 'trs';
  return out;
}

/**
 * The same transform read as a VIEW matrix (world → camera): where the camera is and how it is
 * turned. Null when the matrix cannot be inverted.
 * @param {Affine} a
 * @returns {{ position: Vec3, right: Vec3, up: Vec3, back: Vec3, scaled: boolean } | null}
 */
export function cameraOfView(a) {
  const inv = m3inverse(a.linear);
  if (!inv) return null;
  const position = /** @type {Vec3} */ (neg(m3mulVec(inv, a.translation)).map((x) => x + 0)); // + 0 turns −0 into 0
  // the camera's own axes, seen from the world: the columns of the inverse
  return {
    position,
    right: unit(m3col(inv, 0)),
    up: unit(m3col(inv, 1)),
    back: unit(m3col(inv, 2)),
    scaled: a.hasScale,
  };
}

/** Build a matrix from position, rotation matrix and scale: T · R · S. @param {ArrayLike<number>} t @param {Mat3} r @param {ArrayLike<number>} s @returns {Mat4} */
export function composeTRS(t, r, s) {
  return [
    r[0] * s[0], r[1] * s[1], r[2] * s[2], t[0],
    r[3] * s[0], r[4] * s[1], r[5] * s[2], t[1],
    r[6] * s[0], r[7] * s[1], r[8] * s[2], t[2],
    0, 0, 0, 1,
  ];
}

/** The matrix that takes normals along with a transform: the inverse transpose of the 3x3 part. @param {Mat3} linear @returns {Mat3 | null} */
export function normalMatrix(linear) {
  const inv = m3inverse(linear);
  return inv ? m3transpose(inv) : null;
}
