'use strict';
// The message board. Messages wait, encrypted, in several free public stores (Nostr relays), so people need not be
// online together. All keys come from the family link. Every phone also keeps a copy and refills a store that lost one.
// Normally only the first one is read. Messages are always sent to all; the others are also read when the first fails and every 6 hours.
const BOARD = self.GAP_BOARD || ['wss://nos.lol', 'wss://offchain.pub', 'wss://relay.snort.social', 'wss://nostr.mom'];

// The signature these stores require (BIP-340 over secp256k1)
const sig = {
  P: 2n ** 256n - 2n ** 32n - 977n, N: 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n,
  G: [0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n, 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n],
  mod(a, m = sig.P) { const r = a % m; return r < 0n ? r + m : r; },
  inv(a) { let [r, s, x, y] = [sig.mod(a), sig.P, 1n, 0n]; while (r > 1n) { const q = s / r; [s, r] = [r, s - q * r]; [y, x] = [x, y - q * x]; } return sig.mod(x); },
  // k times G, with a single slow division at the end (Jacobian coordinates)
  mul(k) {
    const m = sig.mod, [gx, gy] = sig.G; let x = 1n, y = 1n, z = 0n;
    for (const bit of k.toString(2)) {
      const a = m(y * y), b = m(4n * x * a), d = m(3n * x * x); x = m(d * d - 2n * b); z = m(2n * y * z); y = m(d * (b - x) - 8n * a * a);
      if (bit === '0') continue;
      if (!z) { x = gx; y = gy; z = 1n; continue; }
      const q = m(z * z), h = m(gx * q - x), r = m(gy * q * z - y), i = m(h * h), j = m(h * i), v = m(x * i);
      x = m(r * r - j - 2n * v); y = m(r * (v - x) - y * j); z = m(z * h);
    }
    const i = sig.inv(z), q = m(i * i); return [m(x * q), m(y * q * i)];
  },
  hex: b => Array.from(b, x => x.toString(16).padStart(2, '0')).join(''),
  num: b => BigInt('0x' + sig.hex(b)),
  raw: n => Uint8Array.from(n.toString(16).padStart(64, '0').match(/../g), x => parseInt(x, 16)),
  join: (...a) => Uint8Array.from(a.flatMap(x => [...x])),
  sha: async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b)),
  async tag(name, ...a) { const t = await sig.sha(bytes(name)); return sig.num(await sig.sha(sig.join(t, t, ...a))) % sig.N; },
  // key: { d: secret number with even public point, x: public key bytes }
  key(seed) { const d = sig.num(seed) % (sig.N - 1n) + 1n, q = sig.mul(d); return { d: q[1] & 1n ? sig.N - d : d, x: sig.raw(q[0]) }; },
  async sign(key, msg) {
    const k0 = await sig.tag('BIP0340/nonce', rnd(32), key.x, msg), r = sig.mul(k0), k = r[1] & 1n ? sig.N - k0 : k0, rx = sig.raw(r[0]);
    return sig.hex(sig.join(rx, sig.raw((k + await sig.tag('BIP0340/challenge', rx, key.x, msg) * key.d) % sig.N)));
  }
};

