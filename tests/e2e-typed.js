/* 📝 A typed agent call, and an HR account's name through Disable / Enable.
   With no live voice in the browser the agent call runs typed. The applicant must see the conversation
   on screen: their own line and the caller's reply in the transcript (#trLines). Reading the reply aloud
   is not enough, since a device with no speech voice would show nothing.
   Disable then Enable on 🛡 Admin must keep the account's name (the toggle sends only the username).
   Run with tests/run.sh (wrangler dev + tests/mock-gemini.js). */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8799';
const PASS = process.env.PASS || 'test-pass';
const step = (m) => console.log('•', m);

const APN = 'Casey Typed ' + Date.now().toString(36);
async function main() {
  const browser = await chromium.launch();
  const fail = [];
  const hr = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  hr.on('pageerror', (e) => fail.push('HR page error: ' + e.message));
  await hr.goto(BASE + '/');
  await hr.fill('#hrName', 'Admin');
  await hr.fill('#hrPass', PASS);
  await hr.click('#hrForm button[type=submit]');
  await hr.waitForSelector('#presence');

  // 🛡 Disable / Enable keeps the name
  const user = 'typed' + Date.now().toString(36);
  await hr.goto(BASE + '/#/admin');
  await hr.waitForSelector('#hrSave');
  await hr.fill('#uName', 'Pat Lee'); await hr.fill('#uUser', user); await hr.fill('#uPass', 'password123');
  await hr.click('#hrSave button[type=submit]');
  await hr.waitForSelector(`[data-toggle="${user}"]`);
  for (let i = 0; i < 2; i++) {
    const on = await hr.getAttribute(`[data-toggle="${user}"]`, 'data-on');
    await hr.click(`[data-toggle="${user}"]`);
    await hr.waitForFunction(([u, was]) => { const b = document.querySelector(`[data-toggle="${u}"]`); return b && b.dataset.on !== was; }, [user, on]);
  }
  const name = await hr.getAttribute(`[data-edit="${user}"]`, 'data-name');
  if (name !== 'Pat Lee') fail.push(`Disable / Enable renamed the HR account "Pat Lee" to "${name}"`);
  else step('Disable / Enable keeps the HR account\'s name');

  // 📝 a typed agent call shows the transcript on the applicant's phone
  await hr.goto(BASE + '/#/applicants');
  await hr.fill('#apName', APN);
  await hr.click('#addAp button[type=submit]');
  await hr.waitForFunction((n) => document.querySelector('#apList').textContent.includes(n), APN);
  const row = hr.locator('#apList tr', { hasText: APN });
  const link = await row.locator('.linkbox input').inputValue();
  const ext = (await row.locator('td.mono').textContent()).trim();

  const apCtx = await browser.newContext();
  await apCtx.addInitScript(() => { delete window.AudioWorkletNode; });   // no live voice: the call runs typed
  const ap = await apCtx.newPage();
  ap.on('pageerror', (e) => { if (!/speechSynthesis/.test(e.message)) fail.push('Applicant page error: ' + e.message); });
  await ap.goto(link);
  await ap.fill('#apEnterName', APN);
  await ap.click('#enterForm button[type=submit]');
  await ap.waitForSelector('#kAnsIdle');

  await hr.goto(BASE + '/#/console');
  await hr.waitForSelector(`#presence [data-ext="${ext}"]`);
  await hr.click(`#presence [data-ext="${ext}"]`);
  await hr.selectOption('#scen', { index: 1 });
  await hr.click('#kAi');
  await ap.waitForSelector('#kAns', { timeout: 15000 });
  await ap.click('#kAns');
  await ap.waitForSelector('#typeForm', { timeout: 20000 });
  step('the agent call runs typed');
  const before = await ap.$$eval('#trLines .l.caller', (l) => l.length);
  await ap.fill('#typeIn', 'Thank you for calling Legal Support Help. How can I help?');
  await ap.click('#typeForm button[type=submit]');
  const shown = await ap.waitForFunction((n) => {
    const box = document.getElementById('trLines'); if (!box) return false;
    const mine = [...box.querySelectorAll('.l')].some((l) => !l.classList.contains('caller') && /How can I help/.test(l.textContent));
    return mine && box.querySelectorAll('.l.caller').length > n && box.querySelector('.l.caller:last-child, .l.caller').textContent.trim().length > 6;
  }, before, { timeout: 20000 }).then(() => true).catch(() => false);
  if (!shown) fail.push('the applicant\'s screen does not show the typed conversation: ' + ((await ap.textContent('#trLines').catch(() => null)) || '(no #trLines)').slice(0, 200));
  else step('the applicant sees their line and the caller\'s reply in the transcript');

  await browser.close();
  if (fail.length) { console.log('FAILED:\n - ' + fail.join('\n - ')); process.exit(1); }
  console.log('Typed call and HR account name: passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
