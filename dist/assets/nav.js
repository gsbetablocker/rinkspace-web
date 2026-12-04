/**
 * Ultra-lightweight interaction script for pure static editorial pages
 * (/technical/, /about/, and their /zh/ mirrors). Loads zero 3D or catalog assets.
 */
const LANG_KEY = 'rinkscience-language';
const MENU_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
const CLOSE_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>';

const main = document.getElementById('main');
const menuBtn = document.getElementById('menu-toggle');
const navLinks = document.querySelector('.nav-links');

if (menuBtn && navLinks) {
  menuBtn.addEventListener('click', () => {
    const open = navLinks.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.innerHTML = open ? CLOSE_SVG : MENU_SVG;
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
        localStorage.setItem(LANG_KEY, target);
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
