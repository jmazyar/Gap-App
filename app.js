'use strict';
const T = {
  fa: { app: 'گپ', other: 'English', name: 'نام شما', start: 'شروع تماس', test: 'تست اتصال', intro: 'تماس صوتی و تصویری مستقیم، بدون ثبت‌نام.',
    how1: 'لینک تماس را با هر پیام‌رسانی بفرستید.', how2: 'طرف مقابل آن را در کروم باز می‌کند، پاسخ می‌دهد و لینک پاسخ را برایتان می‌فرستد.', how3: 'پاسخ را اینجا بچسبانید تا تماس وصل شود.',
    answer: 'پاسخ', decline: 'رد تماس', cancel: 'لغو', hang: 'پایان', mute: 'بی‌صدا', camera: 'دوربین', flip: 'چرخش', family: 'خانواده',
    sMic: 'لطفاً اجازهٔ میکروفون بدهید', sMake: 'در حال آماده‌سازی…', sLink: 'منتظر پاسخ', sIn: 'می‌خواهد با شما تماس بگیرد', sWait: 'منتظر وصل شدن تماس', sConn: 'در حال اتصال…', sLive: 'وصل شد', weak: 'اتصال ضعیف',
    callStep: '۱. این لینک را بفرستید و این صفحه را باز نگه دارید.', shareCall: 'فرستادن لینک تماس', step2: '۲. پاسخی را که می‌گیرید کپی کنید و اینجا بچسبانید.', paste: 'چسباندن پاسخ', replyBox: 'لینک پاسخ',
    replyStep: 'پاسخ را برای تماس‌گیرنده بفرستید و به این صفحه برگردید. تماس خودش وصل می‌شود.', shareReply: 'فرستادن پاسخ', callText: 'برای تماس با من این لینک را در کروم باز کنید:', replyText: 'پاسخ تماس. این پیام را کپی کنید و در صفحهٔ تماس بچسبانید:',
    wrongReply: 'این پاسخ برای این تماس نیست', noPaste: 'پاسخ را در کادر بچسبانید', handed: 'پاسخ رسید. به صفحهٔ تماس برگردید.', noCall: 'تماسی در این مرورگر منتظر پاسخ نیست. پاسخ را کپی کنید و در صفحهٔ تماس بچسبانید.', badLink: 'لینک درست نیست یا کامل کپی نشده است', copied: 'کپی شد. آن را در پیام بچسبانید.',
    noMic: 'میکروفون در دسترس نیست', noCam: 'دوربین در دسترس نیست', ended: 'تماس پایان یافت', failed: 'تماس مستقیم وصل نشد. با وای‌فای و یک لینک تازه دوباره امتحان کنید.', old: 'لطفاً کروم را به‌روز کنید یا لینک را در کروم باز کنید.' },
  en: { app: 'Gap', other: 'فارسی', name: 'Your name', start: 'Start a call', test: 'Connection test', intro: 'Direct voice and video calls, no sign-up.',
    how1: 'Send the call link with any messenger.', how2: 'The other person opens it in Chrome, answers, and sends you a reply link.', how3: 'Paste the reply here and the call connects.',
    answer: 'Answer', decline: 'Decline', cancel: 'Cancel', hang: 'End', mute: 'Mute', camera: 'Camera', flip: 'Flip', family: 'Family',
    sMic: 'Please allow the microphone', sMake: 'Preparing…', sLink: 'Waiting for the reply', sIn: 'wants to call you', sWait: 'Waiting for the call to connect', sConn: 'Connecting…', sLive: 'Connected', weak: 'Weak connection',
    callStep: '1. Send this link and keep this page open.', shareCall: 'Send call link', step2: '2. Copy the reply you receive and paste it here.', paste: 'Paste reply', replyBox: 'Reply link',
    replyStep: 'Send the reply to the caller and come back to this page. The call connects by itself.', shareReply: 'Send reply', callText: 'To call with me, open this link in Chrome:', replyText: 'Call reply. Copy this message and paste it into the call page:',
    wrongReply: 'This reply is not for this call', noPaste: 'Paste the reply into the box', handed: 'Reply received. Go back to the call page.', noCall: 'No call is waiting for a reply in this browser. Copy the reply and paste it into the call page.', badLink: 'The link is wrong or was not copied completely', copied: 'Copied. Paste it into a message.',
    noMic: 'Microphone not available', noCam: 'Camera not available', ended: 'Call ended', failed: 'A direct call was not possible. Try again on Wi-Fi with a new link.', old: 'Please update Chrome, or open the link in Chrome.' }
};
const $ = id => document.getElementById(id);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('gap.' + k)) ?? d; } catch { return d; } }, set(k, v) { localStorage.setItem('gap.' + k, JSON.stringify(v)); } };
let lang = store.get('lang', 'fa'), lock = null, bell = null;
call.want = store.get('cam', true);
const t = k => T[lang][k];

function toast(s) { $('toast').textContent = s; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 6000); }
function words() {
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr'; document.title = t('app');
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t));
  $('replyBox').placeholder = t('replyBox'); $('replyBox').setAttribute('aria-label', t('replyBox')); show();
}
$('lang').onclick = () => { lang = lang === 'fa' ? 'en' : 'fa'; store.set('lang', lang); words(); };

