/**
 * @param {number} k @param {number} B
 * @param {{ depth?: DepthConvention | 'gl' | 'zo' | null, look: -1 | 1, relNoise: number, kNoise?: number }} o
 *   relNoise: how far B and k may be off, as a fraction · kNoise: how far k itself may be off
 * @returns {{ depth: DepthInfo, issues: string[] }}
 */
export function readDepth(k: number, B: number, o: {
    depth?: DepthConvention | "gl" | "zo" | null;
    look: -1 | 1;
    relNoise: number;
    kNoise?: number;
}): {
    depth: DepthInfo;
    issues: string[];
};
/**
 * Take a perspective projection apart. Null when the matrix does not have the shape of one.
 * @param {Mat4} m  in matlens's form
 * @param {{ noise?: number, depth?: 'gl' | 'zo' | null }} [opts]
 *   noise: how far each entry may be off · depth: the depth range of the API it is used with, if known
 * @returns {Projection | null}
 */
export function readPerspective(m: Mat4, opts?: {
    noise?: number;
    depth?: "gl" | "zo" | null;
}): Projection | null;
/**
 * Take an orthographic projection apart. Null when the matrix is not an axis-aligned scale and
 * move (which is all an orthographic projection is).
 * @param {Mat4} m
 * @param {{ noise?: number, depth?: 'gl' | 'zo' | null, look?: -1 | 1 | null }} [opts]
 *   look: the direction its camera looks along, if known. Without it, depth is assumed to grow with distance.
 * @returns {Projection | null}
 */
export function readOrthographic(m: Mat4, opts?: {
    noise?: number;
    depth?: "gl" | "zo" | null;
    look?: -1 | 1 | null;
}): Projection | null;
/** The clip-space depth range of a convention: where the near and far planes land after the divide. @param {DepthConvention} c */
export function depthRange(c: DepthConvention): {
    near: number;
    far: number;
    min: number;
};
/**
 * Depth after the divide for a point at distance d in front of the camera.
 * @param {Projection} p @param {number} d
 */
export function depthAt(p: Projection, d: number): number;
/**
 * How far apart two surfaces at distance d must be for the depth buffer to tell them apart.
 * `bits`: 16 or 24 for an integer buffer, 32 for a 32-bit float buffer.
 * @param {Projection} p @param {number} d @param {16 | 24 | 32} [bits]
 */
export function depthResolution(p: Projection, d: number, bits?: 16 | 24 | 32): number;
/**
 * A perspective projection.
 * @param {{ fovY: number, aspect: number, near: number, far?: number, look?: -1 | 1, depth?: DepthConvention, flipY?: boolean, shiftX?: number, shiftY?: number }} o
 *   fovY in radians · far: omit or Infinity for no far plane
 * @returns {Mat4}
 */
export function makePerspective(o: {
    fovY: number;
    aspect: number;
    near: number;
    far?: number;
    look?: -1 | 1;
    depth?: DepthConvention;
    flipY?: boolean;
    shiftX?: number;
    shiftY?: number;
}): Mat4;
/**
 * An orthographic projection.
 * @param {{ left: number, right: number, bottom: number, top: number, near: number, far: number, look?: -1 | 1, depth?: DepthConvention }} o
 * @returns {Mat4}
 */
export function makeOrthographic(o: {
    left: number;
    right: number;
    bottom: number;
    top: number;
    near: number;
    far: number;
    look?: -1 | 1;
    depth?: DepthConvention;
}): Mat4;
export type Mat4 = import("./linalg.js").Mat4;
export type DepthConvention = "gl" | "zo" | "zo-rev" | "gl-rev";
export type DepthInfo = {
    convention: DepthConvention;
    near: number;
    /**
     * may be Infinity
     */
    far: number;
    reversed: boolean;
    confidence: "told" | "likely" | "assumed";
    /**
     * the other ways the same numbers can be read
     */
    alternatives: {
        convention: DepthConvention;
        near: number;
        far: number;
    }[];
    k: number;
    B: number;
    /**
     * the far plane is known only roughly: the digits run out
     */
    rough?: boolean;
};
export type Projection = {
    type: "perspective" | "orthographic";
    /**
     * the view-space axis the camera looks along: −1 for −Z, +1 for +Z
     */
    look: -1 | 1;
    sx: number;
    sy: number;
    ox: number;
    oy: number;
    flipX: boolean;
    flipY: boolean;
    /**
     * radians (perspective)
     */
    fovY: number;
    /**
     * radians (perspective)
     */
    fovX: number;
    /**
     * width / height
     */
    aspect: number;
    offCenter: boolean;
    depth: DepthInfo;
    /**
     * at the near plane for a perspective projection
     */
    left: number;
    right: number;
    bottom: number;
    top: number;
    /**
     * the size of the w row's entry (1 in every standard projection)
     */
    wScale: number;
    /**
     * 'near-not-positive' | 'far-not-beyond-near' | 'w-scale' | 'depth-constant' | 'depth-unusual'
     */
    issues: string[];
    /**
     * the field of view in degrees that, passed to a function expecting radians, gives exactly this matrix
     */
    fovDegreesBug: number | null;
};
