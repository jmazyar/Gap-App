// Stores and forwards encrypted messages. It never sees the family key or any plain text.
// Secrets: ROOM (required, the server code shown in the app),
//          TURN_ID + TURN_TOKEN (Cloudflare TURN key) or ICE_SERVERS (JSON array from another provider).
import { DurableObject } from 'cloudflare:workers';

const KEEP_DAYS = 30, MAX = 64_000;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname !== '/ws') return new Response('ok', { headers: { 'access-control-allow-origin': '*' } });
    const room = url.searchParams.get('room') || '';
    if (!env.ROOM) return new Response('ROOM secret is not set', { status: 503 });
    if (!env.ROOM.split(/[\s,]+/).includes(room) || !room) return new Response('unknown room', { status: 403 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(req);
  }
};

const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const EC = { name: 'ECDSA', namedCurve: 'P-256' };

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS msgs(seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE, d TEXT, at INTEGER);
      CREATE TABLE IF NOT EXISTS subs(dev TEXT PRIMARY KEY, endpoint TEXT);`);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'P'));
    ctx.blockConcurrencyWhile(async () => {
      this.keys = await ctx.storage.get('keys');
      if (!this.keys) {
        const k = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
        this.keys = {
          epoch: crypto.randomUUID(),
          pub: b64u(await crypto.subtle.exportKey('raw', k.publicKey)),
          jwk: await crypto.subtle.exportKey('jwk', k.privateKey)
        };
        await ctx.storage.put('keys', this.keys);
      }
    });
  }

  async fetch(req) {
    const url = new URL(req.url), q = url.searchParams;
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ origin: url.origin });
    ws.send(JSON.stringify({ op: 'hello', epoch: this.keys.epoch, vapid: this.keys.pub }));
    const since = q.get('epoch') === this.keys.epoch ? Number(q.get('since')) || 0 : 0;
    for (const r of this.sql.exec('SELECT seq, d FROM msgs WHERE seq > ? ORDER BY seq', since))
      ws.send(JSON.stringify({ op: 'm', seq: r.seq, d: r.d }));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MAX) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.op === 'send' && typeof m.d === 'string' && typeof m.id === 'string') {
      let seq, fresh = true;
      if (m.store) {
        const now = Date.now();
        this.sql.exec('DELETE FROM msgs WHERE at < ?', now - KEEP_DAYS * 864e5);
        const ins = this.sql.exec('INSERT OR IGNORE INTO msgs(id, d, at) VALUES(?, ?, ?) RETURNING seq', m.id, m.d, now).toArray();
        fresh = ins.length > 0;
        seq = fresh ? ins[0].seq : undefined;
      }
      if (fresh) {
        const out = JSON.stringify({ op: 'm', seq, d: m.d });
        for (const s of this.ctx.getWebSockets()) if (s !== ws) try { s.send(out); } catch {}
      }
      ws.send(JSON.stringify({ op: 'ack', id: m.id, seq }));
      if (fresh && m.push) this.ctx.waitUntil(this.push(m.dev, m.push === 'call' ? 40 : 86400, ws.deserializeAttachment().origin));
    } else if (m.op === 'sub' && /^https:\/\//.test(m.endpoint) && m.dev) {
      this.sql.exec('INSERT OR REPLACE INTO subs(dev, endpoint) VALUES(?, ?)', String(m.dev), m.endpoint);
    } else if (m.op === 'ice') {
      ws.send(JSON.stringify({ op: 'ice', ice: await this.ice() }));
    }
  }
  webSocketClose(ws, code) { try { ws.close(code === 1006 || code === 1005 ? 1000 : code); } catch {} }
  webSocketError() {}

  async ice() {
    const out = [];
    try { if (this.env.ICE_SERVERS) out.push(...JSON.parse(this.env.ICE_SERVERS)); } catch (e) { console.log('ICE_SERVERS is not valid JSON'); }
    if (this.env.TURN_ID && this.env.TURN_TOKEN) try {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${this.env.TURN_ID}/credentials/generate-ice-servers`, {
        method: 'POST', headers: { authorization: 'Bearer ' + this.env.TURN_TOKEN, 'content-type': 'application/json' }, body: '{"ttl":172800}'
      });
      if (r.ok) out.push(...[(await r.json()).iceServers].flat()); else console.log('TURN', r.status);
    } catch (e) { console.log('TURN', e.message); }
    return out;
  }

  // Empty Web Push: it only wakes the phone, so Google learns nothing about the content.
  async push(from, ttl, origin) {
    const key = await crypto.subtle.importKey('jwk', this.keys.jwk, EC, false, ['sign']);
    const enc = s => new TextEncoder().encode(s);
    await Promise.all(this.sql.exec('SELECT dev, endpoint FROM subs WHERE dev != ?', String(from)).toArray().map(async s => {
      try {
        const head = b64u(enc('{"typ":"JWT","alg":"ES256"}')) + '.' + b64u(enc(JSON.stringify({
          aud: new URL(s.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: origin.replace(/^http:/, 'https:') })));
        const sig = b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc(head)));
        const r = await fetch(s.endpoint, { method: 'POST', headers: { TTL: String(ttl), Urgency: 'high', Authorization: `vapid t=${head}.${sig}, k=${this.keys.pub}` } });
        if (r.status === 404 || r.status === 410) this.sql.exec('DELETE FROM subs WHERE dev = ?', s.dev);
        else if (!r.ok) console.log('push', r.status);
      } catch (e) { console.log('push', e.message); }
    }));
  }
}
