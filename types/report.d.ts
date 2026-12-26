/** Most serious first; the order they were found in otherwise. @param {Finding[]} list */
export function sortFindings(list: Finding[]): Finding[];
/** The worst level among the findings: what the whole report comes to. @param {Report} r @returns {'error' | 'warn' | 'ok'} */
export function verdict(r: Report): "error" | "warn" | "ok";
export function msg(id: string, p?: Msg["p"]): Msg;
export function row(label: string | Msg, value: string | Msg, hint?: Msg): Row;
export function block(id: string, title: string | Msg, parts?: Partial<Pick<Block, "rows" | "lines" | "math" | "grid" | "alternative">>): Block;
export function finding(id: string, level: Finding["level"], p?: Finding["p"], code?: Code[]): Finding;
export function emptyReport(kind: Report["kind"], what: Msg): Report;
/**
 * a message: an id from the language files, with the values that fill its {placeholders}
 */
export type Msg = {
    id: string;
    p?: Record<string, string | number | Msg | null | undefined>;
};
export type Row = {
    label: Msg;
    value: string | Msg;
    /**
     * a short remark after the value
     */
    hint?: Msg;
};
export type Block = {
    id: string;
    title: Msg;
    rows: Row[];
    /**
     * plain sentences
     */
    lines: Msg[];
    /**
     * the working behind the rows, shown on request
     */
    math: Msg[];
    /**
     * a matrix to draw, in matlens's form
     */
    grid: {
        size: 3 | 4;
        values: number[];
    } | null;
    /**
     * another way of reading the same numbers (shown after the main reading)
     */
    alternative: boolean;
};
export type Code = import("./codegen.js").Code;
export type Finding = {
    id: string;
    level: "error" | "warn" | "info" | "ok";
    /**
     * values for the finding's title, body and math
     */
    p: Record<string, string | number | Msg | null | undefined>;
    /**
     * how to fix it, in code
     */
    code: Code[];
};
export type Report = {
    kind: "matrix" | "rotation" | "vector" | "trace" | "convert" | "none";
    /**
     * one line: what these numbers are
     */
    what: Msg;
    /**
     * how the input was read, and what was assumed
     */
    notes: Msg[];
    blocks: Block[];
    /**
     * most serious first
     */
    findings: Finding[];
    /**
     * the same numbers as code
     */
    code: Code[];
    /**
     * the values behind the report, for programs
     */
    data: Record<string, any>;
};
