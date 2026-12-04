const views = ['follow','full','top','side'];
const rates = [.25,.5,1,2];
const clamp = (n,max) => Math.min(max,Math.max(0,Math.round(Number(n)||0)));
const format = seconds => {
  const centis=Math.round(seconds*100);
  return Math.floor(centis/6000)+':'+String(Math.floor(centis/100)%60).padStart(2,'0')+'.'+String(centis%100).padStart(2,'0');
};
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rangeValue = (runs,frame) => runs.find(([a,b])=>a<=frame && frame<b)?.[2];
const xyz = values => Array.from(values,x=>x.toFixed(3)).join(' / ');

export function playerMarkup(row,tr,compact=false) {
  return `<section class="motion-player${compact?' motion-compact':''}" aria-label="${tr('人体轨迹播放器','Body trajectory player')}">
    <div class="motion-stage">
      <img class="motion-poster" src="${esc(row.poster)}" alt="${tr('节目骨盆轨迹俯视图','Top view of the programme pelvis path')}">
      <canvas tabindex="0" aria-label="${tr('三维人体轨迹，可拖动旋转、滚轮缩放','3D body replay. Drag to orbit and scroll to zoom')}"></canvas>
      <div class="motion-stage-label">${compact?`<span>${esc(row.event_name)}</span><strong>${esc(row.title[tr('zh','en')])}</strong>`:''}<span data-shot></span></div>
      <div class="motion-indicator" role="status">${tr('正在加载回放…','Loading replay…')}</div>
      <div class="motion-views" aria-label="${tr('视角','Camera')}">${views.map((v,i)=>`<button type="button" data-view="${v}">${tr(['跟随','全场','俯视','侧视'][i],['Follow','Rink','Top','Side'][i])}</button>`).join('')}</div>
    </div>
    <div class="motion-transport">
      <button class="motion-play" type="button" data-action="play" disabled>${tr('播放','Play')}</button>
      <button type="button" data-action="prev" aria-label="${tr('上一帧','Previous frame')}">−1</button>
      <button type="button" data-action="next" aria-label="${tr('下一帧','Next frame')}">+1</button>
      <label class="motion-rate"><select data-rate aria-label="${tr('播放速度','Playback speed')}">${rates.map(r=>`<option value="${r}" ${r===1?'selected':''}>${r}×</option>`).join('')}</select></label>
      <output data-time>0:00.00</output>
      <input class="motion-timeline" data-timebar type="range" min="0" max="${row.frame_count-1}" value="0" aria-label="${tr('节目时间轴','Programme timeline')}">
      <span class="motion-duration">${format(row.duration_seconds)}</span>
    </div>
    <div class="motion-strip"><span>${tr('骨盆水平速度','Pelvis planar speed')} <b data-speed>—</b></span>
      ${compact?`<a href="#/program/${esc(row.id)}" data-open>${tr('完整回放','Full replay')}</a>`:`<button type="button" data-action="share">${tr('复制当前帧链接','Copy frame link')}</button>`}</div>
    <div data-share></div>
    ${compact?'':`<div class="motion-options">${Object.entries({body:tr('人体','Body'),skeleton:tr('骨架','Skeleton'),shoes:tr('鞋刀','Skates'),trail:tr('近期轨迹','Recent path')}).map(([k,label])=>`<label><input type="checkbox" data-layer="${k}" ${k==='skeleton'?'':'checked'}> ${label}</label>`).join('')}</div>
    <details class="motion-analysis"><summary>${tr('逐帧分析与数据','Frame analysis & data')}</summary><div data-analysis></div></details>`}
  </section>`;
}

