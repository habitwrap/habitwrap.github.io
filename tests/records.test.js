import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, clean } from '../js/store.js';
import { flatten, build, diff, patch, docOf, track, wire, merge, join } from '../js/records.js';

const habit = (name, o) => ({ name, cat: 'c1', goal: 7, activity: '', minutes: 0, linkedFrom: '', created: 1, archived: false, ...o });
const base = () => { const S = fresh(); S.profile = { name: 'A', gender: 'female', age: 24, theme: 'plum', ready: true, syncPeriod: false }; S.cats = [{ id: 'c1', name: 'Health' }, { id: 'c2', name: 'Mind' }]; S.habits.h1 = habit('Walk'); S.activities.a1 = { name: 'Reading', created: 1, archived: false }; return S; };
// A pretend account and devices that follow the same steps as cloud.js.
const server = () => ({ r: {} });
const device = (S = base()) => ({ S, M: { t: {}, dirty: {} } });
const edit = (d, now, f) => { const a = flatten(d.S); f(d.S); track(d.M, a, flatten(d.S), now); };
const send = (d, sv) => { const R = flatten(d.S); for (const k of Object.keys(d.M.dirty)) { sv.r[k] = wire(d.M, R, k); delete d.M.dirty[k]; if (k.endsWith('/period') && !d.S.profile.syncPeriod) delete d.M.t[k]; } };
const get = (d, sv, now = 1e6) => { d.S = build(merge(d.M, flatten(d.S), sv.r, now)); };
const link = (d, sv, now) => { d.S = build(join(d.M, d.S, sv.r, now)); send(d, sv); };

