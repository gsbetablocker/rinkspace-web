/**
 * Shared bilingual copy, metadata, route helpers, and static/client UI templates
 * for RinkSpace (used by both scripts/build_site.mjs and browser runtime).
 */

export const SITE_DEFAULT_ORIGIN = 'https://rinksciencelab.org';
export const ASSET_VERSION = '20261217v';
export const PLAYER_BUNDLE_VERSION = '20261217t';
export const LANG_STORAGE_KEY = 'rinkscience-language';

export const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));

export const makeTr = lang => (zh, en) => (lang === 'zh' ? zh : en);

/** Camera view the player opens with when the URL does not request one. */
export const DEFAULT_VIEW = 'full';

/**
 * ISU element code -> kind, used to color the timeline and the element chips.
 * Order matters: spins (…Sp…) and sequences (…Sq…) are checked before jumps,
 * because e.g. StSq would otherwise match the Salchow prefix.
 */
export function elementKind(label) {
  const code = String(label || '');
  if (/Sp/.test(code)) return 'spin';
  if (/Sq/.test(code)) return 'seq';
  if (/\+|^[1-4]?(A|T|S|Lo|F|Lz|Eu)/.test(code)) return 'jump';
  return 'other';
}

export function elementKindLabel(kind, lang) {
  const tr = makeTr(lang);
  return (
    {
      jump: tr('跳跃', 'Jump'),
      spin: tr('旋转', 'Spin'),
      seq: tr('步法', 'Step sequence'),
    }[kind] || tr('其他', 'Other')
  );
}

/**
 * One clock format for the whole site: `m:ss`, or `m:ss.cc` when precise.
 * Both variants round to the nearest unit so durations agree everywhere
 * (database, page subtitle, player total, element chips).
 */
