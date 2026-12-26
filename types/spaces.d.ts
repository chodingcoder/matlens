/** A signed axis such as '-y' as a vector. @param {string} axis @returns {[number, number, number]} */
export function axisVector(axis: string): [number, number, number];
/** A unit vector along an axis as text: (0, -1, 0) → '-Y'. Null when it is not along an axis. @param {ArrayLike<number>} v @param {number} [tol] */
export function axisName(v: ArrayLike<number>, tol?: number): string;
/**
 * Engine angles → matlens angles (radians, in the order of the convention's letters).
 * @param {ArrayLike<number>} native the engine's three numbers, in its own order and unit
 * @param {EulerConvention} c
 * @param {'deg' | 'rad'} [unit] overrides the convention's unit
 * @returns {[number, number, number]}
 */
export function eulerToCanonical(native: ArrayLike<number>, c: EulerConvention, unit?: "deg" | "rad"): [number, number, number];
/**
 * matlens angles → the engine's three numbers, in its own order and unit.
 * @param {ArrayLike<number>} canonical
 * @param {EulerConvention} c
 * @param {'deg' | 'rad'} [unit]
 * @returns {[number, number, number]}
 */
export function eulerFromCanonical(canonical: ArrayLike<number>, c: EulerConvention, unit?: "deg" | "rad"): [number, number, number];
/**
 * An order was named for an engine that has only one: returns the name that could not be used.
 * Unity always turns Z, X, Y; Unreal always Roll, Pitch, Yaw.
 * @param {Space} space @param {string | null | undefined} nativeOrder
 * @returns {string | null}
 */
export function unusedOrder(space: Space, nativeOrder: string | null | undefined): string | null;
/**
 * The convention for an engine whose order is given by name, as three.js, Blender, Godot and Roblox allow.
 * three.js 'YXZ' means R = Ry·Rx·Rz; Blender 'YXZ' means Y first, so R = Rz·Rx·Ry.
 * Godot's EulerOrder and Roblox's RotationOrder name the matrix product, as three.js does
 * (Roblox: CFrame.fromEulerAnglesYXZ, which is fromOrientation, is documented as Y · X · Z).
 * @param {Space} space @param {string | null | undefined} nativeOrder
 * @returns {EulerConvention | null}
 */
export function eulerConventionFor(space: Space, nativeOrder: string | null | undefined): EulerConvention | null;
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
export const SPACES: Record<string, Space>;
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
export const APIS: Record<string, Api>;
export function findSpace(name: string | null | undefined): Space | null;
export function findApi(name: string | null | undefined): Api | null;
export type EulerConvention = {
    /**
     * matlens's order: R = R[0](a) · R[1](b) · R[2](c)
     */
    order: import("./rotation.js").EulerOrder;
    /**
     * which of the engine's three numbers is a, b and c
     */
    pick: [number, number, number];
    /**
     * +1, or −1 where the engine counts the angle the other way
     */
    sign: [number, number, number];
    /**
     * the unit the engine's API takes
     */
    unit: "deg" | "rad";
    /**
     * the engine's names for its three numbers, in its own order
     */
    labels: [string, string, string];
    /**
     * how the engine itself names the order
     */
    native: string;
};
export type Space = {
    id: string;
    name: string;
    hand: "left" | "right";
    /**
     * a signed axis such as '+y'
     */
    up: string;
    /**
     * the side a model faces
     */
    front: string;
    /**
     * the model's own right-hand side
     */
    right: string;
    /**
     * the direction "into the scene" in the world: what the default front view looks along
     */
    look: string;
    /**
     * the local axes of a camera or light object: where it points, and its top
     */
    camera: {
        look: string;
        up: string;
    };
    /**
     * metres per unit
     */
    meters: number;
    unitName: string;
    /**
     * the order the engine writes a quaternion in
     */
    quat: "xyzw" | "wxyz";
    euler: EulerConvention | null;
    /**
     * whether the engine's matrices multiply column vectors (M·v) or row vectors (v·M)
     */
    vectors: "column" | "row";
    /**
     * how a matrix printed by the engine has to be read
     */
    printed: "as-written" | "transposed";
    /**
     * the graphics API convention its projection matrices follow
     */
    api: string | null;
    /**
     * the camera-space axis its cameras look along: −1 for −Z, +1 for +Z
     */
    viewLook: -1 | 1;
    aliases: string[];
};
export type Api = {
    id: string;
    name: string;
    /**
     * clip-space depth runs −w…w ('gl') or 0…w ('zo')
     */
    depth: "gl" | "zo";
    /**
     * whether +Y in normalized device coordinates is the top of the image
     */
    ndcY: "up" | "down";
    /**
     * the default front face (null: there is no default, you must set it)
     */
    frontFace: "ccw" | "cw" | null;
    /**
     * the default culling
     */
    cull: "none" | "back";
    /**
     * whether projections for it are usually made with reversed depth (near = 1, far = 0)
     */
    reversed: boolean;
    aliases: string[];
};
