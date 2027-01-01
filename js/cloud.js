// Google sign-in and keeping a person's devices the same. Nothing here runs, and no Google code loads, until someone signs in.
import { CONFIG } from './config.js';
import { write, load } from './store.js';
import { flatten, build, track, merge, join, fromRemote, docOf, wire, isPeriod } from './records.js';

const META = 'habit-sync-v1', ASK = 'habit-login';
const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const put = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); return true; } catch { return false; } };
const HOME = new URL('./', location.href.split('#')[0]).href;

/** state: 'out', 'wait' (connecting), 'choose', 'new' (empty account, sign-up not finished), 'on' */
export const cloud = { ready: !!CONFIG, state: 'out', email: '', error: '', intent: '' };
let fb, auth, db, user, stop, X, on, prev, remote = {}, known = [], seen = false, busy = false, again = false, wait;

export const meta = () => get(META);
export const pending = () => Object.keys(meta()?.dirty || {}).length;

/** Called at start, before anything else reads the address. Returns the sign-in answer, if Google just sent the person back. */
export const takeReturn = () => {
  const q = new URLSearchParams(location.hash.slice(1)); if (!q.has('state') || !(q.has('id_token') || q.has('error'))) return null;
  history.replaceState(null, '', HOME); // the token must not stay in the address
  const ask = get(ASK); put(ASK, null);
  if (!ask || q.get('state') !== ask.state || Date.now() - ask.at > 6e5) return { error: 'That sign-in took too long. Please try again.' };
  if (q.has('error')) return { error: q.get('error') === 'access_denied' ? 'You did not sign in.' : 'Google could not sign you in. Please try again.' };
  const token = q.get('id_token');
  try { if (JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).nonce !== ask.nonce) throw 0; } catch { return { error: 'Google could not sign you in. Please try again.' }; }
  return { token, intent: ask.intent };
};
/** A full page visit to Google: it also works in an app on the Home Screen, where pop-up windows often do not. */
export const signIn = (intent = '') => {
  const r = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''), state = r(), nonce = r();
  if (!put(ASK, { state, nonce, intent, at: Date.now() })) return;
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: CONFIG.clientId, redirect_uri: HOME, response_type: 'id_token', scope: 'openid email profile', state, nonce, ...(intent && cloud.email ? { login_hint: cloud.email } : { prompt: 'select_account' }) }));
};

const set = (state, more = {}) => { Object.assign(cloud, { state, error: '' }, more); on.change(); };

export const start = async (app, hooks, back) => {
  X = app; on = hooks; prev = flatten(X.S);
  if (!CONFIG) return;
  if (back?.error) on.say(back.error);
  const M = meta();
  if (!back?.token && (!M || M.out)) return;
  cloud.email = M?.email || ''; set('wait');
  try {
    fb = await import('../vendor/firebase-13.5.1.js');
    const a = fb.initializeApp(CONFIG);
    auth = fb.initializeAuth(a, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence] }); db = fb.initializeFirestore(a, {});
    if (CONFIG.test) { fb.connectAuthEmulator(auth, CONFIG.test.auth, { disableWarnings: true }); fb.connectFirestoreEmulator(db, 'localhost', CONFIG.test.db); }
    if (back?.token) await fb.signInWithCredential(auth, fb.GoogleAuthProvider.credential(back.token));
  } catch (e) {
    console.warn('sign-in', e?.code || e);
    if (back?.token) { set('out'); on.say('Could not sign you in. Check your internet and try again.'); return; }
    cloud.error = 'Could not connect. Your changes are safe on this device.'; on.change();
    addEventListener('online', () => start(app, hooks), { once: true }); return;
  }
  cloud.intent = back?.intent || '';
  fb.onAuthStateChanged(auth, u => { user = u; if (u) { cloud.email = u.email || ''; listen(); } else { stop?.(); stop = null; if (cloud.state !== 'out') set('out'); } });
  addEventListener('online', () => { if (user && !stop) listen(); push(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) push(); else if (user && !stop) listen(); });
};

const listen = () => {
  stop?.(); remote = {}; seen = false;
  stop = fb.onSnapshot(fb.collection(db, 'users', user.uid, 'data'), { includeMetadataChanges: true }, s => {
    if (s.metadata.fromCache) return; // only what the account really has
    known = s.docs.map(d => d.id);
    for (const c of s.docChanges({ includeMetadataChanges: true })) if (c.type !== 'removed') Object.assign(remote, c.doc.data().r);
    const M = meta();
    if (s.empty && M?.uid === user.uid && M.sent) { leave().then(() => on.say('The account was deleted. This device still has its own copy.')); return; }
    if (s.empty) remote = {};
    seen = true; take();
  }, e => { stop = null; console.warn('sync', e.code); cloud.error = 'Could not reach your account. Your changes are safe on this device.'; on.change(); });
};

