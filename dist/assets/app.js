import { mountReplay, playerMarkup } from './replay.js?v=20261217v';
import { mountProgramDashboard, renderProgramDashboard } from './kinematics.js?v=20261217v';
import {
  ASSET_VERSION,
  LANG_STORAGE_KEY,
  UI_ICONS as icons,
  catalogEvents,
  esc,
  fmtTime,
  formatAthleteLabel,
  formatEventSegment,
  homeHeroCopy,
  makeTr,
  normalizeRoute,
  pageMeta,
  renderDatabaseRecords,
  renderFooter,
  renderHeader,
  renderLangSwitcher,
  renderProgramOverview,
  renderProgramPager,
  renderProgramSwitcher,
  rootPrefixFor,
  routeHref,
  routeToRelPath,
  skipLinkText,
} from './site-ui.js?v=20261217v';

const docEl = document.documentElement;
let lang = docEl.dataset.lang === 'zh' ? 'zh' : 'en';
let root = docEl.dataset.root || './';
let tr = makeTr(lang);
const activeRoute = normalizeRoute(docEl.dataset.route || '/');
const SITE_BASE = new URL(root, document.baseURI);
const main = document.getElementById('main');

let viewer = null;
let dashboardCtl = null;
let toastTimer;
let catalog = [];
let preloadMap = {};
let databaseState = { q: '', event: 'all' };

function detectPreferredLang() {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {}
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language || ''];
  for (const raw of langs) {
    const code = String(raw || '').toLowerCase();
    if (/^zh(\b|-|_)/.test(code)) return 'zh';
    if (/^en(\b|-|_)/.test(code)) return 'en';
  }
  return 'en';
}

function mapLegacyRoute(rawRoute) {
  const clean = normalizeRoute(rawRoute);
  if (clean === '/archive') return '/database';
  if (clean === '/method' || clean === '/policy') return '/technical';
  if (['/lab', '/vision', '/notes', '/rinkspace'].includes(clean)) return '/about';
  return clean;
}

function redirectLegacyHashIfNeeded() {
  const hash = location.hash;
  if (!hash || !hash.startsWith('#/')) return false;
  const raw = hash.slice(1);
  const qIndex = raw.indexOf('?');
  const hashPath = mapLegacyRoute(qIndex < 0 ? raw : raw.slice(0, qIndex));
  const hashParams = new URLSearchParams(qIndex < 0 ? '' : raw.slice(qIndex + 1));
  const explicitLang = hashParams.get('lang');
  let targetLang = lang;
  if (explicitLang === 'en' || explicitLang === 'zh') {
    targetLang = explicitLang;
    hashParams.delete('lang');
    try {
      localStorage.setItem(LANG_STORAGE_KEY, targetLang);
    } catch {}
  } else if (activeRoute === '/' && lang === 'en') {
    targetLang = detectPreferredLang();
  }
  const rel = routeToRelPath(hashPath, targetLang);
  const targetUrl = new URL(rel, SITE_BASE);
  if (hashParams.size) targetUrl.search = hashParams.toString();
  if (targetUrl.pathname !== location.pathname || targetUrl.search !== location.search) {
    location.replace(targetUrl.href);
    return true;
  }
  history.replaceState(null, '', targetUrl.pathname + targetUrl.search);
  return false;
}

function toast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

function syncDocumentMeta(row = null) {
  const meta = pageMeta(activeRoute, lang, row);
  docEl.lang = lang === 'zh' ? 'zh-CN' : 'en';
  docEl.dataset.lang = lang;
  docEl.dataset.root = root;
  document.title = meta.title;
  const descEl = document.querySelector('meta[name="description"]');
  if (descEl) descEl.setAttribute('content', meta.description);
  const skipEl = document.querySelector('.skip-link');
  if (skipEl) skipEl.textContent = skipLinkText(lang);
}

