/*! Bundles Three.js v0.187.0 (MIT License, Copyright 2010-2026 three.js authors) - see ./three-LICENSE.txt */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { resolveRink, rinkOutline, referenceMarkings } from './rink-template.js';

const vector = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const xyz = new THREE.Vector3();
const glbCache = new Map();
const iceCanvasCache = new Map();
const BRAND_FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';
const BRAND_BLUE = '#367c9d';
const BRAND_NAVY = '#243247';

function isCompactDevice() {
  return (
    typeof window !== 'undefined' &&
    (window.innerWidth <= 680 || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches))
  );
}

const DQS_PARS_GLSL = /* glsl */`
#ifdef USE_SKINNING
vec4 dqsMat3ToQuat(mat3 m) {
  float tr = m[0][0] + m[1][1] + m[2][2];
  vec4 q;
  if (tr > 0.0) {
    float s = sqrt(tr + 1.0) * 2.0;
    q = vec4((m[1][2] - m[2][1]) / s, (m[2][0] - m[0][2]) / s, (m[0][1] - m[1][0]) / s, 0.25 * s);
  } else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) {
    float s = sqrt(max(1e-8, 1.0 + m[0][0] - m[1][1] - m[2][2])) * 2.0;
    q = vec4(0.25 * s, (m[1][0] + m[0][1]) / s, (m[2][0] + m[0][2]) / s, (m[1][2] - m[2][1]) / s);
  } else if (m[1][1] > m[2][2]) {
    float s = sqrt(max(1e-8, 1.0 + m[1][1] - m[0][0] - m[2][2])) * 2.0;
    q = vec4((m[1][0] + m[0][1]) / s, 0.25 * s, (m[2][1] + m[1][2]) / s, (m[2][0] - m[0][2]) / s);
  } else {
    float s = sqrt(max(1e-8, 1.0 + m[2][2] - m[0][0] - m[1][1])) * 2.0;
    q = vec4((m[2][0] + m[0][2]) / s, (m[2][1] + m[1][2]) / s, 0.25 * s, (m[0][1] - m[1][0]) / s);
  }
  return normalize(q);
}

void dqsFromMat4(mat4 m, out vec4 qr, out vec4 qd) {
  qr = dqsMat3ToQuat(mat3(m));
  vec3 t = m[3].xyz;
  qd = 0.5 * vec4(
    t.x * qr.w + t.y * qr.z - t.z * qr.y,
   -t.x * qr.z + t.y * qr.w + t.z * qr.x,
    t.x * qr.y - t.y * qr.x + t.z * qr.w,
   -dot(t, qr.xyz)
  );
}

vec3 dqsRotateVec(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
#endif
`;

const DQS_BASE_GLSL = /* glsl */`
#include <skinbase_vertex>
#ifdef USE_SKINNING
  vec4 qrX, qdX, qrY, qdY, qrZ, qdZ, qrW, qdW;
  dqsFromMat4(boneMatX, qrX, qdX);
  dqsFromMat4(boneMatY, qrY, qdY);
  dqsFromMat4(boneMatZ, qrZ, qdZ);
  dqsFromMat4(boneMatW, qrW, qdW);
  float wY = dot(qrX, qrY) < 0.0 ? -skinWeight.y : skinWeight.y;
  float wZ = dot(qrX, qrZ) < 0.0 ? -skinWeight.z : skinWeight.z;
  float wW = dot(qrX, qrW) < 0.0 ? -skinWeight.w : skinWeight.w;
  vec4 dqsQr = qrX * skinWeight.x + qrY * wY + qrZ * wZ + qrW * wW;
  vec4 dqsQd = qdX * skinWeight.x + qdY * wY + qdZ * wZ + qdW * wW;
  float dqsInvLen = 1.0 / max(length(dqsQr), 1e-6);
  dqsQr *= dqsInvLen;
  dqsQd *= dqsInvLen;
#endif
`;

const DQS_NORMAL_GLSL = /* glsl */`
#ifdef USE_SKINNING
  objectNormal = mat3(bindMatrixInverse) * dqsRotateVec(dqsQr, mat3(bindMatrix) * objectNormal);
  #ifdef USE_TANGENT
    objectTangent = mat3(bindMatrixInverse) * dqsRotateVec(dqsQr, mat3(bindMatrix) * objectTangent);
  #endif
#endif
`;

const DQS_VERTEX_GLSL = /* glsl */`
#ifdef USE_SKINNING
  vec4 skinVertex = bindMatrix * vec4(transformed, 1.0);
  vec3 dqsPos = dqsRotateVec(dqsQr, skinVertex.xyz);
  vec3 dqsTrans = 2.0 * (dqsQr.w * dqsQd.xyz - dqsQd.w * dqsQr.xyz + cross(dqsQr.xyz, dqsQd.xyz));
  transformed = (bindMatrixInverse * vec4(dqsPos + dqsTrans, 1.0)).xyz;
#endif
`;

function applyDualQuaternionSkinning(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <skinning_pars_vertex>', '#include <skinning_pars_vertex>\n' + DQS_PARS_GLSL)
    .replace('#include <skinbase_vertex>', DQS_BASE_GLSL)
    .replace('#include <skinnormal_vertex>', DQS_NORMAL_GLSL)
    .replace('#include <skinning_vertex>', DQS_VERTEX_GLSL);
}

// Night Glide, as in the Double Axel film. Work in the unposed Anny mesh's XY
// plane so the suit follows the skinned surface, including crossed arms and legs.
const SUIT_COLOR_GLSL = /* glsl */`
  vec3 shell = vec3(0.51, 0.655, 0.79);
  vec3 suit = vec3(0.016, 0.065, 0.138);
  vec3 sleeve = vec3(0.047, 0.194, 0.343);
  vec3 trim = vec3(0.07, 0.70, 0.88);
  float x = abs(vSuitXY.x);
  float y = vSuitXY.y;
  float cuff = x - 0.557;
  // Raise the cut outside the neck so the trim never crosses the shoulders.
  float neck = y - 0.422 - 0.032 * smoothstep(0.06, 0.11, x);
  float panel = y - (0.227 + x * 0.51 - 0.066 * smoothstep(0.185, 0.39, x));
  vec3 fabric = mix(suit, sleeve, smoothstep(-0.003, 0.003, panel));
  fabric = mix(fabric, trim, suitBand(panel - 0.012, 0.0045));
  fabric = mix(fabric, trim, suitBand(cuff + 0.010, 0.0035));
  fabric = mix(fabric, shell, smoothstep(-0.002, 0.002, max(cuff, neck)));
  fabric = mix(fabric, trim, suitBand(neck + 0.012, 0.0035));
  fabric = mix(fabric, sleeve, suitBand(y + 0.651, 0.011));
  diffuseColor.rgb = mix(fabric, trim, suitBand(y + 0.672, 0.0045));
`;

