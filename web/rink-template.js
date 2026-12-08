// Generic, venue-independent competition rink template (metres).
// All outputs are in Three.js scene coordinates: x = rink long axis, z = -y_rink, ice plane at y = 0.
// Matches the replay GLB convention "Metric rink XYZ, Z up. glTF XYZ = (X, Z, -Y)" with the origin at centre ice.

export const DEFAULT_RINK = Object.freeze({ length: 60, width: 30, cornerRadius: 8.5 });

// IIHF 2021+ marking positions (reference only, not venue-measured).
export const IIHF_MARKINGS = Object.freeze({
  goalLineFromEnd: 4.0,
  blueLineFromEnd: 22.86,
  circleRadius: 4.5,
  endFaceoffFromGoalLine: 6.1,
  endFaceoffLateral: 6.71,
  thickLine: 0.30,
  thinLine: 0.05,
});

const finite = (v, lo, hi, fallback) => (Number.isFinite(v) && v >= lo && v <= hi ? v : fallback);

export function resolveRink(manifest) {
  const t = (manifest && manifest.rink_template) || {};
  const length = finite(t.length_m, 50, 62, DEFAULT_RINK.length);
  const width = finite(t.width_m, 24, 32, DEFAULT_RINK.width);
  const cornerRadius = finite(t.corner_radius_m, 4, Math.min(width / 2, 10), Math.min(DEFAULT_RINK.cornerRadius, width / 2));
  return { length, width, cornerRadius };
}

// Closed rounded rectangle (first point not repeated), counter-clockwise in the (x, z) plane.
// Starts on the +x end wall heading toward +z so that arc length increases left-to-right
// when the boards are viewed from inside the rink (keeps board lettering un-mirrored).
export function rinkOutline({ length, width, cornerRadius: r }, segs = 28, inset = 0) {
  const hx = length / 2 - inset;
  const hz = width / 2 - inset;
  const rr = Math.max(0.01, r - inset);
  const cx = hx - rr;
  const cz = hz - rr;
  const pts = [];
  const corners = [
    [cx, cz, 0],
    [-cx, cz, Math.PI / 2],
    [-cx, -cz, Math.PI],
    [cx, -cz, Math.PI * 1.5],
  ];
  for (const [ox, oz, a0] of corners) {
    for (let i = 0; i <= segs; i++) {
      const a = a0 + (i / segs) * (Math.PI / 2);
      pts.push({ x: ox + rr * Math.cos(a), z: oz + rr * Math.sin(a) });
    }
  }
  return pts;
}

// Half-width (|z| extent) of the rink interior at a given x.
export function halfWidthAt({ length, width, cornerRadius: r }, x) {
  const cx = length / 2 - r;
  const ax = Math.abs(x);
  if (ax <= cx) return width / 2;
  const dx = Math.min(r, ax - cx);
  return width / 2 - r + Math.sqrt(Math.max(0, r * r - dx * dx));
}

function circle(cx, cz, radius, segs = 96) {
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push({ x: cx + radius * Math.cos(a), z: cz + radius * Math.sin(a) });
  }
  return pts;
}

function transverse(rink, x, inset = 0.04) {
  const hz = halfWidthAt(rink, x) - inset;
  return [{ x, z: -hz }, { x, z: hz }];
}

// Faint IIHF reference marks: centre line, blue lines, goal lines, centre circle, 4 end-zone circles.
export function referenceMarkings(rink) {
  const m = IIHF_MARKINGS;
  const half = rink.length / 2;
  const goalX = half - m.goalLineFromEnd;
  const blueX = half - m.blueLineFromEnd;
  const faceX = goalX - m.endFaceoffFromGoalLine;
  const out = [
    { kind: 'red', width: m.thickLine, closed: false, pts: transverse(rink, 0) },
    { kind: 'blue', width: m.thickLine, closed: false, pts: transverse(rink, -blueX) },
    { kind: 'blue', width: m.thickLine, closed: false, pts: transverse(rink, blueX) },
    { kind: 'red', width: m.thinLine, closed: false, pts: transverse(rink, -goalX) },
    { kind: 'red', width: m.thinLine, closed: false, pts: transverse(rink, goalX) },
    { kind: 'blue', width: m.thinLine, closed: true, pts: circle(0, 0, m.circleRadius) },
  ];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      out.push({ kind: 'red', width: m.thinLine, closed: true, pts: circle(sx * faceX, sz * m.endFaceoffLateral, m.circleRadius) });
    }
  }
  return out;
}
