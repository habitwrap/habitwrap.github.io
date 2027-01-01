// The sheets that add and edit things.
import * as C from './core.js';
import { $, esc, sheet, field, select, btn, toast, fmt } from './ui.js';
import { uid } from './store.js';
import { habitsOf, actsOf, monthBar, weekdays, cloudLine } from './views.js';

const foot = (...b) => `<div class="foot">${b.join('')}</div>`;
const nice = k => fmt(C.day(k), { weekday: 'short', day: 'numeric', month: 'short' });

// ---- date picker: tap one or many days
let P = null;
export const drawPicker = () => {
  const box = $('picker'); if (!box) return;
  const n = P.on.size;
  box.innerHTML = monthBar(P.ym, 'pickmonth', 'b', { min: C.monthOf(P.today) }) + `<div class="pick">${weekdays().map(w => `<span>${esc(w[0])}</span>`).join('')}${'<span></span>'.repeat(C.lead(P.ym))}${C.monthKeys(P.ym).map(k => `<button type="button" id="q${k}" data-act="pickday" data-k="${k}" aria-pressed="${P.on.has(k)}" aria-label="${esc(nice(k))}" ${k < P.today ? 'disabled' : ''}>${+k.slice(8)}</button>`).join('')}</div><p class="sub" aria-live="polite">${n ? [...P.on].sort().slice(0, 4).map(nice).map(esc).join('; ') + (n > 4 ? ` and ${n - 4} more` : '') : 'No day chosen yet'}</p>`;
};
const picker = (today, on, ym) => { P = { today, on: new Set(on), ym: ym || C.monthOf(today) }; return '<div class="picker" id="picker"></div>'; };
export const pickDay = k => { P.on.has(k) ? P.on.delete(k) : P.on.add(k); drawPicker(); $('q' + k)?.focus(); };
export const pickMonth = n => { P.ym = C.shiftMonth(P.ym, n); drawPicker(); };

const addCopies = (S, title, time, dates) => { for (const date of dates) S.todos[uid('d')] = { title, date, time, done: 0, told: C.at(date, time || '23:59') <= Date.now(), created: Date.now() }; };

export const todo = (X, id) => {
  const { S, today, save } = X, t = id && S.todos[id];
  sheet(t ? 'Edit to-do' : 'Add to-do', field('What do you need to do?', 'f-title', 'maxlength="120" autocomplete="off"', t?.title) + (t ? field('Date (optional)', 'f-date', 'type="date"', t.date) : `<div><label>Which days? Tap one or more.</label>${picker(today, [today])}</div>`) + field('Remind me at (optional)', 'f-time', 'type="time"', t?.time) + (t?.date && !t.done ? `<a class="btn q" href="${esc(C.googleLink({ title: t.title, date: t.date, start: t.time || '09:00' }))}" target="_blank" rel="noopener noreferrer">Add to Google Calendar</a>` : ''), {
    extra: t ? foot(btn('delete', 'Delete', 'q', { kind: 'todos', id })) : '',
    onOk() {
      const title = $('f-title').value.trim(), time = $('f-time').value;
      if (!title) return 'Please type what you need to do.';
      if (t) {
        const date = $('f-date').value;
        if (time && !date) return 'A reminder needs a date.';
        if (date !== t.date || time !== t.time) t.told = false;
        Object.assign(t, { title, date, time });
      } else {
        if (time && !P.on.size) return 'A reminder needs at least one day.';
        P.on.size ? addCopies(S, title, time, P.on) : (S.todos[uid('d')] = { title, date: '', time: '', done: 0, told: false, created: Date.now() });
      }
      save(); if (time) X.askNotify();
    }
  });
  drawPicker(); if (!t) $('f-title').focus();
};
export const again = (X, id) => {
  const { S, today, save } = X, t = S.todos[id];
  sheet('Done. Do this again?', `<p>${esc(t.title)}</p><p class="sub">If you will do it again, tap the days. Use the arrow for next month.</p>${picker(C.shift(today, 1), [])}`, {
    ok: 'Save these days', cancel: 'No, finished',
    onOk() { if (!P.on.size) return 'Tap at least one day, or choose "No, finished".'; const n = P.on.size; addCopies(S, t.title, t.time, P.on); save(); toast(`Added for ${n} day${n > 1 ? 's' : ''}.`); }
  });
  drawPicker();
};