export function fmtTime(seconds, precise = false) {
  if (!Number.isFinite(seconds)) return '—';
  if (precise) {
    const centis = Math.round(seconds * 100);
    return `${Math.floor(centis / 6000)}:${String(Math.floor(centis / 100) % 60).padStart(2, '0')}.${String(centis % 100).padStart(2, '0')}`;
  }
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export const fmtShort = seconds => fmtTime(seconds, false);

/**
 * CJK headline helper: split copy on `|` into no-wrap phrases so Chinese titles
 * only break between words (e.g. never 空/间). Text without `|` is returned as is.
 */
export function phrases(text) {
  const value = String(text ?? '');
  if (!value.includes('|')) return esc(value);
  return value
    .split('|')
    .map(part => `<span class="nw">${esc(part)}</span>`)
    .join('');
}

/** Homepage hero copy, shared by the static prerender and in-place language switch.
 *  The homepage has no top navbar: brand wordmark + conversational 3D hook, primary
 *  catalog button, language switcher, and the 3D replay as the clear centerpiece. */
export function homeHeroCopy(lang) {
  const tr = makeTr(lang);
  return {
    titleHtml: phrases(tr('换个角度，|在 3D 冰场里|重看花滑', 'Watch figure skating in 3D, from any angle.')),
    cta: tr('浏览全部节目', 'Browse all programs'),
  };
}

export function fmtMB(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0';
  return (bytes / (1024 * 1024)).toFixed(1);
}

export function normalizeRoute(route) {
  if (!route || route === '/') return '/';
  let clean = String(route).trim();
  if (!clean.startsWith('/')) clean = '/' + clean;
  clean = clean.replace(/\/+$/, '');
  return clean || '/';
}

export function routeToRelPath(route, lang = 'en') {
  const clean = normalizeRoute(route);
  const suffix = clean === '/' ? '' : clean.slice(1) + '/';
  return (lang === 'zh' ? 'zh/' : '') + suffix;
}

export function rootPrefixFor(route, lang = 'en') {
  const rel = routeToRelPath(route, lang);
  if (!rel) return './';
  const depth = rel.split('/').filter(Boolean).length;
  return '../'.repeat(depth);
}

export function routeHref(route, lang = 'en', root = './') {
  return root + routeToRelPath(route, lang);
}

export function assetHref(relPath, root = './') {
  return root + String(relPath || '').replace(/^\.\//, '');
}

const svg = (body, size = 20) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const UI_ICONS = {
  play: svg('<path d="m9 5 11 7-11 7Z" fill="currentColor" stroke="none"/>'),
  pause: svg('<path d="M8 5v14M16 5v14" stroke-width="4"/>'),
  arrow: svg('<path d="M5 12h14m-6-6 6 6-6 6"/>'),
  diagonal: svg('<path d="M6 18 18 6M6 6h12v12"/>'),
  search: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>'),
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

const playerIcon = (body, size = 20) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const PLAYER_ICONS = {
  play: playerIcon('<path d="M7.5 5.25 18.75 12 7.5 18.75Z" fill="currentColor" stroke="none"/>', 22),
  playHero: playerIcon('<path d="M8.5 5.5 19.5 12 8.5 18.5Z" fill="currentColor" stroke="none"/>', 34),
  pause: playerIcon(
    '<rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
    22
  ),
  prev: playerIcon('<path d="M6 6v12"/><path d="M18 6.5 9.5 12 18 17.5Z" fill="currentColor" stroke="none"/>', 18),
  next: playerIcon('<path d="M18 6v12"/><path d="M6 6.5 14.5 12 6 17.5Z" fill="currentColor" stroke="none"/>', 18),
  camera: playerIcon('<rect x="3" y="6.5" width="12.5" height="11" rx="2"/><path d="m15.5 10.2 5.5-3.2v10l-5.5-3.2"/>', 17),
  chevronDown: playerIcon('<path d="m6 9 6 6 6-6"/>', 13),
  settings: playerIcon('<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/>', 18),
  reset: playerIcon('<path d="M4 10a8 8 0 1 1 1.5 6.5M4 4.5V10h5.5"/>', 15),
  layers: playerIcon('<path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>', 18),
  help: playerIcon('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.7.9c0 1.6-2.3 2.1-2.3 3.4"/><circle cx="12" cy="17.2" r="0.6" fill="currentColor"/>', 16),
  share: playerIcon('<path d="M4 12v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>', 18),
  check: playerIcon('<path d="m5 12 4.5 4.5L19 7"/>', 18),
  fsEnter: playerIcon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 19),
  fsExit: playerIcon('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>', 19),
  orbit: playerIcon('<path d="M21 12a9 9 0 1 1-9-9"/><path d="M12 3c2.5 2.4 4 5.6 4 9s-1.5 6.6-4 9"/><path d="M3 12h18"/><path d="m17 3 4 1-1 4"/>', 15),
  pan: playerIcon('<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>', 15),
  zoom: playerIcon('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2M11 8v6M8 11h6"/>', 15),
};

// Chinese country names for athlete labels; unknown codes fall back to "Name (CODE)".
const COUNTRY_ZH = {
  JPN: '日本', CHN: '中国', KOR: '韩国', USA: '美国', CAN: '加拿大', FRA: '法国', ITA: '意大利', GER: '德国',
  GEO: '格鲁吉亚', BEL: '比利时', EST: '爱沙尼亚', SUI: '瑞士', GBR: '英国', ESP: '西班牙', AUS: '澳大利亚', TPE: '中华台北',
  KAZ: '哈萨克斯坦', UKR: '乌克兰', POL: '波兰', CZE: '捷克', SWE: '瑞典', FIN: '芬兰', NED: '荷兰', AUT: '奥地利', HUN: '匈牙利',
  ISR: '以色列', LAT: '拉脱维亚', LTU: '立陶宛', PHI: '菲律宾', THA: '泰国', TUR: '土耳其', ARM: '亚美尼亚', AZE: '阿塞拜疆',
};

export function formatAthleteLabel(row, lang = 'en') {
  const name = row?.athlete?.[lang] || row?.title?.[lang] || row?.athlete_name || '';
  if (!row?.athlete?.[lang] || !row?.country) return name;
  if (lang === 'zh' && COUNTRY_ZH[row.country]) return `${name}（${COUNTRY_ZH[row.country]}）`;
  return `${name} (${row.country})`;
}

/** One-line pointer from download areas to the single Credits & licenses section. */
export function creditsNote(lang, root = './') {
  const tr = makeTr(lang);
  return `<p class="motion-research-note motion-research-licenses">${tr('下载内容用到的开源组件见', 'Open-source components in these files are listed under')} <a class="inline-link" href="${esc(routeHref('/about', lang, root))}#licensing">${tr('许可与致谢', 'Credits & licenses')}</a>${tr('。', '.')}</p>`;
}

export function formatEventSegment(row, lang = 'en') {
  const event = row?.event_name || '';
  const seg = row?.segment?.[lang] || '';
  return event && seg ? `${event} · ${seg}` : event || seg;
}

export function catalogEvents(catalog) {
  const seen = new Set();
  const events = [];
  for (const row of catalog || []) {
    if (row?.event_name && !seen.has(row.event_name)) {
      seen.add(row.event_name);
      events.push(row.event_name);
    }
  }
  return events;
}

export function pageMeta(route, lang, row = null) {
  const tr = makeTr(lang);
  const clean = normalizeRoute(route);
  if (row && clean.endsWith('/report')) {
    const athleteZh = formatAthleteLabel(row, 'zh');
    const athleteEn = formatAthleteLabel(row, 'en');
    const eventSegZh = formatEventSegment(row, 'zh');
    const eventSegEn = formatEventSegment(row, 'en');
    return {
      title: tr(
        `${athleteZh} · 三维运动学报告 — RinkSpace`,
        `${athleteEn} · 3D Kinematics Report — RinkSpace`
      ),
      description: tr(
        `${athleteZh}（${eventSegZh}）单节目三维运动学深度报告：滑行速度分布、二维冰面多图层轨迹、技术跳跃抛物线、旋转分姿态定心圆与步法用刃分析。`,
        `Single-program 3D kinematics report for ${athleteEn} (${eventSegEn}): skating speed, multi-layer 2D rink maps, jump trajectories, spin centering circles, and edgework.`
      ),
      ogImage: row.cover || row.poster,
    };
  }
  if (row) {
    const athleteZh = formatAthleteLabel(row, 'zh');
    const athleteEn = formatAthleteLabel(row, 'en');
    const eventSegZh = formatEventSegment(row, 'zh');
    const eventSegEn = formatEventSegment(row, 'en');
    return {
      title: `${formatAthleteLabel(row, lang)} · ${formatEventSegment(row, lang)} — RinkSpace`,
      description: tr(
        `${athleteZh}，${eventSegZh} 三维空间回放。${row.description.zh} 支持自由视角、逐帧检查与坐标下载。`,
        `Interactive 3D spatial replay of ${athleteEn} — ${eventSegEn}. ${row.description.en} Orbit freely, step frame by frame, and download coordinates.`
      ),
      ogImage: row.cover || row.poster,
    };
  }
  if (clean === '/') {
    return {
      title: tr(
        'RinkSpace — 花样滑冰三维空间回放数据库 | RinkScience Lab',
        'RinkSpace — 3D Spatial Replay Database for Figure Skating | RinkScience Lab'
      ),
      description: tr(
        'RinkScience Lab 出品的花样滑冰三维空间回放数据库。从比赛转播中还原三维冰场、选手的身体姿态、双脚冰刀和滑行路线，可以自由旋转视角、逐帧回看。',
        'Rewatch figure skating programs from any angle. RinkSpace rebuilds the rink, the skater’s motion and both blades from broadcast video, so you can orbit and step through every frame.'
      ),
    };
  }
  if (clean === '/database' || clean === '/archive') {
    return {
      title: tr('比赛数据库 — RinkSpace | RinkScience Lab', 'Competition Database — RinkSpace | RinkScience Lab'),
      description: tr(
        '按选手、赛事或节目检索 RinkSpace 花样滑冰三维空间重建记录，支持页面内快速预览与逐帧坐标下载。',
        'Search and browse RinkSpace 3D figure skating reconstructions by athlete, competition, or program with interactive replay and downloadable frame coordinates.'
      ),
    };
  }
  if (clean === '/guide') {
    return {
      title: tr('数据解读指南 — RinkSpace | RinkScience Lab', 'Reading the Data — RinkSpace | RinkScience Lab'),
      description: tr(
        '用通俗直观的图示解读 RinkSpace 花样滑冰三维数据：重心滑速与冰面覆盖率、跳跃重心高度与冰刀离冰高度、骨盆净转角、等效倾角及 T1–T4 证据分级。',
        'A visual guide to RinkSpace 3D figure skating metrics: skating speed, ice coverage, center-of-mass jump height vs blade clearance, airborne rotation, edge lean, and T1-T4 evidence tiers.'
      ),
    };
  }
  if (clean === '/technical' || clean === '/method' || clean === '/policy') {
    return {
      title: tr('技术架构 — RinkSpace | RinkScience Lab', 'Technical Architecture — RinkSpace | RinkScience Lab'),
      description: tr(
        '了解 RinkSpace 如何从一路比赛转播中求出三维冰场、逐帧相机、选手姿态和双脚冰刀的运动，以及背后的 GPU 求解器。',
        'How RinkSpace recovers a 3D rink, the camera in every frame, the skater’s pose and both blades from a single broadcast camera, and the GPU solver behind it.'
      ),
    };
  }
  if (['/about', '/lab', '/vision', '/notes', '/rinkspace'].includes(clean)) {
    return {
      title: tr('关于 RinkScience Lab', 'About RinkScience Lab'),
      description: tr(
        'RinkScience Lab 是由花样滑冰爱好者发起的独立非营利研究机构，致力于推动花滑视觉分析与 AI 研究的开源透明，让更多人看懂花样滑冰。',
        'RinkScience Lab is an independent, non-commercial, not-for-profit research lab founded by figure skating fans, advancing open visual and AI research so more people can understand figure skating.'
      ),
    };
  }
  if (clean === '/program/synthetic-study-001') {
    return {
      title: tr('空间回放示例 — RinkSpace', 'Spatial Replay Demo — RinkSpace'),
      description: tr(
        'RinkSpace 合成轨迹交互演示，用于界面控制、缺测区间显示与数据导出格式验证。',
        'Synthetic trajectory interaction fixture for testing RinkSpace controls, missing-interval display, and export formats.'
      ),
    };
  }
  return {
    title: tr('页面未找到 — RinkSpace', 'Page Not Found — RinkSpace'),
    description: tr(
      '未找到该页面，返回 RinkSpace 花样滑冰三维空间回放数据库继续浏览。',
      'The requested page could not be found. Continue exploring the RinkSpace 3D figure skating spatial replay database.'
    ),
  };
}

export function skipLinkText(lang) {
  return lang === 'zh' ? '跳转到主要内容' : 'Skip to main content';
}

export function renderLangSwitcher(activeRoute, lang, root, querySuffix = '') {
  const tr = makeTr(lang);
  const clean = normalizeRoute(activeRoute);
  const enHref = routeHref(clean, 'en', root) + querySuffix;
  const zhHref = routeHref(clean, 'zh', root) + querySuffix;

  return `<div class="lang-switch" role="group" aria-label="${tr('语言切换', 'Language')}">
    ${
      lang === 'en'
        ? `<span class="lang-opt active" aria-current="true">EN</span><a class="lang-opt" href="${esc(zhHref)}" hreflang="zh-Hans" lang="zh-CN" data-lang-switch="zh">中文</a>`
        : `<a class="lang-opt" href="${esc(enHref)}" hreflang="en" lang="en" data-lang-switch="en">EN</a><span class="lang-opt active" aria-current="true">中文</span>`
    }
  </div>`;
}

export function renderHeader(activeRoute, lang, root, querySuffix = '') {
  const tr = makeTr(lang);
  const clean = normalizeRoute(activeRoute);
  const databaseActive = ['/database', '/archive'].includes(clean) || clean.startsWith('/program/');
  const guideActive = clean === '/guide';
  const techActive = ['/technical', '/method', '/policy'].includes(clean);
  const aboutActive = ['/about', '/lab', '/notes', '/vision', '/rinkspace'].includes(clean);

  const nav = [
    ['/', tr('首页', 'Home'), clean === '/'],
    ['/database', tr('比赛数据库', 'Database'), databaseActive],
    ['/guide', tr('数据解读', 'Reading the Data'), guideActive],
    ['/technical', tr('技术说明', 'How it works'), techActive],
    ['/about', tr('关于', 'About'), aboutActive],
  ];

  const langSwitcher = renderLangSwitcher(clean, lang, root, querySuffix);

  return `<div class="wrap nav-row">
    <a class="brand" href="${esc(routeHref('/', lang, root))}" aria-label="RinkScience Lab ${tr('首页', 'home')}">
      <span><span class="brand-rink">Rink</span>Science <span class="brand-lab">Lab</span><small lang="la">Scientia in Glacie</small></span>
    </a>
    <nav class="nav-links" aria-label="${tr('主导航', 'Main navigation')}">
      ${nav
        .map(
          ([url, label, active]) =>
            `<a href="${esc(routeHref(url, lang, root))}"${active ? ' class="active" aria-current="page"' : ''}>${label}</a>`
        )
        .join('')}
    </nav>
    <div class="nav-actions">
      ${langSwitcher}
      <button class="icon-button menu-button" id="menu-toggle" type="button" aria-expanded="false" aria-label="${tr('展开导航', 'Open navigation')}">${UI_ICONS.menu}</button>
    </div>
  </div>`;
}

/**
 * Brand wordmark matching the 3D center-ice watermark in web/replay-scene.js:
 * light "Rink" + semibold "Space" in two glacial blues, with the i's tittle
 * replaced by a cyan tracking dot. Real text stays in .sr-only for search,
 * screen readers, and copy-paste.
 */
export function renderRinkSpaceMark() {
  return '<span class="rs-mark"><span class="sr-only">RinkSpace</span><span class="rs-rink" aria-hidden="true">R<span class="rs-i">&#x0131;</span>nk</span><span class="rs-space" aria-hidden="true">Space</span></span>';
}

export function renderFooter(lang, root) {
  const tr = makeTr(lang);
  return `<div class="wrap footer-row">
    <a href="${esc(routeHref('/', lang, root))}" class="footer-brand">${renderRinkSpaceMark()}<span class="footer-by">by RinkScience Lab</span></a>
    <div class="footer-links">
      <a href="${esc(routeHref('/guide', lang, root))}">${tr('数据解读', 'Reading the Data')}</a>
      <a href="${esc(routeHref('/technical', lang, root))}">${tr('技术说明', 'How it works')}</a>
      <a href="${esc(routeHref('/about', lang, root))}">${tr('关于 RinkScience Lab', 'About RinkScience Lab')}</a>
      <a href="${esc(routeHref('/about', lang, root))}#licensing">${tr('许可与致谢', 'Credits & licenses')}</a>
      <span>© 2026 RinkScience Lab</span>
    </div>
  </div>`;
}

export function renderPlayerMarkup(row, lang, { compact = false, root = './', preloadBytes = 0, downloads = null, belowStage = '' } = {}) {
  const tr = makeTr(lang);
  const views = ['follow', 'full', 'top', 'side'];
  const viewLabels = [tr('跟随', 'Follow'), tr('全场', 'Rink'), tr('俯视', 'Top'), tr('侧视', 'Side')];
  const defaultViewLabel = viewLabels[views.indexOf(DEFAULT_VIEW)];
  const posterSrc = assetHref(row.cover || row.poster, root);
  const programHref = routeHref(`/program/${row.id}`, lang, root);
  const sizeHint = preloadBytes > 0 ? `${fmtMB(preloadBytes)} MB` : '';

  const noscriptNotice = `<noscript>
    <div class="motion-noscript" role="note">
      <strong>${tr('交互式三维回放需要启用 JavaScript 与 WebGL2', 'Interactive 3D playback requires JavaScript & WebGL2')}</strong>
      <p>${tr(
        '你仍可查看上方的冰面滑行路线预览图，阅读下方节目概览，或前往技术与关于页面浏览项目文档。',
        'You can still inspect the top-down skating route preview above, read the program overview below, or browse the Technical and About pages.'
      )}</p>
      ${
        lang === 'en'
          ? `<p class="motion-noscript-alt" lang="zh-CN">中文访客可访问 <a href="${esc(routeHref(compact ? '/' : `/program/${row.id}`, 'zh', root))}">中文版页面</a>。</p>`
          : `<p class="motion-noscript-alt" lang="en">English version available at <a href="${esc(routeHref(compact ? '/' : `/program/${row.id}`, 'en', root))}">RinkSpace (EN)</a>.</p>`
      }
    </div>
  </noscript>`;

  const staticResearchLinks =
    !compact && downloads
      ? `<noscript><div class="motion-downloads motion-noscript-downloads">
          <a href="${esc(assetHref(downloads.manifest, root))}" download>${tr('清单 JSON', 'Manifest JSON')}</a>
          <a href="${esc(assetHref(downloads.replay, root))}" download>${tr('三维回放 GLB', 'Replay GLB')}</a>
          <a href="${esc(assetHref(downloads.analysis, root))}" download>${tr('逐帧坐标 BIN', 'Analysis BIN')}</a>
          ${downloads.report ? `<a href="${esc(assetHref(downloads.report, root))}" download>${tr('运动学报告 JSON', 'Kinematics Report JSON')}</a>` : ''}
        </div>${creditsNote(lang, root)}</noscript>`
      : '';

  return `<section class="motion-player${compact ? ' motion-compact' : ''}" data-programme-id="${esc(row.id)}" tabindex="0" aria-label="${tr('三维空间回放播放器', '3D spatial replay player')}">
    <div class="motion-stage">
      <img class="motion-poster" src="${esc(posterSrc)}" alt="${tr('节目冰面滑行路线预览图', 'Top-down skating route preview')}" fetchpriority="high" decoding="async">
      <canvas aria-label="${tr('三维冰场回放，可左键旋转、右键平移、滚轮缩放', '3D ice rink replay. Left-drag to orbit, right-drag to pan, scroll to zoom')}"></canvas>

      <div class="motion-top-hud">
        <div class="motion-top-left">
          <div class="motion-speed-hud" data-speed-hud title="${tr('滑行速度', 'Skating speed')}">
            <span class="motion-speed-approx" aria-hidden="true" hidden>≈</span>
            <strong class="motion-speed-val" data-speed>—</strong>
            <span class="motion-speed-unit">km/h</span>
          </div>
          ${
            compact
              ? `<div class="motion-title-pill" data-title-pill><span>${esc(formatEventSegment(row, lang))}</span><strong>${esc(formatAthleteLabel(row, lang))}</strong></div>`
              : ''
          }
        </div>
        <div class="motion-top-right">
          ${
            compact
              ? `<a class="motion-open-pill" href="${esc(programHref)}" data-open><span data-open-label>${tr('完整节目页', 'Full view')}</span> →</a>`
              : ''
          }
        </div>
      </div>

      <div class="motion-hero-overlay" data-hero-overlay>
        <button class="motion-hero-play" type="button" data-action="hero-play" aria-label="${tr('播放回放', 'Play replay')}" disabled>
          ${PLAYER_ICONS.playHero}
        </button>

        <div class="motion-guide-card" data-guide>
          <div class="motion-guide-head">${PLAYER_ICONS.orbit}<span data-i18n="guideHead">${tr('3D 自由视角 · 可随时旋转缩放细看动作', 'Interactive 3D Rink · Orbit & Zoom Freely')}</span></div>
          <div class="motion-guide-items motion-guide-mouse">
            <span>${PLAYER_ICONS.orbit}<b data-i18n="gLeft">${tr('左键拖动', 'Left drag')}</b> <em data-i18n="gOrbit">${tr('旋转视角', 'Orbit')}</em></span>
            <span>${PLAYER_ICONS.pan}<b data-i18n="gRight">${tr('右键拖动', 'Right drag')}</b> <em data-i18n="gPan">${tr('平移冰场', 'Pan')}</em></span>
            <span>${PLAYER_ICONS.zoom}<b data-i18n="gScroll">${tr('滚轮', 'Scroll')}</b> <em data-i18n="gZoom">${tr('缩放远近', 'Zoom')}</em></span>
            <span class="motion-guide-keys"><kbd>Space</kbd> <em data-i18n="gPlay">${tr('播放', 'Play')}</em> · <kbd>←</kbd><kbd>→</kbd> <em data-i18n="gStep">${tr('逐帧', 'Step')}</em> · <kbd>F</kbd> <em data-i18n="gFull">${tr('全屏', 'Full')}</em></span>
          </div>
          <div class="motion-guide-items motion-guide-touch">
            <span>${PLAYER_ICONS.orbit}<b data-i18n="gTouch1">${tr('单指拖动', '1-finger drag')}</b> <em data-i18n="gTouchOrbit">${tr('旋转视角', 'Orbit')}</em></span>
            <span>${PLAYER_ICONS.zoom}<b data-i18n="gTouch2">${tr('双指捏合 / 拖动', '2-finger pinch')}</b> <em data-i18n="gTouchZoom">${tr('缩放与平移', 'Zoom & pan')}</em></span>
          </div>
        </div>
      </div>

      <div class="motion-loader is-indeterminate" data-loader role="status" aria-live="polite">
        <div class="motion-loader-head">
          <span class="motion-loader-label" data-loader-label>${tr('正在准备三维冰场…', 'Preparing 3D rink…')}</span>
          <span class="motion-loader-meta mono" data-loader-meta>${sizeHint ? esc(sizeHint) : ''}</span>
        </div>
        <div class="motion-loader-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-loader-bar>
          <div class="motion-loader-fill" data-loader-fill></div>
        </div>
        <div class="motion-loader-actions" data-loader-actions hidden></div>
      </div>

      ${noscriptNotice}

      <div class="motion-popover motion-view-popover" data-view-popover hidden role="dialog" aria-label="${tr('机位视角', 'Camera view')}">
        <div class="motion-pop-section">
          <div class="motion-pop-title" data-i18n="popViews">${tr('机位视角', 'Camera view')}</div>
          <div class="motion-view-grid" role="group" aria-label="${tr('机位视角', 'Camera view')}">
            ${views
              .map(
                (v, i) =>
                  `<button class="motion-view-option" type="button" data-view="${v}" aria-pressed="${v === DEFAULT_VIEW}"><span data-view-text>${viewLabels[i]}</span><kbd>${i + 1}</kbd></button>`
              )
              .join('')}
          </div>
        </div>
        <button class="motion-pop-action" type="button" data-action="reset-view">
          <span class="motion-pop-action-main">${PLAYER_ICONS.reset}<span data-i18n="resetView">${tr('复位当前视角', 'Reset camera view')}</span></span>
          <kbd>R</kbd>
        </button>
      </div>

      <div class="motion-popover motion-settings-popover" data-popover hidden role="dialog" aria-label="${tr('播放与显示设置', 'Playback & display settings')}">
        <div class="motion-pop-section">
          <div class="motion-pop-title" data-i18n="popRate">${tr('播放倍速', 'Playback speed')}</div>
          <div class="motion-seg motion-seg-4" role="group" aria-label="${tr('播放倍速', 'Playback speed')}">
            ${[0.25, 0.5, 1, 2]
              .map(r => `<button type="button" data-rate="${r}" aria-pressed="${r === 1}">${r}×</button>`)
              .join('')}
          </div>
        </div>
        <div class="motion-pop-section">
          <div class="motion-pop-title" data-i18n="popDisplay">${tr('显示图层', 'Display')}</div>
          <div class="motion-pop-toggles">
            <label><input type="checkbox" data-layer="body" checked><span data-i18n="layerBody">${tr('人体', 'Skater')}</span></label>
            <label><input type="checkbox" data-layer="shoes" checked><span data-i18n="layerShoes">${tr('冰鞋', 'Skates')}</span></label>
            <label><input type="checkbox" data-layer="skeleton"><span data-i18n="layerSkel">${tr('骨架', 'Skeleton')}</span></label>
            <label><input type="checkbox" data-layer="speed" checked><span data-i18n="layerSpeed">${tr('滑速显示', 'Speed HUD')}</span></label>
            <label title="${tr('按 IIHF 标准位置绘制的参考线', 'Reference lines at IIHF standard positions')}"><input type="checkbox" data-layer="markings"><span data-i18n="layerMarkings">${tr('冰面参考线', 'Rink markings')}</span></label>
          </div>
        </div>
        <div class="motion-pop-section">
          <div class="motion-pop-title" data-i18n="popTrail">${tr('质心冰面轨迹', 'COM ice path')}</div>
          <div class="motion-seg" role="group" aria-label="${tr('轨迹模式', 'Path mode')}">
            <button type="button" data-trail-mode="full" aria-pressed="true" data-i18n="trailFull">${tr('全程', 'Full')}</button>
            <button type="button" data-trail-mode="recent" aria-pressed="false" data-i18n="trailRecent">${tr('尾迹', 'Trail')}</button>
            <button type="button" data-trail-mode="off" aria-pressed="false" data-i18n="trailOff">${tr('关闭', 'Off')}</button>
          </div>
        </div>
        <div class="motion-pop-section" data-pop-elements hidden>
          <div class="motion-pop-title" data-i18n="popElements">${tr('跳转技术动作', 'Jump to element')}</div>
          <div class="motion-el-chips" data-el-chips></div>
        </div>
        <div class="motion-pop-footer">
          <details class="motion-pop-help" data-help-details>
            <summary><span class="motion-pop-action-main">${PLAYER_ICONS.help}<span data-i18n="helpSummary">${tr('操作与快捷键指南', 'Controls & shortcuts')}</span></span><span class="motion-pop-chevron">${PLAYER_ICONS.chevronDown}</span></summary>
            <div class="motion-help-body">
              <div class="motion-help-group motion-help-touch-only">
                <div class="motion-pop-subtitle" data-i18n="helpTouchTitle">${tr('触屏 3D 手势', 'Touch 3D Gestures')}</div>
                <dl class="motion-help-list">
                  <div><dt data-i18n="helpTouch1Dt">${tr('单指拖动', '1-finger drag')}</dt><dd data-i18n="helpTouch1Dd">${tr('360° 旋转视角', 'Orbit 360°')}</dd></div>
                  <div><dt data-i18n="helpTouch2Dt">${tr('双指捏合 / 拖动', '2-finger pinch / drag')}</dt><dd data-i18n="helpTouch2Dd">${tr('缩放与平移冰场', 'Zoom & pan rink')}</dd></div>
                </dl>
              </div>
              <div class="motion-help-group motion-help-mouse-only">
                <div class="motion-pop-subtitle" data-i18n="helpCamTitle">${tr('3D 视角操作', '3D Camera Controls')}</div>
                <dl class="motion-help-list">
                  <div><dt data-i18n="helpLeftDt">${tr('左键按住拖动', 'Left-click drag')}</dt><dd data-i18n="helpLeftDd">${tr('360° 旋转视角', 'Orbit 360°')}</dd></div>
                  <div><dt data-i18n="helpRightDt">${tr('右键按住拖动', 'Right-click drag')}</dt><dd data-i18n="helpRightDd">${tr('平移冰场', 'Pan rink')}</dd></div>
                  <div><dt data-i18n="helpWheelDt">${tr('鼠标滚轮', 'Scroll wheel')}</dt><dd data-i18n="helpWheelDd">${tr('缩放拉近 / 拉远', 'Zoom in / out')}</dd></div>
                </dl>
              </div>
              <div class="motion-help-group motion-help-mouse-only">
                <div class="motion-pop-subtitle" data-i18n="helpKeyTitle">${tr('键盘快捷键', 'Keyboard Shortcuts')}</div>
                <dl class="motion-help-list">
                  <div><dt><kbd>Space</kbd> / <kbd>K</kbd></dt><dd data-i18n="helpPlay">${tr('播放 / 暂停', 'Play / Pause')}</dd></div>
                  <div><dt><kbd>←</kbd> / <kbd>→</kbd></dt><dd data-i18n="helpStep">${tr('上一帧 / 下一帧', 'Previous / Next frame')}</dd></div>
                  <div><dt><kbd>1</kbd>–<kbd>4</kbd></dt><dd data-i18n="helpViews">${tr('跟随 / 全场 / 俯视 / 侧视', 'Follow / Rink / Top / Side')}</dd></div>
                  <div><dt><kbd>R</kbd></dt><dd data-i18n="helpReset">${tr('复位当前视角', 'Reset camera view')}</dd></div>
                  <div><dt><kbd>F</kbd></dt><dd data-i18n="helpFs">${tr('进入 / 退出全屏', 'Toggle fullscreen')}</dd></div>
                  <div><dt><kbd>?</kbd></dt><dd data-i18n="helpGuide">${tr('显示 / 隐藏操作说明', 'Toggle this guide')}</dd></div>
                </dl>
              </div>
            </div>
          </details>
        </div>
      </div>

      <div class="motion-chrome" data-chrome>
        <div class="motion-scrub" data-scrub>
          <div class="motion-scrub-tip" data-scrub-tip hidden></div>
          <div class="motion-scrub-track">
            <div class="motion-scrub-markers" data-markers></div>
            <div class="motion-scrub-fill" data-fill></div>
            <div class="motion-scrub-markers is-done" data-markers-done aria-hidden="true"></div>
            <div class="motion-scrub-thumb" data-thumb></div>
          </div>
          <div class="motion-scrub-labels" data-marker-labels aria-hidden="true"></div>
          <input class="motion-timeline" data-timebar type="range" min="0" max="${row.frame_count - 1}" value="0" aria-label="${tr('节目进度', 'Program timeline')}">
        </div>

        <div class="motion-bar">
          <div class="motion-bar-left">
            <button class="motion-icon-btn motion-play-btn" type="button" data-action="play" aria-label="${tr('播放', 'Play')}" title="${tr('播放 / 暂停 (Space)', 'Play / Pause (Space)')}" disabled>${PLAYER_ICONS.play}</button>
            <button class="motion-icon-btn motion-step-btn" type="button" data-action="prev" aria-label="${tr('上一帧', 'Previous frame')}" title="${tr('上一帧 (←)', 'Previous frame (←)')}">${PLAYER_ICONS.prev}</button>
            <button class="motion-icon-btn motion-step-btn" type="button" data-action="next" aria-label="${tr('下一帧', 'Next frame')}" title="${tr('下一帧 (→)', 'Next frame (→)')}">${PLAYER_ICONS.next}</button>
            <span class="motion-time"><output data-time>0:00.00</output><span class="motion-time-total"> <span class="motion-time-sep">/</span> <span class="motion-duration">${fmtShort(row.duration_seconds)}</span></span></span>
          </div>

          <div class="motion-bar-right">
            <button class="motion-view-trigger" type="button" data-action="views" aria-expanded="false" aria-haspopup="dialog" aria-label="${tr(`机位视角：${defaultViewLabel}`, `Camera view: ${defaultViewLabel}`)}" title="${tr('切换机位视角 (1–4)', 'Switch camera view (1–4)')}">${PLAYER_ICONS.camera}<span class="motion-view-label" data-view-label>${defaultViewLabel}</span><span class="motion-view-caret">${PLAYER_ICONS.chevronDown}</span></button>
            <button class="motion-text-btn motion-rate-btn" type="button" data-action="rate" aria-label="${tr('播放倍速', 'Playback speed')}" title="${tr('切换播放倍速', 'Cycle playback speed')}">1×</button>
            <button class="motion-icon-btn motion-share-btn" type="button" data-action="share" aria-label="${tr('复制当前帧链接', 'Copy link to moment')}" title="${tr('复制当前帧链接', 'Copy link to moment')}"><span class="motion-share-icon" data-share-icon>${PLAYER_ICONS.share}</span><span class="motion-share-toast" data-share-label aria-live="polite" hidden>${tr('已复制当前帧链接', 'Moment link copied')}</span></button>
            <button class="motion-icon-btn" type="button" data-action="menu" aria-expanded="false" aria-haspopup="dialog" aria-label="${tr('播放与显示设置', 'Playback & display settings')}" title="${tr('设置、图层与操作说明', 'Settings, layers & help')}">${PLAYER_ICONS.settings}</button>
            <button class="motion-icon-btn motion-fs-btn" type="button" data-action="fullscreen" aria-label="${tr('全屏播放', 'Fullscreen')}" title="${tr('全屏 (F)', 'Fullscreen (F)')}">${PLAYER_ICONS.fsEnter}</button>
          </div>
        </div>
      </div>
    </div>
    <div class="motion-share-fallback" data-share></div>
    ${
      compact
        ? ''
        : `<nav class="motion-elements" data-elements hidden aria-label="${tr('技术动作', 'Elements')}"></nav>`
    }
    ${belowStage}
    ${
      compact
        ? ''
        : `<details class="motion-research"><summary data-i18n="researchSummary">${tr('研究数据与下载', 'Research data & downloads')}</summary><div data-analysis>${staticResearchLinks}</div></details>`
    }
  </section>`;
}

export function renderHome(catalog, lang, root, preloadBytes = 0, querySuffix = '') {
  const tr = makeTr(lang);
  const featured = catalog[0];
  if (!featured) {
    return `<div class="wrap empty-state"><h1>${tr('节目目录暂时无法读取', 'Program catalog unavailable')}</h1></div>`;
  }
  const copy = homeHeroCopy(lang);
  return `<section class="wrap home-hero">
    <div class="home-intro">
      <div class="home-brand">${renderRinkSpaceMark()}</div>
      <h1 class="home-headline">${copy.titleHtml}</h1>
      <div class="hero-actions">
        <a class="button primary" href="${esc(routeHref('/database', lang, root))}">${esc(copy.cta)}${UI_ICONS.arrow}</a>
      </div>
      <div class="home-lang" data-home-lang>${renderLangSwitcher('/', lang, root, querySuffix)}</div>
    </div>
    ${renderPlayerMarkup(featured, lang, { compact: true, root, preloadBytes })}
  </section>`;
}

export function sameEventPeers(catalog, row) {
  if (!Array.isArray(catalog) || !row) return [];
  const segKey = row.segment?.en || row.segment?.zh || '';
  const sameSeg = catalog.filter(
    r => r.event_name === row.event_name && (r.segment?.en || r.segment?.zh || '') === segKey
  );
  if (sameSeg.length > 1) return sameSeg;
  const sameEvent = catalog.filter(r => r.event_name === row.event_name);
  return sameEvent.length > 1 ? sameEvent : [];
}

export function renderProgramSwitcher(catalog, row, lang, root) {
  const peers = sameEventPeers(catalog, row);
  if (peers.length <= 1) return '';
  const tr = makeTr(lang);
  const pills = peers
    .map(peer => {
      const name = peer.athlete?.[lang] || peer.athlete_name || peer.id;
      const code = peer.country ? `<span class="program-switch-code">${esc(peer.country)}</span>` : '';
      if (peer.id === row.id) {
        return `<span class="program-switch-pill is-active" aria-current="page">${esc(name)}${code}</span>`;
      }
      return `<a class="program-switch-pill" href="${esc(routeHref(`/program/${peer.id}`, lang, root))}">${esc(name)}${code}</a>`;
    })
    .join('');
  return `<nav class="program-switcher" data-program-switcher aria-label="${tr('同场选手切换', 'Switch skater in this event')}">
    <span class="program-switcher-label">${tr('同场选手', 'Same event')}</span>
    <div class="program-switcher-list">${pills}</div>
  </nav>`;
}

export function renderProgramPager(catalog, row, lang, root) {
  const peers = sameEventPeers(catalog, row);
  if (peers.length <= 1) return '';
  const idx = peers.findIndex(p => p.id === row.id);
  if (idx < 0) return '';
  const tr = makeTr(lang);
  const prev = idx > 0 ? peers[idx - 1] : null;
  const next = idx < peers.length - 1 ? peers[idx + 1] : null;
  const prevHtml = prev
    ? `<a class="program-pager-link is-prev" href="${esc(routeHref(`/program/${prev.id}`, lang, root))}"><span class="program-pager-dir">← ${tr('上一位选手', 'Previous skater')}</span><span class="program-pager-name">${esc(formatAthleteLabel(prev, lang))}</span></a>`
    : '<span class="program-pager-spacer" aria-hidden="true"></span>';
  const nextHtml = next
    ? `<a class="program-pager-link is-next" href="${esc(routeHref(`/program/${next.id}`, lang, root))}"><span class="program-pager-dir">${tr('下一位选手', 'Next skater')} →</span><span class="program-pager-name">${esc(formatAthleteLabel(next, lang))}</span></a>`
    : '<span class="program-pager-spacer" aria-hidden="true"></span>';
  return `<nav class="program-pager" data-program-pager aria-label="${tr('相邻节目导航', 'Adjacent programs')}">
    ${prevHtml}
    <a class="program-pager-all" href="${esc(routeHref('/database', lang, root))}">${tr('全部节目', 'All programs')}</a>
    ${nextHtml}
  </nav>`;
}

export function renderDatabaseRecords(rows, lang, root, preloadMap = {}) {
  const tr = makeTr(lang);
  if (!rows.length) {
    return `<p class="empty-state">${tr('没有匹配的节目', 'No matching programs')}</p>`;
  }
  return rows
    .map(row => {
      const programHref = routeHref(`/program/${row.id}`, lang, root);
      const overview = preloadMap?.[row.id]?.overview || null;
      const stats = overview?.stats || null;
      const kinds = overview?.kinds || {};
      const kindParts = ['jump', 'spin', 'seq', 'other']
        .filter(k => kinds[k])
        .map(k => `<span class="is-${k}"><i aria-hidden="true"></i>${esc(elementKindLabel(k, lang))} ${kinds[k]}</span>`)
        .join('');
      const metricItems = [
        `<span>${tr('时长', 'Duration')} <strong>${fmtTime(row.duration_seconds)}</strong></span>`,
        ...(stats
          ? [
              `<span>${tr('峰值', 'Peak')} <strong>≈${stats.peakKmh.toFixed(1)}</strong> km/h</span>`,
              `<span>${tr('均速', 'Avg')} <strong>≈${stats.meanKmh.toFixed(1)}</strong> km/h</span>`,
              `<span>${tr('距离', 'Dist.')} <strong>≈${Math.round(stats.distanceM)}</strong> ${tr('米', 'm')}</span>`,
            ]
          : []),
      ].join('');
      return `<article class="motion-record" data-record-id="${esc(row.id)}">
        <a class="motion-cover" href="${esc(programHref)}"><img src="${esc(assetHref(row.cover || row.poster, root))}" alt="${esc(formatAthleteLabel(row, lang))}" loading="lazy" decoding="async"></a>
        <div class="motion-record-meta">
          <small>${esc(formatEventSegment(row, lang))}</small>
          <h2><a href="${esc(programHref)}">${esc(formatAthleteLabel(row, lang))}</a></h2>
          <p class="motion-record-metrics">${metricItems}</p>
          ${kindParts ? `<div class="motion-record-kinds">${kindParts}</div>` : ''}
        </div>
        <div class="motion-record-actions">
          <a class="button primary small" href="${esc(programHref)}">${tr('查看详情', 'View details')}${UI_ICONS.arrow}</a>
          <button class="button secondary small" type="button" data-preview="${esc(row.id)}" aria-expanded="false" aria-controls="database-preview-${esc(row.id)}">${tr('在此回放', 'Preview here')}</button>
        </div>
        <div class="motion-record-preview" id="database-preview-${esc(row.id)}" data-record-preview="${esc(row.id)}" hidden></div>
      </article>`;
    })
    .join('');
}

export function renderDatabasePage(catalog, lang, root, state = { q: '', event: 'all' }, preloadMap = {}) {
  const tr = makeTr(lang);
  const q = (state.q || '').trim().toLowerCase();
  const events = catalogEvents(catalog);
  const activeEvent = state.event && events.includes(state.event) ? state.event : 'all';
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
    return (activeEvent === 'all' || activeEvent === row.event_name) && terms.join(' ').toLowerCase().includes(q);
  });
  const filterItems =
    events.length > 1
      ? [['all', tr('全部赛事', 'All events')], ...events.map(ev => [ev, ev])]
      : events.map(ev => [ev, ev]);
  return `<div class="wrap database-page">
    <div class="page-heading">
      <div><h1 class="database-page-title"><span class="nw">${renderRinkSpaceMark()} ·</span> <wbr>${phrases(tr('花样滑冰|赛事空间|回放数据库', 'Figure Skating Spatial Replay Database'))}</h1></div>
      <div class="database-total"><strong>${catalog.length}</strong><span>${tr('节目', 'Programs')}</span></div>
    </div>
    <div class="database-layout">
      <aside class="database-sidebar">
        <h2>${tr('赛事', 'Events')}</h2>
        <div class="filter-buttons">
          ${filterItems
            .map(([filterVal, label]) => {
              const active = events.length <= 1 ? true : filterVal === activeEvent;
              const count = catalog.filter(r => filterVal === 'all' || r.event_name === filterVal).length;
              return `<button type="button" data-filter="${esc(filterVal)}"${active ? ' class="active"' : ''} aria-pressed="${active}"><span>${esc(label)}</span><b>${count}</b></button>`;
            })
            .join('')}
        </div>
      </aside>
      <section class="database-results">
        <div class="search-toolbar">
          <label class="search-field">${UI_ICONS.search}<input id="database-search" type="search" value="${esc(state.q || '')}" placeholder="${tr('搜索赛事、选手或节目…', 'Search event, athlete or program…')}" aria-label="${tr('搜索数据库', 'Search database')}"><kbd>/</kbd></label>
          <button id="reset-search" type="button" class="icon-button" aria-label="${tr('清除筛选', 'Clear filters')}">${UI_ICONS.reset}</button>
        </div>
        <div class="results-heading"><span id="result-count" aria-live="polite">${tr(`${rows.length} 个节目`, rows.length === 1 ? '1 program' : `${rows.length} programs`)}</span></div>
        <div id="database-records">${renderDatabaseRecords(rows, lang, root, preloadMap)}</div>
      </section>
    </div>
  </div>`;
}

