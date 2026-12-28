/* 🛡 No copying or screenshots for a signed-in applicant (public/js/lsh-no-copy.js, told who is signed in by
   public/js/lsh-no-copy-wire.js). The applicant's phone (/interview) gets a watermark with the name they typed, and copy
   and right-click on the briefing are refused, while a note field still takes typing and paste; the sign-in page before
   and after has no watermark; HR and the admin have none and can copy.
   Run with tests/run.sh (wrangler dev + tests/mock-gemini.js). */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8799';
const PASS = process.env.PASS || 'test-pass';
const step = (m) => console.log('•', m);

const APN = 'Nadia Copeland ' + Date.now().toString(36);
const mark = (p) => p.evaluate(() => { const m = document.getElementById('lsh-no-copy-mark'); return m && m.isConnected ? decodeURIComponent(getComputedStyle(m).backgroundImage) : ''; });
const prevented = (p, sel, type) => p.evaluate(([s, t]) => {
  const el = document.querySelector(s); if (!el) return null;
  const e = t === 'copy' ? new ClipboardEvent('copy', { bubbles: true, cancelable: true }) : new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  el.dispatchEvent(e); return e.defaultPrevented;
}, [sel, type]);
const tagText = (p) => p.evaluate(() => {
  const el = [...document.querySelectorAll('#app *')].find((e) => !e.children.length && e.textContent.trim().length > 3 && !e.closest('input, textarea, select, button'));
  if (!el) return ''; el.id = el.id || 'nc-text'; return '#' + el.id;
});

async function main() {
  const browser = await chromium.launch();
  const fail = [];
  const hr = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  hr.on('pageerror', (e) => fail.push('HR page error: ' + e.message));
  await hr.goto(BASE + '/');
  if (await mark(hr)) fail.push('The HR & Admin sign-in page has a watermark');
  await hr.fill('#hrName', 'Admin');
  await hr.fill('#hrPass', PASS);
  await hr.click('#hrForm button[type=submit]');
  await hr.waitForSelector('#presence');
  const ht = await tagText(hr);
  if (await mark(hr)) fail.push('The admin has a watermark');
  else if (!ht || (await prevented(hr, ht, 'copy')) !== false || (await prevented(hr, ht, 'menu')) !== false) fail.push('The admin can\'t copy or right-click');
  else step('🛡 The admin has no watermark and can copy and right-click');

  await hr.goto(BASE + '/#/applicants');
  await hr.fill('#apName', APN);
  await hr.click('#addAp button[type=submit]');
  await hr.waitForFunction((n) => document.querySelector('#apList').textContent.includes(n), APN);
  const link = await hr.locator('#apList tr', { hasText: APN }).locator('.linkbox input').inputValue();

  const apCtx = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const ap = await apCtx.newPage();
  ap.on('pageerror', (e) => { if (!/speechSynthesis/.test(e.message)) fail.push('Applicant page error: ' + e.message); });
  await ap.goto(link);
  await ap.waitForSelector('#apEnterName');
  if (await mark(ap)) fail.push('The applicant\'s "Welcome to your interview" page has a watermark');
  await ap.fill('#apEnterName', APN);
  await ap.click('#enterForm button[type=submit]');
  await ap.waitForSelector('#kAnsIdle');
  await ap.waitForTimeout(300);
  if (!(await mark(ap)).includes(APN)) fail.push('The applicant\'s phone has no watermark with their name');
  else step('👤 The applicant\'s phone has a watermark with their name');
  const at = await tagText(ap);
  if (!at || (await prevented(ap, at, 'copy')) !== true || (await prevented(ap, at, 'menu')) !== true) fail.push('Copy or right-click on the applicant\'s page is not refused');
  else step('Copy and right-click on the applicant\'s page are refused');
  // the call note is a textarea (it shows once they answer): one like it takes typing and paste
  await ap.evaluate(() => { const a = document.createElement('textarea'); a.id = 'nc-note'; a.style.cssText = 'position:fixed;top:120px;left:20px;z-index:50;width:300px;height:60px'; document.body.appendChild(a); });
  await ap.click('#nc-note'); await ap.keyboard.type('Caller wants a call back');
  await ap.evaluate(() => navigator.clipboard.writeText(' at 3pm'));
  await ap.keyboard.press('End'); await ap.keyboard.press('Control+V');
  const v = await ap.inputValue('#nc-note');
  if (v !== 'Caller wants a call back at 3pm') fail.push('A note field doesn\'t take typing and paste: ' + JSON.stringify(v));
  else if ((await prevented(ap, '#nc-note', 'copy')) !== false) fail.push('Copying inside a note field is refused');
  else step('A note field still takes typing, paste and copy');

  ap.on('dialog', (d) => d.accept());
  await Promise.all([ap.waitForNavigation(), ap.click('#signOut')]);
  await ap.waitForSelector('#enterForm');
  if (await mark(ap)) fail.push('The sign-in page after Sign out has a watermark');
  else step('Sign out lifts it');

  await browser.close();
  if (fail.length) { console.error('FAILED:\n - ' + fail.join('\n - ')); process.exit(1); }
  console.log('No-copy test passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
