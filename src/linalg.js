// @ts-check
// Small linear algebra on plain arrays. One convention everywhere inside matlens:
//
//   - a 4x4 matrix is a flat array of 16 numbers in ROW order:  m[row * 4 + col]
//   - vectors are COLUMNS:  v' = M · v   (so a translation sits in m[3], m[7], m[11])
//   - a 3x3 matrix is a flat array of 9 numbers, same rule
//
// Numbers that arrive in any other layout (column-major memory, row-vector maths, …) are turned
// into this form at the border, in layout.js. Nothing in here knows about engines or APIs.

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {[number, number, number, number]} Vec4 */
/** @typedef {number[]} Mat3   nine numbers, row order */
/** @typedef {number[]} Mat4   sixteen numbers, row order */

// ───────────────────────────── vectors ─────────────────────────────

/** @param {ArrayLike<number>} a @param {ArrayLike<number>} b @returns {Vec3} */
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** @param {ArrayLike<number>} a @param {ArrayLike<number>} b @returns {Vec3} */
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param {ArrayLike<number>} a @param {number} s @returns {Vec3} */
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
/** @param {ArrayLike<number>} a @returns {Vec3} */
export const neg = (a) => [-a[0], -a[1], -a[2]];
/** @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param {ArrayLike<number>} a @param {ArrayLike<number>} b @returns {Vec3} */
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** @param {ArrayLike<number>} a */
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
/** @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Unit vector; a zero vector stays zero. @param {ArrayLike<number>} a @returns {Vec3} */
export function unit(a) {
  const l = len(a);
  return l > 0 && Number.isFinite(l) ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
}
/** Angle between two vectors in radians (0 when either is zero). @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
export function angle(a, b) {
  const la = len(a), lb = len(b);
  if (!(la > 0) || !(lb > 0)) return 0;
  // atan2 of |a×b| and a·b is accurate for small and for near-180° angles, unlike acos
  return Math.atan2(len(cross(a, b)), dot(a, b));
}
/** Some unit vector at a right angle to `a`. @param {ArrayLike<number>} a @returns {Vec3} */
export function anyPerpendicular(a) {
  const ax = Math.abs(a[0]), ay = Math.abs(a[1]), az = Math.abs(a[2]);
  /** @type {Vec3} */
  const other = ax <= ay && ax <= az ? [1, 0, 0] : ay <= az ? [0, 1, 0] : [0, 0, 1];
  return unit(cross(a, other));
}

// ───────────────────────────── 3x3 ─────────────────────────────

/** @returns {Mat3} */
export const m3identity = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** @param {Mat3} a @param {Mat3} b @returns {Mat3} */
export function m3mul(a, b) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return o;
}
/** @param {Mat3} m @returns {Mat3} */
export const m3transpose = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
/** @param {Mat3} m */
export const m3det = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
/** @param {Mat3} m @param {ArrayLike<number>} v @returns {Vec3} */
export const m3mulVec = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
/** @param {Mat3} m @param {number} j @returns {Vec3} */
export const m3col = (m, j) => [m[j], m[3 + j], m[6 + j]];
/** @param {Mat3} m @param {number} i @returns {Vec3} */
export const m3row = (m, i) => [m[i * 3], m[i * 3 + 1], m[i * 3 + 2]];
/** @param {ArrayLike<number>} a @param {ArrayLike<number>} b @param {ArrayLike<number>} c @returns {Mat3} */
export const m3fromCols = (a, b, c) => [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
/** @param {ArrayLike<number>} a @param {ArrayLike<number>} b @param {ArrayLike<number>} c @returns {Mat3} */
export const m3fromRows = (a, b, c) => [a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]];
/** @param {Mat3} m @param {number} s @returns {Mat3} */
export const m3scale = (m, s) => m.map((x) => x * s);

/** Inverse, or null when the matrix cannot be inverted. @param {Mat3} m @returns {Mat3 | null} */
export function m3inverse(m) {
  const d = m3det(m);
  if (!Number.isFinite(d) || d === 0) return null;
  const i = 1 / d;
  return [
    (m[4] * m[8] - m[5] * m[7]) * i, (m[2] * m[7] - m[1] * m[8]) * i, (m[1] * m[5] - m[2] * m[4]) * i,
    (m[5] * m[6] - m[3] * m[8]) * i, (m[0] * m[8] - m[2] * m[6]) * i, (m[2] * m[3] - m[0] * m[5]) * i,
    (m[3] * m[7] - m[4] * m[6]) * i, (m[1] * m[6] - m[0] * m[7]) * i, (m[0] * m[4] - m[1] * m[3]) * i,
  ];
}

/** Solve A · x = b for a 3x3 A. Null when A is singular. @param {Mat3} a @param {ArrayLike<number>} b @returns {Vec3 | null} */
export function solve3(a, b) {
  const inv = m3inverse(a);
  return inv ? m3mulVec(inv, b) : null;
}

/**
 * Gram–Schmidt on the columns, in the order X, Y, Z: the X axis keeps its direction, Y is straightened
 * against X, Z against both. Returns the orthonormal matrix and what was removed along the way.
 * (The same recipe as CSS `matrix3d` decomposition and Graphics Gems "unmatrix".)
 * @param {Mat3} m
 * @returns {{ q: Mat3, scale: Vec3, shear: { xy: number, xz: number, yz: number } }}
 */
export function gramSchmidt(m) {
  let x = m3col(m, 0), y = m3col(m, 1), z = m3col(m, 2);
  const sx = len(x);
  x = unit(x);
  let xy = dot(x, y);
  y = sub(y, scale(x, xy));
  const sy = len(y);
  y = unit(y);
  let xz = dot(x, z);
  z = sub(z, scale(x, xz));
  let yz = dot(y, z);
  z = sub(z, scale(y, yz));
  const sz = len(z);
  z = unit(z);
  if (sy > 0) xy /= sy;
  if (sz > 0) { xz /= sz; yz /= sz; }
  return { q: m3fromCols(x, y, z), scale: [sx, sy, sz], shear: { xy, xz, yz } };
}

