#!/usr/bin/env node
import { testSite } from './test-site.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { server: srv, browser, url } = await testSite();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
let fails = 0; const t = (c, m) => { console.log((c ? 'ok    ' : 'FAIL  ') + m); if (!c) fails++; };

try {
  let page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'networkidle' });
  t(errors.length === 0, 'no script errors: ' + errors.join(' | '));
  t(await page.locator('#countdown').isHidden(), 'countdown hidden while start is empty');
  t(await page.locator('[data-register][href="account.html#register"]').count() === 3, 'all registration links are active');
  t(await page.locator('.account-actions .btn-ghost[href="account.html#login"]').filter({ hasText: /^Login$/ }).count() === 3, 'Login has its own button in all three groups');
  for (const width of [1001, 1081, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    t(await page.locator('#nav').evaluate(nav =>
      nav.getBoundingClientRect().right <= innerWidth &&
      [...nav.querySelectorAll('a')].every(a => a.offsetHeight <= 48 && a.offsetHeight >= 40)
    ), `${width}px: desktop navigation fits on one line`);
  }
  t(await page.locator('#program .slot').count() === 4, 'four key dates');
  t(await page.locator('#partners-grid .band-group:first-child img').count() === 2, 'both partners shown');
  await checkPartnerBand(page, false);
  await page.click('.faq summary >> nth=0');
  t(await page.locator('.faq >> nth=0').evaluate(d => d.open), 'FAQ opens');
  await page.screenshot({ path: path.join(HERE, 'shot-desktop.png'), fullPage: true });
  await page.close();

  // Interrupt each local stylesheet once, including styles that load before config.js.
  for (const screen of ['index.html', 'account.html#login']) {
    page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
    const requests = new Map();
    let navigations = 0;
    page.on('request', request => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) navigations++;
    });
    await page.route(url + '*.css*', route => {
      const css = new URL(route.request().url());
      const attempts = requests.get(css.pathname) || [];
      requests.set(css.pathname, attempts);
      attempts.push(css.search);
      return attempts.length === 1 ? route.abort('failed') : route.continue();
    });
    await page.goto(url + screen);
    await page.waitForFunction(() => [...document.querySelectorAll('link[rel="stylesheet"]')]
      .every(link => new URL(link.href).origin !== location.origin || link.sheet), null, { timeout: 8000 });
    t(navigations === 1 && requests.has('/styles.css') && (!screen.startsWith('account') || requests.has('/account.css')),
      screen + ' recovers styling without a page reload');
    t([...requests.values()].every(attempts => attempts.length === 2 && attempts[0] !== attempts[1] &&
      new URLSearchParams(attempts[0]).get('v') === new URLSearchParams(attempts[1]).get('v')),
      screen + ' retries each failed sheet once with a fresh URL and the original version');
    await page.close();
  }

  const cfg = readFileSync(path.join(ROOT, 'config.js'), 'utf8')
    .replace("start: ''", "start: '2027-03-06T08:30:00+00:00'")
    .replace('partners: [', "partners: [ { name: 'Example', file: 'favicon.svg', url: 'https://example.com' },");
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.route('**/config.js', r => r.fulfill({ body: cfg, contentType: 'application/javascript' }));
  await page.goto(url, { waitUntil: 'networkidle' });
  t(await page.locator('#countdown').isVisible(), 'countdown visible with a start date');
  t(+(await page.locator('[data-cd="days"]').textContent()) > 0, 'countdown counts days');
  t(await page.locator('.hero a[href="account.html#login"]:visible').count() === 1, 'login link');
  t(await page.locator('.band-group:first-child img').count() === 3, 'partner logo drawn');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await checkPartnerBand(page, true);
  t(await page.locator('.nav-toggle svg').count() === 2, 'tapping the band preserves both menu icons');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  t(await page.locator('#nav').isHidden(), 'phone menu closed');
  await page.click('.nav-toggle');
  t(await page.locator('#nav').isVisible(), 'phone menu opens');
  await page.click('#nav >> text=Key dates');
  t(await page.locator('#nav').isHidden(), 'menu closes after a tap');
  t(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll on a phone');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(HERE, 'shot-phone.png'), fullPage: true });
  await page.close();

  /* ---- phones, portrait and landscape, with the countdown switched on ---- */
  for (const [w, h] of [[320, 568], [360, 740], [375, 667], [390, 844], [414, 896], [844, 390]]) {
    const tag = `${w}x${h}`;
    page = await browser.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await page.route('**/config.js', r => r.fulfill({ body: cfg, contentType: 'application/javascript' }));
    await page.goto(url, { waitUntil: 'networkidle' });
    const m = await page.evaluate(() => {
      const vw = innerWidth, r = s => document.querySelector(s).getBoundingClientRect();
      const offscreen = [...document.querySelectorAll('.hero *, main section:not(#partners) *')].filter(e => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && b.right > vw + 0.5 && !e.closest('.hero-art');
      }).length;
      const small = [...document.querySelectorAll('a, button, summary')].filter(e => {
        const b = e.getBoundingClientRect(), st = getComputedStyle(e);
        // Inline prose follows the surrounding line height. Test standalone tap targets.
        return b.width > 0 && b.height > 0 && st.visibility !== 'hidden' && !e.matches('.skip, p a:not(.btn), .faq .answer a') && b.height < 40;
      }).map(e => (e.textContent || '').trim().slice(0, 24));
      return { scroll: document.documentElement.scrollWidth, vw, offscreen, small,
        cdRight: r('#countdown').right, h1Top: r('h1').top, regBottom: r('.hero [data-register]').bottom, headerH: r('.site-header').height };
    });
    t(m.scroll <= m.vw && m.offscreen === 0, `${tag}: nothing wider than the screen (${m.offscreen} element(s) past the edge)`);
    t(m.cdRight <= m.vw - 8, `${tag}: countdown fits inside the gutter`);
    t(m.small.length === 0, `${tag}: standalone controls at least 40px tall ${m.small.join(', ')}`);
    t(await page.locator('.hero .account-actions, .cta .account-actions').evaluateAll(groups =>
      groups.every(group => group.querySelector('[data-register]').offsetTop === group.lastElementChild.offsetTop &&
        group.lastElementChild.offsetHeight >= 44)
    ), `${tag}: Register and Login fit side by side`);
    if (h > w) {
      t(m.h1Top < h * 0.45, `${tag}: headline in the top half of the first screen (${Math.round(m.h1Top)}px)`);
      if (h >= 640) t(m.regBottom <= h, `${tag}: Register button on the first screen (${Math.round(m.regBottom)}px)`);
    }
    // the menu: opens, scrolls inside itself when taller than the screen, closes on Escape and on an outside tap
    await page.click('.nav-toggle');
    const reach = await page.evaluate(() => {
      const nav = document.getElementById('nav'); nav.scrollTop = nav.scrollHeight;
      const last = nav.lastElementChild.getBoundingClientRect();
      return last.bottom <= innerHeight + 0.5;
    });
    t(reach, `${tag}: the menu's last item can be reached`);
    t(await page.evaluate(() => getComputedStyle(document.querySelector('#nav .btn-primary')).color) === 'rgb(11, 31, 58)',
      `${tag}: the menu's Register button has dark text on gold`);
    await page.keyboard.press('Escape');
    t(await page.locator('#nav').isHidden(), `${tag}: Escape closes the menu`);
    await page.click('.nav-toggle');
    if (await page.locator('#nav').evaluate(n => n.getBoundingClientRect().bottom + 10 < innerHeight)) await page.mouse.click(5, h - 5);
    else await page.click('.nav-toggle');
    t(await page.locator('#nav').isHidden(), `${tag}: an outside tap or toggle closes the menu`);
    // a menu jump lands the section below the sticky header, not under it
    await page.click('.nav-toggle');
    await page.click('#nav >> text=FAQs');
    await page.waitForTimeout(900);
    const headingTop = await page.evaluate(() => document.querySelector('#faqs h2').getBoundingClientRect().top);
    t(headingTop >= m.headerH && headingTop < h, `${tag}: the FAQ heading is visible below the header`);
    await page.close();
  }
} finally { await browser.close(); srv.close(); }
console.log(fails ? `${fails} failed` : 'smoke passed');
process.exit(fails ? 1 : 0);

