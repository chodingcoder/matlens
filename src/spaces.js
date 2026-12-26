// @ts-check
// What each engine and graphics API means by its numbers.
//
// Every entry was checked against the project's own documentation or source code on 2026-12-22
// and 23; docs/CONVENTIONS.md lists the pages, and test/docs.test.js keeps that document and this
// file in step. Where a library was also RUN to check (three.js, gl-matrix, SciPy) the tests say
// so. Unity, Unreal, Blender, Godot, Roblox, DirectXMath and GLM were not run: their entries rest
// on their documentation and source.

/**
 * @typedef {object} EulerConvention
 * @property {import('./rotation.js').EulerOrder} order  matlens's order: R = R[0](a) · R[1](b) · R[2](c)
 * @property {[number, number, number]} pick   which of the engine's three numbers is a, b and c
 * @property {[number, number, number]} sign   +1, or −1 where the engine counts the angle the other way
 * @property {'deg' | 'rad'} unit              the unit the engine's API takes
 * @property {[string, string, string]} labels the engine's names for its three numbers, in its own order
 * @property {string} native                   how the engine itself names the order
 *
 * @typedef {object} Space
 * @property {string} id
 * @property {string} name
 * @property {'left' | 'right'} hand
 * @property {string} up      a signed axis such as '+y'
 * @property {string} front   the side a model faces
 * @property {string} right   the model's own right-hand side
 * @property {string} look    the direction "into the scene" in the world: what the default front view looks along
 * @property {{ look: string, up: string }} camera  the local axes of a camera or light object: where it points, and its top
 * @property {number} meters  metres per unit
 * @property {string} unitName
 * @property {'xyzw' | 'wxyz'} quat  the order the engine writes a quaternion in
 * @property {EulerConvention | null} euler
 * @property {'column' | 'row'} vectors  whether the engine's matrices multiply column vectors (M·v) or row vectors (v·M)
 * @property {'as-written' | 'transposed'} printed  how a matrix printed by the engine has to be read
 * @property {string | null} api   the graphics API convention its projection matrices follow
 * @property {-1 | 1} viewLook     the camera-space axis its cameras look along: −1 for −Z, +1 for +Z
 * @property {string[]} aliases
 */

