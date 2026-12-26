/** @param {Context} ctx @returns {Report} */
export function explainQuat(ctx: Context): Report;
/**
 * Whether three numbers are degrees or radians, when nothing says.
 * @param {number[]} v
 * @returns {{ unit: 'deg' | 'rad', sure: boolean }}
 */
export function guessAngleUnit(v: number[]): {
    unit: "deg" | "rad";
    sure: boolean;
};
/** @param {Context} ctx @returns {Report} */
export function explainEuler(ctx: Context): Report;
/** @param {Context} ctx @param {boolean} direction @returns {Report} */
export function explainVector(ctx: Context, direction: boolean): Report;
/**
 * Position, rotation and scale given as separate values (a glTF node, a pose, ten bare numbers).
 * @param {Context} ctx @param {(m: Mat4) => Report} affine
 * @returns {Report}
 */
export function explainTRS(ctx: Context, affine: (m: Mat4) => Report): Report;
export type Report = import("./report.js").Report;
export type Row = import("./report.js").Row;
export type Context = import("./explain.js").Context;
export type Mat3 = import("./linalg.js").Mat3;
export type Mat4 = import("./linalg.js").Mat4;
