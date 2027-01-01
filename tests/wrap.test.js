import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import { fresh, clean } from '../js/store.js';
import { facts, compare, slides } from '../js/wrap.js';
import { QUOTES, quoteFor } from '../js/quotes.js';

const H = 36e5;
const sample = () => {
  const S = fresh(), made = C.at('2027-01-01', '08:00');
  S.activities.r = { name: 'Reading', created: made }; S.activities.e = { name: 'Exercise', created: made };
  const add = (a, k, from, h) => { const s = C.at(k, from); S.sessions[a + k] = { a, s, e: s + h * H }; };
  for (let i = 1; i <= 20; i++) add('r', `2027-01-${C.p2(i)}`, '18:00', 1);
  for (let i = 1; i <= 10; i++) { add('r', `2027-02-${C.p2(i)}`, '18:00', 1); add('e', `2027-02-${C.p2(i)}`, '07:00', 2); }
  const s = C.at('2027-01-31', '22:00'); S.sessions.z = { a: 'sleep', s, e: s + 10 * H };
  S.habits.w = { name: 'Walk', cat: 'general', goal: 7, activity: '', minutes: 0, created: made, archived: false };
  S.habits.n = { name: 'New', cat: 'general', goal: 7, activity: '', minutes: 0, created: C.at('2027-02-19', '08:00'), archived: false };
  S.marks.w = Object.fromEntries([...C.monthKeys('2027-01').slice(0, 25), ...C.monthKeys('2027-02').slice(0, 14)].map(k => [k, true]));
  S.marks.n = Object.fromEntries(C.monthKeys('2027-02').slice(18).map(k => [k, true]));
  return S;
};
test('wrap totals leave sleep out and compare with the month before', () => {
  const S = sample(), f = facts(S, C.totals(S.sessions), '2027-02', '2027-03-01');
  assert.equal(f.total, 30 * H); assert.equal(f.acts[0].name, 'Exercise'); assert.equal(f.prev.total, 20 * H);
  assert.deepEqual(compare(f).time.find(x => x.id === 'r'), { id: 'r', name: 'Reading', now: 10 * H, was: 20 * H });
  assert.equal(f.habits.find(h => h.id === 'n').rate, 1, 'a habit counts from the day it was added');
  assert.equal(f.score, Math.round(24 / 38 * 100)); assert.equal(f.prev.score, 81);
});
test('a month in progress is judged up to today only', () => { const S = sample(); assert.equal(facts(S, {}, '2027-01', '2027-01-10').score, 100); });
test('slides work for full, first and empty months, and escape names', () => {
  const S = sample(); S.activities.e.name = '<img>'; const T = C.totals(S.sessions);
  const all = slides(facts(S, T, '2027-02', '2027-03-01'), '2027-03-01').join(''); assert.ok(!all.includes('<img>')); assert.match(all, /January and February/); assert.ok(!/undefined|NaN|null/.test(all));
  assert.ok(slides(facts(S, T, '2027-01', '2027-02-01'), '2027-02-01').length > 5);
  assert.equal(facts(fresh(), {}, '2027-01', '2027-02-01').any, false);
});
test('sleep belongs to the day you woke up, naps are added', () => {
  const a = C.at('2027-01-14', '22:00'), n = C.at('2027-01-15', '14:00');
  assert.deepEqual(C.sleepTotals({ a: { a: 'sleep', s: a, e: a + 10 * H }, n: { a: 'sleep', s: n, e: n + H } }), { '2027-01-15': 11 * H });
  assert.deepEqual(C.totals({ a: { a: 'sleep', s: a, e: a + H } }), {});
});
test('data saved by version 1 gets the sleep activity', () => { const S = clean({ v: 1, activities: { r: { name: 'Reading', color: 1 } } }); assert.deepEqual(Object.keys(S.activities).sort(), ['r', 'sleep']); });
test('a different quote every day for months', () => { assert.ok(QUOTES.length > 180); const ks = Array.from({ length: QUOTES.length }, (_, i) => C.shift('2027-01-01', i)); assert.equal(new Set(ks.map(quoteFor)).size, QUOTES.length); });
