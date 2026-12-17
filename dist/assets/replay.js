import {
  ASSET_VERSION,
  DEFAULT_VIEW,
  PLAYER_BUNDLE_VERSION,
  PLAYER_ICONS as ICONS,
  coverHref,
  creditsNote,
  elementKind,
  elementKindLabel,
  esc,
  fmtMB,
  fmtShort as formatShort,
  formatAthleteLabel,
  formatEventSegment,
  makeTr,
  renderPlayerMarkup,
  routeHref,
} from './site-ui.js?v=20261217y';

const views = ['follow', 'full', 'top', 'side'];
const rates = [0.25, 0.5, 1, 2];
const clamp = (n, max) => Math.min(max, Math.max(0, Math.round(Number(n) || 0)));
const format = seconds => {
  const centis = Math.round(seconds * 100);
  return (
    Math.floor(centis / 6000) +
    ':' +
    String(Math.floor(centis / 100) % 60).padStart(2, '0') +
    '.' +
    String(centis % 100).padStart(2, '0')
  );
};
const rangeValue = (runs, frame) => runs.find(([a, b]) => a <= frame && frame < b)?.[2];
const xyz = values => Array.from(values, x => x.toFixed(3)).join(' / ');

function speedCssColor(kmh) {
  const stops = [
    [0, [148, 212, 246]],
    [10, [68, 218, 198]],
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

async function streamBytes(url, expectedBytes, signal, onChunk) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Replay asset unavailable');
  if (!response.body || typeof response.body.getReader !== 'function') {
    const buffer = await response.arrayBuffer();
    if (expectedBytes && buffer.byteLength !== expectedBytes) throw new Error('Incomplete replay asset');
    onChunk?.(buffer.byteLength);
    return buffer;
  }
  const reader = response.body.getReader();
  let allocated = expectedBytes > 0 ? new Uint8Array(expectedBytes) : null;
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
    onChunk?.(received);
  }
  signal?.throwIfAborted();
  if (allocated) {
    if (received !== expectedBytes) throw new Error('Incomplete replay asset');
    return allocated.buffer;
  }
  if (expectedBytes && received !== expectedBytes) throw new Error('Incomplete replay asset');
  const merged = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged.buffer;
}

export function playerMarkup(row, langOrTr, compact = false, opts = {}) {
  const lang = typeof langOrTr === 'function' ? langOrTr('zh', 'en') : langOrTr;
  return renderPlayerMarkup(row, lang, { compact, ...opts });
}

