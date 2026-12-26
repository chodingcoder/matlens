/**
 * A number with at most `sig` significant digits and no trailing zeros: 0.30000001 → "0.3",
 * 99.99999 → "100", 1e-9 → "1e-9". Minus zero is written as 0.
 * @param {number} x
 * @param {number} [sig]
 */
export function fmt(x: number, sig?: number): string;
/**
 * Like fmt, but values within `noise` of zero are written as 0 (so −1.2e-17 does not show up in a
 * rotation matrix).
 * @param {number} x @param {number} [noise] @param {number} [sig]
 */
export function fmtClean(x: number, noise?: number, sig?: number): string;
/** @param {ArrayLike<number>} v @param {number} [sig] @param {number} [noise] */
export function fmtVec(v: ArrayLike<number>, sig?: number, noise?: number): string;
/** An angle in degrees, with the sign. @param {number} radians @param {number} [sig] */
export function fmtDeg(radians: number, sig?: number): string;
/** @param {number} x @param {number} n */
export function roundSig(x: number, n: number): number;
/**
 * How far a value is from the nearest number with at most two significant digits (0.1, 0.25 → 0.25
 * counts, 1000, 0.03), as a fraction of the value. People type such numbers for near and far
 * planes; values that come out of the wrong formula do not land on them.
 * @param {number} x
 */
export function niceError(x: number): number;
/**
 * The gap between neighbouring 32-bit floats at this size: how finely a float can place something
 * this far from the origin.
 * @param {number} x
 */
export function float32Step(x: number): number;
/** A 4x4 in row order as four lines of text, columns lined up. @param {ArrayLike<number>} m @param {number} [sig] @param {number} [noise] */
export function fmtMat4(m: ArrayLike<number>, sig?: number, noise?: number): string;
export function clamp(x: number, lo: number, hi: number): number;