export function renderProgramPage(
  row,
  lang,
  root,
  { version = null, preloadBytes = 0, downloads = null, overview = null, belowStageHtml = null, catalog = [] } = {}
) {
  const tr = makeTr(lang);
  const shownVersion = version || row.version;
  return `<article class="wrap replay-page" data-program-article="${esc(row.id)}">
    <div class="breadcrumbs"><a href="${esc(routeHref('/database', lang, root))}" data-crumb-db>${tr('比赛数据库', 'Database')}</a><span>/</span><span>${esc(row.event_name)}</span><span>/</span><span data-crumb-segment>${esc(row.segment?.[lang] || '')}</span></div>
    <h1 data-program-title>${esc(formatAthleteLabel(row, lang))}</h1>
    <p class="motion-subtitle" data-program-subtitle>${esc(formatEventSegment(row, lang))} · ${fmtTime(row.duration_seconds)}</p>
    ${renderProgramSwitcher(catalog, row, lang, root)}
    ${renderPlayerMarkup(row, lang, {
      compact: false,
      root,
      preloadBytes,
      downloads,
      belowStage: belowStageHtml ?? renderProgramOverview(row, lang, { version: shownVersion, overview }),
    })}
    ${renderProgramPager(catalog, row, lang, root)}
  </article>`;
}

