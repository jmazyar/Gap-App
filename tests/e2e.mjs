// Runs on GitHub only: real browsers call each other by opening a family link, as people would.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { WebSocketServer } from 'ws';
import { verifyEvent, getPublicKey } from 'nostr-tools/pure';
import assert from 'node:assert/strict';

const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const served = [];
const answer = (q, r) => {
  let f = new URL(q.url, 'http://x').pathname; if (f === '/') f = '/index.html';
  const p = path.join('_site', f); if (!fs.existsSync(p)) { r.writeHead(404).end(); return; }
  // Like GitHub: compressed, kept for 10 minutes, and only confirmed when unchanged.
  const body = gzipSync(fs.readFileSync(p)), etag = '"' + createHash('md5').update(body).digest('hex') + '"', same = q.headers['if-none-match'] === etag;
  if (q.socket.localPort === slow.address().port) served.push([f, same || q.method === 'HEAD' ? 0 : body.length]); // HEAD: the app only reads the clock
  r.writeHead(same ? 304 : 200, { 'content-type': type[path.extname(p)] || 'application/octet-stream', 'content-encoding': 'gzip', 'cache-control': 'max-age=600', etag }).end(same ? undefined : body);
};
const server = http.createServer(answer), slow = http.createServer(answer); // the second one counts what a first visit downloads
await new Promise(res => slow.listen(0, res));
await new Promise(res => server.listen(0, res)); const URL0 = `http://localhost:${server.address().port}/`;
// A small meeting service, so most tests do not depend on the public ones.
function meeting() {
const broker = new WebSocketServer({ port: 0, handleProtocols: () => 'mqtt' }), subs = new Map();
broker.on('connection', ws => ws.on('message', d => {
  const skip = 1 + [...d.subarray(1)].findIndex(b => b < 128) + 1, type = d[0] >> 4, topic = o => d.subarray(o + 2, o + 2 + d.readUInt16BE(o)).toString();
  if (type === 1) ws.send(Buffer.from([0x20, 2, 0, 0])); else if (type === 8) { subs.set(ws, topic(skip + 2)); ws.send(Buffer.from([0x90, 3, 0, 1, 0])); }
  else if (type === 3) { for (const [s, t] of subs) if (t === topic(skip) && s.readyState === 1) { s.send(d.subarray(0, 5)); s.send(d.subarray(5)); } } // split on purpose
  else if (type === 12) ws.send(Buffer.from([0xd0, 0]));
}).on('close', () => subs.delete(ws)));
return broker;
}
const broker = meeting(), spare = meeting(), at_ = b => `ws://localhost:${b.address().port}`;
// A small message store that checks signatures like the real ones.
function shelf() {
  const s = new WebSocketServer({ port: 0 }), events = new Map(), subs = new Map(), it = { url: `ws://localhost:${s.address().port}`, events, tries: 0, close: () => s.close() };
  s.on('connection', ws => ws.on('message', d => {
    const [t, a, f] = JSON.parse(d), say = o => ws.send(JSON.stringify(o));
    if (t === 'REQ') { subs.set(ws, f); const hits = [...events.values()].filter(e => f.authors.includes(e.pubkey) && e.created_at >= (f.since || 0)); hits.forEach(e => say(['EVENT', a, e])); say(['EOSE', a]); }
    else if (t === 'EVENT') {
      it.tries++; if (it.refuse) return say(['OK', a.id, false, 'invalid: created_at too early']);
      if (!verifyEvent(a)) return say(['OK', a.id, false, 'invalid: signature']);
      const k = a.pubkey + a.tags.find(x => x[0] === 'd')[1], old = events.get(k); if (!old || old.created_at < a.created_at) { events.set(k, a); for (const [c, f] of subs) if (c.readyState === 1 && f.authors.includes(a.pubkey)) c.send(JSON.stringify(['EVENT', 'b', a])); }
      say(['OK', a.id, true, '']);
    }
  }).on('close', () => subs.delete(ws)));
  return it;
}
const shelves = [shelf(), shelf()];
const LOCAL = [`ws://localhost:${broker.address().port}`];
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
fs.mkdirSync('shots', { recursive: true });
const errors = [];
async function person(name, url = URL0, points = LOCAL, stores = shelves) {
  const c = await browser.newContext({ viewport: { width: 360, height: 740 }, timezoneId: 'UTC', permissions: ['microphone', 'camera'] });
  if (points) await c.addInitScript(([m, b]) => { window.GAP_MEET = m; window.GAP_BOARD = b; }, [points, stores.map(s => s.url)]);
  await c.addInitScript(n => { if (!localStorage.getItem('gap.name')) localStorage.setItem('gap.name', JSON.stringify(n)); }, name);
  const p = await c.newPage(); p.on('pageerror', e => errors.push(name + ': ' + e.message)); await p.goto(url); return p;
}
const at = (p, st, ms = 20000) => p.waitForFunction(s => call.st === s, st, { timeout: ms });
const shared = p => p.locator('#myLink').inputValue();
const link = s => s.match(/http\S+/)[0];
const heard = p => p.evaluate(async () => { let n = 0; (await call.pc.getStats()).forEach(r => { if (r.type === 'inbound-rtp' && r.kind === 'audio') n = r.packetsReceived; }); return n; });
// Two people on one new family link; the second one's phone is ringing.
async function dial(tag) {
  const url = URL0 + '#r=' + randomBytes(16).toString('base64url'), [a, b] = await Promise.all([person('علی', url), person('Sara', url)]); await sees(a, 'Sara');
  await a.click('#callBtn'); await at(b, 'in'); assert.equal(await b.innerText('#peer'), 'علی');
  if (tag) { await a.screenshot({ path: `shots/${tag}-caller.png` }); await b.screenshot({ path: `shots/${tag}-ring.png` }); } return { a, b };
}
const shut = (...p) => Promise.all(p.map(x => x.context().close()));

