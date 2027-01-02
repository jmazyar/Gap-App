'use strict';
const T = {
  app: 'گپ', name: 'نام شما', start: 'تماس تصویری', test: 'تست اتصال', intro: 'تماس تصویری و پیام خانوادگی، بدون ثبت‌نام.',
  needLink: 'فقط نفر اول لینک تازه می‌سازد. بقیه با لینکی که برایشان فرستاده شده وارد می‌شوند.', newCode: 'ساختن لینک خانوادهٔ جدید', familyLink: 'لینک خانواده', copy: 'کپی لینک', changeCode: 'تغییر لینک', needName: 'اول نام خود را بنویسید',
  useJoin: 'ورود', usePaste: 'لینک را اینجا بچسبانید', useBad: 'این لینک خانواده نیست', goBack: 'باز کردن لینک قبلی من',
  off: 'در حال اتصال…', alone: 'فعلاً کسی اینجا نیست', here: 'اینجاست', sOut: 'در حال زنگ زدن…', noAnswer: 'کسی پاسخ نداد', declined: 'تماس را رد کرد', missed: 'تماس بی‌پاسخ', elsewhere: 'شخص دیگری پاسخ داد',
  board: 'پیام‌ها', write: 'پیامی بگذارید…', send: 'فرستادن', remove: 'پاک کردن پیام', removeQ: 'این پیام برای همه پاک شود؟', noMsgs: 'هنوز پیامی نیست', waiting: 'در انتظار ارسال', sent: 'ارسال شد', tried: 'تماس تصویری بی‌پاسخ', isNew: 'تازه', storesOff: 'صندوق پیام در دسترس نیست. پیام‌ها روی همین گوشی منتظر می‌مانند.',
  backup: 'روش پشتیبان: تماس با لینک', linkBtn: 'ساختن لینک تماس',
  how1: 'لینک تماس را با هر پیام‌رسانی بفرستید.', how2: 'طرف مقابل آن را در کروم باز می‌کند، پاسخ می‌دهد و لینک پاسخ را برایتان می‌فرستد.', how3: 'پاسخ را اینجا بچسبانید تا تماس وصل شود.',
  answer: 'پاسخ', decline: 'رد تماس', cancel: 'لغو', hang: 'پایان', mute: 'بی‌صدا', camera: 'دوربین', flip: 'چرخش', family: 'خانواده',
  sMic: 'لطفاً اجازهٔ میکروفون بدهید', sMake: 'در حال آماده‌سازی…', sLink: 'منتظر پاسخ', sIn: 'می‌خواهد با شما تماس بگیرد', sWait: 'منتظر وصل شدن تماس', sConn: 'در حال اتصال…', sLive: 'وصل شد', weak: 'اتصال ضعیف', mb: 'مگابایت',
  info: 'افراد و لینک', you: 'شما', inCall: 'در این تماس', busy: 'در تماس', online: 'آنلاین',
  waitStep: 'اگر کسی اینجا نیست، لینک خانواده را دوباره بفرستید و همین‌جا منتظر بمانید. هر کس آن را باز کند، تماس برایش زنگ می‌خورد.',
  callStep: '۱. این لینک را بفرستید و این صفحه را باز نگه دارید.', step2: '۲. پاسخی را که می‌گیرید کپی کنید و اینجا بچسبانید.', paste: 'چسباندن پاسخ', replyBox: 'لینک پاسخ',
  replyStep: 'پاسخ را برای تماس‌گیرنده بفرستید و به این صفحه برگردید. تماس خودش وصل می‌شود.',
  wrongReply: 'این پاسخ برای این تماس نیست', noPaste: 'پاسخ را در کادر بچسبانید', handed: 'پاسخ رسید. به صفحهٔ تماس برگردید.', noCall: 'تماسی در این مرورگر منتظر پاسخ نیست. پاسخ را کپی کنید و در صفحهٔ تماس بچسبانید.', badLink: 'لینک درست نیست یا کامل کپی نشده است', copied: 'کپی شد. آن را در پیام‌رسان بچسبانید.',
  noMic: 'میکروفون در دسترس نیست', noCam: 'دوربین در دسترس نیست', ended: 'تماس پایان یافت', failed: 'تماس مستقیم وصل نشد. وقتی هر دو طرف به وای‌فای وصل هستند دوباره امتحان کنید.', old: 'لطفاً کروم را به‌روز کنید یا لینک را در کروم باز کنید.'
};
const $ = id => document.getElementById(id);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('gap.' + k)) ?? d; } catch { return d; } }, set(k, v) { localStorage.setItem('gap.' + k, JSON.stringify(v)); } };
let lock = null, bell = null;
const t = k => T[k];
const num = (n, o) => n.toLocaleString('fa-IR', o);
const page = () => location.origin + location.pathname;

