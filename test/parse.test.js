import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseText, parseNumbers, epsilonOfNumbers } from '../src/parse.js';

const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const SEQ = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];

test('plain numbers with any separators', () => {
  for (const text of ['1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16', '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16', '1;2;3;4\n5;6;7;8\n9;10;11;12\n13;14;15;16', '[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]']) {
    const p = parseText(text);
    assert.equal(p.kind, 'mat4', text);
    assert.deepEqual(p.numbers, SEQ, text);
  }
});

test('number spellings: signs, exponents, suffixes, missing leading zero', () => {
  assert.deepEqual(parseText('-1.5 +2 .5 -.25 1e3 1.5E-2 2.f 3.0f -4.25F 5d').numbers, [-1.5, 2, 0.5, -0.25, 1000, 0.015, 2, 3, -4.25, 5]);
  assert.deepEqual(parseText('1 −2 3').numbers, [1, -2, 3], 'typographic minus');
  assert.deepEqual(parseText('1,-2,-3').numbers, [1, -2, -3]);
});

test('NaN and infinity in every dialect', () => {
  const p = parseText('nan NaN -nan(ind) inf -inf Infinity -Infinity 1.#INF -1.#IND 1.#QNAN');
  assert.equal(p.numbers.length, 10);
  assert.ok(Number.isNaN(p.numbers[0]) && Number.isNaN(p.numbers[1]) && Number.isNaN(p.numbers[2]));
  assert.deepEqual(p.numbers.slice(3, 8), [Infinity, -Infinity, Infinity, -Infinity, Infinity]);
  assert.ok(Number.isNaN(p.numbers[8]) && Number.isNaN(p.numbers[9]));
});

test("Unity's Matrix4x4.ToString(): four tab-separated lines", () => {
  const p = parseText('1.00000\t0.00000\t0.00000\t5.00000\n0.00000\t1.00000\t0.00000\t2.00000\n0.00000\t0.00000\t1.00000\t-3.00000\n0.00000\t0.00000\t0.00000\t1.00000\n');
  assert.equal(p.kind, 'mat4');
  assert.equal(p.format, 'unity-matrix');
  assert.equal(p.layout, 'as-written');
  assert.deepEqual(p.rows, [[1, 0, 0, 5], [0, 1, 0, 2], [0, 0, 1, -3], [0, 0, 0, 1]]);
  assert.equal(p.epsilon, 0.5e-5);
});

test("Unreal's FMatrix::ToString(): four bracketed rows on one line", () => {
  const p = parseText('[1 0 0 0] [0 1 0 0] [0 0 1 0] [100 200 50 1] ');
  assert.equal(p.format, 'unreal-matrix');
  assert.equal(p.space, 'unreal');
  assert.equal(p.layout, 'transposed');
  assert.deepEqual(p.rows?.[3], [100, 200, 50, 1]);
});

test('three.js elements from the browser console, with its bookkeeping', () => {
  const a = parseText('Float32Array(16) [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 3, 4, 1, buffer: ArrayBuffer(64), byteLength: 64, byteOffset: 0, length: 16]');
  assert.equal(a.kind, 'mat4');
  assert.deepEqual(a.numbers, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 3, 4, 1]);
  assert.equal(a.format, 'three-elements');
  assert.equal(a.layout, 'transposed');
  const b = parseText('(16) [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 3, 4, 1]');
  assert.deepEqual(b.numbers, a.numbers);
  const opened = parseText(Array.from({ length: 16 }, (_, i) => `${i}: ${a.numbers[i]}`).join('\n') + '\nlength: 16');
  assert.deepEqual(opened.numbers, a.numbers, 'opened array, one "index: value" per line');
});

test('a collapsed console object has no numbers, and says so', () => {
  const p = parseText('Matrix4 {elements: Array(16)}');
  assert.equal(p.kind, 'empty');
  assert.deepEqual(p.problems, ['collapsed']);
  assert.deepEqual(parseText('   ').problems, ['empty']);
  assert.deepEqual(parseText('hello there').problems, ['no-numbers']);
});

