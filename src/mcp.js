// @ts-check
// Node only. matlens as a Model Context Protocol server over stdin/stdout, so that an AI assistant
// can read a matrix the same way the command does instead of guessing at the arithmetic.
// Spec: https://modelcontextprotocol.io/specification

import { createInterface } from 'node:readline';
import { explain, trace, convert, toText, toJSON, engines, graphicsApis, VERSION } from './index.js';

export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const ENGINES = 'unity, unreal, blender, three, gltf, godot, opengl, directx, roblox';
const APIS = 'opengl (also webgl), directx, vulkan, metal, webgpu, unreal';
const common = {
  lang: { type: 'string', enum: ['en', 'ko'], description: 'Language of the answer. Default en.' },
  format: { type: 'string', enum: ['text', 'json'], description: 'text (default): a report to read. json: the same report as data, with the numbers behind it.' },
  layout: { type: 'string', enum: ['row', 'column'], description: 'How the 16 numbers of a matrix are laid out, when known. row: translation in numbers 4, 8, 12 (written out the way it is on paper). column: translation in numbers 13, 14, 15 (how OpenGL, three.js and glTF store it, and how DirectX and Unreal write theirs). Leave out to let matlens work it out.' },
};

/** @type {{ name: string, title: string, description: string, inputSchema: object, call: (a: any) => import('./report.js').Report | string }[]} */
export const TOOLS = [
  {
    name: 'explain_numbers',
    title: 'Explain a matrix, quaternion or Euler angles',
    description: 'Read numbers from a 3D program exactly: a 4x4, 3x4 or 3x3 matrix, a quaternion, three Euler angles, or a point. Says what they are (model / view / projection / combined camera matrix), takes them apart (position, rotation, scale, field of view, near and far plane, camera position), and lists what is wrong (transposed layout, mirrored, sheared, non-unit quaternion, degrees passed as radians, depth range of the wrong API, a near plane that wastes depth precision, …) with a fix as code. Use this instead of working the arithmetic out by hand whenever the user pastes such numbers or asks what a matrix does.',
    inputSchema: {
      type: 'object',
      properties: {
        numbers: { type: 'string', description: 'The numbers as text, in whatever form they were printed: a debugger dump, a console.log of a Matrix4, "Matrix4x4(...)", brackets, commas, newlines.' },
        engine: { type: 'string', description: `The engine or library the numbers come from, if known: ${ENGINES}. It decides the matrix layout, the quaternion order, the Euler order and unit.` },
        api: { type: 'string', description: `The graphics API the matrix is used with, if known: ${APIS}. It decides the clip-space depth range.` },
        as: { type: 'string', enum: ['model', 'view', 'projection', 'mvp', 'quaternion', 'euler', 'point', 'direction'], description: 'What the numbers are meant to be, if known.' },
        unit: { type: 'string', enum: ['deg', 'rad'], description: 'For Euler angles: the unit, when the engine does not settle it.' },
        quat_order: { type: 'string', enum: ['xyzw', 'wxyz'], description: 'For a quaternion: which number is w, when the engine does not settle it.' },
        euler_order: { type: 'string', description: 'For Euler angles: the order as the engine names it, e.g. XYZ or ZXY.' },
        ...common,
      },
      required: ['numbers'],
    },
    call: (a) => explain(String(a.numbers ?? ''), { from: a.engine, api: a.api, as: a.as, unit: a.unit, quatOrder: a.quat_order, eulerOrder: a.euler_order, layout: a.layout, code: a.engine ? undefined : 'all' }),
  },
  {
    name: 'trace_point',
    title: 'Trace a point to the screen',
    description: 'Follow one point (or the three corners of a triangle) through model, view and projection matrices to a pixel, and say precisely why it is or is not on screen: behind the camera, beyond the far plane, off the left edge by how much, culled as a back face. Also tries the usual single mistakes (a transposed matrix, the camera matrix passed where its inverse belongs, a projection made for the other handedness, the wrong depth range) and reports any one of them that would bring the point on screen. Use this when something does not appear, or appears in the wrong place.',
    inputSchema: {
      type: 'object',
      properties: {
        mvp: { type: 'string', description: 'The combined matrix, when the parts are not available: projection × view × model, or projection × view.' },
        projection: { type: 'string', description: 'The projection matrix, 16 numbers.' },
        view: { type: 'string', description: 'The view matrix (world → camera), 16 numbers.' },
        model: { type: 'string', description: 'The model matrix (local → world), 16 numbers.' },
        point: { type: 'string', description: 'The point to follow, "x y z", in the space the first matrix takes. Default 0 0 0.' },
        triangle: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3, description: 'Three corners "x y z", in drawing order, instead of a point. Adds the facing and culling check.' },
        viewport: { type: 'string', description: 'The size of the picture in pixels, e.g. "1920x1080". Without it positions are given from −1 to 1.' },
        engine: { type: 'string', description: `The engine the matrices come from, if known: ${ENGINES}.` },
        api: { type: 'string', description: `The graphics API, if known: ${APIS}. It decides the depth range, which way y points, and the default front face.` },
        ...common,
      },
    },
    call: (a) => trace({ mvp: a.mvp, projection: a.projection, view: a.view, model: a.model, point: a.point, triangle: a.triangle, viewport: a.viewport, from: a.engine, api: a.api, layout: a.layout }),
  },
  {
    name: 'convert_between_engines',
    title: 'Convert between engines',
    description: `Carry a position, a direction, a quaternion, Euler angles or a 4x4 matrix from one engine's axes, handedness and units to another's (${ENGINES}), or a projection matrix from one graphics API to another. Gives the result, the axis swap used, and the other legitimate way of converting when there are two. Use this instead of guessing which axes to swap or negate.`,
    inputSchema: {
      type: 'object',
      properties: {
        numbers: { type: 'string', description: 'A point "x y z", a quaternion in the source engine\'s order, three Euler angles in its order and unit, or 16 numbers of a matrix.' },
        from: { type: 'string', description: `Where the numbers come from: ${ENGINES} — or a graphics API for a projection matrix.` },
        to: { type: 'string', description: 'Where they are going.' },
        as: { type: 'string', enum: ['point', 'direction', 'quaternion', 'euler', 'camera', 'light', 'projection'], description: 'What the numbers are. camera / light: a rotation or matrix of a camera or light object, whose own axes differ between engines.' },
        mode: { type: 'string', enum: ['front', 'look'], description: 'front (default): a model keeps facing forward — what an asset exporter does. look: the scene keeps looking the same from the default view.' },
        ...common,
      },
      required: ['numbers', 'from', 'to'],
    },
    call: (a) => convert(String(a.numbers ?? ''), { from: a.from, to: a.to, as: a.as, mode: a.mode, layout: a.layout }),
  },
  {
    name: 'list_conventions',
    title: 'List engine conventions',
    description: 'The conventions matlens uses for each engine and graphics API: handedness, up and forward axes, units, quaternion order, Euler order and unit, whether matrices multiply column or row vectors, clip-space depth range, front-face winding. Use this to answer "which way is up in Unreal" or "is Unity left-handed" from one checked table.',
    inputSchema: { type: 'object', properties: {} },
    call: () => JSON.stringify({ engines: engines(), graphicsApis: graphicsApis(), note: 'Each entry was checked against the project\'s documentation or source on 2026-12-22. Only three.js conventions were also checked by running the library.' }, null, 2),
  },
];