function updateHomeCopyInPlace() {
  const copy = homeHeroCopy(lang);
  const heroTitle = main.querySelector('.home-headline');
  if (heroTitle) heroTitle.innerHTML = copy.titleHtml;
  const heroCta = main.querySelector('.hero-actions .button');
  if (heroCta) {
    heroCta.href = routeHref('/database', lang, root);
    heroCta.innerHTML = `${esc(copy.cta)}${icons.arrow}`;
  }
  const homeLang = main.querySelector('[data-home-lang]');
  if (homeLang) {
    homeLang.innerHTML = renderLangSwitcher('/', lang, root, location.search);
  }
}

function mountDashboardForRow(row, params = new URLSearchParams(location.search)) {
  dashboardCtl?.dispose?.();
  dashboardCtl = null;
  if (!row) return;
  const el = main?.querySelector('[data-km-compact]');
  const compactReport = preloadMap[row.id]?.compactReport || null;
  const shownVersion = params.get('v') || row.version;
  if (!el || !compactReport || shownVersion !== row.version) return;
  dashboardCtl = mountProgramDashboard(el, compactReport, {
    lang,
    root,
    onSeekFrame: frame => {
      viewer?.seekFrame?.(frame, false);
    },
  });
  const curState = viewer?.getState?.();
  if (curState && Number.isFinite(curState.frame)) {
    dashboardCtl?.setFrame?.(curState.frame);
  } else {
    const fps = (row.fps?.num || 50) / (row.fps?.den || 1);
    const initFrame = Number(params.get('frame') ?? Number(params.get('t') || 0) * fps);
    if (Number.isFinite(initFrame) && initFrame > 0) {
      dashboardCtl?.setFrame?.(Math.round(initFrame));
    }
  }
}

function updateProgramCopyInPlace(row) {
  const crumb = main.querySelector('[data-crumb-db]');
  if (crumb) {
    crumb.href = routeHref('/database', lang, root);
    crumb.textContent = tr('比赛数据库', 'Database');
  }
  const h1 = main.querySelector('[data-program-title]');
  if (h1) h1.textContent = formatAthleteLabel(row, lang);
  const sub = main.querySelector('[data-program-subtitle]');
  if (sub) sub.textContent = `${formatEventSegment(row, lang)} · ${fmtTime(row.duration_seconds)}`;
  const segmentCrumb = main.querySelector('[data-crumb-segment]');
  if (segmentCrumb) segmentCrumb.textContent = row.segment?.[lang] || '';
  const switcher = main.querySelector('[data-program-switcher]');
  if (switcher) switcher.outerHTML = renderProgramSwitcher(catalog, row, lang, root);
  const pager = main.querySelector('[data-program-pager]');
  if (pager) pager.outerHTML = renderProgramPager(catalog, row, lang, root);
  const overview = main.querySelector('[data-program-overview]');
  if (overview) {
    const params = new URLSearchParams(location.search);
    const shownVersion = params.get('v') || row.version;
    const preload = preloadMap[row.id] || null;
    overview.outerHTML = preload?.compactReport
      ? renderProgramDashboard(row, lang, root, {
          version: shownVersion,
          overview: preload.overview || null,
          compactReport: preload.compactReport,
        })
      : renderProgramOverview(row, lang, {
          version: shownVersion,
          overview: preload?.overview || null,
        });
    mountDashboardForRow(row, params);
  }
}

function switchLanguageInPlace(nextLang) {
  if (nextLang === lang) return;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, nextLang);
  } catch {}
  const nextRoot = rootPrefixFor(activeRoute, nextLang);
  const nextUrl = new URL(routeToRelPath(activeRoute, nextLang), SITE_BASE);
  nextUrl.search = location.search;
  history.replaceState(null, '', nextUrl.pathname + nextUrl.search);

  lang = nextLang;
  root = nextRoot;
  tr = makeTr(lang);

  const activeRow =
    activeRoute === '/'
      ? null
      : catalog.find(r => activeRoute === `/program/${r.id}`) || null;

  syncDocumentMeta(activeRow);
  const headerEl = document.getElementById('site-header');
  if (headerEl) headerEl.innerHTML = renderHeader(activeRoute, lang, root, location.search);
  document.getElementById('site-footer').innerHTML = renderFooter(lang, root);

  if (activeRoute === '/') updateHomeCopyInPlace();
  else if (activeRow) updateProgramCopyInPlace(activeRow);

  bindHeader();
  viewer?.setLocale?.(lang, root);
}