test('glm::to_string, GLSL and HLSL constructors', () => {
  const glm = parseText('mat4x4((1.000000, 0.000000, 0.000000, 0.000000), (0.000000, 1.000000, 0.000000, 0.000000), (0.000000, 0.000000, 1.000000, 0.000000), (1.000000, 2.000000, 3.000000, 1.000000))');
  assert.equal(glm.format, 'glm-to-string');
  assert.equal(glm.layout, 'transposed');
  assert.equal(glm.numbers.length, 16);
  const glsl = parseText('mat4(1.0, 0.0, 0.0, 0.0,  0.0, 1.0, 0.0, 0.0,  0.0, 0.0, 1.0, 0.0,  1.0, 2.0, 3.0, 1.0)');
  assert.equal(glsl.format, 'glsl-mat4');
  assert.equal(glsl.layout, 'transposed');
  const hlsl = parseText('float4x4(1,0,0,0, 0,1,0,0, 0,0,1,0, 1,2,3,1)');
  assert.equal(hlsl.format, 'hlsl-float4x4');
  assert.equal(hlsl.layout, null, 'HLSL code can use either vector side');
  assert.deepEqual(hlsl.numbers.slice(12), [1, 2, 3, 1], '"4x4" in the type name is not data');
});

test('numpy and Blender', () => {
  const np = parseText('array([[ 1.,  0.,  0.,  2.],\n       [ 0.,  1.,  0.,  3.],\n       [ 0.,  0.,  1.,  4.],\n       [ 0.,  0.,  0.,  1.]], dtype=float32)');
  assert.equal(np.format, 'numpy');
  assert.deepEqual(np.rows?.[0], [1, 0, 0, 2]);
  assert.equal(np.numbers.length, 16, '"float32" is not data');
  const b1 = parseText('Matrix(((1.0, 0.0, 0.0, 2.0),\n        (0.0, 1.0, 0.0, 3.0),\n        (0.0, 0.0, 1.0, 4.0),\n        (0.0, 0.0, 0.0, 1.0)))');
  assert.equal(b1.format, 'blender-matrix');
  assert.equal(b1.layout, 'as-written');
  const b2 = parseText('<Matrix 4x4 (1.0000, 0.0000, 0.0000, 2.0000)\n            (0.0000, 1.0000, 0.0000, 3.0000)\n            (0.0000, 0.0000, 1.0000, 4.0000)\n            (0.0000, 0.0000, 0.0000, 1.0000)>');
  assert.equal(b2.format, 'blender-matrix');
  assert.equal(b2.numbers.length, 16, '"4x4" is a size');
  assert.deepEqual(b2.rows?.[2], [0, 0, 1, 4]);
});

test("Godot's Transform3D becomes a matrix with the axes as columns", () => {
  for (const text of ['[X: (1, 0, 0), Y: (0, 0, -1), Z: (0, 1, 0), O: (5, 6, 7)]', '[X: (1.0, 0.0, 0.0), Y: (0.0, 0.0, -1.0), Z: (0.0, 1.0, 0.0), O: (5.0, 6.0, 7.0)]']) {
    const p = parseText(text);
    assert.equal(p.kind, 'mat4');
    assert.equal(p.format, 'godot-transform3d');
    assert.deepEqual(p.numbers, [1, 0, 0, 5, 0, 0, 1, 6, 0, -1, 0, 7, 0, 0, 0, 1]);
    assert.equal(p.layout, 'as-written');
  }
});

