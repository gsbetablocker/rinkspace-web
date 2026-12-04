const views = ['follow', 'full', 'top', 'side'];
const rates = [0.25, 0.5, 1, 2];
const clamp = (n, max) => Math.min(max, Math.max(0, Math.round(Number(n) || 0)));
const format = seconds => {
  const centis = Math.round(seconds * 100);
  return Math.floor(centis / 6000) + ':' + String(Math.floor(centis / 100) % 60).padStart(2, '0') + '.' + String(centis % 100).padStart(2, '0');
};
const formatShort = seconds => {
  const total = Math.round(seconds);
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
};
const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rangeValue = (runs, frame) => runs.find(([a, b]) => a <= frame && frame < b)?.[2];
const xyz = values => Array.from(values, x => x.toFixed(3)).join(' / ');

function speedCssColor(kmh) {
  // Smooth color scale harmonized with the 3D ice ribbon:
  // 0 km/h cool glacier blue -> 10 km/h aqua teal -> 19 km/h warm amber -> 28+ km/h coral orange
  const stops = [
    [0,  [148, 212, 246]],
    [10, [68,  218, 198]],
    [19, [248, 198, 72]],
    [28, [252, 114, 88]],
  ];
  const v = Math.max(0, Number(kmh) || 0);
  for (let i = 0; i < stops.length - 1; i++) {
    const [k0, c0] = stops[i];
    const [k1, c1] = stops[i + 1];
    if (v <= k1 || i === stops.length - 2) {
      const t = Math.min(1, Math.max(0, (v - k0) / (k1 - k0)));
      const r = Math.round(c0[0] + (c1[0] - c0[0]) * t);
      const g = Math.round(c0[1] + (c1[1] - c0[1]) * t);
      const b = Math.round(c0[2] + (c1[2] - c0[2]) * t);
      return `rgb(${r}, ${g}, ${b})`;
    }
  }
  return 'rgb(148, 212, 246)';
}

const icon = (body, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICONS = {
  play: icon('<path d="M7.5 5.25 18.75 12 7.5 18.75Z" fill="currentColor" stroke="none"/>', 22),
  playHero: icon('<path d="M8.5 5.5 19.5 12 8.5 18.5Z" fill="currentColor" stroke="none"/>', 34),
  pause: icon('<rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/>', 22),
  prev: icon('<path d="M6 6v12"/><path d="M18 6.5 9.5 12 18 17.5Z" fill="currentColor" stroke="none"/>', 18),
  next: icon('<path d="M18 6v12"/><path d="M6 6.5 14.5 12 6 17.5Z" fill="currentColor" stroke="none"/>', 18),
  layers: icon('<path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>', 18),
  help: icon('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.7.9c0 1.6-2.3 2.1-2.3 3.4"/><circle cx="12" cy="17.2" r="0.6" fill="currentColor"/>', 18),
  share: icon('<path d="M4 12v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>', 18),
  check: icon('<path d="m5 12 4.5 4.5L19 7"/>', 18),
  fsEnter: icon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 19),
  fsExit: icon('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>', 19),
  orbit: icon('<path d="M21 12a9 9 0 1 1-9-9"/><path d="M12 3c2.5 2.4 4 5.6 4 9s-1.5 6.6-4 9"/><path d="M3 12h18"/><path d="m17 3 4 1-1 4"/>', 15),
  pan: icon('<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>', 15),
  zoom: icon('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2M11 8v6M8 11h6"/>', 15),
};

