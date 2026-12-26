// @ts-check
// Rotations: matrices, quaternions, Euler angles, axis and angle.
//
// Conventions used inside matlens (engines' own conventions are mapped onto these in spaces.js):
//   - a rotation matrix is a Mat3 in row order that multiplies COLUMN vectors
//   - a quaternion is [x, y, z, w]
//   - angles are in radians
//   - an Euler order such as 'XYZ' names the matrices from left to right:  R = Rx(a) · Ry(b) · Rz(c)
//     (turn about the object's own X, then its new Y, then its new Z — or, the same thing,
//      about the fixed Z, then the fixed Y, then the fixed X). This is three.js's meaning of 'XYZ'.

import { m3mul, m3transpose, m3det, m3inverse, len, unit, cross } from './linalg.js';

/** @typedef {import('./linalg.js').Mat3} Mat3 */
/** @typedef {import('./linalg.js').Vec3} Vec3 */
/** @typedef {[number, number, number, number]} Quat  x, y, z, w */
/** @typedef {'XYZ' | 'XZY' | 'YXZ' | 'YZX' | 'ZXY' | 'ZYX'} EulerOrder */

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;

/** @type {EulerOrder[]} */
export const EULER_ORDERS = ['XYZ', 'XZY', 'YXZ', 'YZX', 'ZXY', 'ZYX'];

/** @param {number} a @returns {Mat3} */
export function rotX(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}
/** @param {number} a @returns {Mat3} */
export function rotY(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}
/** @param {number} a @returns {Mat3} */
export function rotZ(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}
const AXIS_ROT = [rotX, rotY, rotZ];

/** @param {string} order @returns {[number, number, number]} */
function axes(order) {
  const o = String(order).toUpperCase();
  const i = 'XYZ'.indexOf(o[0]), j = 'XYZ'.indexOf(o[1]), k = 'XYZ'.indexOf(o[2]);
  if (o.length !== 3 || i < 0 || j < 0 || k < 0 || i === j || j === k || i === k) throw new RangeError(`Not an Euler order: ${order}`);
  return [i, j, k];
}

/**
 * R = R_first(a) · R_second(b) · R_third(c) for the axes named in `order`.
 * @param {ArrayLike<number>} angles three angles, in the order of the letters
 * @param {string} [order]
 * @returns {Mat3}
 */
export function mat3FromEuler(angles, order = 'XYZ') {
  const [i, j, k] = axes(order);
  return m3mul(m3mul(AXIS_ROT[i](angles[0]), AXIS_ROT[j](angles[1])), AXIS_ROT[k](angles[2]));
}

/**
 * The three angles that give this rotation matrix in the given order.
 * `gimbal` is true when the middle angle is at ±90°: the first and third axes then line up, only
 * their sum (or difference) is fixed, and the third angle is reported as 0.
 * @param {Mat3} m a rotation matrix (orthonormal, determinant +1)
 * @param {string} [order]
 * @param {number} [lockTolerance] how close |sin(middle)| must be to 1 to call it gimbal lock
 * @returns {{ angles: Vec3, gimbal: boolean }}
 */
export function eulerFromMat3(m, order = 'XYZ', lockTolerance = 1e-7) {
  const [i, j, k] = axes(order);
  // even permutations (XYZ, YZX, ZXY) and odd ones (XZY, YXZ, ZYX) differ by a sign
  const s = (j - i + 3) % 3 === 1 ? 1 : -1;
  const at = (/** @type {number} */ r, /** @type {number} */ c) => m[r * 3 + c];
  const sinB = Math.max(-1, Math.min(1, s * at(i, k)));
  const b = Math.asin(sinB);
  if (Math.abs(sinB) < 1 - lockTolerance) {
    return { angles: [Math.atan2(-s * at(j, k), at(k, k)), b, Math.atan2(-s * at(i, j), at(i, i))], gimbal: false };
  }
  return { angles: [Math.atan2(s * at(k, j), at(j, j)), b, 0], gimbal: true };
}

/** @param {ArrayLike<number>} q @returns {Quat} */
export function quatNormalize(q) {
  const l = Math.hypot(q[0], q[1], q[2], q[3]);
  return l > 0 && Number.isFinite(l) ? [q[0] / l, q[1] / l, q[2] / l, q[3] / l] : [0, 0, 0, 1];
}
/** @param {ArrayLike<number>} q */
export const quatLength = (q) => Math.hypot(q[0], q[1], q[2], q[3]);
/** @param {ArrayLike<number>} q @returns {Quat} */
export const quatConjugate = (q) => [-q[0], -q[1], -q[2], q[3]];
/** a ⊗ b : the rotation b followed by the rotation a. @param {ArrayLike<number>} a @param {ArrayLike<number>} b @returns {Quat} */
export function quatMul(a, b) {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3];
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

/**
 * Rotation matrix of a quaternion. The quaternion is used as it is: a quaternion that is not of
 * length 1 gives a matrix that also scales (by the square of its length), which is what most
 * engines' formulas do with it.
 * @param {ArrayLike<number>} q
 * @returns {Mat3}
 */
