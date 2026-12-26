// @ts-check
// Draws a Scene (src/scene.js) on a 2D canvas: an orbiting camera, lines sorted back to front.
// No WebGL — a matrix debugger that needs a working 3D pipeline to start would be a poor joke.

/** @typedef {import('../src/scene.js').Scene} Scene */
/** @typedef {import('../src/scene.js').Item} Item */
/** @typedef {[number, number, number]} V3 */

const HOME = { yaw: -0.62, pitch: 0.4, zoom: 1 };
const DIST = 3.6;        // how far the eye is from the middle of the scene, in scene radii
const NEAR = 0.15;       // nothing nearer to the eye than this is drawn
const TONES = {
  x: '--axis-x', y: '--axis-y', z: '--axis-z', grid: '--grid', muted: '--muted', ghost: '--muted', object: '--object',
  camera: '--camera', frustum: '--camera', good: '--ok', bad: '--error', accent: '--accent',
};

/**
 * @param {HTMLCanvasElement} canvas
 * @returns {{ setScene: (scene: Scene | null, label?: (text: any) => string) => void, reset: () => void, redraw: () => void, view: () => typeof HOME, setView: (v: Partial<typeof HOME>) => void }}
 */
export function createViewer(canvas) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  /** @type {Scene | null} */
  let scene = null;
  let label = (/** @type {any} */ text) => String(text);
  const cam = { ...HOME };
  let home = { ...HOME };
  let frame = 0;

  const redraw = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; draw(); });
  };

  /** A point of the scene as the orbiting eye sees it: x right, y up, depth away. @param {ArrayLike<number>} p @returns {V3} */
  function eye(p) {
    const s = /** @type {Scene} */ (scene);
    const m = s.toView, c = s.center, r = s.radius || 1;
    const dx = (p[0] - c[0]) / r, dy = (p[1] - c[1]) / r, dz = (p[2] - c[2]) / r;
    const x = m[0] * dx + m[1] * dy + m[2] * dz, y = m[3] * dx + m[4] * dy + m[5] * dz, z = m[6] * dx + m[7] * dy + m[8] * dz;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const x1 = cy * x + sy * z, z1 = -sy * x + cy * z;
    return [x1, cp * y - sp * z1, DIST - (sp * y + cp * z1)];
  }

  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!scene) return;
    const css = getComputedStyle(canvas);
    const color = (/** @type {keyof typeof TONES} */ tone) => css.getPropertyValue(TONES[tone] || '--muted').trim() || '#888';
    const scale = (Math.min(w, h) / 2) * 0.9 * DIST * cam.zoom;
    /** @param {V3} e @returns {[number, number]} */
    const screen = (e) => [w / 2 + (scale * e[0]) / e[2], h / 2 - (scale * e[1]) / e[2]];
    /** Cut a segment where it passes behind the eye. @param {V3} a @param {V3} b @returns {[V3, V3] | null} */
    const clip = (a, b) => {
      if (a[2] < NEAR && b[2] < NEAR) return null;
      if (a[2] >= NEAR && b[2] >= NEAR) return [a, b];
      const t = (NEAR - a[2]) / (b[2] - a[2]);
      /** @type {V3} */
      const m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR];
      return a[2] < NEAR ? [m, b] : [a, m];
    };

    /** @type {{ depth: number, draw: () => void }[]} */
    const later = [];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const item of scene.items) {
      if (item.type === 'line') {
        const seg = clip(eye(item.a), eye(item.b));
        if (!seg) continue;
        const [a, b] = seg.map(screen);
        const stroke = () => {
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.strokeStyle = color(item.tone);
          ctx.globalAlpha = item.tone === 'grid' ? 0.55 : item.tone === 'ghost' ? 0.7 : 1;
          ctx.lineWidth = item.bold ? 2.6 : item.tone === 'grid' ? 1 : 1.5;
          ctx.setLineDash(item.dash ? [5, 4] : []);
          ctx.stroke();
          ctx.setLineDash([]);
          if (item.arrow) {
            const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
            if (l > 6) {
              const ux = dx / l, uy = dy / l, s = item.bold ? 9 : 7;
              ctx.beginPath();
              ctx.moveTo(b[0], b[1]);
              ctx.lineTo(b[0] - ux * s - uy * s * 0.45, b[1] - uy * s + ux * s * 0.45);
              ctx.lineTo(b[0] - ux * s + uy * s * 0.45, b[1] - uy * s - ux * s * 0.45);
              ctx.closePath();
              ctx.fillStyle = color(item.tone);
              ctx.fill();
            }
          }
          ctx.globalAlpha = 1;
        };
        // the floor goes down first; everything else back to front
        if (item.tone === 'grid') stroke(); else later.push({ depth: (seg[0][2] + seg[1][2]) / 2, draw: stroke });
      } else if (item.type === 'face') {
        const pts = item.points.map(eye);
        if (pts.some((p) => p[2] < NEAR)) continue;
        const s = pts.map(screen);
        later.push({
          depth: pts.reduce((sum, p) => sum + p[2], 0) / pts.length + 0.01,
          draw: () => {
            ctx.beginPath();
            s.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
            ctx.closePath();
            ctx.fillStyle = color(item.tone);
            ctx.globalAlpha = 0.14;
            ctx.fill();
            ctx.globalAlpha = 1;
          },
        });
      } else {
        const e = eye(item.at);
        if (e[2] < NEAR) continue;
        const p = screen(e);
        const text = item.type === 'label' ? label(item.text) : item.label ? label(item.label) : '';
        later.push({
          depth: e[2] - 10, // on top of the lines
          draw: () => {
            if (item.type === 'point') {
              ctx.beginPath();
              ctx.arc(p[0], p[1], 4.5, 0, Math.PI * 2);
              ctx.fillStyle = color(item.tone);
              ctx.fill();
              ctx.lineWidth = 1.5;
              ctx.strokeStyle = css.getPropertyValue('--panel').trim() || '#000';
              ctx.stroke();
            }
            if (!text) return;
            ctx.font = `600 12px ${css.getPropertyValue('--font-ui').trim() || 'system-ui, sans-serif'}`;
            ctx.textBaseline = 'middle';
            const tw = ctx.measureText(text).width;
            let tx = p[0] + (item.type === 'point' ? 9 : -tw / 2), ty = p[1] - (item.type === 'point' ? 9 : 0);
            tx = Math.max(4, Math.min(w - tw - 4, tx));
            ty = Math.max(9, Math.min(h - 9, ty));
            ctx.lineWidth = 3.5;
            ctx.strokeStyle = css.getPropertyValue('--panel').trim() || '#000';
            ctx.strokeText(text, tx, ty);
            ctx.fillStyle = color(item.tone);
            ctx.fillText(text, tx, ty);
          },
        });
      }
    }
    later.sort((a, b) => b.depth - a.depth);
    for (const d of later) d.draw();
  }

  // ── turning and zooming ──
  /** @type {Map<number, { x: number, y: number }>} */
  const pointers = new Map();
  let pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer the browser has already let go of */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      cam.yaw += (e.clientX - prev.x) * 0.008;
      cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + (e.clientY - prev.y) * 0.008));
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) cam.zoom = Math.max(0.3, Math.min(8, cam.zoom * (d / pinch)));
      pinch = d;
    }
    redraw();
  });
  const release = (/** @type {PointerEvent} */ e) => { pointers.delete(e.pointerId); pinch = 0; if (!pointers.size) canvas.classList.remove('dragging'); };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => {
    // the page keeps scrolling unless the picture was clicked first, or Ctrl is held
    if (document.activeElement !== canvas && !e.ctrlKey) return;
    e.preventDefault();
    cam.zoom = Math.max(0.3, Math.min(8, cam.zoom * Math.exp(-e.deltaY * 0.0015)));
    redraw();
  }, { passive: false });
  canvas.addEventListener('dblclick', () => { Object.assign(cam, home); redraw(); });
  canvas.addEventListener('keydown', (e) => {
    const step = 0.12;
    if (e.key === 'ArrowLeft') cam.yaw -= step;
    else if (e.key === 'ArrowRight') cam.yaw += step;
    else if (e.key === 'ArrowUp') cam.pitch = Math.min(1.5, cam.pitch + step);
    else if (e.key === 'ArrowDown') cam.pitch = Math.max(-1.5, cam.pitch - step);
    else if (e.key === '+' || e.key === '=') cam.zoom = Math.min(8, cam.zoom * 1.15);
    else if (e.key === '-') cam.zoom = Math.max(0.3, cam.zoom / 1.15);
    else if (e.key === '0' || e.key === 'Home') Object.assign(cam, home);
    else return;
    e.preventDefault();
    redraw();
  });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(redraw).observe(canvas);

  return {
    setScene(s, toText) {
      scene = s;
      if (toText) label = toText;
      home = { ...HOME, ...(s && s.home ? s.home : {}) };
      Object.assign(cam, home);
      redraw();
    },
    reset() { Object.assign(cam, home); redraw(); },
    redraw,
    view: () => ({ ...cam }),
    setView(v) { Object.assign(cam, v); redraw(); },
  };
}
