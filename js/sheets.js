/* Forms that open over the page. Each: html(arg), save(values, arg, form) -> error text or nothing. */
(function () {
'use strict';
const C = Core, V = Views, { h, icon, st, vals, now, ui, catOpts, KINDS } = V, { inr, money, catKind } = C;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const val = (o, k, d = '') => h(o && o[k] != null ? o[k] : d);
const inp = (id, label, v, x = '', hint = '') => `<label>${label}<input id="${id}" name="${id}" value="${v}" ${x}>${hint ? `<small>${hint}</small>` : ''}</label>`;
const num = 'inputmode="decimal" autocomplete="off"', dt = 'type="date" max="2100-12-31"';
const sel = (id, label, opts, v) => `<label>${label}<select id="${id}" name="${id}">${opts.map(([k, n]) => `<option value="${h(k)}" ${k === v ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></label>`;
const accts = (none) => [...(none ? [['', none]] : []), ...vals(st().accounts).map(a => [a.id, a.name])];
const seg = (name, opts, v) => `<div class="seg" role="radiogroup">${opts.map(([k, n]) => `<label><input type="radio" name="${name}" id="${name}-${k}" value="${k}" ${k === v ? 'checked' : ''}>${n}</label>`).join('')}</div>`;
const shell = (title, body, save, del) => `<form method="dialog" novalidate><div class="head"><h2 id="sheet-title">${title}</h2><button type="button" class="icon" data-act="close" aria-label="Close">${icon('close')}</button></div>${body}<p class="err" role="alert"></p>${save || del ? `<div class="foot">${del ? `<button type="button" class="btn alt" data-act="remove">${del}</button>` : ''}${save ? `<button class="btn">${save}</button>` : ''}</div>` : ''}</form>`;
const commit = (ch, msg) => App.commit(ch, msg);
/* A payment that matches a tracked bill moves that bill to its next date. */
function billHits(list) {
  const ch = [], seen = {};
  for (const t of list) if (t.type !== 'in') for (const b of vals(st().bills)) {
    const x = seen[b.id] || b; if (!x.next || !C.sameWho(b.name, t.who) || Math.abs(C.daysBetween(x.next, t.date)) > 8 || Math.abs(t.amt - b.amt) > b.amt * .35) continue;
    const n = C.nextDue(x.next, b.every, b.day); seen[b.id] = n ? { ...b, next: n } : { ...b, next: '' }; ch.push({ c: 'bills', id: b.id, v: n ? seen[b.id] : null });
  }
  return ch;
}
const S = {};

S.tx = {
  html(id) {
    const t = st().tx.find(x => x.id === id) || { type: 'out', date: now(), acct: (st().tx[0] || {}).acct || (vals(st().accounts)[0] || {}).id, cat: '' }, e = !!t.id;
    return shell(e ? 'Edit entry' : 'Add an entry', (e ? '' : '<p><button type="button" class="link" data-sheet="import">Paste bank messages instead</button></p>') + seg('type', [['out', 'Spent'], ['in', 'Received'], ['move', 'Moved']], t.type) +
      `<div class="amount">${inp('amt', 'Amount (₹)', val(t, 'amt'), num + ' placeholder="0"')}</div>` + inp('who', 'Paid to or received from', val(t, 'who'), 'autocomplete="off" list="whos" maxlength="60"') +
      `<datalist id="whos">${[...new Set(st().tx.map(x => x.who))].slice(0, 80).map(w => `<option value="${h(w)}">`).join('')}</datalist>
      <div class="two"><label>Category<select id="cat" name="cat"><option value="">Choose for me</option>${catOpts(t.cat)}</select></label>${inp('date', 'Date', val(t, 'date'), dt)}</div>
      ${e ? '<label class="check" id="always-row" hidden><input type="checkbox" id="always" name="always"><span>Always use this category for this name</span></label>' : ''}
      <div class="two">${sel('acct', 'Account', accts('No account'), t.acct || '')}<div id="to-row">${sel('to', 'Moved to', accts('Somewhere else'), t.to || '')}</div></div>
      ${inp('note', 'Note', val(t, 'note'), 'maxlength="200"')}${inp('tags', 'Tags, separated by commas', h((t.tags || []).join(', ')), 'maxlength="120"')}
      <fieldset id="split-box">${inp('split', 'Split with friends', h((t.split || []).map(s => s.n).join(', ')), 'placeholder="Asha, Kabir" autocomplete="off"', 'Names separated by commas. Shares start equal, and you can change them.')}<div id="shares" class="two" style="margin-top:10px"></div></fieldset>`, e ? 'Save' : 'Add', e && 'Delete');
  },
  init(f, id) {
    const t = st().tx.find(x => x.id === id), cat0 = f.cat.value, typed = {}; (t && t.split || []).forEach(s => typed[C.keyOf(s.n)] = s.amt);
    const shares = () => {
      const names = [...new Set(f.split.value.split(',').map(x => x.trim()).filter(Boolean))], a = money(f.amt.value) || 0, eq = Math.round(a / (names.length + 1) * 100) / 100;
      f.querySelector('#shares').innerHTML = names.map((n, i) => inp('sh-' + i, h(n) + ' owes (₹)', typed[C.keyOf(n)] != null ? typed[C.keyOf(n)] : eq, num + ` data-n="${h(n)}"`)).join('');
    };
    const look = () => { const ty = f.elements.type.value; f.querySelector('#to-row').hidden = ty !== 'move'; f.querySelector('#split-box').hidden = ty !== 'out'; f.cat.closest('label').hidden = ty === 'move'; const r = f.querySelector('#always-row'); if (r) r.hidden = !f.cat.value || f.cat.value === cat0; };
    f.addEventListener('input', e => { if (e.target.dataset.n) typed[C.keyOf(e.target.dataset.n)] = e.target.value; else if (e.target === f.split || e.target === f.amt) { if (e.target === f.amt) for (const k in typed) delete typed[k]; shares(); } look(); });
    f.addEventListener('change', look); shares(); look();
  },
  save(d, id, f) {
    const old = st().tx.find(x => x.id === id), amt = money(d.amt); if (!(amt > 0)) return 'Enter an amount above zero.';
    if (!C.validDate(d.date)) return 'Choose a date.'; if (d.type === 'move' && d.acct && d.acct === d.to) return 'Choose two different accounts.';
    const who = d.who.trim() || (d.type === 'move' ? 'Transfer' : d.cat ? C.catName(d.cat) : 'Payment'); let cat = d.type === 'move' ? 'transfer' : d.cat || C.guessCat(who, d.note, d.type, st().rules);
    if (d.type === 'out' && catKind(cat) === 'income') return 'That category is for money you received.';
    const split = d.type === 'out' ? [...f.querySelectorAll('[data-n]')].map(i => ({ n: i.dataset.n.slice(0, 40), amt: money(i.value) || 0, done: !!((old && old.split || []).find(s => C.keyOf(s.n) === C.keyOf(i.dataset.n)) || {}).done })).filter(s => s.amt > 0) : [];
    if (C.sum(split, s => s.amt) > amt + .005) return 'The shares add up to more than the amount.';
    const t = { id: id || uid(), date: d.date, amt, type: d.type, who, cat, acct: d.acct, to: d.type === 'move' ? d.to : '', note: d.note.trim(), tags: d.tags.split(',').map(x => x.trim()).filter(Boolean).slice(0, 8), split, ref: old && old.ref || '', made: old ? old.made : Date.now() };
    const ch = [{ c: 'tx', id: t.id, v: t }]; if (d.always) ch.push({ c: 'rules', id: C.keyOf(who), v: cat }); if (!old) ch.push(...billHits([t]));
    commit(ch, old ? 'Saved' : 'Added ' + inr(amt, 1));
  },
  remove(id) { commit([{ c: 'tx', id, v: null }], 'Entry deleted'); }
};

/* ---------- paste messages or load a statement ---------- */
let imp = null;
const EXAMPLE = () => { const t = now(), d = n => { const x = C.addDays(t, -n); return x.slice(8) + '/' + x.slice(5, 7) + '/' + x.slice(2, 4); };
  return `Sent Rs.318.00\nFrom HDFC Bank A/C *1234\nTo SWIGGY\nOn ${d(1)}\nRef 636212345678\n\nINR 2,499.00 spent using ICICI Bank Card XX7008 on ${d(1).replace(/\//g, '-')} on DECATHLON. Avl Limit: INR 1,20,000.00.\n\n482913 is your OTP for txn of INR 500.00. Do not share it.\n\nDear UPI user A/C X1234 debited by 120.0 on date ${d(0)} trf to RAMESH KUMAR Refno 636012345678 -SBI`; };
const find4 = (l4, card) => { const A = vals(st().accounts).filter(a => a.last4 && l4 && (a.last4.endsWith(l4) || l4.endsWith(a.last4))); return A.find(a => (a.type === 'card') === !!card) || A[0]; };
S.import = {
  wide: true,
  html() {
    imp = null;
    return shell('Paste bank messages', `<div id="imp"><label>Messages from your bank<textarea id="sms" name="sms" rows="8" placeholder="Paste one or many. Leave a blank line between them if you can."></textarea><small>${Store.mode === 'demo' ? 'You are in the sample, so this is a try-out and will not be saved. ' : ''}Passwords, offers and failed payments are skipped. The message text itself is not kept.</small></label>
      <p><button type="button" class="link" data-act="example">Try it with example messages</button></p>
      <label>Or a statement from net banking, as CSV<input type="file" id="csvfile" name="csvfile" accept=".csv,.txt,text/csv"><small>Columns for date, description and amount are found for you.</small></label>${sel('csvacct', 'The statement belongs to', [...accts(), ['+bank', 'A new bank account'], ['+card', 'A new credit card']], (vals(st().accounts)[0] || {}).id || '+bank')}</div>`, 'Read them');
  },
  async save(d, _, f) {
    if (imp) return finish(f);
    const file = f.csvfile.files[0]; let rows = [], bills = [], skip = [];
    if (file) {
      if (/\.(xlsx?|pdf)$/i.test(file.name)) return 'That is an Excel or PDF file. Download the statement as CSV, or save it as CSV from Excel.';
      const r = C.parseCsv(await file.text()), m = C.mapCsv(r); if (!m) return 'Could not find the date, description and amount columns. Check that the file has a heading row with those names.';
      rows = C.readCsv(r, m, now(), st().rules).map(x => ({ ...x, pick: d.csvacct })); if (!rows.length) return 'The columns were found, but no payments were in the file.';
    }
    if (d.sms.trim()) for (const s of C.splitSms(d.sms)) { const x = C.parseSms(s, now(), st().rules); (x.status === 'tx' ? rows : x.status === 'bill' ? bills : skip).push(x); }
    if (!rows.length && !bills.length) return skip.length ? 'No payments found. ' + skip.length + (skip.length === 1 ? ' message was' : ' messages were') + ' skipped: ' + skip[0].reason.toLowerCase() + '.' : 'Paste a message or choose a file first.';
    const seen = st().tx.slice(); rows.forEach(x => { x.dup = C.isDup(x, seen); x.on = !x.dup && x.date <= now(); if (x.ref) seen.push(x); });
    bills.forEach(b => b.on = !vals(st().bills).some(x => C.sameWho(x.name, b.name) && x.next === b.due));
    imp = { rows, bills, skip }; review(f); return true;
  }
};
function acctPlan(x) {
  if (x.pick) return x.pick[0] === '+' ? { key: x.pick, name: x.pick === '+card' ? 'Credit card' : 'Bank account', type: x.pick.slice(1), last4: '' } : { id: x.pick, name: V.acctName(x.pick) };
  const a = find4(x.last4, x.isCard); if (a) return { id: a.id, name: a.name };
  if (!x.last4 && !x.bank) { const one = vals(st().accounts)[0]; return one ? { id: one.id, name: one.name } : { key: 'bank', name: 'Bank account', type: 'bank', last4: '' }; }
  return { key: (x.isCard ? 'c' : 'b') + x.last4, name: (x.bank || (x.isCard ? 'Card' : 'Account')) + (x.isCard ? ' card' : ''), type: x.isCard ? 'card' : 'bank', last4: x.last4, isNew: true };
}
function review(f) {
  const { rows, bills, skip } = imp, dup = rows.filter(r => r.dup).length;
  f.querySelector('#sheet-title').textContent = 'Check before adding';
  f.querySelector('#imp').innerHTML = `<p>${rows.length} ${rows.length === 1 ? 'payment' : 'payments'} found.${dup ? ` ${dup} already in your list, so left unticked.` : ''}</p><ul class="review">${rows.slice(0, 400).map((r, i) => { const p = acctPlan(r); return `<li class="${r.on ? '' : 'off'}"><input type="checkbox" id="r-${i}" data-r="${i}" ${r.on ? 'checked' : ''} aria-label="Add ${h(r.who)}"><span class="d soft num">${C.fmtDate(r.date)}</span><span><b>${h(r.who)}</b><span class="soft">${h(p.name)}${p.last4 ? ' ' + h(p.last4) : ''}${p.isNew || p.key ? ', new account' : ''}${r.dated ? '' : ', no date found so using today'}</span></span><select id="rc-${i}" data-rc="${i}" aria-label="Category for ${h(r.who)}">${catOpts(r.cat, r.type === 'in' ? null : ['spend', 'invest', 'move'])}</select><b class="num ${r.type === 'in' ? 'good' : ''}">${r.type === 'in' ? '+' : ''}${inr(r.amt, 1)}</b></li>`; }).join('')}</ul>
    ${rows.length > 400 ? `<p class="soft">Showing 400 of ${rows.length}. All ticked ones are added.</p>` : ''}${bills.length ? `<h3>Bills to track</h3><ul class="review">${bills.map((b, i) => `<li><input type="checkbox" id="b-${i}" data-b="${i}" ${b.on ? 'checked' : ''} aria-label="Track ${h(b.name)}"><span class="d soft num">${C.fmtDate(b.due)}</span><span><b>${h(b.name)}</b><span class="soft">Due ${C.fmtDate(b.due)}</span></span><span></span><b class="num">${inr(b.amt, 1)}</b></li>`).join('')}</ul>` : ''}
    ${skip.length ? `<details><summary>${skip.length} skipped</summary><ul class="small">${skip.map(s => `<li style="padding:6px 0"><b>${h(s.reason)}</b><br><span class="soft">${h(s.raw.slice(0, 90))}</span></li>`).join('')}</ul></details>` : ''}`;
  const btn = f.querySelector('.foot .btn'), count = () => { const n = rows.filter(r => r.on).length + bills.filter(b => b.on).length; btn.textContent = n ? 'Add ' + n : 'Nothing ticked'; btn.disabled = !n; };
  f.onchange = e => { const k = e.target.dataset; if (k.r) { rows[k.r].on = e.target.checked; e.target.closest('li').classList.toggle('off', !e.target.checked); } if (k.b) bills[k.b].on = e.target.checked; if (k.rc) { rows[k.rc].cat = e.target.value; rows[k.rc].moved = true; } count(); };
  count(); f.closest('dialog').scrollTop = 0;
}
function finish() {
  const on = imp.rows.filter(r => r.on), ch = [], made = {}, add = [], base = Date.now(), bal = {};
  const order = on.length > 1 && on[0].date > on[on.length - 1].date ? on.slice().reverse() : on;
  order.forEach((r, i) => {
    const p = acctPlan(r); let id = p.id; if (!id) { id = made[p.key] && made[p.key].id; if (!id) { id = uid(); made[p.key] = { id, name: p.name, type: p.type, last4: p.last4, bal: 0, asOf: now(), asOfTs: base + on.length }; } }
    const t = { id: uid() + i, date: r.date, amt: r.amt, type: r.type, who: r.who, cat: r.cat, acct: id, to: '', note: '', tags: [], split: [], ref: r.ref || '', made: base + i }; add.push(t); ch.push({ c: 'tx', id: t.id, v: t });
    if (r.bal != null) { const a = st().accounts[id] || Object.values(made).find(m => m.id === id); if (!bal[id] ? r.date >= (made[p.key] ? '0' : a.asOf) : r.date >= bal[id].asOf) bal[id] = { bal: r.bal, asOf: r.date, asOfTs: base + i }; }
    if (r.moved) { const k = C.keyOf(r.who); if (k && !/^(payment|money received|atm withdrawal)$/.test(k)) ch.push({ c: 'rules', id: k, v: r.cat }); }
  });
  for (const k in made) ch.push({ c: 'accounts', id: made[k].id, v: { ...made[k], ...bal[made[k].id] } });
  for (const id in bal) if (st().accounts[id]) ch.push({ c: 'accounts', id, v: { ...st().accounts[id], ...bal[id] } });
  ch.push(...billHits(add));
  for (const b of imp.bills.filter(b => b.on)) { const old = vals(st().bills).find(x => C.sameWho(x.name, b.name)); const id = old ? old.id : uid(); ch.push({ c: 'bills', id, v: { ...(old || { every: 'month', acct: '' }), id, name: b.name, amt: b.amt, cat: b.cat, next: b.due, day: +b.due.slice(8) } }); }
  const last = add.map(t => t.date).sort().pop(); if (last && last < V.cyc(0).start) { ui.all = true; }
  commit(ch, 'Added ' + add.length + (add.length === 1 ? ' entry' : ' entries')); imp = null;
}

S.account = {
  html(id) { const a = st().accounts[id] || { type: 'bank' }, b = a.id ? V.balOf(a) : '';
    return shell(a.id ? 'Edit account' : 'Add an account', inp('name', 'Name', val(a, 'name'), 'maxlength="40" placeholder="HDFC savings"') + `<div class="two">${sel('kind', 'Type', [['bank', 'Bank account'], ['card', 'Credit card'], ['wallet', 'Wallet'], ['cash', 'Cash']], a.type)}${inp('last4', 'Last 4 digits', val(a, 'last4'), 'inputmode="numeric" maxlength="4" autocomplete="off"', 'Matches pasted messages')}</div>` + inp('bal', '<span id="bal-l">Balance now (₹)</span>', a.type === 'card' && b !== '' ? -b || 0 : b, num, 'Later entries change it from here.'), a.id ? 'Save' : 'Add', a.id && 'Delete'); },
  init(f) { const l = () => f.querySelector('#bal-l').textContent = f.kind.value === 'card' ? 'To pay now (₹)' : 'Balance now (₹)'; f.addEventListener('change', l); l(); },
  save(d, id) { if (!d.name.trim()) return 'Give the account a name.'; if (d.last4 && !/^\d{3,4}$/.test(d.last4)) return 'Use only the last 3 or 4 digits.';
    const b = d.bal.trim() === '' ? 0 : money(d.bal.replace('−', '-')); if (isNaN(b)) return 'Enter the balance as a number.'; const old = st().accounts[id], v = d.kind === 'card' ? -b : b, same = old && Math.abs(V.balOf(old) - v) < .005;
    const a = { ...(old || {}), id: id || uid(), name: d.name.trim(), type: d.kind, last4: d.last4, ...(same ? {} : { bal: v, asOf: now(), asOfTs: Date.now() }) }; commit([{ c: 'accounts', id: a.id, v: a }], 'Account saved'); },
  remove(id) { commit([{ c: 'accounts', id, v: null }], 'Account deleted. Its entries stay'); }
};
S.bill = {
  html(id) { const b = st().bills[id] || { every: 'month', next: now() };
    return shell(b.id ? 'Edit bill' : 'Add a bill', inp('name', 'Name', val(b, 'name'), 'maxlength="60" placeholder="Electricity"') + `<div class="two">${inp('amt', 'Amount (₹)', val(b, 'amt'), num)}${inp('next', 'Next due', val(b, 'next'), dt)}${sel('every', 'Repeats', Object.entries(C.EVERY), b.every)}<label>Category<select id="cat" name="cat"><option value="">Choose for me</option>${catOpts(b.cat, ['spend', 'invest', 'move'])}</select></label></div>` + sel('acct', 'Usually paid from', accts('No account'), b.acct || ''), b.id ? 'Save' : 'Add', b.id && 'Delete'); },
  save(d, id) { const amt = money(d.amt); if (!d.name.trim()) return 'Give the bill a name.'; if (!(amt > 0)) return 'Enter an amount above zero.'; if (!C.validDate(d.next)) return 'Choose the next due date.';
    const old = st().bills[id], b = { id: id || uid(), name: d.name.trim(), amt, next: d.next, every: d.every, cat: d.cat || C.guessCat(d.name, '', 'out', st().rules), acct: d.acct, day: old && old.next === d.next ? old.day : +d.next.slice(8) }; commit([{ c: 'bills', id: b.id, v: b }], 'Bill saved'); },
  remove(id) { commit([{ c: 'bills', id, v: null }], 'Bill deleted'); }
};
S.goal = {
  html(id) { const g = st().goals[id] || {}; return shell(g.id ? 'Edit goal' : 'Add a goal', inp('name', 'What for', val(g, 'name'), 'maxlength="60" placeholder="Ladakh trip"') + `<div class="two">${inp('target', 'You need (₹)', val(g, 'target'), num)}${inp('saved', 'Saved so far (₹)', val(g, 'saved', 0), num)}</div>` + inp('by', 'By when', val(g, 'by'), dt, 'Leave empty if there is no date.'), g.id ? 'Save' : 'Add', g.id && 'Delete'); },
  save(d, id) { const target = money(d.target), saved = money(d.saved || 0); if (!d.name.trim()) return 'Give the goal a name.'; if (!(target > 0)) return 'Enter how much you need.'; if (!(saved >= 0)) return 'Enter what you have saved, or 0.'; if (d.by && !C.validDate(d.by)) return 'Check the date.'; const g = { id: id || uid(), name: d.name.trim(), target, saved, by: d.by }; commit([{ c: 'goals', id: g.id, v: g }], 'Goal saved'); },
  remove(id) { commit([{ c: 'goals', id, v: null }], 'Goal deleted'); }
};
S.addto = { html(id) { const g = st().goals[id] || {}; return shell('Add money to ' + h(g.name), `<div class="amount">${inp('amt', 'Amount (₹)', '', num)}</div><p class="hint">This only marks it as set aside. Use a minus to take some out.</p>`, 'Add'); },
  save(d, id) { const a = money(d.amt.replace('−', '-')), g = st().goals[id]; if (!a) return 'Enter an amount.'; if (g.saved + a < 0) return 'That is more than you have saved.'; commit([{ c: 'goals', id, v: { ...g, saved: Math.round((g.saved + a) * 100) / 100 } }], inr(Math.abs(a)) + (a > 0 ? ' set aside' : ' taken out')); } };
S.holding = {
  html(id) { const x = st().holdings[id] || { kind: id === '+loan' ? 'loan' : 'mf' }; return shell(x.id ? 'Edit' : x.kind === 'loan' ? 'Add a loan' : 'Add an investment', sel('kind', 'Type', Object.entries(KINDS), x.kind) + inp('name', 'Name', val(x, 'name'), 'maxlength="60"') +
    `<div class="two">${inp('value', '<span id="v-l"></span>', val(x, 'value'), num)}<div data-for="own">${inp('invested', 'You put in (₹)', val(x, 'invested'), num)}</div><div data-for="own">${inp('sip', 'Monthly SIP (₹)', val(x, 'sip'), num)}</div><div data-for="loan">${inp('emi', 'EMI (₹)', val(x, 'emi'), num)}</div><div>${inp('rate', 'Interest rate (%)', val(x, 'rate'), num)}</div></div>`, x.id ? 'Save' : 'Add', x.id && 'Delete'); },
  init(f) { const l = () => { const n = f.kind.value === 'loan'; f.querySelector('#v-l').textContent = n ? 'Left to repay (₹)' : 'Worth now (₹)'; f.querySelectorAll('[data-for]').forEach(e => e.hidden = (e.dataset.for === 'loan') !== n); f.rate.closest('div').hidden = !n && f.kind.value !== 'fd'; }; f.addEventListener('change', l); l(); },
  save(d, id) { const n = k => { const v = money(d[k]); return v > 0 ? v : 0; }, value = money(d.value); if (!d.name.trim()) return 'Give it a name.'; if (!(value >= 0)) return 'Enter the amount.'; const e = st().holdings[id] ? id : uid(), loan = d.kind === 'loan'; commit([{ c: 'holdings', id: e, v: { id: e, kind: d.kind, name: d.name.trim(), value, invested: loan ? 0 : n('invested'), sip: loan ? 0 : n('sip'), emi: loan ? n('emi') : 0, rate: loan || d.kind === 'fd' ? n('rate') : 0, asOf: now() } }], 'Saved'); },
  remove(id) { commit([{ c: 'holdings', id, v: null }], 'Deleted'); }
};
S.limit = {
  html() { const s = st(), c = V.cyc(0), past = [1, 2, 3].map(i => C.shiftCycle(c, -i, V.sd())).map(p => C.inRange(s.tx, p.start, p.end)).filter(l => l.length), avg = k => past.length ? C.sum(past, l => C.byCat(l)[k] || 0) / past.length : 0, tot = past.length ? C.sum(past, l => C.sum(l, C.spendOf)) / past.length : 0;
    return shell('Spending limits', `<div class="amount">${inp('limit', 'For the whole month (₹)', val(s.settings, 'limit'), num, tot ? 'You usually spend about ' + inr(tot) + '.' : 'Include rent, EMIs and bills.')}</div><h3>By category, if you like</h3><div class="two">${C.SPEND.map(k => { const a = avg(k); return inp('b-' + k, C.catName(k), val(s.budgets, k), num, a ? 'Usually ' + inr(a) : ''); }).join('')}</div>`, 'Save limits'); },
  save(d) { const L = d.limit.trim() ? money(d.limit) : 0; if (!(L >= 0)) return 'Enter the monthly limit as a number.'; const ch = [{ c: 'settings', id: 'limit', v: L || null }]; for (const k of C.SPEND) { const v = d['b-' + k].trim() ? money(d['b-' + k]) : 0; if (!(v >= 0)) return 'Check the limit for ' + C.catName(k) + '.'; if ((st().budgets[k] || 0) !== v) ch.push({ c: 'budgets', id: k, v: v || null }); } commit(ch, 'Limits saved'); }
};
S.iou = {
  html(id) { const x = st().ious[id] || { amt: '', date: now() }; return shell(x.id ? 'Edit' : 'Note a split', seg('dir', [['me', 'I paid'], ['them', 'Friend paid']], x.amt < 0 ? 'them' : 'me') + inp('name', 'Friend', val(x, 'n'), 'maxlength="40" autocomplete="off"') + `<div class="two">${inp('amt', 'Share to settle (₹)', x.amt ? Math.abs(x.amt) : '', num)}${inp('date', 'Date', val(x, 'date'), dt)}</div>` + inp('note', 'What for', val(x, 'note'), 'maxlength="100"'), 'Save', x.id && 'Delete'); },
  save(d, id) { const a = money(d.amt); if (!d.name.trim()) return 'Who is it with?'; if (!(a > 0)) return 'Enter an amount above zero.'; if (!C.validDate(d.date)) return 'Choose a date.'; const x = { id: id || uid(), n: d.name.trim(), amt: d.dir === 'them' ? -a : a, note: d.note.trim(), date: d.date }; commit([{ c: 'ious', id: x.id, v: x }], 'Saved'); },
  remove(id) { commit([{ c: 'ious', id, v: null }], 'Deleted'); }
};
const person = k => C.owed(st().tx, vals(st().ious)).find(x => C.keyOf(x.name) === k);
S.settle = {
  html(k) { const p = person(k); return p ? shell('Settle up with ' + h(p.name), `<p class="result num">${inr(Math.abs(p.net), 1)}</p><p>${p.net > 0 ? h(p.name) + ' pays you back.' : 'You pay ' + h(p.name) + ' back.'}</p>` + sel('acct', p.net > 0 ? 'Received in' : 'Paid from', accts('Do not record the payment'), (vals(st().accounts)[0] || {}).id || ''), 'Mark as settled') : shell('All settled', ''); },
  save(d, k) { const p = person(k); if (!p) return; const ch = [], T = {}; for (const i of p.items) { if (i.iou) ch.push({ c: 'ious', id: i.iou, v: { ...st().ious[i.iou], done: true } }); else { const t = T[i.tx] || (T[i.tx] = JSON.parse(JSON.stringify(st().tx.find(x => x.id === i.tx)))); t.split[i.i].done = true; } }
    for (const id in T) ch.push({ c: 'tx', id, v: T[id] }); if (d.acct && Math.abs(p.net) > .004) { const id = uid(); ch.push({ c: 'tx', id, v: { id, date: now(), amt: Math.abs(p.net), type: p.net > 0 ? 'in' : 'out', who: p.name, cat: 'settle', acct: d.acct, to: '', note: 'Settled up', tags: [], split: [], ref: '', made: Date.now() } }); } commit(ch, 'Settled with ' + p.name); }
};
S.start = {
  html() { return shell('Use my own money', '<p class="soft">The sample goes away and you begin with a clean slate. You can change all of this later.</p>' + sel('startDay', 'My month starts on day', Array.from({ length: 28 }, (_, i) => [String(i + 1), i + 1]), '1') + inp('limit', 'I want to spend at most, each month (₹)', '', num, 'Include rent and bills. You can leave it empty.') + `<div class="two">${inp('name', 'Main account', '', 'maxlength="40" placeholder="HDFC savings"')}${inp('last4', 'Last 4 digits', '', 'inputmode="numeric" maxlength="4" autocomplete="off"')}</div>` + inp('bal', 'Balance now (₹)', '', num), 'Begin'); },
  save(d) { const L = d.limit.trim() ? money(d.limit) : 0, b = d.bal.trim() ? money(d.bal) : 0; if (!(L >= 0)) return 'Enter the limit as a number.'; if (isNaN(b)) return 'Enter the balance as a number.'; if (d.last4 && !/^\d{3,4}$/.test(d.last4)) return 'Use only the last 3 or 4 digits.';
    const ch = [{ c: 'settings', id: 'startDay', v: +d.startDay }]; if (L) ch.push({ c: 'settings', id: 'limit', v: L }); if (d.name.trim() || b) { const id = uid(); ch.push({ c: 'accounts', id, v: { id, name: d.name.trim() || 'Main account', type: 'bank', last4: d.last4, bal: b, asOf: now(), asOfTs: Date.now() } }); }
    Object.assign(ui, { off: 0, all: false, q: '', cat: '', acct: '', kind: '', chat: [] }); Store.start(ch); App.go('home'); }
};
S.restore = { html() { return shell('Open a backup', '<label>Backup file<input type="file" id="backup" name="backup" accept=".json,application/json"><small>' + (Store.mode === 'demo' ? 'It replaces the sample.' : 'Its entries are added to what you have. Matching ones are replaced.') + '</small></label>', 'Open it'); },
  async save(d, _, f) { const x = f.backup.files[0]; if (!x) return 'Choose the backup file first.'; try { const n = Store.restore(await x.text()); App.toast('Brought back ' + n + ' entries'); App.go('home'); } catch (e) { return 'That file is not a Batua backup.'; } } };
S.wipe = { html() { return shell('Delete everything?', '<p>All entries, accounts, bills, goals and limits are removed for good. Save a backup first if you might want them.</p>', 'Delete everything'); }, async save() { try { await Store.wipe(); App.go('home'); } catch (e) { return 'Some of it could not be deleted. Try again in a moment.'; } } };
S.show = { html(t) { return shell('Copy this', `<label>Select all and copy it somewhere safe<textarea id="out" rows="12" readonly>${h(t)}</textarea></label>`, ''); }, save() {} };
S.more = { html() { return shell('More', `<div class="more">${V.NAV.filter(n => ['trends', 'bills', 'split', 'plan', 'ask', 'setup'].includes(n[0])).map(([k, n]) => `<a href="#${k}" data-act="close">${icon(k)}${n}</a>`).join('')}</div>`, ''); }, save() {} };

window.Sheets = S; window.billHits = billHits; window.uid = uid; window.smsExample = EXAMPLE;
})();