const KIND = 30078, DAY = 86400, KEEP = 90 * DAY, MOST = 100;
const board = {
  // items: id -> { m: message, ev: signed event or null while waiting, on: stores known to hold it, no: stores that refused it }
  items: new Map(), links: {}, sync: {}, run: 0, skew: 0, change() {},
  now() { return Math.floor(Date.now() / 1000) + this.skew; },
  list() { return [...this.items.values()].filter(x => !x.m.del).sort((a, b) => a.m.ts - b.m.ts); },
  async start(family) {
    if (this.family === family) { this.connect(); return; }
    this.stop(); this.family = family; const run = ++this.run;
    const lock = await box.key(await box.bits(family, 'gap board', 256)), key = sig.key(await box.bits(family, 'gap board sign', 256));
    if (run !== this.run) return;
    this.box = lock; this.key = key; this.pub = sig.hex(key.x); this.items = new Map(); this.sync = {}; this.chain = Promise.resolve();
    const old = store.get('board'); if (old?.pub === this.pub) { this.items = new Map(old.items); this.sync = old.sync.full > 0 ? old.sync : {}; }
    for (const [id, x] of this.items) if (x.ev && x.ev.created_at < this.now() - KEEP) this.items.delete(id);
    this.change(); this.clock(); this.connect();
  },
  // Stores refuse messages from phones whose clock is far off, so take the time from our own web server.
  async clock() { try { const d = Date.parse((await fetch('speed.bin', { method: 'HEAD', cache: 'no-store' })).headers.get('date')); if (Math.abs(d - Date.now()) > 60000) this.skew = Math.round((d - Date.now()) / 1000); } catch {} },
  stop() { clearTimeout(this.later); const l = Object.values(this.links); this.links = {}; l.forEach(x => { clearTimeout(x.timer); x.ws?.close(); }); this.family = this.pub = null; this.run++; this.items = new Map(); this.change(); },
  pause() { clearTimeout(this.later); const l = Object.values(this.links); this.links = {}; l.forEach(x => { clearTimeout(x.timer); x.ws?.close(); }); },
  save() {
    if (this.items.size > MOST) this.items = new Map([...this.items].sort((a, b) => b[1].m.ts - a[1].m.ts).slice(0, MOST));
    store.set('board', { pub: this.pub, items: [...this.items], sync: this.sync }); this.change();
  },
  queue(f) { const run = this.run; return this.chain = this.chain.then(() => run === this.run && f()).catch(e => console.warn('board', e.message)); },
  connect(all) {
    clearTimeout(this.later); if (!this.pub || !this.family) return;
    if (all) this.sync.wide = this.now();
    BOARD.forEach((u, i) => { if (!this.links[u] && (all || !i || u === store.get('extra'))) this.open(u, 4000); });
    const check = late => { if (!this.links[BOARD[0]]?.ready || (late && this.now() - (this.sync.wide || 0) > DAY / 4)) this.connect(true); else if (!late) this.later = setTimeout(check, 15000, true); };
    if (!all) this.later = setTimeout(check, 8000);
  },
  open(url, wait) {
    const l = this.links[url] = { ready: false, old: new Set(), sent: new Set() }, from = Date.now(), ws = l.ws = new WebSocket(url), mine = () => this.links[url] === l;
    ws.onopen = () => {
      if (!mine()) return;
      // Usually only what is new. Once a week everything, to refill what a store lost, but not the same history from each store.
      const last = this.sync[url]; l.full = this.now() - (this.sync.full || 0) > 7 * DAY && !Object.values(this.links).some(o => o.full);
      if (l.full) for (const x of this.items.values()) x.on = x.on.filter(u => u !== url);
      ws.send(JSON.stringify(['REQ', 'b', { authors: [this.pub], kinds: [KIND], limit: MOST, ...(l.full ? {} : { since: last ? last - 3600 : this.now() - 3 * DAY }) }]));
    };
    ws.onmessage = e => {
      if (!mine()) return; let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m[0] === 'EVENT') this.queue(() => this.take(m[2], url, l));
      else if (m[0] === 'OK') this.queue(() => { const x = [...this.items.values()].find(x => x.ev?.id === m[1]); if (!m[2]) { console.warn(url, m[3]); if (x && /^(invalid|blocked)/.test(m[3])) { x.no = [...(x.no || []), url]; this.save(); } } else if (x && !x.on.includes(url)) { x.on.push(url); this.save(); } });
      else if (m[0] === 'CLOSED') ws.close();
      else if (m[0] === 'EOSE') this.queue(async () => {
        l.ready = true; this.sync[url] = this.now(); if (l.full) this.sync.full = this.now(); await this.flush();
        this.refill(); this.save();
      });
    };
    ws.onclose = () => { if (!mine()) return; if (!l.ready && url === BOARD[0]) this.connect(true); l.ready = false; this.change(); l.timer = setTimeout(() => { if (mine()) this.open(url, Date.now() - from > 60000 ? 4000 : Math.min(wait * 2, 120000)); }, wait * (1 + Math.random() / 2)); };
  },
  put(url, x) { const l = this.links[url]; if (l?.ready && l.ws.readyState === 1 && !l.sent.has(x.ev.id) && !x.no?.includes(url)) { l.sent.add(x.ev.id); l.ws.send(JSON.stringify(['EVENT', x.ev])); } },
  // Gives every connected store what it lacks. Runs whenever another store has answered, since that one may have known more.
  refill() {
    for (const [url, l] of Object.entries(this.links)) if (l.ready) for (const [id, x] of this.items)
      if (x.ev && !x.on.includes(url) && (l.full || l.old.has(id) || x.ev.created_at > this.now() - 3 * DAY)) this.put(url, x);
  },
  async take(ev, url, l) {
    const id = ev?.tags?.find(t => t[0] === 'd')?.[1]; if (!id || ev.pubkey !== this.pub || ev.kind !== KIND) return;
    const x = this.items.get(id);
    if (x?.ev?.id === ev.id) { if (!x.on.includes(url)) { x.on.push(url); if (l.ready) this.save(); } return; }
    if (x && (!x.ev || x.ev.created_at >= ev.created_at)) { l.old.add(id); return; } // this store has an older version
    let m; try { m = await box.open(this.box, unb64(ev.content)); } catch { return; }
    if (m.id !== id) return;
    if (!x && !l.ready && url !== BOARD[0] && this.links[BOARD[0]]?.ready) store.set('extra', url); // somebody cannot reach the first store, so read this one too from now on
    this.items.set(id, { m, ev, on: [url] }); if (l.ready) this.save();
  },
  // Signs what is waiting. Done only when a store is reachable, so the time shows when it really became available.
  async flush() {
    if (!Object.values(this.links).some(l => l.ready)) return;
    for (const [id, x] of this.items) if (!x.ev) {
      this.connect(true);
      const at = Math.max(this.now(), (x.after || 0) + 1), ev = { pubkey: this.pub, created_at: at, kind: KIND, tags: [['d', id], ['expiration', String(at + KEEP)]], content: btoa(String.fromCharCode(...await box.seal(this.box, x.m))) };
      const hash = await sig.sha(bytes(JSON.stringify([0, ev.pubkey, ev.created_at, ev.kind, ev.tags, ev.content]))); ev.id = sig.hex(hash); ev.sig = await sig.sign(this.key, hash);
      x.ev = ev; x.on = []; delete x.no; delete x.after; for (const u of BOARD) this.put(u, x);
    }
    this.save();
  },
  post(m) { if (!this.pub) return false; const id = b64u(rnd(9)); this.items.set(id, { m: { ...m, id, ts: this.now() }, ev: null, on: [] }); this.save(); this.queue(() => this.flush()); return true; },
  // A deleted message is replaced by an empty marker, in the stores and on every phone.
  remove(id) { this.queue(() => { const x = this.items.get(id); if (!x) return; if (!x.ev) this.items.delete(id); else this.items.set(id, { m: { id, ts: x.m.ts, del: 1 }, ev: null, on: [], after: x.ev.created_at }); this.save(); return this.flush(); }); }
};