export function playerMarkup(row, tr, compact = false) {
  const viewLabels = [tr('跟随', 'Follow'), tr('全场', 'Rink'), tr('俯视', 'Top'), tr('侧视', 'Side')];
  return `<section class="motion-player${compact ? ' motion-compact' : ''}" tabindex="0" aria-label="${tr('三维空间回放播放器', '3D spatial replay player')}">
    <div class="motion-stage">
      <img class="motion-poster" src="${esc(row.poster)}" alt="${tr('节目质心冰面轨迹预览图', 'Top view of the programme COM path')}">
      <canvas aria-label="${tr('三维冰场回放，可左键旋转、右键平移、滚轮缩放', '3D ice rink replay. Left-drag to orbit, right-drag to pan, scroll to zoom')}"></canvas>

      <div class="motion-top-hud">
        <div class="motion-top-left">
          <div class="motion-speed-hud" data-speed-hud title="${tr('人体模型质心水平滑速', 'Model COM horizontal speed')}">
            <span class="motion-speed-dot" data-speed-dot></span>
            <strong class="motion-speed-val" data-speed>0.0</strong>
            <span class="motion-speed-unit">km/h</span>
          </div>
          ${compact ? `<div class="motion-title-pill"><span>${esc(row.event_name)}</span><strong>${esc(row.title[tr('zh', 'en')])}</strong></div>` : ''}
        </div>
        <div class="motion-top-right">
          ${compact ? `<a class="motion-open-pill" href="#/program/${esc(row.id)}" data-open>${tr('完整节目页', 'Full view')} ↗</a>` : ''}
        </div>
      </div>

      <div class="motion-hero-overlay" data-hero-overlay>
        <button class="motion-hero-play" type="button" data-action="hero-play" aria-label="${tr('播放回放', 'Play replay')}" disabled>
          ${ICONS.playHero}
        </button>

        <div class="motion-guide-card" data-guide>
          <div class="motion-guide-head">${ICONS.orbit}<span>${tr('3D 自由视角 · 可随时旋转缩放细看动作', 'Interactive 3D Rink · Orbit & Zoom Freely')}</span></div>
          <div class="motion-guide-items motion-guide-mouse">
            <span>${ICONS.orbit}<b>${tr('左键拖动', 'Left drag')}</b> ${tr('旋转视角', 'Orbit')}</span>
            <span>${ICONS.pan}<b>${tr('右键拖动', 'Right drag')}</b> ${tr('平移冰场', 'Pan')}</span>
            <span>${ICONS.zoom}<b>${tr('滚轮', 'Scroll')}</b> ${tr('缩放远近', 'Zoom')}</span>
            <span class="motion-guide-keys"><kbd>Space</kbd> ${tr('播放', 'Play')} · <kbd>←</kbd><kbd>→</kbd> ${tr('逐帧', 'Step')} · <kbd>F</kbd> ${tr('全屏', 'Full')}</span>
          </div>
          <div class="motion-guide-items motion-guide-touch">
            <span>${ICONS.orbit}<b>${tr('单指拖动', '1-finger drag')}</b> ${tr('旋转视角', 'Orbit')}</span>
            <span>${ICONS.zoom}<b>${tr('双指捏合 / 拖动', '2-finger pinch')}</b> ${tr('缩放与平移', 'Zoom & pan')}</span>
          </div>
        </div>
      </div>

      <div class="motion-indicator" role="status">${tr('正在加载三维冰场…', 'Loading 3D rink…')}</div>

      <div class="motion-popover" data-popover hidden role="dialog" aria-label="${tr('显示图层与动作', 'Display & elements')}">
        <div class="motion-pop-section">
          <div class="motion-pop-title">${tr('显示图层', 'Display')}</div>
          <div class="motion-pop-toggles">
            <label><input type="checkbox" data-layer="body" checked><span>${tr('人体', 'Skater')}</span></label>
            <label><input type="checkbox" data-layer="shoes" checked><span>${tr('冰鞋', 'Skates')}</span></label>
            <label><input type="checkbox" data-layer="skeleton"><span>${tr('骨架', 'Skeleton')}</span></label>
            <label><input type="checkbox" data-layer="speed" checked><span>${tr('滑速显示', 'Speed HUD')}</span></label>
          </div>
        </div>
        <div class="motion-pop-section">
          <div class="motion-pop-title">${tr('质心冰面轨迹', 'COM ice path')}</div>
          <div class="motion-seg" role="group" aria-label="${tr('轨迹模式', 'Path mode')}">
            <button type="button" data-trail-mode="full" aria-pressed="true">${tr('全程', 'Full')}</button>
            <button type="button" data-trail-mode="recent" aria-pressed="false">${tr('尾迹', 'Trail')}</button>
            <button type="button" data-trail-mode="off" aria-pressed="false">${tr('关闭', 'Off')}</button>
          </div>
        </div>
        <div class="motion-pop-section" data-pop-elements hidden>
          <div class="motion-pop-title">${tr('跳转技术动作', 'Jump to element')}</div>
          <div class="motion-el-chips" data-el-chips></div>
        </div>
      </div>

      <div class="motion-popover motion-help-popover" data-help-popover hidden role="dialog" aria-label="${tr('视角与快捷键指南', 'Controls & shortcuts')}">
        <div class="motion-pop-section">
          <div class="motion-pop-title">${tr('3D 视角操作', '3D Camera Controls')}</div>
          <dl class="motion-help-list">
            <div><dt>${tr('左键按住拖动', 'Left-click drag')}</dt><dd>${tr('360° 旋转视角', 'Orbit 360°')}</dd></div>
            <div><dt>${tr('右键按住拖动', 'Right-click drag')}</dt><dd>${tr('平移冰场', 'Pan rink')}</dd></div>
            <div><dt>${tr('鼠标滚轮', 'Scroll wheel')}</dt><dd>${tr('缩放拉近 / 拉远', 'Zoom in / out')}</dd></div>
          </dl>
        </div>
        <div class="motion-pop-section">
          <div class="motion-pop-title">${tr('键盘快捷键', 'Keyboard Shortcuts')}</div>
          <dl class="motion-help-list">
            <div><dt><kbd>Space</kbd> / <kbd>K</kbd></dt><dd>${tr('播放 / 暂停', 'Play / Pause')}</dd></div>
            <div><dt><kbd>←</kbd> / <kbd>→</kbd></dt><dd>${tr('上一帧 / 下一帧', 'Previous / Next frame')}</dd></div>
            <div><dt><kbd>1</kbd>–<kbd>4</kbd></dt><dd>${tr('跟随 / 全场 / 俯视 / 侧视', 'Follow / Rink / Top / Side')}</dd></div>
            <div><dt><kbd>R</kbd></dt><dd>${tr('复位当前视角', 'Reset camera view')}</dd></div>
            <div><dt><kbd>F</kbd></dt><dd>${tr('进入 / 退出全屏', 'Toggle fullscreen')}</dd></div>
            <div><dt><kbd>?</kbd></dt><dd>${tr('显示 / 隐藏操作说明', 'Toggle this guide')}</dd></div>
          </dl>
        </div>
      </div>

      <div class="motion-chrome" data-chrome>
        <div class="motion-scrub" data-scrub>
          <div class="motion-scrub-tip" data-scrub-tip hidden></div>
          <div class="motion-scrub-track">
            <div class="motion-scrub-markers" data-markers></div>
            <div class="motion-scrub-fill" data-fill></div>
            <div class="motion-scrub-thumb" data-thumb></div>
          </div>
          <input class="motion-timeline" data-timebar type="range" min="0" max="${row.frame_count - 1}" value="0" aria-label="${tr('节目进度', 'Programme timeline')}">
        </div>

        <div class="motion-bar">
          <div class="motion-bar-left">
            <button class="motion-icon-btn motion-play-btn" type="button" data-action="play" aria-label="${tr('播放', 'Play')}" title="${tr('播放 / 暂停 (Space)', 'Play / Pause (Space)')}" disabled>${ICONS.play}</button>
            <button class="motion-icon-btn" type="button" data-action="prev" aria-label="${tr('上一帧', 'Previous frame')}" title="${tr('上一帧 (←)', 'Previous frame (←)')}">${ICONS.prev}</button>
            <button class="motion-icon-btn" type="button" data-action="next" aria-label="${tr('下一帧', 'Next frame')}" title="${tr('下一帧 (→)', 'Next frame (→)')}">${ICONS.next}</button>
            <span class="motion-time"><output data-time>0:00.00</output> <span class="motion-time-sep">/</span> <span class="motion-duration">${formatShort(row.duration_seconds)}</span></span>
          </div>

          <div class="motion-bar-right">
            <div class="motion-views" role="group" aria-label="${tr('机位视角', 'Camera view')}">
              ${views.map((v, i) => `<button type="button" data-view="${v}" aria-pressed="${v === 'follow'}">${viewLabels[i]}</button>`).join('')}
            </div>
            <button class="motion-text-btn" type="button" data-action="rate" aria-label="${tr('播放倍速', 'Playback speed')}" title="${tr('切换播放倍速', 'Cycle playback speed')}">1×</button>
            <button class="motion-icon-btn" type="button" data-action="menu" aria-expanded="false" aria-label="${tr('显示图层与动作', 'Display & elements')}" title="${tr('显示图层与动作跳转', 'Display & elements')}">${ICONS.layers}</button>
            <button class="motion-icon-btn" type="button" data-action="help" aria-expanded="false" aria-label="${tr('操作与快捷键说明', 'Controls & shortcuts')}" title="${tr('操作与快捷键说明 (?)', 'Controls & shortcuts (?)')}">${ICONS.help}</button>
            ${compact ? '' : `<button class="motion-icon-btn" type="button" data-action="share" aria-label="${tr('复制当前帧链接', 'Copy link to moment')}" title="${tr('复制当前帧链接', 'Copy link to moment')}">${ICONS.share}</button>`}
            <button class="motion-icon-btn" type="button" data-action="fullscreen" aria-label="${tr('全屏播放', 'Fullscreen')}" title="${tr('全屏 (F)', 'Fullscreen (F)')}">${ICONS.fsEnter}</button>
          </div>
        </div>
      </div>
    </div>
    <div class="motion-share-fallback" data-share></div>
    ${compact ? '' : `<details class="motion-research"><summary>${tr('研究数据与下载', 'Research data & downloads')}</summary><div data-analysis></div></details>`}
  </section>`;
}

