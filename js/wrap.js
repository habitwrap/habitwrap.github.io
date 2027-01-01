// The monthly wrap: facts() works everything out, slides() turns it into the full-screen story.
import * as C from './core.js';
import { quoteFor } from './quotes.js';
const { esc, fmt } = C;

const sumBy = (T, ym) => { const o = {}; for (const k of C.monthKeys(ym)) for (const [a, v] of Object.entries(T[k] || {})) o[a] = (o[a] || 0) + v; return o; };
const inMonth = (t, ym) => t && C.key(new Date(t)).startsWith(ym);

/** A habit counts from the day it was added, or its first tick if that is earlier, up to today. */
const habitFacts = (S, T, id, ym, today) => {
  const h = S.habits[id], keys = C.monthKeys(ym).filter(k => k <= today), first = keys.find(k => C.isDone(S, T, id, k)), made = C.key(new Date(h.created || 0));
  const from = first && first < made ? first : made, on = keys.filter(k => k >= from);
  if (!on.length) return null;
  const done = on.filter(k => C.isDone(S, T, id, k)).length, open = on.filter(k => C.isDone(S, T, id, k) || !C.pause(S, id, k)).length;
  if (!open || (h.archived && !done)) return null;
  const of = Math.max(1, Math.round(open * h.goal / 7));
  return { id, name: h.name, done, of, rate: Math.min(1, done / of), best: C.review(S, T, id, ym).best };
};
export const facts = (S, T, ym, today, withPrev = true) => {
  const by = sumBy(T, ym), acts = Object.entries(by).map(([id, v]) => ({ id, name: S.activities[id]?.name || '', v })).sort((a, b) => b.v - a.v);
  const day = C.monthKeys(ym).map(k => ({ k, v: C.sum(T[k]) })).sort((a, b) => b.v - a.v)[0];
  const habits = Object.keys(S.habits).map(id => habitFacts(S, T, id, ym, today)).filter(Boolean).sort((a, b) => b.done - a.done || b.rate - a.rate);
  const of = habits.reduce((n, h) => n + h.of, 0), got = habits.reduce((n, h) => n + Math.min(h.done, h.of), 0);
  const f = {
    ym, acts, total: C.sum(by), busiest: day.v ? day : null, habits, ticks: habits.reduce((n, h) => n + h.done, 0), score: of ? Math.round(got / of * 100) : null,
    todos: Object.values(S.todos).filter(t => inMonth(t.done, ym)).length, meetings: Object.values(S.meetings).filter(m => m.date.startsWith(ym) && m.date <= today).length
  };
  f.any = !!(f.total || f.ticks || f.todos);
  if (withPrev) { const p = facts(S, T, C.shiftMonth(ym, -1), today, false); f.prev = p.any ? p : null; }
  return f;
};
/** Time and check-ins next to the month before, largest first. */
export const compare = f => {
  if (!f.prev) return { time: [], habits: [] };
  const join = (a, b, v) => [...new Set([...a, ...b].map(x => x.id))].map(id => { const n = a.find(x => x.id === id), o = b.find(x => x.id === id); return { id, name: (n || o).name, now: n?.[v] || 0, was: o?.[v] || 0 }; }).sort((x, y) => Math.max(y.now, y.was) - Math.max(x.now, x.was));
  return { time: join(f.acts, f.prev.acts, 'v'), habits: join(f.habits, f.prev.habits, 'done') };
};
export const mon = ym => fmt(C.day(ym + '-01'), { month: 'long' });
const shortMon = ym => fmt(C.day(ym + '-01'), { month: 'short' });
export const compareRows = (f, list, show) => { const top = Math.max(1, ...list.flatMap(x => [x.now, x.was])); return list.map(x => `<div class="cmp"><b>${esc(x.name)}</b><span>${esc(shortMon(f.prev.ym))}</span><div class="bar was"><i style="width:${x.was / top * 100}%"></i></div><em>${show(x.was)}</em><span>${esc(shortMon(f.ym))}</span><div class="bar"><i style="width:${x.now / top * 100}%"></i></div><em>${show(x.now)}</em></div>`).join(''); };
const time = v => v ? C.dur(v) : '0';
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export const slides = (f, today) => {
  const m = mon(f.ym), next = mon(C.shiftMonth(f.ym, 1)), now = f.ym === C.monthOf(today), out = [], p = f.prev, pm = p && mon(p.ym);
  const add = (...h) => out.push(h.filter(Boolean).join(''));
  const diff = (a, b, show, word = '') => a === b ? `The same as ${pm}.` : `${show(Math.abs(a - b))}${word} ${a > b ? 'more' : 'less'} than in ${pm}.`;
  add(`<h2>Your ${esc(m)}${now ? ' so far' : ''}</h2>`, `<strong>${f.ym.slice(0, 4)}</strong>`, '<p>Let’s see where your time went.</p>');
  if (f.total) {
    add('<h2>You gave your activities</h2>', `<strong>${C.dur(f.total)}</strong>`, p ? `<p>${diff(f.total, p.total, C.dur)}</p>` : '', f.busiest ? `<p>Your fullest day was ${esc(fmt(C.day(f.busiest.k), { weekday: 'long', day: 'numeric', month: 'long' }))}, with ${C.dur(f.busiest.v)}.</p>` : '');
    add('<h2>What you did most</h2>', `<strong>${esc(f.acts[0].name)}</strong>`, `<ol>${f.acts.slice(0, 5).map(a => `<li><b>${esc(a.name)}</b><em>${C.dur(a.v)}</em></li>`).join('')}</ol>`);
  }
  if (f.habits.length) {
    add('<h2>How disciplined were you?</h2>', `<strong>${f.score}%</strong>`, `<p>You did ${f.score}% of what you planned, with ${many(f.ticks, 'check-in')}.</p>`, p?.score != null ? `<p>${esc(pm)} was ${p.score}%.</p>` : '', '<p class="fine">Rest days and period days are not counted against you.</p>');
    const h = f.habits[0]; if (h.done) add('<h2>Your strongest habit</h2>', `<strong>${esc(h.name)}</strong>`, `<p>Done on ${many(h.done, 'day')}${h.best > 1 ? `, up to ${h.best} in a row` : ''}.</p>`);
  }
  if (f.todos || f.meetings) add('<h2>Things you took care of</h2>', `<strong>${f.todos}</strong>`, `<p>to-do${f.todos === 1 ? '' : 's'} finished${f.meetings ? `, and ${many(f.meetings, 'meeting')} in your calendar` : ''}.</p>`);
  const c = compare(f);
  if (p) add(`<h2>${esc(pm)} and ${esc(m)}</h2>`, `<div class="both">${compareRows(f, c.time.slice(0, 3), time)}${compareRows(f, c.habits.slice(0, 3), v => many(v, 'day'))}</div>`);
  const weak = f.habits.filter(h => h.rate < .8).sort((a, b) => a.rate - b.rate)[0], drop = c.time.filter(x => x.was > x.now).sort((a, b) => (b.was - b.now) - (a.was - a.now))[0];
  const when = now ? 'the rest of ' + m : next;
  if (weak || drop) add(`<h2>For ${esc(when)}</h2>`, weak ? `<strong>${esc(weak.name)}</strong><p>You did it ${weak.done} of ${weak.of} times. ${now ? 'There is still time to do it more often.' : `Could you try for ${Math.min(weak.of, weak.done + Math.max(2, Math.ceil(weak.done * .3)))} in ${esc(next)}?`}</p>` : '', drop ? `<p>${esc(drop.name)} went down by ${C.dur(drop.was - drop.now)}. Is that what you wanted?</p>` : '');
  else if (f.habits.length) add(`<h2>For ${esc(when)}</h2>`, '<strong>Keep going</strong>', '<p>Every habit was on track. Hold on to what works.</p>');
  add(`<q>${esc(quoteFor(today))}</q>`, `<p>See you in ${esc(when)}.</p>`);
  return out;
};
