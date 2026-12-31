'use strict';
const T = {
  fa: { app: 'گپ', name: 'نام شما', join: 'ورود', create: 'ساختن گروه خانوادگی', joinText: 'به گروه خانوادگی دعوت شده‌اید. نام خود را بنویسید.', createText: 'یک گروه خصوصی بسازید و لینک آن را برای خانواده بفرستید. اگر دعوت شده‌اید، لینک دعوت را در کروم باز کنید.',
    call: 'تماس', menu: 'منو', notify: 'روشن کردن اعلان پیام و تماس', write: 'پیام…', send: 'فرستادن', answer: 'پاسخ', decline: 'رد تماس', hang: 'پایان', mute: 'بی‌صدا', camera: 'دوربین', flip: 'چرخش',
    members: 'اعضا', you: 'شما', joined: 'به گروه پیوست', joinedAt: 'پیوستن', seen: 'آخرین حضور', renew: 'ساختن لینک جدید', renewQ: 'یک گروه جدید با لینک جدید ساخته می‌شود و شما به آن می‌روید. پیام‌های این گوشی می‌مانند. سپس باید لینک جدید را فقط برای افراد مورد اعتماد بفرستید. ادامه می‌دهید؟', switchQ: 'این لینک برای گروه دیگری است. به گروه جدید بروید؟ پیام‌های این گوشی می‌مانند. فقط اگر لینک را از خانواده گرفته‌اید ادامه دهید.', invite: 'فرستادن لینک دعوت', inviteWarn: 'هر کس این لینک را داشته باشد می‌تواند پیام‌ها را بخواند. فقط برای خانواده بفرستید.', test: 'تست اتصال', code: 'کپی کد سرور', leave: 'خروج از گروه و پاک کردن پیام‌ها', leaveQ: 'همهٔ پیام‌های این گوشی پاک شود و از گروه خارج شوید؟', close: 'بستن', copied: 'کپی شد', other: 'English',
    on: 'وصل', off: 'در حال اتصال…', sMic: 'لطفاً اجازهٔ میکروفون بدهید', sOut: 'در حال زنگ زدن…', sIn: 'تماس ورودی', sWait: 'در حال اتصال…', sConn: 'در حال اتصال…', sLive: 'وصل شد', weak: 'اتصال ضعیف', family: 'خانواده',
    noMic: 'میکروفون در دسترس نیست', noCam: 'دوربین در دسترس نیست', noAnswer: 'کسی پاسخ نداد', ended: 'تماس پایان یافت', failed: 'تماس وصل نشد', missed: 'تماس بی‌پاسخ', declined: 'تماس را رد کرد', elsewhere: 'شخص دیگری پاسخ داد', denied: 'اجازهٔ اعلان داده نشد', old: 'لطفاً کروم را به‌روز کنید یا لینک را در کروم باز کنید.' },
  en: { app: 'Gap', name: 'Your name', join: 'Join', create: 'Create family group', joinText: 'You were invited to a family group. Enter your name.', createText: 'Create a private group and send its link to your family. If you were invited, open the invite link in Chrome.',
    call: 'Call', menu: 'Menu', notify: 'Turn on message and call alerts', write: 'Message…', send: 'Send', answer: 'Answer', decline: 'Decline', hang: 'End', mute: 'Mute', camera: 'Camera', flip: 'Flip',
    members: 'Members', you: 'you', joined: 'joined the group', joinedAt: 'Joined', seen: 'Last seen', renew: 'Make a new link', renewQ: 'This makes a new group with a new link and moves you to it. Messages on this phone stay. You then need to send the new link only to people you trust. Continue?', switchQ: 'This link is for a different group. Move to the new group? Messages on this phone stay. Continue only if the link came from your family.', invite: 'Send invite link', inviteWarn: 'Anyone with this link can read the messages. Send it only to family.', test: 'Connection test', code: 'Copy server code', leave: 'Leave group and delete messages', leaveQ: 'Delete all messages on this phone and leave the group?', close: 'Close', copied: 'Copied', other: 'فارسی',
    on: 'Connected', off: 'Connecting…', sMic: 'Please allow the microphone', sOut: 'Ringing…', sIn: 'Incoming call', sWait: 'Connecting…', sConn: 'Connecting…', sLive: 'Connected', weak: 'Weak connection', family: 'Family',
    noMic: 'Microphone not available', noCam: 'Camera not available', noAnswer: 'No answer', ended: 'Call ended', failed: 'Could not connect the call', missed: 'Missed call', declined: 'declined', elsewhere: 'Someone else answered', denied: 'Alerts were not allowed', old: 'Please update Chrome, or open the link in Chrome.' }
};
const $ = id => document.getElementById(id);
const me = { dev: store.get('dev') || uid(), name: store.get('name', '') };
store.set('dev', me.dev);
let lang = store.get('lang', 'fa'), secret = store.get('key', ''), lock = null, bell = null;
const t = k => T[lang][k];