function show() {
  const s = call.st, busy = s === 'live' || s === 'conn', step = s === 'link' || s === 'wait';
  $('call').hidden = s === 'idle'; $('home').inert = s !== 'idle'; if (!busy) $('stats').textContent = '';
  $('peer').textContent = call.name || t('app');
  $('cs').textContent = s === 'idle' ? '' : t('s' + s[0].toUpperCase() + s.slice(1));
  $('steps').hidden = !step; $('paste').hidden = s !== 'link'; if (s !== 'link') $('replyBox').value = '';
  $('step1').textContent = t(s === 'link' ? 'callStep' : 'replyStep'); $('share').textContent = t(s === 'link' ? 'shareCall' : 'shareReply');
  $('yes').hidden = s !== 'in'; $('mute').hidden = !busy; $('cam').hidden = !busy && !step && s !== 'in'; $('flip').hidden = !busy || !call.video;
  $('no').textContent = t(s === 'in' ? 'decline' : busy ? 'hang' : 'cancel');
  $('mute').setAttribute('aria-pressed', !!call.muted); $('cam').setAttribute('aria-pressed', busy ? !!call.video : call.want);
  $('rv').hidden = !busy || !call.theirs; $('lv').hidden = !call.video;
  if ($('ra').srcObject !== (call.remote || null)) $('ra').srcObject = $('rv').srcObject = call.remote || null;
  if (call.video !== $('lv').track) { $('lv').track = call.video; $('lv').srcObject = call.video ? new MediaStream([call.video]) : null; }
  if (call.remote) { $('ra').play().catch(() => {}); $('rv').play().catch(() => {}); }
  sound(s); wake(s !== 'idle');
}
call.on = show;
call.note = k => toast(t(k));
call.stats = x => { $('stats').textContent = Math.floor(x.sec / 60) + ':' + String(Math.floor(x.sec % 60)).padStart(2, '0') + ' · ' + x.mb.toFixed(1) + ' MB' + (x.bad ? ' · ' + t('weak') : ''); };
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

// ---- Buttons
const myName = () => { const n = $('name').value.trim(); store.set('name', n); return n; };
$('callBtn').onclick = () => call.start(myName()).catch(e => { console.error(e); call.close('failed'); });
$('yes').onclick = () => call.accept(myName()).catch(e => { console.error(e); call.close('failed'); });
$('no').onclick = () => call.hangup();
$('mute').onclick = () => call.mute(); $('cam').onclick = () => {
  const busy = call.st === 'live' || call.st === 'conn'; call.want = busy ? !call.video : !call.want; store.set('cam', call.want);
  if (busy) call.camera(); else show();
};
$('flip').onclick = () => call.camera(true);
$('share').onclick = async () => {
  const asks = call.st === 'link', text = t(asks ? 'callText' : 'replyText') + '\n' + location.origin + location.pathname + (asks ? '#c=' : '#a=') + call.mine;
  if (navigator.share) try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast(t('copied')); } catch { prompt('', text); }
};
async function paste(s) {
  const m = s.match(/#a=([\w-]+)/); if (!m) { toast(t(/#c=/.test(s) ? 'wrongReply' : 'noPaste')); return; }
  const c = code.unpack(m[1]); if (!c) toast(t('badLink')); else if (!await call.reply(c)) toast(t('wrongReply'));
}
$('pasteBtn').onclick = async () => { let s; try { s = await navigator.clipboard.readText(); } catch { toast(t('noPaste')); $('replyBox').focus(); return; } paste(s); };
$('replyBox').oninput = e => { if (/#a=/.test(e.target.value)) paste(e.target.value); };
// Once pasting was allowed, coming back with the copied reply is enough.
addEventListener('focus', async () => {
  if (call.st !== 'link') return;
  try {
    if ((await navigator.permissions.query({ name: 'clipboard-read' })).state !== 'granted') return;
    const m = (await navigator.clipboard.readText()).match(/#a=([\w-]+)/); if (m) await call.reply(code.unpack(m[1]));
  } catch {}
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && call.st !== 'idle') wake(true); });
addEventListener('beforeunload', e => { if (call.st === 'live') e.preventDefault(); });

// ---- Start. Tapping the reply link on the caller's phone opens a second page, which hands the reply to the waiting one.
const tabs = new BroadcastChannel('gap');
tabs.onmessage = async e => {
  if (e.data.reply && call.st === 'link') { const c = code.unpack(e.data.reply); if (c && await call.reply(c)) tabs.postMessage({ got: c.id }); }
  if (e.data.got && e.data.got === start.waits) { start.waits = null; $('intro').textContent = t('handed'); toast(t('handed')); }
};
function start() {
  for (const k of ['group', 'msgs', 'read', 'slot', 'joined', 'setup', 'dev', 'key', 'members', 'ice', 'seq', 'epoch', 'nid']) localStorage.removeItem('gap.' + k); // left by earlier versions
  const [, kind, s] = location.hash.match(/^#([ca])=([\w-]+)$/) || [];
  if (location.hash) history.replaceState(null, '', location.pathname);
  $('name').value = store.get('name', ''); $('home').hidden = false; words();
  if (!self.RTCPeerConnection || !navigator.mediaDevices) { $('intro').textContent = t('old'); $('callBtn').disabled = true; return; }
  navigator.serviceWorker?.register('sw.js').catch(console.warn);
  if (!kind) return;
  const c = code.unpack(s);
  if (!c) toast(t('badLink'));
  else if (kind === 'c') call.ring(c);
  else { start.waits = c.id; tabs.postMessage({ reply: s }); setTimeout(() => { if (start.waits) { $('intro').textContent = t('noCall'); toast(t('noCall')); } }, 3000); }
}
addEventListener('hashchange', () => { if (call.st === 'idle') start(); else { const m = location.hash.match(/^#a=([\w-]+)$/); history.replaceState(null, '', location.pathname); if (m) paste('#a=' + m[1]); } });
start();