export const meeting = (X, id) => {
  const { S, ui, save } = X, m = id ? S.meetings[id] : { title: '', date: ui.calDay, start: '10:00', end: '11:00', link: '', remind: 15 };
  sheet(id ? 'Edit meeting' : 'Add meeting', field('Meeting name', 'f-title', 'maxlength="120" autocomplete="off"', m.title) + field('Date', 'f-date', 'type="date"', m.date) + `<div class="two">${field('Starts', 'f-start', 'type="time"', m.start)}${field('Ends', 'f-end', 'type="time"', m.end)}</div>` + field('Meeting link (optional)', 'f-link', 'type="url" inputmode="url" autocomplete="off" placeholder="Paste a Meet, Zoom or Teams link"', m.link) + select('Reminder', 'f-remind', [['', 'None'], [0, 'At the start'], [5, '5 minutes before'], [15, '15 minutes before'], [30, '30 minutes before'], [60, '1 hour before']], m.remind ?? '') + (id ? `<a class="btn q" href="${esc(C.googleLink(m))}" target="_blank" rel="noopener noreferrer">Add to Google Calendar</a>` : ''), {
    extra: id ? foot(btn('delete', 'Delete', 'q', { kind: 'meetings', id })) : '',
    onOk() {
      const title = $('f-title').value.trim(), date = $('f-date').value, start = $('f-start').value, end = $('f-end').value, link = C.cleanLink($('f-link').value), r = $('f-remind').value;
      if (!title) return 'Please type a name.';
      if (!date || !start || !end) return 'Please fill in the date and both times.';
      if (link === null) return 'That link doesn’t look right. It should start with https://';
      const remind = r === '' ? null : +r, same = id && m.date === date && m.start === start && m.remind === remind;
      S.meetings[id || uid('m')] = { title, date, start, end, link, remind, told: same ? m.told : C.at(date, start) <= Date.now() };
      ui.calDay = date; ui.cal = C.monthOf(date); save(); if (remind != null) X.askNotify();
    }
  });
  if (!id) $('f-title').focus();
};

export const habit = (X, id) => {
  const { S, today, save } = X, h = id ? S.habits[id] : { name: '', cat: S.cats[0].id, goal: 7, activity: '', minutes: 30 }, A = actsOf(S, true).filter(a => !a.archived || a.id === h.activity);
  sheet(id ? 'Edit habit' : 'Add habit', field('Habit', 'f-title', 'maxlength="60" autocomplete="off" placeholder="Walk after dinner"', h.name) + select('Category', 'f-cat', S.cats.map(c => [c.id, c.name]), h.cat) + select('How often?', 'f-goal', [[7, 'Every day'], ...[6, 5, 4, 3, 2].map(n => [n, `${n} days a week`]), [1, 'Once a week']], h.goal) + (A.length ? select('Tick it automatically from the timer', 'f-act', [['', 'No'], ...A.map(a => [a.id, a.name])], h.activity) + field('Minutes needed in a day', 'f-min', 'type="number" inputmode="numeric" min="1" max="1440"', h.minutes || 30) : '<p class="sub">Add an activity in Timer and you can link it here, so the habit ticks itself.</p>'), {
    extra: id ? foot(btn('hide', h.archived ? 'Show again' : 'Hide, keep history', 'q', { kind: 'habits', id }), btn('delete', 'Delete', 'q', { kind: 'habits', id })) : '',
    onOk() {
      const name = $('f-title').value.trim(), activity = $('f-act')?.value || '', minutes = Math.round(+($('f-min')?.value || 0));
      if (!name) return 'Please type a name.';
      if (activity && !(minutes >= 1 && minutes <= 1440)) return 'Please enter between 1 and 1440 minutes.';
      const linkedFrom = !activity ? '' : activity === h.activity ? h.linkedFrom : today;
      S.habits[id || uid('h')] = { ...h, name, cat: $('f-cat').value, goal: +$('f-goal').value, activity, minutes: activity ? minutes : 0, linkedFrom, created: h.created || Date.now(), archived: !!h.archived };
      save();
    }
  });
  const sync = () => { if ($('f-act')) $('f-min').closest('label').hidden = !$('f-act').value; };
  $('f-act')?.addEventListener('change', sync); sync();
  if (!id) $('f-title').focus();
};

