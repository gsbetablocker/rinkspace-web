/**
 * Automated verifier for prerendered static pages in dist/.
 * Validates i18n metadata, prerendered shells, zero 3D bloat on editorial pages,
 * and ensures every relative href/src resolves to an actual file in dist/.
 */
import assert from 'node:assert/strict';
import {
  extractCompactReport, renderCompactJumpTabHtml, renderDetailedJumpTabHtml,
  renderDetailedSpinTabHtml, renderDetailedReportPage
} from '../dist/assets/kinematics.js';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const HAS_CJK = /[\u4e00-\u9fff]/;

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function extractAttr(tag, name) {
  const match = tag.match(new RegExp(`${name}="([^"]*)"`, 'i'));
  return match ? match[1] : null;
}

async function checkRelativeRefs(html, pageFile) {
  const pageDir = path.dirname(pageFile);
  const refs = [];
  const tagRe = /<(?:a|link|script|img)\b[^>]*>/gi;
  for (const match of html.matchAll(tagRe)) {
    const tag = match[0];
    const rel = extractAttr(tag, 'rel');
    if (rel === 'canonical' || rel === 'alternate') continue;
    const raw = extractAttr(tag, 'href') ?? extractAttr(tag, 'src');
    if (!raw) continue;
    if (/^(?:https?:|mailto:|#|data:|javascript:)/i.test(raw)) continue;
    const clean = raw.split(/[?#]/)[0];
    if (!clean) continue;
    refs.push(clean);
  }

  for (const ref of refs) {
    const resolved = path.resolve(pageDir, ref);
    assert.ok(
      resolved === DIST_DIR || resolved.startsWith(DIST_DIR + path.sep),
      `${path.relative(DIST_DIR, pageFile)}: ref "${ref}" escapes dist/`
    );
    const ok =
      (await exists(resolved)) &&
      ((await exists(path.join(resolved, 'index.html'))) || !ref.endsWith('/'));
    const fileOk = ref.endsWith('/') ? await exists(path.join(resolved, 'index.html')) : await exists(resolved);
    assert.ok(ok && fileOk, `${path.relative(DIST_DIR, pageFile)}: broken relative ref "${ref}" -> ${resolved}`);
  }
}

async function main() {
  const catalog = JSON.parse(await readFile(path.join(DIST_DIR, 'data/catalog.json'), 'utf8'));
  const pages = [
    { rel: 'index.html', lang: 'en', kind: 'player', isHome: true, hasRootRedirect: true },
    { rel: 'zh/index.html', lang: 'zh', kind: 'player', isHome: true, hasRootRedirect: false },
    { rel: 'database/index.html', lang: 'en', kind: 'database', hasRootRedirect: false },
    { rel: 'zh/database/index.html', lang: 'zh', kind: 'database', hasRootRedirect: false },
    { rel: 'guide/index.html', lang: 'en', kind: 'editorial', hasRootRedirect: false },
    { rel: 'zh/guide/index.html', lang: 'zh', kind: 'editorial', hasRootRedirect: false },
    { rel: 'technical/index.html', lang: 'en', kind: 'editorial', hasRootRedirect: false },
    { rel: 'zh/technical/index.html', lang: 'zh', kind: 'editorial', hasRootRedirect: false },
    { rel: 'about/index.html', lang: 'en', kind: 'editorial', hasRootRedirect: false },
    { rel: 'zh/about/index.html', lang: 'zh', kind: 'editorial', hasRootRedirect: false },
    { rel: 'program/synthetic-study-001/index.html', lang: 'en', kind: 'synthetic', hasRootRedirect: false },
    { rel: 'zh/program/synthetic-study-001/index.html', lang: 'zh', kind: 'synthetic', hasRootRedirect: false },
  ];

  for (const row of catalog) {
    const file = path.join(DIST_DIR, row.manifest);
    const manifest = JSON.parse(await readFile(file, 'utf8'));
    if (manifest.report) {
      const report = JSON.parse(await readFile(path.join(path.dirname(file), manifest.report.path), 'utf8'));
      const compact = extractCompactReport(report);
      const jumpMap = new Map(report.jumps.map(j => [j.id, j]));
      assert.equal(compact.overview.hud_peak_kmh, report.overview.peak_speed.value);
      assert.equal(compact.overview.hud_peak_frame, report.overview.peak_speed.frame);
      for (const lang of ['en','zh']) {
        const tabs = [
          ...report.jump_elements.map(j => renderDetailedJumpTabHtml(j, jumpMap, row.id, lang, './')),
          ...compact.jump_elements.map(j => renderCompactJumpTabHtml(j, lang, './')),
          ...report.spins.map(spin => renderDetailedSpinTabHtml(spin, row.id, lang, './')),
          renderDetailedReportPage(row, lang, './', report)
        ];
        for (const tab of tabs) {
          assert.doesNotMatch(tab, /undefined|NaN|>null<|单足置信区间|物理补偿|纯滑行均速|实测身体|ISU 难度步法|Frame-Drop Compensation/);
        }
      }
    }
    pages.push({ rel: `program/${row.id}/index.html`, lang: 'en', kind: 'player', hasRootRedirect: false });
    pages.push({ rel: `zh/program/${row.id}/index.html`, lang: 'zh', kind: 'player', hasRootRedirect: false });
    pages.push({ rel: `program/${row.id}/report/index.html`, lang: 'en', kind: 'report', hasRootRedirect: false });
    pages.push({ rel: `zh/program/${row.id}/report/index.html`, lang: 'zh', kind: 'report', hasRootRedirect: false });
  }

  for (const page of pages) {
    const abs = path.join(DIST_DIR, page.rel);
    assert.ok(await exists(abs), `Missing generated page dist/${page.rel}`);
    const html = await readFile(abs, 'utf8');

    const expectedHtmlLang = page.lang === 'zh' ? 'zh-CN' : 'en';
    assert.match(html, new RegExp(`<html\\s+lang="${expectedHtmlLang}"[^>]*data-lang="${page.lang}"`), `${page.rel}: html lang mismatch`);

    const title = html.match(/<title>([^<]+)<\/title>/)?.[1] || '';
    const desc = html.match(/<meta\s+name="description"\s+content="([^"]+)"/)?.[1] || '';
    const skip = html.match(/<a\s+class="skip-link"[^>]*>([^<]+)<\/a>/)?.[1] || '';

    assert.ok(title.length > 5, `${page.rel}: missing title`);
    assert.ok(desc.length > 20, `${page.rel}: missing description`);
    assert.ok(skip.length > 4, `${page.rel}: missing skip-link`);

    if (page.lang === 'en') {
      assert.ok(!HAS_CJK.test(title), `${page.rel}: English title contains CJK: "${title}"`);
      assert.ok(!HAS_CJK.test(desc), `${page.rel}: English description contains CJK: "${desc}"`);
      assert.ok(!HAS_CJK.test(skip), `${page.rel}: English skip-link contains CJK: "${skip}"`);
      assert.match(html, /property="og:locale"\s+content="en_US"/, `${page.rel}: missing og:locale en_US`);
    } else {
      assert.ok(HAS_CJK.test(title), `${page.rel}: Chinese title missing CJK: "${title}"`);
      assert.ok(HAS_CJK.test(desc), `${page.rel}: Chinese description missing CJK: "${desc}"`);
      assert.ok(HAS_CJK.test(skip), `${page.rel}: Chinese skip-link missing CJK: "${skip}"`);
      assert.match(html, /property="og:locale"\s+content="zh_CN"/, `${page.rel}: missing og:locale zh_CN`);
    }

    const expectedRobots =
      page.kind === 'synthetic' || process.env.SITE_INDEXABLE === '0' ? 'noindex,nofollow' : 'index,follow';
    assert.match(
      html,
      new RegExp(`<meta\\s+name="robots"\\s+content="${expectedRobots}"`),
      `${page.rel}: expected robots "${expectedRobots}"`
    );

    assert.match(html, /<link\s+rel="canonical"\s+href="https:\/\/rinksciencelab\.org\//, `${page.rel}: missing canonical`);
    assert.match(html, /rel="alternate"\s+hreflang="en"/, `${page.rel}: missing hreflang en`);
    assert.match(html, /rel="alternate"\s+hreflang="zh-Hans"/, `${page.rel}: missing hreflang zh-Hans`);
    assert.match(html, /rel="alternate"\s+hreflang="x-default"/, `${page.rel}: missing hreflang x-default`);

    // Prerendered non-empty structural landmarks
    const headerBody = html.match(/<header id="site-header">([\s\S]*?)<\/header>/)?.[1] || '';
    const mainBody = html.match(/<main id="main"[^>]*>([\s\S]*?)<\/main>/)?.[1] || '';
    const footerBody = html.match(/<footer id="site-footer">([\s\S]*?)<\/footer>/)?.[1] || '';
    if (page.isHome) {
      assert.ok(!html.includes('id="site-header"'), `${page.rel}: homepage should omit top navbar`);
      assert.ok(mainBody.includes('class="lang-switch"'), `${page.rel}: homepage missing segmented lang-switch in hero`);
      assert.ok(!mainBody.includes('data-home-tech-link'), `${page.rel}: homepage should omit redundant tech link below player`);
    } else {
      assert.ok(headerBody.includes('class="lang-switch"'), `${page.rel}: missing segmented lang-switch in header`);
    }
    assert.ok(mainBody.includes('<h1'), `${page.rel}: main missing prerendered h1`);
    assert.ok(footerBody.includes('RinkScience Lab'), `${page.rel}: missing prerendered footer`);

    if (page.hasRootRedirect) {
      assert.ok(html.includes("location.replace('./zh/'"), `${page.rel}: missing root pre-paint redirect script`);
    } else {
      assert.ok(!html.includes("location.replace('./zh/'"), `${page.rel}: unexpected root redirect script`);
    }

    if (page.kind === 'editorial') {
      assert.ok(html.includes('assets/nav.js'), `${page.rel}: editorial page should use lightweight nav.js`);
      assert.ok(!html.includes('assets/app.js'), `${page.rel}: editorial page should not load app.js`);
      assert.ok(!html.includes('replay-scene.min.js'), `${page.rel}: editorial page should not reference 3D engine`);
      assert.ok(!html.includes('assets/replay.css'), `${page.rel}: editorial page should not load replay.css`);
    }

    if (page.kind === 'report') {
      assert.ok(html.includes('assets/report-page.js'), `${page.rel}: report page should use lightweight report-page.js`);
      assert.ok(html.includes('assets/kinematics.css'), `${page.rel}: report page should load kinematics.css`);
      assert.ok(html.includes('data-km-report-root'), `${page.rel}: report page missing prerendered report root`);
      assert.ok(html.includes('id="rinkspace-report-data"'), `${page.rel}: report page missing inline report data JSON`);
      assert.ok(!html.includes('assets/app.js'), `${page.rel}: report page should not load app.js`);
      assert.ok(!html.includes('replay-scene.min.js'), `${page.rel}: report page should not reference 3D engine`);
      assert.ok(!html.includes('assets/replay.css'), `${page.rel}: report page should not load replay.css`);
    }

    if (page.kind === 'player') {
      assert.match(html, /<link\s+rel="preload"\s+as="image"[^>]*cover\.webp/, `${page.rel}: missing cover preload`);
      assert.match(html, /<img\s+class="motion-poster"[^>]*cover\.webp/, `${page.rel}: player poster should use smoothed cover.webp`);
      assert.ok(html.includes('data-guide'), `${page.rel}: missing pre-play 3D controls guide`);
      assert.match(html, /<link\s+rel="modulepreload"[^>]*replay-scene\.min\.js/, `${page.rel}: missing modulepreload`);
      assert.ok(html.includes('data-loader-bar'), `${page.rel}: missing prerendered progress loader`);
      assert.ok(html.includes('class="motion-noscript"'), `${page.rel}: missing localized noscript fallback`);
      assert.ok(html.includes('id="rinkspace-bootstrap"'), `${page.rel}: missing inline bootstrap JSON`);
      if (!page.isHome) {
        assert.ok(html.includes('assets/kinematics.css'), `${page.rel}: program page missing kinematics.css`);
        assert.ok(html.includes('data-km-compact'), `${page.rel}: program page missing prerendered compact dashboard`);
      }
    }

    const analyticsDisabled =
      process.env.CF_WEB_ANALYTICS_TOKEN === '0' || process.env.CF_WEB_ANALYTICS_TOKEN === '';
    if (analyticsDisabled) {
      assert.ok(
        !html.includes('static.cloudflareinsights.com/beacon.min.js'),
        `${page.rel}: unexpected Cloudflare Web Analytics script`
      );
    } else {
      assert.match(
        html,
        /<script\s+type="module"\s+src="https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js"\s+data-cf-beacon='\{"token":"[^"]+"\}'>/,
        `${page.rel}: missing Cloudflare Web Analytics beacon`
      );
    }

    await checkRelativeRefs(html, abs);
  }

  const notFound = await readFile(path.join(DIST_DIR, '404.html'), 'utf8');
  assert.ok(notFound.includes('Page not found') && HAS_CJK.test(notFound), '404.html should be bilingual');
  assert.match(notFound, /<meta\s+name="robots"\s+content="noindex,nofollow"/, '404.html should remain noindex,nofollow');

  const robotsTxt = await readFile(path.join(DIST_DIR, 'robots.txt'), 'utf8');
  const sitemapXml = await readFile(path.join(DIST_DIR, 'sitemap.xml'), 'utf8');
  if (process.env.SITE_INDEXABLE !== '0') {
    assert.ok(robotsTxt.includes('Allow: /') && robotsTxt.includes('Sitemap: https://rinksciencelab.org/sitemap.xml'), 'robots.txt should allow indexing and reference sitemap');
    assert.ok(sitemapXml.includes('https://rinksciencelab.org/guide/'), 'sitemap.xml missing EN /guide/ route');
    assert.ok(sitemapXml.includes('https://rinksciencelab.org/zh/guide/'), 'sitemap.xml missing ZH /zh/guide/ route');
    for (const row of catalog) {
      assert.ok(sitemapXml.includes(`https://rinksciencelab.org/program/${row.id}/`), `sitemap.xml missing EN route for ${row.id}`);
      assert.ok(sitemapXml.includes(`https://rinksciencelab.org/zh/program/${row.id}/`), `sitemap.xml missing ZH route for ${row.id}`);
      assert.ok(sitemapXml.includes(`https://rinksciencelab.org/program/${row.id}/report/`), `sitemap.xml missing EN report route for ${row.id}`);
      assert.ok(sitemapXml.includes(`https://rinksciencelab.org/zh/program/${row.id}/report/`), `sitemap.xml missing ZH report route for ${row.id}`);
    }
    assert.ok(!sitemapXml.includes('synthetic-study-001'), 'sitemap.xml should not list synthetic demo route');
  }

  console.log(`Site check passed: ${pages.length} prerendered pages + 404.html + robots.txt + sitemap.xml verified.`);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
