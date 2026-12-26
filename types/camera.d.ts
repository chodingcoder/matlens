/** @typedef {import('./linalg.js').Mat4} Mat4 */
/** @typedef {import('./linalg.js').Vec3} Vec3 */
/** @typedef {import('./linalg.js').Vec4} Vec4 */
/** @typedef {import('./projection.js').DepthInfo} DepthInfo */
/**
 * @typedef {object} Camera
 * @property {'perspective' | 'orthographic'} type
 * @property {Vec3 | null} position  the eye (perspective); the centre of the view box (orthographic); null if it cannot be found
 * @property {Vec3} forward   unit vector: where the camera looks, in the space the matrix takes its input from
 * @property {Vec3} right     unit vector: the direction that moves a point to the right on screen (+x after the divide)
 * @property {Vec3} up        unit vector: the direction that moves a point toward +y after the divide
 * @property {number} sx      zoom: horizontal
 * @property {number} sy      zoom: vertical
 * @property {number} ox      where straight ahead lands on screen, −1…1 (0: the centre)
 * @property {number} oy
 * @property {number} fovY    radians (perspective)
 * @property {number} fovX
 * @property {number} aspect
 * @property {number} unitScale   how long one input unit is in the camera's units (1 for projection × view; the model's scale for a full MVP)
 * @property {'right' | 'left'} parity  the picture is the right way round for a world of this handedness (with +y up on screen)
 * @property {boolean} clean      right, up and forward are at right angles: a real camera, not a sheared one
 * @property {boolean} depthAligned  depth follows the viewing direction (false: oblique clip plane or something unusual)
 * @property {DepthInfo | null} depth  near and far are distances in the units of the matrix's INPUT (multiply by unitScale for the camera's own units)
 * @property {string[]} issues
 */
/**
 * @param {Mat4} m  in matlens's form
 * @param {{ noise?: number, depth?: 'gl' | 'zo' | null }} [opts]
 * @returns {Camera | null}  null when the matrix has no usable w row or is not finite
 */
export function readCamera(m: Mat4, opts?: {
    noise?: number;
    depth?: "gl" | "zo" | null;
}): Camera | null;
/**
 * The eight corners of what a camera sees, between two distances (perspective) — or of its view
 * box (orthographic). Order: near bottom-left, bottom-right, top-right, top-left, then the same far.
 * @param {Camera} cam
 * @param {number} dNear @param {number} dFar  distances in front of the eye, in the units of the matrix's input (ignored for orthographic)
 * @returns {Vec3[] | null}
 */
export function frustumCorners(cam: Camera, dNear: number, dFar: number): Vec3[] | null;
/**
 * The six planes of the view volume, straight from the matrix (Gribb & Hartmann). Each plane is
 * [a, b, c, d] with a·x + b·y + c·z + d ≥ 0 for points inside, and (a, b, c) of length 1.
 * @param {Mat4} m @param {'gl' | 'zo'} depthMin  whether clip-space depth starts at −w ('gl') or 0 ('zo')
 * @returns {{ left: Vec4, right: Vec4, bottom: Vec4, top: Vec4, near: Vec4, far: Vec4 }}
 */
export function frustumPlanes(m: Mat4, depthMin?: "gl" | "zo"): {
    left: Vec4;
    right: Vec4;
    bottom: Vec4;
    top: Vec4;
    near: Vec4;
    far: Vec4;
};
/**
 * Corners of the view volume by undoing the matrix on the corners of clip space. Works for any
 * invertible matrix; points at infinity come back as null.
 * @param {Mat4} m @param {number} zNear @param {number} zFar  depth after the divide at the two ends
 * @returns {(Vec3 | null)[] | null}
 */
export function unprojectCorners(m: Mat4, zNear: number, zFar: number): (Vec3 | null)[] | null;
export type Mat4 = import("./linalg.js").Mat4;
export type Vec3 = import("./linalg.js").Vec3;
export type Vec4 = import("./linalg.js").Vec4;
export type DepthInfo = import("./projection.js").DepthInfo;
export type Camera = {
    type: "perspective" | "orthographic";
    /**
     * the eye (perspective); the centre of the view box (orthographic); null if it cannot be found
     */
    position: Vec3 | null;
    /**
     * unit vector: where the camera looks, in the space the matrix takes its input from
     */
    forward: Vec3;
    /**
     * unit vector: the direction that moves a point to the right on screen (+x after the divide)
     */
    right: Vec3;
    /**
     * unit vector: the direction that moves a point toward +y after the divide
     */
    up: Vec3;
    /**
     * zoom: horizontal
     */
    sx: number;
    /**
     * zoom: vertical
     */
    sy: number;
    /**
     * where straight ahead lands on screen, −1…1 (0: the centre)
     */
    ox: number;
    oy: number;
    /**
     * radians (perspective)
     */
    fovY: number;
    fovX: number;
    aspect: number;
    /**
     * how long one input unit is in the camera's units (1 for projection × view; the model's scale for a full MVP)
     */
    unitScale: number;
    /**
     * the picture is the right way round for a world of this handedness (with +y up on screen)
     */
    parity: "right" | "left";
    /**
     * right, up and forward are at right angles: a real camera, not a sheared one
     */
    clean: boolean;
    /**
     * depth follows the viewing direction (false: oblique clip plane or something unusual)
     */
    depthAligned: boolean;
    /**
     * near and far are distances in the units of the matrix's INPUT (multiply by unitScale for the camera's own units)
     */
    depth: DepthInfo | null;
    issues: string[];
};