// ───────────────────────────── 4x4 ─────────────────────────────

/** @returns {Mat4} */
export const m4identity = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** a · b  (apply b first, then a). @param {Mat4} a @param {Mat4} b @returns {Mat4} */
export function m4mul(a, b) {
  const o = new Array(16);
  for (let r = 0; r < 4; r++) {
    const a0 = a[r * 4], a1 = a[r * 4 + 1], a2 = a[r * 4 + 2], a3 = a[r * 4 + 3];
    o[r * 4] = a0 * b[0] + a1 * b[4] + a2 * b[8] + a3 * b[12];
    o[r * 4 + 1] = a0 * b[1] + a1 * b[5] + a2 * b[9] + a3 * b[13];
    o[r * 4 + 2] = a0 * b[2] + a1 * b[6] + a2 * b[10] + a3 * b[14];
    o[r * 4 + 3] = a0 * b[3] + a1 * b[7] + a2 * b[11] + a3 * b[15];
  }
  return o;
}
/** Product of several matrices, left to right as written: m4chain(P, V, M) = P·V·M. @param {...Mat4} ms @returns {Mat4} */
export function m4chain(...ms) {
  let o = ms[0];
  for (let i = 1; i < ms.length; i++) o = m4mul(o, ms[i]);
  return o;
}
/** @param {Mat4} m @returns {Mat4} */
export const m4transpose = (m) => [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14], m[3], m[7], m[11], m[15]];
/** @param {Mat4} m @param {ArrayLike<number>} v four numbers @returns {Vec4} */
export const m4mulVec = (m, v) => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3] * v[3],
  m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7] * v[3],
  m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11] * v[3],
  m[12] * v[0] + m[13] * v[1] + m[14] * v[2] + m[15] * v[3],
];
/** Transform a point (w = 1), no divide. @param {Mat4} m @param {ArrayLike<number>} p @returns {Vec4} */
export const m4point = (m, p) => m4mulVec(m, [p[0], p[1], p[2], 1]);
/** Transform a direction (w = 0). @param {Mat4} m @param {ArrayLike<number>} d @returns {Vec3} */
export const m4dir = (m, d) => [m[0] * d[0] + m[1] * d[1] + m[2] * d[2], m[4] * d[0] + m[5] * d[1] + m[6] * d[2], m[8] * d[0] + m[9] * d[1] + m[10] * d[2]];
/** @param {Mat4} m @param {number} i @returns {Vec4} */
export const m4row = (m, i) => [m[i * 4], m[i * 4 + 1], m[i * 4 + 2], m[i * 4 + 3]];
/** @param {Mat4} m @param {number} j @returns {Vec4} */
export const m4col = (m, j) => [m[j], m[4 + j], m[8 + j], m[12 + j]];
/** The upper-left 3x3. @param {Mat4} m @returns {Mat3} */
export const m4upper = (m) => [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
/** The translation column. @param {Mat4} m @returns {Vec3} */
export const m4translation = (m) => [m[3], m[7], m[11]];
/** @param {Mat3} a @param {ArrayLike<number>} [t] @returns {Mat4} */
export const m4fromM3 = (a, t = [0, 0, 0]) => [a[0], a[1], a[2], t[0], a[3], a[4], a[5], t[1], a[6], a[7], a[8], t[2], 0, 0, 0, 1];
/** @param {number} x @param {number} y @param {number} z @returns {Mat4} */
export const m4translate = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1];
/** @param {number} x @param {number} y @param {number} z @returns {Mat4} */
export const m4scaling = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];

/** @param {Mat4} m */
export function m4det(m) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  return b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
}

/** Inverse, or null when the matrix cannot be inverted. @param {Mat4} m @returns {Mat4 | null} */
export function m4inverse(m) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!Number.isFinite(det) || det === 0) return null;
  const i = 1 / det;
  return [
    (a11 * b11 - a12 * b10 + a13 * b09) * i, (a02 * b10 - a01 * b11 - a03 * b09) * i, (a31 * b05 - a32 * b04 + a33 * b03) * i, (a22 * b04 - a21 * b05 - a23 * b03) * i,
    (a12 * b08 - a10 * b11 - a13 * b07) * i, (a00 * b11 - a02 * b08 + a03 * b07) * i, (a32 * b02 - a30 * b05 - a33 * b01) * i, (a20 * b05 - a22 * b02 + a23 * b01) * i,
    (a10 * b10 - a11 * b08 + a13 * b06) * i, (a01 * b08 - a00 * b10 - a03 * b06) * i, (a30 * b04 - a31 * b02 + a33 * b00) * i, (a21 * b02 - a20 * b04 - a23 * b00) * i,
    (a11 * b07 - a10 * b09 - a12 * b06) * i, (a00 * b09 - a01 * b07 + a02 * b06) * i, (a31 * b01 - a30 * b03 - a32 * b00) * i, (a20 * b03 - a21 * b01 + a22 * b00) * i,
  ];
}

/** Largest absolute entry. @param {ArrayLike<number>} m */
export function maxAbs(m) {
  let x = 0;
  for (let i = 0; i < m.length; i++) { const a = Math.abs(m[i]); if (a > x) x = a; }
  return x;
}
/** Largest absolute difference between two arrays of the same length. @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
export function maxDiff(a, b) {
  let x = 0;
  for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (!(d <= x)) x = d; }
  return x;
}