export function mountReplay(el, row, params, optionsOrTr = {}, legacyRestore = {}) {
  const opts =
    typeof optionsOrTr === 'function'
      ? { lang: optionsOrTr('zh', 'en'), restore: legacyRestore }
      : optionsOrTr || {};
  let lang = opts.lang || document.documentElement.dataset.lang || 'en';
  let root = opts.root || document.documentElement.dataset.root || './';
  let tr = makeTr(lang);
  const siteBase = opts.siteBase || new URL(root, document.baseURI);
  const preload = opts.preload || null;
  const restore = opts.restore || {};
  const onFrame = typeof opts.onFrame === 'function' ? opts.onFrame : null;

  const find = s => el.querySelector(s);
  const all = s => [...el.querySelectorAll(s)];
  const controller = new AbortController();
  const { signal } = controller;

  const stage = find('.motion-stage');
  const topHud = find('.motion-top-hud');
  const playBtn = find('[data-action="play"]');
  const heroOverlay = find('[data-hero-overlay]');
  const heroPlay = find('[data-action="hero-play"]');
  const guideCard = find('[data-guide]');
  const viewsBtn = find('[data-action="views"]');
  const viewLabel = find('[data-view-label]');
  const viewPopover = find('[data-view-popover]');
  const resetViewBtn = find('[data-action="reset-view"]');
  const rateBtn = find('[data-action="rate"]');
  const menuBtn = find('[data-action="menu"]');
  const fsBtn = find('[data-action="fullscreen"]');
  const shareBtn = find('[data-action="share"]');
  const shareIcon = find('[data-share-icon]');
  const shareLabel = find('[data-share-label]');
  const popover = find('[data-popover]');
  const helpDetails = find('[data-help-details]');
  const bar = find('[data-timebar]');
  const fill = find('[data-fill]');
  const thumb = find('[data-thumb]');
  const scrub = find('[data-scrub]');
  const scrubTip = find('[data-scrub-tip]');
  const loader = find('[data-loader]');
  const loaderLabel = find('[data-loader-label]');
  const loaderMeta = find('[data-loader-meta]');
  const loaderBar = find('[data-loader-bar]');
  const loaderFill = find('[data-loader-fill]');
  const loaderActions = find('[data-loader-actions]');
  const details = find('details.motion-research');
  const canvas = find('canvas');
  const speedHud = find('[data-speed-hud]');
  const speedVal = find('[data-speed]');
  const speedApprox = find('.motion-speed-approx');
  const version = params.get('v') || row.version;

  let scene, manifest, base, analysis, analysisRequest, raf = 0, anchor = 0, startFrame = 0;
  let hideTimer = 0, shareTimer = 0, pseudoFs = false, heroDismissed = false, guideDismissed = false;
  let elementEls = { labels: [], chips: [] }, activeElement = -1, labelObserver = null, hudObserver = null;
  let shareCopied = false, touchScrubbing = false, prevBodyOverflow = '', prevDocOverflow = '';
  let loaderState = { mode: 'loading', stage: 'engine', pct: 0, loaded: 0, total: preload?.totalBytes || 0 };

  const initLayers = {
    body: true,
    skeleton: false,
    shoes: true,
    speed: true,
    trail: true,
    trailMode: 'full',
    markings: false,
    ...restore.layers,
  };
  const state = {
    frame: restore.frame ?? Number(params.get('frame') ?? Number(params.get('t') || 0) * row.fps.num),
    view: restore.view ?? params.get('view') ?? DEFAULT_VIEW,
    rate: restore.rate ?? 1,
    playing: false,
    layers: initLayers,
  };
  state.frame = clamp(state.frame, row.frame_count - 1);
  if (!views.includes(state.view)) state.view = DEFAULT_VIEW;

  function renderLoader() {
    if (!loader || loader.hidden) return;
    loader.classList.remove('is-indeterminate', 'is-error', 'is-paused');
    if (loaderState.mode === 'save-data') {
      loader.classList.add('is-paused');
      const mb = fmtMB(loaderState.total || 4.1 * 1024 * 1024);
      loaderLabel.textContent = tr(
        `已开启省流模式 · 3D 回放约 ${mb} MB`,
        `Data Saver enabled · 3D replay is ~${mb} MB`
      );
      loaderMeta.textContent = '';
      loaderBar.setAttribute('aria-valuenow', '0');
      loaderFill.style.width = '0%';
      loaderActions.hidden = false;
      loaderActions.innerHTML = `<button type="button" class="motion-loader-btn" data-loader-start>${tr('加载三维回放', 'Load 3D replay')}</button>`;
      loaderActions.querySelector('[data-loader-start]').onclick = () => startInit(true);
      return;
    }
    if (loaderState.mode === 'error') {
      loader.classList.add('is-error');
      loaderLabel.textContent = tr('三维回放暂时无法加载', '3D replay unavailable');
      loaderMeta.textContent = '';
      loaderBar.setAttribute('aria-valuenow', '0');
      loaderFill.style.width = '0%';
      loaderActions.hidden = false;
      loaderActions.innerHTML = `<button type="button" class="motion-loader-btn" data-loader-retry>${tr('重新加载', 'Retry')}</button>`;
      loaderActions.querySelector('[data-loader-retry]').onclick = () => startInit(true);
      return;
    }
    loaderActions.hidden = true;
    loaderActions.replaceChildren();
    const pct = Math.min(100, Math.max(0, Math.round(loaderState.pct)));
    if (loaderState.stage === 'engine') {
      loader.classList.add('is-indeterminate');
      loaderLabel.textContent = tr('正在加载三维引擎与节目清单…', 'Loading 3D engine & manifest…');
      loaderMeta.textContent = loaderState.total > 0 ? `${pct}% · ${fmtMB(loaderState.total)} MB` : `${pct}%`;
    } else if (loaderState.stage === 'download') {
      loaderLabel.textContent = tr('正在下载三维运动数据…', 'Downloading 3D motion data…');
      loaderMeta.textContent =
        loaderState.total > 0
          ? `${fmtMB(loaderState.loaded)} / ${fmtMB(loaderState.total)} MB · ${pct}%`
          : `${pct}%`;
    } else {
      loaderLabel.textContent = tr('正在初始化冰面与三维场景…', 'Building ice surface & WebGL scene…');
      loaderMeta.textContent = `${pct}%`;
    }
    loaderBar.setAttribute('aria-valuenow', String(pct));
    loaderFill.style.width = `${pct}%`;
  }

  function isFullscreen() {
    return document.fullscreenElement === el || document.webkitFullscreenElement === el || pseudoFs;
  }

  function syncFullscreenUI() {
    if ((document.fullscreenElement === el || document.webkitFullscreenElement === el) && pseudoFs) {
      pseudoFs = false;
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevDocOverflow;
    }
    const fs = isFullscreen();
    el.classList.toggle('motion-fullscreen', fs);
    fsBtn.innerHTML = fs ? ICONS.fsExit : ICONS.fsEnter;
    fsBtn.setAttribute('aria-label', fs ? tr('退出全屏', 'Exit fullscreen') : tr('全屏播放', 'Fullscreen'));
    fsBtn.title = fs ? tr('退出全屏 (F / Esc)', 'Exit fullscreen (F / Esc)') : tr('全屏 (F)', 'Fullscreen (F)');
    wakeChrome();
    requestAnimationFrame(() => {
      scene?.resize();
      syncPopoverBounds();
    });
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
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevDocOverflow;
      syncFullscreenUI();
      return;
    }
    const enterPseudoFs = () => {
      if (pseudoFs || document.fullscreenElement === el || document.webkitFullscreenElement === el) return;
      prevBodyOverflow = document.body.style.overflow;
      prevDocOverflow = document.documentElement.style.overflow;
      pseudoFs = true;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
      syncFullscreenUI();
    };
    try {
      const nativeAllowed =
        document.fullscreenEnabled !== false && document.webkitFullscreenEnabled !== false;
      if (nativeAllowed && el.requestFullscreen) {
        let timer = 0;
        try {
          await Promise.race([
            el.requestFullscreen(),
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(new Error('Fullscreen timeout')), 250);
            }),
          ]);
        } finally {
          clearTimeout(timer);
        }
        if (document.fullscreenElement !== el && document.webkitFullscreenElement !== el) {
          enterPseudoFs();
        }
      } else if (nativeAllowed && el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
        setTimeout(() => {
          if (!signal.aborted && !isFullscreen()) enterPseudoFs();
        }, 120);
      } else {
        enterPseudoFs();
      }
    } catch {
      enterPseudoFs();
    }
  }

  function anyPopoverOpen() {
    return !popover.hidden || !viewPopover.hidden;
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
      const end = item.end_frame ?? item.frame + manifest.clock.fps * 3;
      if (frame >= item.frame && frame <= end) return item;
    }
    return null;
  }

  function moment() {
    const url = new URL(routeHref(`/program/${row.id}`, lang, './'), siteBase);
    const query = new URLSearchParams({ v: version, frame: state.frame, view: state.view });
    if (scene) query.set('orbit', scene.getOrbit().join(','));
    url.search = query.toString();
    return url;
  }

  function momentHref() {
    const query = new URLSearchParams({ v: version, frame: state.frame, view: state.view });
    if (scene) query.set('orbit', scene.getOrbit().join(','));
    return routeHref(`/program/${row.id}`, lang, root) + '?' + query.toString();
  }

  function updateScrubVisual(frame) {
    const max = Math.max(1, Number(bar.max));
    const pct = (frame / max) * 100;
    bar.value = frame;
    fill.style.width = pct + '%';
    thumb.style.left = pct + '%';
    scrub.style.setProperty('--p', pct + '%');
  }

  /** Highlight the element under the playhead on the timeline labels and the chip row. */
  function syncActiveElement(frame) {
    const list = manifest?.elements;
    if (!list?.length) return;
    let idx = -1;
    for (let i = 0; i < list.length; i++) {
      const end = list[i].end_frame ?? list[i].frame + manifest.clock.fps * 2;
      if (frame >= list[i].frame && frame < end) {
        idx = i;
        break;
      }
    }
    if (idx === activeElement) return;
    activeElement = idx;
    elementEls.labels.forEach((n, i) => n.classList.toggle('is-active', i === idx));
    elementEls.chips.forEach((n, i) => {
      n.classList.toggle('is-active', i === idx);
      n.setAttribute('aria-current', i === idx ? 'true' : 'false');
    });
    layoutMarkerLabels();
  }

  /**
   * Place timeline labels above their segments, clamped to the track. On narrow
   * screens labels that would collide are hidden; the active element's label is
   * placed first so it is never the one dropped.
   */
  function layoutMarkerLabels() {
    const box = find('[data-marker-labels]');
    const labels = elementEls.labels;
    if (!box || !labels.length) return;
    const width = box.clientWidth;
    if (!width) return;
    const slots = labels.map(node => {
      node.hidden = false;
      const w = node.offsetWidth;
      const center = Number(node.dataset.center) * width;
      const x = Math.min(width - w, Math.max(0, center - w / 2));
      node.style.transform = `translateX(${x.toFixed(1)}px)`;
      return { node, x, w };
    });
    const order = activeElement >= 0 ? [slots[activeElement], ...slots.filter((_, i) => i !== activeElement)] : slots;
    const placed = [];
    for (const s of order) {
      const clash = placed.some(p => s.x < p.x + p.w + 6 && p.x < s.x + s.w + 6);
      if (clash) s.node.hidden = true;
      else placed.push(s);
    }
  }

  function syncQualityNote(f = state.frame) {
    if (!speedHud || !manifest?.flags) return;
    const valid = rangeValue(manifest.flags.valid, f);
    const has = key => manifest.flags[key] && rangeValue(manifest.flags[key], f);
    const inferred = has('source_lower_body_inferred') || has('source_visibility_unknown');
    const review = has('geometry_review_mask') || has('source_identity_suspect');
    const speedOK = valid && (!manifest.flags.speed_valid || has('speed_valid'));
    let note = speedHud.querySelector('[data-quality-note]');
    if (!note) {
      note = document.createElement('small');
      note.dataset.qualityNote = '';
      note.className = 'motion-quality-note';
      speedHud.append(note);
    }
    note.textContent = inferred ? tr('下肢推断', 'Legs inferred')
      : review ? tr('动作待核', 'Pose uncertain')
      : !speedOK ? tr('时间步可疑', 'Timing uncertain') : '';
    note.hidden = !note.textContent;
  }

  function syncPopoverBounds() {
    if (!stage || !topHud) return;
    const stageH = stage.clientHeight;
    if (!stageH) return;
    const hudH = Math.ceil(topHud.getBoundingClientRect().height);
    const maxClearance = Math.max(0, stageH - 180);
    stage.style.setProperty('--motion-hud-height', `${Math.min(hudH, maxClearance)}px`);
  }

  function draw(smooth = false) {
    if (!scene) return;
    const f = state.frame, c = manifest.clock;
    scene.setFrame(f, smooth);
    updateScrubVisual(f);
    syncActiveElement(f);
    find('[data-time]').value = format(f / c.fps);
    syncQualityNote(f);
    if (Number.isFinite(scene.speed[f])) {
      const kmh = scene.speed[f] * 3.6;
      const col = speedCssColor(kmh);
      speedVal.textContent = kmh.toFixed(1);
      if (speedApprox) speedApprox.hidden = false;
      speedVal.style.color = col;
    } else {
      speedVal.textContent = '—';
      if (speedApprox) speedApprox.hidden = true;
      speedVal.style.color = '';
    }
    const open = find('[data-open]');
    if (open) open.href = momentHref();
    if (details?.open && analysis) readFrame();
    onFrame?.(f);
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
    const frame = clamp(
      startFrame + ((now - anchor) * manifest.clock.fps * state.rate) / 1000,
      manifest.clock.frames - 1
    );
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

  const viewLabelFor = v => {
    const map = {
      follow: tr('跟随', 'Follow'),
      full: tr('全场', 'Rink'),
      top: tr('俯视', 'Top'),
      side: tr('侧视', 'Side'),
    };
    return map[v] || map.follow;
  };

  function syncViewUI() {
    const currentLabel = viewLabelFor(state.view);
    all('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
    if (viewLabel) viewLabel.textContent = currentLabel;
    if (viewsBtn) {
      viewsBtn.setAttribute('aria-label', tr(`机位视角：${currentLabel}`, `Camera view: ${currentLabel}`));
    }
  }

  function selectView(v, animate = true) {
    state.view = v;
    scene?.setView(v, animate);
    syncViewUI();
    const open = find('[data-open]');
    if (open && scene) open.href = momentHref();
  }

  function setRate(r) {
    startFrame = state.frame;
    anchor = performance.now();
    state.rate = r;
    rateBtn.textContent = r + '×';
    all('[data-rate]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.rate) === r)));
  }

  function syncShareButton() {
    if (!shareBtn) return;
    const copyText = tr('复制当前帧链接', 'Copy link to moment');
    const copiedText = tr('已复制当前帧链接', 'Moment link copied');
    shareBtn.classList.toggle('is-copied', shareCopied);
    if (shareIcon) shareIcon.innerHTML = shareCopied ? ICONS.check : ICONS.share;
    if (shareLabel) {
      shareLabel.textContent = copiedText;
      shareLabel.hidden = !shareCopied;
    }
    shareBtn.setAttribute('aria-label', shareCopied ? copiedText : copyText);
    shareBtn.title = copyText;
  }

  function refreshLayerControls() {
    all('[data-layer]').forEach(b => {
      b.checked = Boolean(state.layers[b.dataset.layer]);
    });
    const mode = state.layers.trailMode ?? (state.layers.trail ? 'full' : 'off');
    all('[data-trail-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.trailMode === mode)));
    if (speedHud) speedHud.hidden = !state.layers.speed;
    scene?.setLayers(state.layers);
    syncPopoverBounds();
  }

  function setPopoverOpen(open) {
    if (open) syncPopoverBounds();
    popover.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      viewPopover.hidden = true;
      viewsBtn.setAttribute('aria-expanded', 'false');
    }
    wakeChrome();
  }

  function setViewPopoverOpen(open) {
    if (open) syncPopoverBounds();
    viewPopover.hidden = !open;
    viewsBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      popover.hidden = true;
      menuBtn.setAttribute('aria-expanded', 'false');
    }
    wakeChrome();
  }

  function toggleHelpGuide() {
    const alreadyShowing = !popover.hidden && Boolean(helpDetails?.open);
    if (alreadyShowing) {
      if (helpDetails) helpDetails.open = false;
      setPopoverOpen(false);
      return;
    }
    setPopoverOpen(true);
    if (helpDetails) {
      helpDetails.open = true;
      requestAnimationFrame(() => helpDetails.scrollIntoView({ block: 'nearest' }));
    }
  }

  function populateElementsUI() {
    if (!manifest?.elements?.length) return;
    const fps = manifest.clock.fps;
    const max = Math.max(1, manifest.clock.frames - 1);
    const items = manifest.elements.map(e => {
      const end = Math.min(max, e.end_frame ?? e.frame + fps * 2);
      return { ...e, end, kind: elementKind(e.label) };
    });

    // Timeline: colored segments (dim base layer + bright layer clipped to the playhead).
    const segments = items
      .map(e => {
        const left = (e.frame / max) * 100;
        const width = Math.max(0.7, ((e.end - e.frame) / max) * 100);
        return `<span class="motion-marker is-${e.kind}" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%"></span>`;
      })
      .join('');
    find('[data-markers]').innerHTML = segments;
    const done = find('[data-markers-done]');
    if (done) done.innerHTML = segments;

    const labelBox = find('[data-marker-labels]');
    if (labelBox) {
      labelBox.innerHTML = items
        .map(e => {
          const center = (e.frame + e.end) / 2 / max;
          return `<span class="motion-marker-label is-${e.kind}" data-center="${center.toFixed(4)}">${esc(e.label)}</span>`;
        })
        .join('');
      elementEls.labels = [...labelBox.children];
      labelObserver?.disconnect();
      if ('ResizeObserver' in window) {
        labelObserver = new ResizeObserver(() => layoutMarkerLabels());
        labelObserver.observe(labelBox);
      }
      requestAnimationFrame(layoutMarkerLabels);
    }

    const chipHtml = e => {
      const range = `${formatShort(e.frame / fps)}–${formatShort(e.end / fps)}`;
      return `<button type="button" class="is-${e.kind}" data-jump-frame="${e.frame}" title="${esc(`${elementKindLabel(e.kind, lang)} · ${range}`)}"><i aria-hidden="true"></i><strong>${esc(e.label)}</strong><span>${formatShort(e.frame / fps)}</span></button>`;
    };
    const bindJumps = (box, after) =>
      box.querySelectorAll('[data-jump-frame]').forEach(b => {
        b.onclick = event => {
          seek(Number(b.dataset.jumpFrame));
          if (state.view === 'full' || state.view === 'top') selectView('follow', true);
          const rect = stage.getBoundingClientRect();
          if (rect.top < 0 || rect.bottom > window.innerHeight) {
            stage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
          if (event?.detail > 0) b.blur();
          after?.();
        };
      });

    // Chapter row under the player (full program page).
    const chapterRow = find('[data-elements]');
    if (chapterRow) {
      const kinds = [...new Set(items.map(e => e.kind))];
      chapterRow.innerHTML = `<div class="motion-elements-legend">${kinds
        .map(k => `<span class="is-${k}"><i aria-hidden="true"></i>${esc(elementKindLabel(k, lang))}</span>`)
        .join('')}</div><div class="motion-elements-chips">${items.map(chipHtml).join('')}</div>`;
      chapterRow.setAttribute('aria-label', tr('技术动作', 'Elements'));
      chapterRow.hidden = false;
      bindJumps(chapterRow);
      elementEls.chips = [...chapterRow.querySelectorAll('[data-jump-frame]')];
    }

    // Settings popover keeps a compact jump list only where the chapter row is absent (homepage).
    const chipsBox = find('[data-el-chips]');
    const chipsWrap = find('[data-pop-elements]');
    if (chipsBox && chipsWrap) {
      chipsWrap.hidden = Boolean(chapterRow);
      if (!chapterRow) {
        chipsBox.innerHTML = items.map(chipHtml).join('');
        bindJumps(chipsBox, () => setPopoverOpen(false));
      }
    }
    activeElement = -2;
    syncActiveElement(state.frame);
  }

  function readFrame() {
    const f = state.frame, c = manifest.clock, sel = find('[data-point]');
    if (!sel || !analysis) return;
    const point = Number(sel.value);
    const address = (f * manifest.analysis.shape[1] + point) * 3;
    const position = rangeValue(manifest.flags.valid, f) ? xyz(analysis.subarray(address, address + 3)) : '—';
    find('[data-readout]').textContent = `${tr('帧', 'Frame')} #${f} · ${format(f / c.fps)} · XYZ ${position} m`;
  }

  function renderAnalysisUI(selectedIndex = null) {
    if (!analysis || !manifest) return;
    const box = find('[data-analysis]');
    const defaultIdx = selectedIndex ?? manifest.analysis.points.indexOf('model_com');
    const pointLabel = p => (p === 'model_com' ? `${tr('身体重心', 'Body center of mass')} (model_com)` : p);
    const size = bytes => (bytes ? ` <span class="motion-dl-size">${fmtMB(bytes)} MB</span>` : '');
    box.innerHTML = `<div class="motion-research-grid">
      <label>${tr('采样点坐标', 'Point coordinates')} <select data-point>${manifest.analysis.points
        .map((p, idx) => `<option value="${idx}" ${idx === defaultIdx ? 'selected' : ''}>${esc(pointLabel(p))}</option>`)
        .join('')}</select></label>
      <pre data-readout></pre>
    </div>
    <p class="motion-research-note">${tr(
      '坐标系：冰场 XYZ（米），Z 轴向上。冰面轨迹与速度取人体模型重心在冰面上的投影。',
      'Coordinates: rink XYZ in meters, Z up. Ice path and speed follow the body model’s center of mass projected onto the ice.'
    )}</p>
    <div class="motion-downloads">${[
      [tr('清单 JSON', 'Manifest JSON'), base, 0],
      [tr('三维回放 GLB', 'Replay GLB'), new URL(manifest.replay.path, base), manifest.replay.bytes],
      [tr('逐帧坐标 BIN', 'Analysis BIN'), new URL(manifest.analysis.path, base), manifest.analysis.bytes],
      ...(manifest.report?.path
        ? [[tr('运动学报告 JSON', 'Kinematics Report JSON'), new URL(manifest.report.path, base), manifest.report.bytes || 0]]
        : []),
    ]
      .map(([name, url, bytes]) => `<a href="${esc(url.href)}" download>${name}${size(bytes)}</a>`)
      .join('')}</div>
    ${creditsNote(lang, root)}`;
    find('[data-point]').onchange = readFrame;
    readFrame();
  }

  async function loadAnalysis() {
    if (!details?.open || !manifest || analysisRequest) return;
    const box = find('[data-analysis]');
    if (analysis) {
      readFrame();
      return;
    }
    box.textContent = tr('读取研究数据…', 'Loading research data…');
    try {
      analysisRequest = fetch(new URL(manifest.analysis.path, base), { signal });
      const res = await analysisRequest;
      if (!res.ok) throw Error();
      const buffer = await res.arrayBuffer();
      signal.throwIfAborted();
      if (buffer.byteLength !== manifest.analysis.bytes) throw Error();
      analysis = new Float32Array(buffer);
      renderAnalysisUI();
    } catch {
      if (!signal.aborted) box.textContent = tr('数据读取失败，可收起后重试。', 'Data unavailable. Close and reopen to retry.');
    } finally {
      analysisRequest = null;
    }
  }

  function applyLocale(nextLang, nextRoot = root) {
    lang = nextLang;
    root = nextRoot;
    tr = makeTr(lang);

    el.setAttribute('aria-label', tr('三维空间回放播放器', '3D spatial replay player'));
    const poster = find('.motion-poster');
    if (poster) {
      poster.alt = tr('节目冰面滑行路线预览图', 'Top-down skating route preview');
      poster.src = new URL(coverHref(row.cover || row.poster, './'), siteBase).href;
    }
    canvas.setAttribute(
      'aria-label',
      tr('三维冰场回放，可左键旋转、右键平移、滚轮缩放', '3D ice rink replay. Left-drag to orbit, right-drag to pan, scroll to zoom')
    );
    if (speedHud) speedHud.title = tr('平滑质心水平速度 · 原片时钟', 'Smoothed horizontal model CoM speed · source PTS');

    const titleSpan = find('[data-title-pill] span');
    if (titleSpan) titleSpan.textContent = formatEventSegment(row, lang);
    const titleStrong = find('[data-title-pill] strong');
    if (titleStrong) titleStrong.textContent = formatAthleteLabel(row, lang);
    const open = find('[data-open]');
    if (open) {
      open.href = scene ? momentHref() : routeHref(`/program/${row.id}`, lang, root);
      const labelEl = open.querySelector('[data-open-label]');
      if (labelEl) labelEl.textContent = tr('完整节目页', 'Full view');
    }

    const i18nMap = {
      guideHead: tr('3D 自由视角 · 可随时旋转缩放细看动作', 'Interactive 3D Rink · Orbit & Zoom Freely'),
      gLeft: tr('左键拖动', 'Left drag'),
      gOrbit: tr('旋转视角', 'Orbit'),
      gRight: tr('右键拖动', 'Right drag'),
      gPan: tr('平移冰场', 'Pan'),
      gScroll: tr('滚轮', 'Scroll'),
      gZoom: tr('缩放远近', 'Zoom'),
      gPlay: tr('播放', 'Play'),
      gStep: tr('逐帧', 'Step'),
      gFull: tr('全屏', 'Full'),
      gTouch1: tr('单指拖动', '1-finger drag'),
      gTouchOrbit: tr('旋转视角', 'Orbit'),
      gTouch2: tr('双指捏合 / 拖动', '2-finger pinch'),
      gTouchZoom: tr('缩放与平移', 'Zoom & pan'),
      popViews: tr('机位视角', 'Camera view'),
      resetView: tr('复位当前视角', 'Reset camera view'),
      popRate: tr('播放倍速', 'Playback speed'),
      popDisplay: tr('显示图层', 'Display'),
      layerBody: tr('人体', 'Skater'),
      layerShoes: tr('冰鞋', 'Skates'),
      layerSkel: tr('骨架', 'Skeleton'),
      layerSpeed: tr('滑速显示', 'Speed HUD'),
      layerMarkings: tr('冰面参考线', 'Rink markings'),
      popTrail: tr('质心冰面轨迹', 'COM ice path'),
      trailFull: tr('全程', 'Full'),
      trailRecent: tr('尾迹', 'Trail'),
      trailOff: tr('关闭', 'Off'),
      popElements: tr('跳转技术动作', 'Jump to element'),
      helpSummary: tr('操作与快捷键指南', 'Controls & shortcuts'),
      helpTouchTitle: tr('触屏 3D 手势', 'Touch 3D Gestures'),
      helpTouch1Dt: tr('单指拖动', '1-finger drag'),
      helpTouch1Dd: tr('360° 旋转视角', 'Orbit 360°'),
      helpTouch2Dt: tr('双指捏合 / 拖动', '2-finger pinch / drag'),
      helpTouch2Dd: tr('缩放与平移冰场', 'Zoom & pan rink'),
      helpCamTitle: tr('3D 视角操作', '3D Camera Controls'),
      helpLeftDt: tr('左键按住拖动', 'Left-click drag'),
      helpLeftDd: tr('360° 旋转视角', 'Orbit 360°'),
      helpRightDt: tr('右键按住拖动', 'Right-click drag'),
      helpRightDd: tr('平移冰场', 'Pan rink'),
      helpWheelDt: tr('鼠标滚轮', 'Scroll wheel'),
      helpWheelDd: tr('缩放拉近 / 拉远', 'Zoom in / out'),
      helpKeyTitle: tr('键盘快捷键', 'Keyboard Shortcuts'),
      helpPlay: tr('播放 / 暂停', 'Play / Pause'),
      helpStep: tr('上一帧 / 下一帧', 'Previous / Next frame'),
      helpViews: tr('跟随 / 全场 / 俯视 / 侧视', 'Follow / Rink / Top / Side'),
      helpReset: tr('复位当前视角', 'Reset camera view'),
      helpFs: tr('进入 / 退出全屏', 'Toggle fullscreen'),
      helpGuide: tr('显示 / 隐藏操作说明', 'Toggle this guide'),
      researchSummary: tr('研究数据与下载', 'Research data & downloads'),
    };
    el.querySelectorAll('[data-i18n]').forEach(node => {
      const key = node.dataset.i18n;
      if (key in i18nMap) node.textContent = i18nMap[key];
    });

    all('[data-view]').forEach(b => {
      const txt = b.querySelector('[data-view-text]');
      if (txt) txt.textContent = viewLabelFor(b.dataset.view);
    });
    syncViewUI();
    syncShareButton();
    viewPopover?.setAttribute('aria-label', tr('机位视角', 'Camera view'));
    find('.motion-view-grid')?.setAttribute('aria-label', tr('机位视角', 'Camera view'));
    find('.motion-seg-4')?.setAttribute('aria-label', tr('播放倍速', 'Playback speed'));
    find('.motion-seg:not(.motion-seg-4)')?.setAttribute('aria-label', tr('轨迹模式', 'Path mode'));
    popover?.setAttribute('aria-label', tr('播放与显示设置', 'Playback & display settings'));
    bar.setAttribute('aria-label', tr('节目进度', 'Program timeline'));
    heroPlay.setAttribute('aria-label', tr('播放回放', 'Play replay'));
    playBtn.title = tr('播放 / 暂停 (Space)', 'Play / Pause (Space)');
    const prevBtn = find('[data-action="prev"]');
    const nextBtn = find('[data-action="next"]');
    prevBtn.setAttribute('aria-label', tr('上一帧', 'Previous frame'));
    prevBtn.title = tr('上一帧 (←)', 'Previous frame (←)');
    nextBtn.setAttribute('aria-label', tr('下一帧', 'Next frame'));
    nextBtn.title = tr('下一帧 (→)', 'Next frame (→)');
    viewsBtn.title = tr('切换机位视角 (1–4)', 'Switch camera view (1–4)');
    rateBtn.setAttribute('aria-label', tr('播放倍速', 'Playback speed'));
    rateBtn.title = tr('切换播放倍速', 'Cycle playback speed');
    menuBtn.setAttribute('aria-label', tr('播放与显示设置', 'Playback & display settings'));
    menuBtn.title = tr('设置、图层与操作说明', 'Settings, layers & help');
    const markingsLabel = find('[data-layer="markings"]')?.closest('label');
    if (markingsLabel) {
      markingsLabel.title = tr('按 IIHF 标准位置绘制的参考线', 'Reference lines at IIHF standard positions');
    }
    find('[data-share] input')?.setAttribute('aria-label', tr('当前帧链接', 'Current frame link'));

    syncQualityNote();
    syncPlayButtons();
    syncFullscreenUI();
    renderLoader();
    if (manifest) populateElementsUI();

    if (analysis) {
      const prevSelect = find('[data-point]');
      renderAnalysisUI(prevSelect ? Number(prevSelect.value) : null);
    }
    syncPopoverBounds();
  }

  function showScrubTipAt(ratio) {
    if (!manifest) return;
    const clamped = Math.min(1, Math.max(0, ratio));
    const hoveredFrame = Math.round(clamped * (manifest.clock.frames - 1));
    const elHit = findElementAt(hoveredFrame);
    scrubTip.textContent = elHit
      ? `${formatShort(hoveredFrame / manifest.clock.fps)} · ${elHit.label}`
      : format(hoveredFrame / manifest.clock.fps);
    scrubTip.style.left = Math.min(90, Math.max(10, clamped * 100)) + '%';
    scrubTip.hidden = false;
  }

  function endTouchScrub() {
    if (!touchScrubbing) return;
    touchScrubbing = false;
    scrubTip.hidden = true;
  }

  playBtn.onclick = e => {
    state.playing ? pause() : play();
    if (e?.detail > 0) playBtn.blur();
  };
  heroPlay.onclick = () => play();
  find('[data-action="prev"]').onclick = e => {
    seek(state.frame - 1);
    if (e?.detail > 0) e.currentTarget.blur();
  };
  find('[data-action="next"]').onclick = e => {
    seek(state.frame + 1);
    if (e?.detail > 0) e.currentTarget.blur();
  };
  bar.oninput = () => {
    seek(bar.value);
    if (touchScrubbing && manifest) {
      showScrubTipAt(state.frame / Math.max(1, manifest.clock.frames - 1));
    }
  };
  bar.addEventListener(
    'pointerdown',
    e => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        touchScrubbing = true;
        if (manifest) showScrubTipAt(state.frame / Math.max(1, manifest.clock.frames - 1));
      }
    },
    { signal }
  );
  bar.addEventListener('change', endTouchScrub, { signal });
  window.addEventListener('pointerup', endTouchScrub, { signal });
  window.addEventListener('pointercancel', endTouchScrub, { signal });

  viewsBtn.onclick = e => {
    e.stopPropagation();
    setViewPopoverOpen(viewPopover.hidden);
  };
  if (resetViewBtn) {
    resetViewBtn.onclick = () => {
      scene?.resetView();
      setViewPopoverOpen(false);
    };
  }
  rateBtn.onclick = e => {
    const next = rates[(rates.indexOf(state.rate) + 1) % rates.length];
    setRate(next);
    if (e?.detail > 0) rateBtn.blur();
  };
  all('[data-rate]').forEach(b => {
    b.onclick = () => setRate(Number(b.dataset.rate));
  });
  menuBtn.onclick = e => {
    e.stopPropagation();
    setPopoverOpen(popover.hidden);
  };
  fsBtn.onclick = () => toggleFullscreen();
  all('[data-view]').forEach(b => {
    b.onclick = () => {
      selectView(b.dataset.view, true);
      setViewPopoverOpen(false);
    };
  });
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

  scrub.addEventListener(
    'pointermove',
    e => {
      if (!manifest || e.pointerType === 'touch') return;
      const rect = scrub.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
      showScrubTipAt(ratio);
    },
    { signal }
  );
  scrub.addEventListener('pointerleave', () => {
    if (!touchScrubbing) scrubTip.hidden = true;
  }, { signal });

  stage.addEventListener('pointermove', wakeChrome, { signal });
  stage.addEventListener(
    'pointerdown',
    e => {
      wakeChrome();
      if (!popover.hidden && !popover.contains(e.target) && !menuBtn.contains(e.target)) {
        setPopoverOpen(false);
      }
      if (!viewPopover.hidden && !viewPopover.contains(e.target) && !viewsBtn.contains(e.target)) {
        setViewPopoverOpen(false);
      }
      if (e.target === canvas) {
        dismissGuide();
        heroDismissed = true;
        syncPlayButtons();
      }
    },
    { signal }
  );

  if (shareBtn) {
    shareBtn.onclick = async e => {
      const url = moment().href;
      wakeChrome();
      if (e?.detail > 0) shareBtn.blur();
      try {
        await navigator.clipboard.writeText(url);
        shareCopied = true;
        syncShareButton();
        clearTimeout(shareTimer);
        shareTimer = setTimeout(() => {
          shareCopied = false;
          syncShareButton();
        }, 1800);
      } catch {
        const input = document.createElement('input');
        input.readOnly = true;
        input.value = url;
        input.setAttribute('aria-label', tr('当前帧链接', 'Current frame link'));
        find('[data-share]').replaceChildren(input);
        setPopoverOpen(false);
        input.select();
      }
    };
  }

  function isStageInView() {
    if (isFullscreen()) return true;
    const rect = stage.getBoundingClientRect();
    return rect.bottom > 40 && rect.top < window.innerHeight - 40;
  }

  function shouldHandleGlobalKey(e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return false;
    const target = e.target;
    if (target?.isContentEditable) return false;
    if (['INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY'].includes(target?.tagName) && target !== bar) return false;
    return el.contains(target) || isStageInView();
  }

  function shouldHandleSpaceKey(e) {
    if (!shouldHandleGlobalKey(e)) return false;
    const target = e.target;
    const inPlayer = el.contains(target);
    const interactive = target?.closest?.('a[href], button, summary, [role="button"], [role="tab"], [role="menuitem"]');
    const inHiddenPopover = Boolean(
      interactive && interactive.closest('.motion-popover[hidden], .motion-view-popover[hidden]')
    );
    if (interactive && !inHiddenPopover) {
      const inVisiblePopover = Boolean(
        interactive.closest('.motion-popover:not([hidden]), .motion-view-popover:not([hidden])')
      );
      const keyboardFocused = Boolean(interactive.matches?.(':focus-visible'));
      if (!inPlayer || inVisiblePopover || keyboardFocused) return false;
    }
    return true;
  }

  document.addEventListener(
    'keypress',
    e => {
      if ((e.code === 'Space' || e.key === ' ') && shouldHandleSpaceKey(e)) {
        e.preventDefault();
      }
    },
    { signal }
  );

  document.addEventListener(
    'keydown',
    e => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target;
      if (e.key === 'Escape') {
        if (!popover.hidden) {
          e.preventDefault();
          setPopoverOpen(false);
        } else if (!viewPopover.hidden) {
          e.preventDefault();
          setViewPopoverOpen(false);
        } else if (pseudoFs) {
          e.preventDefault();
          toggleFullscreen();
        }
        return;
      }
      if (!shouldHandleGlobalKey(e)) return;

      if (e.code === 'Space' || e.key === ' ') {
        if (!shouldHandleSpaceKey(e)) return;
        e.preventDefault();
        state.playing ? pause() : play();
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        state.playing ? pause() : play();
      } else if (e.key === 'ArrowLeft') {
        if (target?.closest?.('[role="tablist"], [role="tab"]')) return;
        e.preventDefault();
        seek(state.frame - 1);
      } else if (e.key === 'ArrowRight') {
        if (target?.closest?.('[role="tablist"], [role="tab"]')) return;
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
        toggleHelpGuide();
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        selectView(views[Number(e.key) - 1], true);
      }
    },
    { signal }
  );

  document.addEventListener('fullscreenchange', syncFullscreenUI, { signal });
  // Moment buttons in the program overview (known issues, peak speed; re-rendered on
  // language switch, hence delegated): jump there, show the body up close, and bring
  // the stage into view.
  el.addEventListener(
    'click',
    e => {
      const btn = e.target.closest?.('[data-moment-frame]');
      if (!btn) return;
      seek(Number(btn.dataset.momentFrame));
      if (state.view === 'full' || state.view === 'top') selectView('follow', true);
      const rect = stage.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) {
        stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (e.detail > 0) btn.blur();
    },
    { signal }
  );
  document.addEventListener('webkitfullscreenchange', syncFullscreenUI, { signal });
  details?.addEventListener('toggle', loadAnalysis, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  }, { signal });

  if ('ResizeObserver' in window && stage && topHud) {
    hudObserver = new ResizeObserver(() => syncPopoverBounds());
    hudObserver.observe(stage);
    hudObserver.observe(topHud);
  }
  setRate(state.rate);
  selectView(state.view, false);
  syncShareButton();
  refreshLayerControls();
  syncPopoverBounds();

  const shouldDeferSaveData = () => {
    if (opts.saveData === false) return false;
    if (opts.saveData === true) return true;
    return Boolean(navigator.connection?.saveData);
  };

  async function startInit(forceLoad = false) {
    if (!forceLoad && shouldDeferSaveData()) {
      loaderState = { mode: 'save-data', stage: 'engine', pct: 0, loaded: 0, total: preload?.totalBytes || 0 };
      if (loader) loader.hidden = false;
      renderLoader();
      return;
    }

    try {
      if (!/^[a-f0-9]{12}$/.test(version)) throw Error('Invalid version');
      base = new URL(row.manifest, siteBase);
      if (version !== row.version) base = new URL('../' + version + '/manifest.json', base);

      const canParallelGlb = Boolean(
        preload &&
          preload.version === version &&
          preload.replay?.path
      );
      const estimatedTotal = preload?.totalBytes || 0;
      loaderState = { mode: 'loading', stage: 'engine', pct: 6, loaded: 0, total: estimatedTotal };
      if (loader) loader.hidden = false;
      renderLoader();

      const sceneModulePromise = import(`./replay-scene.min.js?v=${PLAYER_BUNDLE_VERSION}`);
      const manifestPromise = fetch(base, { signal }).then(res => {
        if (!res.ok) throw Error('Manifest unavailable');
        return res.json();
      });

      let prefetchedBuffersPromise = null;
      if (canParallelGlb) {
        // The rink is a procedural template now; only the motion GLB is streamed.
        const parallelTotal = preload.replay.bytes || 0;
        const onChunk = bytes => {
          const loaded = Math.min(parallelTotal, bytes);
          const ratio = parallelTotal > 0 ? loaded / parallelTotal : 0;
          loaderState = {
            mode: 'loading',
            stage: 'download',
            pct: 15 + ratio * 75,
            loaded,
            total: parallelTotal,
          };
          renderLoader();
        };
        prefetchedBuffersPromise = streamBytes(new URL(preload.replay.path, base), preload.replay.bytes, signal, onChunk)
          .then(replayBuf => ({ replay: replayBuf }))
          .catch(() => null);
      }

      const [nextManifest, { loadScene }] = await Promise.all([manifestPromise, sceneModulePromise]);
      signal.throwIfAborted();
      manifest = nextManifest;
      if (manifest.programme !== row.id || manifest.version !== version) throw Error('Manifest mismatch');

      bar.max = manifest.clock.frames - 1;
      state.frame = clamp(state.frame, Number(bar.max));
      populateElementsUI();

      let buffers = null;
      if (prefetchedBuffersPromise) {
        const matchesManifest =
          manifest.replay?.path === preload.replay.path &&
          manifest.replay?.bytes === preload.replay.bytes;
        if (matchesManifest) {
          buffers = await prefetchedBuffersPromise;
        }
      }

      scene = await loadScene(canvas, manifest, base, signal, {
        buffers,
        onProgress({ stage: st, loaded, total }) {
          if (st === 'download') {
            const ratio = total > 0 ? loaded / total : 0;
            loaderState = { mode: 'loading', stage: 'download', pct: 15 + ratio * 75, loaded, total };
          } else {
            loaderState = { mode: 'loading', stage: 'parse', pct: 94, loaded: total, total };
          }
          renderLoader();
        },
      });
      signal.throwIfAborted();

      playBtn.disabled = false;
      heroPlay.disabled = false;
      el.classList.add('motion-ready');
      if (loader) loader.hidden = true;
      scene.setFrame(state.frame, false);
      selectView(state.view, false);
      refreshLayerControls();
      scene.restoreOrbit(restore.orbit || params.get('orbit')?.split(',').map(Number));
      const open = find('[data-open]');
      if (open) {
        open.href = momentHref();
        scene.onViewChange = () => {
          open.href = momentHref();
        };
      }
      draw(false);
      syncPlayButtons();
      if (restore.analysis && details) details.open = true;
      loadAnalysis();
      if (restore.playing) play();
    } catch (e) {
      if (signal.aborted) return;
      console.error('Replay could not load', e);
      loaderState = { mode: 'error', stage: 'engine', pct: 0, loaded: 0, total: 0 };
      if (loader) loader.hidden = false;
      renderLoader();
    }
  }

  startInit(false);

  return {
    getState: () => ({ ...state, orbit: scene?.getOrbit(), analysis: details?.open, layers: { ...state.layers } }),
    setLocale: applyLocale,
    seekFrame(frame, switchToFollow = false) {
      seek(frame);
      if (switchToFollow && (state.view === 'full' || state.view === 'top')) {
        selectView('follow', true);
      }
    },
    dispose() {
      clearTimeout(hideTimer);
      clearTimeout(shareTimer);
      labelObserver?.disconnect();
      hudObserver?.disconnect();
      if (pseudoFs) {
        document.body.style.overflow = prevBodyOverflow;
        document.documentElement.style.overflow = prevDocOverflow;
      }
      controller.abort();
      pause();
      scene?.dispose();
    },
  };
}
