'use strict';
const T = {
  fa: { app: 'گپ', name: 'نام شما', join: 'ورود', joinText: 'به گروه خانوادگی دعوت شده‌اید. نام خود را بنویسید.', createText: 'برای ورود، لینک دعوتی را که از خانواده گرفته‌اید در کروم باز کنید.',
    setup: 'راه‌اندازی گروه جدید', repo: 'مخزن خصوصی گیت‌هاب', token: 'کلید گیت‌هاب', create: 'ساختن گروه', badSetup: 'گیت‌هاب این مخزن یا کلید را نپذیرفت', notPrivate: 'این مخزن عمومی است. آن را خصوصی کنید.', noNet: 'اتصال به گیت‌هاب برقرار نشد',
    call: 'تماس', menu: 'منو', write: 'پیام…', send: 'فرستادن', answer: 'پاسخ', decline: 'رد تماس', hang: 'پایان', mute: 'بی‌صدا', camera: 'دوربین', flip: 'چرخش',
    members: 'اعضا', you: 'شما', joinedAt: 'پیوستن', seen: 'آخرین حضور', online: 'آنلاین', alone: 'فعلاً کسی آنلاین نیست', waiting: 'در انتظار ارسال', saved: 'ارسال شد', wasRead: 'خوانده شد',
    invite: 'فرستادن لینک دعوت', inviteWarn: 'هر کس این لینک را داشته باشد می‌تواند پیام‌ها را بخواند. فقط برای خانواده بفرستید.', keep: 'پیام‌ها # روز بعد از ارسال، اگر همه خوانده باشند، پاک می‌شوند؛ و در هر حال بعد از # روز.',
    renew: 'ساختن لینک جدید', renewQ: 'برای لینک جدید به یک کلید جدید گیت‌هاب نیاز دارید و گروه از نو ساخته می‌شود. ادامه می‌دهید؟', renewText: 'کلید قبلی را در گیت‌هاب حذف کنید، یک کلید جدید بسازید و اینجا وارد کنید.', switchQ: 'این لینک برای گروه دیگری است. به آن بروید؟ پیام‌های گروه فعلی از این گوشی پاک می‌شوند. فقط اگر لینک را از خانواده گرفته‌اید ادامه دهید.',
    test: 'تست اتصال', leave: 'خروج از گروه', leaveQ: 'از گروه خارج شوید و پیام‌های این گوشی پاک شوند؟', close: 'بستن', copied: 'کپی شد', other: 'English',
    off: 'در حال اتصال…', badKey: 'کلید گیت‌هاب کار نمی‌کند', sMic: 'لطفاً اجازهٔ میکروفون بدهید', sOut: 'در حال زنگ زدن…', sIn: 'تماس ورودی', sWait: 'در حال اتصال…', sConn: 'در حال اتصال…', sLive: 'وصل شد', weak: 'اتصال ضعیف', family: 'خانواده',
    noMic: 'میکروفون در دسترس نیست', noCam: 'دوربین در دسترس نیست', noAnswer: 'کسی پاسخ نداد', ended: 'تماس پایان یافت', failed: 'تماس وصل نشد', missed: 'تماس بی‌پاسخ', declined: 'تماس را رد کرد', elsewhere: 'شخص دیگری پاسخ داد', old: 'لطفاً کروم را به‌روز کنید یا لینک را در کروم باز کنید.' },
  en: { app: 'Gap', name: 'Your name', join: 'Join', joinText: 'You were invited to a family group. Enter your name.', createText: 'To join, open the invite link from your family in Chrome.',
    setup: 'Set up a new group', repo: 'Private GitHub repository', token: 'GitHub key', create: 'Create group', badSetup: 'GitHub did not accept this repository or key', notPrivate: 'This repository is public. Make it private.', noNet: 'Could not reach GitHub',
    call: 'Call', menu: 'Menu', write: 'Message…', send: 'Send', answer: 'Answer', decline: 'Decline', hang: 'End', mute: 'Mute', camera: 'Camera', flip: 'Flip',
    members: 'Members', you: 'you', joinedAt: 'Joined', seen: 'Last seen', online: 'Online', alone: 'Nobody else is online', waiting: 'waiting to send', saved: 'sent', wasRead: 'read',
    invite: 'Send invite link', inviteWarn: 'Anyone with this link can read the messages. Send it only to family.', keep: 'Messages are deleted # days after sending if everyone has read them, and after # days in any case.',
    renew: 'Make a new link', renewQ: 'A new link needs a new GitHub key, and the group starts again empty. Continue?', renewText: 'Delete the old key on GitHub, make a new one and enter it here.', switchQ: 'This link is for a different group. Move to it? Messages of the current group are removed from this phone. Continue only if the link came from your family.',
    test: 'Connection test', leave: 'Leave group', leaveQ: 'Leave the group and delete the messages on this phone?', close: 'Close', copied: 'Copied', other: 'فارسی',
    off: 'Connecting…', badKey: 'The GitHub key does not work', sMic: 'Please allow the microphone', sOut: 'Ringing…', sIn: 'Incoming call', sWait: 'Connecting…', sConn: 'Connecting…', sLive: 'Connected', weak: 'Weak connection', family: 'Family',
    noMic: 'Microphone not available', noCam: 'Camera not available', noAnswer: 'No answer', ended: 'Call ended', failed: 'Could not connect the call', missed: 'Missed call', declined: 'declined', elsewhere: 'Someone else answered', old: 'Please update Chrome, or open the link in Chrome.' }
};
const $ = id => document.getElementById(id);
const me = { dev: store.get('dev') || uid(), name: store.get('name', ''), joined: store.get('joined', 0) };
store.set('dev', me.dev);
let lang = store.get('lang', 'fa'), g = store.get('group'), lock = null, bell = null;
const t = k => T[lang][k];