function createStudioBodyMaterial(bounds) {
  // Match the reference arm span, crown and ankle distances (metres from
  // the pelvis). glTF supplies these bounds once, before animation starts.
  const scale = vector(1, 1, 1);
  if (bounds && bounds.max.x > bounds.min.x && bounds.max.y > 0 && bounds.min.y < 0) {
    scale.set(1.4423 / (bounds.max.x - bounds.min.x), 0.6533 / bounds.max.y, -0.7679 / bounds.min.y);
  }
  const mat = new THREE.MeshPhysicalMaterial({
    roughness: 0.46,
    metalness: 0.13,
    clearcoat: 0.12,
    clearcoatRoughness: 0.30,
    sheen: 0.23,
    sheenRoughness: 0.44,
    sheenColor: new THREE.Color(0xbce8ff),
    envMapIntensity: 0.78,
  });
  mat.customProgramCacheKey = () => 'rinkspace-night-glide-dqs-v1';
  mat.onBeforeCompile = shader => {
    applyDualQuaternionSkinning(shader);
    shader.uniforms.suitScale = { value: scale };
    shader.vertexShader = 'uniform vec3 suitScale;\nvarying vec2 vSuitXY;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      /* glsl */`
      #include <begin_vertex>
      vSuitXY = position.xy * vec2(suitScale.x, position.y < 0.0 ? suitScale.z : suitScale.y);
      `
    );
    shader.fragmentShader = /* glsl */`
      varying vec2 vSuitXY;
      // Filter narrow stripes to avoid sparkling at rink-wide zoom levels.
      float suitBand(float d, float halfWidth) {
        float pixel = max(0.003, fwidth(d));
        return clamp(0.5 + (halfWidth - abs(d)) / pixel, 0.0, min(1.0, 2.0 * halfWidth / pixel));
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', SUIT_COLOR_GLSL);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */`
      float studioNV = saturate(dot(geometryNormal, geometryViewDir));
      float studioRim = pow(1.0 - studioNV, 2.65);
      float studioUpMask = 0.52 + 0.48 * clamp(geometryNormal.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 studioRimCol = vec3(0.46, 0.90, 1.00) * studioRim * studioUpMask * 0.44;
      float studioWrap = pow(saturate(1.0 - studioNV * 0.72), 1.5) * 0.026;
      outgoingLight += studioRimCol + diffuseColor.rgb * studioWrap;
      #include <opaque_fragment>
      `
    );
  };
  return mat;
}

function createDqsDepthMaterial() {
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depthMat.customProgramCacheKey = () => 'rinkspace-dqs-depth-v1';
  depthMat.onBeforeCompile = shader => {
    applyDualQuaternionSkinning(shader);
  };
  return depthMat;
}

function rememberGlb(key, buffer) {
  if (glbCache.size >= 4) {
    const oldest = glbCache.keys().next().value;
    glbCache.delete(oldest);
  }
  glbCache.set(key, buffer);
}

async function fetchGlbBytes(base, file, signal, onBytes) {
  const url = new URL(file.path, base);
  const key = `${url.href}:${file.sha256 || file.bytes}`;
  if (glbCache.has(key)) {
    const cached = glbCache.get(key);
    onBytes?.(cached.byteLength);
    return cached;
  }
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Replay asset unavailable');
  let buffer;
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const expected = Number(file.bytes) || 0;
    let allocated = expected > 0 ? new Uint8Array(expected) : null;
    const chunks = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (allocated && received + value.byteLength <= allocated.byteLength) {
        allocated.set(value, received);
      } else {
        if (allocated) {
          chunks.push(allocated.subarray(0, received));
          allocated = null;
        }
        chunks.push(value);
      }
      received += value.byteLength;
      onBytes?.(received);
    }
    signal?.throwIfAborted();
    if (allocated) {
      if (received !== expected) throw new Error('Incomplete replay asset');
      buffer = allocated.buffer;
    } else {
      if (expected && received !== expected) throw new Error('Incomplete replay asset');
      const merged = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      buffer = merged.buffer;
    }
  } else {
    buffer = await response.arrayBuffer();
    if (file.bytes && buffer.byteLength !== file.bytes) throw new Error('Incomplete replay asset');
    onBytes?.(buffer.byteLength);
  }
  rememberGlb(key, buffer);
  return buffer;
}

const nextFrame = () =>
  new Promise(resolve => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(resolve) : setTimeout(resolve, 0)));

export async function loadScene(canvas, manifest, base, signal, options = {}) {
  const { onProgress, buffers } = options;
  // The rink is a generic procedural template; the archived venue rink GLB is not downloaded.
  const totalBytes = manifest.replay?.bytes || 0;
  const received = { replay: 0 };
  const reportDownload = () => {
    onProgress?.({ stage: 'download', loaded: Math.min(totalBytes, received.replay), total: totalBytes });
  };

  const getBuffer = async (slot, file, prefetched) => {
    if (prefetched instanceof ArrayBuffer && (!file.bytes || prefetched.byteLength === file.bytes)) {
      const url = new URL(file.path, base);
      rememberGlb(`${url.href}:${file.sha256 || file.bytes}`, prefetched);
      received[slot] = prefetched.byteLength;
      reportDownload();
      return prefetched;
    }
    return fetchGlbBytes(base, file, signal, bytes => {
      received[slot] = bytes;
      reportDownload();
    });
  };

  const motionBytes = await getBuffer('replay', manifest.replay, buffers?.replay);
  signal.throwIfAborted();

  onProgress?.({ stage: 'parse', loaded: totalBytes, total: totalBytes });
  await nextFrame();
  signal.throwIfAborted();

  const motion = await new GLTFLoader().parseAsync(motionBytes.slice(0), '');
  signal.throwIfAborted();
  const extras = motion.parser.json.extras || {};
  const speedAcc = extras.comPlanarSpeed ?? extras.pelvisPlanarSpeed;
  const speed = await motion.parser.getDependency('accessor', speedAcc);
  let comProj = null;
  if (extras.comProjection !== undefined) {
    comProj = (await motion.parser.getDependency('accessor', extras.comProjection)).array;
  }
  signal.throwIfAborted();
  return new ReplayScene(canvas, manifest, motion, speed.array, comProj);
}

function createArenaEnv(renderer) {
  // Night-arena environment: a dark venue box lit by rows of HDR ceiling light banks.
  // Gives chrome blades / ceramic body crisp highlights and the ice a soft broadcast sheen,
  // without the bright grey-white wash of a daylight studio.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x060d16);
  const wallMat = new THREE.MeshBasicMaterial({ color: 0x0d1a29, side: THREE.BackSide });
  env.add(new THREE.Mesh(new THREE.BoxGeometry(64, 24, 44), wallMat));
  // Lit ice below bounces cool light back onto the skater.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(56, 28),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.30, 0.36, 0.42) })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -5;
  env.add(floor);
  // Rows of overhead light banks (HDR > 1 so PMREM keeps real highlights).
  const bankMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 2.0, 2.2), side: THREE.DoubleSide });
  for (const z of [-9, -3, 3, 9]) {
    const bank = new THREE.Mesh(new THREE.PlaneGeometry(30, 1.1), bankMat);
    bank.position.set(0, 10.5, z);
    bank.rotation.x = Math.PI / 2;
    env.add(bank);
  }
  // Faint warm scoreboard / stand glow on one side for blade sparkle variety.
  const sideGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.42, 0.30) })
  );
  sideGlow.position.set(14, 4, 20);
  sideGlow.lookAt(0, 2, 0);
  env.add(sideGlow);
  const coolGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 0.34, 0.50) })
  );
  coolGlow.position.set(-16, 4, -20);
  coolGlow.lookAt(0, 2, 0);
  env.add(coolGlow);
  const tex = pmrem.fromScene(env, 0.04).texture;
  pmrem.dispose();
  env.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  return tex;
}

function getIceCanvases(size) {
  if (iceCanvasCache.has(size)) return iceCanvasCache.get(size);
  // Synthesize synchronized, seamlessly-tiled Albedo + Roughness/Bump maps representing
  // real competition ice: cool layered glacial depth, Zamboni resurfacing passes, and fine carved arcs.
  const scale = size / 1024;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ac = albedoCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rc = roughCanvas.getContext('2d');

  // 1. Competition white ice (white paint beneath the sheet); depth comes from lighting, not albedo.
  ac.fillStyle = '#dde6ee';
  ac.fillRect(0, 0, size, size);
  // Base satin roughness (~0.36 -> rgb 92) so ice has a soft sheen without blinding mirror blobs
  rc.fillStyle = 'rgb(128,128,128)';
  rc.fillRect(0, 0, size, size);

  let seed = 42071;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Helper to wrap strokes/stamps seamlessly across all 9 periodic tile neighbors.
  const wrapOffsets = [
    [0, 0], [-size, 0], [size, 0], [0, -size], [0, size],
    [-size, -size], [size, -size], [-size, size], [size, size],
  ];

  // 2. Organic translucent ice-depth clouds (subtle cool/frosted density mottling)
  const cloudCount = Math.round(85 * (scale < 1 ? 0.65 : 1));
  for (let i = 0; i < cloudCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = (65 + rand() * 175) * scale;
    const cool = rand() > 0.45;
    const col0 = cool ? 'rgba(196, 213, 229, 0.09)' : 'rgba(250, 252, 255, 0.12)';
    const col1 = cool ? 'rgba(196, 213, 229, 0)' : 'rgba(250, 252, 255, 0)';
    const rv = cool ? 84 : 112;
    for (const [ox, oy] of wrapOffsets) {
      const cx = x + ox, cy = y + oy;
      if (cx + r < 0 || cx - r > size || cy + r < 0 || cy - r > size) continue;
      const g = ac.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, col0);
      g.addColorStop(1, col1);
      ac.fillStyle = g;
      ac.beginPath();
      ac.arc(cx, cy, r, 0, Math.PI * 2);
      ac.fill();

      const rg = rc.createRadialGradient(cx, cy, 0, cx, cy, r);
      rg.addColorStop(0, `rgba(${rv},${rv},${rv},0.22)`);
      rg.addColorStop(1, `rgba(${rv},${rv},${rv},0)`);
      rc.fillStyle = rg;
      rc.beginPath();
      rc.arc(cx, cy, r, 0, Math.PI * 2);
      rc.fill();
    }
  }

  // 3. Zamboni resurfacing lanes along rink length (horizontal X axis in UV space)
  const lanes = 4;
  const laneH = size / lanes;
  for (let i = 0; i < lanes; i++) {
    const y0 = i * laneH;
    const grad = ac.createLinearGradient(0, y0, 0, y0 + laneH);
    const bright = i % 2 === 0;
    grad.addColorStop(0.0, 'rgba(198, 212, 226, 0.05)');
    grad.addColorStop(0.08, bright ? 'rgba(248, 251, 254, 0.06)' : 'rgba(216, 227, 238, 0.03)');
    grad.addColorStop(0.5, bright ? 'rgba(252, 253, 255, 0.07)' : 'rgba(212, 224, 236, 0.04)');
    grad.addColorStop(0.92, bright ? 'rgba(248, 251, 254, 0.05)' : 'rgba(216, 227, 238, 0.03)');
    grad.addColorStop(1.0, 'rgba(198, 212, 226, 0.05)');
    ac.fillStyle = grad;
    ac.fillRect(0, y0, size, laneH);

    // Slight satin roughness difference between resurfacing passes
    rc.fillStyle = bright ? 'rgba(78,78,78,0.18)' : 'rgba(116,116,116,0.16)';
    rc.fillRect(0, y0 + 6 * scale, size, laneH - 12 * scale);
    // Faint seam line where Zamboni passes overlap
    rc.fillStyle = 'rgba(138,138,138,0.22)';
    rc.fillRect(0, y0, size, Math.max(1.5, 3 * scale));
  }

  // 4. Fine crisscrossing figure-skating blade carvings & frosted snow-dust arcs
  ac.lineCap = 'round';
  rc.lineCap = 'round';
  const arcCount = Math.round(680 * (scale < 1 ? 0.55 : 1));
  for (let i = 0; i < arcCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = (45 + rand() * 240) * scale;
    const a0 = rand() * Math.PI * 2;
    const span = 0.22 + rand() * 0.95;
    const frosty = rand() > 0.32;
    const w = (frosty ? (0.55 + rand() * 1.15) : (0.7 + rand() * 1.1)) * Math.max(0.75, scale);
    const alphaA = frosty ? (0.14 + rand() * 0.20) : (0.07 + rand() * 0.10);
    const strokeA = frosty ? `rgba(255, 255, 255, ${alphaA.toFixed(3)})` : `rgba(148, 170, 192, ${alphaA.toFixed(3)})`;
    const strokeR = frosty ? 'rgba(196, 196, 196, 0.42)' : 'rgba(150, 150, 150, 0.24)';

    for (const [ox, oy] of wrapOffsets) {
      const cx = x + ox, cy = y + oy;
      if (cx + r < -4 || cx - r > size + 4 || cy + r < -4 || cy - r > size + 4) continue;
      ac.strokeStyle = strokeA;
      ac.lineWidth = w;
      ac.beginPath();
      ac.arc(cx, cy, r, a0, a0 + span);
      ac.stroke();

      rc.strokeStyle = strokeR;
      rc.lineWidth = w + 0.4;
      rc.beginPath();
      rc.arc(cx, cy, r, a0, a0 + span);
      rc.stroke();
    }
  }

  // 5. Subtle circular scuff/spin clusters & fine frosty snow flecks
  const scuffCount = Math.round(42 * (scale < 1 ? 0.6 : 1));
  for (let i = 0; i < scuffCount; i++) {
    const x = rand() * size, y = rand() * size;
    const rad = (14 + rand() * 34) * scale;
    for (let s = 0; s < 5; s++) {
      const a0 = rand() * Math.PI * 2;
      const span = 0.6 + rand() * 1.6;
      const rr = rad * (0.65 + rand() * 0.45);
      for (const [ox, oy] of wrapOffsets) {
        const cx = x + ox, cy = y + oy;
        if (cx + rr < 0 || cx - rr > size || cy + rr < 0 || cy - rr > size) continue;
        ac.strokeStyle = 'rgba(176, 194, 212, 0.14)';
        ac.lineWidth = 0.85 * Math.max(0.8, scale);
        ac.beginPath();
        ac.arc(cx, cy, rr, a0, a0 + span);
        ac.stroke();

        rc.strokeStyle = 'rgba(188, 188, 188, 0.34)';
        rc.lineWidth = 1.2 * Math.max(0.8, scale);
        rc.beginPath();
        rc.arc(cx, cy, rr, a0, a0 + span);
        rc.stroke();
      }
    }
  }

  const pair = { albedoCanvas, roughCanvas };
  iceCanvasCache.set(size, pair);
  return pair;
}

function createIceTextureSet() {
  const compact = isCompactDevice();
  const { albedoCanvas, roughCanvas } = getIceCanvases(compact ? 512 : 1024);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  // ShapeGeometry UVs are in metres -> 0.11 repeats/m puts each tile across ~9.1 m of ice.
  albedoMap.repeat.set(0.11, 0.11);
  albedoMap.anisotropy = compact ? 4 : 8;

  const roughMap = new THREE.CanvasTexture(roughCanvas);
  roughMap.wrapS = THREE.RepeatWrapping;
  roughMap.wrapT = THREE.RepeatWrapping;
  roughMap.repeat.set(0.11, 0.11);
  roughMap.anisotropy = compact ? 4 : 8;

  return { albedoMap, roughMap };
}

// Centre-ice watermark: borderless "RinkSpace" wordmark frozen beneath the sheet.
// "Rink" light + "Space" semibold in two close blues; the i's tittle becomes a small cyan
// tracking dot (the point a skater leaves on the ice) - the only accent.
function createCenterLogoTexture(width) {
  const height = width / 4;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  const s = width / 2048;
  // Soft edges so the letters read as paint under the ice rather than a printed sticker.
  g.filter = `blur(${(2.2 * s).toFixed(2)}px)`;
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';

  const light = px => `300 ${px}px ${BRAND_FONT}`;
  const bold = px => `600 ${px}px ${BRAND_FONT}`;
  const tracking = 0.012;
  const measureRun = (text, font, px) => {
    g.font = font(px);
    return [...text].reduce((w, ch) => w + g.measureText(ch).width, 0) + tracking * px * (text.length - 1);
  };
  const drawRun = (text, font, px, x, y) => {
    g.font = font(px);
    for (const ch of text) {
      g.fillText(ch, x, y);
      x += g.measureText(ch).width + tracking * px;
    }
    return x;
  };

  // Fit the wordmark to ~88% of the canvas width.
  let px = 390 * s;
  const rinkText = 'R\u0131nk'; // dotless i; the tittle is drawn as the accent dot
  const total = measureRun(rinkText, light, px) + tracking * px + measureRun('Space', bold, px);
  px *= (1800 * s) / total;
  const rinkW = measureRun(rinkText, light, px);
  const spaceW = measureRun('Space', bold, px);
  const fullW = rinkW + tracking * px + spaceW;

  g.font = bold(px);
  const capH = g.measureText('S').actualBoundingBoxAscent || px * 0.72;
  const baseY = height / 2 + capH / 2;
  const x0 = (width - fullW) / 2;

  g.fillStyle = '#7aa2bb';
  drawRun(rinkText, light, px, x0, baseY);
  g.fillStyle = '#3d7696';
  drawRun('Space', bold, px, x0 + rinkW + tracking * px, baseY);

  // Accent tittle over the dotless i.
  g.font = light(px);
  const wR = g.measureText('R').width + tracking * px;
  const wI = g.measureText('\u0131').width;
  const xH = g.measureText('\u0131').actualBoundingBoxAscent || px * 0.53;
  const dotR = px * 0.066;
  g.fillStyle = '#2fb3d9';
  g.beginPath();
  g.arc(x0 + wR + wI / 2, baseY - xH - px * 0.12 - dotR, dotR, 0, Math.PI * 2);
  g.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Dasher-board livery tile: deep navy panel with a pale repeating wordmark.
function createBoardLiveryTexture() {
  const w = 2048, h = 168;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#16324d');
  bg.addColorStop(0.55, '#102a43');
  bg.addColorStop(1, '#0c2238');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(120, 200, 235, 0.22)';
  g.fillRect(0, 0, w, 3);
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  const px = 72;
  g.font = `650 ${px}px ${BRAND_FONT}`;
  const parts = [
    ['Rink', 'rgba(126, 206, 238, 0.62)'],
    ['Science ', 'rgba(214, 232, 244, 0.46)'],
    ['Lab', 'rgba(214, 232, 244, 0.46)'],
  ];
  g.font = `650 ${px}px ${BRAND_FONT}`;
  const word = parts.map(([t]) => g.measureText(t).width).reduce((a, b) => a + b, 0);
  g.font = `italic 400 ${px * 0.62}px ${BRAND_FONT}`;
  const motto = '  \u00B7  Scientia in Glacie';
  const mottoW = g.measureText(motto).width;
  let x = (w - word - mottoW) / 2;
  const y = h / 2 + 4;
  g.font = `650 ${px}px ${BRAND_FONT}`;
  for (const [t, c] of parts) {
    g.fillStyle = c;
    g.fillText(t, x, y);
    x += g.measureText(t).width;
  }
  g.font = `italic 400 ${px * 0.62}px ${BRAND_FONT}`;
  g.fillStyle = 'rgba(170, 210, 232, 0.40)';
  g.fillText(motto, x, y + 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  return tex;
}

function createGlowSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRibbonGeometry(points, width, yOffset, closed = false) {
  const n = points.length;
  if (n < 2) return null;
  const count = closed ? n + 1 : n;
  const positions = new Float32Array(count * 2 * 3);
  const normals = new Float32Array(count * 2 * 3);
  const indices = [];
  const half = width * 0.5;
  const getPt = i => points[i % n];
  for (let i = 0; i < count; i++) {
    const p = getPt(i);
    const prev = i === 0 ? (closed ? getPt(n - 1) : p) : getPt(i - 1);
    const next = i === count - 1 ? (closed ? getPt(1) : p) : getPt(i + 1);
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const nx = -tz * half;
    const nz = tx * half;
    const base = i * 6;
    positions[base] = p.x + nx;
    positions[base + 1] = yOffset;
    positions[base + 2] = p.z + nz;
    positions[base + 3] = p.x - nx;
    positions[base + 4] = yOffset;
    positions[base + 5] = p.z - nz;
    normals[base + 1] = 1;
    normals[base + 4] = 1;
    if (i < count - 1) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setIndex(indices);
  return geom;
}

function mergeGeometries(list) {
  if (!list.length) return null;
  let totalVerts = 0, totalIdx = 0;
  for (const g of list) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const idx = new (totalVerts > 65535 ? Uint32Array : Uint16Array)(totalIdx);
  let vOff = 0, iOff = 0;
  for (const g of list) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    pos.set(p, vOff * 3);
    norm.set(n, vOff * 3);
    if (g.index) {
      const gi = g.index.array;
      for (let i = 0; i < gi.length; i++) idx[iOff + i] = gi[i] + vOff;
      iOff += gi.length;
    } else {
      for (let i = 0; i < g.attributes.position.count; i++) idx[iOff + i] = vOff + i;
      iOff += g.attributes.position.count;
    }
    vOff += g.attributes.position.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

function buildWallBand(loop, y0, y1, offset = 0, uvTile = 0) {
  const n = loop.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p = loop[i];
    const prev = loop[(i - 1 + n) % n];
    const next = loop[(i + 1) % n];
    const tx = next.x - prev.x, tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    let ox = -tz / len, oz = tx / len;
    if (ox * p.x + oz * p.z < 0) { ox = -ox; oz = -oz; }
    pts.push({ x: p.x + ox * offset, z: p.z + oz * offset, ox, oz });
  }
  const positions = new Float32Array((n + 1) * 2 * 3);
  const normals = new Float32Array((n + 1) * 2 * 3);
  const uvs = uvTile > 0 ? new Float32Array((n + 1) * 2 * 2) : null;
  let perimeter = 0;
  if (uvs) {
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      perimeter += Math.hypot(b.x - a.x, b.z - a.z);
    }
  }
  // Snap tile length so the lettering repeats seamlessly around the closed loop.
  const tile = uvs ? perimeter / Math.max(1, Math.round(perimeter / uvTile)) : 1;
  const indices = [];
  let run = 0;
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n];
    if (i > 0) {
      const q = pts[i - 1];
      run += Math.hypot(p.x - q.x, p.z - q.z);
    }
    const base = i * 6;
    positions[base] = p.x; positions[base + 1] = y0; positions[base + 2] = p.z;
    positions[base + 3] = p.x; positions[base + 4] = y1; positions[base + 5] = p.z;
    normals[base] = -p.ox; normals[base + 1] = 0; normals[base + 2] = -p.oz;
    normals[base + 3] = -p.ox; normals[base + 4] = 0; normals[base + 5] = -p.oz;
    if (uvs) {
      const u = run / tile;
      uvs[i * 4] = u; uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1;
    }
    if (i < n) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (uvs) g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

function buildCapRing(loop, y, innerOffset, outerOffset) {
  const n = loop.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const normals = new Float32Array((n + 1) * 2 * 3);
  const indices = [];
  for (let i = 0; i <= n; i++) {
    const p = loop[i % n];
    const prev = loop[(i - 1 + n) % n];
    const next = loop[(i + 1) % n];
    const tx = next.x - prev.x, tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    let ox = -tz / len, oz = tx / len;
    if (ox * p.x + oz * p.z < 0) { ox = -ox; oz = -oz; }
    const base = i * 6;
    positions[base] = p.x + ox * innerOffset; positions[base + 1] = y; positions[base + 2] = p.z + oz * innerOffset;
    positions[base + 3] = p.x + ox * outerOffset; positions[base + 4] = y; positions[base + 5] = p.z + oz * outerOffset;
    normals[base + 1] = 1;
    normals[base + 4] = 1;
    if (i < n) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.setIndex(indices);
  return g;
}

function speedColor(mps, out) {
  // Harmonized with the top-left km/h HUD:
  // 0..8 km/h cool slate-blue -> 16 km/h vivid teal -> 23 km/h warm amber -> 30+ km/h coral orange
  const kmh = Math.max(0, mps * 3.6);
  const stops = [
    [0,  0.24, 0.56, 0.78],
    [10, 0.10, 0.64, 0.70],
    [19, 0.85, 0.62, 0.14],
    [28, 0.90, 0.34, 0.18],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [k0, r0, g0, b0] = stops[i];
    const [k1, r1, g1, b1] = stops[i + 1];
    if (kmh <= k1 || i === stops.length - 2) {
      const t = Math.min(1, Math.max(0, (kmh - k0) / (k1 - k0)));
      out.setRGB(r0 + (r1 - r0) * t, g0 + (g1 - g0) * t, b0 + (b1 - b0) * t);
      return out;
    }
  }
  return out;
}

function boxSmooth1D(src, halfWin) {
  const n = src.length;
  if (halfWin <= 0 || n <= 1) return Float64Array.from(src);
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + src[i];
  const out = new Float64Array(n);
  const width = 2 * halfWin + 1;
  const first = src[0];
  const last = src[n - 1];
  for (let i = 0; i < n; i++) {
    const lo = i - halfWin;
    const hi = i + halfWin;
    const leftPad = lo < 0 ? -lo : 0;
    const rightPad = hi >= n ? hi - n + 1 : 0;
    const sum =
      prefix[Math.min(n, hi + 1)] -
      prefix[Math.max(0, lo)] +
      leftPad * first +
      rightPad * last;
    out[i] = sum / width;
  }
  return out;
}

function iteratedBox1D(src, halfWin, passes = 4) {
  let cur = Float64Array.from(src);
  for (let p = 0; p < passes; p++) cur = boxSmooth1D(cur, halfWin);
  return cur;
}

/**
 * Precompute a zero-phase stabilized 3D camera anchor for every frame.
 * - Tracks COM ice projection (XZ) + smoothed pelvis height (Y) instead of raw pelvis,
 *   removing spin eccentricity and single-frame jumps with zero lag during fast glides.
 * - Detects stationary / small-amplitude high-frequency oscillation spans (e.g. spins,
 *   opening/closing poses, local jitter) and locks the anchor completely fixed at the
 *   span center, blending into and out of each lock with a C2 cubic B-spline kernel.
 */
function computeFollowAnchors(comPoints, rootValues, fps, isValid) {
  const n = comPoints.length;
  const out = new Float32Array(n * 3);
  if (!n) return out;

  const hasRootY = Boolean(rootValues && rootValues.length >= n * 3);
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const zs = new Float64Array(n);
  const validMask = new Uint8Array(n);
  let firstValid = -1;

  for (let i = 0; i < n; i++) {
    const x = comPoints[i].x;
    const y = hasRootY ? rootValues[i * 3 + 2] : 0.85;
    const z = comPoints[i].z;
    const ok = (!isValid || isValid(i)) && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z);
    if (ok) {
      xs[i] = x;
      ys[i] = y;
      zs[i] = z;
      validMask[i] = 1;
      if (firstValid < 0) firstValid = i;
    }
  }

  // Fill any invalid/missing frames from nearest valid neighbors so dummy frames never pull the camera.
  if (firstValid >= 0) {
    for (let i = 0; i < firstValid; i++) {
      xs[i] = xs[firstValid];
      ys[i] = ys[firstValid];
      zs[i] = zs[firstValid];
    }
    let lastValid = firstValid;
    for (let i = firstValid + 1; i < n; i++) {
      if (validMask[i]) {
        if (i - lastValid > 1) {
          const span = i - lastValid;
          for (let k = lastValid + 1; k < i; k++) {
            const t = (k - lastValid) / span;
            xs[k] = xs[lastValid] + (xs[i] - xs[lastValid]) * t;
            ys[k] = ys[lastValid] + (ys[i] - ys[lastValid]) * t;
            zs[k] = zs[lastValid] + (zs[i] - zs[lastValid]) * t;
          }
        }
        lastValid = i;
      }
    }
    for (let i = lastValid + 1; i < n; i++) {
      xs[i] = xs[lastValid];
      ys[i] = ys[lastValid];
      zs[i] = zs[lastValid];
    }
  }

  if (n < 4 || !Number.isFinite(fps) || fps <= 0) {
    for (let i = 0; i < n; i++) {
      out[i * 3] = xs[i];
      out[i * 3 + 1] = ys[i];
      out[i * 3 + 2] = zs[i];
    }
    return out;
  }

  const passes = 4;
  // 1. Base zero-phase smooth: removes >= 2 Hz spin circles & frame glitches with zero lag on glides.
  const baseHalf = Math.max(1, Math.round(0.11 * fps));
  const yHalf = Math.max(1, Math.round(0.16 * fps));
  const sx = iteratedBox1D(xs, baseHalf, passes);
  const sy = iteratedBox1D(ys, yHalf, passes);
  const sz = iteratedBox1D(zs, baseHalf, passes);

  // 2. Macro zero-phase smooth: removes 1-5 Hz orbital sway to measure true translational speed.
  const macroHalf = Math.max(1, Math.round(0.28 * fps));
  const mx = iteratedBox1D(xs, macroHalf, passes);
  const mz = iteratedBox1D(zs, macroHalf, passes);
  const vMacro = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const i0 = Math.max(0, i - 1);
    const i1 = Math.min(n - 1, i + 1);
    const dt = Math.max(1, i1 - i0) / fps;
    vMacro[i] = Math.hypot(mx[i1] - mx[i0], mz[i1] - mz[i0]) / dt;
  }

  // 3. Detect stationary / small-area oscillation clusters and lock them to a fixed center.
  const lockSpeed = 0.50;
  const unlockSpeed = 0.72;
  const maxRad = 0.48;
  const minLen = Math.max(2, Math.round(0.65 * fps));
  const segments = [];
  let i = 0;
  while (i < n) {
    if (vMacro[i] > lockSpeed) {
      i++;
      continue;
    }
    let minX = sx[i], maxX = sx[i];
    let minZ = sz[i], maxZ = sz[i];
    let sumX = sx[i], sumY = sy[i], sumZ = sz[i];
    let count = 1;
    let j = i + 1;
    while (j < n && vMacro[j] <= unlockSpeed) {
      const nMinX = Math.min(minX, sx[j]);
      const nMaxX = Math.max(maxX, sx[j]);
      const nMinZ = Math.min(minZ, sz[j]);
      const nMaxZ = Math.max(maxZ, sz[j]);
      if (nMaxX - nMinX > 2 * maxRad || nMaxZ - nMinZ > 2 * maxRad) break;
      const halfDiag = 0.5 * Math.hypot(nMaxX - nMinX, nMaxZ - nMinZ);
      if (halfDiag > maxRad) {
        const midX = 0.5 * (nMinX + nMaxX);
        const midZ = 0.5 * (nMinZ + nMaxZ);
        let exactR = 0;
        for (let k = i; k <= j; k++) {
          const r = Math.hypot(sx[k] - midX, sz[k] - midZ);
          if (r > exactR) exactR = r;
        }
        if (exactR > maxRad) break;
      }
      minX = nMinX; maxX = nMaxX;
      minZ = nMinZ; maxZ = nMaxZ;
      sumX += sx[j]; sumY += sy[j]; sumZ += sz[j];
      count++;
      j++;
    }
    if (count >= minLen) {
      const meanX = sumX / count;
      const meanZ = sumZ / count;
      let rMean = 0;
      for (let k = i; k < j; k++) {
        const r = Math.hypot(sx[k] - meanX, sz[k] - meanZ);
        if (r > rMean) rMean = r;
      }
      const cx = rMean <= maxRad ? meanX : 0.5 * (minX + maxX);
      const cz = rMean <= maxRad ? meanZ : 0.5 * (minZ + maxZ);
      const cy = sumY / count;
      segments.push([i, j - 1, cx, cy, cz]);
      i = j;
    } else {
      i += Math.max(1, count >> 1);
    }
  }

  const ux = Float64Array.from(sx);
  const uy = Float64Array.from(sy);
  const uz = Float64Array.from(sz);
  for (const [a, b, cx, cy, cz] of segments) {
    for (let f = a; f <= b; f++) {
      ux[f] = cx;
      uy[f] = cy;
      uz[f] = cz;
    }
  }

  // 4. Final finite-support C2 convolution: silky transitions at lock boundaries while
  // keeping interior locked frames strictly motionless.
  const finalHalf = Math.max(1, Math.round(0.11 * fps));
  const ax = iteratedBox1D(ux, finalHalf, passes);
  const ay = iteratedBox1D(uy, finalHalf, passes);
  const az = iteratedBox1D(uz, finalHalf, passes);

  // Snap strictly-interior locked cores to eliminate floating-point rounding drift.
  const totalHalf = finalHalf * passes;
  for (const [a, b, cx, cy, cz] of segments) {
    const coreStart = a === 0 ? 0 : a + totalHalf;
    const coreEnd = b === n - 1 ? n - 1 : b - totalHalf;
    for (let f = coreStart; f <= coreEnd; f++) {
      ax[f] = cx;
      ay[f] = cy;
      az[f] = cz;
    }
  }

  for (let f = 0; f < n; f++) {
    out[f * 3] = ax[f];
    out[f * 3 + 1] = ay[f];
    out[f * 3 + 2] = az[f];
  }
  return out;
}

class ReplayScene {
  constructor(canvas, manifest, motion, speed, comProj) {
    this.canvas = canvas;
    this.manifest = manifest;
    this.speed = speed;
    this.rink = resolveRink(manifest);
    this.scene = new THREE.Scene();
    // Night-arena atmosphere: deep navy venue, the lit ice sheet is the stage.
    this.scene.background = new THREE.Color(0x070f19);
    this.scene.fog = new THREE.Fog(0x08121d, 48, 135);

    this.model = motion.scene;
    this.bodyPieces = [];
    this.hasNativeBlades = Boolean(
      motion.scene.getObjectByName('blade_mesh_0') || motion.scene.getObjectByName('blade_mesh_1')
    );
    const context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    let studioBodyMat;
    const dqsDepthMat = context ? createDqsDepthMaterial() : null;
    const bootUpperMat = context
      ? new THREE.MeshPhysicalMaterial({
          color: 0xdce5ee,
          roughness: 0.32,
          metalness: 0.06,
          clearcoat: 0.42,
          clearcoatRoughness: 0.28,
          envMapIntensity: 1.1,
        })
      : null;
    const bootSoleMat = context
      ? new THREE.MeshStandardMaterial({ color: 0x1c2430, roughness: 0.48, metalness: 0.12 })
      : null;
    const bladeChromeMat = context
      ? new THREE.MeshPhysicalMaterial({
          color: 0xe4eef6,
          roughness: 0.09,
          metalness: 0.96,
          clearcoat: 0.5,
          envMapIntensity: 1.55,
        })
      : null;

    this.model.traverse(obj => {
      if (obj.name.startsWith('body_')) this.bodyPieces.push(obj);
      if (obj.isSkinnedMesh) {
        obj.frustumCulled = false;
        if (context && obj.name.startsWith('body_')) {
          studioBodyMat ??= createStudioBodyMaterial(obj.geometry.boundingBox);
          obj.material?.dispose?.();
          obj.material = studioBodyMat;
          obj.customDepthMaterial = dqsDepthMat;
        }
      }
      if (obj.isMesh) {
        if (this.hasNativeBlades && (obj.name === 'steel_0' || obj.name === 'steel_1')) {
          obj.visible = false;
          obj.castShadow = false;
        } else {
          obj.castShadow = true;
          obj.receiveShadow = true;
          if (bootUpperMat && obj.name.startsWith('boot_upper_')) {
            obj.material?.dispose?.();
            obj.material = bootUpperMat;
          } else if (bootSoleMat && obj.name.startsWith('boot_sole_')) {
            obj.material?.dispose?.();
            obj.material = bootSoleMat;
          } else if (bladeChromeMat && obj.name.startsWith('blade_mesh_')) {
            obj.material?.dispose?.();
            obj.material = bladeChromeMat;
          }
        }
      }
    });
    this.scene.add(this.model);

    this.camera = new THREE.PerspectiveCamera(35, 1, 0.04, 260);
    if (context) {
      this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.0;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.envTexture = createArenaEnv(this.renderer);
      this.scene.environment = this.envTexture;
    } else {
      this.ctx = canvas.getContext('2d');
      if (!this.ctx) throw new Error('No drawing context available');
    }

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.minDistance = 0.75;
    this.controls.maxDistance = 125;
    this.controls.maxPolarAngle = Math.PI * 0.492;
    this.controls.addEventListener('change', () => {
      this.draw();
      this.onViewChange?.();
    });
    this.controls.addEventListener('start', () => {
      this.viewAnim = null;
      cancelAnimationFrame(this.dampRaf);
    });
    this.dampRaf = 0;
    this.controls.addEventListener('end', () => {
      cancelAnimationFrame(this.dampRaf);
      let left = 28;
      const step = () => {
        if (!this.renderer || left-- <= 0) return;
        if (this.controls.update()) {
          this.draw();
          this.dampRaf = requestAnimationFrame(step);
        }
      };
      this.dampRaf = requestAnimationFrame(step);
    });

    // Night-arena lighting: a soft overhead spotlight follows the skater (light pool + grounded shadow),
    // a gentle venue wash keeps the whole sheet readable, and a cool rim light separates the body
    // from the dark background.
    const compact = isCompactDevice();
    this.poolLight = new THREE.SpotLight(0xf6f9ff, 1.9, 0, 0.34, 1, 0);
    this.poolOffset = vector(5.6, 13.6, 6.3);
    this.poolLight.position.copy(this.poolOffset);
    this.poolLight.castShadow = true;
    const shadowRes = compact ? 1024 : 2048;
    this.poolLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.poolLight.shadow.camera.near = 4;
    this.poolLight.shadow.camera.far = 34;
    this.poolLight.shadow.focus = 0.42;
    this.poolLight.shadow.bias = -0.00035;
    this.poolLight.shadow.normalBias = 0.014;
    this.poolLight.shadow.radius = 2.2;
    this.scene.add(this.poolLight, this.poolLight.target);

    this.arenaWash = new THREE.DirectionalLight(0xe4edff, 0.3);
    this.arenaWash.position.set(-3, 20, 7);
    const rim = new THREE.DirectionalLight(0x6fd0ff, 1.5);
    rim.position.set(-9.5, 7.2, -10.5);
    const sideFill = new THREE.DirectionalLight(0xffe2c8, 0.32);
    sideFill.position.set(-6.0, 3.8, 7.5);
    this.hemi = new THREE.HemisphereLight(0x9fb8d6, 0x0a1420, 0.32);
    this.scene.add(this.arenaWash, rim, sideFill, this.hemi);

    this.joints = manifest.joints.map(name => motion.scene.getObjectByName(name));
    this.shoes = ['left_skate', 'right_skate'].map(name => motion.scene.getObjectByName(name));
    const clip = motion.animations[0];
    this.mixer = new THREE.AnimationMixer(motion.scene);
    this.action = this.mixer.clipAction(clip);
    this.action.setLoop(THREE.LoopOnce, 1);
    this.action.clampWhenFinished = true;
    this.action.play();

    const rootTrack = clip.tracks.find(t => t.name === 'pelvis.position');
    this.times = rootTrack.times;
    // Prefer model COM ice projection (comProjection); fall back to pelvis only for legacy files.
    const trailSource = comProj && comProj.length === rootTrack.values.length ? comProj : rootTrack.values;
    this.comPoints = [];
    for (let i = 0; i < trailSource.length; i += 3) {
      this.comPoints.push(vector(trailSource[i], 0, -trailSource[i + 1]));
    }
    const fps =
      Number(this.manifest?.clock?.fps) ||
      (this.times.length > 1 ? Math.round(1 / Math.max(1e-3, this.times[1] - this.times[0])) : 50);
    this.followAnchors = computeFollowAnchors(this.comPoints, rootTrack.values, fps, f => this.isFrameValid(f));

    this.buildContinuousTrails();
    this.buildSkeletonOverlay();
    this.buildArena(this.rink);
    this.setupPostProcessing();

    this.layers = { body: true, shoes: true, skeleton: false, trail: true, trailMode: 'full', markings: false };
    this.target = vector();
    this.cameraAnchor = vector();
    this.frame = 0;
    this.view = 'follow';
    this.viewAnim = null;
    this.setFrame(0, false);
    this.setView('follow', false);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
  }

  buildContinuousTrails() {
    // 1. Full completed COM ice path (0 -> current frame, never broken at shot cuts).
    const fullGeom = buildRibbonGeometry(this.comPoints, 0.095, 0.006, false);
    this.fullTrail = new THREE.Mesh(
      fullGeom,
      new THREE.MeshBasicMaterial({
        color: 0x1a6f86,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.fullTrail.renderOrder = 2;
    this.fullTrail.frustumCulled = false;
    this.scene.add(this.fullTrail);

    // 1b. Faint preview of the whole programme route, so the rink view tells the story
    // before playback starts. Own geometry: fullTrail's draw range must not clip it.
    this.ghostTrail = new THREE.Mesh(
      fullGeom.clone(),
      new THREE.MeshBasicMaterial({
        color: 0x5d8fa8,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.ghostTrail.renderOrder = 1;
    this.ghostTrail.frustumCulled = false;
    this.scene.add(this.ghostTrail);

    // 2. Dynamic recent speed-colored tapered COM ribbon (continuous across shot cuts).
    this.tailFrames = Math.round(4.5 * this.manifest.clock.fps);
    const maxPts = this.tailFrames + 1;
    const pos = new Float32Array(maxPts * 2 * 3);
    const col = new Float32Array(maxPts * 2 * 3);
    const idx = [];
    for (let i = 0; i < maxPts - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const tailGeom = new THREE.BufferGeometry();
    tailGeom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    tailGeom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    tailGeom.setIndex(idx);
    this.recentTrail = new THREE.Mesh(
      tailGeom,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.recentTrail.renderOrder = 3;
    this.recentTrail.frustumCulled = false;
    this.scene.add(this.recentTrail);
    this._tmpColor = new THREE.Color();
  }

  updateTrails(frame) {
    const mode = this.layers.trailMode ?? (this.layers.trail ? 'full' : 'off');
    const valid = this.isFrameValid(frame);
    this.ghostTrail.visible = mode === 'full';
    this.fullTrail.visible = valid && mode === 'full' && frame > 0;
    this.recentTrail.visible = valid && (mode === 'full' || mode === 'recent') && frame > 0;
    if (this.fullTrail.visible) {
      this.fullTrail.geometry.setDrawRange(0, frame * 6);
    }
    if (!this.recentTrail.visible) return;
    const start = Math.max(0, frame - this.tailFrames);
    const count = frame - start + 1;
    const pos = this.recentTrail.geometry.attributes.position.array;
    const col = this.recentTrail.geometry.attributes.color.array;
    const c = this._tmpColor;
    // Blend tail softly into the white competition ice.
    const iceTint = { r: 0.80, g: 0.86, b: 0.91 };
    for (let k = 0; k < count; k++) {
      const fi = start + k;
      const p = this.comPoints[fi];
      const prev = this.comPoints[Math.max(0, fi - 1)];
      const next = this.comPoints[Math.min(this.comPoints.length - 1, fi + 1)];
      let tx = next.x - prev.x, tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len; tz /= len;
      const t = count > 1 ? k / (count - 1) : 1;
      const half = 0.018 + 0.064 * Math.pow(t, 0.7);
      const nx = -tz * half, nz = tx * half;
      const base = k * 6;
      pos[base] = p.x + nx; pos[base + 1] = 0.010; pos[base + 2] = p.z + nz;
      pos[base + 3] = p.x - nx; pos[base + 4] = 0.010; pos[base + 5] = p.z - nz;
      speedColor(this.speed[fi] || 0, c);
      const fade = Math.pow(t, 0.62);
      const r = iceTint.r + (c.r - iceTint.r) * fade;
      const g = iceTint.g + (c.g - iceTint.g) * fade;
      const b = iceTint.b + (c.b - iceTint.b) * fade;
      col[base] = r; col[base + 1] = g; col[base + 2] = b;
      col[base + 3] = r; col[base + 4] = g; col[base + 5] = b;
    }
    this.recentTrail.geometry.attributes.position.needsUpdate = true;
    this.recentTrail.geometry.attributes.color.needsUpdate = true;
    this.recentTrail.geometry.setDrawRange(0, Math.max(0, count - 1) * 6);
  }

  buildSkeletonOverlay() {
    const positions = new Float32Array((this.joints.length - 1) * 6);
    this.bones = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xe68a1e, depthTest: false })
    );
    this.bones.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.bones.frustumCulled = false;
    this.bones.renderOrder = 6;
    this.scene.add(this.bones);
  }

  buildArena(rink) {
    this.arenaGroup = new THREE.Group();
    const compact = isCompactDevice();
    // Closed rounded-rectangle board line from the generic template (first point not repeated).
    const loop = rinkOutline(rink, compact ? 18 : 28).map(p => vector(p.x, 0, p.z));
    this.rinkLoop = loop;
    this.rinkLines = [[...loop, loop[0].clone()]];

    // Dark venue floor so the lit sheet reads as the stage.
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 220),
      new THREE.MeshStandardMaterial({ color: 0x0b1520, roughness: 0.94, metalness: 0.0 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.04;
    apron.receiveShadow = true;
    this.arenaGroup.add(apron);

    // Clean competition-white ice sheet.
    this.iceTextures = createIceTextureSet();
    const outline = new THREE.Shape(loop.map(p => new THREE.Vector2(p.x, -p.z)));
    const iceMat = this.renderer
      ? new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: this.iceTextures.albedoMap,
          roughness: 1.0,
          roughnessMap: this.iceTextures.roughMap,
          metalness: 0.0,
          specularIntensity: 0.45,
          clearcoat: 0.16,
          clearcoatRoughness: 0.5,
          envMapIntensity: 0.32,
          bumpMap: this.iceTextures.roughMap,
          bumpScale: 0.009,
        })
      : new THREE.MeshBasicMaterial({ color: 0xe8eff5 });
    const ice = new THREE.Mesh(new THREE.ShapeGeometry(outline, compact ? 6 : 12), iceMat);
    ice.rotation.x = -Math.PI / 2;
    ice.position.y = -0.002;
    ice.receiveShadow = true;
    this.arenaGroup.add(ice);

    // Centre-ice "RinkSpace" watermark, frozen beneath the sheet (no frame; shadows fall across it).
    this.logoTexture = createCenterLogoTexture(compact ? 1024 : 2048);
    const logoW = 17;
    const logo = new THREE.Mesh(
      new THREE.PlaneGeometry(logoW, logoW / 4),
      new THREE.MeshPhysicalMaterial({
        map: this.logoTexture,
        transparent: true,
        opacity: 0.4,
        roughness: 0.5,
        metalness: 0,
        specularIntensity: 0.45,
        clearcoat: 0.16,
        clearcoatRoughness: 0.5,
        envMapIntensity: 0.32,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    logo.rotation.x = -Math.PI / 2;
    logo.position.y = 0.0008;
    logo.receiveShadow = true;
    logo.renderOrder = 1;
    this.arenaGroup.add(logo);

    // Optional faint IIHF reference markings (toggle: layers.markings, default off).
    this.markingsGroup = new THREE.Group();
    this.markingsGroup.visible = false;
    this.markingLines = [];
    const markColors = { red: 0xc0505a, blue: 0x2d6aaf };
    const byStyle = new Map();
    for (const m of referenceMarkings(rink)) {
      const pts = m.pts.map(p => vector(p.x, 0, p.z));
      this.markingLines.push(m.closed ? [...pts, pts[0].clone()] : pts);
      const key = `${m.kind}:${m.width}`;
      if (!byStyle.has(key)) byStyle.set(key, { color: markColors[m.kind], width: m.width, items: [] });
      byStyle.get(key).items.push({ pts, closed: m.closed });
    }
    let markY = 0.0012;
    for (const style of byStyle.values()) {
      const merged = mergeGeometries(
        style.items.map(it => buildRibbonGeometry(it.pts, style.width, markY, it.closed)).filter(Boolean)
      );
      markY += 0.0002;
      if (!merged) continue;
      const mesh = new THREE.Mesh(
        merged,
        new THREE.MeshStandardMaterial({
          color: style.color,
          roughness: 0.42,
          transparent: true,
          opacity: style.width > 0.1 ? 0.34 : 0.4,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        })
      );
      mesh.receiveShadow = true;
      mesh.renderOrder = 1;
      this.markingsGroup.add(mesh);
    }
    this.arenaGroup.add(this.markingsGroup);

    this.buildBoards(loop);
    this.buildStands(loop, compact);
    this.scene.add(this.arenaGroup);
  }

  buildBoards(loop) {
    const boardH = 1.07;
    const kickH = 0.16;
    const capH = 0.06;
    const wallTop = boardH - capH;
    const glassTop = boardH + 1.32;
    const add = (geom, mat, shadow = false) => {
      const mesh = new THREE.Mesh(geom, mat);
      mesh.receiveShadow = shadow;
      this.arenaGroup.add(mesh);
      return mesh;
    };

    // Soft contact shadow where the boards meet the ice.
    add(
      buildCapRing(loop, 0.0005, -0.6, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x24384d, transparent: true, opacity: 0.16, depthWrite: false })
    );
    // Graphite kick plate.
    add(
      buildWallBand(loop, -0.01, kickH, 0.0),
      new THREE.MeshStandardMaterial({ color: 0x1b2735, roughness: 0.6, metalness: 0.04, side: THREE.DoubleSide }),
      true
    );
    // Deep-navy dasher panels with repeating RinkScience Lab livery.
    this.boardTexture = createBoardLiveryTexture();
    add(
      buildWallBand(loop, kickH, wallTop, 0.0, 9.6),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.boardTexture,
        roughness: 0.42,
        metalness: 0.04,
        side: THREE.DoubleSide,
      }),
      true
    );
    // Outer shell.
    add(
      buildWallBand(loop, -0.04, boardH, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x0f1c2a, roughness: 0.8, metalness: 0.04, side: THREE.DoubleSide })
    );
    // Steel-blue cap rail.
    const capMat = new THREE.MeshStandardMaterial({ color: 0x24384d, roughness: 0.36, metalness: 0.2, side: THREE.DoubleSide });
    add(buildWallBand(loop, wallTop, boardH, -0.015), capMat);
    add(buildCapRing(loop, boardH, -0.015, 0.17), capMat);
    // Soft cyan LED ribbon along the inner cap edge: diffuse glow, kept below the bloom threshold.
    add(
      buildWallBand(loop, wallTop - 0.03, wallTop - 0.01, -0.018),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.2, 0.62, 0.85),
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
      })
    );

    // Tempered-glass shield.
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x9fc2dd,
      roughness: 0.08,
      metalness: 0.0,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 0.8,
    });
    const glassMesh = new THREE.Mesh(buildWallBand(loop, boardH, glassTop, 0.08), glassMat);
    glassMesh.renderOrder = 4;
    this.arenaGroup.add(glassMesh);

    const rimPts = loop.map(p => vector(p.x, glassTop, p.z));
    rimPts.push(rimPts[0].clone());
    this.arenaGroup.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(rimPts),
      new THREE.LineBasicMaterial({ color: 0x5f88a8, transparent: true, opacity: 0.5 })
    ));
    const postPos = [];
    let accum = 0;
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i], b = loop[(i + 1) % loop.length];
      accum += a.distanceTo(b);
      if (accum >= 2.75) {
        accum = 0;
        postPos.push(a.x, boardH, a.z, a.x, glassTop, a.z);
      }
    }
    const postGeom = new THREE.BufferGeometry();
    postGeom.setAttribute('position', new THREE.Float32BufferAttribute(postPos, 3));
    this.arenaGroup.add(new THREE.LineSegments(
      postGeom,
      new THREE.LineBasicMaterial({ color: 0x5f88a8, transparent: true, opacity: 0.32 })
    ));
  }

  buildStands(loop, compact) {
    // Stepped seating bowl silhouette: dark tiers that fade into the fog.
    const rows = compact ? 10 : 14;
    const start = 3.0, depth = 0.85, rise = 0.42, firstH = 1.15;
    const even = [], odd = [];
    for (let k = 0; k < rows; k++) {
      const d0 = start + k * depth;
      const h = firstH + k * rise;
      const target = k % 2 ? odd : even;
      target.push(buildWallBand(loop, k === 0 ? -0.04 : h - rise, h, d0));
      target.push(buildCapRing(loop, h, d0, d0 + depth));
    }
    const backD = start + rows * depth;
    const topH = firstH + (rows - 1) * rise;
    even.push(buildWallBand(loop, topH, topH + 4.5, backD));
    const seatMat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide });
    const evenMesh = new THREE.Mesh(mergeGeometries(even), seatMat(0x13263a));
    const oddMesh = new THREE.Mesh(mergeGeometries(odd), seatMat(0x0e1c2b));
    this.arenaGroup.add(evenMesh, oddMesh);

    // Warm aisle lights scattered along the tiers.
    const n = loop.length;
    const normals = loop.map((p, i) => {
      const prev = loop[(i - 1 + n) % n], next = loop[(i + 1) % n];
      const tx = next.x - prev.x, tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      let ox = -tz / len, oz = tx / len;
      if (ox * p.x + oz * p.z < 0) { ox = -ox; oz = -oz; }
      return [ox, oz];
    });
    const aisleIdx = [];
    let run = 0;
    for (let i = 0; i < n; i++) {
      run += loop[i].distanceTo(loop[(i + 1) % n]);
      if (run >= 7.5) { run = 0; aisleIdx.push(i); }
    }
    const pos = [];
    for (const i of aisleIdx) {
      const [ox, oz] = normals[i];
      for (let k = 1; k < rows; k += 2) {
        const d = start + k * depth + 0.1;
        pos.push(loop[i].x + ox * d, firstH + k * rise + 0.05, loop[i].z + oz * d);
      }
    }
    if (pos.length) {
      this.glowTexture = createGlowSpriteTexture();
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const lights = new THREE.Points(
        geom,
        new THREE.PointsMaterial({
          color: new THREE.Color(2.4, 1.7, 1.0),
          size: 0.32,
          map: this.glowTexture,
          transparent: true,
          depthWrite: false,
          sizeAttenuation: true,
        })
      );
      this.arenaGroup.add(lights);
    }
  }

  setupPostProcessing() {
    if (!this.renderer || isCompactDevice() || !this.renderer.capabilities.isWebGL2) return;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    rt.texture.name = 'RinkSpace.bloomInput';
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // Threshold sits above the lit ice (~0.7 linear) so only LEDs, aisle lights and blade glints bloom.
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.5, 1.3);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  updateViewLighting() {
    // Strong follow pool up close; broader, flatter venue light for Rink/Top overviews.
    const d = this.camera.position.distanceTo(this.controls.target);
    const t = Math.min(1, Math.max(0, (d - 8) / 34));
    const k = t * t * (3 - 2 * t);
    this.poolLight.intensity = 1.9 - 0.8 * k;
    this.arenaWash.intensity = 0.34 + 0.5 * k;
  }

  isFrameValid(frame) {
    return this.manifest.flags.valid.some(([a, b, ok]) => ok && frame >= a && frame < b);
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.renderer) {
      this.renderer.setSize(width, height, false);
      if (this.composer) {
        this.composer.setPixelRatio(this.renderer.getPixelRatio());
        this.composer.setSize(width, height);
      }
    } else {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
    }
    this.draw();
  }

  getFollowAnchor(frame, fallback, out = vector()) {
    const off = frame * 3;
    if (this.followAnchors && off >= 0 && off + 2 < this.followAnchors.length) {
      return out.set(this.followAnchors[off], this.followAnchors[off + 1], this.followAnchors[off + 2]);
    }
    return out.copy(fallback);
  }

  setFrame(frame, smooth = false) {
    this.frame = frame;
    this.action.paused = false;
    this.mixer.setTime(this.times[frame]);
    this.model.updateMatrixWorld(true);
    const pos = this.joints[0].getWorldPosition(vector());
    const nextAnchor = this.getFollowAnchor(frame, pos);

    if (this.view === 'follow' || this.view === 'side') {
      const delta = nextAnchor.clone().sub(this.cameraAnchor);
      if (!this.viewAnim && delta.lengthSq() > 0) {
        this.camera.position.add(delta);
        this.controls.target.add(delta);
      }
    }
    this.cameraAnchor.copy(nextAnchor);
    this.target.copy(pos);

    this.poolLight.target.position.set(nextAnchor.x, 0, nextAnchor.z);
    this.poolLight.position.set(nextAnchor.x + this.poolOffset.x, this.poolOffset.y, nextAnchor.z + this.poolOffset.z);

    const vertices = this.bones.geometry.attributes.position;
    for (let j = 1; j < this.joints.length; j++) {
      const a = this.joints[this.manifest.parents[j]].getWorldPosition(xyz);
      vertices.setXYZ(2 * j - 2, a.x, a.y, a.z);
      const b = this.joints[j].getWorldPosition(xyz);
      vertices.setXYZ(2 * j - 1, b.x, b.y, b.z);
    }
    vertices.needsUpdate = true;

    this.updateTrails(frame);
    this.setLayers(this.layers, false);
    this.controls.update();
    this.draw();
  }

  setView(view, animate = true) {
    this.view = view;
    const near = view === 'follow' || view === 'side';
    const center = near ? this.cameraAnchor.clone() : vector(0, 0, 0);
    const aspect = Math.max(0.45, this.camera.aspect);
    const wide = Math.max(1, 1.65 / aspect);
    // Portrait stages (phones): look down the rink's long axis so its 30 m width,
    // not its 60 m length, has to fit across the narrow screen.
    const portrait = aspect < 1;
    const tall = Math.max(1, 0.9 / aspect);
    const offsets = {
      follow: [2.85, 1.28, 3.65],
      side: [0, 0.85, 4.35],
      top: portrait ? [0.001, 100 * Math.max(1, 0.62 / aspect), 0] : [0, 56 * wide, 0.001],
      full: portrait ? [44 * tall, 31 * tall, 4.5] : [4.5, 31 * wide, 44 * wide],
    };
    const destTarget = near ? vector(center.x, Math.max(0.55, center.y - 0.18), center.z) : center;
    const destPos = destTarget.clone().add(vector(...offsets[view]));
    // Distance fog is atmosphere for oblique views; straight down it would just dim the
    // ice, so push it beyond the (taller, portrait) top camera.
    if (this.scene.fog) {
      const topHeight = view === 'top' ? offsets.top[1] : 0;
      this.scene.fog.near = Math.max(48, topHeight * 1.05);
      this.scene.fog.far = Math.max(135, topHeight + 90);
    }
    if (!animate || !this.renderer) {
      this.viewAnim = null;
      this.controls.target.copy(destTarget);
      this.camera.position.copy(destPos);
      this.controls.update();
      this.draw();
      return;
    }
    const startTarget = this.controls.target.clone();
    const startPos = this.camera.position.clone();
    const t0 = performance.now();
    const duration = 360;
    const animId = Symbol();
    this.viewAnim = animId;
    const step = now => {
      if (this.viewAnim !== animId) return;
      const p = Math.min(1, (now - t0) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      const liveCenter = near
        ? vector(this.cameraAnchor.x, Math.max(0.55, this.cameraAnchor.y - 0.18), this.cameraAnchor.z)
        : destTarget;
      const liveDestPos = near ? liveCenter.clone().add(vector(...offsets[view])) : destPos;
      this.controls.target.lerpVectors(startTarget, liveCenter, e);
      this.camera.position.lerpVectors(startPos, liveDestPos, e);
      this.controls.update();
      this.draw();
      if (p < 1) requestAnimationFrame(step);
      else this.viewAnim = null;
    };
    requestAnimationFrame(step);
  }

  resetView() {
    this.setView(this.view, true);
  }

  getOrbit() {
    const anchor = this.view === 'follow' || this.view === 'side' ? this.cameraAnchor : vector();
    return [
      ...this.camera.position.clone().sub(this.controls.target).toArray(),
      ...this.controls.target.clone().sub(anchor).toArray(),
    ].map(n => Number(n.toFixed(3)));
  }

  restoreOrbit(values) {
    if (!Array.isArray(values) || values.length !== 6 || !values.every(n => Number.isFinite(n) && Math.abs(n) <= 200)) return;
    const offset = vector(...values.slice(0, 3));
    if (offset.length() < 0.5 || offset.length() > 155) return;
    this.viewAnim = null;
    const anchor = this.view === 'follow' || this.view === 'side' ? this.cameraAnchor : vector();
    this.controls.target.copy(anchor).add(vector(...values.slice(3)));
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.draw();
  }

  setLayers(values, draw = true) {
    Object.assign(this.layers, values);
    if ('trail' in values && !('trailMode' in values)) {
      this.layers.trailMode = values.trail ? 'full' : 'off';
    }
    if ('trailMode' in values) {
      this.layers.trail = values.trailMode !== 'off';
    }
    const valid = this.isFrameValid(this.frame);
    this.model.visible = valid;
    this.bodyPieces.forEach(o => { o.visible = this.layers.body; });
    this.shoes.forEach(s => { s.visible = this.layers.shoes; });
    this.bones.visible = valid && this.layers.skeleton;
    if (this.markingsGroup) this.markingsGroup.visible = Boolean(this.layers.markings);
    this.updateTrails(this.frame);
    if (draw) this.draw();
  }

  draw() {
    if (!this.canvas.width || !this.rinkLines) return;
    if (this.renderer) {
      this.updateViewLighting();
      if (this.composer) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
    } else this.drawProjected();
  }

  drawProjected() {
    const ctx = this.ctx, w = this.canvas.width, h = this.canvas.height;
    this.camera.updateMatrixWorld();
    const projected = p => { const q = p.clone().project(this.camera); return [(q.x + 1) * w / 2, (1 - q.y) * h / 2, q.z]; };
    const stroke = (points, color, width) => {
      ctx.beginPath(); let pen = false;
      for (const p of points) {
        const [x, y, z] = projected(p);
        if (z < -1 || z > 1) { pen = false; continue; }
        if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        pen = true;
      }
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.stroke();
    };
    ctx.fillStyle = '#070f19'; ctx.fillRect(0, 0, w, h);
    // Fill the ice sheet white, then outline the boards.
    ctx.beginPath();
    let started = false;
    for (const p of this.rinkLines[0]) {
      const [x, y, z] = projected(p);
      if (z < -1 || z > 1) continue;
      if (started) ctx.lineTo(x, y); else { ctx.moveTo(x, y); started = true; }
    }
    ctx.closePath();
    ctx.fillStyle = '#e8eff5'; ctx.fill();
    this.rinkLines.forEach(line => stroke(line, '#24384d', 2));
    if (this.layers.markings) this.markingLines.forEach(line => stroke(line, 'rgba(120,140,170,0.55)', 1));
    if (this.layers.trailMode === 'full') stroke(this.comPoints, 'rgba(93,143,168,0.3)', 2);
    if (this.layers.trailMode !== 'off' && this.frame > 0) {
      stroke(this.comPoints.slice(0, this.frame + 1), '#1a6f86', 2);
    }
    if (!this.model.visible) return;
    const joints = this.joints.map(j => j.getWorldPosition(vector()));
    const px = h / Math.max(0.5, this.camera.position.distanceTo(this.target));
    for (let j = 1; j < joints.length; j++) {
      const trunk = [3, 6, 9].includes(j);
      if (this.layers.body) stroke([joints[this.manifest.parents[j]], joints[j]], j < 12 ? '#1f4b70' : '#2d6880', Math.max(2, px * (trunk ? 0.25 : 0.085)));
      if (this.layers.skeleton) stroke([joints[this.manifest.parents[j]], joints[j]], '#e68a1e', 2);
    }
  }

  dispose() {
    this.viewAnim = null;
    cancelAnimationFrame(this.dampRaf);
    this.observer.disconnect();
    this.controls.dispose();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.envTexture?.dispose();
    this.iceTextures?.albedoMap?.dispose();
    this.iceTextures?.roughMap?.dispose();
    this.logoTexture?.dispose();
    this.boardTexture?.dispose();
    this.glowTexture?.dispose();
    if (this.composer) {
      this.composer.passes.forEach(p => p.dispose?.());
      this.composer.dispose();
    }
    const geometries = new Set(), materials = new Set();
    this.scene.traverse(obj => {
      if (obj.geometry) geometries.add(obj.geometry);
      if (obj.material) for (const m of [].concat(obj.material)) materials.add(m);
      if (obj.customDepthMaterial) materials.add(obj.customDepthMaterial);
    });
    geometries.forEach(g => g.dispose());
    materials.forEach(m => m.dispose());
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
  }
}
