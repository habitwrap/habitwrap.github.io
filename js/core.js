// Pure calculations: no screen, no storage. Every date is a local 'YYYY-MM-DD' key.
export const p2 = n => String(n).padStart(2, '0');
export const key = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const day = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const shift = (k, n) => { const d = day(k); d.setDate(d.getDate() + n); return key(d); };
export const monthOf = k => k.slice(0, 7);
export const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); return key(new Date(y, m - 1 + n, 1)).slice(0, 7); };
export const daysIn = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
export const monthKeys = ym => Array.from({ length: daysIn(ym) }, (_, i) => `${ym}-${p2(i + 1)}`);
/** Empty cells before the 1st in a grid that starts on Monday. */
export const lead = ym => (day(ym + '-01').getDay() + 6) % 7;
export const monday = k => shift(k, -((day(k).getDay() + 6) % 7));
export const weekKeys = k => { const m = monday(k); return Array.from({ length: 7 }, (_, i) => shift(m, i)); };
/** Week 1 is the week, Monday to Sunday, that contains 1 January. */
export const weekOf = k => {
  const m = monday(k), year = day(shift(m, 6)).getFullYear();
  return { year, week: Math.round((day(m) - day(monday(`${year}-01-01`))) / 6048e5) + 1 };
};
/** Time stamp of a local date and 'HH:MM'. */
export const at = (k, hm) => { const d = day(k), [h, m] = hm.split(':').map(Number); d.setHours(h, m, 0, 0); return d.getTime(); };
export const hm = t => { const d = new Date(t); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };

export const dur = ms => {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} sec`;
  const m = Math.round(s / 60), h = Math.floor(m / 60);
  return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
};
export const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}`; };

/** Sleep is kept apart from the other activities, so it never fills their charts. */
export const SLEEP = 'sleep';
/** { day: ms }. Sleep belongs to the day you woke up; naps are added to it. */
export const sleepTotals = sessions => { const T = {}; for (const s of Object.values(sessions)) if (s.a === SLEEP) { const k = key(new Date(s.e)); T[k] = (T[k] || 0) + s.e - s.s; } return T; };

/** { day: { activityId: ms } } without sleep. A session over midnight gives each day its own share. */
export const totals = sessions => {
  const T = {};
  for (const s of Object.values(sessions)) {
    if (s.a === SLEEP) continue;
    for (let a = s.s; a < s.e;) {
      const d = new Date(a), next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(), b = Math.min(next, s.e), k = key(d);
      (T[k] ??= {})[s.a] = (T[k][s.a] || 0) + b - a;
      a = b;
    }
  }
  return T;
};
export const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);

/** Ticked by hand, or by enough time on the linked activity. A hand-made "not done" wins over the timer. */
export const isDone = (S, T, id, k) => {
  const m = S.marks[id]?.[k];
  if (m !== undefined) return m;
  const h = S.habits[id];
  return !!(h?.activity && h.minutes && k >= (h.linkedFrom || '') && (T[k]?.[h.activity] || 0) >= h.minutes * 6e4);
};
/** 'period', 'rest' or ''. */
export const pause = (S, id, k) => S.days[k]?.period?.includes(id) ? 'period' : S.days[k]?.rest?.includes(id) ? 'rest' : '';

/** One habit in one month. Paused days that were not done leave the count of days. */
export const review = (S, T, id, ym) => {
  const r = { done: 0, period: 0, rest: 0, best: 0, of: 0 };
  let run = 0;
  for (const k of monthKeys(ym)) {
    if (isDone(S, T, id, k)) { r.done++; r.best = Math.max(r.best, ++run); continue; }
    const p = pause(S, id, k);
    if (p) r[p]++; else run = 0;
  }
  const open = daysIn(ym) - r.period - r.rest, goal = S.habits[id]?.goal || 7;
  r.of = goal < 7 ? Math.max(1, Math.round(open * goal / 7)) : open;
  return r;
};
export const weekCount = (S, T, id, k) => weekKeys(k).filter(d => isDone(S, T, id, d)).length;

/** To-dos and meetings whose reminder time has passed in the last day and that were not shown yet. */
export const dueReminders = (S, now) => {
  const out = [], ok = t => t <= now && t > now - 864e5;
  for (const [id, t] of Object.entries(S.todos)) if (t.time && t.date && !t.done && !t.told && ok(at(t.date, t.time))) out.push({ kind: 'todos', id, title: t.title, when: at(t.date, t.time) });
  for (const [id, m] of Object.entries(S.meetings)) if (m.remind != null && !m.told && ok(at(m.date, m.start) - m.remind * 6e4)) out.push({ kind: 'meetings', id, title: m.title, when: at(m.date, m.start) });
  return out.sort((a, b) => a.when - b.when);
};
/** Only https links are kept, so a pasted link can never run code. Returns '' for none and null for a bad one. */
export const cleanLink = s => {
  s = s.trim();
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return u.protocol === 'https:' && u.hostname.includes('.') ? u.href : null; } catch { return null; }
};
/** Opens Google Calendar with the event filled in; the person saves it there. */
export const googleLink = ({ title, date, start, end, link }) => {
  const f = t => { const d = new Date(t); return key(d).replaceAll('-', '') + 'T' + hm(t).replace(':', '') + '00'; };
  let a = at(date, start), b = end ? at(date, end) : a + 18e5;
  if (b <= a) b = at(shift(date, 1), end);
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${f(a)}/${f(b)}`, ...(link ? { location: link } : {}) });
};
/** Makes any typed text safe inside HTML. */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const fmt = (d, o) => d.toLocaleDateString(undefined, o);
