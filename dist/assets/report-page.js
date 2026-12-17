/**
 * Lightweight client entry for standalone Single-Program 3D Kinematics Report pages
 * (/program/<slug>/report/ and /zh/program/<slug>/report/).
 * Loads zero Three.js / WebGL / GLB bundles.
 */
import { mountDetailedReportPage } from './kinematics.js?v=20261217t';
import { LANG_STORAGE_KEY, UI_ICONS as icons } from './site-ui.js?v=20261217t';

const docEl = document.documentElement;
const lang = docEl.dataset.lang === 'zh' ? 'zh' : 'en';
const root = docEl.dataset.root || './';
const main = document.getElementById('main');
const menuBtn = document.getElementById('menu-toggle');
const navLinks = document.querySelector('.nav-links');

if (menuBtn && navLinks) {
  menuBtn.addEventListener('click', () => {
    const open = navLinks.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.innerHTML = open ? icons.close : icons.menu;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && navLinks.classList.contains('open')) {
      menuBtn.click();
    }
  });
}

document.querySelectorAll('[data-lang-switch]').forEach(link => {
  const persist = () => {
    const target = link.dataset.langSwitch;
    if (target === 'en' || target === 'zh') {
      try {
        localStorage.setItem(LANG_STORAGE_KEY, target);
      } catch {}
    }
  };
  link.addEventListener('click', persist);
  link.addEventListener('auxclick', persist);
});

const skipLink = document.querySelector('.skip-link');
if (skipLink && main) {
  skipLink.addEventListener('click', event => {
    event.preventDefault();
    main.focus();
    main.scrollIntoView({ block: 'start' });
  });
}

const reportRoot = document.querySelector('[data-km-report-root]');
const dataEl = document.getElementById('rinkspace-report-data');
if (reportRoot && dataEl?.textContent) {
  try {
    const payload = JSON.parse(dataEl.textContent);
    mountDetailedReportPage(reportRoot, payload, {
      lang,
      root,
      programId: reportRoot.dataset.programId || '',
    });
  } catch (err) {
    console.error('Failed to hydrate kinematics report charts', err);
  }
}
