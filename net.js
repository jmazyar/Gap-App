'use strict';
// Encryption, local storage and the two message routes (Worker + ntfy).
const b64 = b => { b = new Uint8Array(b); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const b64u = b => b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const uid = () => b64u(crypto.getRandomValues(new Uint8Array(9)));
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('gap.' + k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem('gap.' + k, JSON.stringify(v)); }
};
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

const box = {
  async init(secret) {
    const base = await crypto.subtle.importKey('raw', unb64(secret), 'HKDF', false, ['deriveBits', 'deriveKey']);
    const p = info => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new TextEncoder().encode(info) });
    this.key = await crypto.subtle.deriveKey(p('gap key'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    this.room = b64u(await crypto.subtle.deriveBits(p('gap room'), base, 192));
    this.topic = 'gap' + b64u(await crypto.subtle.deriveBits(p('gap ntfy'), base, 192));
  },
  // JSON, deflated, then encrypted. The random iv goes in front.
  async seal(o) {
    const raw = new TextEncoder().encode(JSON.stringify(o));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, await pipe(raw, new CompressionStream('deflate'))));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
    return b64(out);
  },
  async open(s) {
    const d = unb64(s), z = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.subarray(0, 12) }, this.key, d.subarray(12));
    return JSON.parse(new TextDecoder().decode(await pipe(z, new DecompressionStream('deflate'))));
  }
};

const db = {
  async init() {
    this.d = await new Promise((res, rej) => {
      const r = indexedDB.open('gap', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('msgs', { keyPath: 'n', autoIncrement: true }).createIndex('id', 'id', { unique: true });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  },
  run(mode, f) {
    return new Promise((res, rej) => {
      const t = this.d.transaction('msgs', mode), r = f(t.objectStore('msgs'));
      t.oncomplete = () => res(r.result); t.onabort = t.onerror = () => rej(t.error);
    });
  },
  has(id) { return this.run('readonly', s => s.index('id').getKey(id)); },
  put(m) { return this.run('readwrite', s => s.put(m)); },
  all() { return this.run('readonly', s => s.getAll()); },
  clear() { return this.run('readwrite', s => s.clear()); }
};

const net = {
  w: null, n: null, seen: new Set(), chain: Promise.resolve(), onmsg() {}, onack() {}, onstate() {}, onhello() {}, onfail() {},
  start() { this.openW(); this.openN(); setInterval(() => this.beat(), 40000); },
  up() { return this.w?.readyState === 1 || this.n?.readyState === 1; },
  // Reconnect with growing pauses, so a dead network costs almost no data.
  again(k, f) {
    clearTimeout(this['t' + k]);
    const wait = this['b' + k] = Math.min(60000, (this['b' + k] || 1000) * 2);
    this['t' + k] = setTimeout(() => f.call(this), wait * (.75 + Math.random() / 2));
    this.onstate();
  },
  kick() {
    if (!(this.w?.readyState <= 1)) { this.bW = 0; clearTimeout(this.tW); this.openW(); }
    if (!(this.n?.readyState <= 1)) { this.bN = 0; clearTimeout(this.tN); this.openN(); }
    this.beat();
  },
  // A socket on a dropped mobile link can look open for minutes; an unanswered ping exposes it.
  beat() {
    const w = this.w; if (w?.readyState !== 1 || w.wait) return;
    w.send('p'); w.wait = setTimeout(() => { if (this.w === w) { w.onclose = null; w.close(); this.w = null; this.again('W', this.openW); } }, 15000);
  },
  openW() {
    if (!GAP.worker) return;
    const w = this.w = new WebSocket(GAP.worker.replace(/^http/, 'ws') + '/ws?room=' + box.room + '&since=' + store.get('seq', 0) + '&epoch=' + store.get('epoch', ''));
    w.onclose = () => { clearTimeout(w.wait); if (this.w === w) this.again('W', this.openW); };
    w.onopen = () => { this.bW = 0; this.onstate(); };
    w.onmessage = e => {
      clearTimeout(w.wait); w.wait = 0;
      if (e.data === 'P') return;
      const m = JSON.parse(e.data);
      if (m.op === 'm') this.take(m.d, () => m.seq && store.set('seq', m.seq));
      else if (m.op === 'ack') this.chain = this.chain.then(async () => { await this.onack(m.id, 'w'); if (m.seq) store.set('seq', m.seq); }).catch(console.error);
      else if (m.op === 'ice') store.set('ice', { at: Date.now(), list: m.ice });
      else if (m.op === 'hello') {
        if (store.get('epoch', '') !== m.epoch) { store.set('epoch', m.epoch); store.set('seq', 0); }
        if (Date.now() - store.get('ice', { at: 0 }).at > 432e5) w.send('{"op":"ice"}');
        this.onhello(m);
      }
    };
  },
  openN() {
    if (!GAP.ntfy) return;
    const n = this.n = new WebSocket(GAP.ntfy.replace(/^http/, 'ws') + '/' + box.topic + '/ws?since=' + store.get('nid', '12h'));
    n.onclose = () => { if (this.n === n) this.again('N', this.openN); };
    n.onopen = () => { this.bN = 0; this.onstate(); this.onhello({}); };
    n.onmessage = e => { const m = JSON.parse(e.data); if (m.event === 'message') this.take(m.message, () => store.set('nid', m.id)); };
  },
  // One at a time and in order; the cursor moves only after the message is saved.
  take(d, done) {
    this.chain = this.chain.then(async () => {
      let o; try { o = await box.open(d); } catch { done(); return; }
      if (!this.seen.has(o.id)) { await this.onmsg(o); this.seen.add(o.id); }
      done();
    }).catch(console.error);
  },
  // Sends on both routes, because either side may be reachable on only one of them.
  async send(o, { keep, push, only } = {}) {
    const d = await box.seal(o);
    if (this.w?.readyState === 1) this.w.send(JSON.stringify({ op: 'send', id: o.id, d, store: !!keep, push, dev: store.get('dev') }));
    if (GAP.ntfy && only !== 'w' && d.length < 4000) try {
      const r = await fetch(GAP.ntfy + '/' + box.topic + (keep ? '' : '?cache=no'), { method: 'POST', body: d, signal: AbortSignal.timeout(20000) });
      if (r.ok) this.chain = this.chain.then(() => this.onack(o.id, 'n')).catch(console.error);
    } catch {}
  }
};
