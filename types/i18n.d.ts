/**
 * The language to use for a locale string such as "ko-KR" or "en_US.UTF-8".
 * @param {string | null | undefined} locale
 * @returns {'en' | 'ko'}
 */
export function pickLanguage(locale: string | null | undefined): "en" | "ko";
/**
 * How a value sounds at its end when read aloud in Korean: '' (open syllable), 'l' (ends in ㄹ) or
 * 'o' (ends in another consonant). Numbers are read as numbers, "°" as 도, Latin words by their last sound.
 * @param {string} value
 * @returns {'' | 'l' | 'o'}
 */
export function koreanEnding(value: string): "" | "l" | "o";
/**
 * The Korean particle that fits after a value: josa('45', '을') is '를', josa('100', '을') is '을'.
 * Forms that begin with 이 (이라서, 이고) lose it after an open syllable.
 * @param {string} value @param {string} particle
 */
export function josa(value: string, particle: string): string;
/**
 * @typedef {object} Translator
 * @property {string} lang
 * @property {(m: Msg | string | number | null | undefined) => string} text   a message as a sentence
 * @property {(f: Finding) => { title: string, body: string[], math: string | null }} finding
 * @property {(key: string) => string} ui   fixed words of the interface
 * @property {(id: string) => boolean} has
 */
/**
 * @param {string} [lang]  'en' or 'ko'
 * @returns {Translator}
 */
export function translator(lang?: string): Translator;
/**
 * Every message id and finding id a report uses. For checking that the language files are complete.
 * @param {Report} report
 * @returns {{ messages: Set<string>, findings: Set<string> }}
 */
export function idsIn(report: Report): {
    messages: Set<string>;
    findings: Set<string>;
};
/**
 * A report with every message written out in one language: plain data, ready for JSON.
 * @param {Report} report @param {string} [lang]
 */
export function spell(report: Report, lang?: string): {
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
/** @typedef {import('./report.js').Msg} Msg */
/** @typedef {import('./report.js').Finding} Finding */
/** @typedef {import('./report.js').Report} Report */
/** @typedef {{ name: string, ui: Record<string, string>, messages: Record<string, string>, findings: Record<string, { title: string, body: string | string[], math?: string }> }} Language */
/** @type {Record<string, Language>} */
export const LANGUAGES: Record<string, Language>;
export type Translator = {
    lang: string;
    /**
     * a message as a sentence
     */
    text: (m: Msg | string | number | null | undefined) => string;
    finding: (f: Finding) => {
        title: string;
        body: string[];
        math: string | null;
    };
    /**
     * fixed words of the interface
     */
    ui: (key: string) => string;
    has: (id: string) => boolean;
};
export type Msg = import("./report.js").Msg;
export type Finding = import("./report.js").Finding;
export type Report = import("./report.js").Report;
export type Language = {
    name: string;
    ui: Record<string, string>;
    messages: Record<string, string>;
    findings: Record<string, {
        title: string;
        body: string | string[];
        math?: string;
    }>;
};