const fmtCount = n => Number(n || 0).toLocaleString('en-US');

/**
 * Program overview under the player, written for fans: what the performance was
 * and a few skating numbers. `overview` is computed at build time from the manifest
 * and replay GLB (same speed data as the player HUD).
 */
export function renderProgramOverview(row, lang, { version = null, overview = null } = {}) {
  const tr = makeTr(lang);
  const fps = (row.fps?.num || 50) / (row.fps?.den || 1);
  // Numbers describe the current release; older shared versions show the facts only.
  const isCurrent = (version || row.version) === row.version;
  const kinds = overview?.kinds || {};
  const kindParts = ['jump', 'spin', 'seq', 'other']
    .filter(k => kinds[k])
    .map(k => `<span class="is-${k}"><i aria-hidden="true"></i>${esc(elementKindLabel(k, lang))} ${kinds[k]}</span>`)
    .join('');
  const elementTotal = Object.values(kinds).reduce((a, b) => a + b, 0);
  const videoHost = /youtu\.?be/.test(row.source_url || '') ? 'YouTube' : '';

  const facts = [
    [tr('组别', 'Category'), esc(row.category?.[lang] || '')],
    [tr('赛事', 'Event'), esc(formatEventSegment(row, lang))],
    [tr('时长', 'Duration'), fmtTime(row.duration_seconds)],
    elementTotal ? [tr('技术动作', 'Elements'), `${elementTotal}<span class="po-kinds">${kindParts}</span>`] : null,
    row.source_url
      ? [
          tr('比赛视频', 'Video'),
          `<a href="${esc(row.source_url)}" target="_blank" rel="noreferrer">${esc(
            videoHost ? tr(`在 ${videoHost} 观看`, `Watch on ${videoHost}`) : tr('观看比赛视频', 'Watch the broadcast')
          )} ↗</a>${
            Number(row.source_start) > 0
              ? ` <span class="po-muted">· ${esc(tr(`节目从 ${fmtTime(row.source_start)} 开始`, `program starts at ${fmtTime(row.source_start)}`))}</span>`
              : ''
          }`,
        ]
      : null,
  ].filter(Boolean);

  const stats = isCurrent ? overview?.stats : null;
  const statTiles = stats
    ? [
        [tr('行进段平滑峰值', 'Filtered moving peak'), stats.peakKmh?.toFixed(1) ?? '—', 'km/h', stats.peakFrame],
        [tr('行进段均速', 'Mean moving speed'), stats.meanKmh?.toFixed(1) ?? '—', 'km/h', null],
        [tr('行进段距离', 'Moving distance'), stats.distanceM?.toFixed(1) ?? '—', tr('米', 'm'), null],
      ]
        .map(([label, value, unit, frame]) => {
          const figure = `<span class="po-approx" aria-hidden="true">≈</span><strong>${esc(value)}</strong> <span class="po-unit">${esc(unit)}</span>`;
          // Top speed links to the frame where the speed HUD shows this value.
          const body = Number.isFinite(frame)
            ? `<button type="button" class="po-moment" data-moment-frame="${frame}" title="${esc(tr('跳到这一刻', 'Jump to this moment'))}">${figure}<time>${fmtTime(frame / fps)}</time></button>`
            : figure;
          return `<div class="po-stat"><dt>${esc(label)}</dt><dd>${body}</dd></div>`;
        })
        .join('')
    : '';

  return `<section class="program-overview" data-program-overview aria-label="${esc(tr('节目概览', 'Program overview'))}">
      <div class="po-grid">
        <div class="po-card">
          <h2>${tr('节目信息', 'Program')}</h2>
          <dl class="po-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>
        </div>
        ${
          statTiles
            ? `<div class="po-card">
          <h2>${tr('滑行数据', 'Skating numbers')}</h2>
          <dl class="po-stats">${statTiles}</dl>
        </div>`
            : ''
        }
      </div>
    </section>`;
}