function toast(s) { $('toast').textContent = s; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 4000); }
function words() {
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr'; document.title = t('app');
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t));
  document.querySelectorAll('.lang').forEach(e => e.textContent = t('other'));
  $('menuBtn').setAttribute('aria-label', t('menu')); $('text').placeholder = t('write'); $('text').setAttribute('aria-label', t('write'));
  $('joinText').textContent = t(secret ? 'joinText' : 'createText'); $('go').textContent = t(secret ? 'join' : 'create');
  showState(); showCall();
}
document.querySelectorAll('.lang').forEach(e => e.onclick = () => { lang = lang === 'fa' ? 'en' : 'fa'; store.set('lang', lang); words(); if (db.d) { draw(); people(); } });

// ---- Chat
function line(m) {
  const li = document.createElement('li'), mine = m.from === me.dev; li.id = 'm' + m.id; if (mine) li.className = 'me';
  if (!mine) { const b = document.createElement('b'); b.textContent = m.name; b.dir = 'auto'; li.append(b); }
  const p = document.createElement('p'); p.dir = 'auto'; p.textContent = m.t === 'missed' || m.t === 'joined' ? t(m.t) : m.text; li.append(p);
  const s = document.createElement('small'), d = new Date(m.ts);
  s.textContent = d.toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-GB', { ...(Date.now() - d > 72e6 ? { month: 'short', day: 'numeric' } : {}), hour: '2-digit', minute: '2-digit' }) + (mine ? (m.w || m.k ? ' ✓' : ' …') : '');
  li.append(s); return li;
}
async function draw() { $('msgs').replaceChildren(...(await db.all()).slice(-200).map(line)); $('msgs').scrollTop = 1e9; }
function add(m) { const o = $('msgs'), end = o.scrollHeight - o.scrollTop - o.clientHeight < 150; o.append(line(m)); if (end || m.from === me.dev) o.scrollTop = 1e9; }
async function post(m, later) {
  m = { id: uid(), from: me.dev, name: me.name, ts: Date.now(), ...m };
  await db.put({ ...m }); add(m); if (!later) push(m); // otherwise sent as soon as a connection opens
}
function push(m, only) {
  const { n, w, k, old, ...o } = m;
  return net.send(o, { keep: true, push: m.k ? undefined : 'msg', only });
}
// Join history. Phones exchange their lists ("hi" when the app opens, "here" as the answer),
// so a join is still learned by someone who was away when it happened.
function learn(dev, name, joined, at) {
  if (dev === me.dev) return;
  const all = store.get('members', {}), o = all[dev] || {}, now = Date.now(), first = [o.joined, joined].filter(Boolean);
  at = Math.min(now, at || 0);
  all[dev] = { name: at >= (o.at || 0) ? name : o.name, at: Math.max(at, o.at || 0), joined: first.length ? Math.min(now, ...first) : 0 };
  store.set('members', all); if ($('menu').open) people();
}
function people() {
  const when = x => new Date(x).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const row = (name, joined, at) => {
    const li = document.createElement('li'), a = document.createElement('span'); a.dir = 'auto'; a.textContent = name; li.append(a);
    for (const [k, v] of [['joinedAt', joined], ['seen', at]]) if (v) { const s = document.createElement('small'); s.textContent = t(k) + ': ' + when(v); li.append(s); }
    return li;
  };
  $('members').replaceChildren(row(me.name + ' (' + t('you') + ')', store.get('joined', 0)),
    ...Object.values(store.get('members', {})).sort((a, b) => b.joined - a.joined).map(m => row(m.name, m.joined, m.at)));
}
function greet(k) {
  const list = Object.entries(store.get('members', {})).sort((a, b) => b[1].at - a[1].at).slice(0, 30).map(([d, m]) => [d, m.name, m.joined, m.at]);
  return net.send({ id: uid(), t: k, from: me.dev, name: me.name, joined: store.get('joined', 0), list });
}
const greeted = new Set();
net.onmsg = async o => {
  learn(o.from, o.name, o.t === 'joined' ? o.ts : o.joined, o.ts || Date.now());
  if (o.t === 'hi' || o.t === 'here') { for (const x of o.list || []) learn(...x); if (o.t === 'hi' && o.from !== me.dev) greet('here'); return; }
  if (['msg', 'missed', 'joined'].includes(o.t)) {
    if (await db.has(o.id)) return;
    await db.put(o); add(o);
    if (document.hidden && o.from !== me.dev) navigator.vibrate?.(200);
  } else if (o.from !== me.dev) sigs = sigs.then(() => call.signal(o)).catch(console.error);
};
let sigs = Promise.resolve();
// w = saved by the Worker, k = accepted by ntfy
net.onack = async (id, via) => {
  const m = (await db.all()).find(x => x.id === id); if (!m) return;
  m[via === 'w' ? 'w' : 'k'] = 1; await db.put(m); $('m' + id)?.replaceWith(line(m));
};
net.onstate = showState;
net.onhello = async h => {
  const route = h.epoch ? 'w' : 'n';
  if (!greeted.has(route)) { greeted.add(route); greet('hi'); }
  for (const m of await db.all()) if (m.from === me.dev && !m.w && !m.old) {
    if (h.epoch) await push(m, 'w'); else if (!m.k) await push(m);
  }
  if (h.vapid) { net.vapid = h.vapid; subscribe().catch(console.warn); }
};
function showState() { $('state').textContent = t(net.up() ? 'on' : 'off'); }