function bindHeader() {
  const menuBtn = document.getElementById('menu-toggle');
  const navLinks = document.querySelector('.nav-links');
  if (menuBtn && navLinks) {
    menuBtn.onclick = event => {
      const open = navLinks.classList.toggle('open');
      event.currentTarget.setAttribute('aria-expanded', String(open));
      event.currentTarget.innerHTML = open ? icons.close : icons.menu;
    };
  }
  const supportsInPlace =
    activeRoute === '/' || catalog.some(r => activeRoute === `/program/${r.id}`);

  document.querySelectorAll('[data-lang-switch]').forEach(link => {
    const targetLang = link.dataset.langSwitch;
    const persist = () => {
      if (targetLang === 'en' || targetLang === 'zh') {
        try {
          localStorage.setItem(LANG_STORAGE_KEY, targetLang);
        } catch {}
      }
    };
    link.addEventListener('auxclick', persist);
    link.addEventListener('click', event => {
      persist();
      if (
        supportsInPlace &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey &&
        event.button === 0
      ) {
        event.preventDefault();
        switchLanguageInPlace(targetLang);
      }
    });
  });
}

function closeDatabaseReplay() {
  viewer?.dispose();
  viewer = null;
  document.querySelectorAll('.motion-record.is-expanded').forEach(el => {
    el.classList.remove('is-expanded');
  });
  document.querySelectorAll('[data-record-preview]').forEach(slot => {
    delete slot.dataset.programme;
    slot.replaceChildren();
    slot.hidden = true;
  });
  document.querySelectorAll('[data-preview]').forEach(btn => {
    btn.setAttribute('aria-expanded', 'false');
    btn.textContent = tr('在此回放', 'Preview here');
  });
}

function renderDatabaseResults() {
  closeDatabaseReplay();
  const q = databaseState.q.trim().toLowerCase();
  const events = catalogEvents(catalog);
  const rows = catalog.filter(row => {
    const terms = [
      row.id,
      row.athlete_name,
      row.athlete?.zh,
      row.athlete?.en,
      row.country,
      row.event_name,
      row.segment?.zh,
      row.segment?.en,
      ...Object.values(row.title || {}),
      ...(row.tags || []),
    ];
    return (databaseState.event === 'all' || databaseState.event === row.event_name) && terms.join(' ').toLowerCase().includes(q);
  });
  const countEl = document.getElementById('result-count');
  if (countEl) {
    countEl.textContent = tr(
      `${rows.length} 个节目`,
      rows.length === 1 ? '1 program' : `${rows.length} programs`
    );
  }
  document.querySelectorAll('[data-filter]').forEach(el => {
    const active = events.length <= 1 ? true : el.dataset.filter === databaseState.event;
    el.classList.toggle('active', active);
    el.setAttribute('aria-pressed', String(active));
  });
  const target = document.getElementById('database-records');
  if (!target) return;
  target.innerHTML = renderDatabaseRecords(rows, lang, root, preloadMap);
  bindPreviewButtons();
}

function bindPreviewButtons() {
  document.querySelectorAll('[data-preview]').forEach(b => {
    b.onclick = () => {
      const row = catalog.find(r => r.id === b.dataset.preview);
      if (!row) return;
      if (b.getAttribute('aria-expanded') === 'true') {
        closeDatabaseReplay();
        return;
      }
      openDatabaseReplay(row, {}, b);
    };
  });
}

