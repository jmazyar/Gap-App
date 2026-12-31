// Runs on GitHub only: real browsers call each other by passing the links along, as people would.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { WebSocketServer } from 'ws';
import assert from 'node:assert/strict';

const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((q, r) => {
  let f = new URL(q.url, 'http://x').pathname; if (f === '/') f = '/index.html';
  const p = path.join('_site', f); if (!fs.existsSync(p)) { r.writeHead(404).end(); return; }
  r.setHeader('content-type', type[path.extname(p)] || 'application/octet-stream'); r.end(fs.readFileSync(p));
});
await new Promise(res => server.listen(0, res)); const URL0 = `http://localhost:${server.address().port}/`;
// A small meeting service, so most tests do not depend on the public ones.
const broker = new WebSocketServer({ port: 0, handleProtocols: () => 'mqtt' }), subs = new Map();
broker.on('connection', ws => ws.on('message', d => {
  const skip = 1 + [...d.subarray(1)].findIndex(b => b < 128) + 1, type = d[0] >> 4, topic = o => d.subarray(o + 2, o + 2 + d.readUInt16BE(o)).toString();
  if (type === 1) ws.send(Buffer.from([0x20, 2, 0, 0])); else if (type === 8) { subs.set(ws, topic(skip + 2)); ws.send(Buffer.from([0x90, 3, 0, 1, 0])); }
  else if (type === 3) { for (const [s, t] of subs) if (t === topic(skip) && s.readyState === 1) { s.send(d.subarray(0, 5)); s.send(d.subarray(5)); } } // split on purpose
  else if (type === 12) ws.send(Buffer.from([0xd0, 0]));
}).on('close', () => subs.delete(ws)));
const LOCAL = [`ws://localhost:${broker.address().port}`];
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
fs.mkdirSync('shots', { recursive: true });
const errors = [];
async function person(name, url = URL0, points = LOCAL) {
  const c = await browser.newContext({ viewport: { width: 360, height: 740 }, permissions: ['microphone', 'camera'] });
  if (points) await c.addInitScript(m => { window.GAP_MEET = m; }, points);
  await c.addInitScript(n => { if (!localStorage.getItem('gap.name')) localStorage.setItem('gap.name', JSON.stringify(n)); }, name);
  const p = await c.newPage(); p.on('pageerror', e => errors.push(name + ': ' + e.message)); await p.goto(url); return p;
}
const at = (p, st, ms = 20000) => p.waitForFunction(s => call.st === s, st, { timeout: ms });
const shared = p => p.locator('#myLink').inputValue();
const link = s => s.match(/http\S+/)[0];
const heard = p => p.evaluate(async () => { let n = 0; (await call.pc.getStats()).forEach(r => { if (r.type === 'inbound-rtp' && r.kind === 'audio') n = r.packetsReceived; }); return n; });
async function dial(tag) {
  const a = await person('علی'); await a.click('#backup > summary'); await a.click('#linkBtn'); await at(a, 'link'); const ask = await shared(a);
  const b = await person('Sara', link(ask)); await at(b, 'in'); assert.ok(!b.url().includes('#'));
  assert.equal(await b.innerText('#peer'), 'علی'); if (tag) { await a.screenshot({ path: `shots/${tag}-caller.png` }); await b.screenshot({ path: `shots/${tag}-ring.png` }); }
  await b.click('#yes'); await at(b, 'wait'); return { a, b, ask, ans: await shared(b) };
}
const shut = (...p) => Promise.all(p.map(x => x.context().close()));

const sees = (p, name) => p.locator('#state', { hasText: name }).waitFor({ timeout: 30000 });
async function talk(a, b) { await Promise.all([at(a, 'live', 30000), at(b, 'live', 30000)]); await a.waitForTimeout(3000); assert.ok(await heard(a) > 5 && await heard(b) > 5, 'sound both ways'); }