/**
 * Answer one tool call.
 * @param {string} name @param {any} args
 * @returns {{ content: { type: 'text', text: string }[], isError?: boolean }}
 */
export function callTool(name, args) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
  try {
    const a = args && typeof args === 'object' ? args : {};
    const out = tool.call(a);
    if (typeof out === 'string') return { content: [{ type: 'text', text: out }] };
    const lang = a.lang === 'ko' ? 'ko' : 'en';
    const text = a.format === 'json' ? JSON.stringify(toJSON(out, lang)) : toText(out, { lang, math: true, code: true, width: 100, command: 'matlens' });
    return { content: [{ type: 'text', text }] };
  } catch (err) {
    // a bad argument is the caller's to fix: say what was wrong, in the result, so the model can try again
    return { content: [{ type: 'text', text: `matlens could not do that: ${err instanceof Error ? err.message : String(err)}` }], isError: true };
  }
}

/** @param {any} id @param {any} result */
const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
/** @param {any} id @param {number} code @param {string} message */
const error = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

/**
 * One JSON-RPC message in, one out (or null when no answer is due).
 * @param {any} msg
 * @returns {object | null}
 */
export function handle(msg) {
  if (Array.isArray(msg)) {
    const out = msg.map(handle).filter(Boolean);
    return out.length ? out : null;
  }
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    if (msg && typeof msg === 'object' && 'id' in msg && !('method' in msg)) return null; // an answer to something: not ours
    return error(msg && typeof msg === 'object' && 'id' in msg ? msg.id : null, -32600, 'Invalid request');
  }
  if (!('id' in msg) || msg.id === null || msg.id === undefined) return null; // a notification
  const p = msg.params || {};
  switch (msg.method) {
    case 'initialize':
      return ok(msg.id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : PROTOCOL_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'matlens', title: 'matlens', version: VERSION },
        instructions: 'matlens reads the numbers of 3D graphics exactly. When the user shows a matrix, a quaternion or Euler angles, or asks why something is not visible or comes out flipped, call these tools instead of doing the arithmetic by hand, and pass the numbers as they were printed. Say which engine and graphics API they come from when you know.',
      });
    case 'ping': return ok(msg.id, {});
    case 'tools/list': return ok(msg.id, { tools: TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: { title: t.title, readOnlyHint: true, idempotentHint: true, openWorldHint: false } })) });
    case 'tools/call': {
      if (!TOOLS.some((t) => t.name === p.name)) return error(msg.id, -32602, `Unknown tool: ${p.name}`);
      return ok(msg.id, callTool(p.name, p.arguments));
    }
    case 'resources/list': return ok(msg.id, { resources: [] });
    case 'resources/templates/list': return ok(msg.id, { resourceTemplates: [] });
    case 'prompts/list': return ok(msg.id, { prompts: [] });
    case 'logging/setLevel': return ok(msg.id, {});
    default: return error(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

/**
 * Serve over stdin and stdout until stdin closes. Only protocol messages are written to stdout.
 * @param {{ input?: NodeJS.ReadableStream, write?: (line: string) => void }} [io]
 * @returns {Promise<void>}
 */
export function serveStdio(io = {}) {
  const write = io.write || ((line) => { process.stdout.write(line); });
  const rl = createInterface({ input: io.input || process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { write(`${JSON.stringify(error(null, -32700, 'Parse error'))}\n`); return; }
    const reply = handle(msg);
    if (reply) write(`${JSON.stringify(reply)}\n`);
  });
  return new Promise((resolve) => rl.on('close', () => resolve()));
}
