import * as C from './core.js';
import * as F from './forms.js';
import { $, I, btn, toast, toastTap, closeSheet, sheet } from './ui.js';
import { V, intro, readout, themeList } from './views.js';
import { facts, slides } from './wrap.js';
import { cloud, takeReturn, signIn, start, take, link, changed, resetPrev, leave, fresh as justSignedIn, deleteAccount, pending } from './cloud.js';
import { flatten, build, diff, patch } from './records.js';
import { load, write, erase, fresh, clean, uid, onOtherTab } from './store.js';

const TABS = [['calendar', 'Calendar'], ['todo', 'To-do'], ['habits', 'Habits'], ['timer', 'Timer'], ['review', 'Review']];
let today = C.key(new Date());
const ui = { view: 'calendar', step: 0, areas: [], cal: C.monthOf(today), calDay: today, day: today, ym: C.monthOf(today), pick: 'all', bar: null, tab: 'main', notify: '' };
const X = { S: load(), ui, get today() { return today; }, save, askNotify };
const S = () => X.S;

function save() {
  if (!write(S())) toast('This device could not save your change. Its storage may be full.');
  changed(); render();
}
function notifyState() {
  const N = window.Notification;
  return !N ? 'Only inside the app' : N.permission === 'granted' ? 'On while the app is open' : N.permission === 'denied' ? 'Blocked by this device' : 'Tap to turn on';
}
function render() {
  const s = S(), root = document.documentElement;
  root.dataset.theme = s.profile.theme;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--field').trim();
  document.body.classList.toggle('intro', !s.profile.ready);
  const focus = document.activeElement?.id, open = [...document.querySelectorAll('main details[open]')].map(d => d.id);
  if (!s.profile.ready) {
    const typed = ['i-name', 'i-age'].map(id => [id, $(id)?.value]).filter(x => x[1]); // signing in may redraw while someone types
    $('hero').innerHTML = `<div class="start">${intro({ S: s, ui, today, cloud })}</div>`; $('view').innerHTML = '';
    for (const [id, v] of typed) if ($(id)) $(id).value = v;
  }
  else {
    ui.notify = notifyState();
    const [a, b] = V[ui.view]({ cloud, unsent: pending(), S: s, T: C.totals(s.sessions), ui, today });
    $('hero').innerHTML = a; $('view').innerHTML = b; $('me').textContent = s.profile.name[0]?.toUpperCase() || '?';
    for (const t of document.querySelectorAll('nav button')) t.dataset.go === ui.view ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current');
    for (const id of open) if ($(id)) $(id).open = true;
  }
  if (focus && !$('sheet').open && !$('wrap').open) $(focus)?.focus({ preventScroll: true });
  tick();
}
function tick() {
  const t = S().timer, now = Date.now();
  if (t && $('clk')) { $('clk').textContent = C.clock(now - t.s); $('arc').setAttribute('stroke-dasharray', `${(now - t.s) / 6e4 % 60} 60`); $('arc').setAttribute('opacity', 1); }
  const k = C.key(new Date());
  if (k !== today) { // the day changed while the app was open
    if (ui.day === today) ui.day = k;
    if (ui.calDay === today) { ui.calDay = k; ui.cal = C.monthOf(k); }
    if (ui.ym === C.monthOf(today)) ui.ym = C.monthOf(k);
    today = k; render();
  }
}
const go = v => { if (!V[v]) return; ui.view = v; if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v); render(); scrollTo(0, 0); };

