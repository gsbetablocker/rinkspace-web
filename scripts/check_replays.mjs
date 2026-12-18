// Read the deployed GLB with the same loader and clock as the browser.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { drawGlacialTimelineCanvas, speedReadout, extractReportClientPayload, renderCompactJumpTabHtml, renderDetailedJumpTabHtml } from '../dist/assets/kinematics.js';

function checkSpeedChart(report) {
  const tl = report.timeline;
  const series = report.speed_series;
  assert.equal(series.valid_scope, 'analytical_selection_only');
  assert.equal(tl.frame_idx[0], 0);
  assert.equal(tl.frame_idx.at(-1), series.m_s.length - 1);
  const included = new Set(tl.frame_idx);
  for (let i=0; i<series.m_s.length; i++) {
    assert.ok(Number.isFinite(series.m_s[i]) && series.m_s[i] >= 0);
    if (i && series.valid[i] !== series.valid[i-1]) {
      assert.ok(included.has(i-1) && included.has(i));
    }
  }
  for (let i=0; i<tl.count; i++) {
    const f = tl.frame_idx[i];
    assert.ok(!i || (f > tl.frame_idx[i-1] && tl.t_prog_s[i] > tl.t_prog_s[i-1]));
    assert.equal(tl.speed_review[i], !series.valid[f]);
    assert.ok(Number.isFinite(tl.speed_kmh[i]));
    assert.ok(Math.abs(tl.speed_kmh[i] - 3.6*series.m_s[f]) < .00501);
    const reading = speedReadout(tl, i, zh => zh);
    assert.match(reading, /[0-9] km\/h/);
    assert.equal(reading.includes('存疑'), tl.speed_review[i]);
    assert.doesNotMatch(speedReadout(tl, i, zh => zh, true), /存疑/);
  }
  for (const jump of report.jumps.filter(x => x.category === 'scored_jump')) {
    const flow = jump.metrics.entry_exit_speed;
    assert.ok(Number.isFinite(flow.entry_kmh ?? flow.approach_window_kmh));
    assert.ok(Number.isFinite(flow.exit_kmh ?? flow.landing_window_kmh));
    if (flow.exit_kmh == null || flow.entry_kmh == null) assert.equal(flow.value, null);
  }
  const payload = extractReportClientPayload(report);
  const byId = new Map(payload.jumps.map(j => [j.id, j]));
  for (const lang of ['zh', 'en']) {
    const marker = lang === 'zh' ? '均速·存疑' : 'window avg · review';
    for (const [i, group] of payload.jump_elements.entries()) {
      const compact = renderCompactJumpTabHtml(payload._compact.jump_elements[i], lang);
      const full = renderDetailedJumpTabHtml(group, byId, report.programme_id, lang, './');
      const chain = group.speed_chain_kmh;
      const fallback = chain.exit_kmh == null || chain.entry_kmh == null;
      // The compact dashboard is fan-facing: it shows the window average plainly,
      // and review markers live only in the full report.
      assert.equal(compact.includes(marker), false);
      if (fallback) assert.match(compact, /[0-9]/);
      const includesFallback = group.part_ids.some(id => {
        const flow = byId.get(id).metrics.entry_exit_speed;
        return flow.entry_kmh == null || flow.exit_kmh == null;
      });
      assert.equal(full.includes(marker), includesFallback);
      for (const html of [compact,full]) assert.doesNotMatch(html, /(?:— →|→ —|NaN km\/h)/);
    }
  }
  // Exercise the same canvas code as the compact dashboard and full report.
  globalThis.window = {devicePixelRatio: 1};
  try {
    for (const multiTrack of [false, true]) {
      const segments = [];
      let point;
      const ctx = new Proxy({
        moveTo(x,y) {point = [x,y];},
        lineTo(x,y) {
          if (this.lineWidth === 2 && x > point[0] && x-point[0] < 100) segments.push([point, [x,y]]);
        },
      }, {get: (obj, key) => obj[key] ?? (() => {})});
      const canvas = {clientWidth: 660, getContext: () => ctx};
      const g = drawGlacialTimelineCanvas(canvas, {timeline:tl}, {multiTrack,lang:'zh'});
      assert.equal(segments.length, tl.count-1);
      assert.equal(segments[0][0][0], g.pl);
      assert.equal(segments.at(-1)[1][0], g.pl+g.plotW);
      for (let i=0; i<segments.length; i++) {
        assert.ok(segments[i].flat().every(Number.isFinite));
        if (i) assert.deepEqual(segments[i][0], segments[i-1][1]);
      }
    }
  } finally { delete globalThis.window; }
}

