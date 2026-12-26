/**
 * The viewer's axes for an engine: its "into the scene" goes into the screen, its up goes up.
 * @param {string | null} space
 * @returns {Mat3}
 */
export function viewMapFor(space: string | null): Mat3;
/**
 * @param {Report} report
 * @returns {Scene | null}  null when there is nothing to draw (a broken matrix, a list of numbers that is no shape)
 */
export function buildScene(report: Report): Scene | null;
/**
 * The angle to look from so that a camera in the picture is seen from behind and to one side,
 * looking from left to right — not end-on, where its view pyramid collapses into a rectangle.
 * The viewer's eye sits in the direction (−sin yaw, ·, cos yaw); screen-right is (cos yaw, ·, sin yaw).
 * @param {Vec3} forward  in the viewer's space
 */
export function sideView(forward: Vec3): {
    yaw: number;
    pitch: number;
};
/** 1, 2 or 5 times a power of ten, at least x. @param {number} x */
export function niceStep(x: number): number;
export function toViewer(toView: Mat3, v: Vec3): Vec3;
export type Vec3 = import("./linalg.js").Vec3;
export type Mat3 = import("./linalg.js").Mat3;
export type Mat4 = import("./linalg.js").Mat4;
export type Report = import("./report.js").Report;
export type Msg = import("./report.js").Msg;
export type Tone = "x" | "y" | "z" | "grid" | "muted" | "ghost" | "object" | "camera" | "frustum" | "good" | "bad" | "accent";
export type LineItem = {
    type: "line";
    a: Vec3;
    b: Vec3;
    tone: Tone;
    dash?: boolean;
    bold?: boolean;
    arrow?: boolean;
};
export type PointItem = {
    type: "point";
    at: Vec3;
    tone: Tone;
    label?: string | Msg;
};
export type LabelItem = {
    type: "label";
    at: Vec3;
    tone: Tone;
    text: string | Msg;
};
export type FaceItem = {
    type: "face";
    points: Vec3[];
    tone: Tone;
};
export type Item = LineItem | PointItem | LabelItem | FaceItem;
export type Scene = {
    items: Item[];
    /**
     * the middle of what matters, in the report's space
     */
    center: Vec3;
    /**
     * how far from the centre the picture has to reach
     */
    radius: number;
    /**
     * report space → viewer space (right-handed, Y up)
     */
    toView: Mat3;
    /**
     * the engine whose axes these are
     */
    space: string | null;
    caption: Msg;
    /**
     * the angle to look from at first; null for the viewer's usual one
     */
    home: {
        yaw: number;
        pitch: number;
    } | null;
};