function toast(s) { $('toast').textContent = s; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 6000); }
function words() {
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t));
  $('useInput').placeholder = t('usePaste'); $('familyLink').setAttribute('aria-label', t('familyLink')); $('text').placeholder = t('write'); $('text').setAttribute('aria-label', t('write')); $('replyBox').placeholder = t('replyBox'); $('replyBox').setAttribute('aria-label', t('replyBox')); show();
}

function show() {
  const s = call.st, busy = s === 'live' || s === 'conn', asks = s === 'link' || (s === 'wait' && !call.auto);
  if (!busy) show.info = false;
  const step = asks || show.info, kin = family && (call.auto || busy); // the screens that show a link, and whether it is the family link
  showRoom(); $('call').hidden = s === 'idle'; $('home').inert = s !== 'idle'; if (!busy) $('stats').textContent = '';
  $('peer').textContent = call.name || t('app');
  $('cs').textContent = s === 'idle' ? '' : call.auto && s === 'link' ? t('sOut') : call.auto && s === 'wait' ? t('sConn') : t('s' + s[0].toUpperCase() + s.slice(1));
  $('steps').hidden = !step; $('paste').hidden = s !== 'link' || call.auto; if (s !== 'link') $('replyBox').value = '';
  $('steps').classList.toggle('over', !!show.info); $('info').hidden = !busy; $('info').setAttribute('aria-pressed', !!show.info); showPeople();
  $('step1').hidden = busy; $('myLink').hidden = $('copyMine').hidden = busy && !family;
  $('step1').textContent = t(call.auto ? 'waitStep' : s === 'link' ? 'callStep' : 'replyStep'); $('myLink').value = !step ? '' : page() + (kin ? '#r=' + family : (s === 'link' ? '#c=' : '#a=') + call.mine);
  $('myLink').setAttribute('aria-label', t('copy'));
  $('yes').hidden = s !== 'in'; $('mute').hidden = !busy; $('cam').hidden = !busy && s !== 'link' && s !== 'wait' && s !== 'in'; $('flip').hidden = !busy || !call.video;
  $('no').textContent = t(s === 'in' ? 'decline' : busy ? 'hang' : 'cancel');
  $('mute').setAttribute('aria-pressed', !!call.muted); $('cam').setAttribute('aria-pressed', busy ? !!call.video : call.want);
  $('rv').hidden = !busy || !call.theirs; $('lv').hidden = !call.video;
  if ($('ra').srcObject !== (call.remote || null)) $('ra').srcObject = $('rv').srcObject = call.remote || null;
  if (call.video !== $('lv').track) { $('lv').track = call.video; $('lv').srcObject = call.video ? new MediaStream([call.video]) : null; }
  if (call.remote) { $('ra').play().catch(() => {}); $('rv').play().catch(() => {}); }
  sound(s); wake(s !== 'idle'); carry();
}
call.on = show;
call.note = (k, who) => toast((who ? who + ' ' : '') + t(k));
call.stats = x => { $('stats').textContent = num(Math.floor(x.sec / 60)) + ':' + num(Math.floor(x.sec % 60), { minimumIntegerDigits: 2 }) + ' · ' + num(x.mb, { maximumFractionDigits: 1 }) + ' ' + t('mb') + (x.bad ? ' · ' + t('weak') : ''); };
function sound(s) {
  const kind = s === 'in' ? 'in' : ''; if (sound.k === kind) return; sound.k = kind;
  clearInterval(bell); navigator.vibrate?.(0); if (!kind) return;
  const beep = () => {
    navigator.vibrate?.([500, 200, 500]);
    try {
      const c = sound.c ||= new AudioContext(); c.resume();
      for (const [i, f] of [660, 880, 660, 880].entries()) {
        const o = c.createOscillator(), g = c.createGain(), at = c.currentTime + i * .25, len = .22;
        o.frequency.value = f; g.gain.setValueAtTime(.3, at); g.gain.linearRampToValueAtTime(0, at + len); o.connect(g).connect(c.destination); o.start(at); o.stop(at + len);
      }
    } catch {}
  };
  beep(); bell = setInterval(beep, 3000);
}
async function wake(on) {
  if (!on) { lock?.release?.(); lock = null; return; }
  if (lock || document.hidden) return;
  lock = true;
  try { const l = await navigator.wakeLock.request('screen'); if (call.st === 'idle') { l.release(); lock = null; } else { lock = l; l.onrelease = () => { if (lock === l) lock = null; }; } } catch { lock = null; }
}

