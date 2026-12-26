// @ts-check
// The shape of what matlens says.
//
// A report holds no sentences. It holds message ids with the numbers that go into them, so the
// same report can be shown in any language (src/lang/), as text in a terminal, as a web page, or
// handed to a program as JSON. Numbers inside a report are already written out as text, the same
// in every language.

/**
 * @typedef {{ id: string, p?: Record<string, string | number | Msg | null | undefined> }} Msg
 *   a message: an id from the language files, with the values that fill its {placeholders}
 *
 * @typedef {object} Row
 * @property {Msg} label
 * @property {string | Msg} value
 * @property {Msg} [hint]     a short remark after the value
 *
 * @typedef {object} Block
 * @property {string} id
 * @property {Msg} title
 * @property {Row[]} rows
 * @property {Msg[]} lines    plain sentences
 * @property {Msg[]} math     the working behind the rows, shown on request
 * @property {{ size: 3 | 4, values: number[] } | null} grid   a matrix to draw, in matlens's form
 * @property {boolean} alternative   another way of reading the same numbers (shown after the main reading)
 *
 * @typedef {import('./codegen.js').Code} Code
 *
 * @typedef {object} Finding
 * @property {string} id
 * @property {'error' | 'warn' | 'info' | 'ok'} level
 * @property {Record<string, string | number | Msg | null | undefined>} p  values for the finding's title, body and math
 * @property {Code[]} code    how to fix it, in code
 *
 * @typedef {object} Report
 * @property {'matrix' | 'rotation' | 'vector' | 'trace' | 'convert' | 'none'} kind
 * @property {Msg} what       one line: what these numbers are
 * @property {Msg[]} notes    how the input was read, and what was assumed
 * @property {Block[]} blocks
 * @property {Finding[]} findings   most serious first
 * @property {Code[]} code    the same numbers as code
 * @property {Record<string, any>} data   the values behind the report, for programs
 */

/** @param {string} id @param {Msg['p']} [p] @returns {Msg} */
export const msg = (id, p) => (p ? { id, p } : { id });

/** @param {string | Msg} label @param {string | Msg} value @param {Msg} [hint] @returns {Row} */
export const row = (label, value, hint) => {
  /** @type {Row} */
  const r = { label: typeof label === 'string' ? msg(label) : label, value };
  if (hint) r.hint = hint;
  return r;
};

/**
 * @param {string} id @param {string | Msg} title
 * @param {Partial<Pick<Block, 'rows' | 'lines' | 'math' | 'grid' | 'alternative'>>} [parts]
 * @returns {Block}
 */
export const block = (id, title, parts = {}) => ({
  id, title: typeof title === 'string' ? msg(title) : title,
  rows: parts.rows || [], lines: parts.lines || [], math: parts.math || [], grid: parts.grid || null, alternative: !!parts.alternative,
});

/**
 * @param {string} id @param {Finding['level']} level @param {Finding['p']} [p] @param {Code[]} [code]
 * @returns {Finding}
 */
export const finding = (id, level, p = {}, code = []) => ({ id, level, p, code });

// problems first, then the all-clear, then the remarks that are only worth knowing
const ORDER = { error: 0, warn: 1, ok: 2, info: 3 };

/**
 * @param {Report['kind']} kind @param {Msg} what
 * @returns {Report}
 */
export const emptyReport = (kind, what) => ({ kind, what, notes: [], blocks: [], findings: [], code: [], data: {} });

/** Most serious first; the order they were found in otherwise. @param {Finding[]} list */
export function sortFindings(list) {
  return list.map((f, i) => ({ f, i })).sort((a, b) => ORDER[a.f.level] - ORDER[b.f.level] || a.i - b.i).map((x) => x.f);
}

/** The worst level among the findings: what the whole report comes to. @param {Report} r @returns {'error' | 'warn' | 'ok'} */
export function verdict(r) {
  if (r.findings.some((f) => f.level === 'error')) return 'error';
  if (r.findings.some((f) => f.level === 'warn')) return 'warn';
  return 'ok';
}
