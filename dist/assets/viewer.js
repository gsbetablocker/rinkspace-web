/**
 * RinkSpace presentation viewer.
 * All motion, rink dimensions and joint positions in this module are synthetic.
 * This is a browser interaction fixture, never evidence about an athlete.
 * Coordinates: x = rink length, y = rink width, z = up; origin = rink centre.
 * A real release should provide the same explicit sample state through an adapter.
 */
const FPS = 50;
const FRAME_COUNT = 4500;
const DURATION = 90;
const TAU = Math.PI * 2;
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function syntheticPosition(t) {
  return [
    21 * Math.sin(TAU * t / 34) + 3.4 * Math.sin(TAU * t / 15),
    8.4 * Math.cos(TAU * t / 34) + 2 * Math.sin(TAU * t / 18),
    0,
  ];
}

function syntheticVelocity(t) {
  return [
    21 * TAU / 34 * Math.cos(TAU * t / 34) + 3.4 * TAU / 15 * Math.cos(TAU * t / 15),
    -8.4 * TAU / 34 * Math.sin(TAU * t / 34) + 2 * TAU / 18 * Math.cos(TAU * t / 18),
    0,
  ];
}

const SAMPLES = Object.freeze(Array.from({ length: FRAME_COUNT }, (_, frame) => {
  const time = frame / FPS;
  const missing = time >= 28 && time < 31;
  const velocity = syntheticVelocity(time);
  return Object.freeze({
    frame,
    time,
    timestamp_ms: frame * 20,
    position: missing ? null : Object.freeze(syntheticPosition(time)),
    speed: missing ? null : Math.hypot(velocity[0], velocity[1]),
    quality: missing ? 'missing' : 'synthetic',
  });
}));

function rinkBoundary(z = 0, inset = 0) {
  const halfLength = 30 - inset;
  const halfWidth = 15 - inset;
  const radius = Math.max(0.5, 7.4 - inset);
  const corners = [
    [halfLength - radius, halfWidth - radius, 0],
    [-halfLength + radius, halfWidth - radius, Math.PI / 2],
    [-halfLength + radius, -halfWidth + radius, Math.PI],
    [halfLength - radius, -halfWidth + radius, Math.PI * 1.5],
  ];
  const result = [];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= 16; i++) {
      const angle = start + i / 16 * Math.PI / 2;
      result.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, z]);
    }
  }
  return result;
}

function circlePoints(x, y, radius, z = 0, steps = 56) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = i / steps * TAU;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, z];
  });
}

