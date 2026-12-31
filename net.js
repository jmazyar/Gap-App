'use strict';
// Encryption and the mailbox: a private GitHub repository with two issues.
// "board" holds one comment per message. "live" holds one comment per phone, which that phone keeps
// editing: who it is, what it has read, and its latest call signals.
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
  async init(secret) { this.key = await crypto.subtle.importKey('raw', unb64(secret), 'AES-GCM', false, ['encrypt', 'decrypt']); },
  async seal(o) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, await pipe(new TextEncoder().encode(JSON.stringify(o)), new CompressionStream('deflate'))));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
    return b64(out);
  },
  async open(s) {
    const d = unb64(s), z = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.subarray(0, 12) }, this.key, d.subarray(12));
    return JSON.parse(new TextDecoder().decode(await pipe(z, new DecompressionStream('deflate'))));
  }
};

// g = { k: family key, r: 'owner/repo', t: GitHub token, l: live issue, b: board issue }
const group = {
  pack: g => b64u(new TextEncoder().encode([g.k, g.r, g.t, g.l, g.b].join(' '))),
  unpack(s) {
    try {
      const [k, r, t, l, b] = new TextDecoder().decode(unb64(s)).split(' ');
      return /^[\w-]{43}$/.test(k) && /^[\w.-]+\/[\w.-]+$/.test(r) && t && +l && +b ? { k, r, t, l: +l, b: +b } : null;
    } catch { return null; }
  }
};
async function github(g, method, path, body, { etag, keepalive } = {}) {
  const r = await fetch(GAP.api + '/repos/' + g.r + path, {
    method, cache: 'no-store', keepalive, signal: keepalive ? undefined : AbortSignal.timeout(20000),
    headers: { accept: 'application/vnd.github+json', authorization: 'Bearer ' + g.t, ...(body && { 'content-type': 'application/json' }), ...(etag && { 'if-none-match': etag }) },
    body: body && JSON.stringify(body)
  });
  if (r.status === 304) return { same: true };
  if (!r.ok) throw Object.assign(Error('GitHub ' + r.status), { status: r.status });
  return { data: r.status === 204 ? null : await r.json(), etag: r.headers.get('etag') };
}
async function createGroup(repo, token) {
  const g = { r: repo, t: token };
  if (!(await github(g, 'GET', '')).data.private) throw Object.assign(Error('public'), { status: 'public' });
  g.l = (await github(g, 'POST', '/issues', { title: 'live' })).data.number;
  g.b = (await github(g, 'POST', '/issues', { title: 'board' })).data.number;
  g.k = b64u(crypto.getRandomValues(new Uint8Array(32)));
  return g;
}

