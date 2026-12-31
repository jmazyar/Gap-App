// Runs on GitHub only. Browsers use the app against a small stand-in for GitHub's issue comments API.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const TOKEN = 'test-key';
function fakeGitHub() {
  let id = 100, issues = 0, version = 0; const comments = new Map(), log = [];
  const s = http.createServer(async (q, r) => {
    r.setHeader('access-control-allow-origin', '*');
    if (q.method === 'OPTIONS') { r.setHeader('access-control-allow-headers', 'authorization, content-type, if-none-match'); r.setHeader('access-control-allow-methods', 'GET, POST, PATCH, DELETE'); r.setHeader('access-control-max-age', '600'); r.writeHead(204).end(); return; }
    r.setHeader('access-control-expose-headers', 'ETag');
    let raw = ''; for await (const c of q) raw += c;
    const u = new URL(q.url, 'http://x'), send = (code, o) => { r.writeHead(code, { 'content-type': 'application/json' }); r.end(o === undefined ? undefined : JSON.stringify(o)); };
    if (u.pathname === '/') return send(200, {});
    if (q.headers.authorization !== 'Bearer ' + TOKEN) return send(401, { message: 'Bad credentials' });
    log.push(q.method); const m = u.pathname.match(/^\/repos\/(o\/(?:box|open))(.*)$/), now = new Date().toISOString().replace(/\.\d+/, '');
    if (!m) return send(404, {});
    if (!m[2]) return send(200, { private: m[1] === 'o/box' });
    if (q.method === 'POST' && m[2] === '/issues') return send(201, { number: ++issues });
    let x;
    if ((x = m[2].match(/^\/issues\/comments\/(\d+)$/))) {
      const c = comments.get(+x[1]); if (!c) return send(404, {}); version++;
      if (q.method === 'DELETE') { comments.delete(c.id); return send(204); }
      c.body = JSON.parse(raw).body; c.updated_at = now; return send(200, c);
    }
    if ((x = m[2].match(/^\/issues\/(\d+)\/comments$/))) {
      if (q.method === 'POST') { version++; const c = { id: ++id, issue: +x[1], body: JSON.parse(raw).body, created_at: now, updated_at: now }; comments.set(c.id, c); return send(201, c); }
      const tag = `"${version}"`; r.setHeader('etag', tag); if (q.headers['if-none-match'] === tag) { r.writeHead(304).end(); return; }
      const since = u.searchParams.get('since') || '', page = +u.searchParams.get('page') || 1;
      return send(200, [...comments.values()].filter(c => c.issue === +x[1] && c.updated_at >= since).slice((page - 1) * 100, page * 100));
    }
    send(404, {});
  });
  return new Promise(res => s.listen(0, () => res({ api: `http://localhost:${s.address().port}`, comments, log, close: () => s.close() })));
}
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const serve = cfg => new Promise(res => {
  const s = http.createServer((q, r) => {
    let f = new URL(q.url, 'http://x').pathname; if (f === '/') f = '/index.html';
    if (f === '/config.js') { r.setHeader('content-type', 'text/javascript'); r.end('self.GAP=' + JSON.stringify(cfg)); return; }
    const p = path.join('_site', f); if (!fs.existsSync(p)) { r.writeHead(404).end(); return; }
    r.setHeader('content-type', type[path.extname(p)] || 'application/octet-stream'); r.end(fs.readFileSync(p));
  }).listen(0, () => res({ url: `http://localhost:${s.address().port}/`, close: () => s.close() }));
});
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
fs.mkdirSync('shots', { recursive: true });
const errors = [];
async function page() {
  const c = await browser.newContext({ viewport: { width: 360, height: 740 }, permissions: ['microphone', 'camera'] }), p = await c.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept()); return p;
}
async function owner(site, name) {
  const p = await page(); await p.goto(site.url);
  assert.equal(await p.evaluate(() => document.documentElement.lang + document.documentElement.dir), 'fartl', 'Persian by default');
  await p.fill('#name', name); await p.click('#setupBtn'); await p.fill('#token', TOKEN);
  await p.fill('#repo', 'o/open'); await p.click('#create'); await p.locator('#toast', { hasText: 'عمومی' }).waitFor(); // public repositories are refused
  await p.fill('#repo', 'o/box'); await p.click('#create'); await ready(p); return p;
}
const ready = p => p.waitForFunction(() => net.ok, null, { timeout: 20000 });
const invite = p => p.evaluate(() => location.origin + location.pathname + '#g=' + group.pack(g));
async function guest(link, name) { const p = await page(); await p.goto(link); await p.fill('#name', name); await p.click('#go'); await ready(p); assert.ok(!p.url().includes('#')); return p; }
const say = async (p, s) => { await p.fill('#text', s); await p.click('#send'); };
const line = (p, s) => p.locator('#msgs li', { hasText: s });
const sees = (p, s) => line(p, s).first().waitFor({ timeout: 20000 });

