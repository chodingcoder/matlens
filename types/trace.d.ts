/**
 * @param {TraceInput} input
 * @returns {Trace}
 */
export function trace(input: TraceInput): Trace;
/**
 * Which product of its parts a combined matrix is. Tries every order, with each part as given or
 * transposed. All matrices are in matlens's form (they multiply column vectors), so there is one
 * right answer: projection × view × model.
 *
 * @param {Mat4} target
 * @param {Record<string, Mat4>} parts  two or three named matrices, e.g. { model, view, projection }
 * @param {number} [tolerance] relative
 * @returns {{ order: string[], transposed: string[], verdict: 'pipeline' | 'reversed' | 'pipeline-transposed' | 'other', error: number }[]}
 *   matches, simplest first; `order` is left to right as multiplied.
 *   'pipeline'            the right order
 *   'reversed'            model × view × projection: the order for row vectors, used with column-vector matrices
 *   'pipeline-transposed' the right product, but the combined matrix is written the other way round from its parts
 */
export function matchProduct(target: Mat4, parts: Record<string, Mat4>, tolerance?: number): {
    order: string[];
    transposed: string[];
    verdict: "pipeline" | "reversed" | "pipeline-transposed" | "other";
    error: number;
}[];
export type Mat4 = import("./linalg.js").Mat4;
export type Vec3 = import("./linalg.js").Vec3;
export type Vec4 = import("./linalg.js").Vec4;
export type TraceInput = {
    /**
     * local → world
     */
    model?: Mat4;
    /**
     * world → view (camera) space
     */
    view?: Mat4;
    /**
     * view → clip
     */
    projection?: Mat4;
    /**
     * everything in one matrix (projection × view, or projection × view × model); used instead of the three above
     */
    combined?: Mat4;
    /**
     * one point, or three for a triangle
     */
    points: ArrayLike<number>[];
    viewport?: {
        width: number;
        height: number;
    };
    /**
     * clip-space depth range of the API; inferred from the projection when not given
     */
    depth?: "gl" | "zo";
    /**
     * 'down' for Vulkan
     */
    ndcY?: "up" | "down";
    frontFace?: "ccw" | "cw" | null;
    cull?: "none" | "back" | "front";
};
export type Step = {
    space: "local" | "world" | "view" | "input" | "clip" | "ndc" | "pixel";
    /**
     * what produced it
     */
    by: "model" | "view" | "projection" | "combined" | "divide" | "viewport" | null;
    value: number[];
};
export type Outside = {
    id: "not-finite" | "behind" | "w-zero" | "left" | "right" | "bottom" | "top" | "near" | "far";
    /**
     * how far: fraction of the screen's width or height beyond the edge; distance for behind / near / far when it is known (else NaN)
     */
    by: number;
    /**
     * for 'not-finite': the step where the bad number first appeared
     */
    at: string | null;
};
export type PointTrace = {
    steps: Step[];
    inside: boolean;
    outside: Outside[];
    /**
     * from the top-left corner of the image
     */
    pixel: [number, number] | null;
    /**
     * the value written to the depth buffer, 0…1
     */
    depth: number | null;
    /**
     * where the point is as the camera sees it, in the units of the space the camera was found in
     */
    relative: {
        ahead: number;
        right: number;
        up: number;
    } | null;
};
export type WhatIf = {
    /**
     * 'transpose-model' | 'transpose-view' | 'transpose-projection' | 'transpose-combined' | 'invert-view' | 'flip-look' | 'depth-gl'
     */
    id: string;
    /**
     * how many of the points it brings on screen
     */
    fixes: number;
    pixels: ([number, number] | null)[];
};
export type Facing = {
    /**
     * as it appears on screen
     */
    winding: "ccw" | "cw" | "edge-on";
    /**
     * null when the API has no default front face and none was given
     */
    front: boolean | null;
    culled: boolean;
    /**
     * the model (or combined) matrix mirrors, which is what reverses the winding
     */
    mirrored: boolean;
};
export type Trace = {
    points: PointTrace[];
    /**
     * at least part of it is on screen and not culled
     */
    visible: boolean;
    inside: "all" | "some" | "none";
    /**
     * the sides every point is outside of (the whole thing is out of view that way)
     */
    sharedOutside: string[];
    /**
     * for a triangle
     */
    facing: Facing | null;
    /**
     * single changes that would bring it on screen (only when it is not)
     */
    whatIf: WhatIf[];
    setup: {
        depth: "gl" | "zo";
        depthAssumed: boolean;
        reversed: boolean;
        near: number | null;
        far: number | null;
        look: -1 | 1 | null;
        perspective: boolean | null;
    };
    /**
     * 'depth-mismatch-gl-on-zo' | 'depth-mismatch-zo-on-gl' | 'no-projection' | 'mirrored'
     */
    notes: string[];
};
