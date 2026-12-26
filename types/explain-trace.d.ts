/**
 * @param {TraceOptions} opts
 * @returns {Report}
 */
export function explainTrace(opts: TraceOptions): Report;
export type Mat4 = import("./linalg.js").Mat4;
export type Report = import("./report.js").Report;
export type TraceOptions = {
    model?: string | ArrayLike<number>;
    view?: string | ArrayLike<number>;
    projection?: string | ArrayLike<number>;
    /**
     * everything in one matrix; used instead of the three above
     */
    mvp?: string | ArrayLike<number>;
    /**
     * default 0 0 0
     */
    point?: string | ArrayLike<number>;
    /**
     * three points, in the order they are drawn
     */
    triangle?: (string | ArrayLike<number>)[];
    /**
     * e.g. "1920x1080"
     */
    viewport?: string | {
        width: number;
        height: number;
    };
    /**
     * the engine the matrices come from
     */
    from?: string;
    /**
     * the graphics API: sets the depth range, which way Y points and the default culling
     */
    api?: string;
    /**
     * 'row-major' | 'column-major', for all the matrices
     */
    layout?: string;
    frontFace?: "ccw" | "cw";
    cull?: "none" | "back" | "front";
};