const tests = {
  // The normal way: one link, opened once.
  async familyLink() {
    const a = await person('Ali'); await a.context().grantPermissions(['microphone', 'camera', 'clipboard-read', 'clipboard-write']);
    await a.click('#newCode'); await a.locator('#state', { hasText: 'کسی اینجا نیست' }).waitFor(); await a.click('#copyFamily'); await a.locator('#toast', { hasText: 'کپی شد' }).waitFor();
    const msg = await a.evaluate(() => navigator.clipboard.readText()); assert.equal(msg, await a.inputValue('#familyLink')); await a.screenshot({ path: 'shots/family.png' });
    const b = await person('Sara', link(msg)); assert.ok(!b.url().includes('#'));
    const c = await person('Reza', link(msg)); await Promise.all([sees(a, 'Sara'), sees(a, 'Reza'), sees(b, 'Ali'), sees(c, 'Ali')]);
    const t0 = Date.now(); await a.click('#callBtn'); await Promise.all([at(b, 'in'), at(c, 'in')]); await b.screenshot({ path: 'shots/family-ring.png' });
    await b.click('#yes'); await talk(a, b); console.log('connected after', Date.now() - t0, 'ms'); await at(c, 'idle');
    for (const p of [a, b]) await p.waitForFunction(() => !document.getElementById('rv').hidden && document.getElementById('rv').videoWidth > 0, null, { timeout: 20000 });
    // Moving to another network: both sides agree on new addresses and the sound goes on.
    const mark = p => p.evaluate(() => call.pc.remoteDescription.sdp.match(/ice-ufrag:(\S+)/)[1]), old = await mark(a); await b.evaluate(() => call.fix());
    await a.waitForFunction(o => call.pc.signalingState === 'stable' && !call.pc.remoteDescription.sdp.includes('ice-ufrag:' + o), old, { timeout: 15000 });
    await a.waitForTimeout(1000);
    const n0 = [await heard(a), await heard(b)]; await talk(a, b); assert.ok(await heard(a) > n0[0] + 3 && await heard(b) > n0[1] + 3, 'the same call goes on');
    // During the call: who is on it, who else is online, and the link again.
    await a.click('#info'); await a.locator('#people li', { hasText: 'Sara' }).filter({ hasText: 'در این تماس' }).waitFor(); await a.locator('#people li', { hasText: 'Reza' }).filter({ hasText: 'آنلاین' }).waitFor();
    assert.equal(await a.locator('#people li').count(), 3); assert.equal(await shared(a), msg); await a.screenshot({ path: 'shots/in-call-people.png' });
    await sees(c, 'Ali (در تماس)'); await a.click('#info'); assert.ok(await a.isHidden('#steps'));
    await b.click('#no'); await at(a, 'idle', 5000); await Promise.all([sees(a, 'Sara'), sees(b, 'Ali')]);
    await b.reload(); await sees(b, 'Ali'); await a.click('#callBtn'); await at(b, 'in'); await a.click('#no'); await at(b, 'idle'); // remembered, and cancelling works
    await c.close(); await a.waitForFunction(() => meet.online().length === 1, null, { timeout: 90000 });
    await a.click('#callBtn'); await at(b, 'in'); await b.click('#no'); await a.locator('#toast', { hasText: 'رد کرد' }).waitFor(); await at(a, 'idle');
    await Promise.all([a.click('#callBtn'), b.click('#callBtn')]); await talk(a, b); await shut(a, b, c); // both call at once
  },
  // The caller waits alone, copies the link again, and the call rings for whoever opens it.
  async waitAndResend() {
    const a = await person('Ali', URL0 + '#r=' + 'C'.repeat(21) + 'A'); await a.locator('#callBtn:enabled').waitFor({ timeout: 20000 }); await a.click('#callBtn'); await at(a, 'link');
    assert.ok(await a.isHidden('#paste')); const again = await shared(a); assert.match(again, /#r=C{21}A$/); await a.screenshot({ path: 'shots/waiting.png' });
    await a.waitForTimeout(50000); await at(a, 'link'); // longer than the old limit
    const b = await person('Sara', again); await at(b, 'in'); await b.click('#yes'); await talk(a, b); assert.ok(await a.isHidden('#steps')); await shut(a, b);
  },
  // A different link never meets, and a dropped meeting service comes back.
  async otherFamily() {
    const [a, b, c] = await Promise.all([person('Ali', URL0 + '#r=' + 'A'.repeat(22)), person('Sara', URL0 + '#r=' + 'A'.repeat(22)), person('X', URL0 + '#r=' + 'B'.repeat(21) + 'A')]);
    await Promise.all([sees(a, 'Sara'), sees(b, 'Ali')]); assert.equal(await c.evaluate(() => meet.online().length), 0);
    await a.evaluate(() => { meet.people = {}; meet.links.forEach(l => l.close()); }); await sees(a, 'Sara'); await shut(a, b, c);
  },
  // The real public services, because a private copy hid a problem before. One working service is enough.
  async publicServices() {
    const num = randomBytes(16).toString('base64url'), [a, b] = await Promise.all([person('Ali', URL0 + '#r=' + num, null), person('Sara', URL0 + '#r=' + num, null)]);
    await Promise.all([sees(a, 'Sara'), sees(b, 'Ali')]); console.log('public services ready:', await a.evaluate(() => MEET.map((u, i) => u + ' ' + !!meet.links[i]?.ready).join(', ')));
    await a.click('#callBtn'); await at(b, 'in'); await b.click('#yes'); await talk(a, b); await shut(a, b);
  },
  async call() {
    const { a, b, ask, ans } = await dial('call'); console.log('link length:', link(ask).length, 'reply length:', link(ans).length); assert.ok(link(ask).length < 700);
    assert.equal(await a.evaluate(() => document.documentElement.lang + document.documentElement.dir), 'fartl', 'Persian by default');
    await b.screenshot({ path: 'shots/call-reply.png' });
    await a.fill('#replyBox', ask); await at(a, 'link'); // the caller's own link is not a reply
    await a.fill('#replyBox', ans); await Promise.all([at(a, 'live'), at(b, 'live')]); assert.equal(await a.innerText('#peer'), 'Sara');
    await a.waitForTimeout(5000); assert.ok(await heard(a) > 10 && await heard(b) > 10, 'sound both ways');
    for (const q of [a, b]) { await q.waitForFunction(() => !document.getElementById('rv').hidden && document.getElementById('rv').videoWidth > 0, null, { timeout: 20000 }); }
    await b.waitForTimeout(12000); await b.screenshot({ path: 'shots/call-video.png' }); console.log('stats:', await b.innerText('#stats'));
    const rate = await b.evaluate(async () => { const f = async () => { let n = 0; (await call.pc.getStats()).forEach(r => { if (r.type === 'transport') n += r.bytesSent; }); return n; }; const x = await f(); await new Promise(r => setTimeout(r, 6000)); return (await f() - x) * 8 / 6000; });
    console.log('sending with video:', Math.round(rate), 'kbps'); assert.ok(rate > 10 && rate < 250, 'low bandwidth');
    // Pretend the link got bad: the picture gives way and sound uses less, then both recover.
    const stop = await a.evaluate(async () => {
      const real = call.pc.getStats.bind(call.pc); call.pc.getStats = async () => new Map([[1, { type: 'remote-inbound-rtp', kind: 'audio', fractionLost: .4, roundTripTime: 2 }]]);
      for (let i = 0; i < 6; i++) await call.measure(); call.pc.getStats = real; return [call.level, call.sender('video').getParameters().encodings[0].active, call.sender('audio').getParameters().encodings[0].maxBitrate];
    });
    assert.deepEqual(stop, [3, false, 12000]); await b.waitForFunction(() => document.getElementById('rv').hidden);
    const n0 = await heard(b); await b.waitForTimeout(3000); assert.ok(await heard(b) > n0 + 5, 'sound goes on without picture');
    await a.evaluate(async () => { for (let i = 0; i < 50 && call.level > 2; i++) { call.good = call.need; await call.measure(); } }); await b.waitForFunction(() => !document.getElementById('rv').hidden);
    await b.click('#no'); await at(a, 'idle', 4000); await at(b, 'idle'); await shut(a, b);
  },
  // People are slow: the reply arrives well after the browser has given up its first tries.
  async slowReply() {
    const { a, b, ans } = await dial(); await b.waitForTimeout(75000); console.log('callee before the late reply:', await b.evaluate(() => call.pc.connectionState)); await at(b, 'wait');
    await a.fill('#replyBox', ans); await Promise.all([at(a, 'live', 30000), at(b, 'live', 30000)]); await a.waitForTimeout(3000); assert.ok(await heard(a) > 5 && await heard(b) > 5); await shut(a, b);
  },
  // Voice only on one side, and the copied reply is picked up when the caller returns to the page.
  async voiceAndAutoPaste() {
    const a = await person('Ali'); await a.context().grantPermissions(['microphone', 'camera', 'clipboard-read', 'clipboard-write']);
    await a.click('#backup > summary'); await a.click('#linkBtn'); await at(a, 'link'); const b = await person('Sara', link(await shared(a))); await at(b, 'in');
    await b.click('#cam'); await b.click('#yes'); await at(b, 'wait'); const ans = await shared(b);
    await a.bringToFront(); await a.evaluate(async s => { await navigator.clipboard.writeText(s); dispatchEvent(new Event('focus')); }, ans);
    await Promise.all([at(a, 'live'), at(b, 'live')]); await b.waitForFunction(() => !document.getElementById('rv').hidden, null, { timeout: 10000 });
    assert.equal(await b.evaluate(() => !!call.video), false); assert.ok(await a.isHidden('#rv'));
    await b.click('#no'); await at(b, 'idle'); assert.equal(await b.evaluate(() => call.want), true, 'the next call is a video call again'); await shut(a, b);
  },
  // Tapping the reply opens a second page that passes it to the waiting one.
  async tapReply() {
    const { a, b, ans } = await dial(); const second = await a.context().newPage(); await second.goto(link(ans));
    await second.locator('#intro', { hasText: 'پاسخ رسید' }).waitFor({ timeout: 10000 }); await Promise.all([at(a, 'live'), at(b, 'live')]); await shut(a, b);
  },
  async mistakes() {
    const [x, y] = await Promise.all([dial(), dial()]); await x.a.fill('#replyBox', y.ans); await x.a.locator('#toast', { hasText: 'برای این تماس نیست' }).waitFor(); await at(x.a, 'link');
    await x.a.fill('#replyBox', x.ans.slice(0, -40)); await x.a.locator('#toast', { hasText: 'کامل' }).waitFor(); await at(x.a, 'link');
    const p = await person('Reza', link(x.ans)); await p.locator('#intro', { hasText: 'منتظر پاسخ نیست' }).waitFor({ timeout: 10000 });
    await p.goto(URL0 + '#c=abc'); await p.locator('#toast', { hasText: 'درست نیست' }).waitFor(); await at(p, 'idle');
    await p.goto(link(y.ask)); await at(p, 'in'); await p.click('#no'); await at(p, 'idle'); await shut(x.a, x.b, y.a, y.b, p);
  },
  async testPage() {
    const p = await person('T', URL0 + 'test.html', null); await p.click('#start'); await p.waitForFunction(() => state === 'done', null, { timeout: 100000 });
    console.log(await p.evaluate(() => report())); assert.equal(await p.evaluate(() => results.mic.s + results.down.s), 'okok'); await p.screenshot({ path: 'shots/test.png' }); await shut(p);
  }
};
try {
  const names = Object.keys(tests), r = await Promise.allSettled(names.map(n => tests[n]()));
  r.forEach((x, i) => x.status === 'fulfilled' ? console.log('PASS', names[i]) : console.error('FAIL', names[i], x.reason));
  if (r.some(x => x.status === 'rejected')) { let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `shots/fail-${i++}.png` }).catch(() => {}); process.exitCode = 1; }
  if (errors.length) { console.error('Page errors:', errors); process.exitCode = 1; }
} finally { await browser.close(); server.close(); broker.close(); }