function toast(s) { $('toast').textContent = s; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 4000); }
function words() {
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr'; document.title = t('app');
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t));
  document.querySelectorAll('.lang').forEach(e => e.textContent = t('other'));
  $('menuBtn').setAttribute('aria-label', t('menu')); $('text').placeholder = t('write'); $('text').setAttribute('aria-label', t('write'));
  $('joinText').textContent = t(g ? 'joinText' : 'createText'); $('keep').textContent = t('keep').replace('#', GAP.keepRead.toLocaleString(lang)).replace('#', GAP.keepMax.toLocaleString(lang));
  showState(); showCall();
}
document.querySelectorAll('.lang').forEach(e => e.onclick = () => { lang = lang === 'fa' ? 'en' : 'fa'; store.set('lang', lang); words(); draw(); people(); });

// ---- Messages
function line(m) {
  const li = document.createElement('li'), mine = m.from === me.dev; if (mine) li.className = 'me';
  if (!mine) { const b = document.createElement('b'); b.textContent = m.name; b.dir = 'auto'; li.append(b); }
  const p = document.createElement('p'); p.dir = 'auto'; p.textContent = m.t === 'missed' ? t('missed') : m.text; li.append(p);
  const s = document.createElement('small');
  s.textContent = when(m.at || m.ts) + (mine ? ' · ' + t(!m.c ? 'waiting' : net.seenBy(m) ? 'wasRead' : 'saved') : '');
  li.append(s); return li;
}
const when = x => new Date(x).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-GB', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
function draw() {
  const key = JSON.stringify([lang, net.msgs.map(m => [m.id, m.c, net.seenBy(m)])]); if (key === draw.key) return;
  const o = $('msgs'), end = !draw.key || o.scrollHeight - o.scrollTop - o.clientHeight < 150; draw.key = key;
  o.replaceChildren(...net.msgs.slice(-300).map(line)); if (end) o.scrollTop = 1e9;
}
function people() {
  const row = (name, ...notes) => {
    const li = document.createElement('li'), a = document.createElement('span'); a.dir = 'auto'; a.textContent = name; li.append(a);
    for (const n of notes) { const s = document.createElement('small'); s.textContent = n; li.append(s); }
    return li;
  };
  const on = new Set(net.online().map(o => o.dev));
  $('members').replaceChildren(row(me.name + ' (' + t('you') + ')', t('joinedAt') + ': ' + when(me.joined)),
    ...Object.values(net.others).sort((a, b) => b.joined - a.joined).map(o => row(o.name, t('joinedAt') + ': ' + when(o.joined), on.has(o.dev) ? t('online') : t('seen') + ': ' + when(o.at))));
}
function showState() {
  const on = net.online();
  $('state').textContent = [401, 403, 404].includes(net.error) ? t('badKey') : !net.ok ? t('off') : on.length ? t('online') + ': ' + on.map(o => o.name).join('، ') : t('alone');
  $('callBtn').disabled = !net.ok || !on.length;
}
net.onchange = () => { showState(); draw(); if ($('menu').open) people(); };
let sigs = Promise.resolve();
net.onsignal = o => { sigs = sigs.then(() => call.signal(o)).catch(console.error); };
$('form').onsubmit = e => {
  e.preventDefault();
  const text = $('text').value.trim(); if (!text) return;
  $('text').value = ''; $('text').focus(); net.post({ t: 'msg', text }); $('msgs').scrollTop = 1e9;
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
call.missed = () => net.post({ t: 'missed' });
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

// ---- Menu
const copy = async s => { try { await navigator.clipboard.writeText(s); toast(t('copied')); } catch { prompt('', s); } };
$('menuBtn').onclick = () => { people(); $('menu').showModal(); }; $('close').onclick = () => $('menu').close();
$('invite').onclick = async () => {
  const url = location.origin + location.pathname + '#g=' + group.pack(g); $('menu').close();
  if (navigator.share) try { await navigator.share({ url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  copy(url);
};
// A new link needs a new GitHub key, because the old link contains the old one.
$('renew').onclick = () => { if (confirm(t('renewQ'))) { store.set('setup', 1); location.reload(); } };
$('leave').onclick = () => {
  if (!confirm(t('leaveQ'))) return;
  Object.keys(localStorage).filter(k => k.startsWith('gap.')).forEach(k => localStorage.removeItem(k)); location.reload();
};

// ---- Start
function use(next) {
  for (const k of ['msgs', 'read', 'slot', 'joined', 'setup']) localStorage.removeItem('gap.' + k);
  store.set('group', next); location.reload();
}
const named = () => { me.name = $('name').value.trim(); if (!me.name) { $('name').focus(); return false; } store.set('name', me.name); return true; };
$('go').onclick = () => { if (named()) open(); };
$('setupBtn').onclick = () => { $('setup').hidden = false; $('setupBtn').hidden = true; };
$('setup').onsubmit = async e => {
  e.preventDefault(); if (!named()) return;
  $('create').disabled = true;
  try { use(await createGroup($('repo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, ''), $('token').value.trim())); }
  catch (x) { console.warn(x.message); toast(t(x.status === 'public' ? 'notPrivate' : x.status ? 'badSetup' : 'noNet')); }
  $('create').disabled = false;
};
async function open() {
  $('join').hidden = true; $('chat').hidden = false;
  navigator.storage?.persist?.();
  if (!me.joined) { me.joined = Date.now(); store.set('joined', me.joined); }
  await box.init(g.k); draw(); net.start(g);
  addEventListener('online', () => net.kick());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { net.stale = true; net.beat = 0; net.kick(); if (call.st !== 'idle') wake(true); }
    else if (call.st === 'idle') { net.flush(true).catch(() => {}); }
  });
}
(async () => {
  const link = group.unpack(location.hash.match(/^#g=([\w-]+)$/)?.[1] || '');
  if (location.hash) history.replaceState(null, '', location.pathname);
  addEventListener('hashchange', () => location.reload());
  if (link && JSON.stringify(link) !== JSON.stringify(g) && (!g || !me.name || confirm(t('switchQ')))) { use(link); return; }
  $('name').value = me.name; words();
  if (!self.CompressionStream || !self.RTCPeerConnection || !self.isSecureContext) { $('join').hidden = false; $('nameBox').hidden = $('go').hidden = $('setupBtn').hidden = true; $('joinText').textContent = t('old'); return; }
  navigator.serviceWorker?.register('sw.js').catch(console.warn);
  const setup = store.get('setup'); store.set('setup', 0);
  if (g && me.name && !setup) { await open(); return; }
  $('join').hidden = false; $('go').hidden = !g || !!setup;
  if (g) $('setupBtn').hidden = true;
  if (setup) { $('setup').hidden = false; $('repo').value = g?.r || ''; $('joinText').textContent = t('renewText'); }
})();
