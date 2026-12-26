export const VERSION: "0.1.0";
export function explain(input: string | ArrayLike<number>, options?: import("./explain.js").ExplainOptions): import("./report.js").Report;
export function trace(options: import("./explain-trace.js").TraceOptions): import("./report.js").Report;
export function convert(input: string | ArrayLike<number>, options: import("./explain-convert.js").ConvertOptions): import("./report.js").Report;
export function toText(report: import("./report.js").Report, options?: import("./render-text.js").TextOptions): string;
export function toJSON(report: import("./report.js").Report, lang?: string): {
    kind: "rotation" | "matrix" | "none" | "vector" | "trace" | "convert";
    what: string;
    verdict: string;
    summary: string;
    notes: string[];
    blocks: {
        grid?: {
            size: 3 | 4;
            values: number[];
        };
        id: string;
        title: string;
        alternative: boolean;
        rows: {
            hint?: string;
            label: string;
            value: string;
        }[];
        lines: string[];
        math: string[];
    }[];
    findings: {
        fix: import("./codegen.js").Code[];
        title: string;
        body: string[];
        math: string | null;
        id: string;
        level: "error" | "warn" | "info" | "ok";
    }[];
    code: import("./codegen.js").Code[];
    data: Record<string, any>;
};
export function engines(): {
    id: string;
    name: string;
    handedness: "right" | "left";
    up: string;
    forward: string;
    unit: string;
    quaternionOrder: "xyzw" | "wxyz";
    eulerOrder: string;
    eulerUnit: "deg" | "rad";
    vectors: "column" | "row";
    aliases: string[];
}[];
export function graphicsApis(): {
    id: string;
    name: string;
    depth: string;
    ndcY: "up" | "down";
    frontFace: "ccw" | "cw";
    aliases: string[];
}[];
export * as linalg from "./linalg.js";
export * as rotation from "./rotation.js";
/**
 * what explain(), trace() and convert() return
 */
export type Report = import("./report.js").Report;
/**
 * one thing matlens noticed: an id, a level and the numbers that go with it
 */
export type Finding = import("./report.js").Finding;
/**
 * one titled group of rows in a report
 */
export type Block = import("./report.js").Block;
export type Row = import("./report.js").Row;
/**
 * a sentence before it is written out: an id and its numbers
 */
export type Msg = import("./report.js").Msg;
/**
 * a snippet for one engine
 */
export type Code = import("./codegen.js").Code;
export type ExplainOptions = import("./explain.js").ExplainOptions;
export type TraceOptions = import("./explain-trace.js").TraceOptions;
export type ConvertOptions = import("./explain-convert.js").ConvertOptions;
export type TextOptions = import("./render-text.js").TextOptions;
/**
 * what buildScene() returns: lines, points and labels to draw
 */
export type Scene = import("./scene.js").Scene;
export type SceneItem = import("./scene.js").Item;
export type Vec3 = import("./linalg.js").Vec3;
export type Mat3 = import("./linalg.js").Mat3;
export type Mat4 = import("./linalg.js").Mat4;
export type Quat = import("./rotation.js").Quat;
import { buildScene } from './scene.js';
import { verdict } from './report.js';
import { translator } from './i18n.js';
import { pickLanguage } from './i18n.js';
import { LANGUAGES } from './i18n.js';
import { findSpace } from './spaces.js';
import { findApi } from './spaces.js';
import { CODE_ENGINES } from './codegen.js';
import { CODE_NAMES } from './codegen.js';
import { byEngine } from './codegen.js';
export { buildScene, verdict, translator, pickLanguage, LANGUAGES, findSpace, findApi, CODE_ENGINES, CODE_NAMES, byEngine };
export { parseText, parseNumbers } from "./parse.js";
export { decomposeAffine, composeTRS, cameraOfView, normalMatrix } from "./affine.js";
export { readPerspective, readOrthographic, makePerspective, makeOrthographic, depthAt, depthResolution } from "./projection.js";
export { readCamera, frustumCorners, frustumPlanes } from "./camera.js";
export { axisMap, convertPoint, convertDirection, convertQuat, convertRotation, convertMatrix } from "./convert.js";
export { trace as tracePoints, matchProduct } from "./trace.js";