async function checkPartnerBand(page, touch) {
  const band = page.locator('#partners');
  const track = band.locator('.band-track');
  const input = touch ? 'touch' : 'mouse';
  await band.scrollIntoViewIfNeeded();
  t(!/pause|resume/i.test(await band.innerText()), input + ': no motion text on the band');
  // Use a point on a moving logo. Locator clicks wait for a stationary element.
  const point = await band.locator('.band-mark:not(a) img').evaluateAll(images => {
    const rect = images.map(img => img.getBoundingClientRect()).find(r => r.left > 0 && r.right < innerWidth);
    return [rect.left + rect.width / 2, rect.top + rect.height / 2];
  });
  if (!touch) await page.mouse.move(...point);
  const left = () => track.evaluate(el => el.getBoundingClientRect().left);
  async function moving() {
    const x = await left();
    await page.waitForTimeout(250);
    return Math.abs(await left() - x) > 1;
  }
  t(await moving(), input + ': logos move before interaction, even on hover or with reduced motion');
  if (touch) await page.touchscreen.tap(...point);
  else await page.mouse.click(...point);
  await track.evaluate(async el => { await el.getAnimations()[0].ready; });
  t(!await moving(), input + ': first activation stops the logos');
  if (touch) await band.tap();
  else await band.click();
  t(await moving(), input + ': second activation resumes scrolling');
}
