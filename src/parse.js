// @ts-check
// Reading pasted text: debugger output, console logs, code, or just numbers.
//
// The goal is to accept what people actually have on their clipboard —
//   Unity's four tab-separated lines, Unreal's "[1 0 0 0] [0 1 0 0] …", a three.js `elements`
//   array from the browser console, `glm::to_string`, a GLSL/HLSL constructor, numpy, Blender's
//   `Matrix((…))`, Godot's `[X: (…), Y: (…), Z: (…), O: (…)]` (and its Basis and Projection), a Roblox CFrame, `P=… Y=… R=…` —
// and to notice, from the shape of the text, where it came from. Where it came from says how the
// numbers are laid out (rows or columns first, x y z w or w x y z, degrees or radians).
//
// Nothing here decides what a matrix MEANS: see reading.js and analyze.js for that.

/**
 * @typedef {'mat4' | 'mat3' | 'mat3x4' | 'mat2d' | 'quat' | 'euler' | 'vec3' | 'vec4' | 'pose' | 'trs' | 'empty' | 'unknown'} InputKind
 *
 * @typedef {object} Parsed
 * @property {InputKind} kind
 * @property {number[]} numbers       every number, in the order written
 * @property {number[][] | null} rows  the numbers as grouped by brackets or lines, when that gives equal groups
 * @property {string | null} format    the recognised source format, e.g. 'unreal-matrix'
 * @property {string | null} space     the engine the format belongs to, e.g. 'unreal'
 * @property {'as-written' | 'transposed' | null} layout  how a 4x4 in this format has to be read (null: not known from the text)
 * @property {'xyzw' | 'wxyz' | null} quatOrder
 * @property {'deg' | 'rad' | null} angleUnit
 * @property {string | null} eulerOrder  an order named in the text, in the SOURCE's own notation
 * @property {Record<string, number[]>} fields  labelled values, by lower-case label (x, y, z, w, p, r, translation, …)
 * @property {number} epsilon          how far each number may be from the true value, judged by the digits written
 * @property {string[]} problems       codes such as 'empty', 'collapsed', 'count'
 * @property {string[]} words          the words found in the text, lower-case
 */

const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y;
const MSVC_SPECIAL = /[-+]?\d\.#(?:INF|QNAN|SNAN|IND)\d*/y;
const WORD = /[A-Za-z_][A-Za-z_0-9]*/y;
const DIMENSION = /\d+[xX×]\d+(?![\d.])/y;

/** @typedef {{ type: 'num', value: number, raw: string, start: number, end: number, line: number, drop?: boolean, label?: string }
 *   | { type: 'word', text: string, start: number, end: number, line: number }
 *   | { type: 'punct', text: string, start: number, end: number, line: number }} Token */

