/**
 * Snippets gathered per engine, in the order the engines first appear: one entry to show per engine.
 * @param {Code[]} list
 * @returns {{ engine: string, name: string, language: string, text: string }[]}
 */
export function byEngine(list: Code[]): {
    engine: string;
    name: string;
    language: string;
    text: string;
}[];
/**
 * A 4×4 (in matlens's form) as code.
 * @param {Mat4} m @param {string} engine
 * @returns {Code | null}
 */
export function matrixCode(m: Mat4, engine: string): Code | null;
/**
 * Position, rotation and scale as code that sets them on an object.
 * @param {{ position: ArrayLike<number>, quat: ArrayLike<number>, scale: ArrayLike<number>, rotation?: import('./linalg.js').Mat3 | null }} t  quat is [x, y, z, w]
 * @param {import('./spaces.js').Space} space
 * @returns {Code | null}
 */
export function transformCode(t: {
    position: ArrayLike<number>;
    quat: ArrayLike<number>;
    scale: ArrayLike<number>;
    rotation?: import("./linalg.js").Mat3 | null;
}, space: import("./spaces.js").Space): Code | null;
/**
 * A quaternion [x, y, z, w] written in the engine's own order.
 * @param {ArrayLike<number>} q @param {string} engine
 * @returns {Code | null}
 */
export function quatCode(q: ArrayLike<number>, engine: string): Code | null;
/**
 * A rotation as the engine's own Euler-angle call, when it has one.
 * @param {import('./linalg.js').Mat3} R @param {import('./spaces.js').Space} space
 * @returns {Code | null}
 */
export function eulerCode(R: import("./linalg.js").Mat3, space: import("./spaces.js").Space): Code | null;
/**
 * Short fixes for the mistakes matlens reports, in the engine's own words.
 * @param {string} id  'transpose' | 'normalize-quat' | 'orthonormalize' | 'radians' | 'flip-winding' | 'invert-view' | 'depth-zo' | 'normal-matrix'
 * @param {string | null} engine
 * @param {{ degrees?: number }} [values]  the numbers found in the report, so the fix shows them and not an example
 * @returns {Code[]}
 */
export function fixCode(id: string, engine: string | null, values?: {
    degrees?: number;
}): Code[];
/** @typedef {import('./linalg.js').Mat4} Mat4 */
/** @typedef {{ engine: string, language: string, text: string }} Code */
export const CODE_ENGINES: string[];
/** What to call each of them in front of people. */
export const CODE_NAMES: Readonly<{
    three: "three.js";
    unity: "Unity (C#)";
    unreal: "Unreal (C++)";
    blender: "Blender (Python)";
    godot: "Godot (GDScript)";
    opengl: "OpenGL / GLM (C++)";
    directx: "DirectXMath (C++)";
    roblox: "Roblox (Luau)";
    gltf: "glTF (JSON)";
    numpy: "NumPy (Python)";
}>;
export type Mat4 = import("./linalg.js").Mat4;
export type Code = {
    engine: string;
    language: string;
    text: string;
};
