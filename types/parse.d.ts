/**
 * Turn pasted text into numbers plus everything the text says about them.
 * @param {string} text
 * @returns {Parsed}
 */
export function parseText(text: string): Parsed;
/**
 * Three numbers from text, for the places where a point or a size is wanted ("0 1.5 -3", "(0, 1.5, -3)", "X=0 Y=1.5 Z=-3").
 * @param {string | ArrayLike<number> | null | undefined} input
 * @param {number} [want]
 * @returns {number[] | null}
 */
export function parseNumbers(input: string | ArrayLike<number> | null | undefined, want?: number): number[] | null;
/**
 * The precision of numbers that did not come from text: values that are exactly representable as
 * 32-bit floats most likely came from one.
 * @param {ArrayLike<number>} numbers
 */
export function epsilonOfNumbers(numbers: ArrayLike<number>): number;
export type Token = {
    type: "num";
    value: number;
    raw: string;
    start: number;
    end: number;
    line: number;
    drop?: boolean;
    label?: string;
} | {
    type: "word";
    text: string;
    start: number;
    end: number;
    line: number;
} | {
    type: "punct";
    text: string;
    start: number;
    end: number;
    line: number;
};
export type InputKind = "mat4" | "mat3" | "mat3x4" | "mat2d" | "quat" | "euler" | "vec3" | "vec4" | "pose" | "trs" | "empty" | "unknown";
export type Parsed = {
    kind: InputKind;
    /**
     * every number, in the order written
     */
    numbers: number[];
    /**
     * the numbers as grouped by brackets or lines, when that gives equal groups
     */
    rows: number[][] | null;
    /**
     * the recognised source format, e.g. 'unreal-matrix'
     */
    format: string | null;
    /**
     * the engine the format belongs to, e.g. 'unreal'
     */
    space: string | null;
    /**
     * how a 4x4 in this format has to be read (null: not known from the text)
     */
    layout: "as-written" | "transposed" | null;
    quatOrder: "xyzw" | "wxyz" | null;
    angleUnit: "deg" | "rad" | null;
    /**
     * an order named in the text, in the SOURCE's own notation
     */
    eulerOrder: string | null;
    /**
     * labelled values, by lower-case label (x, y, z, w, p, r, translation, …)
     */
    fields: Record<string, number[]>;
    /**
     * how far each number may be from the true value, judged by the digits written
     */
    epsilon: number;
    /**
     * codes such as 'empty', 'collapsed', 'count'
     */
    problems: string[];
    /**
     * the words found in the text, lower-case
     */
    words: string[];
};
