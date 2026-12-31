'use strict';
// One-to-one calls: ring -> accept -> offer -> answer. Calls start as audio; video only adjusts itself around it.
const LEVELS = [{ scale: 1, fps: 12, br: 130000 }, { scale: 2, fps: 5, br: 50000 }, { scale: 2, fps: 1, br: 25000 }, null];
const call = {
  st: 'idle', over: new Set(), on() {}, note() {}, stats() {}, tone() {}, missed() {},

  sig(t, x = {}, push) { return net.send({ id: uid(), t, from: me.dev, name: me.name, call: this.id, ...x }, { push }); },
  set(st) { this.st = st; this.on(); },
  async mic() {
    this.audio = (await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })).getTracks()[0];
  },

  async start() {
    if (this.st !== 'idle') return;
    this.set('mic');
    try { await this.mic(); } catch { this.close('noMic'); return; }
    if (this.st !== 'mic') { this.audio.stop(); return; }
    this.id = uid(); this.caller = true; this.set('out');
    let n = 0;
    const ring = () => { if (n++ === 9) { this.sig('end'); this.missed(); this.close('noAnswer'); } else this.sig('ring', {}, n === 1 ? 'call' : undefined); };
    ring(); this.ringT = setInterval(ring, 5000);
  },
  async accept() {
    if (this.st !== 'in') return;
    clearTimeout(this.inT); this.set('wait');
    const id = this.id;
    try { await this.mic(); } catch { this.sig('no', { to: this.peer }); this.close('noMic'); return; }
    if (this.id !== id) { this.audio?.stop(); return; }
    this.sig('accept', { to: this.peer }); this.watch(60000);
  },
  hangup() {
    if (this.st === 'idle') return;
    if (this.st === 'in') this.sig('no', { to: this.peer });
    else if (this.st !== 'mic') { this.sig('end', { to: this.peer }); if (this.st === 'out') this.missed(); }
    this.close('ended');
  },
  close(why) {
    this.over.add(this.id);
    clearInterval(this.ringT); clearInterval(this.statT); clearInterval(this.fixT); clearTimeout(this.inT); clearTimeout(this.endT); clearTimeout(this.candT); clearTimeout(this.dropT);
    this.audio?.stop(); this.video?.stop(); this.pc?.close();
    Object.assign(this, { pc: null, audio: null, video: null, remote: null, dc: null, id: null, peer: null, name: '', caller: false, theirs: false, muted: false, fixT: null, n: 0, rn: 0, early: [], late: [] });
    this.set('idle'); if (why) this.note(why);
  },
  watch(ms) { clearTimeout(this.endT); this.endT = setTimeout(() => { this.sig('end', { to: this.peer }); this.close('failed'); }, ms); },

  async signal(o) {
    if (o.t === 'ring') {
      if (this.over.has(o.call)) return;
      if (this.st === 'idle') {
        Object.assign(this, { id: o.call, peer: o.from, name: o.name }); this.set('in');
      } else if (this.st === 'out' && o.call < this.id) {
        // Both pressed call at the same moment: the lower id wins and the other side joins it.
        clearInterval(this.ringT); this.over.add(this.id);
        Object.assign(this, { id: o.call, peer: o.from, name: o.name, caller: false }); this.set('wait');
        this.sig('accept', { to: this.peer }); this.watch(60000); return;
      }
      if (this.st === 'in' && this.id === o.call) { clearTimeout(this.inT); this.inT = setTimeout(() => this.close('missed'), 16000); }
      return;
    }
    if (!this.id || o.call !== this.id) return;
    const mine = o.to === me.dev;
    if (o.t === 'accept' && mine && this.st === 'out') {
      clearInterval(this.ringT); this.peer = o.from; this.name = o.name; this.set('conn');
      this.make(); this.watch(75000); this.repair(); await this.offer();
    } else if (o.t === 'no' && mine && this.st === 'out') this.note('declined', o.name);
    else if (o.t === 'end' && (!o.to || mine) && (o.from === this.peer)) this.close(this.st === 'in' ? 'missed' : 'ended');
    else if (o.t === 'offer' && !mine && (this.st === 'in' || this.st === 'wait')) this.close('elsewhere');
    else if (!mine || o.from !== this.peer) return;
    else if (o.t === 'offer' && ['wait', 'conn', 'live'].includes(this.st)) {
      if (o.n <= this.rn) return;
      if (!this.pc) { this.make(); this.set('conn'); this.watch(75000); }
      const pc = this.pc; this.rn = this.n = o.n; this.sent = false; this.late = [];
      await pc.setRemoteDescription({ type: 'offer', sdp: o.sdp });
      for (const t of pc.getTransceivers()) {
        t.direction = 'sendrecv';
        await t.sender.replaceTrack(t.receiver.track.kind === 'audio' ? this.audio : this.video || null);
      }
      await pc.setLocalDescription(await pc.createAnswer());
      this.flush(); await this.ship('answer');
    } else if (o.t === 'answer' && this.caller && o.n === this.n && this.pc?.signalingState === 'have-local-offer') {
      this.rn = o.n; await this.pc.setRemoteDescription({ type: 'answer', sdp: o.sdp }); this.flush();
    } else if (o.t === 'cand') { this.early.push(o); this.flush(); }
    else if (o.t === 'restart' && this.caller && this.pc) await this.offer(true);
  },
  flush() {
    if (!this.pc?.remoteDescription) return;
    this.early = this.early.filter(o => { if (o.n > this.rn) return true; if (o.n === this.rn) o.c.forEach(c => this.pc.addIceCandidate(c).catch(() => {})); return false; });
  },

  make() {
    const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
    for (const s of store.get('ice', { list: [] }).list) {
      const urls = [s.urls].flat().filter(u => !/:53(\?|$)/.test(u)); // browsers block port 53
      if (urls.length) list.push({ ...s, urls });
    }
    const pc = this.pc = new RTCPeerConnection({ iceServers: list, bundlePolicy: 'max-bundle' });
    this.remote = new MediaStream(); this.level = 1; this.good = 0; this.need = 5; this.used = 0;
    if (this.caller) { pc.addTransceiver(this.audio, { direction: 'sendrecv' }); 
      // Two codecs only: VP9 looks better at low rates, VP8 works everywhere. It also keeps the offer small enough for ntfy.
      const v = pc.addTransceiver('video', { direction: 'sendrecv' }), all = RTCRtpReceiver.getCapabilities('video').codecs;
      const pick = f => all.filter(f), use = [...pick(c => /VP9/i.test(c.mimeType) && /profile-id=0/.test(c.sdpFmtpLine || '')), ...pick(c => /VP8/i.test(c.mimeType)), ...pick(c => /rtx/i.test(c.mimeType))];
      try { v.setCodecPreferences(use); } catch (e) { console.warn(e); }
    }
    pc.ontrack = e => { this.remote.addTrack(e.track); this.on(); };
    pc.onicecandidate = e => {
      if (!e.candidate || !this.sent) return;
      this.late.push(e.candidate.toJSON()); clearTimeout(this.candT);
      this.candT = setTimeout(() => { this.sig('cand', { to: this.peer, n: this.n, c: this.late }); this.late = []; }, 500);
    };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      const s = pc.connectionState; clearTimeout(this.dropT);
      if (s === 'connected') this.up();
      else if (s === 'failed') this.lost();
      else if (s === 'disconnected') this.dropT = setTimeout(() => this.lost(), 4000);
    };
    const dc = this.dc = pc.createDataChannel('c', { negotiated: true, id: 0 });
    dc.onopen = () => this.tell();
    dc.onmessage = e => { this.theirs = JSON.parse(e.data).v; this.on(); };
    this.since = 0;
  },
  up() {
    clearTimeout(this.endT); clearInterval(this.fixT); this.fixT = null;
    this.since ||= Date.now(); this.limit(); this.set('live');
    clearInterval(this.statT); this.statT = setInterval(() => this.measure().catch(() => {}), 4000);
  },
  tell() { if (this.dc?.readyState === 'open') this.dc.send(JSON.stringify({ v: !!this.video && this.level < 3 })); },
  lost() { if (this.fixT) return; this.set('conn'); this.watch(75000); this.fix(); this.repair(); },
  repair() { clearInterval(this.fixT); this.fixT = setInterval(() => this.fix(), 18000); },
  fix() { if (this.pc?.connectionState === 'connected') { this.up(); return; } net.kick(); if (this.caller) this.offer(true).catch(console.error); else this.sig('restart', { to: this.peer }); },
  async offer(iceRestart) {
    const pc = this.pc; if (!pc) return;
    this.n++; this.sent = false; this.late = [];
    await pc.setLocalDescription(await pc.createOffer({ iceRestart }));
    await this.ship('offer');
  },
  // Send most candidates inside one compressed message instead of many small ones.
  async ship(t) {
    const pc = this.pc, n = this.n;
    await new Promise(res => { const c = () => pc.iceGatheringState === 'complete' && res(); pc.addEventListener('icegatheringstatechange', c); setTimeout(res, 2000); c(); });
    if (this.pc !== pc || this.n !== n) return;
    this.sent = true;
    await this.sig(t, { to: this.peer, n, sdp: this.tune(pc.localDescription.sdp) });
  },
  // Opus at 20 kbps in 60 ms packets: fewer packets means much less header overhead.
  tune(sdp) {
    const pt = sdp.match(/a=rtpmap:(\d+) opus/i)?.[1];
    return pt ? sdp.replace(new RegExp(`a=fmtp:${pt} .*`), `a=fmtp:${pt} minptime=10;useinbandfec=1;usedtx=1;maxaveragebitrate=20000\r\na=ptime:60`) : sdp;
  },
  sender(kind) { return this.pc?.getTransceivers().find(t => t.receiver.track.kind === kind)?.sender; },
  async limit() {
    const l = LEVELS[this.level];
    for (const kind of ['audio', 'video']) {
      const s = this.sender(kind), p = s?.getParameters(), e = p?.encodings?.[0]; if (!e) continue;
      if (kind === 'audio') Object.assign(e, { maxBitrate: 20000, priority: 'high', networkPriority: 'high' });
      else Object.assign(e, { active: !!l && !!this.video, maxBitrate: l?.br ?? 25000, maxFramerate: l?.fps ?? 1, scaleResolutionDownBy: l?.scale ?? 2 });
      await s.setParameters(p).catch(console.warn);
    }
    this.tell();
  },
  async measure() {
    const pc = this.pc; let loss = 0, rtt = 0, room = 0, used = 0;
    (await pc.getStats()).forEach(r => {
      if (r.type === 'remote-inbound-rtp' && r.kind === 'audio') { loss = r.fractionLost || 0; rtt = r.roundTripTime || 0; }
      if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') room = r.availableOutgoingBitrate || room;
      if (r.type === 'transport') used += (r.bytesSent || 0) + (r.bytesReceived || 0);
    });
    if (this.pc !== pc) return;
    const l = LEVELS[this.level], bad = loss > .1 || rtt > 1.2 || (l && this.video && room && room < l.br * .7 + 30000);
    this.stats({ bad, mb: used / 1e6, sec: (Date.now() - this.since) / 1000 });
    if (!this.video) return;
    if (bad) {
      if (this.level < 3) { if (this.good < 5 && this.level) this.need = Math.min(40, this.need * 2); this.level++; await this.limit(); }
      this.good = 0;
    } else if (++this.good >= this.need && this.level > 0) { this.level--; this.good = 0; await this.limit(); }
  },
  mute() { this.muted = !this.muted; if (this.audio) this.audio.enabled = !this.muted; this.on(); },
  async camera(flip) {
    if (this.st !== 'live' && this.st !== 'conn') return;
    const pc = this.pc;
    if (this.video) { this.video.stop(); this.video = null; if (!flip) { await this.sender('video')?.replaceTrack(null); await this.limit(); this.on(); return; } }
    if (flip) this.face = this.face === 'environment' ? 'user' : 'environment';
    try {
      const t = (await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.face || 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 12, max: 15 } } })).getTracks()[0];
      if (!pc || this.pc !== pc) { t.stop(); return; }
      this.video = t; this.level = 1; this.good = 0;
      await this.sender('video')?.replaceTrack(t);
    } catch { this.note('noCam'); }
    await this.limit(); this.on();
  }
};
Object.assign(call, { early: [], late: [], n: 0, rn: 0 });
