import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import { fresh, clean } from '../js/store.js';

const H = 36e5, habit = o => ({ name: 'x', cat: 'general', goal: 7, activity: '', minutes: 0, linkedFrom: '', created: 1, archived: false, ...o });

test('week 1 contains 1 January', () => {
  assert.deepEqual(C.weekOf('2027-01-01'), { year: 2027, week: 1 });
  assert.deepEqual(C.weekOf('2026-12-28'), { year: 2027, week: 1 });
  assert.deepEqual(C.weekOf('2026-12-27'), { year: 2026, week: 52 });
  assert.deepEqual(C.weekOf('2027-01-15'), { year: 2027, week: 3 });
});
test('25 check-ins out of 31', () => {
  const S = fresh(); S.habits.h = habit(); S.marks.h = Object.fromEntries(C.monthKeys('2027-01').slice(0, 25).map(k => [k, true]));
  const r = C.review(S, {}, 'h', '2027-01'); assert.equal(r.done, 25); assert.equal(r.of, 31); assert.equal(r.best, 25);
});
test('period and rest days leave the count unless the habit was done anyway', () => {
  const S = fresh(); S.habits.h = habit(); S.habits.o = habit();
  for (const d of ['12', '13', '14', '15', '16']) S.days['2027-01-' + d] = { period: ['h'] };
  S.days['2027-01-06'] = { rest: ['h'] }; S.days['2027-01-27'] = { rest: ['h'] }; S.marks.h = { '2027-01-12': true };
  const r = C.review(S, {}, 'h', '2027-01'); assert.deepEqual([r.period, r.rest, r.of, r.done], [4, 2, 25, 1]);
  assert.equal(C.review(S, {}, 'o', '2027-01').of, 31);
});
test('weekly goal sets the month goal', () => {
  const S = fresh(); S.habits.h = habit({ goal: 4 }); assert.equal(C.review(S, {}, 'h', '2027-01').of, 18);
});
test('20 hours of reading, split at midnight', () => {
  const s = {}; for (let i = 1; i <= 20; i++) { const t = C.at(`2027-01-${C.p2(i)}`, '21:00'); s['s' + i] = { a: 'r', s: t, e: t + H }; }
  assert.equal(Object.values(C.totals(s)).reduce((n, d) => n + d.r, 0), 20 * H);
  const t = C.at('2027-01-31', '23:30'), T = C.totals({ a: { a: 'r', s: t, e: t + H } });
  assert.equal(T['2027-01-31'].r, H / 2); assert.equal(T['2027-02-01'].r, H / 2);
});
test('timer ticks a linked habit, and a hand-made change wins', () => {
  const S = fresh(); S.habits.h = habit({ activity: 'e', minutes: 30, linkedFrom: '2027-01-02' }); const T = { '2027-01-01': { e: H }, '2027-01-02': { e: H / 2 }, '2027-01-03': { e: H / 2 - 1000 } };
  assert.equal(C.isDone(S, T, 'h', '2027-01-01'), false); assert.equal(C.isDone(S, T, 'h', '2027-01-02'), true); assert.equal(C.isDone(S, T, 'h', '2027-01-03'), false);
  S.marks.h = { '2027-01-02': false }; assert.equal(C.isDone(S, T, 'h', '2027-01-02'), false);
});
test('reminders fire once, at the right time', () => {
  const S = fresh(), t = C.at('2027-01-07', '11:00'); S.meetings.m = { title: 'M', date: '2027-01-07', start: '11:00', end: '12:00', remind: 15, told: false }; S.todos.d = { title: 'T', date: '2027-01-07', time: '11:00', done: 0, told: false };
  assert.equal(C.dueReminders(S, t - 16 * 6e4).length, 0); assert.equal(C.dueReminders(S, t - 15 * 6e4).length, 1); assert.equal(C.dueReminders(S, t).length, 2);
  S.meetings.m.told = true; S.todos.d.done = 1; assert.equal(C.dueReminders(S, t).length, 0);
});
test('only safe meeting links', () => {
  assert.equal(C.cleanLink('meet.google.com/abc'), 'https://meet.google.com/abc'); assert.equal(C.cleanLink(''), '');
  for (const x of ['javascript:alert(1)', 'http://a.com', 'data:text/html,x', 'hello']) assert.equal(C.cleanLink(x), null);
});
test('google calendar link', () => assert.match(C.googleLink({ title: 'A & B', date: '2027-01-07', start: '11:00', end: '12:00', link: '' }), /text=A\+%26\+B&dates=20270107T110000%2F20270107T120000/));
test('durations', () => { assert.equal(C.dur(H), '1 h'); assert.equal(C.dur(H - 20), '1 h'); assert.equal(C.dur(65 * 6e4), '1 h 5 min'); assert.equal(C.dur(5000), '5 sec'); assert.equal(C.dur(H - 1000), '1 h'); });
test('bad saved data is cleaned, good data survives', () => {
  assert.equal(clean(null), null); assert.equal(clean({ v: 2 }), null);
  const S = clean({ v: 1, habits: { h: { name: 'x', cat: 'nope' }, '"><img>': { name: 'y' } }, sessions: { s: { a: 'gone', s: 1, e: 2 } }, meetings: { m: { title: 'x', date: '2027-01-07', start: '11:00', end: '12:00', link: 'javascript:1' } } });
  assert.deepEqual(Object.keys(S.habits), ['h']); assert.equal(S.habits.h.cat, 'general'); assert.deepEqual(S.sessions, {}); assert.equal(S.meetings.m.link, '');
  assert.deepEqual(clean(JSON.parse(JSON.stringify(S))), S);
});