/** Which habits does this period or rest day pause? The last choice is offered again. */
export const pause = (X, kind) => {
  const { S, ui, save } = X, k = ui.day, now = S.days[k]?.[kind], H = habitsOf(S), word = kind === 'period' ? 'Period day' : 'Rest day';
  const last = Object.keys(S.days).filter(d => S.days[d][kind]).sort().pop(), on = now || (last ? S.days[last][kind] : []);
  sheet(word, `<p>${esc(fmt(C.day(k), { weekday: 'long', day: 'numeric', month: 'long' }))}</p><fieldset><legend>Which habits are paused? They won’t count as missed.</legend>${H.map(h => `<label class="check"><input type="checkbox" id="f-${h.id}" value="${h.id}" ${on.includes(h.id) ? 'checked' : ''}>${esc(h.name)}</label>`).join('')}</fieldset>`, {
    ok: now ? 'Save' : 'Mark this day', extra: now ? foot(btn('unpause', `Not a ${word.toLowerCase()}`, 'q', { kind })) : '',
    onOk() { const kept = (now || []).filter(i => S.habits[i]?.archived); (S.days[k] ??= {})[kind] = [...kept, ...H.filter(h => $('f-' + h.id).checked).map(h => h.id)]; save(); }
  });
};

export const activity = (X, id) => {
  const { S, save } = X, a = id ? S.activities[id] : { name: '' };
  sheet(id ? 'Edit activity' : 'Add activity', field('Activity', 'f-title', 'maxlength="60" autocomplete="off" placeholder="Reading"', a.name), {
    extra: id ? foot(btn('hide', a.archived ? 'Show again' : 'Hide, keep history', 'q', { kind: 'activities', id }), btn('delete', 'Delete', 'q', { kind: 'activities', id })) : '',
    onOk() { const name = $('f-title').value.trim(); if (!name) return 'Please type a name.'; S.activities[id || uid('a')] = { ...a, name, created: a.created || Date.now(), archived: !!a.archived }; save(); }
  });
  if (!id) $('f-title').focus();
};

