/** @typedef {import('./report.js').Report} Report */
/** @typedef {import('./report.js').Msg} Msg */
/** @typedef {import('./report.js').Row} Row */
/** @typedef {import('./spaces.js').Space} Space */
/** @typedef {import('./parse.js').Parsed} Parsed */
/**
 * @typedef {object} ExplainOptions
 * @property {string} [as]      what the numbers are, when you know: 'model' | 'view' | 'projection' | 'mvp' | 'quaternion' | 'euler' | 'point' | 'direction'
 * @property {string} [from]    the engine or library they come from: 'unity' | 'unreal' | 'blender' | 'three' | 'godot' | 'opengl' | 'directx' | 'roblox' | 'gltf'
 * @property {string} [layout]  for a matrix: 'row-major' (as on paper, translation in the right-hand column) or 'column-major' (translation in the last four numbers)
 * @property {string} [api]     the graphics API a projection is used with: 'opengl' | 'directx' | 'vulkan' | 'metal' | 'webgpu'
 * @property {'deg' | 'rad'} [unit]   for angles
 * @property {'xyzw' | 'wxyz'} [quatOrder]
 * @property {string} [eulerOrder]    an order such as 'YXZ', in the engine's own notation
 * @property {string | { width: number, height: number }} [viewport]  the size of the picture, e.g. "1920x1080": checked against a projection's aspect ratio
 * @property {string[] | string} [code]  the engines to write code for: names, one name, or 'all'
 *
 * @typedef {object} Context
 * @property {Parsed} parsed
 * @property {ExplainOptions} opts
 * @property {Space | null} space
 * @property {boolean} spaceTold     the engine was named, not guessed from the look of the text
 * @property {import('./spaces.js').Api | null} api
 * @property {number} noise          how far each number may be off
 * @property {string[]} codeEngines
 */
/** @param {string | undefined} layout @returns {'as-written' | 'transposed' | null} */
export function layoutOption(layout: string | undefined): "as-written" | "transposed" | null;
/**
 * @param {string | ArrayLike<number>} input  pasted text, or the numbers themselves
 * @param {ExplainOptions} [opts]
 * @returns {Report}
 */
export function explain(input: string | ArrayLike<number>, opts?: ExplainOptions): Report;
/**
 * A matrix whose bottom row is (0, 0, 0, 1): it moves, turns and stretches, nothing else.
 * @param {Context} ctx @param {Report} report @param {Mat4} M @param {'auto' | 'model' | 'view'} role
 * @returns {Report}
 */
export function affinePart(ctx: Context, report: Report, M: Mat4, role: "auto" | "model" | "view"): Report;
export type Report = import("./report.js").Report;
export type Msg = import("./report.js").Msg;
export type Row = import("./report.js").Row;
export type Space = import("./spaces.js").Space;
export type Parsed = import("./parse.js").Parsed;
export type ExplainOptions = {
    /**
     * what the numbers are, when you know: 'model' | 'view' | 'projection' | 'mvp' | 'quaternion' | 'euler' | 'point' | 'direction'
     */
    as?: string;
    /**
     * the engine or library they come from: 'unity' | 'unreal' | 'blender' | 'three' | 'godot' | 'opengl' | 'directx' | 'roblox' | 'gltf'
     */
    from?: string;
    /**
     * for a matrix: 'row-major' (as on paper, translation in the right-hand column) or 'column-major' (translation in the last four numbers)
     */
    layout?: string;
    /**
     * the graphics API a projection is used with: 'opengl' | 'directx' | 'vulkan' | 'metal' | 'webgpu'
     */
    api?: string;
    /**
     * for angles
     */
    unit?: "deg" | "rad";
    quatOrder?: "xyzw" | "wxyz";
    /**
     * an order such as 'YXZ', in the engine's own notation
     */
    eulerOrder?: string;
    /**
     * the size of the picture, e.g. "1920x1080": checked against a projection's aspect ratio
     */
    viewport?: string | {
        width: number;
        height: number;
    };
    /**
     * the engines to write code for: names, one name, or 'all'
     */
    code?: string[] | string;
};
export type Context = {
    parsed: Parsed;
    opts: ExplainOptions;
    space: Space | null;
    /**
     * the engine was named, not guessed from the look of the text
     */
    spaceTold: boolean;
    api: import("./spaces.js").Api | null;
    /**
     * how far each number may be off
     */
    noise: number;
    codeEngines: string[];
};
export type Mat4 = import("./linalg.js").Mat4;
