// Each view returns [top area, page body] as HTML. Everything the person typed goes through esc().
import * as C from './core.js';
import { esc, I, btn, fmt, time } from './ui.js';
import { THEMES } from './store.js';
import { quoteFor } from './quotes.js';
import { facts, compare, compareRows, mon } from './wrap.js';

const AREAS = ['Health', 'Learning', 'Mind', 'Manifestation', 'Routine', 'Work', 'Family', 'Money', 'Home', 'Creativity'];
const rows = o => Object.entries(o).map(([id, x]) => ({ id, ...x }));
export const habitsOf = (S, all) => rows(S.habits).filter(h => all || !h.archived).sort((a, b) => a.created - b.created);
export const actsOf = (S, all) => rows(S.activities).filter(a => a.id !== C.SLEEP && (all || !a.archived)).sort((a, b) => a.created - b.created);
const long = k => fmt(C.day(k), { weekday: 'long', day: 'numeric', month: 'long' });
const head = (title, b = '') => `<div class="head"><h2>${esc(title)}</h2>${b}</div>`;
export const weekdays = () => Array.from({ length: 7 }, (_, i) => fmt(new Date(2024, 0, 1 + i), { weekday: 'short' }));
const monthName = ym => fmt(C.day(ym + '-01'), { month: 'long', year: 'numeric' });
export const monthBar = (ym, act, tag, { min, max } = {}) => `<div class="mon"><button type="button" class="round" id="${act}-p" data-act="${act}" data-n="-1" aria-label="Previous month" ${min && ym <= min ? 'disabled' : ''}>${I.left}</button><${tag}>${esc(monthName(ym))}</${tag}><button type="button" class="round" id="${act}-n" data-act="${act}" data-n="1" aria-label="Next month" ${max && ym >= max ? 'disabled' : ''}>${I.right}</button></div>`;
const pads = ym => '<span></span>'.repeat(C.lead(ym));

const todoRow = (t, today) => `<div class="row ${t.done ? 'x' : ''}"><button type="button" class="main" id="d${t.id}" data-act="tick" data-id="${t.id}" aria-pressed="${!!t.done}"><span class="box">${I.tick}</span><span><b>${esc(t.title)}</b><small>${t.done ? `Done ${C.key(new Date(t.done)) === today ? 'at ' + esc(time(t.done)) : esc(long(C.key(new Date(t.done))))}` : [t.date && t.date !== today && t.date !== C.shift(today, 1) ? esc(long(t.date)) : '', t.time ? 'Reminder set' : 'No reminder'].filter(Boolean).join(', ')}</small></span>${t.time && !t.done ? `<em>${esc(time(C.at(t.date, t.time)))}</em>` : ''}</button><button type="button" class="more" id="e${t.id}" data-act="todo" data-id="${t.id}" aria-label="Edit ${esc(t.title)}">${I.edit}</button></div>`;
const byWhen = (a, b) => (a.date || '9').localeCompare(b.date || '9') || (a.time || '99').localeCompare(b.time || '99') || a.created - b.created;

export const sessionRow = (S, s, withDay) => { const a = S.activities[s.a]; return `<div class="row"><button type="button" class="main" id="s${withDay ? 'm' : ''}${s.id}" data-act="session" data-id="${s.id}"><span><b>${esc(a.name)}</b><small>${withDay ? esc(fmt(new Date(s.s), { day: 'numeric', month: 'short' })) + ', ' : ''}${esc(time(s.s))} to ${esc(time(s.e))}</small></span><span class="time">${C.dur(s.e - s.s)}</span></button></div>`; };

export const readout = (v, ui) => ui.bar != null && ui.bar < v.length ? `${ui.bar + 1} ${fmt(C.day(ui.ym + '-01'), { month: 'long' })}: ${v[ui.bar] ? C.dur(v[ui.bar]) : 'no time saved'}` : 'Tap a bar to see that day.';