/** @type {Record<string, Space>} */
export const SPACES = {
  unity: {
    id: 'unity', name: 'Unity', hand: 'left', up: '+y', front: '+z', right: '+x', look: '+z', camera: { look: '+z', up: '+y' }, meters: 1, unitName: 'm',
    quat: 'xyzw',
    // Quaternion.Euler(x, y, z): z first, then x, then y  →  R = Ry · Rx · Rz
    euler: { order: 'YXZ', pick: [1, 0, 2], sign: [1, 1, 1], unit: 'deg', labels: ['x', 'y', 'z'], native: 'ZXY' },
    vectors: 'column', printed: 'as-written', api: 'opengl', viewLook: -1,
    aliases: ['unity3d'],
  },
  unreal: {
    id: 'unreal', name: 'Unreal Engine', hand: 'left', up: '+z', front: '+x', right: '+y', look: '+x', camera: { look: '+x', up: '+z' }, meters: 0.01, unitName: 'cm',
    quat: 'xyzw',
    // FRotator(Pitch, Yaw, Roll): roll about X, then pitch about Y, then yaw about Z, with pitch and
    // roll counted the other way round from the right-hand formulas  →  R = Rz(yaw) · Ry(−pitch) · Rx(−roll)
    euler: { order: 'ZYX', pick: [1, 0, 2], sign: [1, -1, -1], unit: 'deg', labels: ['P', 'Y', 'R'], native: 'Pitch, Yaw, Roll' },
    vectors: 'row', printed: 'transposed', api: 'unreal', viewLook: 1,
    aliases: ['ue', 'ue4', 'ue5', 'unrealengine'],
  },
  blender: {
    id: 'blender', name: 'Blender', hand: 'right', up: '+z', front: '-y', right: '-x', look: '+y', camera: { look: '-z', up: '+y' }, meters: 1, unitName: 'm',
    quat: 'wxyz',
    // Euler mode 'XYZ': X first, then Y, then Z  →  R = Rz · Ry · Rx
    euler: { order: 'ZYX', pick: [2, 1, 0], sign: [1, 1, 1], unit: 'rad', labels: ['x', 'y', 'z'], native: 'XYZ' },
    vectors: 'column', printed: 'as-written', api: 'opengl', viewLook: -1,
    aliases: ['bpy', 'mathutils'],
  },
  three: {
    id: 'three', name: 'three.js', hand: 'right', up: '+y', front: '+z', right: '-x', look: '-z', camera: { look: '-z', up: '+y' }, meters: 1, unitName: 'unit',
    quat: 'xyzw',
    euler: { order: 'XYZ', pick: [0, 1, 2], sign: [1, 1, 1], unit: 'rad', labels: ['x', 'y', 'z'], native: 'XYZ' },
    vectors: 'column', printed: 'transposed', api: 'opengl', viewLook: -1,
    aliases: ['threejs', 'three.js', 'r3f', 'webgl', 'babylon-rh'],
  },
  gltf: {
    id: 'gltf', name: 'glTF', hand: 'right', up: '+y', front: '+z', right: '-x', look: '-z', camera: { look: '-z', up: '+y' }, meters: 1, unitName: 'm',
    quat: 'xyzw', euler: null,
    vectors: 'column', printed: 'transposed', api: 'opengl', viewLook: -1,
    aliases: ['glb', 'gltf2'],
  },
  godot: {
    id: 'godot', name: 'Godot', hand: 'right', up: '+y', front: '+z', right: '-x', look: '-z', camera: { look: '-z', up: '+y' }, meters: 1, unitName: 'm',
    quat: 'xyzw',
    // Basis.from_euler default EULER_ORDER_YXZ  →  R = Ry · Rx · Rz
    euler: { order: 'YXZ', pick: [1, 0, 2], sign: [1, 1, 1], unit: 'rad', labels: ['x', 'y', 'z'], native: 'YXZ' },
    // a Transform3D is recognised by its own print format; sixteen bare numbers from Godot are a
    // Projection, which is written column by column
    vectors: 'column', printed: 'transposed', api: 'opengl', viewLook: -1,
    aliases: ['godot4', 'gdscript'],
  },
  opengl: {
    id: 'opengl', name: 'OpenGL / GLM', hand: 'right', up: '+y', front: '+z', right: '-x', look: '-z', camera: { look: '-z', up: '+y' }, meters: 1, unitName: 'unit',
    quat: 'wxyz', euler: null,
    vectors: 'column', printed: 'transposed', api: 'opengl', viewLook: -1,
    aliases: ['gl', 'glm', 'glsl', 'gles', 'opengles'],
  },
  directx: {
    id: 'directx', name: 'DirectX (DirectXMath)', hand: 'left', up: '+y', front: '+z', right: '+x', look: '+z', camera: { look: '+z', up: '+y' }, meters: 1, unitName: 'unit',
    quat: 'xyzw', euler: null,
    vectors: 'row', printed: 'transposed', api: 'directx', viewLook: 1,
    aliases: ['dx', 'd3d', 'direct3d', 'directxmath', 'hlsl', 'dx11', 'dx12', 'd3d11', 'd3d12'],
  },
  roblox: {
    id: 'roblox', name: 'Roblox', hand: 'right', up: '+y', front: '-z', right: '+x', look: '-z', camera: { look: '-z', up: '+y' }, meters: 0.28, unitName: 'stud',
    quat: 'xyzw',
    // CFrame.Angles(rx, ry, rz) = fromEulerAnglesXYZ  →  R = Rx · Ry · Rz
    euler: { order: 'XYZ', pick: [0, 1, 2], sign: [1, 1, 1], unit: 'rad', labels: ['rx', 'ry', 'rz'], native: 'XYZ (CFrame.Angles)' },
    vectors: 'column', printed: 'as-written', api: null, viewLook: -1,
    aliases: ['rbx', 'luau', 'cframe'],
  },
};

/**
 * @typedef {object} Api
 * @property {string} id
 * @property {string} name
 * @property {'gl' | 'zo'} depth   clip-space depth runs −w…w ('gl') or 0…w ('zo')
 * @property {'up' | 'down'} ndcY  whether +Y in normalized device coordinates is the top of the image
 * @property {'ccw' | 'cw' | null} frontFace  the default front face (null: there is no default, you must set it)
 * @property {'none' | 'back'} cull  the default culling
 * @property {boolean} reversed    whether projections for it are usually made with reversed depth (near = 1, far = 0)
 * @property {string[]} aliases
 */

/** @type {Record<string, Api>} */
export const APIS = {
  opengl: { id: 'opengl', name: 'OpenGL / WebGL', depth: 'gl', ndcY: 'up', frontFace: 'ccw', cull: 'none', reversed: false, aliases: ['gl', 'webgl', 'webgl2', 'gles', 'three', 'threejs', 'glm'] },
  directx: { id: 'directx', name: 'Direct3D', depth: 'zo', ndcY: 'up', frontFace: 'cw', cull: 'back', reversed: false, aliases: ['d3d', 'dx', 'd3d11', 'd3d12', 'dx11', 'dx12', 'direct3d'] },
  vulkan: { id: 'vulkan', name: 'Vulkan', depth: 'zo', ndcY: 'down', frontFace: null, cull: 'none', reversed: false, aliases: ['vk'] },
  metal: { id: 'metal', name: 'Metal', depth: 'zo', ndcY: 'up', frontFace: 'cw', cull: 'none', reversed: false, aliases: ['mtl'] },
  webgpu: { id: 'webgpu', name: 'WebGPU', depth: 'zo', ndcY: 'up', frontFace: 'ccw', cull: 'none', reversed: false, aliases: ['wgpu', 'wgsl'] },
  unreal: { id: 'unreal', name: 'Unreal Engine', depth: 'zo', ndcY: 'up', frontFace: 'cw', cull: 'back', reversed: true, aliases: ['ue', 'ue4', 'ue5'] },
};

