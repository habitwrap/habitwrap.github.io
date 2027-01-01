// Turns the saved object into small records and back, so two devices can change different things without losing either.
// A record is a key such as 'marks/h1/2027-01-05' and a JSON text. The newest change of a record wins.
import { clean } from './store.js';

const PROFILE = ['name', 'gender', 'age', 'theme', 'syncPeriod'], J = x => JSON.stringify(x, x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort() : null);
export const isPeriod = k => k.startsWith('days/') && k.endsWith('/period');

export const flatten = S => {
  const R = {};
  for (const f of PROFILE) R['profile/' + f] = J(S.profile[f]);
  S.cats.forEach((c, i) => { R['cat/' + c.id] = J([c.name, i]); });
  for (const k of ['habits', 'sessions']) for (const [id, x] of Object.entries(S[k])) R[`${k}/${id}`] = J(x);
  for (const [id, x] of Object.entries(S.activities)) if (id !== 'sleep') R['activities/' + id] = J(x);
  // "already reminded" is its own record, so a reminder can never undo an edit made on another device
  for (const k of ['todos', 'meetings']) for (const [id, { told, ...x }] of Object.entries(S[k])) { R[`${k}/${id}`] = J(x); if (told) R[`told/${k}/${id}`] = 'true'; }
  for (const [h, m] of Object.entries(S.marks)) for (const [d, v] of Object.entries(m)) R[`marks/${h}/${d}`] = J(v);
  for (const [d, x] of Object.entries(S.days)) for (const k of ['rest', 'period']) if (x[k]) R[`days/${d}/${k}`] = J(x[k]);
  if (S.timer) R.timer = J(S.timer);
  if (S.wrapped) R.wrapped = J(S.wrapped);
  return R;
};

export const build = R => {
  const S = { v: 1, profile: { ready: true }, cats: [], habits: {}, marks: {}, days: {}, activities: {}, sessions: {}, todos: {}, meetings: {}, timer: null, wrapped: '' }, cats = [], told = [];
  for (const [key, json] of Object.entries(R)) {
    let v; try { v = JSON.parse(json); } catch { continue; }
    if (v === null) continue;
    const [k, a, b] = key.split('/');
    if (k === 'profile') S.profile[a] = v;
    else if (k === 'cat') cats.push([v[1], a, v[0]]);
    else if (k === 'timer' || k === 'wrapped') S[k] = v;
    else if (k === 'told') told.push([a, b]);
    else if (k === 'marks' || k === 'days') (S[k][a] ??= {})[b] = v;
    else if (S[k]) S[k][a] = v;
  }
  S.cats = cats.sort((x, y) => x[0] - y[0] || (x[1] < y[1] ? -1 : 1)).map(([, id, name]) => ({ id, name }));
  for (const [k, id] of told) if (S[k]?.[id]) S[k][id].told = true;
  return clean(S);
};

/** Keys whose value differs, with the value they have in `to` (null when gone). */
export const diff = (from, to) => {
  const out = {};
  for (const k of Object.keys(to)) if (from[k] !== to[k]) out[k] = to[k];
  for (const k of Object.keys(from)) if (!(k in to)) out[k] = null;
  return out;
};
export const patch = (R, changes) => { const out = { ...R }; for (const [k, v] of Object.entries(changes)) v === null ? delete out[k] : (out[k] = v); return out; };

/** The document a record lives in. Few documents keep the free plan's daily limits far away. */
export const docOf = key => {
  const [k, a, b] = key.split('/');
  if (k === 'marks') return 'm-' + b.slice(0, 4);
  if (k === 'days') return 'm-' + a.slice(0, 4);
  if (k === 'sessions' || k === 'todos' || k === 'meetings' || k === 'told') { let n = 0; for (const c of k === 'told' ? b : a) n = (n * 31 + c.charCodeAt(0)) % 65521; return 's-' + (n % 16).toString(16); }
  return 'main';
};

