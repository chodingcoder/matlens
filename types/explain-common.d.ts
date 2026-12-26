/**
 * A rotation as one engine's own three angles.
 * @param {Mat3} R @param {Space} space @param {string | null} [namedOrder]
 * @returns {{ text: string, gimbal: boolean, native: number[], order: string } | null}
 */
export function eulerIn(R: Mat3, space: Space, namedOrder?: string | null): {
    text: string;
    gimbal: boolean;
    native: number[];
    order: string;
} | null;
/**
 * Rows that describe a rotation: the turn itself, the quaternion, and each engine's angles.
 * @param {Mat3} R  a proper rotation
 * @param {{ space: Space | null, namedOrder?: string | null, quatOrder?: 'xyzw' | 'wxyz' | null }} o
 * @returns {{ rows: Row[], gimbal: string[], quat: import('./rotation.js').Quat, axisAngle: { axis: number[], angle: number } }}
 */
export function rotationRows(R: Mat3, o: {
    space: Space | null;
    namedOrder?: string | null;
    quatOrder?: "xyzw" | "wxyz" | null;
}): {
    rows: Row[];
    gimbal: string[];
    quat: import("./rotation.js").Quat;
    axisAngle: {
        axis: number[];
        angle: number;
    };
};
/**
 * The name people use for an aspect ratio, when it has one.
 * @param {number} a width / height
 * @returns {string | null}
 */
export function aspectName(a: number): string | null;
/**
 * A scale factor that is what changing units looks like.
 * @param {number} s
 * @returns {{ from: string, to: string } | null}
 */
export function unitFactor(s: number): {
    from: string;
    to: string;
} | null;
/**
 * The size of the picture in pixels, from "1920x1080" or { width, height }. Null when none was given.
 * @param {string | { width: number, height: number } | null | undefined} v
 * @returns {{ width: number, height: number } | null}
 */
export function readViewport(v: string | {
    width: number;
    height: number;
} | null | undefined): {
    width: number;
    height: number;
} | null;
/** @typedef {import('./report.js').Row} Row */
/** @typedef {import('./report.js').Msg} Msg */
/** @typedef {import('./spaces.js').Space} Space */
/** @typedef {import('./linalg.js').Mat3} Mat3 */
/** The engines whose Euler angles are listed when no engine was named. */
export const EULER_ENGINES: string[];
export function n(x: number, sig?: number): string;
export function v3(v: ArrayLike<number>, noise?: number, sig?: number): string;
export type Row = import("./report.js").Row;
export type Msg = import("./report.js").Msg;
export type Space = import("./spaces.js").Space;
export type Mat3 = import("./linalg.js").Mat3;