// A time left as it was keeps its exact seconds.
const stamp = (k, hm, old) => old && C.key(new Date(old)) === k && C.hm(old) === hm ? old : C.at(k, hm);
export const sleep = (X, id) => {
  const { S, save, today } = X, s = id && S.sessions[id];
  const span = () => {
    const k = $('f-date').value, f = $('f-start').value, t = $('f-end').value; if (!k || !f || !t || f === t) return null;
    const e = stamp(k, t, s?.e), b = stamp(f < t ? k : C.shift(k, -1), f, s?.s); return e > b ? { s: b, e } : null;
  };
  sheet(s ? 'Edit sleep' : 'Add sleep', `<p class="sub">Night sleep or a nap. A rough time is fine.</p><div class="two">${field('Fell asleep', 'f-start', 'type="time"', s ? C.hm(s.s) : '22:00')}${field('Woke up', 'f-end', 'type="time"', s ? C.hm(s.e) : '07:00')}</div>` + field('Day you woke up', 'f-date', `type="date" max="${today}"`, s ? C.key(new Date(s.e)) : today) + '<h3 id="f-len"></h3>', {
    extra: s ? foot(btn('delete', 'Delete', 'q', { kind: 'sessions', id })) : '',
    onOk() {
      const x = span(); if (!x) return 'Please fill in both times and the day.';
      if (x.e > Date.now() + 6e4) return 'The time you woke up is in the future. Please check it.';
      if (Object.entries(S.sessions).some(([i, o]) => i !== id && o.a === C.SLEEP && o.s < x.e && x.s < o.e)) return 'You already added sleep for part of this time.';
      S.sessions[id || uid('s')] = { a: C.SLEEP, ...x }; save(); toast(`Saved ${C.dur(x.e - x.s)} of sleep.`);
    }
  });
  const show = () => { const x = span(); $('f-len').textContent = x ? `${C.dur(x.e - x.s)} of sleep` : ''; };
  for (const i of ['f-date', 'f-start', 'f-end']) $(i).addEventListener('input', show); show();
};
export const session = (X, id) => {
  if (id && X.S.sessions[id]?.a === C.SLEEP) return sleep(X, id);
  const { S, save, today } = X, s = id && S.sessions[id], a = s?.s ?? Math.max(Date.now() - 36e5, C.at(today, '00:00')), b = s?.e ?? Date.now();
  const A = actsOf(S, true).filter(x => !x.archived || x.id === s?.a);
  const span = () => {
    const k = $('f-date').value, f = $('f-start').value, t = $('f-end').value; if (!k || !f || !t) return null;
    const from = stamp(k, f, s?.s); let to = stamp(t > f ? k : C.shift(k, 1), t, s?.e);
    if (t === f && s && from === s.s && C.hm(s.e) === t) to = s.e;
    return to > from ? { s: from, e: to } : null;
  };
  sheet(s ? 'Edit time' : 'Add past time', select('Activity', 'f-a', A.map(x => [x.id, x.name]), s?.a) + field('Date', 'f-date', `type="date" max="${today}"`, C.key(new Date(a))) + `<div class="two">${field('From', 'f-start', 'type="time"', C.hm(a))}${field('To', 'f-end', 'type="time"', C.hm(b))}</div><h3 id="f-len"></h3>`, {
    extra: s ? foot(btn('delete', 'Delete', 'q', { kind: 'sessions', id })) : '',
    onOk() {
      const x = span(); if (!x) return 'Please fill in the date and both times.';
      if (x.e > Date.now() + 6e4) return 'The end is in the future. Please check the times.';
      S.sessions[id || uid('s')] = { a: $('f-a').value, ...x }; save(); toast(`Saved ${C.dur(x.e - x.s)} of ${S.activities[$('f-a').value].name}.`);
    }
  });
  const show = () => { const x = span(); $('f-len').textContent = x ? C.dur(x.e - x.s) + (C.key(new Date(x.s)) !== C.key(new Date(x.e)) ? ', ending the next day' : '') : ''; };
  for (const i of ['f-date', 'f-start', 'f-end']) $(i).addEventListener('input', show); show();
};
export const started = X => {
  const { S, save, today } = X, t = S.timer;
  sheet('Change start time', field('Date', 'f-date', `type="date" max="${today}"`, C.key(new Date(t.s))) + field('Started at', 'f-start', 'type="time"', C.hm(t.s)), {
    onOk() { const k = $('f-date').value, f = $('f-start').value; if (!k || !f) return 'Please fill in both.'; const s = stamp(k, f, t.s); if (s > Date.now()) return 'The start can’t be in the future.'; if (S.timer) S.timer.s = s; save(); }
  });
};