// M is what this device knows about syncing: t = time of each record, dirty = records the account does not have yet.
const syncs = R => R['profile/syncPeriod'] === 'true';
export const stamp = (M, key, now) => { M.t[key] = Math.max(now, (M.t[key] || 0) + 1); M.dirty[key] = 1; };
/** Notes what the person changed. Period days are left out unless they chose to sync them. */
export const track = (M, before, after, now) => {
  for (const k of Object.keys(diff(before, after))) if (!isPeriod(k) || syncs(after)) stamp(M, k, now);
  if (syncs(after) && !syncs(before)) for (const k of Object.keys(after)) if (isPeriod(k)) stamp(M, k, now);
  // switched off: clear them from the account, keep them here
  if (!syncs(after) && syncs(before)) for (const k of Object.keys(M.t)) if (isPeriod(k)) stamp(M, k, now);
};
/** What to send for a record. */
export const wire = (M, R, k) => `${M.t[k]}|${k in R && (!isPeriod(k) || syncs(R)) ? R[k] : 'null'}`;
const read = s => { const i = typeof s === 'string' ? s.indexOf('|') : -1, t = +String(s).slice(0, i); return i > 0 && Number.isFinite(t) ? [t, s.slice(i + 1)] : null; };

/** Takes in the account's records. Returns this device's records after it. */
export const merge = (M, R, remote, now) => {
  const out = { ...R };
  const take = k => {
    const x = read(remote[k]); if (!x) return;
    const mine = M.t[k] || 0;
    if (x[0] > mine) { x[1] === 'null' ? delete out[k] : (out[k] = x[1]); M.t[k] = x[0]; delete M.dirty[k]; }
    else if (x[0] < mine) M.dirty[k] = 1; // an older change arrived there late; send ours again
  };
  take('profile/syncPeriod');
  if (syncs(out)) { for (const k of Object.keys(out)) if (isPeriod(k) && !M.t[k]) stamp(M, k, now); }
  else for (const k of Object.keys(M.t)) if (isPeriod(k) && !M.dirty[k]) delete M.t[k];
  for (const k of Object.keys(remote)) if (k !== 'profile/syncPeriod' && (!isPeriod(k) || syncs(out))) take(k);
  return out;
};
export const fromRemote = remote => Object.fromEntries(Object.entries(remote).map(([k, s]) => [k, read(s)?.[1]]).filter(([, v]) => v && v !== 'null'));

/** Before two devices are combined: things with the same name become one. */
export const sameNames = (S, cloud) => {
  const low = s => s.trim().toLowerCase(), ids = (mine, theirs) => Object.fromEntries(mine.flatMap(([id, n]) => { const o = theirs.find(t => low(t[1]) === low(n)); return o && o[0] !== id ? [[id, o[0]]] : []; }));
  const list = o => Object.entries(o).map(([id, x]) => [id, x.name]), cl = a => a.map(c => [c.id, c.name]);
  const c = ids(cl(S.cats), cl(cloud.cats)), h = ids(list(S.habits), list(cloud.habits)), a = ids(list(S.activities), list(cloud.activities)), to = (m, id) => m[id] || id;
  const move = (o, m, join) => { const out = {}; for (const [id, x] of Object.entries(o)) { const n = to(m, id); out[n] = out[n] && join ? { ...x, ...out[n] } : out[n] || x; } return out; };
  const N = structuredClone(S);
  N.cats = N.cats.filter(x => !c[x.id]); if (!N.cats.length) N.cats = structuredClone(cloud.cats);
  N.activities = move(N.activities, a); N.habits = move(N.habits, h); N.marks = move(N.marks, h, true);
  for (const x of Object.values(N.habits)) { x.cat = to(c, x.cat); x.activity = to(a, x.activity); }
  for (const x of Object.values(N.sessions)) x.a = to(a, x.a);
  if (N.timer) N.timer.a = to(a, N.timer.a);
  for (const d of Object.values(N.days)) for (const k of ['rest', 'period']) if (d[k]) d[k] = [...new Set(d[k].map(i => to(h, i)))];
  return N;
};
/** Puts a device and an account together. What the account already has wins; the rest is added to it. */
export const join = (M, S, remote, now) => {
  const has = fromRemote(remote), mine = flatten(Object.keys(has).length ? sameNames(S, build(has)) : S), out = merge(M, mine, remote, now), sy = syncs(out);
  for (const k of Object.keys(out)) if (!M.t[k] && (sy || !isPeriod(k))) stamp(M, k, now);
  return out;
};