test("Godot's Basis and Projection: X, Y, Z (and W) are columns", () => {
  // Basis::operator String and Projection::operator String in Godot's core/math print the columns
  const b = parseText('[X: (0, 0, -1), Y: (0, 1, 0), Z: (1, 0, 0)]');
  assert.equal(b.kind, 'mat3');
  assert.equal(b.format, 'godot-basis');
  assert.equal(b.space, 'godot');
  assert.deepEqual(b.numbers, [0, 0, 1, 0, 1, 0, -1, 0, 0]);   // the X axis goes to -Z: a quarter turn about +Y
  const p = parseText('[X: (1.2, 0, 0, 0), Y: (0, 2.1, 0, 0), Z: (0, 0, -1.002, -1), W: (0, 0, -0.2, 0)]');
  assert.equal(p.kind, 'mat4');
  assert.equal(p.format, 'godot-projection');
  assert.deepEqual(p.numbers, [1.2, 0, 0, 0, 0, 2.1, 0, 0, 0, 0, -1.002, -0.2, 0, 0, -1, 0]);
  assert.equal(p.layout, 'as-written');
  // the constructor takes the same three axes; nine bare numbers are the C++/C# constructor, row by row
  const c = parseText('Basis(Vector3(0, 0, -1), Vector3(0, 1, 0), Vector3(1, 0, 0))');
  assert.equal(c.format, 'godot-basis');
  assert.deepEqual(c.numbers, b.numbers);
  const flat = parseText('Basis(0, 0, 1, 0, 1, 0, -1, 0, 0)');
  assert.equal(flat.format, 'godot-basis-rows');
  assert.deepEqual(flat.numbers, b.numbers);
  assert.equal(flat.layout, 'as-written');
  // Transform3D and Projection written as code give the same matrix as their printed form
  const printedT = parseText('[X: (0, 0, -1), Y: (0, 1, 0), Z: (1, 0, 0), O: (5, 2, -3)]');
  for (const code of ['Transform3D(Vector3(0, 0, -1), Vector3(0, 1, 0), Vector3(1, 0, 0), Vector3(5, 2, -3))', 'Transform3D(Basis(Vector3(0, 0, -1), Vector3(0, 1, 0), Vector3(1, 0, 0)), Vector3(5, 2, -3))']) {
    const t = parseText(code);
    assert.equal(t.format, 'godot-transform3d', code);
    assert.deepEqual(t.numbers, printedT.numbers, code);
  }
  const printedP = parseText('[X: (1.2, 0, 0, 0), Y: (0, 2.1, 0, 0), Z: (0, 0, -1.002, -1), W: (0, 0, -0.2, 0)]');
  const codeP = parseText('Projection(Vector4(1.2, 0, 0, 0), Vector4(0, 2.1, 0, 0), Vector4(0, 0, -1.002, -1), Vector4(0, 0, -0.2, 0))');
  assert.equal(codeP.format, 'godot-projection');
  assert.deepEqual(codeP.numbers, printedP.numbers);
  // three labelled numbers are still a point, and a Transform3D is not mistaken for a Basis
  assert.equal(parseText('X: 1 Y: 2 Z: 3').kind, 'vec3');
  assert.equal(parseText('[X: (1, 0, 0), Y: (0, 1, 0), Z: (0, 0, 1), O: (0, 0, 0)]').format, 'godot-transform3d');
});

test('named cells: Unity m00…m33 and DirectX _11…_44', () => {
  const unity = parseText('m00: 1 m01: 0 m02: 0 m03: 9 m10: 0 m11: 1 m12: 0 m13: 8 m20: 0 m21: 0 m22: 1 m23: 7 m30: 0 m31: 0 m32: 0 m33: 1');
  assert.equal(unity.format, 'unity-fields');
  assert.deepEqual(unity.numbers.slice(0, 4), [1, 0, 0, 9]);
  assert.equal(unity.layout, 'as-written');
  const dx = parseText('_11=1 _12=0 _13=0 _14=0 _21=0 _22=1 _23=0 _24=0 _31=0 _32=0 _33=1 _34=0 _41=9 _42=8 _43=7 _44=1');
  assert.equal(dx.format, 'directx-fields');
  assert.equal(dx.layout, 'transposed');
  assert.deepEqual(dx.numbers.slice(12), [9, 8, 7, 1]);
  const net = parseText('{ {M11:1 M12:0 M13:0 M14:0} {M21:0 M22:1 M23:0 M24:0} {M31:0 M32:0 M33:1 M34:0} {M41:9 M42:8 M43:7 M44:1} }');
  assert.equal(net.format, 'directx-fields');
  assert.deepEqual(net.numbers.slice(12), [9, 8, 7, 1]);
});

