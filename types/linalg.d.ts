/** Unit vector; a zero vector stays zero. @param {ArrayLike<number>} a @returns {Vec3} */
export function unit(a: ArrayLike<number>): Vec3;
/** Angle between two vectors in radians (0 when either is zero). @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
export function angle(a: ArrayLike<number>, b: ArrayLike<number>): number;
/** Some unit vector at a right angle to `a`. @param {ArrayLike<number>} a @returns {Vec3} */
export function anyPerpendicular(a: ArrayLike<number>): Vec3;
/** @param {Mat3} a @param {Mat3} b @returns {Mat3} */
export function m3mul(a: Mat3, b: Mat3): Mat3;
/** Inverse, or null when the matrix cannot be inverted. @param {Mat3} m @returns {Mat3 | null} */
export function m3inverse(m: Mat3): Mat3 | null;
/** Solve A · x = b for a 3x3 A. Null when A is singular. @param {Mat3} a @param {ArrayLike<number>} b @returns {Vec3 | null} */
export function solve3(a: Mat3, b: ArrayLike<number>): Vec3 | null;
/**
 * Gram–Schmidt on the columns, in the order X, Y, Z: the X axis keeps its direction, Y is straightened
 * against X, Z against both. Returns the orthonormal matrix and what was removed along the way.
 * (The same recipe as CSS `matrix3d` decomposition and Graphics Gems "unmatrix".)
 * @param {Mat3} m
 * @returns {{ q: Mat3, scale: Vec3, shear: { xy: number, xz: number, yz: number } }}
 */
export function gramSchmidt(m: Mat3): {
    q: Mat3;
    scale: Vec3;
    shear: {
        xy: number;
        xz: number;
        yz: number;
    };
};
/** a · b  (apply b first, then a). @param {Mat4} a @param {Mat4} b @returns {Mat4} */
export function m4mul(a: Mat4, b: Mat4): Mat4;
/** Product of several matrices, left to right as written: m4chain(P, V, M) = P·V·M. @param {...Mat4} ms @returns {Mat4} */
export function m4chain(...ms: Mat4[]): Mat4;
/** @param {Mat4} m */
export function m4det(m: Mat4): number;
/** Inverse, or null when the matrix cannot be inverted. @param {Mat4} m @returns {Mat4 | null} */
export function m4inverse(m: Mat4): Mat4 | null;
/** Largest absolute entry. @param {ArrayLike<number>} m */
export function maxAbs(m: ArrayLike<number>): number;
/** Largest absolute difference between two arrays of the same length. @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
export function maxDiff(a: ArrayLike<number>, b: ArrayLike<number>): number;
export function add(a: ArrayLike<number>, b: ArrayLike<number>): Vec3;
export function sub(a: ArrayLike<number>, b: ArrayLike<number>): Vec3;
export function scale(a: ArrayLike<number>, s: number): Vec3;
export function neg(a: ArrayLike<number>): Vec3;
export function dot(a: ArrayLike<number>, b: ArrayLike<number>): number;
export function cross(a: ArrayLike<number>, b: ArrayLike<number>): Vec3;
export function len(a: ArrayLike<number>): number;
export function dist(a: ArrayLike<number>, b: ArrayLike<number>): number;
export function m3identity(): Mat3;
export function m3transpose(m: Mat3): Mat3;
export function m3det(m: Mat3): number;
export function m3mulVec(m: Mat3, v: ArrayLike<number>): Vec3;
export function m3col(m: Mat3, j: number): Vec3;
export function m3row(m: Mat3, i: number): Vec3;
export function m3fromCols(a: ArrayLike<number>, b: ArrayLike<number>, c: ArrayLike<number>): Mat3;
export function m3fromRows(a: ArrayLike<number>, b: ArrayLike<number>, c: ArrayLike<number>): Mat3;
export function m3scale(m: Mat3, s: number): Mat3;
export function m4identity(): Mat4;
export function m4transpose(m: Mat4): Mat4;
export function m4mulVec(m: Mat4, v: ArrayLike<number>): Vec4;
export function m4point(m: Mat4, p: ArrayLike<number>): Vec4;
export function m4dir(m: Mat4, d: ArrayLike<number>): Vec3;
export function m4row(m: Mat4, i: number): Vec4;
export function m4col(m: Mat4, j: number): Vec4;
export function m4upper(m: Mat4): Mat3;
export function m4translation(m: Mat4): Vec3;
export function m4fromM3(a: Mat3, t?: ArrayLike<number>): Mat4;
export function m4translate(x: number, y: number, z: number): Mat4;
export function m4scaling(x: number, y: number, z: number): Mat4;
export type Vec3 = [number, number, number];
export type Vec4 = [number, number, number, number];
/**
 * nine numbers, row order
 */
export type Mat3 = number[];
/**
 * sixteen numbers, row order
 */
export type Mat4 = number[];
