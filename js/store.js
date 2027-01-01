// Everything is kept on this device, in one saved object.
const NAME = 'habit-tracker-v1';
export const THEMES = [['teal', 'Calm teal'], ['blue', 'Clear blue'], ['plum', 'Soft plum'], ['sand', 'Warm sand'], ['night', 'Night']];
export const fresh = () => ({
  v: 1,
  profile: { name: '', gender: '', age: null, theme: 'teal', ready: false, syncPeriod: false },
  cats: [{ id: 'general', name: 'General' }], // replaced by the person's own choice at sign-up
  habits: {}, marks: {}, days: {}, activities: { sleep: { name: 'Sleep', created: 0, archived: false } }, sessions: {}, timer: null, wrapped: '', todos: {}, meetings: {}
});
const obj = x => x && typeof x === 'object' && !Array.isArray(x);
const D = /^\d{4}-\d\d-\d\d$/, H = /^\d\d:\d\d$/, str = (x, n = 200) => typeof x === 'string' ? x.slice(0, n) : '';
const keep = (o, f) => Object.fromEntries(Object.entries(obj(o) ? o : {}).filter(([k]) => /^[\w-]+$/.test(k) && k !== '__proto__').map(([k, x]) => [k, obj(x) ? f(x) : null]).filter(([, x]) => x));
const num = x => Number.isFinite(x) ? x : 0;
/** Rebuilds saved or imported data field by field, so a damaged or foreign file cannot break the app. */
export const clean = x => {
  if (!obj(x) || x.v !== 1) return null;
  const S = fresh(), p = obj(x.profile) ? x.profile : {};
  S.profile = { name: str(p.name, 40), gender: ['male', 'female', 'none'].includes(p.gender) ? p.gender : '', age: Number.isInteger(p.age) && p.age > 0 && p.age < 121 ? p.age : null, theme: THEMES.some(t => t[0] === p.theme) ? p.theme : 'teal', ready: p.ready === true, syncPeriod: p.syncPeriod === true };
  const cats = (Array.isArray(x.cats) ? x.cats : []).filter(c => obj(c) && /^[\w-]+$/.test(c.id) && c.name).map(c => ({ id: c.id, name: str(c.name, 30) }));
  if (cats.length) S.cats = cats;
  S.activities = keep(x.activities, a => a.name ? { name: str(a.name, 60), created: num(a.created), archived: a.archived === true } : null);
  S.activities.sleep = fresh().activities.sleep;
  S.wrapped = /^\d{4}-\d\d$/.test(x.wrapped) ? x.wrapped : '';
  S.habits = keep(x.habits, h => h.name ? { name: str(h.name, 60), cat: S.cats.some(c => c.id === h.cat) ? h.cat : S.cats[0].id, goal: h.goal >= 1 && h.goal <= 7 ? Math.round(h.goal) : 7, activity: h.activity !== 'sleep' && S.activities[h.activity] ? h.activity : '', minutes: num(h.minutes), linkedFrom: D.test(h.linkedFrom) ? h.linkedFrom : '', created: num(h.created), archived: h.archived === true } : null);
  S.marks = keep(x.marks, m => Object.fromEntries(Object.entries(m).filter(([k, v]) => D.test(k) && typeof v === 'boolean')));
  const ids = a => Array.isArray(a) ? a.filter(i => S.habits[i]) : null;
  S.days = Object.fromEntries(Object.entries(obj(x.days) ? x.days : {}).filter(([k, d]) => D.test(k) && obj(d)).map(([k, d]) => [k, { ...(ids(d.period) ? { period: ids(d.period) } : {}), ...(ids(d.rest) ? { rest: ids(d.rest) } : {}) }]));
  S.sessions = keep(x.sessions, s => S.activities[s.a] && num(s.s) > 0 && num(s.e) > s.s && s.e - s.s < 30 * 864e5 ? { a: s.a, s: s.s, e: s.e } : null);
  S.timer = obj(x.timer) && S.activities[x.timer.a] && num(x.timer.s) > 0 ? { a: x.timer.a, s: x.timer.s } : null;
  S.todos = keep(x.todos, t => t.title ? { title: str(t.title, 120), date: D.test(t.date) ? t.date : '', time: H.test(t.time) ? t.time : '', done: num(t.done), told: t.told === true, created: num(t.created) } : null);
  S.meetings = keep(x.meetings, m => m.title && D.test(m.date) && H.test(m.start) && H.test(m.end) ? { title: str(m.title, 120), date: m.date, start: m.start, end: m.end, link: /^https:\/\//.test(m.link) ? str(m.link, 2000) : '', remind: Number.isFinite(m.remind) ? m.remind : null, told: m.told === true } : null);
  return S;
};
export const load = () => {
  let raw = null;
  try {
    raw = localStorage.getItem(NAME);
    const S = raw && clean(JSON.parse(raw));
    if (S) return S;
  } catch { /* fall through */ }
  // unreadable data is set aside, never overwritten
  if (raw) try { localStorage.setItem(NAME + '-unreadable', raw); } catch { /* storage full */ }
  return fresh();
};
export const write = S => { try { localStorage.setItem(NAME, JSON.stringify(S)); return true; } catch { return false; } };
export const erase = () => { for (const k of [NAME, NAME + '-unreadable']) localStorage.removeItem(k); };
export const onOtherTab = f => addEventListener('storage', e => { if (e.key === NAME || e.key === null) f(); });
export const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