test('indices in code are not data', () => {
  const p = parseText('M[0][0] = 1; M[0][1] = 0; M[0][2] = 0; M[0][3] = 0;\nM[1][0] = 0; M[1][1] = 1; M[1][2] = 0; M[1][3] = 0;\nM[2][0] = 0; M[2][1] = 0; M[2][2] = 1; M[2][3] = 0;\nM[3][0] = 4; M[3][1] = 5; M[3][2] = 6; M[3][3] = 1;');
  assert.deepEqual(p.numbers, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 4, 5, 6, 1]);
  const q = parseText('[0]: 0.5\n[1]: 0.5\n[2]: 0.5\n[3]: 0.5');
  assert.deepEqual(q.numbers, [0.5, 0.5, 0.5, 0.5]);
});

test('quaternions: who writes w first', () => {
  const unreal = parseText('X=0.000000000 Y=0.707106769 Z=0.000000000 W=0.707106769');
  assert.equal(unreal.kind, 'quat');
  assert.equal(unreal.format, 'unreal-quat');
  assert.deepEqual(unreal.numbers, [0, 0.707106769, 0, 0.707106769]);
  const three = parseText('Quaternion {isQuaternion: true, _x: 0, _y: 0.7071, _z: 0, _w: 0.7071}');
  assert.equal(three.format, 'three-quaternion');
  assert.deepEqual(three.numbers, [0, 0.7071, 0, 0.7071]);
  const byName = parseText('{ "w": 0.7071, "x": 0, "y": 0.7071, "z": 0 }');
  assert.deepEqual(byName.numbers, [0, 0.7071, 0, 0.7071], 'named values are put in x y z w order');
  assert.equal(byName.quatOrder, 'xyzw');
  const blender = parseText('Quaternion((0.7071, 0.0, 0.7071, 0.0))');
  assert.equal(blender.format, 'blender-quaternion');
  assert.equal(blender.quatOrder, 'wxyz');
  const glm = parseText('quat(0.707107, {0.000000, 0.707107, 0.000000})');
  assert.equal(glm.format, 'glm-quat');
  assert.equal(glm.quatOrder, 'wxyz');
  const bare = parseText('(0.0, 0.7071, 0.0, 0.7071)');
  assert.equal(bare.kind, 'quat');
  assert.equal(bare.quatOrder, null, 'four bare numbers do not say their order');
  assert.equal(parseText('vec4(1, 0, 0, 1)').kind, 'vec4');
});

test('Euler angles: Unreal, three.js, Blender', () => {
  const ue = parseText('P=-15.000000 Y=90.000000 R=0.000000');
  assert.equal(ue.kind, 'euler');
  assert.equal(ue.format, 'unreal-rotator');
  assert.deepEqual(ue.numbers, [-15, 90, 0]);
  assert.equal(ue.angleUnit, 'deg');
  const three = parseText("Euler {isEuler: true, _x: 0.1, _y: 0.2, _z: 0.3, _order: 'YXZ'}");
  assert.equal(three.kind, 'euler');
  assert.equal(three.format, 'three-euler');
  assert.equal(three.eulerOrder, 'YXZ');
  assert.equal(three.angleUnit, 'rad');
  const blender = parseText("Euler((0.5, 0.0, 1.5708), 'XYZ')");
  assert.equal(blender.format, 'blender-euler');
  assert.equal(blender.eulerOrder, 'XYZ');
  const deg = parseText('rotation: 30°, 45°, 0°');
  assert.equal(deg.kind, 'euler');
  assert.equal(deg.angleUnit, 'deg');
  assert.deepEqual(deg.numbers, [30, 45, 0]);
});

test('vectors, poses, and position-rotation-scale', () => {
  const v = parseText('X=100.000 Y=-50.000 Z=25.500');
  assert.equal(v.kind, 'vec3');
  assert.equal(v.format, 'unreal-vector');
  assert.deepEqual(v.numbers, [100, -50, 25.5]);
  assert.equal(parseText('(1.5, 2, -3)').kind, 'vec3');
  assert.equal(parseText('1 2 3 0 0 0 1').kind, 'pose');
  const node = parseText('{ "translation": [1, 2, 3], "rotation": [0, 0.7071, 0, 0.7071], "scale": [2, 2, 2] }');
  assert.equal(node.kind, 'trs');
  assert.equal(node.format, 'gltf-node');
  assert.deepEqual(node.fields.position, [1, 2, 3]);
  assert.deepEqual(node.fields.rotation, [0, 0.7071, 0, 0.7071]);
  assert.deepEqual(node.fields.scale, [2, 2, 2]);
  const m = parseText('{"name":"cube","matrix":[1,0,0,0,0,1,0,0,0,0,1,0,5,6,7,1]}');
  assert.equal(m.format, 'gltf-matrix');
  assert.equal(m.layout, 'transposed');
  assert.deepEqual(m.numbers.slice(12), [5, 6, 7, 1]);
});