const site = new URL('../dist/', import.meta.url);
const json = async url => JSON.parse(await readFile(url, 'utf8'));
const parseGlb = bytes => new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const catalog = await json(new URL('data/catalog.json',site));
assert.ok(catalog.length);
for (const programme of catalog) {
  const base = new URL(programme.manifest,site);
  const manifest = await json(base);
  assert.equal(manifest.programme,programme.id);
  assert.equal(manifest.version,programme.version);
  const {frames,first_pts,last_pts,step_pts,fps,time_base} = manifest.clock;
  assert.equal(frames,programme.frame_count);
  assert.equal(first_pts+(frames-1)*step_pts,last_pts);
  assert.equal(step_pts*fps*time_base[0],time_base[1]);
  assert.equal(programme.duration_seconds,frames/fps);
  let end=0;
  for(const [a,b] of manifest.shots){assert.equal(a,end);assert.ok(b>a);end=b;}
  assert.equal(end,frames);
  for(const ranges of Object.values(manifest.flags)){
    let offset=0;
    for(const [a,b] of ranges){assert.equal(a,offset);assert.ok(b>a);offset=b;}
    assert.equal(offset,frames);
  }
  async function asset(info){
    const bytes=await readFile(new URL(info.path,base));
    assert.equal(bytes.length,info.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),info.sha256);
    return bytes;
  }
  const [motion, rink, binary] = await Promise.all([
    asset(manifest.replay).then(parseGlb),asset(manifest.rink).then(parseGlb),asset(manifest.analysis)
  ]);
  if (manifest.report) {
    const repDoc = JSON.parse((await asset(manifest.report)).toString('utf8'));
    assert.equal(repDoc.provenance?.parameter_sha256, manifest.parameter_sha256);
    if (repDoc.speed_series) {
      checkSpeedChart(repDoc);
      const series = repDoc.speed_series;
      const flags = manifest.flags;
      const expanded = key => {
        const values = [];
        for (const [start,end,val] of flags[key]) {
          assert.equal(start, values.length, key);
          assert.ok(start < end && end <= frames);
          for (let i=start; i<end; i++) values.push(val);
        }
        assert.equal(values.length, frames);
        return values;
      };
      assert.equal(repDoc.provenance.camera_sha256, manifest.camera_sha256);
      assert.deepEqual(repDoc.provenance.time_base, manifest.clock.time_base);
      assert.deepEqual(repDoc.provenance.source_pts_range, [manifest.clock.first_pts, manifest.clock.last_pts]);
      assert.deepEqual(expanded('speed_valid'), series.valid);
      assert.deepEqual(expanded('peak_eligible'), series.peak_pool);
      const inferred = expanded('source_lower_body_inferred');
      const review = expanded('geometry_review_mask');
      assert.equal(inferred.filter(Boolean).length, repDoc.provenance.lower_body_inferred_count);
      assert.equal(review.filter(Boolean).length, repDoc.provenance.geometry_review_count);
      for (let i=0; i<frames; i++) {
        if (review[i] || inferred[i]) assert.equal(series.valid[i], false);
        if (series.peak_pool[i]) assert.equal(series.valid[i], true);
      }
      for (const [side,ankle] of [['left',7],['right',8]]) {
        assert.equal(motion.scene.getObjectByName(side+'_skate').parent.name, manifest.joints[ankle]);
        expanded(side+'_contact').forEach((contact,i) => {
          if (review[i] || inferred[i]) assert.equal(contact,'unknown');
        });
      }
      const speed = (await motion.parser.getDependency('accessor', motion.parser.json.extras.comPlanarSpeed)).array;
      assert.equal(repDoc.provenance.clock_policy, 'native_integer_pts');
      assert.equal(repDoc.provenance.duration_s, repDoc.provenance.physical_kinematic_duration_s);
      assert.equal(series.m_s.length, frames);
      let peak = -1;
      for (const [a,b,ok] of manifest.flags.peak_eligible) {
        for (let i=a; i<b; i++) {
          assert.equal(series.peak_pool[i], ok);
          assert.ok(Math.abs(speed[i] - series.m_s[i]) < 0.00001);
          if (ok && (peak < 0 || speed[i] > speed[peak])) peak = i;
        }
      }
      assert.equal(repDoc.overview.peak_speed.frame, peak < 0 ? null : peak);
      if (peak >= 0) assert.ok(Math.abs(repDoc.overview.peak_speed.value - speed[peak] * 3.6) < 0.05001);
      for (const key of ['source_lower_body_inferred','geometry_review_mask','source_visibility_unknown','speed_valid']) {
        assert.ok(manifest.flags[key], key);
      }
    }
    assert.ok(Array.isArray(repDoc.jump_elements) && repDoc.jump_elements.length > 0);
    assert.ok(Array.isArray(repDoc.spins) && repDoc.spins.length > 0);
  }
  assert.ok(rink.scene.getObjectByName('mark_0'));
  assert.deepEqual(await readFile(new URL(programme.poster,site)),await readFile(new URL(manifest.poster,base)));
  const points = new Float32Array(binary.buffer,binary.byteOffset,binary.length/4);
  const joints = manifest.joints.map(name=>motion.scene.getObjectByName(name));
  const skates = [0,1].map(i=>motion.scene.getObjectByName('steel_'+i));
  const width = manifest.analysis.points.length;
  assert.equal(points.length,frames*width*3);
  const clip=motion.animations[0];
  const mixer=new AnimationMixer(motion.scene);
  const action=mixer.clipAction(clip);
  action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();
  for(const track of clip.tracks)assert.equal(track.times.length,frames);
  const times=clip.tracks[0].times;
  let maxError=0;
  const point=new Vector3();
  const compare=(i,j,actual)=>{
    const k=(i*width+j)*3;
    maxError=Math.max(maxError,Math.hypot(actual.x-points[k],actual.y-points[k+2],actual.z+points[k+1]));
  };
  for(let i=0;i<frames;i++){
    assert.ok(Math.abs(times[i]-i/fps)<1e-5);
    mixer.setTime(times[i]);
    motion.scene.updateMatrixWorld(true);
    joints.forEach((joint,j)=>compare(i,j,joint.getWorldPosition(point)));
    skates.forEach((steel,foot)=>{
      // Runner strip uses six vertices per segment, from rear to front.
      const vertices=steel.geometry.attributes.position;
      const last=vertices.count-5;
      [0,Math.floor(vertices.count/12)*6,last].forEach((v,k)=>{
        point.fromBufferAttribute(vertices,v).applyMatrix4(steel.matrixWorld);
        compare(i,joints.length+foot*3+k,point);
      });
    });
  }
  assert.ok(maxError<0.00001,`Scene readback error ${maxError} m`);
  console.log(`${programme.id} · ${frames} frames · max GLB/analysis difference ${maxError.toExponential(3)} m`);
}
