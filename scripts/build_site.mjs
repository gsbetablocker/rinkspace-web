/**
 * Zero-dependency build-time Static Site Generator (SSG) for RinkSpace.
 * Prerenders English (/) and Chinese (/zh/) routes from shared UI templates
 * and dist/data/catalog.json while preserving relative paths for subpaths
 * and emitting absolute canonical/hreflang/Open Graph tags for production.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ASSET_VERSION,
  PLAYER_BUNDLE_VERSION,
  SITE_DEFAULT_ORIGIN,
  assetHref,
  coverHref,
  elementKind,
  esc,
  makeTr,
  pageMeta,
  renderDatabasePage,
  renderFooter,
  renderHeader,
  renderHome,
  renderProgramPage,
  renderRinkSpaceMark,
  renderSyntheticDemoPage,
  rootPrefixFor,
  routeHref,
  routeToRelPath,
  skipLinkText,
} from '../dist/assets/site-ui.js';
import { renderEditorial } from '../dist/assets/content.js';
import {
  extractCompactReport,
  extractReportClientPayload,
  renderDetailedReportPage,
  renderProgramDashboard,
} from '../dist/assets/kinematics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const SITE_ORIGIN = (process.env.SITE_URL ?? SITE_DEFAULT_ORIGIN).replace(/\/+$/, '');
const ROBOTS_META = process.env.SITE_INDEXABLE === '0' ? 'noindex,nofollow' : 'index,follow';
const CF_WEB_ANALYTICS_DEFAULT_TOKEN = 'b0b9e85189974ff6b7e5c7a61c08c233';
const CF_WEB_ANALYTICS_TOKEN =
  process.env.CF_WEB_ANALYTICS_TOKEN === '0'
    ? ''
    : (process.env.CF_WEB_ANALYTICS_TOKEN ?? CF_WEB_ANALYTICS_DEFAULT_TOKEN).trim();

const safeJson = obj => JSON.stringify(obj).replace(/</g, '\\u003c');

// Social crawlers (X, Facebook, LinkedIn, Google) cache share images by URL, so a cover that is
// re-rendered in place keeps showing the stale image. Append a content hash to bust those caches.
const ogImageHashCache = new Map();
function ogImageVersion(relPath) {
  if (!ogImageHashCache.has(relPath)) {
    let hash = '';
    try {
      hash = createHash('sha256').update(readFileSync(path.join(DIST_DIR, relPath))).digest('hex').slice(0, 12);
    } catch {
      hash = '';
    }
    ogImageHashCache.set(relPath, hash);
  }
  return ogImageHashCache.get(relPath);
}

// Prefer the dedicated 1200x630 PNG share card rendered next to a programme cover.
const SHARE_CARD = { file: 'share.png', width: 1200, height: 630, type: 'image/png' };
function resolveOgImage(relPath) {
  if (!relPath) return null;
  const shareRel = path.posix.join(path.posix.dirname(relPath), SHARE_CARD.file);
  if (existsSync(path.join(DIST_DIR, shareRel))) {
    return { path: shareRel, width: SHARE_CARD.width, height: SHARE_CARD.height, type: SHARE_CARD.type };
  }
  return { path: relPath };
}

function buildAnalyticsTag(token) {
  if (!token) return '';
  const config = JSON.stringify({ token }).replace(/</g, '\\u003c').replace(/'/g, '\\u0027');
  return `\n  <!-- Cloudflare Web Analytics --><script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${config}'></script><!-- End Cloudflare Web Analytics -->`;
}

const ROOT_LANG_REDIRECT_SCRIPT = `(function(){var h=location.hash;if(h&&h.indexOf('#/')===0)return;var q=new URLSearchParams(location.search),ql=q.get('lang');if(ql==='en'||ql==='zh'){try{localStorage.setItem('rinkscience-language',ql);}catch(e){}q.delete('lang');var s=q.toString();if(ql==='zh'){location.replace('./zh/'+(s?'?'+s:'')+h);return;}history.replaceState(null,'',location.pathname+(s?'?'+s:'')+h);return;}var ref='';try{if(document.referrer){var u=new URL(document.referrer);if(u.origin===location.origin)ref=u.pathname;}}catch(e){}if(/\\/zh(\\/|$)/.test(ref)){try{localStorage.setItem('rinkscience-language','en');}catch(e){}return;}var saved=null;try{saved=localStorage.getItem('rinkscience-language');}catch(e){}if(saved==='en')return;if(saved==='zh'){location.replace('./zh/'+location.search+h);return;}var langs=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||''];for(var i=0;i<langs.length;i++){var code=String(langs[i]||'').toLowerCase();if(/^zh(\\b|-|_)/.test(code)){location.replace('./zh/'+location.search+h);return;}if(/^en(\\b|-|_)/.test(code))return;}})();`;

function buildHeadTags({
  route,
  lang,
  root,
  meta,
  defaultOgImage,
  includeReplayCss,
  includeKinematicsCss = false,
  preloadPoster,
  preloadPlayerBundle,
  includeRootRedirect,
  noscriptStyle,
  robotsMeta = ROBOTS_META,
}) {
  const htmlOrigin = SITE_ORIGIN;
  const enAbs = htmlOrigin ? `${htmlOrigin}/${routeToRelPath(route, 'en')}` : '';
  const zhAbs = htmlOrigin ? `${htmlOrigin}/${routeToRelPath(route, 'zh')}` : '';
  const canonicalAbs = lang === 'zh' ? zhAbs : enAbs;
  const ogImg = resolveOgImage(String(meta.ogImage || defaultOgImage || '').replace(/^\.\//, ''));
  const ogImgVersion = ogImg ? ogImageVersion(ogImg.path) : '';
  const ogImgAbs = htmlOrigin && ogImg
    ? `${htmlOrigin}/${ogImg.path}${ogImgVersion ? `?v=${ogImgVersion}` : ''}`
    : '';

  const lines = [
    '  <meta charset="UTF-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    '  <meta name="theme-color" content="#f7f9fc">',
    `  <meta name="description" content="${esc(meta.description)}">`,
    `  <meta name="robots" content="${esc(robotsMeta)}">`,
    `  <title>${esc(meta.title)}</title>`,
  ];

  if (includeRootRedirect) {
    lines.push(`  <script>${ROOT_LANG_REDIRECT_SCRIPT}</script>`);
  }

  if (htmlOrigin) {
    lines.push(`  <link rel="canonical" href="${esc(canonicalAbs)}">`);
    lines.push(`  <link rel="alternate" hreflang="en" href="${esc(enAbs)}">`);
    lines.push(`  <link rel="alternate" hreflang="zh-Hans" href="${esc(zhAbs)}">`);
    lines.push(`  <link rel="alternate" hreflang="x-default" href="${esc(enAbs)}">`);
    lines.push('  <meta property="og:type" content="website">');
    lines.push('  <meta property="og:site_name" content="RinkSpace · RinkScience Lab">');
    lines.push(`  <meta property="og:title" content="${esc(meta.title)}">`);
    lines.push(`  <meta property="og:description" content="${esc(meta.description)}">`);
    lines.push(`  <meta property="og:url" content="${esc(canonicalAbs)}">`);
    lines.push(`  <meta property="og:locale" content="${lang === 'zh' ? 'zh_CN' : 'en_US'}">`);
    lines.push(`  <meta property="og:locale:alternate" content="${lang === 'zh' ? 'en_US' : 'zh_CN'}">`);
    if (ogImgAbs) {
      lines.push(`  <meta property="og:image" content="${esc(ogImgAbs)}">`);
      if (ogImg.type) lines.push(`  <meta property="og:image:type" content="${esc(ogImg.type)}">`);
      if (ogImg.width) lines.push(`  <meta property="og:image:width" content="${ogImg.width}">`);
      if (ogImg.height) lines.push(`  <meta property="og:image:height" content="${ogImg.height}">`);
      lines.push(`  <meta property="og:image:alt" content="${esc(meta.title)}">`);
    }
    lines.push('  <meta name="twitter:card" content="summary_large_image">');
    lines.push(`  <meta name="twitter:title" content="${esc(meta.title)}">`);
    lines.push(`  <meta name="twitter:description" content="${esc(meta.description)}">`);
    if (ogImgAbs) {
      lines.push(`  <meta name="twitter:image" content="${esc(ogImgAbs)}">`);
    }
  }

  lines.push(`  <link rel="icon" type="image/svg+xml" href="${esc(assetHref(`assets/favicon.svg?v=${ASSET_VERSION}`, root))}">`);
  if (preloadPoster) {
    lines.push(
      `  <link rel="preload" as="image" href="${esc(coverHref(preloadPoster, root))}" fetchpriority="high">`
    );
  }
  if (preloadPlayerBundle) {
    lines.push(
      `  <link rel="modulepreload" href="${esc(assetHref(`assets/replay-scene.min.js?v=${PLAYER_BUNDLE_VERSION}`, root))}">`
    );
  }
  lines.push(`  <link rel="stylesheet" href="${esc(assetHref(`assets/style.css?v=${ASSET_VERSION}`, root))}">`);
  if (includeReplayCss) {
    lines.push(`  <link rel="stylesheet" href="${esc(assetHref(`assets/replay.css?v=${ASSET_VERSION}`, root))}">`);
  }
  if (includeKinematicsCss) {
    lines.push(`  <link rel="stylesheet" href="${esc(assetHref(`assets/kinematics.css?v=${ASSET_VERSION}`, root))}">`);
  }
  if (noscriptStyle) {
    lines.push(`  <noscript><style>${noscriptStyle}</style></noscript>`);
  }
  return lines.join('\n');
}

function buildDocument({
  route,
  pageType,
  lang,
  bodyHtml,
  meta,
  defaultOgImage,
  includeHeader = true,
  includeReplayCss = false,
  includeKinematicsCss = false,
  preloadPoster = null,
  preloadPlayerBundle = false,
  includeRootRedirect = false,
  bootstrap = null,
  reportPayload = null,
  scriptKind = 'app',
  noscriptStyle = '',
  robotsMeta = ROBOTS_META,
}) {
  const root = rootPrefixFor(route, lang);
  const htmlLang = lang === 'zh' ? 'zh-CN' : 'en';
  const head = buildHeadTags({
    route,
    lang,
    root,
    meta,
    defaultOgImage,
    includeReplayCss,
    includeKinematicsCss,
    preloadPoster,
    preloadPlayerBundle,
    includeRootRedirect,
    noscriptStyle,
    robotsMeta,
  });

  const scriptFile =
    scriptKind === 'nav'
      ? `assets/nav.js?v=${ASSET_VERSION}`
      : scriptKind === 'report'
        ? `assets/report-page.js?v=${ASSET_VERSION}`
        : `assets/app.js?v=${ASSET_VERSION}`;
  const bootstrapTag = bootstrap
    ? `\n  <script type="application/json" id="rinkspace-bootstrap">${safeJson(bootstrap)}</script>`
    : '';
  const reportTag = reportPayload
    ? `\n  <script type="application/json" id="rinkspace-report-data">${safeJson(reportPayload)}</script>`
    : '';

  const headerMarkup = includeHeader
    ? `\n  <header id="site-header">${renderHeader(route, lang, root)}</header>`
    : '';
  const analyticsTag = buildAnalyticsTag(CF_WEB_ANALYTICS_TOKEN);

  return `<!doctype html>
<html lang="${htmlLang}" data-lang="${lang}" data-root="${esc(root)}" data-route="${esc(route)}" data-page="${esc(pageType)}">
<head>
${head}
</head>
<body data-page="${esc(pageType)}">
  <a class="skip-link" href="#main">${esc(skipLinkText(lang))}</a>${headerMarkup}
  <main id="main" tabindex="-1" data-prerendered="true">${bodyHtml}</main>
  <footer id="site-footer">${renderFooter(lang, root)}</footer>
  <div id="toast" role="status" aria-live="polite"></div>${bootstrapTag}${reportTag}
  <script type="module" src="${esc(assetHref(scriptFile, root))}"></script>${analyticsTag}
</body>
</html>
`;
}

function build404Document() {
  const enHome = '/';
  const zhHome = '/zh/';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f7f9fc">
  <meta name="robots" content="noindex,nofollow">
  <title>404 · Page Not Found — RinkSpace</title>
  <style>
    :root{font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#101d33;background:#f7f9fc}
    body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px}
    .card{max-width:560px;width:100%;background:#fff;border:1px solid #e3e9f2;border-radius:16px;padding:34px 30px;box-shadow:0 16px 40px -28px rgba(16,29,51,.25)}
    .kicker{font:650 11px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:1.6px;color:#5d7490;margin-bottom:12px}
    h1{margin:0 0 10px;font-size:28px;letter-spacing:-.7px;line-height:1.3}
    p{margin:0 0 12px;color:#54677f;font-size:14.5px;line-height:1.75}
    .actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:22px}
    a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border-radius:8px;text-decoration:none;font-size:13.5px;font-weight:600}
    .primary{background:#175cff;color:#fff}
    .primary:hover{background:#0749e8}
    .secondary{background:#f4f8ff;color:#101d33;border:1px solid #d9e3f2}
    .secondary:hover{border-color:#98b6ec;color:#175cff}
  </style>
</head>
<body>
  <main class="card">
    <div class="kicker">404 / NOT FOUND · RINKSPACE</div>
    <h1>Page not found</h1>
    <p>The page you requested does not exist or has moved. Continue exploring 3D figure skating spatial replays from the English or Chinese entry.</p>
    <p lang="zh-CN">未找到该页面，链接可能已迁移。请从英文或中文首页继续探索花样滑冰三维空间回放。</p>
    <div class="actions">
      <a class="primary" href="${esc(enHome)}">RinkSpace Home (EN)</a>
      <a class="secondary" href="${esc(zhHome)}" hreflang="zh-Hans" lang="zh-CN">进入中文首页</a>
    </div>
  </main>
</body>
</html>
`;
}

// The player and report share the filtered native-clock series.
// Means/distance cover all moving time. Only the peak uses peak_eligible.
function programOverview(manifest, report) {
  const kinds = {};
  for (const e of manifest.elements || []) {
    const k = elementKind(e.label);
    kinds[k] = (kinds[k] || 0) + 1;
  }
  if (!report) return { kinds, stats: null };
  if (report.provenance.parameter_sha256 !== manifest.parameter_sha256 ||
      report.provenance.camera_sha256 !== manifest.camera_sha256 ||
      report.provenance.frames !== manifest.clock.frames) {
    throw new Error(`Mismatched report for ${manifest.programme}`);
  }
  const ov = report.overview;
  return { kinds, stats: {
    peakKmh: ov.peak_speed.value, peakFrame: ov.peak_speed.frame,
    meanKmh: ov.active_average_speed.value, distanceM: ov.active_distance.value
  } };
}

async function writePage(relDir, html) {
  const outPath = relDir ? path.join(DIST_DIR, relDir, 'index.html') : path.join(DIST_DIR, 'index.html');
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, html.replace(/^[ \t]+$/gm, ''), 'utf8');
  return path.relative(DIST_DIR, outPath);
}

async function main() {
  const catalogRaw = await readFile(path.join(DIST_DIR, 'data/catalog.json'), 'utf8');
  const catalog = JSON.parse(catalogRaw);
  const defaultOgImage = catalog[0]?.cover || catalog[0]?.poster || '';

  // Read each programme's manifest so preload byte sizes & static download paths stay exact.
  const manifestInfo = new Map();
  const reportInfo = new Map();
  for (const row of catalog) {
    const manifestRel = row.manifest.replace(/^\.\//, '');
    const manifestDirRel = path.posix.dirname(manifestRel);
    const manifestDirAbs = path.join(DIST_DIR, manifestDirRel);
    const manifestJson = JSON.parse(await readFile(path.join(DIST_DIR, manifestRel), 'utf8'));
    let overview = programOverview(manifestJson, null);
    if (manifestJson.report?.path) {
      const fullReport = JSON.parse(await readFile(path.join(manifestDirAbs, manifestJson.report.path), 'utf8'));
      overview = programOverview(manifestJson, fullReport);
    reportInfo.set(row.id, {
        fullReport,
        compactReport: extractCompactReport(fullReport, overview.stats),
        reportClientPayload: extractReportClientPayload(fullReport, overview.stats),
      });
    }
    manifestInfo.set(row.id, {
      version: manifestJson.version,
      manifestRel: './' + manifestRel,
      replay: manifestJson.replay,
      rink: manifestJson.rink,
      overview,
      // The player builds a generic rink template; the archived rink GLB is not downloaded.
      totalBytes: manifestJson.replay?.bytes || 0,
      downloads: {
        manifest: './' + manifestRel,
        replay: './' + path.posix.join(manifestDirRel, manifestJson.replay.path),
        analysis: './' + path.posix.join(manifestDirRel, manifestJson.analysis.path),
        ...(manifestJson.report?.path
          ? { report: './' + path.posix.join(manifestDirRel, manifestJson.report.path) }
          : {}),
      },
    });
  }

  const featured = catalog[0];
  const featuredPreload = featured ? manifestInfo.get(featured.id) : null;
  const generated = [];

  for (const lang of ['en', 'zh']) {
    // 1. Homepage: / and /zh/
    {
      const route = '/';
      const root = rootPrefixFor(route, lang);
      const html = buildDocument({
        route,
        pageType: 'home',
        lang,
        meta: pageMeta(route, lang),
        defaultOgImage,
        bodyHtml: renderHome(catalog, lang, root, featuredPreload?.totalBytes || 0),
        includeHeader: false,
        includeReplayCss: true,
        preloadPoster: featured?.cover || featured?.poster || null,
        preloadPlayerBundle: Boolean(featured),
        includeRootRedirect: lang === 'en',
        bootstrap: {
          catalog,
          preload: featured && featuredPreload ? { [featured.id]: featuredPreload } : {},
        },
        scriptKind: 'app',
        noscriptStyle: '.motion-loader,.motion-chrome,.motion-hero-overlay{display:none!important}',
      });
      generated.push(await writePage(routeToRelPath(route, lang), html));
    }

    // 2. Database: /database/ and /zh/database/
    {
      const route = '/database';
      const root = rootPrefixFor(route, lang);
      const preloadMap = Object.fromEntries(manifestInfo.entries());
      const html = buildDocument({
        route,
        pageType: 'other',
        lang,
        meta: pageMeta(route, lang),
        defaultOgImage,
        bodyHtml: renderDatabasePage(catalog, lang, root, { q: '', event: 'all' }, preloadMap),
        includeReplayCss: true,
        bootstrap: { catalog, preload: preloadMap },
        scriptKind: 'app',
        noscriptStyle: '.search-toolbar,[data-preview]{display:none!important}',
      });
      generated.push(await writePage(routeToRelPath(route, lang), html));
    }

    // 3. Static editorial pages: /guide/, /technical/, /about/ and /zh/ mirrors (zero 3D JS!)
    for (const route of ['/guide', '/technical', '/about']) {
      const root = rootPrefixFor(route, lang);
      const tr = makeTr(lang);
      const bodyHtml = renderEditorial(route, tr, {
        routeHref: r => routeHref(r, lang, root),
        assetHref: p => assetHref(p, root),
        coverHref: p => coverHref(p, root),
        rinkSpaceMark: renderRinkSpaceMark,
      });
      const html = buildDocument({
        route,
        pageType: 'other',
        lang,
        meta: pageMeta(route, lang),
        defaultOgImage,
        bodyHtml,
        includeReplayCss: false,
        includeKinematicsCss: route === '/guide',
        scriptKind: 'nav',
      });
      generated.push(await writePage(routeToRelPath(route, lang), html));
    }

    // 4. Programme pages (/program/<id>/) & Standalone Kinematics Report pages (/program/<id>/report/)
    for (const row of catalog) {
      const route = `/program/${row.id}`;
      const root = rootPrefixFor(route, lang);
      const info = manifestInfo.get(row.id);
      const repBundle = reportInfo.get(row.id) || null;
      const belowStageHtml = repBundle?.compactReport
        ? renderProgramDashboard(row, lang, root, {
            overview: info?.overview || null,
            compactReport: repBundle.compactReport,
          })
        : null;
      const html = buildDocument({
        route,
        pageType: 'replay',
        lang,
        meta: pageMeta(route, lang, row),
        defaultOgImage,
        bodyHtml: renderProgramPage(row, lang, root, {
          preloadBytes: info?.totalBytes || 0,
          downloads: info?.downloads || null,
          overview: info?.overview || null,
          belowStageHtml,
        }),
        includeReplayCss: true,
        includeKinematicsCss: true,
        preloadPoster: row.cover || row.poster,
        preloadPlayerBundle: true,
        bootstrap: {
          catalog,
          preload: info
            ? {
                [row.id]: {
                  ...info,
                  ...(repBundle?.compactReport ? { compactReport: repBundle.compactReport } : {}),
                },
              }
            : {},
        },
        scriptKind: 'app',
        noscriptStyle: '.motion-loader,.motion-chrome,.motion-hero-overlay{display:none!important}',
      });
      generated.push(await writePage(routeToRelPath(route, lang), html));

      if (repBundle?.fullReport) {
        const reportRoute = `/program/${row.id}/report`;
        const reportRoot = rootPrefixFor(reportRoute, lang);
        const reportHtml = buildDocument({
          route: reportRoute,
          pageType: 'report',
          lang,
          meta: pageMeta(reportRoute, lang, row),
          defaultOgImage,
          bodyHtml: renderDetailedReportPage(
            row,
            lang,
            reportRoot,
            repBundle.fullReport,
            info?.overview?.stats || null
          ),
          includeReplayCss: false,
          includeKinematicsCss: true,
          reportPayload: repBundle.reportClientPayload,
          scriptKind: 'report',
        });
        generated.push(await writePage(routeToRelPath(reportRoute, lang), reportHtml));
      }
    }

    // 5. Legacy synthetic demo route: /program/synthetic-study-001/ and /zh/ mirror (kept noindex)
    {
      const route = '/program/synthetic-study-001';
      const root = rootPrefixFor(route, lang);
      const html = buildDocument({
        route,
        pageType: 'replay',
        lang,
        meta: pageMeta(route, lang),
        defaultOgImage,
        bodyHtml: renderSyntheticDemoPage(lang, root),
        includeReplayCss: false,
        bootstrap: { catalog },
        scriptKind: 'app',
        robotsMeta: 'noindex,nofollow',
      });
      generated.push(await writePage(routeToRelPath(route, lang), html));
    }
  }

  await writeFile(path.join(DIST_DIR, '404.html'), build404Document(), 'utf8');
  generated.push('404.html');

  // Generate robots.txt and sitemap.xml when SITE_ORIGIN is set.
  if (SITE_ORIGIN) {
    const indexableRoutes = [
      '/',
      '/database',
      '/guide',
      '/technical',
      '/about',
      ...catalog.map(row => `/program/${row.id}`),
      ...catalog.filter(row => reportInfo.has(row.id)).map(row => `/program/${row.id}/report`),
    ];
    const sitemapEntries = [];
    for (const route of indexableRoutes) {
      const enUrl = `${SITE_ORIGIN}/${routeToRelPath(route, 'en')}`;
      const zhUrl = `${SITE_ORIGIN}/${routeToRelPath(route, 'zh')}`;
      for (const loc of [enUrl, zhUrl]) {
        sitemapEntries.push(
          `  <url>\n` +
            `    <loc>${esc(loc)}</loc>\n` +
            `    <xhtml:link rel="alternate" hreflang="en" href="${esc(enUrl)}"/>\n` +
            `    <xhtml:link rel="alternate" hreflang="zh-Hans" href="${esc(zhUrl)}"/>\n` +
            `    <xhtml:link rel="alternate" hreflang="x-default" href="${esc(enUrl)}"/>\n` +
            `  </url>`
        );
      }
    }
    const sitemapXml =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
      `${sitemapEntries.join('\n')}\n` +
      `</urlset>\n`;
    await writeFile(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf8');
    generated.push('sitemap.xml');

    const robotsTxt =
      ROBOTS_META === 'index,follow'
        ? `User-agent: *\nAllow: /\nDisallow: /program/synthetic-study-001/\nDisallow: /zh/program/synthetic-study-001/\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`
        : `User-agent: *\nDisallow: /\n`;
    await writeFile(path.join(DIST_DIR, 'robots.txt'), robotsTxt, 'utf8');
    generated.push('robots.txt');
  }

  console.log(
    `Generated ${generated.length} static HTML pages (origin: ${SITE_ORIGIN || 'relative-only'}, robots: ${ROBOTS_META}, analytics: ${CF_WEB_ANALYTICS_TOKEN ? 'cloudflare' : 'off'}):`
  );
  for (const file of generated) console.log(`  - dist/${file.replace(/\\/g, '/')}`);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