/** @param {string} s @returns {Token[]} */
function tokenize(s) {
  /** @type {Token[]} */
  const out = [];
  let i = 0, line = 0;
  const n = s.length;
  const isWordChar = (/** @type {string} */ c) => /[A-Za-z_0-9]/.test(c);
  while (i < n) {
    const ch = s[i];
    if (ch === '\n') { line++; i++; continue; }
    if (ch === '\r' || ch === ' ' || ch === '\t' || ch === '\u00a0') { i++; continue; }

    // "4x4" in "<Matrix 4x4 (…)>" is a size, not two numbers
    DIMENSION.lastIndex = i;
    if (/\d/.test(ch) && DIMENSION.test(s)) { i = DIMENSION.lastIndex; continue; }

    const signed = (ch === '-' || ch === '+') && i + 1 < n;
    const startsNumber = /\d/.test(ch) || (ch === '.' && /\d/.test(s[i + 1] || '')) || (signed && (/\d/.test(s[i + 1]) || (s[i + 1] === '.' && /\d/.test(s[i + 2] || ''))));
    if (startsNumber) {
      MSVC_SPECIAL.lastIndex = i;
      if (MSVC_SPECIAL.test(s)) {
        const raw = s.slice(i, MSVC_SPECIAL.lastIndex);
        const neg = raw[0] === '-';
        out.push({ type: 'num', value: /INF/.test(raw) ? (neg ? -Infinity : Infinity) : NaN, raw, start: i, end: MSVC_SPECIAL.lastIndex, line });
        i = MSVC_SPECIAL.lastIndex;
        continue;
      }
      NUMBER.lastIndex = i;
      if (NUMBER.test(s)) {
        let end = NUMBER.lastIndex;
        const raw = s.slice(i, end);
        // C-style suffixes: 1.0f, 2.5F, 1.0d, 3L — but not the start of a word such as "0deg"
        if (/[fFdDlL]/.test(s[end] || '') && !isWordChar(s[end + 1] || '')) end++;
        out.push({ type: 'num', value: Number(raw), raw, start: i, end, line });
        i = end;
        continue;
      }
    }

    // nan, inf, infinity, with an optional sign, and MSVC's "-nan(ind)"
    if (/[A-Za-z_]/.test(ch) || (signed && /[A-Za-z]/.test(s[i + 1]))) {
      const wordStart = signed && !/[A-Za-z_]/.test(ch) ? i + 1 : i;
      WORD.lastIndex = wordStart;
      WORD.test(s);
      const end = WORD.lastIndex;
      const text = s.slice(wordStart, end);
      const lower = text.toLowerCase();
      if (lower === 'nan' || lower === 'inf' || lower === 'infinity' || lower === 'nanf' || lower === 'inff') {
        const neg = wordStart > i && ch === '-';
        let e = end;
        if (lower.startsWith('nan') && s[e] === '(') { const close = s.indexOf(')', e); if (close > 0 && close - e < 12) e = close + 1; }
        out.push({ type: 'num', value: lower.startsWith('nan') ? NaN : neg ? -Infinity : Infinity, raw: s.slice(i, e), start: i, end: e, line });
        i = e;
        continue;
      }
      if (wordStart > i) { out.push({ type: 'punct', text: ch, start: i, end: i + 1, line }); i++; continue; }
      out.push({ type: 'word', text, start: wordStart, end, line });
      i = end;
      continue;
    }
    out.push({ type: 'punct', text: ch, start: i, end: i + 1, line });
    i++;
  }
  return out;
}

// labels that carry bookkeeping, not data (the browser console prints these after a typed array)
const NOISE_LABELS = new Set(['bytelength', 'byteoffset', 'length', 'bytes_per_element', 'buffer', 'size', 'count', 'index', 'id', 'uuid', 'version', 'ismatrix4', 'ismatrix3']);
const OPEN = new Set(['(', '[', '{']);
const CLOSE = new Set([')', ']', '}']);

const decimalsOf = (/** @type {string} */ raw) => {
  const m = /^[-+]?(\d*)(?:\.(\d*))?(?:[eE]([-+]?\d+))?$/.exec(raw);
  if (!m) return { decimals: 0, digits: 1 };
  const frac = (m[2] || '').length, exp = m[3] ? Number(m[3]) : 0;
  const digits = ((m[1] || '').replace(/^0+/, '') + (m[2] || '')).replace(/^0+(?=\d)/, '').length || 1;
  return { decimals: frac - exp, digits, hasPoint: m[2] !== undefined };
};

/**
 * Turn pasted text into numbers plus everything the text says about them.
 * @param {string} text
 * @returns {Parsed}
 */
