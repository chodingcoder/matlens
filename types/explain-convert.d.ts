/**
 * @param {string | ArrayLike<number>} input
 * @param {ConvertOptions} opts
 * @returns {Report}
 */
export function explainConvert(input: string | ArrayLike<number>, opts: ConvertOptions): Report;
export type Report = import("./report.js").Report;
export type Row = import("./report.js").Row;
export type Space = import("./spaces.js").Space;
export type AxisMap = import("./convert.js").AxisMap;
export type ConvertOptions = {
    /**
     * the engine the numbers are in
     */
    from: string;
    /**
     * the engine (or, for a projection matrix, the graphics API) to move them to
     */
    to: string;
    /**
     * what must survive the swap: models keep facing forward ('front', the default), or the view into the scene stays the same ('look')
     */
    mode?: "front" | "look";
    /**
     * 'point' | 'direction' | 'quaternion' | 'euler' | 'camera' (a camera or light: converts its own pointing axis too)
     */
    as?: string;
    layout?: string;
    unit?: "deg" | "rad";
    quatOrder?: "xyzw" | "wxyz";
    eulerOrder?: string;
};