export const cats = X => {
  const { S } = X;
  sheet('Habit categories', `<div class="list">${S.cats.map(c => `<button type="button" class="pr" data-act="cat" data-id="${c.id}"><span>${esc(c.name)}</span><span>Edit</span></button>`).join('')}</div>${btn('cat', 'Add a category')}`, { cancel: 'Close' });
};
export const cat = (X, id) => {
  const { S, save } = X, c = S.cats.find(c => c.id === id) || { name: '' }, n = habitsOf(S, true).filter(h => h.cat === id).length, others = S.cats.filter(x => x.id !== id);
  sheet(id ? 'Edit category' : 'Add category', field('Category', 'f-title', 'maxlength="30" autocomplete="off"', c.name) + (id && others.length ? `${n ? select(`If you delete it, move its ${n} habit${n > 1 ? 's' : ''} to`, 'f-to', others.map(o => [o.id, o.name])) : ''}` : ''), {
    extra: id && others.length ? foot(btn('delcat', 'Delete category', 'q', { id })) : '',
    onOk() { const name = $('f-title').value.trim(); if (!name) return 'Please type a name.'; if (S.cats.some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return 'You already have that category.'; id ? (c.name = name) : S.cats.push({ id: uid('c'), name }); save(); }
  });
};
export const me = X => {
  const p = X.S.profile;
  sheet('About you', field('Name', 'f-title', 'maxlength="40" autocomplete="given-name"', p.name) + select('Gender', 'f-gender', [['male', 'Male'], ['female', 'Female'], ['none', 'Prefer not to say']], p.gender) + '<p class="sub">If you are female, you can mark your period days.</p>' + field('Age', 'f-age', 'type="number" inputmode="numeric" min="1" max="120"', p.age ?? ''), {
    onOk() { const name = $('f-title').value.trim(), age = +$('f-age').value; if (!name) return 'Please type your name.'; if (!(Number.isInteger(age) && age > 0 && age < 121)) return 'Please enter your age.'; Object.assign(p, { name, age, gender: $('f-gender').value }); X.save(); }
  });
};
export const hidden = X => {
  const { S } = X, L = [...habitsOf(S, true).filter(h => h.archived).map(h => ['habit', h]), ...actsOf(S, true).filter(a => a.archived).map(a => ['activity', a])];
  sheet('Hidden habits and activities', L.length ? L.map(([k, x]) => `<button type="button" class="pr" data-act="${k}" data-id="${x.id}"><span>${esc(x.name)}</span><span>Open</span></button>`).join('') : '<p class="sub">Nothing is hidden.</p>', { cancel: 'Close' });
};

export const account = (X, c, unsent) => {
  const p = X.S.profile;
  sheet('Your account', `<p>${esc(c.email)}</p><p class="sub" role="status">${esc(cloudLine(c, unsent))}</p>` +
    (p.gender === 'female' ? `<label class="check"><input type="checkbox" id="f-period" ${p.syncPeriod ? 'checked' : ''}>Also copy my period days to my other devices</label><p class="sub">When this is off, period days never leave this device.</p>` : '') +
    '<p class="sub">Other people who use the app cannot open your data. The person who runs the app looks after the database, so they could technically see what is saved there.</p>', {
    cancel: 'Close', extra: `<div class="foot">${btn('leave', 'Sign out', 'q')}${btn('leave', 'Sign out and clear this device', 'q', { clear: 1 })}</div>`
  });
  $('f-period')?.addEventListener('change', () => { p.syncPeriod = $('f-period').checked; X.save(); });
};
/** The account and this device both have something. */
export const choose = c => sheet(c.has ? 'This account already has data' : 'Add what is on this device?', `<p>${esc(c.email)}</p><p>${c.has ? 'This device has its own habits and times too. What should happen to them?' : 'This device holds data from another account. Should it be added to this one?'}</p>` +
  `<div class="list">${btn('link', c.has ? 'Combine both' : 'Yes, add it', '', { how: 'join' })}${btn('link', c.has ? 'Use only my account’s data' : 'No, start empty', 'q', { how: c.has ? 'account' : 'fresh' })}</div><p class="sub">${c.has ? 'The second choice removes' : 'Starting empty removes'} what is on this device now. If you are not sure, save a backup first in Profile.</p>`, { cancel: 'Decide later' });