export function parseText(text) {
  const s = String(text ?? '').replace(/\u2212/g, '-'); // a typographic minus sign
  const tokens = tokenize(s);
  /** @type {Parsed} */
  const parsed = {
    kind: 'unknown', numbers: [], rows: null, format: null, space: null, layout: null, quatOrder: null,
    angleUnit: null, eulerOrder: null, fields: {}, epsilon: 0, problems: [], words: [],
  };
  const words = tokens.filter((t) => t.type === 'word').map((t) => /** @type {any} */ (t).text.toLowerCase());
  parsed.words = words;
  const has = (/** @type {string} */ w) => words.includes(w);
  const hasLike = (/** @type {RegExp} */ re) => words.some((w) => re.test(w));

  // ── 1. numbers that are not data ────────────────────────────────────────────────────────────
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'punct') continue;
    const prev = tokens[i - 1], a = tokens[i + 1], b = tokens[i + 2], c = tokens[i + 3];
    // "Float32Array(16) [", "(16) [", "Array(16)", "ArrayBuffer(64)": a length
    if (t.text === '(' && a?.type === 'num' && Number.isInteger(a.value) && b?.type === 'punct' && b.text === ')') {
      const attachedWord = prev?.type === 'word' && prev.end === t.start && /(Array|Buffer|List|Vector)$/.test(prev.text) && !/^(Vector)$/.test(prev.text);
      const beforeList = c?.type === 'punct' && c.text === '[';
      if (attachedWord || (beforeList && (!prev || prev.type !== 'word' || prev.end !== t.start))) a.drop = true;
    }
    // "m[3][0] = 5", "elements[12]": an index glued to a name or to another index
    if (t.text === '[' && t.start > 0 && /[A-Za-z_0-9\]]/.test(s[t.start - 1]) && a?.type === 'num' && Number.isInteger(a.value) && b?.type === 'punct' && b.text === ']') a.drop = true;
    // "[0]: 1.0", "[0] = 1.0": an index in front of a value
    if (t.text === '[' && a?.type === 'num' && Number.isInteger(a.value) && b?.type === 'punct' && b.text === ']' && c?.type === 'punct' && (c.text === ':' || c.text === '=')) a.drop = true;
  }
  // "0: 1", "1: 0", … one per line, as the console prints an opened array
  {
    /** @type {Map<number, Token[]>} */
    const byLine = new Map();
    for (const t of tokens) { if (!byLine.has(t.line)) byLine.set(t.line, []); /** @type {Token[]} */ (byLine.get(t.line)).push(t); }
    /** @type {Token[]} */
    const indexed = [];
    for (const list of byLine.values()) {
      const [a, b, c] = list;
      if (a?.type === 'num' && Number.isInteger(a.value) && a.value >= 0 && !a.raw.includes('.') && b?.type === 'punct' && b.text === ':' && c?.type === 'num') indexed.push(a);
    }
    if (indexed.length >= 3 && indexed.every((t, i) => /** @type {any} */ (t).value === /** @type {any} */ (indexed[0]).value + i)) for (const t of indexed) /** @type {any} */ (t).drop = true;
  }

  // ── 2. labels: "X=1", "x: 1", '"w": 1', "translation: [1, 2, 3]" ───────────────────────────────
  /** @type {{ name: string, values: number[] }[]} */
  const labelled = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'word') continue;
    let j = i + 1;
    if (tokens[j]?.type === 'punct' && /** @type {any} */ (tokens[j]).text === '"') j++;
    if (tokens[j]?.type === 'punct' && /** @type {any} */ (tokens[j]).text === "'") j++;
    const sep = tokens[j];
    if (!(sep?.type === 'punct' && (sep.text === '=' || sep.text === ':'))) continue;
    j++;
    const name = t.text.toLowerCase().replace(/^_+/, '');
    const first = tokens[j];
    if (first?.type === 'num') {
      first.label = name;
      if (NOISE_LABELS.has(name)) first.drop = true;
      else labelled.push({ name, values: [first.value] });
    } else if (first?.type === 'punct' && OPEN.has(first.text)) {
      // a labelled group: read to the matching bracket
      let depth = 0;
      const values = [];
      for (let k = j; k < tokens.length; k++) {
        const u = tokens[k];
        if (u.type === 'punct' && OPEN.has(u.text)) depth++;
        else if (u.type === 'punct' && CLOSE.has(u.text)) { depth--; if (depth === 0) break; }
        else if (u.type === 'num' && !u.drop) { values.push(u.value); u.label = name; }
        else if (u.type === 'word' && depth === 1 && values.length === 0 && k > j + 1) break; // nested object: not a plain list
      }
      if (values.length && !NOISE_LABELS.has(name)) labelled.push({ name, values });
    }
  }
  for (const { name, values } of labelled) if (!(name in parsed.fields)) parsed.fields[name] = values;

  // ── 3. the numbers, their precision, their grouping ──────────────────────────────────────────
  const nums = /** @type {Extract<Token, { type: 'num' }>[]} */ (tokens.filter((t) => t.type === 'num' && !t.drop));
  parsed.numbers = nums.map((t) => t.value);
  let eps = 0;
  for (const t of nums) {
    if (!Number.isFinite(t.value)) continue;
    const d = decimalsOf(t.raw);
    // "1" and "0" are taken as exact; "0.7071" is good to half of its last digit.
    // Read "0.5e-5" as text: 0.5 * 10 ** -5 lands one bit off on older V8 (Node 22).
    if (d.hasPoint && d.decimals > 0 && d.digits < 15) eps = Math.max(eps, Number('0.5e-' + d.decimals));
    else if (/[eE]/.test(t.raw) && d.digits < 15) eps = Math.max(eps, Number('0.5e-' + d.decimals));
  }
  parsed.epsilon = eps;

  // group by innermost bracket, else by line
  {
    /** @type {number[]} */
    const stack = [];
    let nextId = 1;
    /** @type {Map<Token, number>} */
    const groupOf = new Map();
    for (const t of tokens) {
      if (t.type === 'punct' && OPEN.has(t.text)) stack.push(nextId++);
      else if (t.type === 'punct' && CLOSE.has(t.text)) stack.pop();
      else if (t.type === 'num' && !t.drop) groupOf.set(t, stack.length ? stack[stack.length - 1] : 0);
    }
    const split = (/** @type {(t: any) => number} */ key) => {
      /** @type {number[][]} */
      const groups = [];
      let last = NaN;
      for (const t of nums) {
        const k = key(t);
        if (k !== last) { groups.push([]); last = k; }
        groups[groups.length - 1].push(t.value);
      }
      return groups;
    };
    const equal = (/** @type {number[][]} */ g) => g.length >= 2 && g.every((r) => r.length === g[0].length) && g[0].length >= 2;
    const byBracket = split((t) => /** @type {number} */ (groupOf.get(t)));
    const byLine = split((t) => t.line);
    parsed.rows = equal(byBracket) ? byBracket : equal(byLine) ? byLine : null;
  }

  // ── 4. hints in the words ────────────────────────────────────────────────────────────────────
  if (/°|(?<![A-Za-z])deg(rees?)?(?![A-Za-z])/i.test(s)) parsed.angleUnit = 'deg';
  else if (/(?<![A-Za-z])rad(ians?)?(?![A-Za-z])/i.test(s)) parsed.angleUnit = 'rad';
  const orderInText = /['"]([XYZxyz]{3})['"]/.exec(s) || /\border\s*[:=]\s*['"]?([XYZxyz]{3})\b/.exec(s);
  if (orderInText) parsed.eulerOrder = orderInText[1].toUpperCase();

  const count = parsed.numbers.length;
  const f = parsed.fields;
  const fieldNames = Object.keys(f);
  const single = (/** @type {string} */ k) => (f[k] && f[k].length === 1 ? f[k][0] : undefined);

  if (count === 0) {
    parsed.kind = 'empty';
    parsed.problems.push(/\bArray\(\d+\)|\[\s*…\s*\]|\{…\}/.test(s) ? 'collapsed' : s.trim() ? 'no-numbers' : 'empty');
    return parsed;
  }

  // ── 5. formats recognised by their labels ────────────────────────────────────────────────────
  // glTF node / three.js object: translation|position, rotation|quaternion, scale, matrix
  const pos = f.translation || f.position || f.location || f.pos || f.origin;
  const rot = f.rotation || f.quaternion || f.orientation || f.rot;
  const scl = f.scale || f.localscale || f.scl;
  if (f.matrix && f.matrix.length === 16 && count === 16) {
    parsed.kind = 'mat4';
    parsed.numbers = f.matrix;
    parsed.format = 'gltf-matrix';
    parsed.space = 'gltf';
    parsed.layout = 'transposed'; // glTF stores matrices column by column
    return parsed;
  }
  if ((pos?.length === 3 || scl?.length === 3) && (rot?.length === 4 || rot?.length === 3 || !rot) && [pos, rot, scl].filter(Boolean).length >= 2) {
    parsed.kind = 'trs';
    parsed.fields = { ...f, position: pos || [0, 0, 0], rotation: rot || [0, 0, 0, 1], scale: scl || [1, 1, 1] };
    if (f.translation) { parsed.format = 'gltf-node'; parsed.space = 'gltf'; parsed.quatOrder = 'xyzw'; }
    return parsed;
  }

  // Godot Transform3D: [X: (1, 0, 0), Y: (0, 1, 0), Z: (0, 0, 1), O: (0, 0, 0)]
  if (f.x?.length === 3 && f.y?.length === 3 && f.z?.length === 3 && f.o?.length === 3 && count === 12) {
    const X = f.x, Y = f.y, Z = f.z, O = f.o;
    parsed.kind = 'mat4';
    parsed.numbers = [X[0], Y[0], Z[0], O[0], X[1], Y[1], Z[1], O[1], X[2], Y[2], Z[2], O[2], 0, 0, 0, 1];
    parsed.rows = null;
    parsed.format = 'godot-transform3d';
    parsed.space = 'godot';
    parsed.layout = 'as-written';
    return parsed;
  }

  // Godot Projection: [X: (…), Y: (…), Z: (…), W: (…)] — X, Y, Z and W are its four columns
  // (core/math/projection.cpp, Projection::operator String)
  if (f.x?.length === 4 && f.y?.length === 4 && f.z?.length === 4 && f.w?.length === 4 && count === 16) {
    const X = f.x, Y = f.y, Z = f.z, W = f.w;
    parsed.kind = 'mat4';
    parsed.numbers = [X[0], Y[0], Z[0], W[0], X[1], Y[1], Z[1], W[1], X[2], Y[2], Z[2], W[2], X[3], Y[3], Z[3], W[3]];
    parsed.rows = null;
    parsed.format = 'godot-projection';
    parsed.space = 'godot';
    parsed.layout = 'as-written';
    return parsed;
  }

  // Godot Basis: [X: (…), Y: (…), Z: (…)] — the three axes, which are the matrix's columns
  // (core/math/basis.cpp, Basis::operator String). Read as rows it would be the opposite rotation.
  if (f.x?.length === 3 && f.y?.length === 3 && f.z?.length === 3 && !f.o && !f.w && count === 9) {
    const X = f.x, Y = f.y, Z = f.z;
    parsed.kind = 'mat3';
    parsed.numbers = [X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]];
    parsed.rows = null;
    parsed.format = 'godot-basis';
    parsed.space = 'godot';
    parsed.layout = 'as-written';
    return parsed;
  }

  // named cells: m00…m33 (Unity: row, column), _11…_44 / M11…M44 (DirectX, System.Numerics: row vectors)
  {
    const cell = (/** @type {string} */ prefix, /** @type {number} */ base) => {
      const out = new Array(16).fill(NaN);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const v = single(`${prefix}${r + base}${c + base}`); if (v === undefined) return null; out[r * 4 + c] = v; }
      return out;
    };
    const zero = cell('m', 0) || cell('e', 0);
    if (zero) {
      parsed.kind = 'mat4'; parsed.numbers = zero; parsed.rows = null; parsed.format = 'unity-fields'; parsed.space = 'unity'; parsed.layout = 'as-written';
      return parsed;
    }
    // after stripping the leading underscore, DirectX's _11 is the label "11"
    const one = cell('m', 1) || cell('', 1);
    if (one) {
      parsed.kind = 'mat4'; parsed.numbers = one; parsed.rows = null; parsed.format = 'directx-fields'; parsed.space = 'directx'; parsed.layout = 'transposed';
      return parsed;
    }
  }

  // Unreal: P=… Y=… R=…   (pitch, yaw, roll in degrees)
  const pitch = single('p') ?? single('pitch'), yaw = single('yaw') ?? (single('p') !== undefined || single('pitch') !== undefined ? single('y') : undefined), roll = single('r') ?? single('roll');
  if (pitch !== undefined && yaw !== undefined && roll !== undefined && count === 3) {
    parsed.kind = 'euler';
    parsed.numbers = [pitch, yaw, roll];
    parsed.format = 'unreal-rotator';
    parsed.space = 'unreal';
    parsed.angleUnit = 'deg';
    return parsed;
  }

  const x = single('x'), y = single('y'), z = single('z'), w = single('w');
  if (x !== undefined && y !== undefined && z !== undefined && w !== undefined && count === 4) {
    parsed.kind = 'quat';
    parsed.numbers = [x, y, z, w];
    parsed.quatOrder = 'xyzw'; // by name, whatever order they were written in
    if (/\b[XYZW]=/.test(s)) { parsed.format = 'unreal-quat'; parsed.space = 'unreal'; }
    else if (/<\s*Quaternion\b/.test(s) && /\bw\s*=/.test(s)) { parsed.format = 'blender-quaternion'; parsed.space = 'blender'; }   // print(q) in Blender: <Quaternion (w=…, x=…, y=…, z=…)>
    else if (/_x\b|_w\b|isQuaternion/.test(s)) { parsed.format = 'three-quaternion'; parsed.space = 'three'; }
    else parsed.format = 'named-quat';
    return parsed;
  }
  if (x !== undefined && y !== undefined && z !== undefined && count === 3 && fieldNames.length >= 3) {
    if (hasLike(/^_?order$/) || has('euler') || has('iseuler')) {
      // print(e) in Blender: <Euler (x=…, y=…, z=…), order='XYZ'>. three.js logs Euler {_x: …, _order: 'XYZ'}.
      // The same letters mean opposite orders in the two, so telling them apart matters.
      const blender = /<\s*Euler\b/.test(s) || (/\bx\s*=/.test(s) && !/_x\b/.test(s));
      parsed.kind = 'euler'; parsed.numbers = [x, y, z]; parsed.format = blender ? 'blender-euler' : 'three-euler'; parsed.space = blender ? 'blender' : 'three'; parsed.angleUnit = parsed.angleUnit || 'rad';
      const o = /order\s*["']?\s*[:=]\s*["']([XYZ]{3})["']/.exec(s);
      if (o) parsed.eulerOrder = o[1];
      return parsed;
    }
    parsed.kind = 'vec3'; parsed.numbers = [x, y, z];
    if (/\b[XYZ]=/.test(s)) { parsed.format = 'unreal-vector'; parsed.space = 'unreal'; }
    return parsed;
  }

  // ── 6. formats recognised by their words and brackets ────────────────────────────────────────
  const nested = /\(\s*\(|\[\s*\[/.test(s);
  if (count === 16) {
    parsed.kind = 'mat4';
    if (has('mat4x4') || (hasLike(/^(d|f)?mat4$/) && nested)) { parsed.format = 'glm-to-string'; parsed.space = 'opengl'; parsed.layout = 'transposed'; }
    else if (hasLike(/^(d|f)?mat4$/) || has('mat4x4f')) { parsed.format = 'glsl-mat4'; parsed.space = 'opengl'; parsed.layout = 'transposed'; }
    else if (has('matrix3d')) { parsed.format = 'css-matrix3d'; parsed.space = 'css'; parsed.layout = 'transposed'; }
    else if (hasLike(/^float(32|64)array$/) || has('elements') || has('toarray') || has('fromarray')) { parsed.format = 'three-elements'; parsed.space = 'three'; parsed.layout = 'transposed'; }
    else if (hasLike(/^(float|double|half)4x4$/) || has('matrix') && has('float')) { parsed.format = 'hlsl-float4x4'; parsed.space = 'directx'; }
    else if (has('xmmatrix') || has('xmfloat4x4') || has('fmatrix') || has('fplane') || has('d3dxmatrix')) { parsed.format = has('fmatrix') || has('fplane') ? 'unreal-matrix' : 'directx-matrix'; parsed.space = has('fmatrix') || has('fplane') ? 'unreal' : 'directx'; parsed.layout = 'transposed'; }
    else if (has('matrix') && nested && !has('array') && !has('np') && !has('numpy')) { parsed.format = 'blender-matrix'; parsed.space = 'blender'; parsed.layout = 'as-written'; }
    else if (has('matrix') && /<\s*Matrix/.test(s)) { parsed.format = 'blender-matrix'; parsed.space = 'blender'; parsed.layout = 'as-written'; }
    else if (has('array') || has('np') || has('numpy') || has('tensor') || has('dtype')) { parsed.format = 'numpy'; parsed.space = null; }
    else if (has('matrix4x4') || has('setrow') || has('setcolumn')) { parsed.format = 'unity-matrix'; parsed.space = 'unity'; }
    else if (/^\s*\[[^\[\],]+\]\s*\[[^\[\],]+\]\s*\[[^\[\],]+\]\s*\[[^\[\],]+\]\s*$/.test(s)) { parsed.format = 'unreal-matrix'; parsed.space = 'unreal'; parsed.layout = 'transposed'; }
    else if (/^[^\n]*\t[^\n]*\n/.test(s) && parsed.rows?.length === 4 && !/[\[\](){},]/.test(s)) { parsed.format = 'unity-matrix'; parsed.space = 'unity'; parsed.layout = 'as-written'; }
    else if (has('projection') && has('vector4') && parsed.rows?.length === 4 && parsed.rows.every((r) => r.length === 4)) {
      // Projection(x_axis, y_axis, z_axis, w_axis): four Vector4 columns
      const [X, Y, Z, W] = parsed.rows;
      parsed.numbers = [X[0], Y[0], Z[0], W[0], X[1], Y[1], Z[1], W[1], X[2], Y[2], Z[2], W[2], X[3], Y[3], Z[3], W[3]];
      parsed.rows = null;
      parsed.format = 'godot-projection'; parsed.space = 'godot'; parsed.layout = 'as-written';
    }
    else if (has('basis') || has('transform3d') || has('projection')) { parsed.format = 'godot'; parsed.space = 'godot'; }
    return parsed;
  }
  if (count === 12) {
    parsed.kind = 'mat3x4';
    if (has('cframe')) { parsed.format = 'roblox-cframe'; parsed.space = 'roblox'; }
    else if (has('transform3d') && has('vector3') && parsed.numbers.length === 12) {
      // Transform3D(x_axis, y_axis, z_axis, origin), or Transform3D(Basis(x, y, z), origin): three axes, then where it is
      const n = parsed.numbers;
      parsed.kind = 'mat4';
      parsed.numbers = [n[0], n[3], n[6], n[9], n[1], n[4], n[7], n[10], n[2], n[5], n[8], n[11], 0, 0, 0, 1];
      parsed.rows = null;
      parsed.format = 'godot-transform3d'; parsed.space = 'godot'; parsed.layout = 'as-written';
    }
    else if (hasLike(/^(float|double)3x4$/) || has('mat3x4') || has('mat4x3') || hasLike(/^(float|double)4x3$/)) parsed.format = 'matrix-3x4';
    return parsed;
  }
  if (count === 9) {
    parsed.kind = 'mat3';
    if (hasLike(/^(d|f)?mat3$/) || has('mat3x3')) { parsed.format = 'glsl-mat3'; parsed.space = 'opengl'; parsed.layout = 'transposed'; }
    else if (has('basis')) {
      parsed.space = 'godot';
      parsed.layout = 'as-written';
      if (has('vector3') && parsed.rows?.length === 3 && parsed.rows.every((r) => r.length === 3)) {
        // Basis(x_axis, y_axis, z_axis): three axes, and an axis is a column
        const [X, Y, Z] = parsed.rows;
        parsed.numbers = [X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]];
        parsed.rows = null;
        parsed.format = 'godot-basis';
      } else parsed.format = 'godot-basis-rows';   // nine bare numbers: Godot's C++ and C# constructors take them row by row
    }
    return parsed;
  }
  if (count === 6 && (has('matrix') || has('dommatrix'))) { parsed.kind = 'mat2d'; parsed.format = 'css-matrix'; parsed.space = 'css'; return parsed; }
  if (count === 4) {
    parsed.kind = has('vec4') || has('vector4') || has('float4') || has('color') ? 'vec4' : 'quat';
    // Blender prints Quaternion((w, x, y, z)); glm::to_string prints quat(w, {x, y, z})
    if (has('quaternion') && /Quaternion\s*\(\s*\(/.test(s)) { parsed.format = 'blender-quaternion'; parsed.space = 'blender'; parsed.quatOrder = 'wxyz'; }
    else if (has('quat') && /quat\s*\(\s*[-+.\d][^{]*\{/.test(s)) { parsed.format = 'glm-quat'; parsed.space = 'opengl'; parsed.quatOrder = 'wxyz'; }
    else if (has('wxyz')) parsed.quatOrder = 'wxyz';
    else if (has('xyzw')) parsed.quatOrder = 'xyzw';
    else if (has('quaternion') && has('unityengine')) { parsed.space = 'unity'; parsed.quatOrder = 'xyzw'; }
    return parsed;
  }
  if (count === 3) {
    const eulerish = has('euler') || has('rotation') || has('rotator') || has('angles') || has('eulerangles') || has('orientation') || parsed.angleUnit !== null;
    parsed.kind = eulerish ? 'euler' : 'vec3';
    if (has('euler') && /Euler\s*\(\s*\(/.test(s)) { parsed.format = 'blender-euler'; parsed.space = 'blender'; parsed.angleUnit = parsed.angleUnit || 'rad'; }
    else if (has('frotator') || has('rotator')) { parsed.format = 'unreal-rotator'; parsed.space = 'unreal'; parsed.angleUnit = 'deg'; }
    return parsed;
  }
  if (count === 7) { parsed.kind = 'pose'; return parsed; }
  if (count === 10) { parsed.kind = 'trs'; parsed.fields = { position: parsed.numbers.slice(0, 3), rotation: parsed.numbers.slice(3, 7), scale: parsed.numbers.slice(7, 10) }; return parsed; }
  parsed.kind = 'unknown';
  parsed.problems.push('count');
  return parsed;
}

/**
 * Three numbers from text, for the places where a point or a size is wanted ("0 1.5 -3", "(0, 1.5, -3)", "X=0 Y=1.5 Z=-3").
 * @param {string | ArrayLike<number> | null | undefined} input
 * @param {number} [want]
 * @returns {number[] | null}
 */
export function parseNumbers(input, want) {
  if (input == null) return null;
  const list = typeof input === 'string' ? parseText(input).numbers : Array.from(input, Number);
  if (want !== undefined && list.length !== want) return null;
  return list.length ? list : null;
}

/**
 * The precision of numbers that did not come from text: values that are exactly representable as
 * 32-bit floats most likely came from one.
 * @param {ArrayLike<number>} numbers
 */
export function epsilonOfNumbers(numbers) {
  let scale = 0, single = true;
  for (let i = 0; i < numbers.length; i++) {
    const v = numbers[i];
    if (!Number.isFinite(v)) continue;
    scale = Math.max(scale, Math.abs(v));
    if (Math.fround(v) !== v) single = false;
  }
  return (single ? 2 ** -22 : 2 ** -48) * Math.max(scale, 1e-30);
}
