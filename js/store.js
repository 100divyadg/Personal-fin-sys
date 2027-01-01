/* Where things are kept. Demo: memory only. In Claude: a private per-person
   database. Opened as a plain file: this browser. Every change is a small merge,
   so two devices editing different entries do not overwrite each other. */
(function () {
'use strict';
const PARTS = ['settings', 'accounts', 'bills', 'goals', 'holdings', 'ious', 'budgets', 'rules', 'ignored', 'nw', 'calc'];
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) ? merge(isObj(o[k]) ? o[k] : {}, b[k]) : b[k]; return o; };
const KEY = 'batua-data-v1';

const S = { mode: 'loading', kind: '', docs: {}, pending: {}, inflight: null, problem: '', state: null, onchange() {} };
let col = null, known = false, unsub = null;

function build() {
  const all = {}; for (const src of [S.docs, S.inflight || {}, S.pending]) for (const d in src) all[d] = merge(all[d] || {}, src[d]);
  const st = { tx: [] }; for (const p of PARTS) { st[p] = {}; const m = (all.main || {})[p] || {}; for (const k in m) if (m[k] != null) st[p][k] = m[k]; }
  for (const d in all) if (d.startsWith('tx-')) { const m = all[d].tx || {}; for (const k in m) if (m[k]) st.tx.push(m[k]); }
  st.tx.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.made || 0) - (a.made || 0));
  S.state = st;
}
const emit = () => { build(); S.onchange(); };
const docOf = (c, v) => c === 'tx' ? 'tx-' + v.date.slice(0, 7) : 'main';

/* changes: [{c:'tx', id, v}] with v null to remove. Returns the changes that undo it. */
function apply(changes, quiet) {
  const undo = [];
  for (const { c, id, v } of changes) {
    const old = c === 'tx' ? S.state.tx.find(t => t.id === id) : S.state[c][id];
    undo.unshift({ c, id, v: old === undefined ? null : old });
    if (old == null && v == null) continue;
    const put = (doc, val) => { S.pending[doc] = merge(S.pending[doc] || {}, { [c]: { [id]: val } }); };
    if (c === 'tx' && old && (!v || docOf(c, v) !== docOf(c, old))) put(docOf(c, old), null);
    if (v != null) { let val = v; if (isObj(v) && isObj(old)) { val = { ...v }; for (const k in old) if (!(k in val)) val[k] = null; } put(docOf(c, v == null ? old : v), val); }
    else if (c !== 'tx') put('main', null);
    build();
  }
  if (S.mode === 'demo') { for (const d in S.pending) S.docs[d] = merge(S.docs[d] || {}, S.pending[d]); S.pending = {}; }
  else flush();
  if (!quiet) emit();
  return undo;
}
let timer = 0, tries = 0;
function flush() { clearTimeout(timer); timer = setTimeout(save, 250); }
async function save() {
  if (S.inflight || S.mode !== 'live' || !Object.keys(S.pending).length) return;
  if (S.kind === 'local') {
    for (const d in S.pending) S.docs[d] = merge(S.docs[d] || {}, S.pending[d]);
    S.pending = {};
    try { localStorage.setItem(KEY, JSON.stringify(S.docs)); S.problem = ''; } catch (e) { S.problem = 'This browser would not save your changes. Take a backup from Settings.'; }
    return emit();
  }
  if (!known) return;                       // never write before the first confirmed read
  S.inflight = S.pending; S.pending = {};
  for (const d of Object.keys(S.inflight)) {
    try {
      const patch = S.inflight[d];
      if (S.docs[d]) await col.doc(d).update(patch); else await col.doc(d).set(merge({}, patch));
      S.docs[d] = merge(S.docs[d] || {}, patch); delete S.inflight[d]; tries = 0; S.problem = '';
    } catch (e) {
      const left = S.inflight; S.inflight = null;
      for (const k in left) S.pending[k] = merge(left[k], S.pending[k] || {});
      const stop = ['quota_exceeded', 'revoked', 'not_granted', 'invalid_argument'].includes(e && e.code);
      S.problem = e && e.code === 'quota_exceeded' ? 'Storage is full, so your last change is not saved.' : stop ? 'Your last change could not be saved here. Take a backup from Settings before you leave.' : 'Your last change is not saved yet. Trying again.';
      if (!stop && ++tries < 6) timer = setTimeout(save, 1500 * 2 ** tries + Math.random() * 800);
      return emit();
    }
  }
  S.inflight = null; emit();
  if (Object.keys(S.pending).length) flush();
}

