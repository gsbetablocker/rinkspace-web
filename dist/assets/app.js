import { RinkViewer, SYNTHETIC_VIEWER_METADATA } from './viewer.js';
import { renderEditorial } from './content.js';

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
function rinkSVG() {
  return `<svg viewBox="0 0 360 180" fill="none" role="img" aria-label="${tr('示意冰场与合成轨迹','Illustrative rink and synthetic path')}"><rect x="15" y="18" width="330" height="144" rx="48" fill="#fff" stroke="#b8cbe7"/><path d="M180 18v144M112 18v144M248 18v144" stroke="#d9e5f8"/><circle cx="180" cy="90" r="24" stroke="#dae5f4"/><path d="M68 118C20 58 104 30 176 61s151 75 105 90S103 98 136 68s117-2 164 41" stroke="#b9cffc" stroke-width="2"/><path d="M136 68c28-25 84-7 125 19s48 37 39 22" stroke="#175cff" stroke-width="3" stroke-linecap="round"/><circle cx="300" cy="109" r="5" fill="#175cff" stroke="white" stroke-width="2"/></svg>`;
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
    render(false);
    if (state && viewer) { viewer.seek(state.frame); viewer.setCamera(state.camera); viewer.setSpeed(state.playbackRate); viewer.setLayers(state.layers); if (state.playing) viewer.play(); }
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
function home() {
  return `<section class="wrap home-hero"><div class="home-intro"><div class="hero-copy"><h1 class="database-home-title">RinkSpace · <wbr>${tr('花样滑冰赛事空间回放数据库','Figure Skating Spatial Replay Database')}</h1></div><div class="hero-actions"><a class="button primary" href="#/database">${tr('进入比赛数据库','Enter the database')}${icons.arrow}</a></div></div><div class="hero-visual"><div class="visual-heading"><span>${tr('空间回放','SPATIAL REPLAY')} <b>/ 001</b></span>${badge()}</div><div class="hero-canvas-wrap"><canvas id="hero-canvas" tabindex="0" aria-label="${tr('可拖动旋转的合成冰场回放','Drag to rotate the synthetic rink replay')}"></canvas><div class="canvas-hint">${icons.cube}${tr('拖动旋转冰场','Drag to rotate the rink')}</div></div><div class="hero-transport"><button class="hero-play icon-button" id="hero-play" aria-label="${tr('播放演示','Play demo')}">${icons.play}</button><span id="hero-time" class="mono">00:12 <span>/ 01:30</span></span><div class="mini-track"><i id="hero-progress"></i><b title="28–31s"></b></div><a href="#/program/synthetic-study-001" class="open-replay-link">${tr('打开完整回放','Open full replay')}${icons.diagonal}</a></div></div><div class="hero-caption"><span>${tr('当前预览为合成演示，不对应真实选手或赛事。','This preview is synthetic and does not represent a real athlete or event.')}</span><a href="#/technical">${tr('了解回放技术','How the replay works')} ↗</a></div></section><section class="wrap home-database"><div class="section-heading"><h2>${tr('可用回放','Available replays')}</h2><a class="text-link" href="#/database">${tr('查看数据库','View database')}${icons.arrow}</a></div><a class="home-record" href="#/program/synthetic-study-001"><div class="record-art">${rinkSVG()}</div><div class="home-record-copy">${badge()}<h3>${tr('空间回放示例','Spatial replay demo')}</h3><p>${tr('自由视角 · 俯视 · 跟随 · 逐帧播放','Orbit · Top view · Follow · Frame stepping')}</p></div><div class="record-stat"><span>${tr('时长','DURATION')}</span><strong>01:30</strong></div><span class="record-open">${tr('打开回放','Open replay')}${icons.diagonal}</span></a></section>`;
}
function database() {
  return `<div class="wrap database-page"><div class="page-heading"><div><div class="page-kicker">RINKSPACE DATABASE</div><h1>${tr('比赛数据库','Competition database')}</h1><p>${tr('查找节目，进入空间回放。','Find a performance. Step into its replay.')}</p></div><div class="database-total"><strong>${catalog.length.toString().padStart(2,'0')}</strong><span>${tr('当前可用记录','AVAILABLE RECORDS')}</span></div></div><div class="database-notice"><span class="status-dot"></span><p>${tr('当前版本仅开放合成演示，暂无真实比赛记录。','This version contains synthetic demos only. No real competition records are available.')}</p><a href="#/technical">${tr('数据说明','Data notes')} ↗</a></div><div class="database-layout"><aside class="database-sidebar"><h2>${tr('数据类型','DATA TYPE')}</h2><div class="filter-buttons">${[['all',tr('全部记录','All records'),catalog.length],['released',tr('比赛记录','Competition records'),catalog.filter(r=>r.data_kind==='released').length],['synthetic',tr('合成演示','Synthetic demos'),catalog.filter(r=>r.data_kind==='synthetic').length]].map(([type,label,count])=>`<button data-filter="${type}" class="${databaseState.type===type?'active':''}" aria-pressed="${databaseState.type===type}"><span>${label}</span><b>${count}</b></button>`).join('')}</div></aside><section class="database-results" aria-label="${tr('数据库记录','Database records')}"><div class="search-toolbar"><label class="search-field">${icons.search}<input type="search" id="database-search" value="${esc(databaseState.q)}" placeholder="${tr('搜索赛事、选手或节目…','Search event, athlete or performance…')}" aria-label="${tr('搜索数据库','Search database')}" autocomplete="off"><kbd>/</kbd></label><button class="icon-button reset-search" id="reset-search" title="${tr('清除筛选','Clear filters')}" aria-label="${tr('清除筛选','Clear filters')}">${icons.reset}</button></div><div class="results-heading"><span id="result-count" aria-live="polite"></span><span>${tr('节目 / 空间回放','PERFORMANCE / SPATIAL REPLAY')}</span></div><div id="database-records"></div></section></div></div>`;
}
function renderDatabaseResults() {
  const query = databaseState.q.trim().toLowerCase();
  const rows = catalog.filter(row => {
    const haystack = [row.id,...Object.values(row.title || {}),...Object.values(row.description || {}),...(row.tags || []),row.athlete_name,row.event_name].filter(Boolean).join(' ').toLowerCase();
    return (databaseState.type === 'all' || row.data_kind === databaseState.type) && (!query || haystack.includes(query));
  });
  document.getElementById('result-count').textContent = tr(`${rows.length} 条记录`,`${rows.length} ${rows.length===1?'record':'records'}`);
  document.querySelectorAll('[data-filter]').forEach(el => { const active = el.dataset.filter === databaseState.type; el.classList.toggle('active',active); el.setAttribute('aria-pressed',String(active)); });
  const target = document.getElementById('database-records');
  if (!rows.length) {
    const emptyCompetition = !query && databaseState.type === 'released';
    target.innerHTML = `<div class="empty-state"><div>${emptyCompetition?icons.frames:icons.search}</div><h2>${emptyCompetition?tr('真实比赛记录尚未上线','No competition records yet'):tr('没有找到匹配的记录','No matching records')}</h2><p>${emptyCompetition?tr('先体验合成演示中的空间回放。','Explore the replay with the synthetic demo.'):tr('试试“合成”或“demo”，或清除当前筛选。','Try “synthetic” or “demo”, or clear your filters.')}</p><button class="button secondary" id="clear-results">${emptyCompetition?tr('查看合成演示','View synthetic demo'):tr('清除筛选','Clear filters')}${icons.arrow}</button></div>`;
    document.getElementById('clear-results').onclick = () => { databaseState = {q:'',type:emptyCompetition?'synthetic':'all'}; document.getElementById('database-search').value = ''; updateDatabase(); };
  } else {
    target.innerHTML = `<div class="record-table"><div class="table-header"><span>${tr('节目','PERFORMANCE')}</span><span>${tr('赛事 / 选手','EVENT / ATHLETE')}</span><span>${tr('时长','DURATION')}</span><span></span></div>${rows.map(row => `<a class="database-record" href="#/program/${esc(row.id)}"><div class="record-identity"><div class="table-art">${rinkSVG()}</div><div><h2>${esc(row.title?.[lang] || row.title?.zh || row.id)}</h2>${badge()}<span class="record-id">${esc(row.id)}</span></div></div><div class="record-event"><span>${tr('不适用','Not applicable')}</span><small>${tr('非真实比赛','Synthetic data')}</small></div><div class="record-duration mono">${fmtTime(row.duration_seconds || 90)}<small>${row.fps?.num || 50} fps</small></div><div class="table-open">${icons.diagonal}<span>${tr('回放','Replay')}</span></div></a>`).join('')}</div>`;
  }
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
  databaseState.type = ['all','released','synthetic'].includes(params.get('type')) ? params.get('type') : 'all';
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
function initHome() {
  viewer = new RinkViewer(document.getElementById('hero-canvas'),{compact:true,initialFrame:600,onFrame:state=>{
    document.getElementById('hero-time').innerHTML = `${fmtTime(state.time)} <span>/ 01:30</span>`;
    document.getElementById('hero-progress').style.width = `${state.time/90*100}%`;
    const button = document.getElementById('hero-play'); button.innerHTML = state.playing ? icons.pause : icons.play;
    button.setAttribute('aria-label',state.playing ? tr('暂停演示','Pause demo') : tr('播放演示','Play demo'));
  }});
  viewer.zoom = window.innerWidth > 680 ? 1.32 : 1;
  viewer.resize();
  document.getElementById('hero-play').onclick = () => viewer.toggle();
  document.getElementById('hero-canvas').onkeydown = event => { if (event.code === 'Space') { event.preventDefault(); viewer.toggle(); } if (['ArrowLeft','ArrowRight'].includes(event.code)) { event.preventDefault(); viewer.step(event.code === 'ArrowRight' ? 1 : -1); } };
}
function render(scroll = true) {
  if (viewer) { viewer.dispose(); viewer = null; }
  const hash = location.hash.slice(1) || '/'; const delimiter = hash.indexOf('?');
  activeRoute = delimiter < 0 ? hash : hash.slice(0,delimiter); const params = new URLSearchParams(delimiter < 0 ? '' : hash.slice(delimiter+1));
  header(); footer(); document.body.dataset.page = activeRoute.startsWith('/program/') ? 'replay' : activeRoute === '/' ? 'home' : 'other';
  if (activeRoute === '/' || activeRoute === '') { main.innerHTML = home(); initHome(); document.title = tr('RinkSpace · 花样滑冰赛事空间回放数据库','RinkSpace · Figure Skating Spatial Replay Database'); }
  else if (['/database','/archive'].includes(activeRoute)) { main.innerHTML = database(); initDatabase(params); document.title = `${tr('比赛数据库','Competition database')} — RinkSpace`; }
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
  catalog = [{id:'synthetic-study-001',data_kind:'synthetic',title:{zh:'空间回放示例',en:'Spatial replay demo'},description:{zh:'程序生成的合成轨迹',en:'Generated synthetic trajectory'},tags:['synthetic','demo','空间','合成','演示','sample'],duration_seconds:90,fps:{num:50,den:1}}];
}
window.addEventListener('hashchange',() => render(true));
document.addEventListener('keydown',event => { if (event.key === '/' && ['/database','/archive'].includes(activeRoute) && !['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName)) { event.preventDefault(); document.getElementById('database-search')?.focus(); } if (event.key === 'Escape') { const menu = document.querySelector('.nav-links.open'); if (menu) document.getElementById('menu-toggle').click(); } });
document.querySelector('.skip-link').onclick = event => { event.preventDefault(); main.focus(); main.scrollIntoView({block:'start'}); };
render(false);