/** One activity in one month: total time, the days it was done, and the time in each week. */
const timeCard = (name, x, vals, ym, today) => {
  const weeks = [], keys = C.monthKeys(ym);
  keys.forEach((k, i) => { if (k > today) return; const n = C.weekOf(k).week; if (weeks.at(-1)?.n !== n) weeks.push({ n, v: 0 }); weeks.at(-1).v += vals[i]; });
  const top = Math.max(...weeks.map(w => w.v));
  return `<div class="cal"><h3>${esc(name)}</h3><p><span class="big">${C.dur(x.v)}</span><span>on ${x.d} day${x.d === 1 ? '' : 's'}, about ${C.dur(x.v / x.d)} each</span></p><div class="grid">${weekdays().map(w => `<span>${esc(w.slice(0, 2))}</span>`).join('')}${pads(ym)}${keys.map((k, i) => `<i class="${vals[i] ? 'd' : k > today ? 'off' : ''}" title="${vals[i] ? C.dur(vals[i]) : ''}">${i + 1}</i>`).join('')}</div><div class="weeks">${weeks.map(w => `<span>Week ${w.n}</span><div class="bar"><i style="width:${w.v / top * 100}%"></i></div><b>${w.v ? C.dur(w.v) : '0'}</b>`).join('')}</div></div>`;
};

const chart = (vals, ui) => {
  const mx = Math.max(...vals), HR = 36e5, step = [3e5, 6e5, 9e5, 18e5, HR, 2 * HR, 3 * HR, 4 * HR, 6 * HR].find(s => mx <= s * 2) || 12 * HR;
  ui.vals = vals;
  return `<div class="cols"><u style="top:0"><span>${C.dur(step * 2)}</span></u><u style="top:50%"><span>${C.dur(step)}</span></u>${vals.map((v, i) => `<button type="button" id="b${i}" data-act="bar" data-i="${i}" aria-pressed="${ui.bar === i}" aria-label="Day ${i + 1}: ${C.dur(v)}"><i style="height:${v / step * 50}%"></i></button>`).join('')}</div><div class="ticks" aria-hidden="true">${vals.map((_, i) => `<span>${i === 0 || (i + 1) % 5 === 0 ? i + 1 : ''}</span>`).join('')}</div><p class="read" id="read" aria-live="polite">${esc(readout(vals, ui))}</p>`;
};
const sessionList = (S, ym, f) => `<details id="all"><summary>Every entry this month</summary><div class="list g">${rows(S.sessions).filter(s => f(s) && C.key(new Date(s.s)).startsWith(ym)).sort((a, b) => b.s - a.s).map(s => sessionRow(S, s, true)).join('')}</div></details>`;
const sleepReview = (S, ui, today) => {
  const Z = C.sleepTotals(S.sessions), ym = ui.ym, avg = m => { const v = C.monthKeys(m).map(k => Z[k] || 0).filter(Boolean); return { d: v.length, v: C.sum(v), a: v.length ? C.sum(v) / v.length : 0 }; };
  const vals = C.monthKeys(ym).map(k => Z[k] || 0), x = avg(ym), p = avg(C.shiftMonth(ym, -1));
  if (!x.d) return '<div class="empty"><h3>No sleep saved this month</h3><p>In Timer, tap “Add sleep” and enter when you fell asleep and when you woke up.</p></div>';
  return `<section>${head(`${C.dur(x.a)} a day on average`)}${p.d ? `<p class="sub">In ${esc(mon(C.shiftMonth(ym, -1)))} it was ${C.dur(p.a)}.</p>` : ''}${chart(vals, ui)}</section><section><div class="cals">${timeCard('Sleep', x, vals, ym, today)}</div>${sessionList(S, ym, s => s.a === C.SLEEP)}</section>`;
};