function openDatabaseReplay(row, restore = {}, triggerBtn = null) {
  const record =
    triggerBtn?.closest('.motion-record') ||
    document.querySelector(`.motion-record[data-record-id="${row.id}"]`);
  const panel = record?.querySelector('[data-record-preview]');
  if (!record || !panel) return;
  const prevTop = record.getBoundingClientRect().top;
  closeDatabaseReplay();
  const nextTop = record.getBoundingClientRect().top;
  if (Math.abs(nextTop - prevTop) > 1) {
    window.scrollBy({ top: nextTop - prevTop, behavior: 'instant' });
  }
  const btn = triggerBtn || record.querySelector('[data-preview]');
  const preload = preloadMap[row.id] || null;
  panel.hidden = false;
  panel.innerHTML = playerMarkup(row, lang, true, { root, preloadBytes: preload?.totalBytes || 0 });
  record.classList.add('is-expanded');
  if (btn) {
    btn.setAttribute('aria-expanded', 'true');
    btn.textContent = tr('收起回放', 'Hide preview');
  }
  viewer = mountReplay(panel.firstElementChild, row, new URLSearchParams(), {
    lang,
    root,
    siteBase: SITE_BASE,
    preload,
    restore,
  });
  panel.dataset.programme = row.id;
  const rect = record.getBoundingClientRect();
  const pad = 16;
  if (rect.top < pad) {
    window.scrollBy({ top: rect.top - pad, behavior: 'smooth' });
  } else if (rect.bottom > window.innerHeight - pad) {
    const needed = rect.bottom - (window.innerHeight - pad);
    const maxDown = Math.max(0, rect.top - pad);
    const delta = Math.min(needed, maxDown);
    if (delta > 4) window.scrollBy({ top: delta, behavior: 'smooth' });
  }
}

function updateDatabase() {
  renderDatabaseResults();
  const params = new URLSearchParams();
  if (databaseState.q) params.set('q', databaseState.q);
  if (databaseState.event !== 'all') params.set('event', databaseState.event);
  const queryStr = params.size ? '?' + params.toString() : '';
  history.replaceState(null, '', location.pathname + queryStr);
  document.querySelectorAll('[data-lang-switch]').forEach(a => {
    const targetLang = a.dataset.langSwitch;
    a.href = routeHref('/database', targetLang, root) + queryStr;
  });
}

function initDatabase(params) {
  const events = catalogEvents(catalog);
  const requestedEvent = params.get('event') || 'all';
  databaseState.q = params.get('q') || '';
  databaseState.event = events.includes(requestedEvent) ? requestedEvent : 'all';
  const searchInput = document.getElementById('database-search');
  if (searchInput) searchInput.value = databaseState.q;

  if (databaseState.q || databaseState.event !== 'all') {
    renderDatabaseResults();
  } else {
    bindPreviewButtons();
  }

  if (searchInput) {
    searchInput.oninput = event => {
      databaseState.q = event.target.value;
      updateDatabase();
    };
  }
  document.querySelectorAll('[data-filter]').forEach(el => {
    el.onclick = () => {
      if (events.length <= 1) return;
      databaseState.event = el.dataset.filter;
      updateDatabase();
    };
  });
  const resetBtn = document.getElementById('reset-search');
  if (resetBtn) {
    resetBtn.onclick = () => {
      databaseState = { q: '', event: 'all' };
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
      updateDatabase();
    };
  }
}