$('form').onsubmit = e => {
  e.preventDefault();
  const text = $('text').value.trim(); if (!text) return;
  $('text').value = ''; $('text').focus(); post({ t: 'msg', text });
};
$('text').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); $('form').requestSubmit(); } };

// ---- Calls
function showCall() {
  const s = call.st, busy = s === 'live' || s === 'conn';
  $('call').hidden = s === 'idle'; if (s === 'idle') { $('stats').textContent = ''; }
  $('peer').textContent = call.name || t('family');
  $('cs').textContent = s === 'idle' ? '' : t('s' + s[0].toUpperCase() + s.slice(1));
  $('yes').hidden = s !== 'in'; $('mute').hidden = $('cam').hidden = !busy; $('flip').hidden = !busy || !call.video;
  $('no').textContent = t(s === 'in' ? 'decline' : 'hang');
  $('mute').setAttribute('aria-pressed', !!call.muted); $('cam').setAttribute('aria-pressed', !!call.video);
  $('rv').hidden = !call.theirs; $('lv').hidden = !call.video;
  if ($('ra').srcObject !== (call.remote || null)) { $('ra').srcObject = $('rv').srcObject = call.remote || null; }
  if (call.video !== $('lv').track) { $('lv').track = call.video; $('lv').srcObject = call.video ? new MediaStream([call.video]) : null; }
  if (call.remote) { $('ra').play().catch(() => {}); $('rv').play().catch(() => {}); }
  sound(s); wake(s !== 'idle');
}
call.on = showCall;
call.note = (k, who) => toast((who ? who + ' ' : '') + t(k));
call.stats = x => { $('stats').textContent = Math.floor(x.sec / 60) + ':' + String(Math.floor(x.sec % 60)).padStart(2, '0') + ' · ' + x.mb.toFixed(1) + ' MB' + (x.bad ? ' · ' + t('weak') : ''); };
call.missed = () => post({ t: 'missed' });
function sound(s) {
  const kind = s === 'in' ? 'in' : s === 'out' ? 'out' : ''; if (sound.k === kind) return; sound.k = kind;
  clearInterval(bell); navigator.vibrate?.(0); if (!kind) return;
  const beep = () => {
    if (kind === 'in') navigator.vibrate?.([500, 200, 500]);
    try {
      const c = sound.c ||= new AudioContext(); c.resume();
      for (const [i, f] of (kind === 'in' ? [660, 880, 660, 880] : [425]).entries()) {
        const o = c.createOscillator(), g = c.createGain(), at = c.currentTime + i * .25, len = kind === 'in' ? .22 : 1;
        o.frequency.value = f; g.gain.setValueAtTime(kind === 'in' ? .3 : .08, at); g.gain.linearRampToValueAtTime(0, at + len); o.connect(g).connect(c.destination); o.start(at); o.stop(at + len);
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
$('callBtn').onclick = () => call.start();
$('yes').onclick = () => call.accept(); $('no').onclick = () => call.hangup();
$('mute').onclick = () => call.mute(); $('cam').onclick = () => call.camera(); $('flip').onclick = () => call.camera(true);

// ---- Notifications
async function subscribe() {
  if (!net.vapid || !('PushManager' in self) || Notification.permission !== 'granted') return;
  const pm = (await navigator.serviceWorker.ready).pushManager; let s = await pm.getSubscription();
  if (s && b64u(s.options.applicationServerKey) !== net.vapid) { await s.unsubscribe(); s = null; }
  s ||= await pm.subscribe({ userVisibleOnly: true, applicationServerKey: unb64(net.vapid) });
  if (net.w?.readyState === 1) net.w.send(JSON.stringify({ op: 'sub', dev: me.dev, endpoint: s.endpoint }));
}
$('notify').onclick = async () => { if (await Notification.requestPermission() !== 'granted') toast(t('denied')); $('notify').hidden = true; subscribe().catch(console.warn); };

// ---- Menu
const copy = async s => { try { await navigator.clipboard.writeText(s); toast(t('copied')); } catch { prompt('', s); } };
$('menuBtn').onclick = () => { people(); $('menu').showModal(); }; $('close').onclick = () => $('menu').close();
$('invite').onclick = async () => {
  const url = location.origin + location.pathname + '#k=' + secret; $('menu').close();
  if (navigator.share) try { await navigator.share({ url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  copy(url);
};
$('renew').onclick = () => {
  if (!confirm(t('renewQ'))) return;
  store.set('showMenu', 1); move(b64u(crypto.getRandomValues(new Uint8Array(32))));
};
// The change itself happens at the next start, when no connection to the old group is open.
function move(key) { store.set('next', key); location.reload(); }
async function moved() {
  secret = store.get('next'); await db.init();
  for (const m of await db.all()) if (!m.old) await db.put({ ...m, old: 1 }); // never resend these to the new group
  for (const k of ['seq', 'epoch', 'nid', 'members', 'joined']) localStorage.removeItem('gap.' + k);
  store.set('key', secret); store.set('fresh', 1); localStorage.removeItem('gap.next');
}
$('code').onclick = () => { $('menu').close(); copy(box.room); };
$('leave').onclick = async () => {
  if (!confirm(t('leaveQ'))) return;
  await db.clear(); Object.keys(localStorage).filter(k => k.startsWith('gap.')).forEach(k => localStorage.removeItem(k)); location.reload();
};

// ---- Start
$('go').onclick = async () => {
  const n = $('name').value.trim(); if (!n) { $('name').focus(); return; }
  me.name = n; store.set('name', n);
  if (!secret) secret = b64u(crypto.getRandomValues(new Uint8Array(32)));
  store.set('key', secret); store.set('fresh', 1); await open();
};
async function open() {
  $('join').hidden = true; $('chat').hidden = false;
  navigator.storage?.persist?.();
  await box.init(secret); if (!db.d) await db.init(); await draw();
  $('notify').hidden = !GAP.worker || !('Notification' in self) || Notification.permission !== 'default';
  if (store.get('fresh')) { store.set('joined', Date.now()); await post({ t: 'joined' }, true); store.set('fresh', 0); }
  net.start();
  if (store.get('showMenu')) { store.set('showMenu', 0); people(); $('menu').showModal(); }
  addEventListener('online', () => net.kick());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { net.kick(); if (call.st !== 'idle') wake(true); } });
}
(async () => {
  const k = location.hash.match(/^#k=([\w-]{43})$/)?.[1];
  if (store.get('next')) await moved();
  if (k) {
    history.replaceState(null, '', location.pathname);
    if (!secret) secret = k; else if (k !== secret && confirm(t('switchQ'))) { move(k); return; }
  }
  addEventListener('hashchange', () => location.reload());
  $('name').value = me.name; words();
  if (!self.CompressionStream || !self.RTCPeerConnection || !self.isSecureContext) { $('join').hidden = false; $('nameBox').hidden = $('go').hidden = true; $('joinText').textContent = t('old'); return; }
  navigator.serviceWorker?.register('sw.js').catch(console.warn);
  if (secret && me.name && store.get('key')) await open(); else $('join').hidden = false;
})();
