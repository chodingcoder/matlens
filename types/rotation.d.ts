/** @param {number} a @returns {Mat3} */
export function rotX(a: number): Mat3;
/** @param {number} a @returns {Mat3} */
export function rotY(a: number): Mat3;
/** @param {number} a @returns {Mat3} */
export function rotZ(a: number): Mat3;
/**
 * R = R_first(a) · R_second(b) · R_third(c) for the axes named in `order`.
 * @param {ArrayLike<number>} angles three angles, in the order of the letters
 * @param {string} [order]
 * @returns {Mat3}
 */
export function mat3FromEuler(angles: ArrayLike<number>, order?: string): Mat3;
/**
 * The three angles that give this rotation matrix in the given order.
 * `gimbal` is true when the middle angle is at ±90°: the first and third axes then line up, only
 * their sum (or difference) is fixed, and the third angle is reported as 0.
 * @param {Mat3} m a rotation matrix (orthonormal, determinant +1)
 * @param {string} [order]
 * @param {number} [lockTolerance] how close |sin(middle)| must be to 1 to call it gimbal lock
 * @returns {{ angles: Vec3, gimbal: boolean }}
 */
export function eulerFromMat3(m: Mat3, order?: string, lockTolerance?: number): {
    angles: Vec3;
    gimbal: boolean;
};
/** @param {ArrayLike<number>} q @returns {Quat} */
export function quatNormalize(q: ArrayLike<number>): Quat;
/** a ⊗ b : the rotation b followed by the rotation a. @param {ArrayLike<number>} a @param {ArrayLike<number>} b @returns {Quat} */
export function quatMul(a: ArrayLike<number>, b: ArrayLike<number>): Quat;
/**
 * Rotation matrix of a quaternion. The quaternion is used as it is: a quaternion that is not of
 * length 1 gives a matrix that also scales (by the square of its length), which is what most
 * engines' formulas do with it.
 * @param {ArrayLike<number>} q
 * @returns {Mat3}
 */
export function mat3FromQuat(q: ArrayLike<number>): Mat3;
/**
 * Unit quaternion of a rotation matrix (Shepperd's method: divide by the largest term).
 * Of the two quaternions for the same rotation (q and −q) the one with w ≥ 0 is returned.
 * @param {Mat3} m
 * @returns {Quat}
 */
export function quatFromMat3(m: Mat3): Quat;
/** @param {ArrayLike<number>} axis @param {number} angle @returns {Quat} */
export function quatFromAxisAngle(axis: ArrayLike<number>, angle: number): Quat;
/**
 * The axis and the angle (0…π) of a rotation. With no rotation the axis is reported as +X and
 * `any` is true: every axis would do.
 * @param {ArrayLike<number>} q
 * @returns {{ axis: Vec3, angle: number, any: boolean }}
 */
export function axisAngleFromQuat(q: ArrayLike<number>): {
    axis: Vec3;
    angle: number;
    any: boolean;
};
/** Rotate a vector by a unit quaternion. @param {ArrayLike<number>} q @param {ArrayLike<number>} v @returns {Vec3} */
export function quatRotate(q: ArrayLike<number>, v: ArrayLike<number>): Vec3;
/**
 * How far a 3x3 is from being a rotation: the largest entry of |MᵀM − I|, and the determinant.
 * @param {Mat3} m
 * @returns {{ error: number, det: number }}
 */
export function rotationError(m: Mat3): {
    error: number;
    det: number;
};
/**
 * The rotation closest to a matrix that has drifted (polar decomposition by Newton's iteration:
 * average the matrix with its inverse transpose until it stops moving). A mirror stays a mirror;
 * null when the matrix cannot be inverted.
 * @param {Mat3} m
 * @returns {Mat3 | null}
 */
export function nearestOrthonormal(m: Mat3): Mat3 | null;
/**
 * A rotation that looks from `eye` toward `target`: its columns are the right, up and BACK axes
 * (so the object's −Z points at the target, as an OpenGL-style camera does). Null when the eye is
 * on the target or the up vector is along the line of sight.
 * @param {ArrayLike<number>} eye @param {ArrayLike<number>} target @param {ArrayLike<number>} up
 * @returns {Mat3 | null}
 */
export function lookRotation(eye: ArrayLike<number>, target: ArrayLike<number>, up: ArrayLike<number>): Mat3 | null;
/** The smallest angle between two rotations, in radians. @param {Mat3} a @param {Mat3} b */
export function rotationAngleBetween(a: Mat3, b: Mat3): number;
/** @typedef {import('./linalg.js').Mat3} Mat3 */
/** @typedef {import('./linalg.js').Vec3} Vec3 */
/** @typedef {[number, number, number, number]} Quat  x, y, z, w */
/** @typedef {'XYZ' | 'XZY' | 'YXZ' | 'YZX' | 'ZXY' | 'ZYX'} EulerOrder */
export const DEG: number;
export const RAD: number;
/** @type {EulerOrder[]} */
export const EULER_ORDERS: EulerOrder[];
export function quatLength(q: ArrayLike<number>): number;
export function quatConjugate(q: ArrayLike<number>): Quat;
export function mat3FromAxisAngle(axis: ArrayLike<number>, angle: number): Mat3;
export type Mat3 = import("./linalg.js").Mat3;
export type Vec3 = import("./linalg.js").Vec3;
/**
 * x, y, z, w
 */
export type Quat = [number, number, number, number];
export type EulerOrder = "XYZ" | "XZY" | "YXZ" | "YZX" | "ZXY" | "ZYX";