function download(filename, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function initSyntheticProgram(params) {
  const { RinkViewer, SYNTHETIC_VIEWER_METADATA } = await import(`./viewer.js?v=${ASSET_VERSION}`);
  const updateState = state => {
    document.getElementById('program-time').textContent = fmtTime(state.time, true);
    const timeline = document.getElementById('timeline');
    timeline.value = state.frame;
    timeline.setAttribute('aria-valuetext', `${tr('第 ', 'Frame ')}${state.frame} · ${fmtTime(state.time, true)}`);
    document.getElementById('timeline-fill').style.width = `${(state.frame / 4499) * 100}%`;
    const play = document.getElementById('play-toggle');
    play.innerHTML = state.playing ? icons.pause : icons.play;
    play.setAttribute('aria-label', state.playing ? tr('暂停', 'Pause') : tr('播放', 'Play'));
    document.getElementById('metric-speed').textContent = state.speed === null ? '—' : state.speed.toFixed(2);
    document.getElementById('metric-x').textContent = state.position === null ? '—' : state.position[0].toFixed(2);
    document.getElementById('metric-y').textContent = state.position === null ? '—' : state.position[1].toFixed(2);
    document.getElementById('metric-frame').textContent = state.frame;
    document.getElementById('metric-status').textContent =
      state.quality === 'missing' ? tr('缺测', 'missing') : tr('合成', 'synthetic');
    document.getElementById('quality-overlay').classList.toggle('show', state.quality === 'missing');
    document.getElementById('play-speed').value = String(state.playbackRate);
    document.querySelectorAll('[data-layer]').forEach(el => {
      el.checked = Boolean(state.layers[el.dataset.layer]);
    });
    document.querySelectorAll('[data-camera]').forEach(el => {
      const active = el.dataset.camera === state.camera;
      el.classList.toggle('active', active);
      el.setAttribute('aria-pressed', String(active));
    });
  };

  viewer = new RinkViewer(document.getElementById('program-canvas'), {
    initialFrame: 600,
    showStatusBadge: false,
    onFrame: updateState,
  });
  if (params.has('t') && Number.isFinite(Number(params.get('t')))) {
    viewer.seek(Math.round(Number(params.get('t')) * 50));
  }
  if (['perspective', 'top', 'follow'].includes(params.get('view'))) {
    viewer.setCamera(params.get('view'));
  }
  document.getElementById('play-toggle').onclick = () => viewer.toggle();
  document.getElementById('frame-prev').onclick = () => viewer.step(-1);
  document.getElementById('frame-next').onclick = () => viewer.step(1);
  document.getElementById('timeline').oninput = event => {
    viewer.pause();
    viewer.seek(+event.target.value);
  };
  document.getElementById('play-speed').onchange = event => viewer.setSpeed(+event.target.value);
  document.getElementById('reset-camera').onclick = () => viewer.resetCamera();
  document.querySelectorAll('[data-camera]').forEach(el => {
    el.onclick = () => viewer.setCamera(el.dataset.camera);
  });
  document.querySelectorAll('[data-layer]').forEach(el => {
    el.onchange = () => viewer.setLayers({ [el.dataset.layer]: el.checked });
  });
  document.querySelectorAll('[data-seek]').forEach(el => {
    el.onclick = () => {
      viewer.pause();
      viewer.seek(+el.dataset.seek * 50);
      document.querySelector('.frame-details').open = true;
    };
  });
  document.getElementById('player').onkeydown = event => {
    if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'A'].includes(event.target.tagName)) return;
    if (event.code === 'Space') {
      event.preventDefault();
      viewer.toggle();
    }
    if (['ArrowRight', 'ArrowLeft'].includes(event.code)) {
      event.preventDefault();
      viewer.step(event.code === 'ArrowRight' ? 1 : -1);
    }
  };
  document.getElementById('share-moment').onclick = async () => {
    const state = viewer.getState();
    const url = new URL(routeToRelPath('/program/synthetic-study-001', lang), SITE_BASE);
    url.search = `t=${state.time.toFixed(2)}&view=${state.camera}`;
    try {
      await navigator.clipboard.writeText(url.href);
      toast(tr('已复制当前时间与视角的链接', 'Copied a link to this time and view'));
    } catch {
      document.getElementById('share-fallback').innerHTML = `<label class="share-fallback">${tr('复制此链接', 'Copy this link')}<input id="share-url" readonly aria-label="${tr('当前时刻链接', 'Link to this moment')}"></label>`;
      const input = document.getElementById('share-url');
      input.value = url.href;
      input.select();
    }
  };
  document.getElementById('download-json').onclick = () => {
    const payload = {
      ...SYNTHETIC_VIEWER_METADATA,
      download_schema_version: 'rinkscience.viewer-demo.v0.1',
      warning: 'SYNTHETIC INTERACTION DEMO — NOT ATHLETE MEASUREMENT',
      coordinate_system: { origin: 'rink center', x: 'long side', y: 'short side', z: 'up', units: 'm (synthetic assumption)' },
      trajectory_semantics: 'synthetic_root_vertical_projection',
      frames: viewer.getFrames(),
    };
    download('rinkspace_synthetic_study_001.json', JSON.stringify(payload, null, 2), 'application/json');
    toast(tr('已导出 4,500 帧合成数据', 'Exported 4,500 synthetic frames'));
  };
  document.getElementById('download-csv').onclick = () => {
    const rows = ['data_kind,frame_index0,timestamp_s,x_m,y_m,z_m,speed_m_s,status'];
    for (const frame of viewer.getFrames()) {
      rows.push(
        [
          'synthetic',
          frame.frame,
          frame.time.toFixed(2),
          ...(frame.position ? frame.position.map(n => n.toFixed(6)) : ['', '', '']),
          frame.speed === null ? '' : frame.speed.toFixed(6),
          frame.quality,
        ].join(',')
      );
    }
    download('rinkspace_synthetic_trajectory.csv', rows.join('\r\n'), 'text/csv;charset=utf-8');
    toast(tr('已导出 CSV，保留缺测空值', 'Exported CSV with missing values preserved'));
  };
  updateState(viewer.getState());
}