export function mat3FromQuat(q) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const xx = x * x, yy = y * y, zz = z * z, ww = w * w;
  const xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  return [
    ww + xx - yy - zz, 2 * (xy - wz), 2 * (xz + wy),
    2 * (xy + wz), ww - xx + yy - zz, 2 * (yz - wx),
    2 * (xz - wy), 2 * (yz + wx), ww - xx - yy + zz,
  ];
}

/**
 * Unit quaternion of a rotation matrix (Shepperd's method: divide by the largest term).
 * Of the two quaternions for the same rotation (q and −q) the one with w ≥ 0 is returned.
 * @param {Mat3} m
 * @returns {Quat}
 */
export function quatFromMat3(m) {
  const m00 = m[0], m01 = m[1], m02 = m[2], m10 = m[3], m11 = m[4], m12 = m[5], m20 = m[6], m21 = m[7], m22 = m[8];
  const tr = m00 + m11 + m22;
  /** @type {Quat} */
  let q;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4];
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s];
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
  }
  q = quatNormalize(q);
  return q[3] < 0 ? [-q[0], -q[1], -q[2], -q[3]] : q;
}

/** @param {ArrayLike<number>} axis @param {number} angle @returns {Quat} */
export function quatFromAxisAngle(axis, angle) {
  const a = unit(axis), s = Math.sin(angle / 2);
  return [a[0] * s, a[1] * s, a[2] * s, Math.cos(angle / 2)];
}

/**
 * The axis and the angle (0…π) of a rotation. With no rotation the axis is reported as +X and
 * `any` is true: every axis would do.
 * @param {ArrayLike<number>} q
 * @returns {{ axis: Vec3, angle: number, any: boolean }}
 */
export function axisAngleFromQuat(q) {
  let [x, y, z, w] = quatNormalize(q);
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.hypot(x, y, z);
  const angle = 2 * Math.atan2(s, w);
  if (s < 1e-12) return { axis: [1, 0, 0], angle: 0, any: true };
  return { axis: [x / s, y / s, z / s], angle, any: false };
}

/** @param {ArrayLike<number>} axis @param {number} angle @returns {Mat3} */
export const mat3FromAxisAngle = (axis, angle) => mat3FromQuat(quatFromAxisAngle(axis, angle));

/** Rotate a vector by a unit quaternion. @param {ArrayLike<number>} q @param {ArrayLike<number>} v @returns {Vec3} */
export function quatRotate(q, v) {
  const m = mat3FromQuat(quatNormalize(q));
  return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
}

/**
 * How far a 3x3 is from being a rotation: the largest entry of |MᵀM − I|, and the determinant.
 * @param {Mat3} m
 * @returns {{ error: number, det: number }}
 */
export function rotationError(m) {
  const g = m3mul(m3transpose(m), m);
  let error = 0;
  for (let i = 0; i < 9; i++) error = Math.max(error, Math.abs(g[i] - (i % 4 === 0 ? 1 : 0)));
  return { error, det: m3det(m) };
}

/**
 * The rotation closest to a matrix that has drifted (polar decomposition by Newton's iteration:
 * average the matrix with its inverse transpose until it stops moving). A mirror stays a mirror;
 * null when the matrix cannot be inverted.
 * @param {Mat3} m
 * @returns {Mat3 | null}
 */
export function nearestOrthonormal(m) {
  let r = m.slice();
  for (let n = 0; n < 60; n++) {
    const inv = m3inverse(r);
    if (!inv) return null;
    const it = m3transpose(inv);
    let move = 0;
    const next = new Array(9);
    for (let i = 0; i < 9; i++) {
      next[i] = (r[i] + it[i]) / 2;
      move = Math.max(move, Math.abs(next[i] - r[i]));
    }
    r = next;
    if (move < 1e-15) break;
  }
  return r;
}

/**
 * A rotation that looks from `eye` toward `target`: its columns are the right, up and BACK axes
 * (so the object's −Z points at the target, as an OpenGL-style camera does). Null when the eye is
 * on the target or the up vector is along the line of sight.
 * @param {ArrayLike<number>} eye @param {ArrayLike<number>} target @param {ArrayLike<number>} up
 * @returns {Mat3 | null}
 */
export function lookRotation(eye, target, up) {
  const back = unit([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
  if (len(back) === 0) return null;
  const right = unit(cross(up, back));
  if (len(right) === 0) return null;
  const trueUp = cross(back, right);
  return [right[0], trueUp[0], back[0], right[1], trueUp[1], back[1], right[2], trueUp[2], back[2]];
}

/** The smallest angle between two rotations, in radians. @param {Mat3} a @param {Mat3} b */
export function rotationAngleBetween(a, b) {
  const d = m3mul(m3transpose(a), b);
  const q = quatFromMat3(d);
  return 2 * Math.atan2(Math.hypot(q[0], q[1], q[2]), Math.abs(q[3]));
}