function demo() { S.mode = 'demo'; S.docs = sampleDocs(Core.today()); S.pending = {}; S.inflight = null; S.problem = ''; emit(); }
function openLocal() {
  S.kind = 'local'; known = true; let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (d && d.main) { S.docs = d; S.mode = 'live'; emit(); } else demo();
}
async function open() {
  if (!(window.claude && window.claude.use)) return openLocal();
  const slow = setTimeout(() => { if (!known) { S.problem = 'Your saved data is taking a while to open.'; S.onchange(); } }, 10000);
  const [db, user] = await Promise.all([claude.use('db').catch(() => null), claude.use('user').catch(() => null)]);
  const id = user && await user.id();
  if (!db || !id) { clearTimeout(slow); return openLocal(); }
  S.kind = 'db'; col = db.collection('data/users/' + id);
  unsub = col.onSnapshot(snap => {
    const docs = {}; snap.docs.forEach(d => { docs[d.id] = d.data(); });
    const live = !!(docs.main && docs.main.settings && docs.main.settings.started);
    if (!snap.metadata.fromCache) { known = true; clearTimeout(slow); if (/taking a while/.test(S.problem)) S.problem = ''; }
    if (S.mode === 'demo' && !live) return;
    if (live) { S.docs = docs; if (S.mode !== 'peek') S.mode = 'live'; emit(); if (known) flush(); }
    else if (known) demo();
  }, () => { clearTimeout(slow); if (S.mode === 'live') { S.problem = 'Lost the connection to your saved data. Reload the page to carry on.'; S.onchange(); } else { S.problem = ''; openLocal(); } });
}
/* Leave the sample and begin for real. `first` holds the first changes. */
function start(first) {
  S.mode = 'live'; S.docs = {}; S.pending = {}; S.inflight = null; build();
  apply([{ c: 'settings', id: 'started', v: Core.today() }, ...first]);
}
async function wipe() {
  if (S.kind === 'db') {
    const ids = Object.keys(S.docs);
    for (const d of ids.filter(x => x !== 'main').concat(ids.includes('main') ? ['main'] : [])) await col.doc(d).delete();
  } else { try { localStorage.removeItem(KEY); } catch (e) {} }
  demo();
}
const backup = () => JSON.stringify({ app: 'batua', version: 1, saved: Core.today(), docs: merge(merge(S.docs, S.inflight || {}), S.pending) }, null, 1);
function restore(text) {
  const b = JSON.parse(text); if (b.app !== 'batua' || !b.docs || !b.docs.main) throw new Error('not a backup');
  if (S.mode !== 'live') { S.mode = 'live'; S.docs = {}; S.pending = {}; build(); }
  const ch = [{ c: 'settings', id: 'started', v: Core.today() }];
  for (const p of PARTS) for (const k in b.docs.main[p] || {}) if (b.docs.main[p][k] != null) ch.push({ c: p, id: k, v: b.docs.main[p][k] });
  let n = 0;
  for (const d in b.docs) if (/^tx-\d{4}-\d\d$/.test(d)) for (const k in b.docs[d].tx || {}) { const t = b.docs[d].tx[k]; if (t && Core.validDate(t.date) && t.amt > 0) { ch.push({ c: 'tx', id: k, v: t }); n++; } }
  apply(ch); return n;
}
window.Store = Object.assign(S, { open, apply, start, demo, wipe, backup, restore, retry: () => { tries = 0; S.inflight || save(); } });
})();