// ---- reminders, while the app is open
async function askNotify() {
  if (window.Notification && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* not allowed here */ } render(); }
}
const begun = Date.now();
async function remind() {
  if (cloud.state === 'wait' && navigator.onLine && Date.now() - begun < 12000) return; // another device may have finished it already
  const due = C.dueReminders(S(), Date.now()); if (!due.length) return;
  for (const r of due) S()[r.kind][r.id].told = true;
  save();
  const line = r => `${r.title}, ${new Date(r.when).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  toast(due.length > 1 ? `${due.length} reminders: ${due.map(r => r.title).join('; ')}` : `Reminder: ${line(due[0])}`, 'Open', () => go(due[0].kind === 'todos' ? 'todo' : 'calendar'), true);
  if (window.Notification?.permission === 'granted') {
    const reg = await navigator.serviceWorker?.getRegistration();
    for (const r of due) try { const o = { body: line(r), icon: 'icons/icon-192.png', tag: r.id }; reg ? await reg.showNotification('Reminder', o) : new Notification('Reminder', o); } catch { /* the message in the app was shown */ }
  }
}

// ---- timer
const stop = () => {
  const s = S(), t = s.timer; if (!t) return;
  const e = Math.max(Date.now(), t.s + 1000), id = `s${t.s.toString(36)}-${t.a}`; // the same timer stopped on two devices is saved once
  s.sessions[id] = { a: t.a, s: t.s, e }; s.timer = null;
  toast(`Saved ${C.dur(e - t.s)} of ${s.activities[t.a].name}.`, 'Edit', () => S().sessions[id] && F.session(X, id));
};

let wrap = null;
const drawWrap = () => {
  const n = wrap.list.length, i = wrap.i, w = $('wrap'); w.dataset.tone = i % 3;
  w.innerHTML = `<div class="prog" role="img" aria-label="Page ${i + 1} of ${n}">${wrap.list.map((_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</div><button type="button" class="x" data-act="wrapclose">Close</button><div class="slide" aria-live="polite">${wrap.list[i]}</div><div class="foot"><button type="button" class="btn q" data-act="slide" data-n="-1" ${i ? '' : 'disabled'}>Back</button><button type="button" class="btn" id="wrapnext" data-act="slide" data-n="1">${i === n - 1 ? 'Finish' : 'Next'}</button></div>`;
  $('wrapnext').focus({ preventScroll: true });
};

// Undo puts back only what this step changed, so changes that arrived from another device stay.
const undoable = (text, change) => { const before = flatten(S()); change(S()); const back = diff(flatten(S()), before); save(); toast(text, 'Undo', () => { X.S = build(patch(flatten(S()), back)); save(); }); };
const sure = (b, label) => { if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = label; b.className = 'btn bad'; return false; };

const restart = () => { erase(); X.S = load(); resetPrev(); ui.step = 0; ui.areas = []; render(); scrollTo(0, 0); };

const A = {
  close: closeSheet, toast: toastTap,
  // sign-up
  next() {
    const p = S().profile, bad = m => { $('ierr').textContent = m; };
    if (ui.step === 0) { const n = $('i-name').value.trim(); if (!n) return bad('Please type your name.'); p.name = n; }
    if (ui.step === 1 && !p.gender) return bad('Please choose one.');
    if (ui.step === 2) { const a = +$('i-age').value; if (!(Number.isInteger(a) && a > 0 && a < 121)) return bad('Please enter your age.'); p.age = a; }
    if (ui.step === 3) { if ($('i-area').value.trim()) A.ownarea(); if (!ui.areas.length) return bad('Please choose at least one.'); S().cats = ui.areas.map((name, i) => ({ id: uid('c') + i, name })); }
    if (ui.step === 4) { p.ready = true; ui.view = 'calendar'; navigator.storage?.persist?.().catch(() => {}); } else ui.step++;
    save(); scrollTo(0, 0);
  },
  gender(d) { S().profile.gender = d.v; save(); },
  area(d) { ui.areas = ui.areas.includes(d.name) ? ui.areas.filter(n => n !== d.name) : [...ui.areas, d.name]; render(); },
  ownarea() { const n = $('i-area').value.trim(); if (!n) return; if (!ui.areas.some(a => a.toLowerCase() === n.toLowerCase())) ui.areas.push(n); render(); },
  settheme(d) { S().profile.theme = d.id; save(); if ($('sheet').open) A.theme(); },
  // calendar and to-do
  calmonth(d) { ui.cal = C.shiftMonth(ui.cal, +d.n); ui.calDay = ui.cal === C.monthOf(today) ? today : ui.cal + '-01'; render(); },
  calday(d) { ui.calDay = d.k; render(); },
  meeting(d) { F.meeting(X, d.id); }, todo(d) { F.todo(X, d.id); },
  tick(d) {
    const s = S(), t = s.todos[d.id]; t.done = t.done ? 0 : Date.now(); save();
    const more = Object.entries(s.todos).some(([id, o]) => id !== d.id && !o.done && o.title === t.title);
    if (t.done && !more) F.again(X, d.id);
  },
  pickday(d) { F.pickDay(d.k); }, pickmonth(d) { F.pickMonth(+d.n); },
  // habits
  week(d) { const k = C.shift(ui.day, +d.n); ui.day = k > today ? today : k; render(); },
  day(d) { ui.day = d.k; render(); },
  mark(d) { const s = S(), y = C.isDone(s, C.totals(s.sessions), d.id, d.k); (s.marks[d.id] ??= {})[d.k] = !y; save(); },
  habit(d) { F.habit(X, d.id); }, pause(d) { F.pause(X, d.kind); },
  unpause(d) { const x = S().days[ui.day]; if (x) { delete x[d.kind]; if (!Object.keys(x).length) delete S().days[ui.day]; } closeSheet(); save(); },
  addhabit(d) { S().habits[uid('h')] = { name: d.name, cat: d.cat, goal: 7, activity: '', minutes: 0, linkedFrom: '', created: Date.now(), archived: false }; save(); },
  // timer
  activity(d) { F.activity(X, d.id); }, session(d) { F.session(X, d.id); }, started() { F.started(X); },
  addactivity(d) { S().activities[uid('a')] = { name: d.name, created: Date.now(), archived: false }; save(); },
  toggle(d) { const was = S().timer?.a; stop(); if (was !== d.id) S().timer = { a: d.id, s: Date.now() }; save(); },
  sleep() { F.sleep(X); },
  // review
  tab(d) { ui.tab = d.id; ui.bar = null; render(); },
  wrap(d) {
    wrap = { list: slides(facts(S(), C.totals(S().sessions), d.ym, today), today), i: 0 };
    if (d.ym === C.shiftMonth(C.monthOf(today), -1) && S().wrapped !== d.ym) { S().wrapped = d.ym; save(); }
    drawWrap(); $('wrap').showModal();
  },
  slide(d) { const i = wrap.i + +d.n; if (i >= wrap.list.length) return $('wrap').close(); wrap.i = Math.max(0, i); drawWrap(); },
  wrapclose() { $('wrap').close(); },
  month(d) { ui.ym = C.shiftMonth(ui.ym, +d.n); ui.bar = null; render(); },
  pick(d) { ui.pick = d.id; render(); }, bar(d) { ui.bar = +d.i; render(); },
  // shared
  hide(d) { const x = S()[d.kind][d.id], on = !x.archived; closeSheet(); undoable(on ? 'Hidden. Its history stays in Review.' : 'Shown again.', s => { if (on && s.timer?.a === d.id) { s.sessions[uid('s')] = { a: d.id, s: s.timer.s, e: Math.max(Date.now(), s.timer.s + 1000) }; s.timer = null; } s[d.kind][d.id].archived = on; }); },
  delete(d, b) {
    if ((d.kind === 'habits' || d.kind === 'activities') && !sure(b, 'Delete with all history?')) return;
    closeSheet();
    undoable('Deleted.', s => {
      delete s[d.kind][d.id];
      if (d.kind === 'habits') { delete s.marks[d.id]; for (const x of Object.values(s.days)) for (const k of ['rest', 'period']) if (x[k]) x[k] = x[k].filter(i => i !== d.id); }
      if (d.kind === 'activities') { for (const [id, x] of Object.entries(s.sessions)) if (x.a === d.id) delete s.sessions[id]; if (s.timer?.a === d.id) s.timer = null; for (const h of Object.values(s.habits)) if (h.activity === d.id) Object.assign(h, { activity: '', minutes: 0, linkedFrom: '' }); }
    });
  },
  // profile
  me() { F.me(X); }, cats() { F.cats(X); }, cat(d) { F.cat(X, d.id); }, hidden() { F.hidden(X); },
  delcat(d) { const to = $('f-to')?.value; closeSheet(); undoable('Category deleted.', s => { for (const h of Object.values(s.habits)) if (h.cat === d.id) h.cat = to; s.cats = s.cats.filter(c => c.id !== d.id); }); },
  theme() { sheet('Choose a theme', themeList(S().profile.theme), { cancel: 'Close' }); },
  async notify() { await askNotify(); sheet('Reminders', `<p>${{ granted: 'Reminders are on. They show while the app is open, or open in the background.', denied: 'Notifications are blocked for this app. You can allow them in your phone or browser settings.' }[window.Notification?.permission] || 'Reminders show inside the app while it is open.'}</p><p>To be reminded when the app is fully closed, open a meeting or to-do and tap “Add to Google Calendar”.</p>`, { cancel: 'Close' }); },
  backup() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S())], { type: 'application/json' })); a.download = `habitwrap-backup-${today}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); },
  restore() { $('file').click(); },
  erase(d, b) { if (cloud.email) return A.delaccount(); if (!sure(b, 'Yes, delete everything')) return; restart(); },
  // account
  signin() { navigator.onLine ? signIn() : toast('You are offline. Please connect to the internet and try again.'); },
  account() { cloud.state === 'choose' ? F.choose(cloud) : F.account(X, cloud, pending()); },
  link(d) { closeSheet(); if (d.how === 'fresh') { X.S = fresh(); write(S()); ui.step = 0; ui.areas = []; } link(d.how); render(); if (d.how !== 'fresh') toast('Done. This device now matches your account.'); },
  async leave(d, b) {
    if (d.clear && !sure(b, pending() ? 'Some changes are not sent yet. Clear anyway?' : 'Yes, sign out and clear')) return;
    closeSheet(); await leave(!!d.clear); if (d.clear) restart(); toast(d.clear ? 'Signed out. This device is empty now.' : 'Signed out. This device keeps its copy.');
  },
  delaccount() {
    if (!navigator.onLine) return toast('You are offline. Please connect to the internet and try again.');
    if (!justSignedIn()) return sheet('Delete all my data', '<p>To be sure it is you, Google will ask you to sign in again first. Nothing is deleted yet.</p>', { extra: `<div class="foot">${btn('reauth', 'Continue')}</div>` });
    sheet('Delete all my data', '<p>This deletes your account’s copy and everything on this device. It cannot be undone. A phone or computer you used before keeps its own copy until you delete it there.</p>', { extra: `<div class="foot">${btn('delnow', 'Delete everything', 'q')}</div>` });
  },
  reauth() { signIn('delete'); },
  async delnow(d, b) {
    if (!sure(b, 'Yes, delete everything')) return; b.disabled = true;
    const ok = await deleteAccount(); closeSheet(); if (ok) restart(); toast(ok ? 'Everything was deleted.' : 'That did not work, so nothing was removed from this device. Please try again.');
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.go) go(b.dataset.go); else if (b.dataset.act) A[b.dataset.act](b.dataset, b);
});
document.addEventListener('change', async e => {
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  let x = null; try { x = clean(JSON.parse(await e.target.files[0].text())); } catch { /* not a backup */ }
  if (!x) return toast('That file is not a HabitWrap backup.');
  undoable(cloud.state === 'on' ? 'Backup opened. It replaced what was here and on your other devices.' : 'Backup opened. It replaced what was here.', () => { X.S = { ...x, profile: { ...x.profile, ready: true } }; });
});
document.addEventListener('mouseover', e => { const b = e.target.closest?.('[data-act=bar]'); if (b) $('read').textContent = readout(ui.vals, { ...ui, bar: +b.dataset.i }); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id?.startsWith('i-') && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.id === 'i-area' ? A.ownarea() : A.next(); } });
$('wrap').addEventListener('keydown', e => { const n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (n && (n > 0 || wrap.i)) A.slide({ n }); });
$('wrap').addEventListener('close', () => render());
$('sheet').addEventListener('close', () => { take(); render(); });
addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v !== ui.view) go(v); });
onOtherTab(() => { X.S = load(); resetPrev(); render(); });

$('nav').innerHTML = TABS.map(([id, n]) => `<button type="button" id="n-${id}" data-go="${id}">${I[id]}${n}</button>`).join('');
const back = takeReturn();
if (V[location.hash.slice(1)]) ui.view = location.hash.slice(1);
render();
start(X, {
  busy: () => $('sheet').open, say: t => toast(t),
  choose: () => F.choose(cloud),
  change() { if ($('sheet').open) return; render(); if (cloud.intent && cloud.state === 'on') { cloud.intent = ''; A.delaccount(); } }
}, back);
remind();
setInterval(tick, 1000); setInterval(remind, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); remind(); } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* works without offline copies */ });