async function board() {
  const gh = await fakeGitHub(), site = await serve({ api: gh.api, keepRead: 0, keepMax: 30 });
  const a = await owner(site, 'Ali'), link = await invite(a);
  await say(a, 'سلام از علی'); await line(a, 'ارسال شد').waitFor();
  assert.ok([...gh.comments.values()].every(c => !/سلام|"name"/.test(c.body)), 'GitHub sees no plain text');
  const b = await guest(link, 'Sara'); await sees(b, 'سلام از علی'); await line(a, 'خوانده شد').waitFor({ timeout: 20000 });
  // Both write at the same moment; nothing is lost or doubled.
  await Promise.all([say(a, 'one'), say(b, 'two')]); await Promise.all([sees(a, 'two'), sees(b, 'one')]); await b.waitForTimeout(5000);
  for (const p of [a, b]) for (const s of ['one', 'two']) assert.equal(await line(p, s).count(), 1);
  await a.click('#menuBtn'); await a.locator('#members li', { hasText: 'Sara' }).waitFor(); await a.screenshot({ path: 'shots/menu.png' }); await a.click('#close');
  await a.screenshot({ path: 'shots/board.png' });
  // A third person has not read anything yet, so nothing may be deleted. After reading, messages go.
  await b.goto('about:blank'); const c = await guest(link, 'Reza'); await sees(c, 'one'); await c.waitForTimeout(3000);
  await c.reload(); await c.waitForFunction(() => net.ok && !net.msgs.length, null, { timeout: 20000 });
  await a.reload(); await a.waitForFunction(() => net.ok && !net.msgs.length, null, { timeout: 20000 });
  assert.equal([...gh.comments.values()].filter(x => x.issue === 2).length, 0, 'deleted from GitHub');
  // Unread message survives while its reader is away.
  await say(a, 'for Sara'); await sees(c, 'for Sara'); await c.waitForTimeout(3000); await a.reload(); await ready(a); await a.waitForTimeout(1500); await sees(a, 'for Sara');
  await b.goto(site.url); await sees(b, 'for Sara');
  // New link: the owner starts again and the others follow.
  await a.click('#menuBtn'); await a.click('#renew'); await a.fill('#token', TOKEN); await a.click('#create'); await a.waitForFunction(() => net.ok && g.b === 4, null, { timeout: 20000 });
  await b.goto(await invite(a)); await b.waitForFunction(() => net.ok && g.b === 4, null, { timeout: 20000 });
  await say(a, 'new group'); await sees(b, 'new group'); await c.waitForTimeout(3000); assert.equal(await line(c, 'new group').count(), 0);
  for (const p of [a, b, c]) await p.context().close(); site.close(); gh.close(); console.log('PASS board');
}

async function calls() {
  const gh = await fakeGitHub(), site = await serve({ api: gh.api, keepRead: 7, keepMax: 30 });
  const a = await owner(site, 'Ali'); assert.ok(await a.isDisabled('#callBtn'), 'no call while alone');
  const b = await guest(await invite(a), 'Sara');
  const live = p => p.waitForFunction(() => call.st === 'live', null, { timeout: 45000 }), idle = p => p.waitForFunction(() => call.st === 'idle', null, { timeout: 15000 });
  const heard = p => p.evaluate(async () => { let n = 0; (await call.pc.getStats()).forEach(r => { if (r.type === 'inbound-rtp' && r.kind === 'audio') n = r.packetsReceived; }); return n; });
  await a.locator('#callBtn:enabled').waitFor({ timeout: 20000 });
  const t0 = Date.now(); await a.click('#callBtn'); await b.locator('#yes').waitFor({ timeout: 20000 }); await b.screenshot({ path: 'shots/ring.png' });
  await b.click('#yes'); await Promise.all([live(a), live(b)]); console.log('call connected after', Date.now() - t0, 'ms');
  await a.waitForTimeout(5000); assert.ok(await heard(a) > 10 && await heard(b) > 10, 'audio both ways');
  for (const [p, q] of [[a, b], [b, a]]) {
    await p.click('#cam');
    await q.waitForFunction(() => !document.getElementById('rv').hidden && document.getElementById('rv').videoWidth > 0, null, { timeout: 20000 });
  }
  await b.waitForTimeout(5000); await b.screenshot({ path: 'shots/video.png' }); console.log('call stats:', await b.locator('#stats').innerText());
  const before = await heard(b); await a.evaluate(() => call.offer(true)); await a.waitForFunction(() => call.n === 2 && call.rn === 2, null, { timeout: 30000 });
  await a.waitForTimeout(4000); assert.ok(await heard(b) > before + 10, 'audio continues after a repair');
  await b.click('#no'); await a.waitForFunction(() => call.st === 'idle', null, { timeout: 3000 });
  await b.locator('#callBtn:enabled').waitFor(); await b.click('#callBtn'); await a.locator('#yes').waitFor({ timeout: 20000 }); await a.click('#no'); await idle(a);
  await b.locator('#toast', { hasText: 'رد کرد' }).waitFor({ timeout: 15000 }); await b.click('#no'); await idle(b); await sees(a, 'تماس بی‌پاسخ');
  // A key that stops working is explained instead of failing silently.
  await b.evaluate(() => { net.g.t = 'revoked'; net.kick(); }); await b.locator('#state', { hasText: 'کلید' }).waitFor({ timeout: 15000 });
  for (const p of [a, b]) await p.context().close(); site.close(); gh.close(); console.log('PASS calls');
}
try {
  const r = await Promise.allSettled([board(), calls()]), bad = r.filter(x => x.status === 'rejected');
  if (bad.length) { let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `shots/fail-${i++}.png` }).catch(() => {}); }
  bad.forEach(x => console.error(x.reason)); if (errors.length) console.error('Page errors:', errors);
  if (bad.length || errors.length) process.exitCode = 1; else console.log('ALL PASS');
} finally { await browser.close(); }