/** @param {Record<string, { id: string, aliases: string[] }>} table @param {string | null | undefined} name */
function find(table, name) {
  if (!name) return null;
  const key = String(name).toLowerCase().replace(/[\s._-]+/g, '');
  for (const item of Object.values(table)) {
    if (item.id === key || item.aliases.some((a) => a.replace(/[\s._-]+/g, '') === key)) return item;
  }
  return null;
}

/** @param {string | null | undefined} name @returns {Space | null} */
export const findSpace = (name) => /** @type {Space | null} */ (find(SPACES, name));
/** @param {string | null | undefined} name @returns {Api | null} */
export const findApi = (name) => /** @type {Api | null} */ (find(APIS, name));

/** A signed axis such as '-y' as a vector. @param {string} axis @returns {[number, number, number]} */
export function axisVector(axis) {
  const s = axis.trim().toLowerCase();
  const sign = s[0] === '-' ? -1 : 1;
  const i = 'xyz'.indexOf(s[s.length - 1]);
  if (i < 0) throw new RangeError(`Not an axis: ${axis}`);
  /** @type {[number, number, number]} */
  const v = [0, 0, 0];
  v[i] = sign;
  return v;
}

/** A unit vector along an axis as text: (0, -1, 0) → '-Y'. Null when it is not along an axis. @param {ArrayLike<number>} v @param {number} [tol] */
export function axisName(v, tol = 1e-6) {
  for (let i = 0; i < 3; i++) {
    const others = Math.abs(v[(i + 1) % 3]) + Math.abs(v[(i + 2) % 3]);
    if (others <= tol && Math.abs(Math.abs(v[i]) - 1) <= tol) return (v[i] < 0 ? '-' : '+') + 'XYZ'[i];
  }
  return null;
}

/**
 * Engine angles → matlens angles (radians, in the order of the convention's letters).
 * @param {ArrayLike<number>} native the engine's three numbers, in its own order and unit
 * @param {EulerConvention} c
 * @param {'deg' | 'rad'} [unit] overrides the convention's unit
 * @returns {[number, number, number]}
 */
export function eulerToCanonical(native, c, unit) {
  const k = (unit || c.unit) === 'deg' ? Math.PI / 180 : 1;
  return [c.sign[0] * native[c.pick[0]] * k, c.sign[1] * native[c.pick[1]] * k, c.sign[2] * native[c.pick[2]] * k];
}

/**
 * matlens angles → the engine's three numbers, in its own order and unit.
 * @param {ArrayLike<number>} canonical
 * @param {EulerConvention} c
 * @param {'deg' | 'rad'} [unit]
 * @returns {[number, number, number]}
 */
export function eulerFromCanonical(canonical, c, unit) {
  const k = (unit || c.unit) === 'deg' ? 180 / Math.PI : 1;
  /** @type {[number, number, number]} */
  const out = [0, 0, 0];
  for (let i = 0; i < 3; i++) out[c.pick[i]] = c.sign[i] * canonical[i] * k;
  return out;
}

const NAMED_ORDERS = new Set(['three', 'blender', 'godot', 'roblox']);

/**
 * An order was named for an engine that has only one: returns the name that could not be used.
 * Unity always turns Z, X, Y; Unreal always Roll, Pitch, Yaw.
 * @param {Space} space @param {string | null | undefined} nativeOrder
 * @returns {string | null}
 */
export function unusedOrder(space, nativeOrder) {
  if (!space.euler || !nativeOrder || !/^[XYZ]{3}$/i.test(nativeOrder) || NAMED_ORDERS.has(space.id)) return null;
  const named = nativeOrder.toUpperCase();
  return named === space.euler.native ? null : named;
}

/**
 * The convention for an engine whose order is given by name, as three.js, Blender, Godot and Roblox allow.
 * three.js 'YXZ' means R = Ry·Rx·Rz; Blender 'YXZ' means Y first, so R = Rz·Rx·Ry.
 * Godot's EulerOrder and Roblox's RotationOrder name the matrix product, as three.js does
 * (Roblox: CFrame.fromEulerAnglesYXZ, which is fromOrientation, is documented as Y · X · Z).
 * @param {Space} space @param {string | null | undefined} nativeOrder
 * @returns {EulerConvention | null}
 */
export function eulerConventionFor(space, nativeOrder) {
  if (!space.euler) return null;
  if (!nativeOrder || !/^[XYZ]{3}$/i.test(nativeOrder)) return space.euler;
  const named = nativeOrder.toUpperCase();
  if (!NAMED_ORDERS.has(space.id)) return space.euler;
  const order = /** @type {import('./rotation.js').EulerOrder} */ (space.id === 'blender' ? named.split('').reverse().join('') : named);
  return {
    ...space.euler, order, native: named,
    pick: /** @type {[number, number, number]} */ (order.split('').map((l) => 'XYZ'.indexOf(l))),
    sign: [1, 1, 1],
  };
}
