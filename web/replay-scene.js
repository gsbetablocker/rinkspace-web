import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const xyz = new THREE.Vector3();

function makeLine(points, color, overlay = false) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({color, depthTest: !overlay}));
  if (overlay) line.renderOrder = 3;
  return line;
}

async function getGlb(base, file, signal) {
  const response = await fetch(new URL(file.path, base), {signal});
  if (!response.ok) throw new Error('Replay asset unavailable');
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== file.bytes) throw new Error('Incomplete replay asset');
  return new GLTFLoader().parseAsync(bytes, '');
}

export async function loadScene(canvas, manifest, base, signal) {
  const [motion, rink] = await Promise.all([
    getGlb(base, manifest.replay, signal), getGlb(base, manifest.rink, signal)
  ]);
  signal.throwIfAborted();
  const speed = await motion.parser.getDependency('accessor', motion.parser.json.extras.pelvisPlanarSpeed);
  signal.throwIfAborted();
  return new ReplayScene(canvas, manifest, motion, rink, speed.array);
}

class ReplayScene {
  constructor(canvas, manifest, motion, rink, speed) {
    this.canvas = canvas;
    this.manifest = manifest;
    this.speed = speed;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe9f2f7);
    this.model = motion.scene;
    this.bodyPieces = [];
    this.model.traverse(obj => {
      if (obj.name.startsWith('body_')) this.bodyPieces.push(obj);
      // This mesh deforms across the entire rink. Its bind-frame sphere cannot cull later poses.
      if (obj.isSkinnedMesh) obj.frustumCulled = false;
    });
    this.scene.add(rink.scene, this.model);
    this.camera = new THREE.PerspectiveCamera(36, 1, .025, 240);
    const context = canvas.getContext('webgl2', {antialias:true, alpha:false});
    if (context) {
      this.renderer = new THREE.WebGLRenderer({canvas, context, antialias:true});
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    } else {
      this.ctx = canvas.getContext('2d');
      if (!this.ctx) throw new Error('No drawing context available');
    }
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.minDistance = .6;
    this.controls.maxDistance = 150;
    this.controls.maxPolarAngle = Math.PI*.497;
    this.controls.addEventListener('change', () => { this.draw(); this.onViewChange?.(); });
    const sun = new THREE.DirectionalLight(0xffffff, 2.6);
    sun.position.set(5,12,8);
    this.scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x7290ac, 2.1));
    this.joints = manifest.joints.map(name => motion.scene.getObjectByName(name));
    this.shoes = ['left_skate','right_skate'].map(name=>motion.scene.getObjectByName(name));
    const clip = motion.animations[0];
    this.mixer = new THREE.AnimationMixer(motion.scene);
    this.action = this.mixer.clipAction(clip);
    this.action.setLoop(THREE.LoopOnce,1);
    this.action.clampWhenFinished = true;
    this.action.play();
    const rootTrack = clip.tracks.find(t => t.name === 'pelvis.position');
    this.times = rootTrack.times;
    const path = new Float32Array(rootTrack.values.length);
    for (let i=0; i<path.length; i+=3) {
      path[i]=rootTrack.values[i]; path[i+1]=.009; path[i+2]=-rootTrack.values[i+1];
    }
    this.trail = makeLine(path,0x198a95);
    this.scene.add(this.trail);
    const positions = new Float32Array((this.joints.length-1)*6);
    this.bones = new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xffb53d,depthTest:false}));
    this.bones.geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
    this.bones.frustumCulled = false;
    this.bones.renderOrder = 5;
    this.scene.add(this.bones);
    this.rinkLines = [];
    rink.scene.updateMatrixWorld(true);
    rink.scene.traverse(obj => { if (obj.isLine) {
      const pts=obj.geometry.getAttribute('position');
      this.rinkLines.push(Array.from({length:pts.count},(_,i)=>vector().fromBufferAttribute(pts,i).applyMatrix4(obj.matrixWorld)));
    }});
    // Use the registered lower board outline for the ice surface.
    const boundary = this.rinkLines.findLast(points => points.length>3 && points.every(p=>Math.abs(p.y)<.003)
      && Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x))>55
      && Math.max(...points.map(p=>p.z))-Math.min(...points.map(p=>p.z))>28);
    if (boundary) {
      const outline = new THREE.Shape(boundary.map(p=>new THREE.Vector2(p.x,-p.z)));
      const ice = new THREE.Mesh(new THREE.ShapeGeometry(outline),new THREE.MeshBasicMaterial({color:0xf7fbfd}));
      ice.rotation.x = -Math.PI/2;
      ice.position.y = -.012;
      this.scene.add(ice);
    }
    this.layers = {body:true, shoes:true, skeleton:false, trail:true};
    this.target = vector();
    this.frame = 0;
    this.view = 'follow';
    this.setFrame(0);
    this.setView('follow');
    this.observer = new ResizeObserver(()=>this.resize());
    this.observer.observe(canvas);
    this.resize();
  }
  resize() {
    const {width, height} = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    this.camera.aspect=width/height;
    this.camera.updateProjectionMatrix();
    if (this.renderer) this.renderer.setSize(width,height,false);
    else {
      const dpr=Math.min(devicePixelRatio||1,1.5);
      this.canvas.width=Math.round(width*dpr); this.canvas.height=Math.round(height*dpr);
    }
    this.draw();
  }
  setFrame(frame) {
    this.frame = frame;
    // Sample the exact float32 key timestamp, including the last key. Re-enable after seeking back from the end.
    this.action.paused = false;
    this.mixer.setTime(this.times[frame]);
    this.model.updateMatrixWorld(true);
    const pos = this.joints[0].getWorldPosition(vector());
    if (this.view === 'follow' || this.view === 'side') {
      const delta = pos.clone().sub(this.target);
      this.camera.position.add(delta);
      this.controls.target.add(delta);
    }
    this.target.copy(pos);
    const vertices = this.bones.geometry.attributes.position;
    for (let j=1;j<this.joints.length;j++) {
      const a=this.joints[this.manifest.parents[j]].getWorldPosition(xyz);
      vertices.setXYZ(2*j-2,a.x,a.y,a.z);
      const b=this.joints[j].getWorldPosition(xyz);
      vertices.setXYZ(2*j-1,b.x,b.y,b.z);
    }
    vertices.needsUpdate=true;
    const range = this.manifest.shots.find(([start,end])=>start<=frame && frame<end);
    const validRange = this.manifest.flags.valid.find(([a,b])=>a<=frame && frame<b);
    const start=Math.max(range?.[0]??0,validRange?.[0]??0,frame-3*this.manifest.clock.fps);
    this.trail.geometry.setDrawRange(start,frame-start+1);
    this.setLayers(this.layers,false);
    this.controls.update();
    this.draw();
  }
  setView(view) {
    this.view=view;
    const near=view==='follow' || view==='side';
    const center=near?this.target:vector(0,0,0);
    const wide=Math.max(1,1.72/Math.max(.45,this.camera.aspect));
    const offsets={follow:[2.65,1.15,3.3],side:[0,.55,4.3],top:[0,66*wide,.001],full:[5,39*wide,53*wide]};
    this.controls.target.copy(center);
    this.camera.position.copy(center).add(vector(...offsets[view]));
    this.controls.update(); this.draw();
  }
  getOrbit() {
    const anchor = this.view === 'follow' || this.view === 'side' ? this.target : vector();
    return [...this.camera.position.clone().sub(this.controls.target).toArray(),
            ...this.controls.target.clone().sub(anchor).toArray()].map(n=>Number(n.toFixed(3)));
  }
  restoreOrbit(values) {
    if (!Array.isArray(values) || values.length!==6 || !values.every(n=>Number.isFinite(n) && Math.abs(n)<=200)) return;
    const offset = vector(...values.slice(0,3));
    if(offset.length()<.5 || offset.length()>155)return;
    const anchor = this.view === 'follow' || this.view === 'side' ? this.target : vector();
    this.controls.target.copy(anchor).add(vector(...values.slice(3)));
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();this.draw();
  }
  setLayers(values, draw=true) {
    Object.assign(this.layers,values);
    const valid=this.manifest.flags.valid.some(([a,b,ok])=>ok && this.frame>=a && this.frame<b);
    this.model.visible=valid;
    this.bodyPieces.forEach(o=>{o.visible=this.layers.body;});
    this.shoes.forEach(s=>{s.visible=this.layers.shoes;});
    this.bones.visible=valid && this.layers.skeleton;
    this.trail.visible=valid && this.layers.trail;
    if (draw) this.draw();
  }
  draw() {
    if (!this.canvas.width || !this.rinkLines) return;
    if (this.renderer) this.renderer.render(this.scene,this.camera);
    else this.drawProjected();
  }
  // Portable projected drawing for browsers without WebGL2. Uses exactly the same animated joints and camera.
  drawProjected() {
    const ctx=this.ctx, w=this.canvas.width, h=this.canvas.height;
    this.camera.updateMatrixWorld();
    const projected=p=>{const q=p.clone().project(this.camera);return [(q.x+1)*w/2,(1-q.y)*h/2,q.z];};
    const stroke=(points,color,width)=>{
      ctx.beginPath(); let pen=false;
      for(const p of points) {
        const [x,y,z]=projected(p);
        if(z < -1 || z > 1){pen=false;continue;}
        if(pen)ctx.lineTo(x,y);else ctx.moveTo(x,y);
        pen=true;
      }
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke();
    };
    ctx.fillStyle='#eff6fa';ctx.fillRect(0,0,w,h);
    this.rinkLines.forEach(line=>stroke(line,'#b2cbd9',1));
    if(this.trail.visible) {
      const {start,count}=this.trail.geometry.drawRange, arr=this.trail.geometry.attributes.position;
      stroke(Array.from({length:count},(_,i)=>vector().fromBufferAttribute(arr,i+start)),'#16888c',2);
    }
    if(!this.model.visible)return;
    const joints=this.joints.map(j=>j.getWorldPosition(vector()));
    const px=h/Math.max(.5,this.camera.position.distanceTo(this.target));
    for(let j=1;j<joints.length;j++){
      const trunk = [3,6,9].includes(j);
      if(this.layers.body)stroke([joints[this.manifest.parents[j]],joints[j]],j<12?'#284d75':'#377b8a',Math.max(2,px*(trunk ? .25 : .085)));
      if(this.layers.skeleton)stroke([joints[this.manifest.parents[j]],joints[j]],'#dd9027',2);
    }
    if(this.layers.body){
      const [x,y]=projected(this.joints[15].localToWorld(vector(0,.065,0)));
      ctx.beginPath();ctx.arc(x,y,Math.max(2,.10*px),0,Math.PI*2);ctx.fillStyle='#cbaa94';ctx.fill();
    }
    if(this.layers.shoes)for(const shoe of this.shoes){
      stroke([shoe.localToWorld(vector(0,0,.05)),shoe.localToWorld(vector(.20,0,.05))],'#303f52',Math.max(2,px*.065));
      stroke([shoe.localToWorld(vector(-.02,0,.01)),shoe.localToWorld(vector(.22,0,.01))],'#768a96',Math.max(1,px*.018));
    }
  }
  dispose() {
    this.observer.disconnect(); this.controls.dispose();
    this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model);
    const geometries=new Set(), materials=new Set();
    this.scene.traverse(obj=>{
      if(obj.geometry)geometries.add(obj.geometry);
      if(obj.material)for(const m of [].concat(obj.material))materials.add(m);
    });
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
    this.renderer?.dispose(); this.renderer?.forceContextLoss();
  }
}