export const V = {
  calendar({ S, T: TT, ui, today }) {
    const last = C.shiftMonth(C.monthOf(today), -1), ready = S.wrapped !== last && facts(S, TT, last, today, false).any;
    const M = rows(S.meetings), T = rows(S.todos);
    const grid = C.monthKeys(ui.cal).map(k => {
      const m = M.filter(x => x.date === k).length, t = T.filter(x => x.date === k && !x.done).length;
      return `<button type="button" id="c${k}" data-act="calday" data-k="${k}" class="${k === ui.calDay ? 's' : ''} ${k === today ? 't' : ''}" aria-pressed="${k === ui.calDay}" aria-label="${esc(long(k))}${m ? `, ${m} meeting${m > 1 ? 's' : ''}` : ''}${t ? `, ${t} to-do${t > 1 ? 's' : ''}` : ''}">${+k.slice(8)}<u>${m ? '<q></q>' : ''}${t ? '<q class="r"></q>' : ''}</u></button>`;
    }).join('');
    const ms = M.filter(m => m.date === ui.calDay).sort((a, b) => a.start.localeCompare(b.start)), ts = T.filter(t => t.date === ui.calDay).sort(byWhen);
    return [`${monthBar(ui.cal, 'calmonth', 'h1')}<div class="pg">${weekdays().map(w => `<span>${esc(w.slice(0, 2))}</span>`).join('')}${pads(ui.cal)}${grid}</div>`,
      (ready ? `<button type="button" class="wrapcard" id="wrapgo" data-act="wrap" data-ym="${last}"><span><b>Your ${esc(mon(last))} wrap is ready</b>See what you did with your month</span>${I.right}</button>` : '') + `<section>${head(long(ui.calDay), btn('meeting', 'Add meeting'))}${ms.map(m => `<div class="slot"><time>${esc(time(C.at(m.date, m.start)))}</time><div><b>${esc(m.title)}</b><small>${esc(time(C.at(m.date, m.start)))} to ${esc(time(C.at(m.date, m.end)))}${m.remind != null ? `, reminder ${m.remind ? m.remind + ' min before' : 'at the start'}` : ''}</small>${m.link ? `<small>${esc(m.link.replace(/^https:\/\//, ''))}</small>` : ''}<div class="foot">${m.link ? `<a class="btn" href="${esc(m.link)}" target="_blank" rel="noopener noreferrer">Join meeting</a>` : ''}${btn('meeting', 'Edit', 'q', { id: m.id })}</div></div></div>`).join('') || '<p class="sub">No meetings on this day.</p>'}</section>${ts.length ? `<section>${head('To-dos on this day')}<div class="list g">${ts.map(t => todoRow(t, today)).join('')}</div></section>` : ''}`];
  },

  todo({ S, today }) {
    const T = rows(S.todos).sort(byWhen), tom = C.shift(today, 1), open = T.filter(t => !t.done);
    const groups = [['Missed', open.filter(t => t.date && t.date < today)], [`Today, ${fmt(C.day(today), { weekday: 'long', day: 'numeric' })}`, [...open.filter(t => t.date === today), ...T.filter(t => t.done && C.key(new Date(t.done)) === today)]], [`Tomorrow, ${fmt(C.day(tom), { weekday: 'long', day: 'numeric' })}`, open.filter(t => t.date === tom)], ['Later', open.filter(t => t.date > tom)], ['Any day', open.filter(t => !t.date)]].filter(g => g[1].length);
    const old = T.filter(t => t.done && C.key(new Date(t.done)) < today).sort((a, b) => b.done - a.done).slice(0, 50), n = k => open.filter(t => t.date === k).length;
    return [`<div class="hh"><div class="head" style="margin:0"><h1>To-do</h1>${btn('todo', 'Add to-do')}</div><p>${n(today)} left today, ${n(tom)} for tomorrow</p></div>`,
      (groups.map(([t, l]) => `<section>${head(t)}<div class="list g">${l.map(x => todoRow(x, today)).join('')}</div></section>`).join('') || '<div class="empty"><h3>Nothing to do yet</h3><p>Add a task, tap the days it is for, and set a time if you want a reminder.</p></div>') + (old.length ? `<section><details id="old"><summary>Done earlier</summary><div class="list g">${old.map(x => todoRow(x, today)).join('')}</div></details></section>` : '')];
  },

  habits({ S, T, ui, today }) {
    const H = habitsOf(S), ks = C.weekKeys(ui.day), w = C.weekOf(ui.day), ym = C.monthOf(ui.day), d = S.days[ui.day] || {}, female = S.profile.gender === 'female';
    const count = l => l.filter(h => C.isDone(S, T, h.id, ui.day)).length, paused = l => l.filter(h => !C.isDone(S, T, h.id, ui.day) && C.pause(S, h.id, ui.day)).length, word = ui.day === today ? 'today' : 'on ' + fmt(C.day(ui.day), { day: 'numeric', month: 'short' });
    const top = `<div class="hh"><div class="head" style="margin:0"><h1>Habits for ${esc(fmt(C.day(ym + '-01'), { month: 'short', year: 'numeric' }))}</h1>${H.length ? btn('habit', 'Add') : ''}</div><div class="pills"><span>${esc(fmt(C.day(ui.day), { weekday: 'short', day: 'numeric', month: 'short' }))}${H.length ? `, ${count(H)} of ${H.length - paused(H)} done` : ''}</span>${H.length ? `${female ? `<button type="button" id="pp" data-act="pause" data-kind="period" class="${d.period ? 'pd' : ''}">${d.period ? 'Period day' : 'Mark period'}</button>` : ''}<button type="button" id="pr" data-act="pause" data-kind="rest" class="${d.rest ? 'rd' : ''}">${d.rest ? 'Rest day' : 'Mark rest'}</button>` : ''}</div></div>`;
    const ideas = [['Walk after dinner', 'health'], ['Read 20 pages', 'learning'], ['Meditate', 'mind'], ['Say affirmations', 'manifestation'], ['Sleep by 11', 'routine'], ['Plan tomorrow', 'work'], ['Call my family', 'family'], ['Write down my spending', 'money'], ['Tidy for 10 minutes', 'home'], ['Make something small', 'creativity']].map(([n, c]) => [n, S.cats.find(x => x.name.toLowerCase() === c)?.id]).filter(x => x[1] && !H.some(h => h.name === x[0])).map(([n, c]) => `<button type="button" data-act="addhabit" data-name="${n}" data-cat="${c}">${n}</button>`).join('');
    if (!H.length) return [top, `<div class="empty"><h3>Start with one habit</h3><p>Tap one to add it, or write your own. Then tap its box on each day you do it.</p><div class="chips">${ideas}</div><p></p>${btn('habit', 'Write my own')}</div>`];
    const wd = weekdays();
    const hd = `<div class="w h"><span></span>${ks.map((k, i) => { const x = S.days[k] || {}; return `<button type="button" id="h${k}" data-act="day" data-k="${k}" ${k > today ? 'disabled' : ''} class="${k === ui.day ? 'sel' : ''} ${x.period && female ? 'pd' : x.rest ? 'rd' : ''}" aria-pressed="${k === ui.day}" aria-label="${esc(long(k))}${x.period && female ? ', period day' : ''}${x.rest ? ', rest day' : ''}">${esc(wd[i][0])}<br>${+k.slice(8)}</button>`; }).join('')}<span>${esc(fmt(C.day(ym + '-01'), { month: 'short' }))}</span></div>`;
    const body = S.cats.map(c => {
      const l = H.filter(h => h.cat === c.id); if (!l.length) return '';
      const p = paused(l);
      return `<div class="cat"><h3>${esc(c.name)}</h3><small>${count(l)} of ${l.length - p} ${esc(word)}${p ? `, ${p} paused` : ''}</small></div>${l.map(h => `<div class="w"><button type="button" class="n" id="n${h.id}" data-act="habit" data-id="${h.id}" aria-label="Edit ${esc(h.name)}">${esc(h.name)}${h.goal < 7 ? `<small>${C.weekCount(S, T, h.id, ui.day)} of ${h.goal} this week</small>` : ''}</button>${ks.map(k => { const y = C.isDone(S, T, h.id, k), z = y ? '' : C.pause(S, h.id, k); return `<button type="button" class="c ${y ? 'y' : ''} ${k === today ? 'now' : ''}" id="m${h.id}${k}" data-act="mark" data-id="${h.id}" data-k="${k}" ${k > today ? 'disabled' : ''} aria-pressed="${y}" aria-label="${esc(h.name)}, ${esc(long(k))}${z ? `, ${z} day` : ''}"><i class="${z === 'period' ? (female ? 'pdx' : 'rdx') : z ? 'rdx' : ''}">${y ? I.tick : ''}</i></button>`; }).join('')}<b>${C.review(S, T, h.id, ym).done}</b></div>`).join('')}`;
    }).join('');
    const has = f => ks.some(k => S.days[k]?.[f]);
    return [top, `<div class="wk"><button type="button" class="round" id="wp" data-act="week" data-n="-7" aria-label="Previous week">${I.left}</button><span>Week ${w.week} of ${w.year}</span><button type="button" class="round" id="wn" data-act="week" data-n="7" aria-label="Next week" ${ks[6] >= today ? 'disabled' : ''}>${I.right}</button></div>${has('rest') || (female && has('period')) ? `<div class="key">${female && has('period') ? '<span><i class="pdx"></i>Period day</span>' : ''}${has('rest') ? '<span><i class="rdx"></i>Rest day</span>' : ''}</div>` : ''}${hd}${body}${H.length < 4 && ideas ? `<p class="sub" style="margin:22px 0 8px">More ideas</p><div class="chips">${ideas}</div>` : ''}`];
  },

  timer({ S, T, today }) {
    const A = actsOf(S), t = S.timer, zz = C.sleepTotals(S.sessions)[today], now = T[today] || {}, L = rows(S.sessions).filter(s => C.key(new Date(s.s)) === today || C.key(new Date(s.e)) === today).sort((a, b) => b.s - a.s);
    const ideas = ['Reading', 'Exercise', 'Studying', 'Cooking'].filter(n => !A.some(a => a.name === n)).map(n => `<button type="button" data-act="addactivity" data-name="${n}">${n}</button>`).join('');
    const ticks = Array.from({ length: 60 }, (_, i) => `<line x1="100" y1="${i % 5 ? 9 : 7}" x2="100" y2="${i % 5 ? 13 : 16}" transform="rotate(${i * 6} 100 100)" stroke="var(--soft)" stroke-width="${i % 5 ? 1 : 2.4}"/>`).join('');
    return [`<div class="hero"><div class="dial"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="98" fill="var(--card)"/>${ticks}<circle id="arc" cx="100" cy="100" r="76" fill="none" stroke="var(--hot)" stroke-width="9" stroke-linecap="round" pathLength="60" stroke-dasharray="0 60" transform="rotate(-90 100 100)" opacity="0"/></svg><div><strong id="clk">0:00:00</strong><span>${t ? esc(S.activities[t.a].name) : 'Not running'}</span></div></div><div><div class="mid">${t ? btn('toggle', 'Stop and save', '', { id: t.a }) + btn('started', 'Change start', 'q') : A.length ? btn('session', 'Add past time') : ''}</div><p>${t ? `Started at ${esc(time(t.s))}. It keeps counting if you close the app.` : A.length ? 'Tap an activity below to start timing.' : 'Add an activity below, then tap it to start.'}</p></div></div>`,
      `<section>${head('Activities', btn('activity', 'Add activity', 'q'))}${A.length ? `<div class="list g">${A.map(a => { const on = t?.a === a.id; return `<div class="row ${on ? 'live' : ''}"><button type="button" class="main" id="t${a.id}" data-act="toggle" data-id="${a.id}" aria-label="${on ? 'Stop' : 'Start'} ${esc(a.name)}"><span class="stamp">${on ? I.stop : I.play}</span><span><b>${esc(a.name)}</b><small>${now[a.id] ? C.dur(now[a.id]) + ' saved today' : 'Nothing saved today'}</small></span></button><button type="button" class="more" id="e${a.id}" data-act="activity" data-id="${a.id}" aria-label="Edit ${esc(a.name)}">${I.edit}</button></div>`; }).join('')}</div>${A.length < 3 ? `<div class="chips" style="margin-top:12px">${ideas}</div>` : ''}` : `<div class="empty"><h3>What do you want to time?</h3><p>Tap one to add it, or write your own.</p><div class="chips">${ideas}</div></div>`}</section><section>${head('Sleep', btn('sleep', 'Add sleep', 'q'))}<div class="row ${t?.a === C.SLEEP ? 'live' : ''}"><button type="button" class="main" id="tsleep" data-act="toggle" data-id="sleep" aria-label="${t?.a === C.SLEEP ? 'Stop' : 'Start'} sleep"><span class="stamp">${t?.a === C.SLEEP ? I.stop : I.play}</span><span><b>Sleep</b><small>${zz ? C.dur(zz) + ' today' : 'Night sleep or a nap'}</small></span></button></div></section>${L.length ? `<section>${head(C.sum(now) ? `Today, ${C.dur(C.sum(now))}` : 'Today', t ? btn('session', 'Add past time', 'q') : '')}<div class="list g">${L.map(s => sessionRow(S, s)).join('')}</div></section>` : ''}`];
  },

  review({ S, T, ui, today }) {
    const ym = ui.ym, keys = C.monthKeys(ym), female = S.profile.gender === 'female';
    const H = habitsOf(S, true).map(h => ({ ...h, r: C.review(S, T, h.id, ym) })).filter(h => !h.archived || h.r.done);
    const order = S.cats.map(c => c.id); H.sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat) || a.created - b.created);
    const cals = H.map(h => {
      const r = h.r, plural = (x, w) => `${x} ${w}${x === 1 ? '' : 's'}`, rest = r.rest + (female ? 0 : r.period), per = female ? r.period : 0;
      return `<div class="cal"><h3>${esc(h.name)}</h3><p><span class="big">${r.done}</span><span>${h.goal < 7 ? `check-in${r.done === 1 ? '' : 's'}, goal is ${r.of} (${h.goal} a week)` : `check-in${r.done === 1 ? '' : 's'} out of ${r.of} days`}</span></p><div class="bar"><i style="width:${Math.min(100, r.of ? r.done / r.of * 100 : 0)}%"></i></div><div class="grid">${weekdays().map(w => `<span>${esc(w.slice(0, 2))}</span>`).join('')}${pads(ym)}${keys.map(k => { const y = C.isDone(S, T, h.id, k), z = y ? '' : C.pause(S, h.id, k); return `<button type="button" id="g${h.id}${k}" data-act="mark" data-id="${h.id}" data-k="${k}" class="${y ? 'd' : z === 'period' && female ? 'pdx' : z ? 'rdx' : ''}" ${k > today ? 'disabled' : ''} aria-pressed="${y}" aria-label="${esc(long(k))}${z ? `, ${z} day` : ''}">${+k.slice(8)}</button>`; }).join('')}</div><div class="key">${per ? `<span><i class="pdx"></i>${plural(per, 'period day')}</span>` : ''}${rest ? `<span><i class="rdx"></i>${plural(rest, 'rest day')}</span>` : ''}${r.best > 1 ? `<span>Longest run: ${r.best} days</span>` : ''}</div></div>`;
    }).join('');
    const per = {}, days = keys.map(k => T[k] || {});
    for (const d of days) for (const [a, v] of Object.entries(d)) { (per[a] ??= { v: 0, d: 0 }).v += v; per[a].d++; }
    const P = Object.entries(per).sort((a, b) => b[1].v - a[1].v), pick = per[ui.pick] ? ui.pick : 'all';
    const f = facts(S, T, ym, today), c = compare(f), past = ym < C.monthOf(today);
    const top = monthBar(ym, 'month', 'h1', { max: C.monthOf(today) }) + `<div class="chips tabs">${[['main', 'Check-ins'], ['sleep', 'Sleep']].map(([id, t]) => `<button type="button" id="tab-${id}" data-act="tab" data-id="${id}" aria-pressed="${ui.tab === id}">${t}</button>`).join('')}</div>`;
    if (ui.tab === 'sleep') return [top, sleepReview(S, ui, today)];
    const quote = `<blockquote>${esc(quoteFor(today))}</blockquote>`;
    return [top, quote + (f.any ? `<button type="button" class="wrapcard" id="wrapgo" data-act="wrap" data-ym="${ym}"><span><b>${past ? `Your ${esc(mon(ym))} wrap` : `${esc(mon(ym))} so far`}</b>${past ? 'See what you did with your month' : 'A look at the month up to today'}</span>${I.right}</button>` : '') +
      `<section>${head('Habit check-ins')}${H.length ? `<div class="cals">${cals}</div>` : '<p class="sub">Add a habit and its calendar appears here.</p>'}</section><section>${head('Timer check-ins' + (P.length ? ', ' + C.dur(P.reduce((a, x) => a + x[1].v, 0)) : ''))}${P.length ? `<div class="cals">${P.map(([a, x]) => timeCard(S.activities[a].name, x, keys.map(k => T[k]?.[a] || 0), ym, today)).join('')}</div><h3 style="margin-top:28px">Time per day</h3><div class="chips" style="margin-top:10px">${[['all', 'All'], ...P.map(([a]) => [a, S.activities[a].name])].map(([id, nm]) => `<button type="button" id="k${id}" data-act="pick" data-id="${id}" aria-pressed="${pick === id}">${esc(nm)}</button>`).join('')}</div>${chart(days.map(d => pick === 'all' ? C.sum(d) : d[pick] || 0), ui)}${sessionList(S, ym, x => x.a !== C.SLEEP)}` : '<p class="sub">Time you save in Timer is added up here.</p>'}</section>` +
      (f.prev && f.any ? `<section>${head(`${mon(f.prev.ym)} and ${mon(ym)}`)}<div class="cals">${c.time.length ? `<div class="cal"><h3>Time</h3>${compareRows(f, c.time, v => v ? C.dur(v) : '0')}</div>` : ''}${c.habits.length ? `<div class="cal"><h3>Habit check-ins</h3>${compareRows(f, c.habits, v => v)}</div>` : ''}</div></section>` : '')];
  },

  profile({ S, ui, cloud, unsent }) {
    const p = S.profile, row = (act, a, b) => `<button type="button" class="pr" id="p-${act}" data-act="${act}"><span>${a}</span><span>${esc(b)}</span></button>`;
    return [`<div class="who"><i>${esc(p.name[0]?.toUpperCase() || '?')}</i><h1>${esc(p.name)}</h1></div>`,
      `<section>${row('me', 'Name, gender and age', [{ male: 'Male', female: 'Female', none: 'Not said' }[p.gender], p.age].filter(Boolean).join(', '))}${row('theme', 'Theme', THEMES.find(t => t[0] === p.theme)[1])}${row('cats', 'Habit categories', S.cats.map(c => c.name).join(', '))}${row('hidden', 'Hidden habits and activities', habitsOf(S, true).filter(h => h.archived).length + actsOf(S, true).filter(a => a.archived).length)}${row('notify', 'Reminders', ui.notify)}</section>${cloud.ready ? `<section>${head('Your account')}${cloud.state === 'out' ? `<p class="sub">Sign in with Google to see the same calendar, habits and times on every phone and computer you use.</p><div class="foot" style="margin-top:12px">${btn('signin', 'Continue with Google')}</div>` : row('account', esc(cloud.email || 'Google account'), cloudLine(cloud, unsent))}</section>` : ''}<section>${head('Your data')}<p class="sub">${cloud.email ? 'Saved on this device and in your account. A backup is an extra copy that only you hold.' : 'Everything is saved only on this device. Nobody else can see it. Save a backup now and then, because clearing your browser data also clears the app.'}</p><div class="foot" style="margin-top:12px">${btn('backup', 'Save a backup', 'q')}${btn('restore', 'Open a backup', 'q')}</div><div class="foot" style="margin-top:10px">${btn('erase', 'Delete all my data', 'q')}</div><input type="file" id="file" accept="application/json,.json" hidden></section>`];
  }
};

