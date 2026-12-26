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
export function decomposeAffine(m: Mat4, opts?: {
    noise?: number;
}): Affine;
/**
 * The same transform read as a VIEW matrix (world → camera): where the camera is and how it is
 * turned. Null when the matrix cannot be inverted.
 * @param {Affine} a
 * @returns {{ position: Vec3, right: Vec3, up: Vec3, back: Vec3, scaled: boolean } | null}
 */
export function cameraOfView(a: Affine): {
    position: Vec3;
    right: Vec3;
    up: Vec3;
    back: Vec3;
    scaled: boolean;
} | null;
/** Build a matrix from position, rotation matrix and scale: T · R · S. @param {ArrayLike<number>} t @param {Mat3} r @param {ArrayLike<number>} s @returns {Mat4} */
export function composeTRS(t: ArrayLike<number>, r: Mat3, s: ArrayLike<number>): Mat4;
/** The matrix that takes normals along with a transform: the inverse transpose of the 3x3 part. @param {Mat3} linear @returns {Mat3 | null} */
export function normalMatrix(linear: Mat3): Mat3 | null;
export type Mat3 = import("./linalg.js").Mat3;
export type Mat4 = import("./linalg.js").Mat4;
export type Vec3 = import("./linalg.js").Vec3;
export type AffineKind = "identity" | "translation" | "rotation" | "scale" | "rigid" | "similarity" | "trs" | "sheared" | "singular";
export type Affine = {
    /**
     *  identity · translation (a move only) · rotation · scale · rigid (move + turn) ·
     *  similarity (move + turn + the same scale on every axis) · trs (different scale per axis) ·
     *  sheared (the axes are not at right angles: no position/rotation/scale can hold it) ·
     *  singular (it flattens space: at least one axis has no length or the axes are in one plane)
     */
    kind: AffineKind;
    translation: Vec3;
    /**
     * the 3x3 part
     */
    linear: Mat3;
    /**
     * determinant of the 3x3 part
     */
    det: number;
    /**
     * determinant below zero: left and right are swapped
     */
    mirrored: boolean;
    /**
     * length of each axis; one is negative when mirrored
     */
    scale: Vec3;
    /**
     * the three scales are equal in size
     */
    uniform: boolean;
    /**
     * a pure rotation (null when singular)
     */
    rotation: Mat3 | null;
    quat: import("./rotation.js").Quat | null;
    axisAngle: {
        axis: Vec3;
        angle: number;
        any: boolean;
    } | null;
    /**
     * how much each later axis leans into the earlier ones (0 when clean)
     */
    shear: {
        xy: number;
        xz: number;
        yz: number;
    } | null;
    /**
     * the axes are at right angles (rotation applied after scale: R·S)
     */
    columnsOrthogonal: boolean;
    /**
     * the rows are at right angles (scale applied after rotation: S·R)
     */
    rowsOrthogonal: boolean;
    hasTranslation: boolean;
    hasRotation: boolean;
    hasScale: boolean;
    /**
     * how far the rotation part is from exact, when it is close but not exact (else 0)
     */
    drift: number;
    /**
     * the rotation part made exact, when there is drift
     */
    repaired: Mat3 | null;
    /**
     * the tolerance the decisions were made with
     */
    noise: number;
};
