// Runs on GitHub only. Two browsers chat and call through the real Worker code and a real ntfy server.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const SECRET = 'A'.repeat(42) + 'E', W = 'http://localhost:8787', N = 'http://localhost:2586';
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const serve = (worker, ntfy) => new Promise(res => {
  const s = http.createServer((q, r) => {
    let f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f === '/') f = '/index.html';
    if (f === '/config.js') { r.setHeader('content-type', 'text/javascript'); r.end(`self.GAP=${JSON.stringify({ worker, ntfy })}`); return; }
    const p = path.join('_site', f);
    if (!fs.existsSync(p)) { r.statusCode = 404; r.end(); return; }
    r.setHeader('content-type', type[path.extname(p)] || 'application/octet-stream'); r.end(fs.readFileSync(p));
  }).listen(0, () => res({ url: `http://localhost:${s.address().port}/`, close: () => s.close() }));
});
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
fs.mkdirSync('shots', { recursive: true });
const errors = [];
async function person(site, name) {
  const c = await browser.newContext({ viewport: { width: 360, height: 740 }, permissions: ['microphone', 'camera'] });
  const p = await c.newPage();
  p.on('pageerror', e => errors.push(name + ': ' + e.message));
  p.on('console', m => m.type() === 'error' && console.log(name, m.text()));
  await p.goto(site.url + '#k=' + SECRET);
  await p.fill('#name', name); await p.click('#go');
  await p.waitForFunction(() => net.up() && (!GAP.worker || net.w?.readyState === 1) && (!GAP.ntfy || net.n?.readyState === 1));
  return p;
}
const says = (p, s) => p.locator('#msgs li', { hasText: s }).first().waitFor({ timeout: 15000 });
const live = p => p.waitForFunction(() => call.st === 'live', null, { timeout: 40000 });
const heard = p => p.evaluate(async () => { let n = 0; (await call.pc.getStats()).forEach(r => { if (r.type === 'inbound-rtp' && r.kind === 'audio') n = r.packetsReceived; }); return n; });

try {
  for (const [label, w, n] of [['worker', W, ''], ['ntfy', '', N], ['both', W, N]]) {
    const site = await serve(w, n), a = await person(site, 'Ali'), b = await person(site, 'Sara');
    assert.equal(await a.evaluate(() => document.documentElement.lang + document.documentElement.dir), 'fartl', 'Persian by default');
    await says(a, 'به گروه پیوست');
    await a.waitForFunction(() => Object.values(store.get('members', {})).some(m => m.name === 'Sara'));
    await b.waitForFunction(() => Object.values(store.get('members', {})).some(m => m.name === 'Ali'));
    await a.click('#menuBtn'); await a.locator('#members li', { hasText: 'Sara' }).first().waitFor(); await a.screenshot({ path: `shots/${label}-menu.png` }); await a.click('#close');
    const one = `سلام ${label}`, two = `hello ${label}`;
    await a.fill('#text', one); await a.click('#send'); await says(b, one);
    await b.fill('#text', two); await b.click('#send'); await says(a, two);
    await b.waitForTimeout(1500);
    assert.equal(await b.locator('#msgs li', { hasText: one }).count(), 1, 'no duplicates');
    assert.match(await a.locator('#msgs li.me', { hasText: one }).innerText(), /✓/);
    await a.screenshot({ path: `shots/${label}-chat.png` });

    if (w) {
      // Message sent while the other person is away arrives when they return.
      await b.goto('about:blank');
      await a.fill('#text', 'offline ' + label); await a.click('#send');
      await a.waitForTimeout(1000); await b.goto(site.url); await says(b, 'offline ' + label);
      await b.waitForFunction(() => net.w?.readyState === 1 && (!GAP.ntfy || net.n?.readyState === 1));
    }

    await a.click('#callBtn'); await b.locator('#yes').waitFor({ timeout: 15000 });
    await b.screenshot({ path: `shots/${label}-ring.png` });
    await b.click('#yes'); await Promise.all([live(a), live(b)]);
    await a.waitForTimeout(6000);
    assert.ok(await heard(a) > 10 && await heard(b) > 10, 'audio flows both ways');
    await a.click('#cam');
    await b.waitForFunction(() => !document.getElementById('rv').hidden && document.getElementById('rv').videoWidth > 0, null, { timeout: 20000 });
    await b.waitForTimeout(5000); await b.screenshot({ path: `shots/${label}-video.png` });
    console.log(label, 'call stats:', await b.locator('#stats').innerText());
    // The connection repairs itself.
    const before = await heard(b);
    await a.evaluate(() => call.offer(true)); await a.waitForFunction(() => call.n === 2 && call.rn === 2, null, { timeout: 15000 });
    await a.waitForTimeout(4000); await Promise.all([live(a), live(b)]);
    assert.ok(await heard(b) > before + 10, 'audio continues after a repair');
    await b.click('#no'); await a.waitForFunction(() => call.st === 'idle');

    await b.click('#callBtn'); await a.locator('#yes').waitFor({ timeout: 15000 }); await a.click('#no');
    await a.waitForFunction(() => call.st === 'idle'); await b.click('#no');
    assert.ok(await a.evaluate(() => Object.values(store.get('members', {})).every(m => m.joined > 0)), 'join times are known');
    if (!w) {
      // A new link moves both people; someone left in the old group hears nothing more.
      const c = await person(site, 'Old');
      for (const p of [a, b]) p.on('dialog', d => d.accept());
      const moved = p => p.waitForFunction(k => store.get('key') !== k && !store.get('next') && net.n?.readyState === 1, SECRET, { timeout: 15000 });
      await a.click('#menuBtn'); await a.click('#renew'); await moved(a); await a.click('#close');
      await b.goto(site.url + '#k=' + await a.evaluate(() => store.get('key'))); await moved(b);
      await a.fill('#text', 'after move'); await a.click('#send'); await says(b, 'after move'); await says(b, one);
      await c.waitForTimeout(1500); assert.equal(await c.locator('#msgs li', { hasText: 'after move' }).count(), 0);
      await c.context().close();
    }
    await Promise.all([a, b].map(p => p.context().close())); site.close(); console.log('PASS', label);
  }
  const r = await fetch(W + '/ws?room=stranger'); assert.equal(r.status, 403, 'unknown rooms are refused');
  assert.deepEqual(errors, []);
  console.log('ALL PASS');
} catch (e) {
  let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `shots/fail-${i++}.png` }).catch(() => {});
  console.error(e, errors); process.exitCode = 1;
} finally { await browser.close(); }
