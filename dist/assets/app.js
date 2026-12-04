import { mountReplay, playerMarkup } from './replay.js?v=20261204p4';
import { RinkViewer, SYNTHETIC_VIEWER_METADATA } from './viewer.js';
import { renderEditorial } from './content.js?v=20261204p4';

let lang = 'zh';
try { lang = localStorage.getItem('rinkscience-language') === 'en' ? 'en' : 'zh'; } catch {}
const tr = (zh, en) => lang === 'zh' ? zh : en;
const main = document.getElementById('main');
let viewer = null;
let activeRoute = '/';
let toastTimer;
let catalog = [];
let databaseState = { q: '', type: 'all' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const svg = (body, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const icons = {
  play: svg('<path d="m9 5 11 7-11 7Z" fill="currentColor" stroke="none"/>'),
  pause: svg('<path d="M8 5v14M16 5v14" stroke-width="4"/>'),
  arrow: svg('<path d="M5 12h14m-6-6 6 6-6 6"/>'),
  diagonal: svg('<path d="M6 18 18 6M6 6h12v12"/>'),
  search: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>'),
  cube: svg('<path d="m12 3 9 5v9l-9 5-9-5V8Z M3 8l9 5 9-5M12 13v9"/>'),
  path: svg('<path d="M3 18c0-10 6-14 10-10s-8 7-2 10 8-2 10-8"/><circle cx="21" cy="8" r="2"/>'),
  frames: svg('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 4v16M16 4v16M4 9h4m8 0h4M4 15h4m8 0h4"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  prev: svg('<path d="M5 5v14m14-14L8 12l11 7Z"/>'),
  next: svg('<path d="M19 5v14M5 5l11 7-11 7Z"/>'),
  reset: svg('<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>'),
  download: svg('<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>'),
  share: svg('<path d="M12 16V3m-5 5 5-5 5 5M6 12H4v9h16v-9h-2"/>'),
  chevron: svg('<path d="m9 5 7 7-7 7"/>'),
  check: svg('<path d="m5 12 4 4L19 6"/>'),
  close: svg('<path d="m6 6 12 12M6 18 18 6"/>'),
};
const badge = () => `<span class="badge"><span></span>${tr('合成演示','SYNTHETIC DEMO')}</span>`;
function fmtTime(seconds, precise = false) {
  if (!Number.isFinite(seconds)) return '—';
  const minutes = Math.floor(seconds / 60), whole = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(whole).padStart(2, '0')}${precise ? '.' + String(Math.floor((seconds % 1) * 100 + 1e-6)).padStart(2, '0') : ''}`;
}
function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}
function header() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  const databaseActive = ['/database','/archive'].includes(activeRoute) || activeRoute.startsWith('/program/');
  const nav = [ ['/',tr('首页','Home'),activeRoute === '/'], ['/database',tr('比赛数据库','Database'),databaseActive], ['/technical',tr('技术','Technical'),['/technical','/method','/policy'].includes(activeRoute)], ['/about',tr('关于','About'),['/about','/lab','/notes','/vision','/rinkspace'].includes(activeRoute)] ];
  document.getElementById('site-header').innerHTML = `<div class="wrap nav-row"><a class="brand" href="#/" aria-label="RinkScience Lab ${tr('首页','home')}"><span><span class="brand-rink">Rink</span>Science <span class="brand-lab">Lab</span><small lang="la">Scientia in Glacie</small></span></a><nav class="nav-links" aria-label="${tr('主导航','Main navigation')}">${nav.map(([url,label,active]) => `<a href="#${url}" ${active ? 'class="active" aria-current="page"' : ''}>${label}</a>`).join('')}</nav><div class="nav-actions"><button class="language-button" id="language-toggle" aria-label="${tr('Switch to English','切换为中文')}">${lang === 'zh' ? 'EN' : '中文'}</button><a class="header-cta" href="#/database">${tr('进入数据库','Open database')}${icons.diagonal}</a><button class="icon-button menu-button" id="menu-toggle" aria-expanded="false" aria-label="${tr('展开导航','Open navigation')}">${icons.menu}</button></div></div>`;
  document.getElementById('language-toggle').onclick = () => {
    const state = viewer?.getState();
    lang = lang === 'zh' ? 'en' : 'zh';
    try { localStorage.setItem('rinkscience-language', lang); } catch {}
    const previewId=document.getElementById('database-preview')?.dataset.programme;
    render(false,state || {},previewId);
    if (state && viewer?.seek) { viewer.seek(state.frame); viewer.setCamera(state.camera); viewer.setSpeed(state.playbackRate); viewer.setLayers(state.layers); if (state.playing) viewer.play(); }
  };
  document.getElementById('menu-toggle').onclick = event => {
    const open = document.querySelector('.nav-links').classList.toggle('open');
    event.currentTarget.setAttribute('aria-expanded', String(open));
    event.currentTarget.innerHTML = open ? icons.close : icons.menu;
  };
}
function footer() {
  document.getElementById('site-footer').innerHTML = `<div class="wrap footer-row"><a href="#/" class="footer-brand">RinkSpace <span>by RinkScience Lab</span></a><div class="footer-links"><a href="#/technical">${tr('技术与数据说明','Technical & data notes')}</a><a href="#/about">${tr('关于研究室','About the lab')}</a><span>© 2026</span></div></div>`;
}

function home(row) {
  return `<section class="wrap home-hero"><div class="home-intro">
    <div class="hero-copy"><h1 class="database-home-title">RinkSpace · <wbr>${tr('花样滑冰赛事空间回放数据库','Figure Skating Spatial Replay Database')}</h1></div>
    <div class="hero-actions"><a class="button primary" href="#/database">${tr('进入比赛数据库','Enter the database')}${icons.arrow}</a></div></div>
    ${playerMarkup(row,tr,true)}
    <div class="hero-caption"><span>${tr('三维人体与双鞋刀空间回放','3D body and skate spatial replay')}</span>
    <a href="#/technical">${tr('了解技术路线','How it works')}</a></div></section>
    <section class="wrap home-database"><div class="section-heading"><h2>${tr('可用回放','Available replays')}</h2>
    <a class="text-link" href="#/database">${tr('查看数据库','Browse database')}</a></div>
    ${catalog.map(r=>`<a class="home-record" href="#/program/${esc(r.id)}"><div class="record-art"><img src="${esc(r.poster)}" alt=""></div>
    <div class="home-record-copy"><small>${esc(r.event_name)}</small><h3>${esc(r.title[lang])}</h3><p>${tr('人体 · 骨架 · 鞋刀','Body · Skeleton · Skates')}</p></div>
    <div class="record-stat"><span>${tr('时长','Duration')}</span><strong>${fmtTime(r.duration_seconds)}</strong></div>
    <span class="record-open">${tr('打开回放','Open replay')}</span></a>`).join('')}</section>`;
}

function database() {
  return `<div class="wrap database-page"><div class="page-heading"><div><h1>${tr('比赛数据库','Competition database')}</h1></div>
    <div class="database-total"><strong>${catalog.length}</strong><span>${tr('节目','Programmes')}</span></div></div>
    <div class="database-layout"><aside class="database-sidebar"><h2>${tr('数据类型','Data type')}</h2><div class="filter-buttons">
    ${[['all',tr('全部记录','All records')],['reconstruction',tr('比赛重建','Reconstructions')]].map(([type,label])=>
      `<button data-filter="${type}"><span>${label}</span><b>${catalog.filter(r=>type==='all'||r.data_kind===type).length}</b></button>`).join('')}</div></aside>
    <section class="database-results"><div class="search-toolbar"><label class="search-field">${icons.search}
    <input id="database-search" type="search" placeholder="${tr('搜索赛事、选手或节目…','Search event, athlete or programme…')}" aria-label="${tr('搜索数据库','Search database')}"><kbd>/</kbd></label>
    <button id="reset-search" class="icon-button" aria-label="${tr('清除筛选','Clear filters')}">${icons.reset}</button></div>
    <div class="results-heading"><span id="result-count" aria-live="polite"></span></div><div id="database-records"></div><div id="database-preview"></div></section></div></div>`;
}

function renderDatabaseResults() {
  viewer?.dispose();
  viewer=null;
  const preview=document.getElementById('database-preview');
  delete preview.dataset.programme;
  preview.replaceChildren();
  const q=databaseState.q.trim().toLowerCase();
  const rows=catalog.filter(row=>{
    const terms=[row.id,row.athlete_name,row.event_name,...Object.values(row.title),...row.tags];
    return (databaseState.type==='all'||databaseState.type===row.data_kind) && terms.join(' ').toLowerCase().includes(q);
  });
  document.getElementById('result-count').textContent=tr(`${rows.length} 条记录`,`${rows.length} record(s)`);
  document.querySelectorAll('[data-filter]').forEach(el=>{
    const active=el.dataset.filter===databaseState.type;
    el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active));
  });
  const target=document.getElementById('database-records');
  if(!rows.length){
    target.innerHTML=`<p class="empty-state">${tr('没有匹配的节目','No matching programmes')}</p>`;
    return;
  }
  target.innerHTML=rows.map(row=>`<article class="motion-record">
    <a class="motion-cover" href="#/program/${esc(row.id)}"><img src="${esc(row.poster)}" alt="${esc(row.title[lang])}"></a>
    <div><small>${esc(row.event_name)} · ${esc(row.country)}</small><h2><a href="#/program/${esc(row.id)}">${esc(row.title[lang])}</a></h2>
    <p>${esc(row.category[lang])} · ${fmtTime(row.duration_seconds)}</p></div>
    <div class="motion-record-actions"><button class="button secondary" data-preview="${esc(row.id)}">${tr('在此回放','Preview here')}</button>
    <a href="#/program/${esc(row.id)}">${tr('节目详情','Programme details')}</a></div></article>`).join('');
  target.querySelectorAll('[data-preview]').forEach(b=>b.onclick=()=>openDatabaseReplay(catalog.find(r=>r.id===b.dataset.preview)));
}

function openDatabaseReplay(row,restore) {
  viewer?.dispose();
  const panel=document.getElementById('database-preview');
  panel.innerHTML=playerMarkup(row,tr,true);
  viewer=mountReplay(panel.firstElementChild,row,new URLSearchParams(),tr,restore);
  panel.dataset.programme=row.id;
}
function updateDatabase() {
  renderDatabaseResults();
  const params = new URLSearchParams();
  if (databaseState.q) params.set('q',databaseState.q);
  if (databaseState.type !== 'all') params.set('type',databaseState.type);
  history.replaceState(null,'',`#/database${params.size?'?'+params:''}`);
}
function initDatabase(params) {
  databaseState.q = params.get('q') || '';
  databaseState.type = ['all','reconstruction'].includes(params.get('type')) ? params.get('type') : 'all';
  document.getElementById('database-search').value = databaseState.q;
  renderDatabaseResults();
  document.getElementById('database-search').oninput = event => { databaseState.q = event.target.value; updateDatabase(); };
  document.querySelectorAll('[data-filter]').forEach(el => el.onclick = () => { databaseState.type = el.dataset.filter; updateDatabase(); });
  document.getElementById('reset-search').onclick = () => { databaseState = {q:'',type:'all'}; document.getElementById('database-search').value = ''; updateDatabase(); document.getElementById('database-search').focus(); };
}
function program() {
  return `<div class="wrap replay-page"><div class="breadcrumbs"><a href="#/database">${tr('比赛数据库','Database')}</a><span>/</span><span>${tr('合成演示','Synthetic demo')}</span></div><div class="replay-heading"><div><div class="title-with-badge"><h1>${tr('空间回放示例','Spatial replay demo')}</h1>${badge()}</div><p>${tr('程序生成轨迹与示意人体 · 不对应真实选手或赛事','Generated trajectory and illustrative figure · No real athlete or event')}</p></div><button class="button secondary small" id="share-moment">${icons.share}${tr('分享此刻','Share moment')}</button></div><div id="share-fallback"></div><div class="replay-layout"><section id="player" class="player" tabindex="0" aria-label="${tr('空间回放器，空格播放，左右方向键逐帧','Spatial replay. Space to play, arrow keys to step.')}"><div class="player-toolbar"><div class="camera-buttons" aria-label="${tr('视角','Camera view')}">${[['perspective',tr('自由视角','Orbit')],['top',tr('俯视','Top')],['follow',tr('跟随','Follow')]].map(([value,label])=>`<button data-camera="${value}" class="${value==='perspective'?'active':''}" aria-pressed="${value==='perspective'}">${label}</button>`).join('')}</div><button class="icon-button" id="reset-camera" aria-label="${tr('重置视角','Reset camera')}" title="${tr('重置视角','Reset camera')}">${icons.reset}</button></div><div class="program-canvas-wrap"><canvas id="program-canvas" tabindex="0" aria-label="${tr('合成冰场回放，可拖动旋转，聚焦后滚轮缩放','Synthetic rink replay. Drag to orbit; scroll while focused to zoom.')}"></canvas><div id="quality-overlay" class="quality-overlay"><span></span>${tr('缺测区间 · 当前帧无位置数据','Missing interval · No position for this frame')}</div><div class="canvas-hint">${tr('拖动旋转 · 双击复位','Drag to orbit · Double-click to reset')}</div></div><div class="timeline-area"><div class="timeline-track"><div class="timeline-fill" id="timeline-fill"></div><div class="timeline-gap" title="${tr('28–31 秒缺测','Missing: 28–31 seconds')}"></div><input id="timeline" type="range" min="0" max="4499" value="600" step="1" aria-label="${tr('回放时间轴','Replay timeline')}"></div><div class="timeline-ticks">${[0,15,30,45,60,75,90].map(s=>`<span>${fmtTime(s)}</span>`).join('')}</div><div class="playback-controls"><div class="transport"><button class="icon-button frame-button" id="frame-prev" aria-label="${tr('上一帧','Previous frame')}">${icons.prev}</button><button class="play-button" id="play-toggle" aria-label="${tr('播放','Play')}">${icons.play}</button><button class="icon-button frame-button" id="frame-next" aria-label="${tr('下一帧','Next frame')}">${icons.next}</button><span class="playback-time"><strong id="program-time" class="mono">00:12.00</strong><span class="mono"> / 01:30</span></span></div><div class="playback-right"><span class="frame-counter">${tr('帧','FRAME')} <b id="metric-frame" class="mono">600</b></span><select id="play-speed" aria-label="${tr('播放速度','Playback speed')}"><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></div></div></div></section><aside class="replay-sidebar"><div class="sidebar-section"><h2>${tr('显示图层','Display layers')}</h2><div class="layer-controls">${[['trajectory',tr('完整轨迹','Full trajectory')],['trail',tr('运动尾迹','Motion trail')],['body',tr('示意人体','Illustrative figure')],['grid',tr('冰场网格','Rink grid')]].map(([key,label])=>`<label><span>${label}</span><input type="checkbox" data-layer="${key}" checked><span class="toggle" aria-hidden="true"></span></label>`).join('')}</div></div><div class="sidebar-section sample-section"><div class="sidebar-title"><h2>${tr('演示数据','Demo data')}</h2><span class="version">v0.1</span></div><dl class="sample-metadata"><div><dt>${tr('时长','Duration')}</dt><dd>90 s</dd></div><div><dt>${tr('采样率','Sampling')}</dt><dd>50 fps</dd></div><div><dt>${tr('总帧数','Frames')}</dt><dd>4,500</dd></div></dl><button class="gap-jump" data-seek="28"><span class="gap-square"></span><span>${tr('缺测区间','Missing interval')}<strong>00:28 — 00:31</strong></span>${icons.chevron}</button></div><div class="sidebar-section export-section"><h2>${tr('导出演示数据','Export demo data')}</h2><div class="export-actions"><button id="download-json">${icons.download}JSON</button><button id="download-csv">${icons.download}CSV</button></div><p>${tr('仅供界面测试，保留合成标记与缺测空值。','For interface testing. Synthetic labels and missing values are preserved.')}</p></div></aside></div><div class="replay-bottom"><details class="frame-details"><summary><span>${tr('当前帧数据','Current-frame data')}</span><span class="synthetic-inline">${tr('合成值 · 非实测','SYNTHETIC · NOT MEASURED')} <b>+</b></span></summary><div class="frame-metrics"><div><span>${tr('状态','STATUS')}</span><strong id="metric-status">${tr('合成','synthetic')}</strong></div><div><span>X / m</span><strong id="metric-x" class="mono">—</strong></div><div><span>Y / m</span><strong id="metric-y" class="mono">—</strong></div><div><span>${tr('速度','SPEED')} / m·s⁻¹</span><strong id="metric-speed" class="mono">—</strong></div></div><p>${tr('位置为合成根节点的冰面投影，不是人体质心；数值不用于选手表现评价。','Position is a synthetic root-point projection, not body centre of mass. Values do not assess athlete performance.')}</p></details><div class="replay-help"><span><kbd>Space</kbd> ${tr('播放 / 暂停','Play / pause')} <kbd>←</kbd><kbd>→</kbd> ${tr('逐帧','Frame step')}</span><a href="#/technical">${tr('技术与数据说明','Technical & data notes')} ↗</a></div></div></div>`;
}
function updateState(state) {
  document.getElementById('program-time').textContent = fmtTime(state.time,true);
  const timeline = document.getElementById('timeline'); timeline.value = state.frame;
  timeline.setAttribute('aria-valuetext',`${tr('第 ','Frame ')}${state.frame} · ${fmtTime(state.time,true)}`);
  document.getElementById('timeline-fill').style.width = `${state.frame / 4499 * 100}%`;
  const play = document.getElementById('play-toggle'); play.innerHTML = state.playing ? icons.pause : icons.play;
  play.setAttribute('aria-label',state.playing ? tr('暂停','Pause') : tr('播放','Play'));
  document.getElementById('metric-speed').textContent = state.speed === null ? '—' : state.speed.toFixed(2);
  document.getElementById('metric-x').textContent = state.position === null ? '—' : state.position[0].toFixed(2);
  document.getElementById('metric-y').textContent = state.position === null ? '—' : state.position[1].toFixed(2);
  document.getElementById('metric-frame').textContent = state.frame;
  document.getElementById('metric-status').textContent = state.quality === 'missing' ? tr('缺测','missing') : tr('合成','synthetic');
  document.getElementById('quality-overlay').classList.toggle('show',state.quality === 'missing');
  document.getElementById('play-speed').value = String(state.playbackRate);
  document.querySelectorAll('[data-layer]').forEach(el => el.checked = Boolean(state.layers[el.dataset.layer]));
  document.querySelectorAll('[data-camera]').forEach(el => { const active = el.dataset.camera === state.camera; el.classList.toggle('active',active); el.setAttribute('aria-pressed',String(active)); });
}
function download(filename, data, type) {
  const url = URL.createObjectURL(new Blob([data],{type}));
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
function initProgram(params) {
  viewer = new RinkViewer(document.getElementById('program-canvas'),{initialFrame:600,showStatusBadge:false,onFrame:updateState});
  if (params.has('t') && Number.isFinite(Number(params.get('t')))) viewer.seek(Math.round(Number(params.get('t'))*50));
  if (['perspective','top','follow'].includes(params.get('view'))) viewer.setCamera(params.get('view'));
  document.getElementById('play-toggle').onclick = () => viewer.toggle();
  document.getElementById('frame-prev').onclick = () => viewer.step(-1);
  document.getElementById('frame-next').onclick = () => viewer.step(1);
  document.getElementById('timeline').oninput = event => { viewer.pause(); viewer.seek(+event.target.value); };
  document.getElementById('play-speed').onchange = event => viewer.setSpeed(+event.target.value);
  document.getElementById('reset-camera').onclick = () => viewer.resetCamera();
  document.querySelectorAll('[data-camera]').forEach(el => el.onclick = () => viewer.setCamera(el.dataset.camera));
  document.querySelectorAll('[data-layer]').forEach(el => el.onchange = () => viewer.setLayers({[el.dataset.layer]:el.checked}));
  document.querySelectorAll('[data-seek]').forEach(el => el.onclick = () => { viewer.pause(); viewer.seek(+el.dataset.seek*50); document.querySelector('.frame-details').open = true; });
  document.getElementById('player').onkeydown = event => {
    if (['INPUT','SELECT','TEXTAREA','BUTTON','A'].includes(event.target.tagName)) return;
    if (event.code === 'Space') { event.preventDefault(); viewer.toggle(); }
    if (['ArrowRight','ArrowLeft'].includes(event.code)) { event.preventDefault(); viewer.step(event.code === 'ArrowRight' ? 1 : -1); }
  };
  document.getElementById('share-moment').onclick = async () => {
    const state = viewer.getState(); const url = new URL(location.href);
    url.hash = `/program/synthetic-study-001?t=${state.time.toFixed(2)}&view=${state.camera}`;
    try { await navigator.clipboard.writeText(url.href); toast(tr('已复制当前时间与视角的链接','Copied a link to this time and view')); }
    catch { document.getElementById('share-fallback').innerHTML = `<label class="share-fallback">${tr('复制此链接','Copy this link')}<input id="share-url" readonly aria-label="${tr('当前时刻链接','Link to this moment')}"></label>`; const input = document.getElementById('share-url'); input.value = url.href; input.select(); }
  };
  document.getElementById('download-json').onclick = () => {
    const payload = {...SYNTHETIC_VIEWER_METADATA,download_schema_version:'rinkscience.viewer-demo.v0.1',warning:'SYNTHETIC INTERACTION DEMO — NOT ATHLETE MEASUREMENT',coordinate_system:{origin:'rink center',x:'long side',y:'short side',z:'up',units:'m (synthetic assumption)'},trajectory_semantics:'synthetic_root_vertical_projection',frames:viewer.getFrames()};
    download('rinkspace_synthetic_study_001.json',JSON.stringify(payload,null,2),'application/json'); toast(tr('已导出 4,500 帧合成数据','Exported 4,500 synthetic frames'));
  };
  document.getElementById('download-csv').onclick = () => {
    const rows = ['data_kind,frame_index0,timestamp_s,x_m,y_m,z_m,speed_m_s,status'];
    for (const frame of viewer.getFrames()) rows.push(['synthetic',frame.frame,frame.time.toFixed(2),...(frame.position ? frame.position.map(n=>n.toFixed(6)) : ['','','']),frame.speed === null ? '' : frame.speed.toFixed(6),frame.quality].join(','));
    download('rinkspace_synthetic_trajectory.csv',rows.join('\r\n'),'text/csv;charset=utf-8'); toast(tr('已导出 CSV，保留缺测空值','Exported CSV with missing values preserved'));
  };
  updateState(viewer.getState());
}

function reconstruction(row,params,restore){
  main.innerHTML=`<article class="wrap replay-page"><div class="breadcrumbs"><a href="#/database">${tr('比赛数据库','Database')}</a> / ${esc(row.event_name)}</div>
    <h1>${esc(row.title[lang])}</h1><p class="motion-subtitle">${esc(row.event_name)} · ${esc(row.category[lang])} · ${fmtTime(row.duration_seconds)}</p>
    ${playerMarkup(row,tr)}
    <section class="motion-note"><details class="motion-note-drawer"><summary>${tr('重建说明与资料来源','Reconstruction notes & source')}</summary>
    <p>${esc(row.note[lang])}</p>
    <p>${tr('结果版本','Result version')} <code>${esc(params.get('v')||row.version)}</code> · ${tr('原片起点','Source start')} ${fmtTime(row.source_start,true)} · <a href="${esc(row.source_url)}" target="_blank" rel="noreferrer">${tr('观看原片','Source video')}</a></p></details></section></article>`;
  viewer=mountReplay(main.querySelector('.motion-player'),row,params,tr,restore);
  document.title=row.title[lang]+' — RinkSpace';
}
function render(scroll = true, restore = {}, previewId = null) {
  if (viewer) { viewer.dispose(); viewer = null; }
  const hash = location.hash.slice(1) || '/'; const delimiter = hash.indexOf('?');
  activeRoute = delimiter < 0 ? hash : hash.slice(0,delimiter); const params = new URLSearchParams(delimiter < 0 ? '' : hash.slice(delimiter+1));
  header(); footer(); document.body.dataset.page = activeRoute.startsWith('/program/') ? 'replay' : activeRoute === '/' ? 'home' : 'other';
  const row = catalog.find(r => activeRoute === '/program/'+r.id);
  if ((!catalog.length) && (activeRoute === '/' || ['/database','/archive'].includes(activeRoute) || activeRoute.startsWith('/program/') && !activeRoute.endsWith('/synthetic-study-001'))) {
    main.innerHTML = `<div class="wrap empty-state"><h1>${tr('节目目录暂时无法读取','Programme catalog unavailable')}</h1></div>`;
  }
  else if (row) { reconstruction(row,params,restore); }
  else if (activeRoute === '/' || activeRoute === '') { main.innerHTML = home(catalog[0]); viewer=mountReplay(main.querySelector('.motion-player'),catalog[0],params,tr,restore); document.title = tr('RinkSpace · 花样滑冰赛事空间回放数据库','RinkSpace · Figure Skating Spatial Replay Database'); }
  else if (['/database','/archive'].includes(activeRoute)) { main.innerHTML = database(); initDatabase(params); const preview=catalog.find(r=>r.id===previewId); if(preview)openDatabaseReplay(preview,restore); document.title = `${tr('比赛数据库','Competition database')} — RinkSpace`; }
  else if (activeRoute === '/program/synthetic-study-001') { main.innerHTML = program(); initProgram(params); document.title = `${tr('空间回放示例','Spatial replay demo')} — RinkSpace`; }
  else {
    main.innerHTML = renderEditorial(activeRoute,tr) || `<div class="wrap not-found"><span class="page-kicker">404 / NOT FOUND</span><h1>${tr('没有找到这个页面','Page not found')}</h1><p>${tr('从数据库继续探索。','Continue exploring in the database.')}</p><a class="button primary" href="#/database">${tr('进入数据库','Open database')}${icons.arrow}</a></div>`;
    document.title = `${main.querySelector('h1')?.textContent || 'RinkSpace'} — RinkSpace`;
  }
  if (scroll) window.scrollTo({top:0,behavior:'instant'});
}
try {
  const response = await fetch('./data/catalog.json'); if (!response.ok) throw new Error('Catalog unavailable'); catalog = await response.json();
} catch {
  catalog = [];
}
window.addEventListener('hashchange',() => render(true));
document.addEventListener('keydown',event => { if (event.key === '/' && ['/database','/archive'].includes(activeRoute) && !['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName)) { event.preventDefault(); document.getElementById('database-search')?.focus(); } if (event.key === 'Escape') { const menu = document.querySelector('.nav-links.open'); if (menu) document.getElementById('menu-toggle').click(); } });
document.querySelector('.skip-link').onclick = event => { event.preventDefault(); main.focus(); main.scrollIntoView({block:'start'}); };
render(false);