export const themeList = now => `<div class="opts">${THEMES.map(([id, n]) => `<button type="button" class="thm" id="th-${id}" data-act="settheme" data-id="${id}" aria-pressed="${id === now}"><i style="background:${{ teal: '#d6e7e5', blue: '#d9e6f5', plum: '#e6dff0', sand: '#f0e4d2', night: '#1d3336' }[id]}"></i><i style="background:${{ teal: '#1f5c63', blue: '#2a5a94', plum: '#694a8c', sand: '#7a5230', night: '#12191c' }[id]}"></i>${n}${id === now ? '<em>Selected</em>' : ''}</button>`).join('')}</div>`;

/** One short line about how the account is doing. */
export const cloudLine = (c, unsent) => c.error || { wait: 'Connecting…', choose: 'One question left. Tap to finish', new: 'Signed in', on: unsent ? 'Saved here, sending to your account' : 'Up to date' }[c.state] || '';

export const intro = ({ S, ui, today, cloud }) => {
  const p = S.profile, d = C.day(today), end = (b, more = '') => `<p class="err" id="ierr" role="alert"></p><div class="end">${btn('next', b)}${more}</div>`;
  return [
    () => `<div class="leaf" aria-hidden="true"><p>${esc(fmt(d, { month: 'long', year: 'numeric' }))}</p><strong>${d.getDate()}</strong><span>${esc(fmt(d, { weekday: 'long' }))}</span></div><h1>Your days, in one place</h1><p>Calendar, to-dos, habits, a timer and a monthly review.</p><label>What is your name?<input id="i-name" maxlength="40" autocomplete="given-name" value="${esc(p.name)}"></label>${end('Continue')}${!cloud.ready ? '' : cloud.state === 'out' ? `<p>Already use it on another device, or want it on more than one?</p>${btn('signin', 'Continue with Google', 'q')}` : `<p role="status">${esc(cloud.state === 'wait' ? cloud.error || 'Signing you in…' : `Signed in as ${cloud.email}`)}</p>`}`,
    () => `<h1>What is your gender?</h1><div class="opts">${[['male', 'Male'], ['female', 'Female'], ['none', 'Prefer not to say']].map(([v, t]) => `<button type="button" id="i-${v}" data-act="gender" data-v="${v}" aria-pressed="${p.gender === v}">${t}</button>`).join('')}</div><p>If you are female, you can mark your period days. They stay on this device unless you choose otherwise.</p>${end('Continue')}`,
    () => `<h1>What is your age?</h1><label>Age in years<input id="i-age" type="number" inputmode="numeric" min="1" max="120" value="${p.age ?? ''}"></label>${end('Continue')}`,
    () => `<h1>Which parts of life do you want habits for?</h1><p>Choose as many as you like. You can add, rename or delete them later in Profile.</p><div class="chips" id="areas">${[...new Set([...AREAS, ...ui.areas])].map((n, i) => `<button type="button" id="i-c${i}" data-act="area" data-name="${esc(n)}" aria-pressed="${ui.areas.includes(n)}">${esc(n)}</button>`).join('')}</div><label>Add your own<input id="i-area" maxlength="30" autocomplete="off" placeholder="For example, Gardening"></label>${btn('ownarea', 'Add', 'q')}${end('Continue')}`,
    () => `<h1>Choose a theme</h1><p>You can change it any time in Profile.</p>${themeList(p.theme)}${end('Start using the app')}`
  ][ui.step]();
};