// ---- Calling inside the family
const isFamily = s => /^[\w-]{22}$/.test(s);
let family = isFamily(store.get('code', '')) ? store.get('code') : '', links = store.get('links', [family, store.get('before', '')]).filter(isFamily), carried = '', carryT, ringT, rang = 0;
function showRoom() {
  const on = meet.online(); $('join').hidden = !!family; $('room').hidden = !family; $('goBack').hidden = !links[1]; $('familyLink').value = family && page() + '#r=' + family;
  $('callBtn').disabled = !meet.ready();
  const place = $(me.name ? 'linkBox' : 'board'); // the name is asked for under the messages, and once known it is folded away with the link
  if ($('nameBox').parentNode !== place && document.activeElement !== $('name')) place.append($('nameBox'));
  $('state').textContent = !meet.ready() ? t('off') : on.length ? on.map(p => (p.name || t('family')) + (p.busy ? ' (' + t('busy') + ')' : '')).join('، ') + ' ' + t('here') : t('alone');
}
function showPeople() {
  const busy = call.st === 'live' || call.st === 'conn', row = (name, note) => {
    const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('small'); a.dir = 'auto'; a.textContent = name; b.textContent = note; li.append(a, b); return li;
  };
  const others = Object.entries(meet.people).filter(([dev]) => !busy || dev !== call.peer).map(([, p]) => p).filter(p => meet.online().includes(p));
  $('people').replaceChildren(...(busy ? [row(t('you'), t('inCall')), row(call.name || t('family'), t('inCall'))] : []), ...others.map(p => row(p.name || t('family'), t(p.busy ? 'busy' : 'online'))));
}
meet.change = () => { showRoom(); showPeople(); };
function enter(c) {
  if (c) store.set('links', links = [c, ...links.filter(x => x !== c)].slice(0, 5)); // so a link replaced by mistake can be restored
  family = c; store.set('code', c); myName(); showRoom();
  if (c) { meet.join(c, me).catch(console.error); board.start(c).catch(console.error); } else { meet.leave(); board.stop(); }
}
// Repeats the call (for 5 minutes) or the answer until the other side reacts, and tells the others who is in a call.
function carry() {
  const s = call.st, busy = s === 'live' || s === 'conn'; if (busy !== meet.busy) { meet.busy = busy; meet.send({ t: 'hi' }); }
  const now = call.auto && ['link', 'wait'].includes(s) ? s + call.id : ''; if (now === carried) return;
  carried = now; clearInterval(carryT); if (!now) return;
  rang = Date.now(); let n = 0; const id = call.id, msg = { t: s === 'link' ? 'call' : 'answer', id, code: call.mine };
  const again = () => { if (n++ < (s === 'link' ? 75 : 12)) meet.send(msg); else { if (s === 'link') { meet.send({ t: 'cancel', id }); missed(); } call.close(s === 'link' ? 'noAnswer' : 'failed'); } };
  again(); carryT = setInterval(again, 4000);
}
call.relay = o => { if (call.auto) meet.send({ ...o, id: call.id }); };
meet.on = async o => {
  const c = o.code && code.unpack(o.code), same = o.id && o.id === call.id && call.auto;
  if (o.t === 'hi' && o.ask && call.auto && call.st === 'link') meet.send({ t: 'call', id: call.id, code: call.mine }); // ring at once for whoever just arrived
  if (o.t === 'call' && c && c.id === o.id) {
    // Both pressed Call at once: the lower number wins and the other side answers it.
    if (call.auto && call.caller && ['mic', 'make', 'link'].includes(call.st) && !(call.id && call.id < c.id)) { call.close(); call.ring(c, true); call.peer = o.from; await call.accept(myName()); return; }
    if (call.st === 'idle' && !call.over.has(c.id)) { call.ring(c, true); call.peer = o.from; }
    if (call.st === 'in' && call.id === c.id) { clearTimeout(ringT); ringT = setTimeout(() => { if (call.st === 'in' && call.id === c.id) call.close('missed'); }, 13000); }
  } else if (!same) return;
  else if (o.t === 'lost' && call.caller && call.since && o.from === call.peer) call.fix();
  else if ((o.t === 'again' || o.t === 'back') && c && c.id === o.id && o.from === call.peer) await call.renew(o, c).catch(console.warn);
  else if (o.t === 'answer' && c && call.caller && call.st === 'link') { call.peer = o.from; if (await call.reply(c)) meet.send({ t: 'taken', id: o.id, to: o.from }); }
  else if (o.t === 'taken' && o.to !== me.dev && !call.caller && ['in', 'wait'].includes(call.st)) call.close('elsewhere');
  else if (o.t === 'cancel' && !call.caller) call.close('missed');
  else if (o.t === 'no' && call.caller && call.st === 'conn') { if (o.from === call.peer) call.close('ended'); }
  else if (o.t === 'no' && call.caller && call.st === 'link') { call.note('declined', o.name); if (meet.online().length < 2) call.close(); }
};