async function loadBootstrap() {
  const el = document.getElementById('rinkspace-bootstrap');
  if (el?.textContent) {
    try {
      const parsed = JSON.parse(el.textContent);
      catalog = Array.isArray(parsed.catalog) ? parsed.catalog : [];
      preloadMap = parsed.preload || {};
      return;
    } catch {}
  }
  try {
    const response = await fetch(new URL('data/catalog.json', SITE_BASE));
    if (!response.ok) throw new Error('Catalog unavailable');
    catalog = await response.json();
  } catch {
    catalog = [];
  }
}

async function boot() {
  if (redirectLegacyHashIfNeeded()) return;

  await loadBootstrap();
  bindHeader();

  const skipEl = document.querySelector('.skip-link');
  if (skipEl && main) {
    skipEl.onclick = event => {
      event.preventDefault();
      main.focus();
      main.scrollIntoView({ block: 'start' });
    };
  }

  document.addEventListener('keydown', event => {
    if (
      event.key === '/' &&
      activeRoute === '/database' &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)
    ) {
      event.preventDefault();
      document.getElementById('database-search')?.focus();
    }
    if (event.key === 'Escape') {
      const menu = document.querySelector('.nav-links.open');
      if (menu) document.getElementById('menu-toggle')?.click();
    }
  });

  window.addEventListener('hashchange', () => {
    redirectLegacyHashIfNeeded();
  });

  const params = new URLSearchParams(location.search);

  if (activeRoute === '/') {
    const featured = catalog[0];
    const playerEl = main?.querySelector('.motion-player');
    if (featured && playerEl) {
      viewer = mountReplay(playerEl, featured, params, {
        lang,
        root,
        siteBase: SITE_BASE,
        preload: preloadMap[featured.id] || null,
      });
    }
  } else if (activeRoute === '/database') {
    initDatabase(params);
  } else if (activeRoute === '/program/synthetic-study-001') {
    await initSyntheticProgram(params);
  } else {
    const row = catalog.find(r => activeRoute === `/program/${r.id}`);
    const playerEl = main?.querySelector('.motion-player');
    if (row && playerEl) {
      if (params.get('v') && params.get('v') !== row.version) {
        updateProgramCopyInPlace(row);
      } else {
        mountDashboardForRow(row, params);
      }
      viewer = mountReplay(playerEl, row, params, {
        lang,
        root,
        siteBase: SITE_BASE,
        preload: preloadMap[row.id] || null,
        onFrame: frame => {
          dashboardCtl?.setFrame?.(frame);
        },
      });
    }
  }
}

boot();