test('records turn back into the same data', () => {
  const S = base(); S.marks.h1 = { '2027-01-01': true, '2027-01-02': false }; S.days['2027-01-03'] = { rest: ['h1'], period: ['h1'] }; S.sessions.s1 = { a: 'a1', s: 1e12, e: 1e12 + 5000 }; S.timer = { a: 'a1', s: 5 }; S.wrapped = '2026-12';
  S.todos.d1 = { title: 'x', date: '2027-01-01', time: '10:00', done: 0, told: true, created: 1 }; S.meetings.m1 = { title: 'm', date: '2027-01-01', start: '10:00', end: '11:00', link: '', remind: null, told: false };
  assert.deepEqual(build(flatten(S)), clean(S));
});
test('undo keeps what came from elsewhere', () => {
  const S = base(), before = flatten(S); delete S.habits.h1; const back = diff(flatten(S), before); S.habits.h2 = habit('New');
  assert.deepEqual(Object.keys(build(patch(flatten(S), back)).habits).sort(), ['h1', 'h2']);
});
test('records stay in few documents', () => {
  const S = new Set(); for (let i = 0; i < 2000; i++) S.add(docOf('sessions/s' + i)); assert.equal(S.size, 16);
  assert.equal(docOf('marks/h1/2027-01-05'), 'm-2027'); assert.equal(docOf('days/2027-01-05/rest'), 'm-2027'); assert.equal(docOf('told/todos/d1'), docOf('todos/d1')); assert.equal(docOf('profile/name'), 'main');
});
test('different changes on two devices are both kept', () => {
  const sv = server(), a = device(), b = device(fresh()); link(a, sv, 10); get(b, sv);
  assert.equal(b.S.habits.h1.name, 'Walk');
  edit(a, 20, S => { S.marks.h1 = { '2027-01-01': true }; }); edit(b, 21, S => { S.marks.h1 = { '2027-01-02': true }; S.habits.h1.name = 'Long walk'; });
  send(b, sv); get(a, sv); send(a, sv); get(b, sv);
  for (const d of [a, b]) { assert.deepEqual(d.S.marks.h1, { '2027-01-01': true, '2027-01-02': true }); assert.equal(d.S.habits.h1.name, 'Long walk'); }
  edit(b, 30, S => { delete S.habits.h1; delete S.marks.h1; }); send(b, sv); get(a, sv); assert.deepEqual(a.S.habits, {});
});
test('an old change that arrives late does not replace a newer one', () => {
  const sv = server(), a = device(), b = device(fresh()); link(a, sv, 10); get(b, sv);
  edit(a, 20, S => { S.habits.h1.name = 'Old'; }); edit(b, 30, S => { S.habits.h1.name = 'Newest'; }); send(b, sv);
  send(a, sv); // the offline device sends before it has read
  get(b, sv); assert.equal(b.S.habits.h1.name, 'Newest'); send(b, sv); get(a, sv); assert.equal(a.S.habits.h1.name, 'Newest');
});
test('a reminder on one device does not undo "done" on another', () => {
  const sv = server(), a = device(), b = device(fresh()); a.S.todos.d1 = { title: 'x', date: '2027-01-01', time: '10:00', done: 0, told: false, created: 1 }; link(a, sv, 10); get(b, sv);
  edit(a, 20, S => { S.todos.d1.done = 99; }); send(a, sv); edit(b, 30, S => { S.todos.d1.told = true; }); send(b, sv); get(a, sv); get(b, sv);
  for (const d of [a, b]) assert.deepEqual([d.S.todos.d1.done, d.S.todos.d1.told], [99, true]);
});
test('a wrong clock does not block later changes', () => {
  const sv = server(), a = device(), b = device(fresh()); link(a, sv, 9e9); get(b, sv); edit(b, 50, S => { S.habits.h1.name = 'B'; }); send(b, sv); get(a, sv); assert.equal(a.S.habits.h1.name, 'B');
});
test('period days stay on the device until the person says so', () => {
  const sv = server(), a = device(), b = device(fresh()); a.S.days['2027-01-03'] = { period: ['h1'], rest: [] }; link(a, sv, 10); get(b, sv);
  edit(a, 20, S => { S.days['2027-01-04'] = { period: ['h1'] }; }); send(a, sv);
  const inCloud = () => Object.entries(sv.r).filter(([k, v]) => k.endsWith('/period') && !v.endsWith('|null')).length;
  assert.equal(inCloud(), 0); assert.ok(!Object.keys(sv.r).some(k => k.endsWith('/period')));
  edit(b, 25, S => { S.days['2027-01-09'] = { period: ['h1'] }; }); send(b, sv); assert.equal(inCloud(), 0);
  edit(a, 30, S => { S.profile.syncPeriod = true; }); send(a, sv); assert.equal(inCloud(), 2); get(b, sv, 31); send(b, sv); get(a, sv);
  for (const d of [a, b]) assert.deepEqual(Object.keys(d.S.days).filter(k => d.S.days[k].period).sort(), ['2027-01-03', '2027-01-04', '2027-01-09']);
  edit(a, 40, S => { S.profile.syncPeriod = false; }); send(a, sv); get(b, sv); get(a, sv);
  assert.equal(inCloud(), 0); for (const d of [a, b]) assert.equal(Object.keys(d.S.days).filter(k => d.S.days[k].period).length, 3);
  edit(b, 50, S => { S.profile.syncPeriod = true; }); send(b, sv); get(a, sv, 51); send(a, sv); get(b, sv); assert.equal(inCloud(), 3); for (const d of [a, b]) assert.equal(Object.keys(d.S.days).filter(k => d.S.days[k].period).length, 3);
});
test('combining two devices joins things with the same name', () => {
  const sv = server(), a = device(); a.S.marks.h1 = { '2027-01-01': true }; link(a, sv, 10);
  const S = base(); S.cats = [{ id: 'x1', name: 'health' }, { id: 'x2', name: 'Work' }]; S.activities = { ...fresh().activities, y1: { name: 'Reading', created: 2, archived: false } };
  S.habits = { z1: habit('walk ', { cat: 'x1' }), z2: habit('Plan', { cat: 'x2', activity: 'y1', minutes: 20 }) }; S.marks = { z1: { '2027-01-02': true } }; S.sessions = { s9: { a: 'y1', s: 1e12, e: 1e12 + 6e4 } };
  const b = device(S); link(b, sv, 20); get(a, sv);
  for (const d of [a, b]) {
    assert.deepEqual(Object.keys(d.S.habits).sort(), ['h1', 'z2']); assert.deepEqual(d.S.marks.h1, { '2027-01-01': true, '2027-01-02': true });
    assert.equal(d.S.habits.z2.activity, 'a1'); assert.equal(d.S.sessions.s9.a, 'a1'); assert.deepEqual(d.S.cats.map(c => c.name).sort(), ['Health', 'Mind', 'Work']);
  }
});
test('a first link keeps a category called General', () => {
  const d = device(); d.S.cats = [{ id: 'c1', name: 'General' }]; link(d, server(), 5); assert.deepEqual(d.S.cats, [{ id: 'c1', name: 'General' }]); assert.equal(d.S.habits.h1.cat, 'c1');
});