/** Brings in what the account has. Waits while a sheet is open, so nothing changes under the person's fingers. */
export const take = () => {
  if (!seen || !user) return;
  if (on.busy()) return;
  let M = meta(); const has = Object.keys(fromRemote(remote)).length > 0;
  if (!M || M.uid !== user.uid || !M.linked) {
    const ready = X.S.profile.ready, stranger = M ? M.uid !== user.uid || M.stranger : false;
    if (!M || M.uid !== user.uid) put(META, M = { uid: user.uid, email: user.email, t: {}, dirty: {}, stranger });
    if (!ready) { if (has) return link('account'); if (cloud.state !== 'new') set('new'); return; }
    if (has || stranger) { if (cloud.state !== 'choose') { set('choose', { has }); on.choose(); } return; }
    return link('join');
  }
  if (M.out) { delete M.out; put(META, M); }
  X.S = load(); // another window of the app may have saved since
  const mine = flatten(X.S), next = merge(M, mine, remote, Date.now());
  const S = build(next), changed = JSON.stringify(flatten(S)) !== JSON.stringify(mine);
  if (changed) { X.S = S; if (!write(S)) { on.say('This device’s storage is full, so it can’t be kept up to date.'); return; } }
  prev = flatten(X.S); put(META, M);
  if (cloud.state !== 'on' || changed || cloud.error) set('on');
  push();
};

/** how: 'join' adds this device to the account, 'account' replaces this device, 'fresh' starts again with an empty account */
export const link = how => {
  const M = { uid: user.uid, email: user.email, t: {}, dirty: {}, linked: how !== 'fresh' };
  if (how === 'fresh') { put(META, M); set('new'); return 'fresh'; }
  const R = how === 'join' ? join(M, X.S, remote, Date.now()) : merge(M, {}, remote, Date.now());
  M.sent = known.length > 0;
  X.S = build(R); write(X.S); put(META, M); prev = flatten(X.S);
  set('on'); push();
};

/** Called after every change the person makes. */
export const changed = () => {
  if (!CONFIG) return;
  const M = meta(), now = flatten(X.S);
  if (M?.linked) { track(M, prev, now, Date.now()); if (!put(META, M)) on.say('This device’s storage is full.'); clearTimeout(wait); wait = setTimeout(push, 1500); }
  prev = now;
  if (cloud.state === 'new') take();
};
/** After another window saved, or a full reset. */
export const resetPrev = () => { prev = flatten(X.S); };

export const push = async () => {
  clearTimeout(wait);
  let M = meta(); if (!user || !seen || cloud.state !== 'on' || M?.uid !== user.uid) return;
  const keys = Object.keys(M.dirty); if (!keys.length) return;
  if (busy) { again = true; return; }
  busy = true;
  const R = flatten(X.S), docs = {}, sent = {};
  for (const k of keys) { (docs[docOf(k)] ??= {})[k] = wire(M, R, k); sent[k] = M.t[k]; }
  try {
    const b = fb.writeBatch(db); for (const [id, r] of Object.entries(docs)) b.set(fb.doc(db, 'users', user.uid, 'data', id), { r }, { merge: true });
    await b.commit();
    M = meta();
    if (M?.uid === user?.uid) {
      for (const k of keys) if (M.t[k] === sent[k]) { delete M.dirty[k]; if (isPeriod(k) && R['profile/syncPeriod'] !== 'true') delete M.t[k]; }
      M.sent = true; put(META, M); cloud.error = '';
    }
  } catch (e) { console.warn('send', e.code); cloud.error = 'Not sent yet. Your changes are safe on this device.'; again = false; wait = setTimeout(push, 6e4); }
  busy = false; on.change();
  if (again) { again = false; push(); }
};

/** Signs out. The device keeps its copy, and remembers whose it is. */
export const leave = async (forget = true) => {
  stop?.(); stop = null; seen = busy = false; clearTimeout(wait); const u = user; user = null;
  const M = meta(); put(META, forget || !M ? null : { ...M, out: true });
  cloud.email = ''; set('out');
  if (u) await fb.signOut(auth).catch(() => {});
};
/** Google must have confirmed the person in the last minutes before an account can be deleted. */
export const fresh = () => user && Date.now() - Date.parse(user.metadata.lastSignInTime) < 24e4;
export const deleteAccount = async () => {
  stop?.(); stop = null; const u = user;
  try {
    const all = await fb.getDocsFromServer(fb.collection(db, 'users', u.uid, 'data')), b = fb.writeBatch(db);
    all.forEach(d => b.delete(d.ref)); await b.commit(); await fb.deleteUser(u);
  } catch (e) { console.warn('delete', e.code); listen(); return false; }
  user = null; put(META, null); cloud.email = ''; cloud.state = 'out'; return true;
};