export class RinkViewer {
  constructor(canvas, options = {}) {
    if (!canvas || typeof canvas.getContext !== 'function') throw new TypeError('RinkViewer requires a canvas.');
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) throw new Error('Canvas 2D is unavailable.');
    this.compact = Boolean(options.compact);
    this.showStatusBadge = options.showStatusBadge !== false;
    this.onFrame = typeof options.onFrame === 'function' ? options.onFrame : () => {};
    this.frame = clamp(Math.round(options.initialFrame || 0), 0, FRAME_COUNT - 1);
    this.playing = false;
    this.camera = 'perspective';
    this.layers = { trajectory: true, grid: true, body: true, trail: true, uncertainty: false };
    this.speed = 1;
    this.yaw = -0.16;
    this.pitch = 0.94;
    this.zoom = 1;
    this.disposed = false;
    this._lastTick = null;
    this._fractionalFrame = this.frame;
    this._raf = null;
    this._drag = null;
    this._listeners = [];
    this.canvas.style.touchAction = 'pan-y';
    this.canvas.style.cursor = 'grab';
    if (!this.canvas.hasAttribute('aria-label')) {
      const isZh = document.documentElement?.lang?.toLowerCase().startsWith('zh');
      this.canvas.setAttribute(
        'aria-label',
        isZh
          ? '合成冰场空间演示，可拖动旋转；不代表真实选手测量'
          : 'Synthetic rink spatial demo. Drag to orbit; does not represent real athlete measurements.'
      );
    }
    if (!this.canvas.hasAttribute('tabindex')) this.canvas.tabIndex = 0;
    this._bind();
    this._resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.resize()) : null;
    this._resizeObserver?.observe(canvas);
    this.resize();
    this._emit();
    if (options.autoplay && !reducedMotion()) this.play();
  }

  _listen(target, event, listener, options) {
    target.addEventListener(event, listener, options);
    this._listeners.push(() => target.removeEventListener(event, listener, options));
  }

  _bind() {
    this._listen(window, 'resize', () => this.resize());
    this._listen(document, 'visibilitychange', () => {
      // Restart timing on visibility changes; hidden tabs must not leap forward.
      this._lastTick = null;
    });
    this._listen(this.canvas, 'pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      this.canvas.focus?.({ preventScroll: true });
      this._drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture?.(event.pointerId);
      this.canvas.style.cursor = 'grabbing';
    });
    this._listen(this.canvas, 'pointermove', event => {
      if (!this._drag || this._drag.id !== event.pointerId) return;
      const dx = event.clientX - this._drag.x;
      const dy = event.clientY - this._drag.y;
      this._drag.x = event.clientX;
      this._drag.y = event.clientY;
      if (this.camera === 'top') this.camera = 'perspective';
      this.yaw -= dx * 0.006;
      this.pitch = clamp(this.pitch + dy * 0.005, 0.24, 1.48);
      this._draw();
      this._emit();
    });
    const stopDragging = () => {
      this._drag = null;
      this.canvas.style.cursor = 'grab';
    };
    this._listen(this.canvas, 'pointerup', stopDragging);
    this._listen(this.canvas, 'pointercancel', stopDragging);
    this._listen(this.canvas, 'lostpointercapture', stopDragging);
    this._listen(this.canvas, 'wheel', event => {
      // Native document scrolling is retained unless the viewer owns focus or a modifier is pressed.
      if (document.activeElement !== this.canvas && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      this.zoom = clamp(this.zoom * Math.exp(-event.deltaY * 0.001), 0.7, 2.8);
      this._draw();
    }, { passive: false });
    this._listen(this.canvas, 'dblclick', () => this.resetCamera());
  }

  resize() {
    if (this.disposed) return;
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width || this.canvas.clientWidth || 600);
    this.height = Math.max(1, rect.height || this.canvas.clientHeight || 360);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._draw();
  }

  play() {
    if (this.disposed || this.playing) return;
    if (this.frame >= FRAME_COUNT - 1) {
      this.frame = 0;
      this._fractionalFrame = 0;
    }
    this.playing = true;
    this._lastTick = null;
    this._emit();
    this._raf = requestAnimationFrame(time => this._tick(time));
  }

  pause() {
    if (this.disposed) return;
    this.playing = false;
    this._lastTick = null;
    if (this._raf !== null) cancelAnimationFrame(this._raf);
    this._raf = null;
    this._emit();
  }

  toggle() { this.playing ? this.pause() : this.play(); }

  seek(frame) {
    if (this.disposed) return;
    this.frame = clamp(Math.round(Number.isFinite(Number(frame)) ? Number(frame) : 0), 0, FRAME_COUNT - 1);
    this._fractionalFrame = this.frame;
    this._lastTick = null;
    this._draw();
    this._emit();
  }

  step(delta) {
    this.pause();
    this.seek(this.frame + Math.round(Number(delta) || 0));
  }

  setSpeed(speed) {
    const value = Number(speed);
    if (Number.isFinite(value)) this.speed = clamp(value, 0.1, 4);
    this._emit();
  }

  setCamera(mode) {
    if (!['perspective', 'top', 'follow'].includes(mode)) return;
    this.camera = mode;
    this._draw();
    this._emit();
  }

  resetCamera() {
    this.yaw = -0.16;
    this.pitch = 0.94;
    this.zoom = 1;
    this.camera = 'perspective';
    this._draw();
    this._emit();
  }

  setLayers(layers) {
    for (const key of Object.keys(this.layers)) {
      if (Object.hasOwn(layers, key)) this.layers[key] = Boolean(layers[key]);
    }
    this._draw();
    this._emit();
  }

  getState() {
    const sample = SAMPLES[this.frame];
    return {
      ...sample,
      fps: FPS,
      duration: DURATION,
      frameCount: FRAME_COUNT,
      playing: this.playing,
      playbackRate: this.speed,
      camera: this.camera,
      coverage: (FRAME_COUNT - 150) / FRAME_COUNT,
      validFrameCount: FRAME_COUNT - 150,
      missingFrameCount: 150,
      layers: { ...this.layers },
      uncertaintyIsCalibrated: false,
    };
  }

  getFrames() { return SAMPLES; }

  dispose() {
    this.pause();
    this.disposed = true;
    this._resizeObserver?.disconnect();
    for (const off of this._listeners) off();
    this._listeners.length = 0;
  }

  _emit() {
    if (!this.disposed) this.onFrame(this.getState());
  }

  _tick(time) {
    if (!this.playing || this.disposed) return;
    if (document.hidden) {
      this._lastTick = null;
      this._raf = requestAnimationFrame(next => this._tick(next));
      return;
    }
    if (this._lastTick !== null) {
      const elapsed = Math.min((time - this._lastTick) / 1000, 0.25);
      this._fractionalFrame += elapsed * FPS * this.speed;
    }
    this._lastTick = time;
    const nextFrame = Math.min(Math.floor(this._fractionalFrame), FRAME_COUNT - 1);
    if (nextFrame !== this.frame) {
      this.frame = nextFrame;
      this._draw();
      this._emit();
    }
    if (this.frame === FRAME_COUNT - 1) {
      if (this.compact) {
        this.frame = 0;
        this._fractionalFrame = 0;
        this._draw();
        this._emit();
      } else {
        this.pause();
        return;
      }
    }
    this._raf = requestAnimationFrame(next => this._tick(next));
  }

  _makeProjection() {
    const top = this.camera === 'top';
    const sample = SAMPLES[this.frame];
    const following = this.camera === 'follow' && sample.position;
    const target = following ? [sample.position[0] * 0.65, sample.position[1] * 0.65, 0] : [0, 0, 0];
    const yaw = top ? 0 : this.yaw;
    const pitch = top ? Math.PI / 2 : this.pitch;
    const distance = 92;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const right = [cy, sy, 0];
    const up = [-sy * sp, cy * sp, cp];
    const forward = [-sy * cp, cy * cp, -sp];
    const eye = [target[0] + sy * cp * distance, target[1] - cy * cp * distance, sp * distance];
    const base = Math.min(this.width / 72, this.height / (top ? 40 : 43));
    const scale = base * this.zoom * (following ? 1.45 : 1);
    return p => {
      const relative = sub(p, eye);
      const depth = dot(relative, forward);
      const factor = top ? scale : scale * distance / Math.max(12, depth);
      return [
        this.width * 0.5 + dot(relative, right) * factor,
        this.height * (this.compact ? 0.52 : 0.51) - dot(relative, up) * factor,
        depth,
      ];
    };
  }

  _path(points, { close = false, fill = null, stroke = null, width = 1, dash = null } = {}) {
    if (!points.length) return;
    const ctx = this.ctx;
    ctx.beginPath();
    points.forEach((point, i) => {
      const screen = this._project(point);
      i ? ctx.lineTo(screen[0], screen[1]) : ctx.moveTo(screen[0], screen[1]);
    });
    if (close) ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.setLineDash(dash || []);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  _dot(position, radius, fill, border = null, borderWidth = 1) {
    const p = this._project(position);
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.arc(p[0], p[1], radius, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = borderWidth;
      ctx.stroke();
    }
  }

  _drawRink() {
    const ctx = this.ctx;
    // A cool, translucent slab gives the rink depth without competing with the data.
    const ground = rinkBoundary(-0.38);
    ctx.save();
    ctx.shadowBlur = Math.min(40, this.width * 0.045);
    ctx.shadowColor = 'rgba(37, 72, 128, .17)';
    ctx.shadowOffsetY = 17;
    this._path(ground, { close: true, fill: '#dce8f8' });
    ctx.restore();
    this._path(rinkBoundary(-0.18), { close: true, fill: '#dbe7f7', stroke: '#c2d3eb', width: 1.15 });
    const ice = ctx.createLinearGradient(0, this.height * 0.2, this.width, this.height * 0.8);
    ice.addColorStop(0, '#ffffff');
    ice.addColorStop(0.48, '#fcfeff');
    ice.addColorStop(1, '#f1f7ff');
    this._path(rinkBoundary(0), { close: true, fill: ice, stroke: '#a8bddb', width: 1.15 });

    ctx.save();
    const boundary = rinkBoundary(0);
    ctx.beginPath();
    boundary.forEach((point, i) => {
      const p = this._project(point);
      i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]);
    });
    ctx.closePath();
    ctx.clip();
    if (this.layers.grid) {
      for (let x = -30; x <= 30; x += 3) {
        this._path([[x, -15, 0], [x, 15, 0]], { stroke: x % 15 === 0 ? '#d8e4f3' : '#eaf0f8', width: 0.65 });
      }
      for (let y = -15; y <= 15; y += 3) {
        this._path([[-30, y, 0], [30, y, 0]], { stroke: y === 0 ? '#d8e4f3' : '#eaf0f8', width: 0.65 });
      }
    }
    for (const x of [-10, 10]) this._path([[x, -15, 0.01], [x, 15, 0.01]], { stroke: '#adc7ef', width: 1.5 });
    this._path([[0, -15, 0.01], [0, 15, 0.01]], { stroke: '#e3b9c6', width: 1 });
    for (const x of [-25.5, 25.5]) this._path([[x, -15, 0.01], [x, 15, 0.01]], { stroke: '#edcdd5', width: 0.8 });
    this._path(circlePoints(0, 0, 4.5), { stroke: '#bfd2ef', width: 0.9 });
    for (const x of [-20, 20]) for (const y of [-6.7, 6.7]) {
      this._path(circlePoints(x, y, 4.1), { stroke: '#eccfd8', width: 0.8 });
      this._dot([x, y, 0.01], 1.8, '#dbacbc');
    }
    this._dot([0, 0, 0.02], 2.2, '#8faee0');
    ctx.restore();

    // The board is deliberately unbranded; no event advertising or source footage.
    this._path(rinkBoundary(0.65), { close: true, stroke: '#ffffff', width: 3.2 });
    this._path(rinkBoundary(0.65), { close: true, stroke: '#b9cce6', width: 0.9 });
    const lower = rinkBoundary(0);
    const upper = rinkBoundary(0.65);
    for (let i = 0; i < lower.length; i += 8) this._path([lower[i], upper[i]], { stroke: '#cedbef', width: 0.8 });
  }

  _drawTrack(start, end, color, width, stride = 4, dashed = false) {
    let segment = [];
    const flush = () => {
      if (segment.length > 1) this._path(segment, { stroke: color, width, dash: dashed ? [3, 5] : null });
      segment = [];
    };
    // Iterate every frame for continuity; downsample only after checking missingness.
    for (let i = Math.max(0, start); i <= Math.min(end, FRAME_COUNT - 1); i++) {
      const sample = SAMPLES[i];
      if (!sample.position) { flush(); continue; }
      const nextIsMissing = i === end || i === FRAME_COUNT - 1 || !SAMPLES[i + 1].position;
      if (!segment.length || i % stride === 0 || nextIsMissing) {
        segment.push([sample.position[0], sample.position[1], 0.035]);
      }
    }
    flush();
  }

  _drawBody(sample) {
    if (!sample.position) return;
    const t = sample.time;
    const velocity = syntheticVelocity(t);
    const heading = Math.atan2(velocity[1], velocity[0]);
    const gait = Math.sin(t * 2.6);
    const bob = Math.sin(t * 5.2) * 0.035;
    const [x, y] = sample.position;
    const rotate = ([forward, sideways, z]) => [
      x + forward * Math.cos(heading) - sideways * Math.sin(heading),
      y + forward * Math.sin(heading) + sideways * Math.cos(heading),
      z,
    ];
    const joints = {
      pelvis: rotate([0, 0, 0.86 + bob]),
      chest: rotate([0.12, 0, 1.30 + bob]),
      neck: rotate([0.16, 0, 1.48 + bob]),
      head: rotate([0.17, 0, 1.66 + bob]),
      leftHip: rotate([0, 0.13, 0.87 + bob]),
      rightHip: rotate([0, -0.13, 0.87 + bob]),
      leftKnee: rotate([0.17 + gait * 0.12, 0.18, 0.45]),
      rightKnee: rotate([-0.12 - gait * 0.14, -0.20, 0.40]),
      leftFoot: rotate([0.12 + gait * 0.26, 0.23, 0.06]),
      rightFoot: rotate([-0.25 - gait * 0.26, -0.27, 0.06]),
      leftShoulder: rotate([0.10, 0.22, 1.33 + bob]),
      rightShoulder: rotate([0.10, -0.22, 1.33 + bob]),
      leftElbow: rotate([0.10 + gait * 0.07, 0.49, 1.16 + bob]),
      rightElbow: rotate([0.14 - gait * 0.07, -0.48, 1.16 + bob]),
      leftHand: rotate([0.20, 0.72, 1.12 + bob]),
      rightHand: rotate([0.17, -0.70, 1.08 + bob]),
    };
    const chains = [
      ['pelvis', 'chest', 'neck', 'head'],
      ['leftFoot', 'leftKnee', 'leftHip', 'pelvis', 'rightHip', 'rightKnee', 'rightFoot'],
      ['leftHand', 'leftElbow', 'leftShoulder', 'chest', 'rightShoulder', 'rightElbow', 'rightHand'],
    ];
    this._path(circlePoints(x, y, 0.65, 0.04), { fill: 'rgba(17, 55, 118, .07)', close: true });
    for (const chain of chains) this._path(chain.map(key => joints[key]), { stroke: '#152b4c', width: this.compact ? 1.6 : 1.9 });
    for (const name of ['pelvis', 'leftKnee', 'rightKnee', 'leftElbow', 'rightElbow']) this._dot(joints[name], 1.4, '#42628d');
    const headBase = this._project(joints.head);
    const headTop = this._project([joints.head[0], joints.head[1], joints.head[2] + 0.15]);
    const headRadius = clamp(Math.hypot(headBase[0] - headTop[0], headBase[1] - headTop[1]) * 0.75, 2, 4.5);
    this._dot(joints.head, headRadius, '#122847');
    for (const foot of ['leftFoot', 'rightFoot']) {
      const p = joints[foot];
      this._path([
        [p[0] - Math.cos(heading) * 0.14, p[1] - Math.sin(heading) * 0.14, 0.025],
        [p[0] + Math.cos(heading) * 0.23, p[1] + Math.sin(heading) * 0.23, 0.025],
      ], { stroke: '#345783', width: 1.1 });
    }
  }

  _drawAxes() {
    const ctx = this.ctx;
    const baseX = this.compact ? 26 : 30;
    const baseY = this.height - (this.compact ? 24 : 32);
    const zero = this._project([0, 0, 0]);
    ctx.save();
    ctx.font = '10px ui-monospace, SFMono-Regular, Consolas, monospace';
    ctx.textAlign = 'center';
    for (const [axis, label, color] of [[[3, 0, 0], 'X', '#3772d4'], [[0, 3, 0], 'Y', '#8091aa'], [[0, 0, 3], 'Z', '#9caac1']]) {
      const p = this._project(axis);
      let dx = p[0] - zero[0], dy = p[1] - zero[1];
      const length = Math.hypot(dx, dy);
      if (length < 1) continue;
      dx = dx / length * 18; dy = dy / length * 18;
      ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.lineTo(baseX + dx, baseY + dy);
      ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = color; ctx.fillText(label, baseX + dx * 1.4, baseY + dy * 1.4 + 3);
    }
    ctx.restore();
  }

  _draw() {
    if (this.disposed || !this.width || !this.height) return;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    const gradient = ctx.createLinearGradient(0, 0, 0, this.height);
    gradient.addColorStop(0, '#f5f9ff');
    gradient.addColorStop(1, '#eaf2fd');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);
    this._project = this._makeProjection();
    this._drawRink();
    const sample = SAMPLES[this.frame];
    if (this.layers.trajectory) this._drawTrack(0, FRAME_COUNT - 1, 'rgba(35, 104, 241, .36)', 1.4, 6);
    if (this.layers.uncertainty) this._drawTrack(Math.max(0, this.frame - 400), this.frame, 'rgba(35, 104, 241, .10)', 9, 3);
    if (this.layers.trail) {
      this._drawTrack(Math.max(0, this.frame - 260), this.frame, 'rgba(35, 104, 241, .11)', 7, 2);
      this._drawTrack(Math.max(0, this.frame - 260), this.frame, '#2466f5', 2.7, 2);
    }
    if (sample.position) {
      const p = sample.position;
      this._dot([p[0], p[1], 0.03], 9, 'rgba(35, 104, 241, .12)');
      this._dot([p[0], p[1], 0.05], 4.3, '#2466f5', '#ffffff', 1.7);
      if (this.layers.body) this._drawBody(sample);
    }
    this._drawAxes();
    if (!this.compact) {
      ctx.save();
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7b8ca5';
      ctx.font = '10px ui-monospace, SFMono-Regular, Consolas, monospace';
      ctx.fillText('SYNTHETIC · 60 × 30 m', this.width - 22, this.height - 22);
      ctx.restore();
    }
    if (!sample.position && this.showStatusBadge) {
      const label = document.documentElement?.lang?.startsWith('en') ? 'Missing interval · No interpolation' : '缺测区间 · 不插值';
      ctx.save();
      ctx.font = '500 12px system-ui, sans-serif';
      const width = ctx.measureText(label).width + 30;
      const x = (this.width - width) / 2;
      const y = 24;
      ctx.fillStyle = 'rgba(255, 246, 246, .98)';
      ctx.strokeStyle = '#efc9cd';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, width, 31, 15.5);
      else ctx.rect(x, y, width, 31);
      ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ad4856';
      ctx.fillText(label, this.width / 2, y + 20);
      ctx.restore();
    }
  }
}

export const SYNTHETIC_VIEWER_METADATA = Object.freeze({
  fps: FPS,
  frameCount: FRAME_COUNT,
  duration: DURATION,
  units: 'm',
  dataKind: 'synthetic',
  coordinateConvention: 'x:length, y:width, z:up; origin:rink centre',
  missingInterval: Object.freeze({ startSeconds: 28, endSecondsExclusive: 31 }),
  knownLimits: 'Procedural trajectory and stick figure; no athlete, biomechanical or measurement claims.',
});