test('Roblox CFrame, CSS, 3x3', () => {
  const cf = parseText('CFrame.new(5, 12, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1)');
  assert.equal(cf.kind, 'mat3x4');
  assert.equal(cf.format, 'roblox-cframe');
  assert.equal(parseText('5, 12, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1').kind, 'mat3x4');
  const css = parseText('matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 20, 0, 1)');
  assert.equal(css.format, 'css-matrix3d');
  assert.equal(css.numbers.length, 16, 'the 3 in "matrix3d" is not data');
  assert.equal(parseText('1 0 0 0 1 0 0 0 1').kind, 'mat3');
  assert.equal(parseText('mat3(1,0,0, 0,1,0, 0,0,1)').layout, 'transposed');
});

test('precision is judged from the digits written', () => {
  assert.equal(parseText(IDENT.join(' ')).epsilon, 0, 'whole numbers are exact');
  assert.equal(parseText('0.707 0 0.707 0').epsilon, 0.5e-3);
  assert.equal(parseText('0.70710678 0 0.70710678 0').epsilon, 0.5e-8);
  assert.equal(parseText('1.5e-3 2 3').epsilon, 0.5e-4);
  assert.equal(parseText('0.7071067811865476 0 0.7071067811865476 0').epsilon, 0, 'full double precision counts as exact');
  assert.ok(epsilonOfNumbers(Float32Array.from([0.1, 0.2, 0.3])) > epsilonOfNumbers([0.1, 0.2, 0.3]));
});

test('parseNumbers for points and sizes', () => {
  assert.deepEqual(parseNumbers('0 1.5 -3', 3), [0, 1.5, -3]);
  assert.deepEqual(parseNumbers('(0, 1.5, -3)', 3), [0, 1.5, -3]);
  assert.deepEqual(parseNumbers('X=0 Y=1.5 Z=-3', 3), [0, 1.5, -3]);
  assert.deepEqual(parseNumbers('1920x1080'), null, 'a size written with x needs its own reader');
  assert.equal(parseNumbers('1 2', 3), null);
  assert.deepEqual(parseNumbers([1, 2, 3], 3), [1, 2, 3]);
});

test('Blender and three.js print rotations that look alike and mean different things', () => {
  // print(obj.rotation_euler) in Blender, and console.log(obj.rotation) in a browser
  const b = parseText("<Euler (x=0.5236, y=0.0000, z=0.7854), order='XYZ'>");
  assert.equal(b.format, 'blender-euler');
  assert.equal(b.space, 'blender');
  assert.equal(b.eulerOrder, 'XYZ');
  assert.deepEqual(b.numbers, [0.5236, 0, 0.7854]);
  const t = parseText("Euler {isEuler: true, _x: 0.5236, _y: 0, _z: 0.7854, _order: 'XYZ'}");
  assert.equal(t.format, 'three-euler');
  assert.equal(t.space, 'three');
  // the two ways Blender shows the same Euler agree
  const repr = parseText("Euler((0.5236, 0.0, 0.7854), 'XYZ')");
  assert.equal(repr.format, 'blender-euler');
  assert.deepEqual(repr.numbers, b.numbers);

  // print(q) in Blender names its four numbers, w first
  const q = parseText('<Quaternion (w=0.9239, x=0.0000, y=0.0000, z=0.3827)>');
  assert.equal(q.format, 'blender-quaternion');
  assert.equal(q.space, 'blender');
  assert.deepEqual(q.numbers, [0, 0, 0.3827, 0.9239]);
  assert.equal(q.quatOrder, 'xyzw');
  const qr = parseText('Quaternion((0.9239, 0.0, 0.0, 0.3827))');
  assert.equal(qr.format, 'blender-quaternion');
  assert.equal(qr.quatOrder, 'wxyz');
});
