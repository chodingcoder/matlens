// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { handle, callTool, serveStdio, TOOLS, PROTOCOL_VERSIONS } from '../src/mcp.js';
import { VERSION } from '../src/index.js';
import { el, threeCamera } from './helpers/cases.js';

const BIN = fileURLToPath(new URL('../bin/matlens.js', import.meta.url));
const MODEL = '1 0 0 0  0 1 0 0  0 0 1 0  5 2 -3 1';
const VP = el(threeCamera.projectionMatrix.clone().multiply(threeCamera.matrixWorldInverse));
/** @param {number} id @param {string} method @param {any} [params] */
const rpc = (id, method, params) => /** @type {any} */ (handle({ jsonrpc: '2.0', id, method, params }));

test('initialize agrees on a protocol version and says who is answering', () => {
  const r = rpc(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
  assert.equal(r.id, 1);
  assert.equal(r.result.protocolVersion, '2025-06-18');
  assert.deepEqual(r.result.serverInfo, { name: 'matlens', title: 'matlens', version: VERSION });
  assert.deepEqual(r.result.capabilities, { tools: {} });
  assert.ok(r.result.instructions.length > 50);
  // a version this server does not know: it offers its newest, and the client decides
  assert.equal(rpc(2, 'initialize', { protocolVersion: '1999-01-01' }).result.protocolVersion, PROTOCOL_VERSIONS[0]);
  for (const v of PROTOCOL_VERSIONS) assert.equal(rpc(3, 'initialize', { protocolVersion: v }).result.protocolVersion, v);
});

test('notifications get no answer; unknown and malformed requests get an error', () => {
  assert.equal(handle({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  assert.equal(handle({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 3 } }), null);
  assert.equal(handle({ jsonrpc: '2.0', id: 9, result: {} }), null, 'an answer to something is not a request');
  assert.deepEqual(rpc(4, 'ping'), { jsonrpc: '2.0', id: 4, result: {} });
  assert.equal(rpc(5, 'nope/nothing').error.code, -32601);
  assert.equal(/** @type {any} */ (handle({ id: 6, method: 'ping' })).error.code, -32600);
  assert.equal(/** @type {any} */ (handle('hello')).error.code, -32600);
  assert.deepEqual(rpc(7, 'resources/list').result, { resources: [] });
  assert.deepEqual(rpc(8, 'prompts/list').result, { prompts: [] });
  // a batch: one answer per request, none for the notification
  const batch = /** @type {any[]} */ (handle([{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', id: 2, method: 'ping' }]));
  assert.deepEqual(batch.map((b) => b.id), [1, 2]);
});

test('tools/list describes four read-only tools', () => {
  const { tools } = rpc(1, 'tools/list').result;
  assert.deepEqual(tools.map((/** @type {any} */ t) => t.name), ['explain_numbers', 'trace_point', 'convert_between_engines', 'list_conventions']);
  for (const t of tools) {
    assert.match(t.name, /^[a-z_]{1,64}$/);
    assert.ok(t.description.length > 60, `${t.name} says when to use it`);
    assert.equal(t.inputSchema.type, 'object');
    assert.equal(typeof t.inputSchema.properties, 'object');
    for (const req of t.inputSchema.required || []) assert.ok(req in t.inputSchema.properties, `${t.name}: required ${req} is described`);
    assert.deepEqual(t.annotations, { title: t.title, readOnlyHint: true, idempotentHint: true, openWorldHint: false });
    assert.equal(t.call, undefined, 'the function itself is not sent');
  }
  assert.equal(tools.length, TOOLS.length);
});

test('explain_numbers reads a matrix, as text or as data, in either language', () => {
  const text = rpc(1, 'tools/call', { name: 'explain_numbers', arguments: { numbers: MODEL, engine: 'three' } }).result;
  assert.equal(text.isError, undefined);
  assert.equal(text.content.length, 1);
  assert.equal(text.content[0].type, 'text');
  assert.match(text.content[0].text, /position\s+\(5, 2, -3\)/);
  // eslint-disable-next-line no-control-regex
  assert.doesNotMatch(text.content[0].text, /\x1b\[/);
  const json = JSON.parse(callTool('explain_numbers', { numbers: MODEL, engine: 'three', format: 'json' }).content[0].text);
  assert.equal(json.kind, 'matrix');
  assert.equal(json.verdict, 'ok');
  assert.match(callTool('explain_numbers', { numbers: MODEL, engine: 'three', lang: 'ko' }).content[0].text, /위치\s+\(5, 2, -3\)/);
  // without an engine the answer carries the code for every engine, so the assistant can pick
  assert.match(callTool('explain_numbers', { numbers: '0 0.7071 0 0.7071' }).content[0].text, /Quaternion/);
  // the layout can be stated
  assert.match(callTool('explain_numbers', { numbers: '1 0 0 5  0 1 0 2  0 0 1 -3  0 0 0 1', layout: 'row' }).content[0].text, /position\s+\(5, 2, -3\)/);
});

test('trace_point, convert_between_engines and list_conventions answer', () => {
  const traced = callTool('trace_point', { mvp: VP, point: '0 0.5 0', viewport: '1920x1080', engine: 'three' });
  assert.match(traced.content[0].text, /\(960, 540\)/);
  const tri = JSON.parse(callTool('trace_point', { mvp: VP, triangle: ['-1 0 0', '1 0 0', '0 1.5 0'], engine: 'three', format: 'json' }).content[0].text);
  assert.equal(tri.data.trace.points.length, 3);
  const converted = callTool('convert_between_engines', { numbers: '1 2 3', from: 'blender', to: 'unity' });
  assert.match(converted.content[0].text, /position\s+\(-1, 3, -2\)/);
  const table = JSON.parse(callTool('list_conventions', {}).content[0].text);
  assert.equal(table.engines.find((/** @type {any} */ e) => e.id === 'unreal').up, '+z');
  assert.ok(table.graphicsApis.length >= 5);
  assert.match(table.note, /documentation or source/);
});

test('a bad argument comes back as a result the model can read and correct', () => {
  const r = callTool('convert_between_engines', { numbers: '1 2 3', from: 'nowhere', to: 'unity' });
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, /convert needs --from: one of unity/);
  assert.equal(callTool('trace_point', { mvp: '1 2 3' }).isError, true);
  assert.equal(callTool('trace_point', null).isError, true, 'no arguments at all');
  // text that holds no numbers is still an answer, not an error
  const none = callTool('explain_numbers', { numbers: 'hello' });
  assert.equal(none.isError, undefined);
  assert.equal(callTool('explain_numbers', {}).isError, undefined);
  // a tool that does not exist is a protocol error
  assert.equal(rpc(1, 'tools/call', { name: 'delete_everything', arguments: {} }).error.code, -32602);
  assert.equal(callTool('delete_everything', {}).isError, true);
});

test('serves line by line over a stream, and survives a line that is not JSON', async () => {
  const input = new PassThrough();
  /** @type {any[]} */
  const got = [];
  const done = serveStdio({ input, write: (line) => { assert.ok(line.endsWith('\n')); got.push(JSON.parse(line)); } });
  input.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })}\n`);
  input.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
  input.write('\n');
  input.write('{ this is not json\n');
  input.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'explain_numbers', arguments: { numbers: MODEL, engine: 'three' } } })}\r\n`);
  input.end();
  await done;
  assert.deepEqual(got.map((g) => g.id), [1, null, 2]);
  assert.equal(got[1].error.code, -32700);
  assert.match(got[2].result.content[0].text, /\(5, 2, -3\)/);
});

test('`matlens mcp` is a real server: only protocol on stdout, quits when stdin closes', async () => {
  const child = spawn(process.execPath, [BIN, 'mcp'], { stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '', err = '';
  child.stdout.setEncoding('utf8').on('data', (d) => { out += d; });
  child.stderr.setEncoding('utf8').on('data', (d) => { err += d; });
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } } })}\n`);
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })}\n`);
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'convert_between_engines', arguments: { numbers: '1 2 3', from: 'blender', to: 'unity' } } })}\n`);
  child.stdin.end();
  const status = await new Promise((resolve) => child.on('exit', resolve));
  assert.equal(status, 0);
  assert.equal(err, '');
  const lines = out.split('\n').filter(Boolean).map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((l) => l.id), [1, 2, 3]);
  assert.equal(lines[0].result.serverInfo.name, 'matlens');
  assert.equal(lines[1].result.tools.length, 4);
  assert.match(lines[2].result.content[0].text, /\(-1, 3, -2\)/);
});