export function mountReplay(el, row, params, tr, restore = {}) {
  const find = s => el.querySelector(s), all = s => [...el.querySelectorAll(s)];
  const controller = new AbortController(), { signal } = controller;
  const stage = find('.motion-stage');
  const playBtn = find('[data-action="play"]');
  const heroOverlay = find('[data-hero-overlay]');
  const heroPlay = find('[data-action="hero-play"]');
  const guideCard = find('[data-guide]');
  const rateBtn = find('[data-action="rate"]');
  const menuBtn = find('[data-action="menu"]');
  const helpBtn = find('[data-action="help"]');
  const fsBtn = find('[data-action="fullscreen"]');
  const shareBtn = find('[data-action="share"]');
  const popover = find('[data-popover]');
  const helpPopover = find('[data-help-popover]');
  const bar = find('[data-timebar]');
  const fill = find('[data-fill]');
  const thumb = find('[data-thumb]');
  const scrub = find('[data-scrub]');
  const scrubTip = find('[data-scrub-tip]');
  const indicator = find('.motion-indicator');
  const details = find('details.motion-research');
  const canvas = find('canvas');
  const speedHud = find('[data-speed-hud]');
  const speedVal = find('[data-speed]');
  const speedDot = find('[data-speed-dot]');
  const version = params.get('v') || row.version;

  let scene, manifest, base, analysis, analysisRequest, raf = 0, anchor = 0, startFrame = 0;
  let hideTimer = 0, pseudoFs = false, heroDismissed = false, guideDismissed = false;

  const initLayers = {
    body: true,
    skeleton: false,
    shoes: true,
    speed: true,
    trail: true,
    trailMode: 'full',
    ...restore.layers,
  };
  const state = {
    frame: restore.frame ?? Number(params.get('frame') ?? Number(params.get('t') || 0) * row.fps.num),
    view: restore.view ?? params.get('view') ?? 'follow',
    rate: restore.rate ?? 1,
    playing: false,
    layers: initLayers,
  };
  state.frame = clamp(state.frame, row.frame_count - 1);
  if (!views.includes(state.view)) state.view = 'follow';

  function isFullscreen() {
    return document.fullscreenElement === el || document.webkitFullscreenElement === el || pseudoFs;
  }

  function syncFullscreenUI() {
    const fs = isFullscreen();
    el.classList.toggle('motion-fullscreen', fs);
    fsBtn.innerHTML = fs ? ICONS.fsExit : ICONS.fsEnter;
    fsBtn.setAttribute('aria-label', fs ? tr('退出全屏', 'Exit fullscreen') : tr('全屏播放', 'Fullscreen'));
    fsBtn.title = fs ? tr('退出全屏 (F / Esc)', 'Exit fullscreen (F / Esc)') : tr('全屏 (F)', 'Fullscreen (F)');
    wakeChrome();
    requestAnimationFrame(() => scene?.resize());
  }

  async function toggleFullscreen() {
    if (document.fullscreenElement === el) {
      await document.exitFullscreen?.();
      return;
    }
    if (document.webkitFullscreenElement === el) {
      document.webkitExitFullscreen?.();
      return;
    }
    if (pseudoFs) {
      pseudoFs = false;
      document.body.style.overflow = '';
      syncFullscreenUI();
      return;
    }
    try {
      if (el.requestFullscreen) await el.requestFullscreen();
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      else throw new Error('Fullscreen API unavailable');
    } catch {
      pseudoFs = true;
      document.body.style.overflow = 'hidden';
      syncFullscreenUI();
    }
  }

  function anyPopoverOpen() {
    return !popover.hidden || !helpPopover.hidden;
  }

  function wakeChrome() {
    el.classList.remove('motion-idle');
    clearTimeout(hideTimer);
    if (state.playing && !anyPopoverOpen()) {
      hideTimer = setTimeout(() => {
        if (state.playing && !anyPopoverOpen()) el.classList.add('motion-idle');
      }, 2600);
    }
  }

  function dismissGuide() {
    guideDismissed = true;
    if (guideCard) guideCard.hidden = true;
  }

  function findElementAt(frame) {
    if (!manifest?.elements) return null;
    for (const item of manifest.elements) {
      const end = item.end_frame ?? (item.frame + manifest.clock.fps * 3);
      if (frame >= item.frame && frame <= end) return item;
    }
    return null;
  }

  function moment() {
    const url = new URL(location.href);
    const query = new URLSearchParams({ v: version, frame: state.frame, view: state.view });
    if (scene) query.set('orbit', scene.getOrbit().join(','));
    url.hash = '/program/' + row.id + '?' + query;
    return url;
  }

  function updateScrubVisual(frame) {
    const max = Math.max(1, Number(bar.max));
    const pct = (frame / max) * 100;
    bar.value = frame;
    fill.style.width = pct + '%';
    thumb.style.left = pct + '%';
  }

  function draw(smooth = false) {
    if (!scene) return;
    const f = state.frame, c = manifest.clock;
    scene.setFrame(f, smooth);
    updateScrubVisual(f);
    find('[data-time]').value = format(f / c.fps);
    const valid = rangeValue(manifest.flags.valid, f);
    if (valid) {
      const kmh = (scene.speed[f] || 0) * 3.6;
      const col = speedCssColor(kmh);
      speedVal.textContent = kmh.toFixed(1);
      speedVal.style.color = col;
      speedDot.style.background = col;
      speedDot.style.boxShadow = `0 0 8px ${col}`;
    } else {
      speedVal.textContent = '—';
      speedVal.style.color = '';
      speedDot.style.background = '#8ea8bd';
      speedDot.style.boxShadow = 'none';
    }
    const open = find('[data-open]');
    if (open) open.href = moment().hash;
    if (details?.open && analysis) readFrame();
  }

  function syncPlayButtons() {
    playBtn.innerHTML = state.playing ? ICONS.pause : ICONS.play;
    playBtn.setAttribute('aria-pressed', String(state.playing));
    playBtn.setAttribute('aria-label', state.playing ? tr('暂停', 'Pause') : tr('播放', 'Play'));
    el.classList.toggle('motion-playing', state.playing);
    const atEnd = manifest && state.frame >= manifest.clock.frames - 1;
    const hideHero = state.playing || (heroDismissed && !atEnd);
    heroPlay.hidden = hideHero;
    if (guideCard) guideCard.hidden = guideDismissed || state.playing;
    if (heroOverlay) heroOverlay.hidden = hideHero && (guideDismissed || state.playing);
    wakeChrome();
  }

  function pause() {
    state.playing = false;
    cancelAnimationFrame(raf);
    syncPlayButtons();
  }

  function tick(now) {
    if (!state.playing || signal.aborted) return;
    const frame = clamp(startFrame + (now - anchor) * manifest.clock.fps * state.rate / 1000, manifest.clock.frames - 1);
    if (frame !== state.frame) {
      state.frame = frame;
      draw(true);
    }
    if (frame === manifest.clock.frames - 1) pause();
    else raf = requestAnimationFrame(tick);
  }

  function play() {
    if (!scene || state.playing || document.hidden) return;
    if (state.frame === manifest.clock.frames - 1) {
      state.frame = 0;
      draw(false);
    }
    dismissGuide();
    heroDismissed = true;
    anchor = performance.now();
    startFrame = state.frame;
    state.playing = true;
    syncPlayButtons();
    raf = requestAnimationFrame(tick);
  }

  function seek(frame) {
    dismissGuide();
    heroDismissed = true;
    pause();
    state.frame = clamp(frame, Number(bar.max));
    draw(false);
  }

  function selectView(v, animate = true) {
    state.view = v;
    scene?.setView(v, animate);
    all('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  }

  function setRate(r) {
    startFrame = state.frame;
    anchor = performance.now();
    state.rate = r;
    rateBtn.textContent = r + '×';
  }

  function refreshLayerControls() {
    all('[data-layer]').forEach(b => { b.checked = Boolean(state.layers[b.dataset.layer]); });
    const mode = state.layers.trailMode ?? (state.layers.trail ? 'full' : 'off');
    all('[data-trail-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.trailMode === mode)));
    if (speedHud) speedHud.hidden = !state.layers.speed;
    scene?.setLayers(state.layers);
  }

  function setPopoverOpen(open) {
    popover.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      helpPopover.hidden = true;
      helpBtn.setAttribute('aria-expanded', 'false');
    }
    wakeChrome();
  }

  function setHelpOpen(open) {
    helpPopover.hidden = !open;
    helpBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      popover.hidden = true;
      menuBtn.setAttribute('aria-expanded', 'false');
    }
    wakeChrome();
  }

  function populateElementsUI() {
    if (!manifest?.elements?.length) return;
    const max = Math.max(1, manifest.clock.frames - 1);
    const markers = find('[data-markers]');
    markers.innerHTML = manifest.elements.map(e => {
      const left = (e.frame / max) * 100;
      const end = e.end_frame ?? Math.min(max, e.frame + manifest.clock.fps * 2);
      const width = Math.max(0.7, ((end - e.frame) / max) * 100);
      return `<span class="motion-marker" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%" title="${esc(e.label)}"></span>`;
    }).join('');
    const chipsBox = find('[data-el-chips]');
    const chipsWrap = find('[data-pop-elements]');
    if (chipsBox && chipsWrap) {
      chipsWrap.hidden = false;
      chipsBox.innerHTML = manifest.elements.map(e =>
        `<button type="button" data-jump-frame="${e.frame}"><strong>${esc(e.label)}</strong><span>${formatShort(e.frame / manifest.clock.fps)}</span></button>`
      ).join('');
      chipsBox.querySelectorAll('[data-jump-frame]').forEach(b => {
        b.onclick = () => {
          seek(Number(b.dataset.jumpFrame));
          setPopoverOpen(false);
        };
      });
    }
  }

  function readFrame() {
    const f = state.frame, c = manifest.clock, sel = find('[data-point]');
    if (!sel || !analysis) return;
    const point = Number(sel.value);
    const address = (f * manifest.analysis.shape[1] + point) * 3;
    const position = rangeValue(manifest.flags.valid, f) ? xyz(analysis.subarray(address, address + 3)) : '—';
    find('[data-readout]').textContent = `${tr('帧', 'Frame')} #${f} · ${format(f / c.fps)} · XYZ ${position} m`;
  }

  async function loadAnalysis() {
    if (!details?.open || !manifest || analysisRequest) return;
    const box = find('[data-analysis]');
    if (analysis) { readFrame(); return; }
    box.textContent = tr('读取研究数据…', 'Loading research data…');
    try {
      analysisRequest = fetch(new URL(manifest.analysis.path, base), { signal });
      const res = await analysisRequest;
      if (!res.ok) throw Error();
      const buffer = await res.arrayBuffer();
      signal.throwIfAborted();
      if (buffer.byteLength !== manifest.analysis.bytes) throw Error();
      analysis = new Float32Array(buffer);
      const defaultIdx = manifest.analysis.points.indexOf('model_com');
      box.innerHTML = `<div class="motion-research-grid">
        <label>${tr('采样点坐标', 'Point coordinates')} <select data-point>${manifest.analysis.points.map((p, idx) => `<option value="${idx}" ${idx === defaultIdx ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
        <pre data-readout></pre>
      </div>
      <p class="motion-research-note">${tr('坐标系：冰场米制 XYZ，Z 轴向上。冰面轨迹与滑速均采用人体模型质心（按体积与鞋质量近似估算，非实测质心）的冰面投影与水平速度分量。', 'Coordinates: metric rink XYZ, Z up. Ice path and speed use the model centre of mass (volume + rigid skate proxy, not measured body mass) vertical projection and horizontal velocity.')}</p>
      <div class="motion-downloads">${[
        [tr('清单 JSON', 'Manifest JSON'), base],
        [tr('三维回放 GLB', 'Replay GLB'), new URL(manifest.replay.path, base)],
        [tr('逐帧坐标 BIN', 'Analysis BIN'), new URL(manifest.analysis.path, base)],
      ].map(([name, url]) => `<a href="${esc(url.href)}" download>${name}</a>`).join('')}</div>`;
      find('[data-point]').onchange = readFrame;
      readFrame();
    } catch {
      if (!signal.aborted) box.textContent = tr('数据读取失败，可收起后重试。', 'Data unavailable. Close and reopen to retry.');
    } finally {
      analysisRequest = null;
    }
  }

  playBtn.onclick = () => (state.playing ? pause() : play());
  heroPlay.onclick = () => play();
  find('[data-action="prev"]').onclick = () => seek(state.frame - 1);
  find('[data-action="next"]').onclick = () => seek(state.frame + 1);
  bar.oninput = () => seek(bar.value);
  rateBtn.onclick = () => {
    const next = rates[(rates.indexOf(state.rate) + 1) % rates.length];
    setRate(next);
  };
  menuBtn.onclick = e => {
    e.stopPropagation();
    setPopoverOpen(popover.hidden);
  };
  helpBtn.onclick = e => {
    e.stopPropagation();
    setHelpOpen(helpPopover.hidden);
  };
  fsBtn.onclick = () => toggleFullscreen();
  all('[data-view]').forEach(b => { b.onclick = () => selectView(b.dataset.view, true); });
  all('[data-layer]').forEach(b => {
    b.onchange = () => {
      state.layers[b.dataset.layer] = b.checked;
      refreshLayerControls();
    };
  });
  all('[data-trail-mode]').forEach(b => {
    b.onclick = () => {
      state.layers.trailMode = b.dataset.trailMode;
      state.layers.trail = state.layers.trailMode !== 'off';
      refreshLayerControls();
    };
  });

  scrub.addEventListener('pointermove', e => {
    if (!manifest) return;
    const rect = scrub.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const hoveredFrame = Math.round(ratio * (manifest.clock.frames - 1));
    const elHit = findElementAt(hoveredFrame);
    scrubTip.textContent = elHit
      ? `${formatShort(hoveredFrame / manifest.clock.fps)} · ${elHit.label}`
      : format(hoveredFrame / manifest.clock.fps);
    scrubTip.style.left = Math.min(92, Math.max(8, ratio * 100)) + '%';
    scrubTip.hidden = false;
  }, { signal });
  scrub.addEventListener('pointerleave', () => { scrubTip.hidden = true; }, { signal });

  stage.addEventListener('pointermove', wakeChrome, { signal });
  stage.addEventListener('pointerdown', e => {
    wakeChrome();
    if (!popover.hidden && !popover.contains(e.target) && !menuBtn.contains(e.target)) {
      setPopoverOpen(false);
    }
    if (!helpPopover.hidden && !helpPopover.contains(e.target) && !helpBtn.contains(e.target)) {
      setHelpOpen(false);
    }
    if (e.target === canvas) {
      dismissGuide();
      heroDismissed = true;
      syncPlayButtons();
    }
  }, { signal });

  if (shareBtn) {
    shareBtn.onclick = async () => {
      const url = moment().href;
      try {
        await navigator.clipboard.writeText(url);
        shareBtn.innerHTML = ICONS.check;
        setTimeout(() => { shareBtn.innerHTML = ICONS.share; }, 1600);
      } catch {
        const input = document.createElement('input');
        input.readOnly = true;
        input.value = url;
        input.setAttribute('aria-label', tr('当前帧链接', 'Current frame link'));
        find('[data-share]').replaceChildren(input);
        input.select();
      }
    };
  }

  el.addEventListener('keydown', e => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) && e.target !== bar) return;
    if (e.code === 'Space' || e.key === 'k' || e.key === 'K') {
      e.preventDefault();
      state.playing ? pause() : play();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      seek(state.frame - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      seek(state.frame + 1);
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      toggleFullscreen();
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      scene?.resetView();
    } else if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
      e.preventDefault();
      setHelpOpen(helpPopover.hidden);
    } else if (['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault();
      selectView(views[Number(e.key) - 1], true);
    } else if (e.key === 'Escape') {
      if (!popover.hidden) setPopoverOpen(false);
      else if (!helpPopover.hidden) setHelpOpen(false);
      else if (pseudoFs) toggleFullscreen();
    }
  }, { signal });

  document.addEventListener('fullscreenchange', syncFullscreenUI, { signal });
  document.addEventListener('webkitfullscreenchange', syncFullscreenUI, { signal });
  details?.addEventListener('toggle', loadAnalysis, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, { signal });

  setRate(state.rate);
  selectView(state.view, false);
  refreshLayerControls();

  async function init() {
    try {
      if (!/^[a-f0-9]{12}$/.test(version)) throw Error();
      base = new URL(row.manifest, document.baseURI);
      if (version !== row.version) base = new URL('../' + version + '/manifest.json', base);
      const res = await fetch(base, { signal });
      if (!res.ok) throw Error();
      manifest = await res.json();
      if (manifest.programme !== row.id || manifest.version !== version) throw Error();
      bar.max = manifest.clock.frames - 1;
      state.frame = clamp(state.frame, Number(bar.max));
      populateElementsUI();
      const { loadScene } = await import('./replay-scene.min.js?v=20261204p2');
      signal.throwIfAborted();
      scene = await loadScene(canvas, manifest, base, signal);
      playBtn.disabled = false;
      heroPlay.disabled = false;
      el.classList.add('motion-ready');
      indicator.hidden = true;
      scene.setFrame(state.frame, false);
      selectView(state.view, false);
      refreshLayerControls();
      scene.restoreOrbit(restore.orbit || params.get('orbit')?.split(',').map(Number));
      const open = find('[data-open]');
      if (open) scene.onViewChange = () => { open.href = moment().hash; };
      draw(false);
      syncPlayButtons();
      if (restore.analysis && details) details.open = true;
      loadAnalysis();
      if (restore.playing) play();
    } catch (e) {
      if (signal.aborted) return;
      console.error('Replay could not load', e);
      if (heroOverlay) heroOverlay.hidden = true;
      indicator.textContent = tr('三维回放暂时无法加载。', '3D replay unavailable.');
      all('button,select,input').forEach(control => { control.disabled = true; });
    }
  }
  init();

  return {
    getState: () => ({ ...state, orbit: scene?.getOrbit(), analysis: details?.open, layers: { ...state.layers } }),
    dispose() {
      clearTimeout(hideTimer);
      if (pseudoFs) document.body.style.overflow = '';
      controller.abort();
      pause();
      scene?.dispose();
    },
  };
}