export function renderSyntheticDemoPage(lang, root) {
  const tr = makeTr(lang);
  const badge = `<span class="badge"><span></span>${tr('合成演示', 'SYNTHETIC DEMO')}</span>`;
  return `<div class="wrap replay-page">
    <div class="breadcrumbs"><a href="${esc(routeHref('/database', lang, root))}">${tr('比赛数据库', 'Database')}</a><span>/</span><span>${tr('合成演示', 'Synthetic demo')}</span></div>
    <div class="replay-heading">
      <div>
        <div class="title-with-badge"><h1>${tr('空间回放示例', 'Spatial replay demo')}</h1>${badge}</div>
        <p>${tr('程序生成轨迹与示意人体 · 不对应真实选手或赛事', 'Generated trajectory and illustrative figure · No real athlete or event')}</p>
      </div>
      <button class="button secondary small" type="button" id="share-moment">${UI_ICONS.share}${tr('分享此刻', 'Share moment')}</button>
    </div>
    <div id="share-fallback"></div>
    <div class="replay-layout">
      <section id="player" class="player" tabindex="0" aria-label="${tr('空间回放器，空格播放，左右方向键逐帧', 'Spatial replay. Space to play, arrow keys to step.')}">
        <div class="player-toolbar">
          <div class="camera-buttons" aria-label="${tr('视角', 'Camera view')}">
            ${[
              ['perspective', tr('自由视角', 'Orbit')],
              ['top', tr('俯视', 'Top')],
              ['follow', tr('跟随', 'Follow')],
            ]
              .map(
                ([value, label]) =>
                  `<button type="button" data-camera="${value}" class="${value === 'perspective' ? 'active' : ''}" aria-pressed="${value === 'perspective'}">${label}</button>`
              )
              .join('')}
          </div>
          <button class="icon-button" type="button" id="reset-camera" aria-label="${tr('重置视角', 'Reset camera')}" title="${tr('重置视角', 'Reset camera')}">${UI_ICONS.reset}</button>
        </div>
        <div class="program-canvas-wrap">
          <canvas id="program-canvas" tabindex="0" aria-label="${tr('合成冰场回放，可拖动旋转，聚焦后滚轮缩放', 'Synthetic rink replay. Drag to orbit; scroll while focused to zoom.')}"></canvas>
          <div id="quality-overlay" class="quality-overlay"><span></span>${tr('缺测区间 · 当前帧无位置数据', 'Missing interval · No position for this frame')}</div>
          <div class="canvas-hint">${tr('拖动旋转 · 双击复位', 'Drag to orbit · Double-click to reset')}</div>
        </div>
        <div class="timeline-area">
          <div class="timeline-track">
            <div class="timeline-fill" id="timeline-fill"></div>
            <div class="timeline-gap" title="${tr('28–31 秒缺测', 'Missing: 28–31 seconds')}"></div>
            <input id="timeline" type="range" min="0" max="4499" value="600" step="1" aria-label="${tr('回放时间轴', 'Replay timeline')}">
          </div>
          <div class="timeline-ticks">${[0, 15, 30, 45, 60, 75, 90].map(s => `<span>${fmtTime(s)}</span>`).join('')}</div>
          <div class="playback-controls">
            <div class="transport">
              <button class="icon-button frame-button" type="button" id="frame-prev" aria-label="${tr('上一帧', 'Previous frame')}">${UI_ICONS.prev}</button>
              <button class="play-button" type="button" id="play-toggle" aria-label="${tr('播放', 'Play')}">${UI_ICONS.play}</button>
              <button class="icon-button frame-button" type="button" id="frame-next" aria-label="${tr('下一帧', 'Next frame')}">${UI_ICONS.next}</button>
              <span class="playback-time"><strong id="program-time" class="mono">0:12.00</strong><span class="mono"> / 1:30</span></span>
            </div>
            <div class="playback-right">
              <span class="frame-counter">${tr('帧', 'FRAME')} <b id="metric-frame" class="mono">600</b></span>
              <select id="play-speed" aria-label="${tr('播放速度', 'Playback speed')}">
                <option value="0.25">0.25×</option>
                <option value="0.5">0.5×</option>
                <option value="1" selected>1×</option>
                <option value="2">2×</option>
              </select>
            </div>
          </div>
        </div>
      </section>
      <aside class="replay-sidebar">
        <div class="sidebar-section">
          <h2>${tr('显示图层', 'Display layers')}</h2>
          <div class="layer-controls">
            ${[
              ['trajectory', tr('完整轨迹', 'Full trajectory')],
              ['trail', tr('运动尾迹', 'Motion trail')],
              ['body', tr('示意人体', 'Illustrative figure')],
              ['grid', tr('冰场网格', 'Rink grid')],
            ]
              .map(
                ([key, label]) =>
                  `<label><span>${label}</span><input type="checkbox" data-layer="${key}" checked><span class="toggle" aria-hidden="true"></span></label>`
              )
              .join('')}
          </div>
        </div>
        <div class="sidebar-section sample-section">
          <div class="sidebar-title"><h2>${tr('演示数据', 'Demo data')}</h2><span class="version">v0.1</span></div>
          <dl class="sample-metadata">
            <div><dt>${tr('时长', 'Duration')}</dt><dd>90 s</dd></div>
            <div><dt>${tr('采样率', 'Sampling')}</dt><dd>50 fps</dd></div>
            <div><dt>${tr('总帧数', 'Frames')}</dt><dd>4,500</dd></div>
          </dl>
          <button class="gap-jump" type="button" data-seek="28"><span class="gap-square"></span><span>${tr('缺测区间', 'Missing interval')}<strong>0:28–0:31</strong></span>${UI_ICONS.chevron}</button>
        </div>
        <div class="sidebar-section export-section">
          <h2>${tr('导出演示数据', 'Export demo data')}</h2>
          <div class="export-actions">
            <button type="button" id="download-json">${UI_ICONS.download}JSON</button>
            <button type="button" id="download-csv">${UI_ICONS.download}CSV</button>
          </div>
          <p>${tr('仅供界面测试，保留合成标记与缺测空值。', 'For interface testing. Synthetic labels and missing values are preserved.')}</p>
        </div>
      </aside>
    </div>
    <div class="replay-bottom">
      <details class="frame-details">
        <summary><span>${tr('当前帧数据', 'Current-frame data')}</span><span class="synthetic-inline">${tr('合成值 · 非实测', 'SYNTHETIC · NOT MEASURED')} <b>+</b></span></summary>
        <div class="frame-metrics">
          <div><span>${tr('状态', 'STATUS')}</span><strong id="metric-status">${tr('合成', 'synthetic')}</strong></div>
          <div><span>X / m</span><strong id="metric-x" class="mono">—</strong></div>
          <div><span>Y / m</span><strong id="metric-y" class="mono">—</strong></div>
          <div><span>${tr('速度', 'SPEED')} / m·s⁻¹</span><strong id="metric-speed" class="mono">—</strong></div>
        </div>
        <p>${tr('位置为合成根节点的冰面投影，不是人体质心；数值不用于选手表现评价。', 'Position is a synthetic root-point projection, not body center of mass. Values do not assess athlete performance.')}</p>
      </details>
      <div class="replay-help">
        <span><kbd>Space</kbd> ${tr('播放 / 暂停', 'Play / pause')} <kbd>←</kbd><kbd>→</kbd> ${tr('逐帧', 'Frame step')}</span>
        <a href="${esc(routeHref('/technical', lang, root))}">${tr('技术与数据说明', 'Technical & data notes')} →</a>
      </div>
    </div>
  </div>`;
}
