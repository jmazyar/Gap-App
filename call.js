'use strict';
// The call itself. The caller's code and the callee's reply code carry the connection details. They travel through
// the meeting point (auto) or, as a backup, as links that people send. Sound and picture go directly between devices.
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

const code = {
  // Keep only what differs between devices, so the link stays short.
  pack(sdp, id, name) {
    const one = r => sdp.match(r)?.[1] ?? '', cands = new Map();
    for (const m of sdp.matchAll(/a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gi)) cands.set(m[1] + ' ' + m[2], [m[1], +m[2], m[3] === 'host' ? 0 : 1]);
    const all = [...cands.values()], pub = all.filter(c => c[2]), own = all.filter(c => !c[2]);
    return b64u(new TextEncoder().encode(JSON.stringify([1, id, name, one(/a=ice-ufrag:(\S+)/), one(/a=ice-pwd:(\S+)/),
      b64u(one(/a=fingerprint:sha-256 (\S+)/i).split(':').map(x => parseInt(x, 16))),
      +one(/a=rtpmap:(\d+) opus\/48000/i), +one(/a=rtpmap:(\d+) VP8\/90000/i),
      +one(/a=extmap:(\d+)\S* \S*transport-wide-cc/), +one(/a=extmap:(\d+)\S* urn:ietf:params:rtp-hdrext:sdes:mid/), [...own.slice(0, 5), ...pub.slice(0, 5)]])));
  },
  // The code comes from a message, so every field is checked before use.
  unpack(s) {
    try {
      const [v, id, name, u, p, f, opus, vp8, cc, mid, cands] = JSON.parse(new TextDecoder().decode(unb64(s))), fp = unb64(f);
      const pt = n => Number.isInteger(n) && n > 0 && n < 128, ext = n => Number.isInteger(n) && n >= 0 && n < 256;
      if (v !== 1 || !/^[\w-]{8,24}$/.test(id) || !/^[\w+/]{4,256}$/.test(u) || !/^[\w+/]{22,256}$/.test(p) || fp.length !== 32 || !pt(opus) || !pt(vp8) || !ext(cc) || !ext(mid)) return null;
      if (!cands.length || !cands.every(([ip, port, k]) => /^[\w.:-]{2,80}$/.test(ip) && Number.isInteger(port) && port > 0 && port < 65536 && (k === 0 || k === 1))) return null;
      return { id, name: String(name).slice(0, 30), u, p, fp: [...fp].map(x => x.toString(16).padStart(2, '0').toUpperCase()).join(':'), opus, vp8, cc, mid, cands };
    } catch { return null; }
  },
  candidate: ([ip, port, k], n) => `candidate:${n + 1} 1 udp ${(k ? 1677729535 : 2122260223) - n} ${ip} ${port} typ ${k ? 'srflx raddr 0.0.0.0 rport 0' : 'host'}`,
  // Opus at 20 kbps in 60 ms packets: fewer packets means much less header overhead.
  sdp(c, type) {
    const common = i => ['c=IN IP4 0.0.0.0', `a=ice-ufrag:${c.u}`, `a=ice-pwd:${c.p}`, `a=fingerprint:sha-256 ${c.fp}`, `a=setup:${type === 'offer' ? 'actpass' : 'active'}`, `a=mid:${i}`, ...(i ? [] : c.cands.map((x, n) => 'a=' + code.candidate(x, n)))];
    const media = ['a=sendrecv', 'a=rtcp-mux', ...(c.cc ? [`a=extmap:${c.cc} http://www.ietf.org/id/draft-holmer-rmcat-transport-wide-cc-extensions-01`] : []), ...(c.mid ? [`a=extmap:${c.mid} urn:ietf:params:rtp-hdrext:sdes:mid`] : [])];
    return ['v=0', 'o=- 1 1 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0 1 2',
      `m=audio 9 UDP/TLS/RTP/SAVPF ${c.opus}`, ...common(0), ...media, `a=rtpmap:${c.opus} opus/48000/2`, `a=rtcp-fb:${c.opus} transport-cc`, `a=fmtp:${c.opus} minptime=10;useinbandfec=1;usedtx=1;maxaveragebitrate=20000`, 'a=ptime:60',
      `m=video 9 UDP/TLS/RTP/SAVPF ${c.vp8}`, ...common(1), ...media, `a=rtpmap:${c.vp8} VP8/90000`, ...['goog-remb', 'transport-cc', 'ccm fir', 'nack', 'nack pli'].map(x => `a=rtcp-fb:${c.vp8} ${x}`),
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', ...common(2), 'a=sctp-port:5000', 'a=max-message-size:262144', ''].join('\r\n');
  }
};

const LEVELS = [{ scale: 1, fps: 12, br: 130000 }, { scale: 2, fps: 5, br: 50000 }, { scale: 2, fps: 1, br: 25000 }, null];
// States: idle, mic, make, link (caller waits for the reply), in (link opened), wait (reply made), conn, live
const call = {
  st: 'idle', want: true, over: new Set(), run: 0, k: 0, on() {}, note() {}, stats() {}, relay() {}, // want: start the camera when the call connects
  set(st) { this.st = st; this.on(); },
  // False when the call was cancelled or replaced while the permission question was open.
  async mic() {
    const run = ++this.run;
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
    let s; // ask for both at once, so no question interrupts the call later; without a camera it is a voice call
    if (this.want) try { s = await navigator.mediaDevices.getUserMedia({ audio, video: true }); } catch { if (run === this.run) { this.want = false; this.note('noCam'); } }
    if (!s) try { s = await navigator.mediaDevices.getUserMedia({ audio }); } catch (e) { if (run !== this.run) return false; throw e; }
    s.getVideoTracks().forEach(t => t.stop());
    const a = s.getAudioTracks()[0];
    if (run !== this.run) { a.stop(); return false; }
    this.audio = a; this.set('make'); return true;
  },
  async start(name, auto = false) {
    if (this.st !== 'idle') return;
    this.auto = auto; this.caller = true;
    this.set('mic');
    try { if (!await this.mic()) return; } catch { this.close('noMic'); return; }
    const id = this.id = b64u(crypto.getRandomValues(new Uint8Array(9))), pc = this.make();
    pc.addTransceiver(this.audio, { direction: 'sendrecv' }); pc.addTransceiver('video', { direction: 'sendrecv' });
    const found = this.gathered(pc);
    try { await pc.setLocalDescription(await pc.createOffer()); } catch (e) { if (this.pc !== pc) return; throw e; }
    if (!await found) return;
    this.mine = code.pack(pc.localDescription.sdp, id, name); this.set('link');
  },
  ring(c, auto = false) { if (this.st !== 'idle') return; Object.assign(this, { auto, peerCode: c, id: c.id, name: c.name }); this.set('in'); },
  async accept(name) {
    if (this.st !== 'in') return;
    const c = this.peerCode; this.set('mic');
    try { if (!await this.mic()) return; } catch { this.close('noMic'); return; }
    const pc = this.make(), found = this.gathered(pc);
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: code.sdp(c, 'offer') });
      for (const t of pc.getTransceivers()) { t.direction = 'sendrecv'; if (t.receiver.track.kind === 'audio') await t.sender.replaceTrack(this.audio); }
      await pc.setLocalDescription(await pc.createAnswer());
    } catch (e) { console.warn(e); if (this.pc === pc) this.close('badLink'); return; }
    if (!await found) return;
    this.mine = code.pack(pc.localDescription.sdp, c.id, name); this.set('wait'); this.poke();
  },
  // Returns true when the reply belongs to this call.
  async reply(c) {
    if (this.st !== 'link' || !c || c.id !== this.id) return false;
    this.peerCode = c; this.name = c.name; this.set('conn');
    try { await this.pc.setRemoteDescription({ type: 'answer', sdp: code.sdp(c, 'answer') }); } catch (e) { console.warn(e); this.close('badLink'); return true; }
    this.poke(); this.watch(); return true;
  },
  hangup() { if (this.dc?.readyState === 'open') this.dc.send('{"bye":1}'); this.close(this.st === 'live' || this.st === 'conn' ? 'ended' : ''); },
  close(why) {
    clearInterval(this.statT); clearInterval(this.pokeT); clearInterval(this.fixT); clearTimeout(this.endT); clearTimeout(this.dropT);
    this.audio?.stop(); this.video?.stop();
    this.run++; if (this.id) this.over.add(this.id);
    const pc = this.pc; setTimeout(() => pc?.close(), 300); // lets the goodbye leave first
    Object.assign(this, { pc: null, audio: null, video: null, remote: null, dc: null, id: null, name: '', mine: '', peerCode: null, theirs: false, muted: false, auto: false, caller: false, peer: null, want: true, k: 0, fixed: 0 }); // every call starts as a video call
    this.set('idle'); if (why) this.note(why);
  },
  watch() { clearTimeout(this.endT); this.endT = setTimeout(() => this.close('failed'), 60000); },
  // Browsers stop trying after some seconds, but people need minutes to pass the reply on.
  // Offering the same addresses again under a new number makes the browser try again and keeps the router open.
  poke() {
    clearInterval(this.pokeT); let n = 0; const pc = this.pc;
    this.pokeT = setInterval(() => {
      if (pc.connectionState === 'connected') return;
      n += 20; this.peerCode.cands.forEach((x, i) => pc.addIceCandidate({ candidate: code.candidate(x, n % 60000 + i), sdpMid: '0', sdpMLineIndex: 0 }).catch(() => {}));
    }, 5000);
  },
  // After a dropped connection or a change of network, both sides exchange new addresses through the meeting point.
  // The caller always makes the offer; the other side asks for one.
  fix() { if (!this.caller) this.relay({ t: 'lost' }); else if (Date.now() - (this.fixed || 0) > 5000) { this.fixed = Date.now(); this.again().catch(console.warn); } },
  async again() {
    const pc = this.pc, k = ++this.k, found = this.gathered(pc);
    await pc.setLocalDescription(await pc.createOffer({ iceRestart: true }));
    if (await found && k === this.k) this.relay({ t: 'again', k, code: code.pack(pc.localDescription.sdp, this.id, '') });
  },
  async renew(o, c) {
    const pc = this.pc; if (!pc || !this.since || !(o.k > 0)) return;
    if (o.t === 'again' && !this.caller && o.k > this.k) {
      this.k = o.k; this.peerCode = c; const found = this.gathered(pc);
      await pc.setRemoteDescription({ type: 'offer', sdp: code.sdp(c, 'offer') }); await pc.setLocalDescription(await pc.createAnswer());
      if (await found && o.k === this.k) this.relay({ t: 'back', k: o.k, code: code.pack(pc.localDescription.sdp, this.id, '') });
    } else if (o.t === 'back' && this.caller && o.k === this.k && pc.signalingState === 'have-local-offer') {
      this.peerCode = c; await pc.setRemoteDescription({ type: 'answer', sdp: code.sdp(c, 'answer') });
    }
  },
  gathered(pc) {
    // Once a public address is known, only a moment longer for others; a blocked lookup server costs 3 seconds at most.
    return new Promise(res => {
      const see = e => { if (!e.candidate) res(); else if (e.candidate.type === 'srflx') setTimeout(res, 400); };
      pc.addEventListener('icecandidate', see); setTimeout(res, 3000);
    }).then(() => this.pc === pc);
  },
  make() {
    const pc = this.pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.nextcloud.com:443'] }], bundlePolicy: 'max-bundle' });
    this.remote = new MediaStream(); this.level = 1; this.good = 0; this.need = 5; this.calm = 0; this.weak = false; this.since = 0;
    pc.ontrack = e => { this.remote.addTrack(e.track); this.on(); };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      const s = pc.connectionState; clearTimeout(this.dropT);
      if (s === 'connected') {
        clearTimeout(this.endT); clearInterval(this.pokeT); clearInterval(this.fixT); const first = !this.since; this.since ||= Date.now(); this.limit(); this.set('live');
        if (first && this.want) this.camera();
        clearInterval(this.statT); this.statT = setInterval(() => this.measure().catch(() => {}), 4000);
      } else if (this.since && (s === 'failed' || s === 'disconnected')) this.dropT = setTimeout(() => { if (this.pc === pc && this.st === 'live') { this.set('conn'); this.poke(); this.watch(); this.fix(); clearInterval(this.fixT); this.fixT = setInterval(() => this.fix(), 8000); } }, 2000);
    };
    const dc = this.dc = pc.createDataChannel('c', { negotiated: true, id: 0 });
    dc.onopen = () => this.tell();
    dc.onmessage = e => { const m = JSON.parse(e.data); if (this.pc !== pc) return; if (m.bye) this.close('ended'); else { this.theirs = !!m.v; this.on(); } };
    return pc;
  },
  tell() { if (this.dc?.readyState === 'open') this.dc.send(JSON.stringify({ v: !!this.video && this.level < 3 })); },
  sender(kind) { return this.pc?.getTransceivers().find(t => t.receiver.track.kind === kind)?.sender; },
  async limit() {
    const l = LEVELS[this.level];
    for (const kind of ['audio', 'video']) {
      const s = this.sender(kind), p = s?.getParameters(), e = p?.encodings?.[0]; if (!e) continue;
      if (kind === 'audio') Object.assign(e, { maxBitrate: this.weak ? 12000 : 20000, priority: 'high', networkPriority: 'high' });
      else Object.assign(e, { active: !!l && !!this.video, maxBitrate: l?.br ?? 25000, maxFramerate: l?.fps ?? 1, scaleResolutionDownBy: l?.scale ?? 2 });
      await s.setParameters(p).catch(console.warn);
    }
    this.tell();
  },
  // On a weak link the picture gets smaller, then slower, then stops, and at last the sound uses less too.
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
    this.calm = bad ? 0 : this.calm + 1;
    if (bad && !this.weak && (!this.video || !l)) { this.weak = true; await this.limit(); }
    else if (this.weak && this.calm >= 5) { this.weak = false; await this.limit(); }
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
      if (this.pc !== pc) { t.stop(); return; }
      this.video = t; this.level = 1; this.good = 0;
      await this.sender('video')?.replaceTrack(t);
    } catch { this.note('noCam'); }
    await this.limit(); this.on();
  }
};