const DAY = 864e5;
const net = {
  others: {}, out: [], seen: new Set(), offset: 0, beat: 0, top: 0, want: 0, ok: false, error: 0, stale: true, full: true, chain: Promise.resolve(),
  onsignal() {}, onchange() {},
  msgs: store.get('msgs', []), read: store.get('read', 0),
  now() { return Date.now() + this.offset; },
  online() { return Object.values(this.others).filter(o => !o.off && this.now() - o.at < 200000); },
  start(g) { this.g = g; this.loop(); },
  api(...a) { return github(this.g, ...a); },
  save() { store.set('msgs', this.msgs); store.set('read', this.read); this.onchange(); },

  // Active only while the page is on screen or a call is running.
  async loop() {
    clearTimeout(this.timer);
    if (this.busy) { this.again = true; return; }
    if (document.hidden && call.st === 'idle') return;
    this.busy = true; this.again = false;
    try {
      if (this.now() - this.beat > 90000) await this.flush();
      await this.live();
      if (this.stale) await this.board();
      for (const m of this.msgs.filter(m => !m.c)) await this.deliver(m);
      if (this.dirty) await this.flush();
      this.ok = true; this.error = 0; this.fails = 0;
    } catch (e) { this.ok = false; this.error = e.status || 0; this.fails = (this.fails || 0) + 1; console.warn(e.message); }
    this.busy = false; this.onchange();
    const setup = ['out', 'in', 'wait', 'conn'].includes(call.st);
    const wait = this.again ? 0 : setup ? 2000 : this.fails ? Math.min(60000, 3000 * 2 ** this.fails) : call.st === 'live' ? 10000 : this.online().length ? 4000 : 8000;
    this.timer = setTimeout(() => this.loop(), wait);
  },
  kick() { this.fails = 0; this.loop(); },

  // Publish this phone's own comment. Calls are queued so that edits never overlap.
  flush(off) {
    return this.chain = this.chain.catch(() => {}).then(async () => {
      this.dirty = false; this.beat = this.now();
      this.out = this.out.filter(s => this.now() - s.ts < 60000);
      const body = { body: await box.seal({ dev: me.dev, name: me.name, joined: me.joined, read: this.read, last: this.top, off: !!off, sig: off ? [] : this.out }) };
      let id = store.get('slot', 0), r;
      if (id) try { r = await this.api('PATCH', '/issues/comments/' + id, body, { keepalive: !!off }); } catch (e) { if (e.status !== 404) { this.beat = 0; throw e; } id = 0; }
      if (!id) try { r = await this.api('POST', `/issues/${this.g.l}/comments`, body); store.set('slot', r.data.id); } catch (e) { this.beat = 0; throw e; }
      this.offset = Date.parse(r.data.updated_at) - Date.now(); // GitHub's clock, because phone clocks can be wrong
    });
  },
  signal(o) {
    this.out = this.out.filter(s => !(s.t === 'ring' && o.t === 'ring'));
    this.out.push({ ...o, ts: this.now() });
    return this.flush().then(() => this.kick()).catch(e => { console.warn(e.message); this.dirty = true; });
  },

  async live() {
    const r = await this.api('GET', `/issues/${this.g.l}/comments?per_page=100`, null, { etag: this.etag });
    if (r.same) return;
    const others = {}, sigs = [];
    for (const c of r.data) {
      let o; try { o = await box.open(c.body); } catch { continue; }
      if (o.dev === me.dev) continue;
      others[o.dev] = { dev: o.dev, name: o.name, joined: o.joined, read: o.read, off: o.off, at: Date.parse(c.updated_at) };
      this.want = Math.max(this.want, o.last || 0); if (this.want > this.top) this.stale = true;
      for (const s of o.sig || []) if (!this.seen.has(s.id)) { this.seen.add(s.id); if (this.now() - s.ts < 50000) sigs.push(s); }
    }
    this.others = others; this.etag = r.etag;
    sigs.sort((a, b) => a.ts - b.ts).forEach(s => this.onsignal(s));
  },

  // First read is complete, so messages deleted by others disappear here too. Later reads fetch only what is new.
  async board() {
    const want = this.want, before = this.read, full = this.full, since = this.since, found = new Set(), extra = [];
    for (let page = 1; ; page++) {
      const { data } = await this.api('GET', `/issues/${this.g.b}/comments?per_page=100&page=${page}` + (full || !since ? '' : '&since=' + since));
      for (const c of data) {
        this.top = Math.max(this.top, c.id); this.since = c.updated_at; found.add(c.id);
        let o; try { o = await box.open(c.body); } catch { continue; }
        const old = this.msgs.find(m => m.id === o.id), at = Date.parse(c.created_at);
        if (!old) this.msgs.push({ ...o, c: c.id, at }); else if (!old.c) Object.assign(old, { c: c.id, at }); else if (old.c !== c.id) extra.push(c.id);
      }
      if (data.length < 100) break;
    }
    if (full) this.msgs = this.msgs.filter(m => !m.c || found.has(m.c));
    this.msgs.sort((a, b) => (a.c || Infinity) - (b.c || Infinity) || a.ts - b.ts);
    this.top = Math.max(this.top, want); // the newest message may already be deleted
    this.full = this.stale = false;
    if (this.top > this.read && !document.hidden) { this.read = this.top; this.dirty = true; }
    this.save();
    if (full) await this.clean(extra, before);
  },
  // "before" is what this phone had read before it was opened now, so nothing vanishes on first sight.
  async clean(extra, before) {
    const active = Object.values(this.others).filter(o => this.now() - o.at < 30 * DAY), gone = new Set(extra);
    for (const m of this.msgs) {
      const age = this.now() - m.at, all = active.length && (m.from === me.dev || m.c <= before) && active.every(o => o.dev === m.from || o.read >= m.c);
      if (m.c && (age > GAP.keepMax * DAY || (all && age > GAP.keepRead * DAY))) gone.add(m.c);
    }
    for (const c of [...gone].slice(0, 30)) {
      try { await this.api('DELETE', '/issues/comments/' + c); } catch (e) { if (e.status !== 404) throw e; }
      this.msgs = this.msgs.filter(m => m.c !== c); this.save();
    }
  },
  seenBy(m) { return m.c && Object.values(this.others).some(o => o.read >= m.c); },
  post(o) { this.msgs.push({ id: uid(), from: me.dev, name: me.name, ts: this.now(), ...o }); this.save(); this.kick(); },
  async deliver(m) {
    const { data } = await this.api('POST', `/issues/${this.g.b}/comments`, { body: await box.seal({ id: m.id, t: m.t, from: m.from, name: m.name, ts: m.ts, text: m.text }) });
    // Read the board again: someone else's message may have arrived just before this one.
    Object.assign(m, { c: data.id, at: Date.parse(data.created_at) }); this.stale = this.again = true; this.save();
  }
};