// ---- Message board
let seen = store.get('seen', 0);
function showBoard() {
  const all = board.list(), key = JSON.stringify(all.map(x => [x.m.id, x.on.length > 0, x.ev?.created_at > seen])), off = !Object.values(board.links).some(l => l.ready);
  $('stores').textContent = off && family ? t('storesOff') : ''; if (key === showBoard.key) return; showBoard.key = key;
  const o = $('msgs'), end = o.scrollHeight - o.scrollTop - o.clientHeight < 80 || !o.children.length;
  o.replaceChildren(...all.slice(-100).map(({ m, ev, on }) => {
    const li = document.createElement('li'), b = document.createElement('b'), x = document.createElement('button'), p = document.createElement('p'), s = document.createElement('small'), mine = m.from === me.dev;
    const fresh = !mine && ev?.created_at > seen; li.className = fresh ? 'new' : '';
    b.dir = p.dir = 'auto'; b.textContent = m.name || t('family'); p.textContent = m.t === 'missed' ? t('tried') : m.text;
    s.textContent = new Date(m.ts * 1000).toLocaleString('fa-IR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + (mine ? ' · ' + t(on.length ? 'sent' : 'waiting') : fresh ? ' · ' + t('isNew') : '');
    x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', t('remove')); x.onclick = () => { if (confirm(t('removeQ'))) board.remove(m.id); };
    li.append(b, x, p, s); return li;
  }));
  if (!all.length) { const li = document.createElement('li'); li.textContent = t('noMsgs'); o.append(li); }
  if (end) o.scrollTop = 1e9;
  if (!document.hidden) store.set('seen', Math.max(store.get('seen', 0), ...all.map(x => x.ev?.created_at || 0)));
}
board.change = showBoard;
$('write').onsubmit = e => { e.preventDefault(); const text = $('text').value.trim(); if (!text || !named()) return; if (!board.post({ t: 'msg', from: me.dev, name: myName(), text })) return; $('text').value = ''; $('msgs').scrollTop = 1e9; };
// A call nobody answered leaves a note, unless it was cancelled right away.
const missed = () => { if (Date.now() - rang > 10000) board.post({ t: 'missed', from: me.dev, name: me.name }); };

// ---- Buttons
const me = { dev: store.get('me') || b64u(crypto.getRandomValues(new Uint8Array(9))), name: '' }; store.set('me', me.dev);
const myName = () => { const n = $('name').value.trim(); store.set('name', n); me.name = n; return n; };
$('name').onchange = () => { myName(); meet.send({ t: 'hi' }); }; $('name').onblur = showRoom;
$('newCode').onclick = () => enter(b64u(crypto.getRandomValues(new Uint8Array(16))));
const named = () => { if ($('name').value.trim()) return true; toast(t('needName')); $('name').focus(); return false; };
$('useForm').onsubmit = e => {
  e.preventDefault(); const s = $('useInput').value.trim(), c = s.match(/#r=([\w-]{22})(?![\w-])/)?.[1] || s;
  if (!isFamily(c)) { toast(t('useBad')); return; }
  $('useInput').value = ''; enter(c);
};
$('goBack').onclick = () => enter(links[1]);
$('changeCode').onclick = () => { $('linkBox').open = false; enter(''); $('useInput').value = page() + '#r=' + links[0]; scrollTo(0, 0); }; // back to the first page
$('callBtn').onclick = () => call.start(myName(), true).catch(e => { console.error(e); call.close('failed'); });
$('linkBtn').onclick = () => call.start(myName()).catch(e => { console.error(e); call.close('failed'); });
$('yes').onclick = () => call.accept(myName()).catch(e => { console.error(e); call.close('failed'); });
$('no').onclick = () => { if (call.auto && call.caller && call.st === 'link') missed(); if (call.auto && call.id && !['live', 'conn'].includes(call.st)) meet.send({ t: call.caller ? 'cancel' : 'no', id: call.id }); call.hangup(); };
$('mute').onclick = () => call.mute(); $('cam').onclick = () => {
  const busy = call.st === 'live' || call.st === 'conn'; call.want = busy ? !call.video : !call.want;
  if (busy) call.camera(); else show();
};
$('info').onclick = () => { show.info = !show.info; show(); };
$('flip').onclick = () => call.camera(true);
async function copy(box) {
  try { await navigator.clipboard.writeText(box.value); } catch { box.focus(); box.select(); if (!document.execCommand('copy')) return; }
  toast(t('copied'));
}
$('copyFamily').onclick = () => copy($('familyLink')); $('copyMine').onclick = () => copy($('myLink'));
document.querySelectorAll('.link').forEach(e => e.onclick = () => e.select());
async function paste(s) {
  const m = s.match(/#a=([\w-]+)/); if (!m) { toast(t(/#c=/.test(s) ? 'wrongReply' : 'noPaste')); return; }
  const c = code.unpack(m[1]); if (!c) toast(t('badLink')); else if (!await call.reply(c)) toast(t('wrongReply'));
}
$('pasteBtn').onclick = async () => { let s; try { s = await navigator.clipboard.readText(); } catch { toast(t('noPaste')); $('replyBox').focus(); return; } paste(s); };
$('replyBox').oninput = e => { if (/#a=/.test(e.target.value)) paste(e.target.value); };
// Once pasting was allowed, coming back with the copied reply is enough.
addEventListener('focus', async () => {
  if (call.st !== 'link' || call.auto) return;
  try {
    if ((await navigator.permissions.query({ name: 'clipboard-read' })).state !== 'granted') return;
    const m = (await navigator.clipboard.readText()).match(/#a=([\w-]+)/); if (m) await call.reply(code.unpack(m[1]));
  } catch {}
});
let away = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { away = Date.now(); if (call.st === 'idle') board.pause(); return; }
  seen = store.get('seen', 0); board.connect();
  if (call.st !== 'idle') wake(true);
  else if (family) { if (Date.now() - away > 30000) enter(family); else meet.send({ t: 'hi', ask: 1 }); } // phones cut idle connections in the background
});
addEventListener('beforeunload', e => { if (call.st === 'live') e.preventDefault(); });

// ---- Start. Tapping the reply link on the caller's phone opens a second page, which hands the reply to the waiting one.
const tabs = new BroadcastChannel('gap');
tabs.onmessage = async e => {
  if (e.data.reply && call.st === 'link') { const c = code.unpack(e.data.reply); if (c && await call.reply(c)) tabs.postMessage({ got: c.id }); }
  if (e.data.got && e.data.got === start.waits) { start.waits = null; $('intro').textContent = t('handed'); toast(t('handed')); }
};
function start() {
  for (const k of ['group', 'msgs', 'read', 'slot', 'joined', 'setup', 'cam', 'lang', 'dev', 'key', 'members', 'ice', 'seq', 'epoch', 'nid']) localStorage.removeItem('gap.' + k); // left by earlier versions
  const [, kind, s] = location.hash.match(/^#([car])=([\w-]+)$/) || [];
  if (location.hash) history.replaceState(null, '', location.pathname);
  $('name').value = store.get('name', ''); $('home').hidden = false; words();
  if (!self.RTCPeerConnection || !navigator.mediaDevices) { $('intro').textContent = t('old'); $('callBtn').disabled = true; return; }
  const sw = navigator.serviceWorker;
  if (sw && !start.sw) {
    start.sw = true; sw.register('sw.js').catch(console.warn);
    if (sw.controller) sw.addEventListener('controllerchange', () => { if (call.st === 'idle') location.reload(); }); // a new version takes over at once
  }
  const next = kind === 'r' && isFamily(s) ? s : family; // a link always leads straight inside
  me.name = $('name').value; if (next) enter(next); else { if (links[0]) $('useInput').value = page() + '#r=' + links[0]; showRoom(); }
  if (kind === 'r' && !isFamily(s)) toast(t('badLink'));
  if (!kind || kind === 'r') return;
  const c = code.unpack(s);
  if (!c) toast(t('badLink'));
  else if (kind === 'c') call.ring(c);
  else { start.waits = c.id; tabs.postMessage({ reply: s }); setTimeout(() => { if (start.waits) { $('intro').textContent = t('noCall'); toast(t('noCall')); } }, 3000); }
}
addEventListener('pagehide', () => { meet.send({ t: 'bye' }); });
addEventListener('online', () => { if (family && call.st === 'idle') enter(family); });
addEventListener('hashchange', () => { if (call.st === 'idle') start(); else { const m = location.hash.match(/^#a=([\w-]+)$/); history.replaceState(null, '', location.pathname); if (m) paste('#a=' + m[1]); } });
start();
