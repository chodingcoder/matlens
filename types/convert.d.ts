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
export function frame(hand: "left" | "right", upAxis: string, forwardAxis: string): Mat3;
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
export function axisMap(from: Space, to: Space, mode?: ConvertMode): AxisMap;
/**
 * The swap between the two engines' camera (and light) axes: where the object points, and its top.
 * @param {Space} from @param {Space} to
 * @returns {AxisMap}
 */
export function cameraAxisMap(from: Space, to: Space): AxisMap;
/** @param {ArrayLike<number>} p @param {AxisMap} map @returns {Vec3} */
export function convertPoint(p: ArrayLike<number>, map: AxisMap): Vec3;
/** @param {ArrayLike<number>} d @param {AxisMap} map @returns {Vec3} */
export function convertDirection(d: ArrayLike<number>, map: AxisMap): Vec3;
/**
 * A scale vector: the same amounts, on the axes' new names.
 * @param {ArrayLike<number>} s @param {AxisMap} map @returns {Vec3}
 */
export function convertScale(s: ArrayLike<number>, map: AxisMap): Vec3;
/**
 * A rotation as a quaternion [x, y, z, w].
 * @param {ArrayLike<number>} q @param {AxisMap} map
 * @param {AxisMap | null} [local]  the map for the object's own axes, when it is not the same as the world's (cameras, lights)
 * @returns {Quat}
 */
export function convertQuat(q: ArrayLike<number>, map: AxisMap, local?: AxisMap | null): Quat;
/**
 * A rotation (or any 3×3) between spaces.
 * @param {Mat3} R @param {AxisMap} map @param {AxisMap | null} [local]
 * @returns {Mat3}
 */
export function convertRotation(R: Mat3, map: AxisMap, local?: AxisMap | null): Mat3;
/**
 * A 4×4 transform (in matlens's form) between spaces.
 * @param {Mat4} m @param {AxisMap} map @param {AxisMap | null} [local]
 * @returns {Mat4}
 */
export function convertMatrix(m: Mat4, map: AxisMap, local?: AxisMap | null): Mat4;
/**
 * The swap as words: "x' = −x, y' = z, z' = −y, then × 100".
 * @param {AxisMap} map
 * @returns {{ axes: string, unit: string | null }}
 */
export function describeMap(map: AxisMap): {
    axes: string;
    unit: string | null;
};
/**
 * Where each of the source's named directions ends up, for showing the swap is the intended one.
 * @param {AxisMap} map
 * @returns {{ up: string, front: string, right: string }}  destination axes such as '+Z'
 */
export function mapLandmarks(map: AxisMap): {
    up: string;
    front: string;
    right: string;
};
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
export function clipFix(from: {
    depth: "gl" | "zo";
    ndcY: "up" | "down";
}, to: {
    depth: "gl" | "zo";
    ndcY: "up" | "down";
}): Mat4;
/**
 * The inverse of a swap, for going back.
 * @param {AxisMap} map @returns {AxisMap}
 */
export function invertMap(map: AxisMap): AxisMap;
export type Mat3 = import("./linalg.js").Mat3;
export type Mat4 = import("./linalg.js").Mat4;
export type Vec3 = import("./linalg.js").Vec3;
export type Quat = import("./rotation.js").Quat;
export type Space = import("./spaces.js").Space;
export type ConvertMode = "front" | "look";
export type AxisMap = {
    from: Space;
    to: Space;
    mode: ConvertMode;
    /**
     * the signed swap of axes
     */
    C: Mat3;
    Cinv: Mat3;
    /**
     * how many destination units one source unit is
     */
    unit: number;
    /**
     * −1 when the handedness changes
     */
    det: -1 | 1;
    /**
     * each destination coordinate in terms of the source's, e.g. ['-x', 'z', '-y']
     */
    formula: [string, string, string];
    /**
     * nothing changes at all
     */
    identity: boolean;
};
