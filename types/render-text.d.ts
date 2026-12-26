/** @typedef {import('./report.js').Report} Report */
/**
 * @typedef {object} TextOptions
 * @property {string} [lang]     'en' | 'ko'
 * @property {boolean} [color]   ANSI colours
 * @property {boolean} [math]    show the working behind each block and finding
 * @property {boolean} [code]    show the numbers as code
 * @property {number} [width]    wrap at this many columns (default 88)
 * @property {boolean} [ascii]   plain marks instead of ✖ ⚠ ✔ (for consoles without those glyphs)
 * @property {string} [command]  how the program was called, for the hints ("npx matlens")
 */
/** How many columns a string takes: Korean, Chinese and Japanese characters are two wide. @param {string} s */
export function columns(s: string): number;
/**
 * Break text at spaces so that no line is wider than `width` columns.
 * @param {string} text @param {number} width
 * @returns {string[]}
 */
export function wrap(text: string, width: number): string[];
/**
 * A matrix as aligned rows of numbers.
 * @param {{ size: 3 | 4, values: number[] }} grid
 * @returns {string[]}
 */
export function gridLines(grid: {
    size: 3 | 4;
    values: number[];
}): string[];
/**
 * @param {Report} report
 * @param {TextOptions} [opts]
 * @returns {string}
 */
export function renderText(report: Report, opts?: TextOptions): string;
export type Report = import("./report.js").Report;
export type TextOptions = {
    /**
     * 'en' | 'ko'
     */
    lang?: string;
    /**
     * ANSI colours
     */
    color?: boolean;
    /**
     * show the working behind each block and finding
     */
    math?: boolean;
    /**
     * show the numbers as code
     */
    code?: boolean;
    /**
     * wrap at this many columns (default 88)
     */
    width?: number;
    /**
     * plain marks instead of ✖ ⚠ ✔ (for consoles without those glyphs)
     */
    ascii?: boolean;
    /**
     * how the program was called, for the hints ("npx matlens")
     */
    command?: string;
};