const sees = (p, name) => p.locator('#state', { hasText: name }).waitFor({ timeout: 30000 });
async function talk(a, b) { await Promise.all([at(a, 'live', 30000), at(b, 'live', 30000)]); await a.waitForTimeout(3000); assert.ok(await heard(a) > 5 && await heard(b) > 5, 'sound both ways'); }

// Shows the reason on the run's summary page, not only in the log.
const note = s => console.log('::error title=Test failed::' + String(s).replace(/\x1b\[\d+m/g, '').slice(0, 1500).replace(/%/g, '%25').replace(/\r?\n/g, '%0A'));

const tests = {
  // The normal way: one link, opened once.
  async familyLink() {
    const a = await person('Ali'); await a.context().grantPermissions(['microphone', 'camera', 'clipboard-read', 'clipboard-write']);
    await a.click('#newCode'); await a.locator('#state', { hasText: 'کسی اینجا نیست' }).waitFor(); await a.click('#linkBox > summary'); await a.click('#copyFamily'); await a.locator('#toast', { hasText: 'کپی شد' }).waitFor();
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
    const again = await shared(a); assert.match(again, /#r=C{21}A$/); await a.screenshot({ path: 'shots/waiting.png' });
    await a.waitForTimeout(50000); await at(a, 'link'); // longer than the old limit
    const b = await person('Sara', again); await at(b, 'in'); await b.click('#yes'); await talk(a, b); assert.ok(await a.isHidden('#steps')); await shut(a, b);
  },
  // Leaving messages for people who are never online at the same time.
  async messageBoard() {
    const url = URL0 + '#r=' + 'E'.repeat(21) + 'A', line = (p, s) => p.locator('#msgs li', { hasText: s }), leave = async (p, s) => { await p.fill('#text', s); await p.click('#write button'); };
    const ours = s => [...s.events.values()].filter(e => e.pubkey === pub); let pub;
    let a = await person('Ali', url); await a.waitForFunction(() => board.pub); await leave(a, 'سلام, dinner at 8?'); await line(a, 'dinner at 8').filter({ hasText: 'ارسال شد' }).waitFor({ timeout: 20000 }); pub = await a.evaluate(() => board.pub);
    await a.waitForFunction(() => board.list()[0].on.length === 2); assert.ok(shelves.every(s => ours(s).length === 1 && !/dinner|Ali/.test(JSON.stringify(ours(s))))); await shut(a);
    shelves[0].events.clear(); // one store loses everything
    let b = await person('Sara', url); await line(b, 'dinner at 8').filter({ hasText: 'تازه' }).waitFor({ timeout: 45000 }); // the first store has nothing, so the others are asked
    const ts = await b.evaluate(() => board.list()[0].m.ts), clock = plus => new Date((ts + plus) * 1000).toISOString().slice(11, 16).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]), shows = async (plus, why) => assert.ok((await line(b, 'dinner at 8').innerText()).includes(clock(plus)), why);
    const western = async () => /ژان|فور|مارس|آور|مه(?!ر)|ژوئ|جول|اوت|سپت|اکت|نوام|دسام/.test(await line(b, 'dinner at 8').locator('small').innerText()); // month names
    await shows(12600, 'Iran time first'); assert.equal(await western(), false, 'Persian calendar'); assert.equal(await b.locator('#zone option').count(), 3); for (const z of ['Europe/Berlin', 'Asia/Shanghai']) { await b.selectOption('#zone', z); assert.equal(await western(), true, 'Gregorian calendar ' + z); } await shows(28800, 'the chosen time'); await b.screenshot({ path: 'shots/board.png' });
    for (let i = 0; i < 50 && ours(shelves[0]).length < 1; i++) await b.waitForTimeout(200); assert.equal(ours(shelves[0]).length, 1, 'a phone refills the store');
    await leave(b, 'yes please'); await line(b, 'yes please').filter({ hasText: 'ارسال شد' }).waitFor(); await b.reload(); await line(b, 'yes please').waitFor(); await shows(28800, 'the choice is remembered'); assert.equal(await b.locator('#msgs li.new').count(), 0, 'seen once, no longer new');
    // Written without internet, sent later; the history stays readable meanwhile.
    await b.waitForFunction(() => navigator.serviceWorker.controller); await b.context().setOffline(true); await b.reload(); await line(b, 'dinner at 8').waitFor(); await b.waitForFunction(() => board.pub); await b.evaluate(() => board.pause()); await leave(b, 'from the train'); await line(b, 'from the train').filter({ hasText: 'در انتظار' }).waitFor();
    await b.context().setOffline(false); await b.reload(); await line(b, 'from the train').filter({ hasText: 'ارسال شد' }).waitFor({ timeout: 20000 });
    // Anyone can delete for everyone, and it does not come back from a phone that still had it.
    const c = await person('Reza', url); await line(c, 'yes please').waitFor({ timeout: 20000 }); c.on('dialog', d => d.accept()); await line(c, 'dinner at 8').locator('button').click(); await line(c, 'dinner at 8').waitFor({ state: 'detached' });
    await line(b, 'dinner at 8').waitFor({ state: 'detached', timeout: 10000 }); await shut(b, c);
    a = await person('Ali', url); await line(a, 'from the train').waitFor({ timeout: 20000 }); assert.equal(await line(a, 'dinner').count(), 0); assert.equal(await line(a, 'yes please').count(), 1);
    await a.locator('#callBtn:enabled').waitFor(); await a.click('#callBtn'); await at(a, 'link'); await a.waitForTimeout(11000); await a.click('#no'); await line(a, 'تماس تصویری بی‌پاسخ').waitFor(); await shut(a);
  },
  // A store that refuses a message is not asked again, not even at the weekly full check.
  async refusedOnce() {
    const good = shelf(), strict = shelf(); strict.refuse = true; const a = await person('Ali', URL0 + '#r=' + 'K'.repeat(21) + 'A', LOCAL, [good, strict]), ready = () => a.waitForFunction(() => Object.values(board.links).filter(l => l.ready).length === 2, null, { timeout: 45000 });
    await ready(); await a.fill('#text', 'kept by one'); await a.click('#write button'); await a.locator('#msgs li', { hasText: 'ارسال شد' }).waitFor({ timeout: 20000 }); await a.waitForFunction(() => board.list()[0].no?.length === 1);
    await a.evaluate(() => { const s = store.get('board'); s.sync = {}; store.set('board', s); }); await a.reload(); await ready(); await a.waitForTimeout(2000);
    assert.equal(strict.tries, 1); assert.equal(good.events.size, 1); await shut(a); good.close(); strict.close();
  },
  // Two connections are enough normally. When somebody cannot reach the first services, the others take over, for calls and for messages.
  async emergency() {
    const url = URL0 + '#r=' + 'L'.repeat(21) + 'A', two = [at_(broker), at_(spare)], dead = 'ws://localhost:47999', stores = [shelf(), shelf()], count = p => p.evaluate(() => [Object.values(meet.links).length, Object.keys(board.links).length]);
    const [a, c] = await Promise.all([person('Ali', url, two, stores), person('Sara', url, two, stores)]); await Promise.all([sees(a, 'Sara'), sees(c, 'Ali')]); await a.waitForTimeout(10000); assert.deepEqual(await count(a), [1, 1], 'two connections');
    const b = await person('Reza', url, [dead, at_(spare)], [{ url: dead }, stores[1]]); await b.locator('#callBtn:enabled').waitFor({ timeout: 20000 });
    await a.click('#callBtn'); await at(b, 'in'); await b.click('#yes'); await talk(a, b); assert.equal((await count(a))[1], 0, 'no messages during a call'); await a.waitForTimeout(3000);
    await b.click('#no'); await at(a, 'idle', 5000); await a.waitForFunction(() => Object.keys(board.links).length > 0); await a.waitForFunction(() => store.get('via') === 1, null, { timeout: 15000 }); // remembered
    await a.reload(); await sees(a, 'Reza'); await b.click('#callBtn'); await at(a, 'in'); await a.click('#no'); await b.waitForTimeout(1000); if (await b.isVisible('#no')) await b.click('#no'); // and the other way round
    await b.waitForFunction(() => Object.values(board.links).some(l => l.ready), null, { timeout: 20000 }); await b.fill('#text', 'from far away'); await b.click('#write button'); await b.locator('#msgs li', { hasText: 'from far away' }).filter({ hasText: 'ارسال شد' }).waitFor({ timeout: 20000 });
    const d = await person('Mina', url, two, stores); await d.locator('#msgs li', { hasText: 'from far away' }).waitFor({ timeout: 45000 }); await shut(a, b, c, d); stores.forEach(s => s.close());
  },
  // First page: join with a link. Inside: call and messages. Switching links and back.
  async firstPage() {
    const probe = await person('', URL0); assert.equal(await probe.evaluate(() => { const all = document.body.cloneNode(true); all.querySelectorAll('script').forEach(x => x.remove()); return Object.values(T).concat(document.title, all.textContent, [...all.querySelectorAll('[placeholder],[aria-label]')].flatMap(x => [x.placeholder || '', x.getAttribute('aria-label') || ''])).filter(x => /[a-z]/i.test(x)).join(); }), '', 'Persian only'); assert.ok(await probe.isHidden('#intro')); await shut(probe);
    const old = URL0 + '#r=' + 'F'.repeat(21) + 'A', a = await person('Ali'), b = await person('Sara', old); await a.screenshot({ path: 'shots/first-page.png' });
    assert.ok(await a.isVisible('#useInput') && await a.isHidden('#callBtn') && await a.isHidden('#text') && await a.isHidden('#mine'));
    const join = async s => { await a.fill('#useInput', s); await a.click('#useForm button'); }, using = () => a.inputValue('#familyLink');
    await join('hello'); await a.locator('#toast', { hasText: 'لینک گروه نیست' }).waitFor(); await join('our link: ' + old + ' '); await sees(a, 'Sara');
    assert.ok(await a.isHidden('#useInput') && await a.isVisible('#callBtn') && await a.isVisible('#text')); await a.screenshot({ path: 'shots/inside.png' });
    await a.waitForFunction(() => board.pub); await a.fill('#text', 'in the old family'); await a.click('#write button'); await a.locator('#msgs li', { hasText: 'ارسال شد' }).waitFor({ timeout: 20000 });
    await a.click('#changeCode'); await a.click('#newCode'); const fresh = await using(); assert.notEqual(fresh, old); await a.locator('#msgs li', { hasText: 'هنوز پیامی نیست' }).waitFor({ timeout: 10000 });
    await a.click('#changeCode'); await join(old); await sees(a, 'Sara'); await a.locator('#msgs li', { hasText: 'in the old family' }).waitFor({ timeout: 20000 });
    await a.click('#changeCode'); assert.equal(await a.locator('#list button').count(), 2); await a.screenshot({ path: 'shots/my-families.png' }); await a.locator('#list button').nth(1).click(); assert.equal(await using(), fresh);
    await a.click('#changeCode'); await a.locator('#list button', { hasText: 'Sara' }).click(); assert.equal(await using(), old); await a.locator('#msgs li', { hasText: 'in the old family' }).waitFor({ timeout: 20000 }); await a.reload(); await sees(a, 'Sara'); // remembered: no first page
    // Somebody new who opens the link is inside at once; the name is asked for with the first message only.
    const c = await person('', old); await c.locator('#callBtn:enabled').waitFor({ timeout: 20000 }); assert.ok(await c.isHidden('#join') && await c.isVisible('#text') && await c.isVisible('#name')); await sees(b, 'عضو گروه'); await c.screenshot({ path: 'shots/newcomer.png' });
    await c.waitForFunction(() => board.pub); await c.fill('#text', 'first words'); await c.click('#write button'); await c.locator('#toast', { hasText: 'نام خود را' }).waitFor(); assert.equal(await c.inputValue('#text'), 'first words');
    await c.fill('#name', 'Reza'); await c.press('#name', 'Enter'); await b.locator('#msgs li', { hasText: 'first words' }).filter({ hasText: 'Reza' }).waitFor({ timeout: 20000 }); await sees(b, 'Reza');
    await c.click('#text'); assert.ok(await c.isHidden('#name')); await c.click('#linkBox > summary'); assert.equal(await c.inputValue('#name'), 'Reza');
    // A link to another family also leads straight there, and the earlier one can be opened again.
    const other = URL0 + '#r=' + 'G'.repeat(21) + 'A'; await c.goto(other); await c.waitForFunction(x => document.getElementById('familyLink').value === x, other); await c.click('#changeCode'); await c.locator('#list button').nth(1).click(); assert.equal(await c.inputValue('#familyLink'), old); await shut(a, b, c);
  },
  // A first visit on a very slow line, and a second one without any internet.
  async slowLine() {
    const c = await browser.newContext({ viewport: { width: 360, height: 740 } }); await c.addInitScript(([m, b]) => { window.GAP_MEET = m; window.GAP_BOARD = b; }, [LOCAL, shelves.map(s => s.url)]);
    const p = await c.newPage(), net = await c.newCDPSession(p); await net.send('Network.enable'); await net.send('Network.emulateNetworkConditions', { offline: false, latency: 600, downloadThroughput: 50000 / 8, uploadThroughput: 50000 / 8 });
    const t0 = Date.now(); await p.goto(`http://localhost:${slow.address().port}/#r=` + 'J'.repeat(21) + 'A', { waitUntil: 'commit' }); await p.locator('#callBtn').waitFor(); const visible = Date.now() - t0; await p.waitForFunction(() => !document.getElementById('home').inert); const ms = Date.now() - t0;
    await p.waitForFunction(() => navigator.serviceWorker.controller); const total = served.reduce((n, x) => n + x[1], 0); console.log('first page at 50 kbps after', ms, 'ms; everything:', total, 'bytes', JSON.stringify(served));
    const seen = Math.round(await p.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0].startTime)), size = served.find(x => x[0] === '/index.html')[1];
    console.log(`::notice title=Slow line::page ${size} bytes, everything ${total} bytes; at 50 kbps something is visible after ${seen} ms, the call button after ${visible} ms, usable after ${ms} ms`);
    assert.ok(ms < 8000, 'usable after ' + ms + ' ms'); assert.equal(served.filter(x => x[0] === '/index.html' && x[1]).length, 1, 'the page is downloaded once only ' + JSON.stringify(served)); assert.ok(total < 22000, 'total ' + total);
    await net.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); await c.setOffline(true); await p.reload(); await p.locator('#callBtn').waitFor(); await c.close();
  },
  // The same through the real public stores: one person leaves, the other comes later.
  async publicStores() {
    const url = URL0 + '#r=' + randomBytes(16).toString('base64url'), a = await person('Ali', url, null); await a.waitForFunction(() => board.pub); await a.fill('#text', 'kept for later'); await a.click('#write button');
    await a.locator('#msgs li', { hasText: 'ارسال شد' }).waitFor({ timeout: 40000 }); await a.waitForTimeout(3000); assert.equal(await a.evaluate(() => Object.keys(board.links).length), 4, 'a message goes to all stores'); console.log('public stores that kept it:', await a.evaluate(() => board.list()[0].on.join(', '))); await shut(a);
    const b = await person('Sara', url, null); await b.locator('#msgs li', { hasText: 'kept for later' }).waitFor({ timeout: 40000 }); b.on('dialog', d => d.accept()); await b.locator('#msgs li button').click(); await b.waitForTimeout(3000); await shut(b);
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
    const { a, b } = await dial('call'); await b.click('#yes'); await Promise.all([at(a, 'live', 30000), at(b, 'live', 30000)]); assert.equal(await a.innerText('#peer'), 'Sara');
    assert.equal(await a.innerText('#callBtn'), 'تماس تصویری');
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
  // Voice only on one side; the next call is a video call again.
  async voiceOnly() {
    const { a, b } = await dial(); await b.click('#cam'); await b.click('#yes'); await talk(a, b); await b.waitForFunction(() => !document.getElementById('rv').hidden, null, { timeout: 10000 });
    assert.equal(await b.evaluate(() => !!call.video), false); assert.ok(await a.isHidden('#rv'));
    await b.click('#no'); await at(b, 'idle'); assert.equal(await b.evaluate(() => call.want), true, 'the next call is a video call again'); await shut(a, b);
  },
  async mistakes() {
    const p = await person('Reza', URL0 + '#r=abc'); await p.locator('#toast', { hasText: 'درست نیست' }).waitFor(); assert.ok(await p.isVisible('#useInput')); assert.equal(await p.evaluate(() => code.unpack('abc')), null);
    assert.deepEqual(await p.evaluate(() => { const make = u => b64u(bytes(JSON.stringify([1, 'abcdefgh', 'علی', u, 'p'.repeat(24), b64u(new Uint8Array(32)), 111, 96, 3, 4, [['10.0.0.1', 5000, 0]]]))); return [code.unpack(make('user'))?.name, code.unpack(make('a\r\na=evil'))]; }), ['علی', null], 'no added lines');
    // The signature arithmetic agrees with a well-known library.
    for (const k of [1n, 2n, 3n, 2n ** 255n, ...Array.from({ length: 20 }, () => BigInt('0x' + randomBytes(31).toString('hex')) + 1n)]) assert.equal(await p.evaluate(k => sig.hex(sig.raw(sig.mul(BigInt(k))[0])), String(k)), getPublicKey(Uint8Array.from(Buffer.from(k.toString(16).padStart(64, '0'), 'hex'))));
    // A browser that keeps nothing still opens the family.
    await p.context().addInitScript(() => { if (location.search === '?none') Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }); });
    await p.goto(URL0 + '?none#r=' + 'H'.repeat(21) + 'A'); await p.locator('#callBtn:enabled').waitFor({ timeout: 20000 }); await p.waitForFunction(() => board.pub);
    // A browser that cannot make calls still shows the messages.
    await p.context().addInitScript(() => { delete window.RTCPeerConnection; }); await p.goto(URL0 + '?x#r=' + 'H'.repeat(21) + 'A'); await p.waitForFunction(() => !self.RTCPeerConnection && board.pub);
    await p.fill('#text', 'no calls here'); await p.click('#write button'); await p.locator('#msgs li', { hasText: 'no calls here' }).filter({ hasText: 'ارسال شد' }).waitFor({ timeout: 20000 }); assert.ok(await p.isDisabled('#callBtn')); await shut(p);
  },
  async testPage() {
    const p = await person('T', URL0 + 'test.html', null); await p.click('#start'); await p.waitForFunction(() => state === 'done', null, { timeout: 160000 });
    console.log(await p.evaluate(() => report())); assert.equal(await p.evaluate(() => results.mic.s + results.down.s), 'okok'); await p.screenshot({ path: 'shots/test.png' }); await shut(p);
  }
};
try {
  const names = Object.keys(tests), r = [], left = names.map((n, i) => [n, i]);
  // Five at a time: more calls at once would only test how busy the machine is.
  await Promise.all(Array.from({ length: 5 }, async () => { for (let x; (x = left.shift());) { const t0 = Date.now(); r[x[1]] = await tests[x[0]]().then(() => ({ status: 'fulfilled' }), reason => ({ status: 'rejected', reason })); console.log(x[0], r[x[1]].status, Math.round((Date.now() - t0) / 1000) + ' s'); } }));
  r.forEach((x, i) => {
    if (x.status === 'fulfilled') { console.log('PASS', names[i]); return; }
    console.error('FAIL', names[i], x.reason); note(names[i] + ': ' + (x.reason?.stack || x.reason));
  });
  if (r.some(x => x.status === 'rejected')) { let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `shots/fail-${i++}.png` }).catch(() => {}); process.exitCode = 1; }
  if (errors.length) { console.error('Page errors:', errors); note('Page errors: ' + errors.join(' | ')); process.exitCode = 1; }
} finally { await browser.close(); server.close(); slow.close(); broker.close(); spare.close(); shelves.forEach(s => s.close()); }
