'use strict';
// The meeting point. Phones that hold the same family link find each other through free public MQTT services,
// all used at the same time. Only a few small encrypted messages pass here; sound and picture never do.
const MEET = self.GAP_MEET || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const bytes = s => new TextEncoder().encode(s);
// Keys come from the family link; seal and open encrypt and decrypt one object.
const box = {
  bits: async (code, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: bytes(info) }, await crypto.subtle.importKey('raw', unb64(code), 'HKDF', false, ['deriveBits']), n)),
  key: raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']),
  async seal(key, o) { const iv = rnd(12); return Uint8Array.from([...iv, ...new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes(JSON.stringify(o))))]); },
  open: async (key, d) => JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, key, d.slice(12))))
};
const mqtt = {
  str: s => { const b = bytes(s); return [b.length >> 8, b.length & 255, ...b]; },
  packet(type, body) { const len = []; let n = body.length; do { len.push(n % 128 | (n > 127 ? 128 : 0)); n = n >> 7; } while (n); return new Uint8Array([type, ...len, ...body]); },
  // Connects, subscribes and reports: ready(), message(bytes), closed()
  open(url, topic, on) {
    const ws = new WebSocket(url, ['mqtt']); let buf = new Uint8Array(0), heard = Date.now(), timer, done = false;
    ws.binaryType = 'arraybuffer';
    const end = () => { if (done) return; done = true; clearInterval(timer); ws.close(); on.closed(); };
    const c = { ready: false, send: p => { if (ws.readyState === 1) ws.send(p); }, publish(data) { if (c.ready) c.send(mqtt.packet(0x30, [...mqtt.str(topic), ...data])); }, close: end };
    ws.onclose = ws.onerror = end;
    ws.onopen = () => c.send(mqtt.packet(0x10, [...mqtt.str('MQTT'), 4, 2, 0, 90, ...mqtt.str('gap' + Math.random().toString(36).slice(2, 14))]));
    ws.onmessage = e => {
      heard = Date.now(); const more = new Uint8Array(e.data), all = new Uint8Array(buf.length + more.length); all.set(buf); all.set(more, buf.length); buf = all;
      for (;;) {
        let len = 0, i = 1, shift = 0, b;
        do { if (i >= buf.length || i > 4) return i > 4 ? end() : undefined; b = buf[i++]; len |= (b & 127) << shift; shift += 7; } while (b & 128);
        if (len > 20000) return end(); if (buf.length < i + len) return;
        const type = buf[0] >> 4, body = buf.slice(i, i + len); buf = buf.slice(i + len);
        if (type === 2) { if (body[1]) return end(); c.send(mqtt.packet(0x82, [0, 1, ...mqtt.str(topic), 0])); }
        else if (type === 9) { c.ready = true; on.ready(); }
        else if (type === 3) on.message(body.slice(2 + (body[0] << 8 | body[1])));
      }
    };
    timer = setInterval(() => { if (Date.now() - heard > (c.ready ? 75000 : 20000)) end(); else if (c.ready && Date.now() - heard > 30000) c.send(new Uint8Array([0xc0, 0])); }, 10000);
    return c;
  }
};

const meet = {
  links: [], people: {}, busy: false, seen: new Set(), run: 0, on() {}, change() {},
  ready() { return this.links.some(l => l?.ready); },
  online() { return Object.values(this.people).filter(p => Date.now() - p.at < 75000); },
  async join(code, me) {
    this.leave(); const run = this.run; this.me = me;
    const bits = await box.bits(code, 'gap family', 384), key = await box.key(bits.slice(0, 32));
    if (run !== this.run) return;
    this.key = key; this.topic = 'gap/' + b64u(bits.slice(32));
    MEET.forEach((u, i) => setTimeout(() => this.open(u, i, run, 2000), i < 2 ? 0 : 6000)); // not all at once: each costs about 7 KB on a slow line
    this.timer = setInterval(() => { this.send({ t: 'hi' }); this.change(); }, 25000);
  },
  open(url, i, run, wait) {
    if (run !== this.run) return;
    const from = Date.now();
    this.links[i] = mqtt.open(url, this.topic, {
      ready: () => { this.send({ t: 'hi', ask: 1 }); this.change(); },
      message: d => this.take(d),
      closed: () => { if (run !== this.run) return; this.change(); const next = Date.now() - from > 60000 ? 2000 : Math.min(60000, wait * 2); setTimeout(() => this.open(url, i, run, next), wait); }
    });
  },
  leave() { this.run++; clearInterval(this.timer); this.links.forEach(l => l?.close()); this.links = []; this.people = {}; this.change(); },
  async send(o) {
    if (!this.ready()) return;
    const all = await box.seal(this.key, { ...o, n: b64u(rnd(9)), from: this.me.dev, name: this.me.name, busy: this.busy || undefined });
    this.links.forEach(l => l?.publish(all));
  },
  async take(d) {
    let o; try { o = await box.open(this.key, d); } catch { return; }
    if (o.from === this.me.dev || this.seen.has(o.n)) return; // each message arrives once per service
    this.seen.add(o.n); if (this.seen.size > 500) this.seen = new Set([...this.seen].slice(-250));
    if (o.t === 'bye') delete this.people[o.from]; else this.people[o.from] = { name: String(o.name || '').slice(0, 30), at: Date.now(), busy: !!o.busy };
    if (o.t === 'hi' && o.ask) this.send({ t: 'hi' });
    this.change(); this.on(o);
  }
};
