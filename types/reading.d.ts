/** @typedef {import('./linalg.js').Mat4} Mat4 */
/**
 * @typedef {object} Reading
 * @property {Mat4} m                         the matrix in matlens's form (row order, multiplies column vectors)
 * @property {'as-written' | 'transposed'} layout
 * @property {'told' | 'certain' | 'likely' | 'assumed' | 'same'} confidence
 *   told: the caller or the pasted format said so · certain/likely: the numbers say so ·
 *   assumed: nothing says, the default was used · same: both ways give the same matrix
 * @property {'as-written' | 'transposed' | null} detected  what the numbers alone suggest (null: they do not say)
 * @property {boolean} mismatch  the numbers clearly suggest the opposite of what was told
 * @property {Mat4} other        the matrix read the other way
 * @property {string} evidence   'affine-row' | 'perspective-row' | 'camera-rows' | 'camera-unit' | 'none' | 'symmetric'
 */
/**
 * How strongly a matrix (in matlens's form) looks like something a renderer would use.
 * 3: a transform with a translation, or a standard perspective projection · 2.5: a perspective
 * projection whose w row is not ±1 · 2.4: a view-projection whose w row is a direction of length 1 ·
 * 2: a transform without translation, or a view-projection whose rows have the shape of a camera ·
 * 0: none of these.
 * @param {Mat4} m @param {number} tol
 * @returns {{ score: number, why: string }}
 */
export function structure(m: Mat4, tol: number): {
    score: number;
    why: string;
};
/**
 * Read sixteen numbers as a matrix.
 * @param {ArrayLike<number>} numbers  sixteen numbers in the order they were written
 * @param {{ layout?: 'as-written' | 'transposed' | null, noise?: number }} [opts]
 *   layout: what the caller or the pasted format says · noise: how far each number may be off
 * @returns {Reading}
 */
export function readMat4(numbers: ArrayLike<number>, opts?: {
    layout?: "as-written" | "transposed" | null;
    noise?: number;
}): Reading;
/**
 * Twelve numbers can be three rows of four (rotation with the translation at the end of each row),
 * four groups of three (the three axes, then the translation), or a Roblox CFrame (the position,
 * then the rotation row by row). The reading whose 3x3 part has axes at right angles wins.
 * @param {ArrayLike<number>} numbers
 * @param {{ shape?: [number, number] | null, format?: string | null, noise?: number }} [opts]
 * @returns {{ m: Mat4, layout: 'rows-3x4' | 'axes-4x3' | 'cframe', confidence: 'told' | 'certain' | 'likely' | 'assumed', candidates: string[] }}
 */
export function readMat3x4(numbers: ArrayLike<number>, opts?: {
    shape?: [number, number] | null;
    format?: string | null;
    noise?: number;
}): {
    m: Mat4;
    layout: "rows-3x4" | "axes-4x3" | "cframe";
    confidence: "told" | "certain" | "likely" | "assumed";
    candidates: string[];
};
/** Nine numbers as a 4x4 with no translation. @param {ArrayLike<number>} n @returns {Mat4} */
export function mat4FromMat3(n: ArrayLike<number>): Mat4;
export { maxAbs };
export type Mat4 = import("./linalg.js").Mat4;
export type Reading = {
    /**
     * the matrix in matlens's form (row order, multiplies column vectors)
     */
    m: Mat4;
    layout: "as-written" | "transposed";
    /**
     *   told: the caller or the pasted format said so · certain/likely: the numbers say so ·
     *   assumed: nothing says, the default was used · same: both ways give the same matrix
     */
    confidence: "told" | "certain" | "likely" | "assumed" | "same";
    /**
     * what the numbers alone suggest (null: they do not say)
     */
    detected: "as-written" | "transposed" | null;
    /**
     * the numbers clearly suggest the opposite of what was told
     */
    mismatch: boolean;
    /**
     * the matrix read the other way
     */
    other: Mat4;
    /**
     * 'affine-row' | 'perspective-row' | 'camera-rows' | 'camera-unit' | 'none' | 'symmetric'
     */
    evidence: string;
};
import { maxAbs } from './linalg.js';