export function mountReplay(el,row,params,tr,restore={}) {
  const find=s=>el.querySelector(s), all=s=>[...el.querySelectorAll(s)];
  const controller=new AbortController(), {signal}=controller;
  const button=find('[data-action="play"]'), bar=find('[data-timebar]'), indicator=find('.motion-indicator');
  const details=find('details'), canvas=find('canvas');
  const version=params.get('v')||row.version;
  let scene,manifest,base,analysis,analysisRequest,raf=0,anchor=0,startFrame=0;
  const state={frame:restore.frame??Number(params.get('frame')??Number(params.get('t')||0)*row.fps.num),
    view:restore.view??params.get('view')??'follow',rate:restore.rate??1,playing:false,
    layers:{body:true,skeleton:false,shoes:true,trail:true,...restore.layers}};
  state.frame=clamp(state.frame,row.frame_count-1);
  if(!views.includes(state.view))state.view='follow';
  function moment(){
    const url=new URL(location.href);
    const query=new URLSearchParams({v:version,frame:state.frame,view:state.view});
    if(scene)query.set('orbit',scene.getOrbit().join(','));
    url.hash='/program/'+row.id+'?'+query;
    return url;
  }
  function draw(){
    if(!scene)return;
    const f=state.frame, c=manifest.clock;
    scene.setFrame(f);
    bar.value=f;
    find('[data-time]').value=format(f/c.fps);
    find('[data-speed]').textContent=rangeValue(manifest.flags.valid,f)?scene.speed[f].toFixed(2)+' m/s':'—';
    const shot=rangeValue(manifest.shots,f).toUpperCase();
    const status=!rangeValue(manifest.flags.valid,f)?tr('缺测','Missing'):
      rangeValue(manifest.flags.source_lower_body_inferred,f)?tr('下肢姿态为推断','Lower body inferred'):'';
    find('[data-shot]').textContent=[shot,status].filter(Boolean).join(' · ');
    const open=find('[data-open]'); if(open)open.href=moment().hash;
    if(details?.open && analysis)readFrame();
  }
  function pause(){
    state.playing=false;cancelAnimationFrame(raf);
    button.textContent=tr('播放','Play'); button.setAttribute('aria-pressed','false');
  }
  function tick(now){
    if(!state.playing||signal.aborted)return;
    const frame=clamp(startFrame+(now-anchor)*manifest.clock.fps*state.rate/1000,manifest.clock.frames-1);
    if(frame!==state.frame){state.frame=frame;draw();}
    if(frame===manifest.clock.frames-1)pause();
    else raf=requestAnimationFrame(tick);
  }
  function play(){
    if(!scene||state.playing||document.hidden)return;
    if(state.frame===manifest.clock.frames-1){state.frame=0;draw();}
    anchor=performance.now(); startFrame=state.frame; state.playing=true;
    button.textContent=tr('暂停','Pause');button.setAttribute('aria-pressed','true');
    raf=requestAnimationFrame(tick);
  }
  function seek(frame){
    pause();state.frame=clamp(frame,Number(bar.max));draw();
  }
  function selectView(v){
    state.view=v;scene?.setView(v);
    all('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===v)));
  }
  function refreshLayerControls(){
    all('[data-layer]').forEach(b=>{b.checked=state.layers[b.dataset.layer];});
    scene?.setLayers(state.layers);
  }
  function readFrame(){
    const f=state.frame,c=manifest.clock,point=Number(find('[data-point]').value);
    const address=(f*manifest.analysis.shape[1]+point)*3;
    const position=rangeValue(manifest.flags.valid,f)?xyz(analysis.subarray(address,address+3)):'—';
    const shot=rangeValue(manifest.shots,f);
    const contact=side=>rangeValue(manifest.flags[side+'_contact'],f)==='inferred'?tr('推断','inferred'):tr('未知','unknown');
    const labels=[];
    if(rangeValue(manifest.flags.source_lower_body_inferred,f))labels.push(tr('下肢推断','inferred lower body'));
    if(rangeValue(manifest.flags.source_identity_suspect,f))labels.push(tr('身份存疑','uncertain identity'));
    if(rangeValue(manifest.flags.source_repair_original_missing,f))labels.push(tr('源观测缺失','missing source observation'));
    find('[data-readout]').textContent=`#${f} · ${shot.toUpperCase()} · PTS ${c.first_pts+f*c.step_pts} · ${tr('原片','Source')} ${format((c.first_pts+f*c.step_pts)*c.time_base[0]/c.time_base[1])}\nXYZ  ${position} m\n${tr('接冰估计','Ice contact estimate')}  L ${contact('left')} / R ${contact('right')}${labels.length?' · '+labels.join(' / '):''}`;
  }
  async function loadAnalysis(){
    if(!details?.open||!manifest||analysisRequest)return;
    const box=find('[data-analysis]');
    if(analysis){readFrame();return;}
    box.textContent=tr('读取分析坐标…','Loading analysis coordinates…');
    try{
      analysisRequest=fetch(new URL(manifest.analysis.path,base),{signal});
      const res=await analysisRequest;if(!res.ok)throw Error();
      const buffer=await res.arrayBuffer();signal.throwIfAborted();
      if(buffer.byteLength!==manifest.analysis.bytes)throw Error();
      analysis=new Float32Array(buffer);
      box.innerHTML=`<label>${tr('坐标点','Coordinate point')} <select data-point>${manifest.analysis.points.map(p=>`<option value="${manifest.analysis.points.indexOf(p)}">${esc(p)}</option>`).join('')}</select></label>
      <pre data-readout></pre><label>${tr('动作与切镜','Elements & shots')} <select data-jump><option value="">—</option>${[...manifest.elements,...manifest.shots.map(([frame,,label])=>({frame,label:label.toUpperCase()}))].map(e=>`<option value="${e.frame}">${esc(e.label)} · ${format(e.frame/manifest.clock.fps)}</option>`).join('')}</select></label>
      <p>${tr('冰场坐标以米表示，Z 轴向上。速度取骨盆在冰面内的速度分量。','Rink coordinates are in metres with Z up. Speed is the horizontal component of pelvis velocity.')}</p>
      <div class="motion-downloads">${[[tr('清单','Manifest'),base],[tr('回放 GLB','Replay GLB'),new URL(manifest.replay.path,base)],[tr('分析数据','Analysis data'),new URL(manifest.analysis.path,base)]].map(([name,url])=>`<a href="${esc(url.href)}" download>${name}</a>`).join('')}</div>`;
      find('[data-point]').onchange=readFrame;
      find('[data-jump]').onchange=e=>{if(e.target.value!=='')seek(Number(e.target.value));};
      readFrame();
    }catch{if(!signal.aborted)box.textContent=tr('分析数据读取失败，可收起后重试。','Analysis unavailable. Close and reopen to retry.');}
    finally{analysisRequest=null;}
  }
  button.onclick=()=>state.playing?pause():play();
  find('[data-action="prev"]').onclick=()=>seek(state.frame-1);
  find('[data-action="next"]').onclick=()=>seek(state.frame+1);
  bar.oninput=()=>seek(bar.value);
  find('[data-rate]').value=state.rate;
  find('[data-rate]').onchange=e=>{startFrame=state.frame;anchor=performance.now();state.rate=Number(e.target.value);};
  all('[data-view]').forEach(b=>b.onclick=()=>selectView(b.dataset.view));
  all('[data-layer]').forEach(b=>b.onchange=()=>{state.layers[b.dataset.layer]=b.checked;refreshLayerControls();});
  const share=find('[data-action="share"]');
  if(share)share.onclick=async()=>{
    const url=moment().href;
    try{await navigator.clipboard.writeText(url);share.textContent=tr('链接已复制','Link copied');}
    catch{const input=document.createElement('input');input.readOnly=true;input.value=url;
      input.setAttribute('aria-label',tr('当前帧链接','Current frame link'));find('[data-share]').replaceChildren(input);input.select();}
  };
  canvas.onkeydown=e=>{
    if(e.code==='Space'){e.preventDefault();button.click();}
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();seek(state.frame+(e.key==='ArrowRight'?1:-1));}
  };
  details?.addEventListener('toggle',loadAnalysis,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();},{signal});
  selectView(state.view);refreshLayerControls();
  async function init(){
    try{
      if(!/^[a-f0-9]{12}$/.test(version))throw Error();
      base=new URL(row.manifest,document.baseURI);
      if(version!==row.version)base=new URL('../'+version+'/manifest.json',base);
      const res=await fetch(base,{signal});if(!res.ok)throw Error();
      manifest=await res.json();
      if(manifest.programme!==row.id||manifest.version!==version)throw Error();
      bar.max=manifest.clock.frames-1;state.frame=clamp(state.frame,Number(bar.max));
      const {loadScene}=await import('./replay-scene.min.js');signal.throwIfAborted();
      scene=await loadScene(canvas,manifest,base,signal);
      button.disabled=false;el.classList.add('motion-ready');
      indicator.hidden=true;scene.setFrame(state.frame);selectView(state.view);refreshLayerControls();
      scene.restoreOrbit(restore.orbit || params.get('orbit')?.split(',').map(Number));
      const open=find('[data-open]');
      if(open)scene.onViewChange=()=>{open.href=moment().hash;};
      draw();
      if(restore.analysis && details)details.open=true;
      loadAnalysis();
      if(restore.playing)play();
    }catch(e){
      if(signal.aborted)return;
      console.error('Replay could not load',e);
      indicator.textContent=tr('回放未能加载，显示节目轨迹图。','Replay unavailable. Showing the programme trajectory.');
      all('button,select,input').forEach(control=>control.disabled=true);
    }
  }
  init();
  return {getState:()=>({...state,orbit:scene?.getOrbit(),analysis:details?.open,layers:{...state.layers}}),
          dispose(){controller.abort();pause();scene?.dispose();}};
}
