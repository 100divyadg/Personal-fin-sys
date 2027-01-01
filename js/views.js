/* The screens. Each view returns HTML; `charts` holds what to draw after. */
(function () {
'use strict';
const C = Core, { inr, short, sum, catName, catKind, fmtDate } = C;
const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const P = { home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10', activity: 'M4 6h16M4 12h16M4 18h10', trends: 'M4 20V10M10 20V4M16 20v-7M21 20H3', budget: 'M12 3a9 9 0 1 0 9 9h-9zM16 3.5A9 9 0 0 1 20.500 8H16z',
  bills: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', split: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 12a2.500 2.500 0 1 0 0-5M2 20c0-4 3-6 6-6s6 2 6 6M16 15c3 0 5 2 5 5', wealth: 'M3 17l6-6 4 4 8-9M15 6h6v6', plan: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  ask: 'M4 5h16v11H10l-5 4v-4H4zM9 10h6', setup: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', add: 'M12 5v14M5 12h14', more: 'M5 12h.01M12 12h.01M19 12h.01', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', paste: 'M8 4h8v4H8zM8 6H5v15h14V6h-3M9 13h6M9 17h4' };
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const NAV = [['home', 'Home'], ['activity', 'Activity'], ['trends', 'Trends'], ['budget', 'Budget'], ['bills', 'Bills'], ['split', 'Splits'], ['wealth', 'Wealth'], ['plan', 'Plan'], ['ask', 'Ask Claude'], ['setup', 'Settings']];

const ui = { off: 0, all: false, q: '', cat: '', acct: '', kind: '', show: 60, picking: false, picked: new Set(), plan: 'goals', chat: [], asking: false, canAsk: null };
const st = () => Store.state, vals = o => Object.values(o).filter(Boolean);
const now = () => C.today(), sd = () => st().settings.startDay || 1;
const cyc = (off = ui.off) => { const c = C.cycle(now(), sd()); return off ? C.shiftCycle(c, off, sd()) : c; };
const acctName = id => (st().accounts[id] || {}).name || '';
const balOf = a => C.balance(a, st().tx);
function wealth() {
  const a = vals(st().accounts), H = vals(st().holdings), own = H.filter(x => x.kind !== 'loan'), loans = H.filter(x => x.kind === 'loan');
  const cash = sum(a.map(balOf).filter(b => b > 0)), cards = -sum(a.map(balOf).filter(b => b < 0)), inv = sum(own, x => x.value), debt = sum(loans, x => x.value);
  return { a, own, loans, cash, cards, inv, debt, net: Math.round((cash + inv - cards - debt) * 100) / 100 };
}
const limitOf = () => st().settings.limit || sum(vals(st().budgets));
const letter = w => h((String(w).match(/[A-Za-z0-9\u0900-\u0d7f]/) || ['?'])[0].toUpperCase());

/* ---------- shared pieces ---------- */
function txRow(t) {
  const inn = t.type === 'in', mv = t.type === 'move', sp = C.splitOut(t);
  const sub = [catName(t.cat), mv ? acctName(t.acct) + ' to ' + (acctName(t.to) || 'elsewhere') : acctName(t.acct), t.note].filter(Boolean).map(h).join(', ');
  return `<button class="row" data-sheet="tx" data-arg="${h(t.id)}"><span class="av" aria-hidden="true">${letter(t.who)}</span><span><b>${h(t.who)}</b><span class="soft">${sub}${(t.tags || []).map(x => ` <i class="tag">${h(x)}</i>`).join('')}</span></span>
  <span class="amt num ${inn ? 'good' : mv ? 'soft' : ''}">${inn ? '+' : ''}${inr(t.amt, 1)}${sp ? `<span class="soft">Your share ${inr(t.amt - sp, 1)}</span>` : ''}</span></button>`;
}
const when = d => { const n = C.daysBetween(now(), d); return n < -1 ? -n + ' days late' : n === -1 ? 'Due yesterday' : n === 0 ? 'Due today' : n === 1 ? 'Tomorrow' : 'In ' + n + ' days'; };
function billRow(x) {
  const late = x.date <= now(), [d, m] = fmtDate(x.date).split(' ');
  return `<li class="pick"><button class="row" data-sheet="bill" data-arg="${h(x.bill.id)}"><span class="av date ${late ? 'now' : ''}">${d}<br>${m}</span><span><b>${h(x.bill.name)}</b><span class="soft">${when(x.date)}</span></span><span class="amt num">${inr(x.bill.amt)}</span></button>${x.date === x.bill.next ? `<button class="link" data-act="pay" data-id="${h(x.bill.id)}" aria-label="Mark ${h(x.bill.name)} as paid">Paid</button>` : '<span style="width:36px"></span>'}</li>`;
}
const head = (title, sub, right = '') => `<div class="top"><div><h1>${title}</h1>${sub ? `<p class="soft" style="margin-top:6px">${sub}</p>` : ''}</div>${right}</div>`;
const page = (inner) => `<div class="band"><div class="wrap">${inner}</div></div>`;
const period = () => `<div class="period"><button class="icon" data-act="prev" aria-label="Earlier month">${icon('left')}</button><b>${h(C.cycleName(cyc()))}</b><button class="icon" data-act="next" aria-label="Later month" ${ui.off >= 0 ? 'disabled' : ''}>${icon('right')}</button></div>`;
const chart = (id, fn) => { charts.push([id, fn]); return `<div class="chart" id="ch-${id}"></div>`; };
let charts = [];
const addBtns = `<button class="btn" data-sheet="import">${icon('paste')}Paste bank messages</button>`;

/* ---------- home ---------- */
function home() {
  const s = st(), t = now(), c = cyc(0), txs = s.tx, mine = C.inRange(txs, c.start, t), spent = sum(mine, C.spendOf), limit = limitOf(), bills = vals(s.bills), W = wealth();
  const S = C.safeToSpend({ limit, spent, bills, ref: t, c }), last = C.shiftCycle(c, -1, sd()), hasLast = C.inRange(txs, last.start, last.end).length > 0;
  const today = sum(txs.filter(x => x.date === t), C.spendOf), up = C.dueWithin(bills, '0000', C.addDays(t, 14)), look = C.insights(txs, bills, c, t, sd()).filter(x => !s.ignored[x.id]).slice(0, 3);
  const pn = C.pace(txs, c, t), pl = hasLast ? C.pace(txs, last, last.end) : [];
  let hero;
  if (!txs.length) hero = `<div class="hero"><div><h1>Your batua is ready</h1><p class="lead" style="margin:12px 0 20px">Copy a few bank messages from your phone and paste them here. Amounts, shops and dates are picked out for you.</p><button class="btn gold" data-sheet="import">${icon('paste')}Paste bank messages</button> <button class="btn" style="background:#ffffff26" data-sheet="tx">Add one by hand</button></div><div><p class="soft">It can read messages like this</p><p style="font-size:19px;margin-top:8px;max-width:44ch">Sent Rs.250.00 From HDFC Bank A/C *1234 To SWIGGY On ${t.slice(8)}/${t.slice(5, 7)}/${t.slice(2, 4)}</p></div></div>`;
  else {
    const over = limit && S.left < 0;
    const facts = `<dl class="facts"><div><dt>Spent this month</dt><dd class="num">${inr(spent)}</dd></div><div><dt>Spent today</dt><dd class="num">${inr(today)}</dd></div>${limit ? `<div><dt>Kept for bills</dt><dd class="num">${inr(S.held)}</dd></div>` : ''}</dl>`;
    hero = `<div class="hero"><div>${limit ? (over
      ? `<h1 class="lead">Over your monthly limit by</h1><p class="big num">${inr(-S.left)}</p><p class="soft">Bills still due this month are counted in.</p>`
      : `<h1 class="lead">Safe to spend each day</h1><p class="big num">${inr(Math.floor(S.perDay))}</p><p class="soft">${inr(S.left)} left for ${S.days} ${S.days === 1 ? 'day' : 'days'}, after bills.</p>`)
      : `<h1 class="lead">Spent this month</h1><p class="big num">${inr(spent)}</p><p><button class="btn gold" data-sheet="limit">Set a monthly limit</button></p>`}${facts}</div>
      <div>${chart('pace', el => Charts.line(el, { lines: [...(hasLast ? [{ name: 'Last month', color: '#ff9cc0', vals: pl.slice(0, c.len) }] : []), { name: 'This month', color: 'var(--gold)', vals: pn, width: 3.5, dot: true, area: true }], n: c.len, x: i => fmtDate(C.addDays(c.start, i)), xt: [0, Math.floor(c.len / 2), c.len - 1], mark: limit ? { v: limit, name: 'Limit' } : null, h: 250, surface: 'var(--field)', grid: '#ffffff2e', guideColor: '#ffd3e3', label: 'Running total of spending this month: ' + inr(spent) + (limit ? ' of a ' + inr(limit) + ' limit' : '') }))}
      <p class="key soft" style="margin-top:6px"><span><i class="ln" style="background:var(--gold)"></i>This month</span>${hasLast ? '<span><i class="ln" style="background:#ff9cc0"></i>Last month</span>' : ''}</p></div></div>`;
  }
  const g = vals(s.goals)[0];
  return `<div class="band field"><div class="wrap">${hero}</div></div>` + page(`<div class="cols"><div class="stack">
    ${look.length ? `<section><header><h2>Worth a look</h2></header><ul class="look">${look.map(x => `<li><div><b>${h(x.title)}</b><span class="soft">${h(x.text)}</span></div><div style="display:flex"><button class="link" data-act="see" data-cat="${x.cat || ''}" data-q="${h(x.q || '')}">See</button><button class="link soft" data-act="ignore" data-id="${h(x.id)}" aria-label="Dismiss: ${h(x.title)}">Dismiss</button></div></li>`).join('')}</ul></section>` : ''}
    <section><header><h2>Latest</h2><span><button class="link" data-sheet="import" style="margin-right:12px">Paste messages</button><a class="link" href="#activity">See all</a></span></header>${txs.length ? `<ul class="rows">${txs.slice(0, 6).map(x => `<li>${txRow(x)}</li>`).join('')}</ul>` : '<p class="empty">Nothing here yet.</p>'}</section></div>
    <div class="stack"><section><header><h2>Bills in the next two weeks</h2><a class="link" href="#bills">All bills</a></header>${up.length ? `<ul class="rows">${up.slice(0, 5).map(billRow).join('')}</ul>` : `<div class="empty"><p>No bills due.</p><button class="btn alt" data-sheet="bill">Add a bill</button></div>`}</section>
    <section><header><h2>Accounts</h2><button class="link" data-sheet="account">Add</button></header>${acctList(W.a)}</section>
    <section class="plain"><header><h2>Net worth</h2><a class="link" href="#wealth">Open</a></header><p class="result num">${inr(W.net)}</p>${g ? `<p class="soft">${h(g.name)}: ${inr(g.saved)} of ${inr(g.target)}</p>` : ''}</section></div></div>`);
}
const acctList = a => a.length ? `<ul class="rows">${a.map(x => { const b = balOf(x); return `<li><button class="row" data-sheet="account" data-arg="${h(x.id)}"><span class="av" aria-hidden="true">${letter(x.name)}</span><span><b>${h(x.name)}</b><span class="soft">${x.type === 'card' ? 'Credit card' : x.type === 'cash' ? 'Cash' : x.type === 'wallet' ? 'Wallet' : 'Bank account'}${x.last4 ? ', ending ' + h(x.last4) : ''}</span></span><span class="amt num">${x.type === 'card' ? inr(Math.max(0, -b)) + '<span class="soft">to pay</span>' : inr(b)}</span></button></li>`; }).join('')}</ul>` : '<p class="empty">Accounts appear when you paste messages, or you can add one.</p>';

/* ---------- activity ---------- */
function filtered() {
  const c = cyc(), q = ui.q.toLowerCase().trim();
  return st().tx.filter(t => (ui.all || (t.date >= c.start && t.date <= c.end)) && (!ui.cat || t.cat === ui.cat) && (!ui.acct || t.acct === ui.acct || t.to === ui.acct) &&
    (!ui.kind || (ui.kind === 'split' ? (t.split || []).length : t.type === ui.kind)) && (!q || [t.who, t.note, catName(t.cat), t.ref, t.amt, ...(t.tags || [])].join(' ').toLowerCase().includes(q)));
}
const catOpts = (sel, kinds) => [['Spending', 'spend'], ['Money in', 'income'], ['Saving', 'invest'], ['Not spending', 'move']].filter(g => !kinds || kinds.includes(g[1])).map(([n, k]) => `<optgroup label="${n}">${Object.keys(C.CATS).filter(x => catKind(x) === k).map(x => `<option value="${x}" ${x === sel ? 'selected' : ''}>${catName(x)}</option>`).join('')}</optgroup>`).join('');
function activity() {
  const a = vals(st().accounts);
  return page(head('Activity', '', ui.all ? `<button class="btn alt" data-act="all">Show one month</button>` : period()) +
    `<div class="tools"><label><span class="soft small">Search</span><input id="f-q" type="search" placeholder="Shop, note, tag or amount" value="${h(ui.q)}" autocomplete="off"></label>
    <label><span class="soft small">Category</span><select id="f-cat"><option value="">All</option>${catOpts(ui.cat)}</select></label>
    <label><span class="soft small">Account</span><select id="f-acct"><option value="">All</option>${a.map(x => `<option value="${h(x.id)}" ${x.id === ui.acct ? 'selected' : ''}>${h(x.name)}</option>`).join('')}</select></label>
    <label><span class="soft small">Type</span><select id="f-kind">${[['', 'All'], ['out', 'Money out'], ['in', 'Money in'], ['move', 'Moved'], ['split', 'Split']].map(([v, n]) => `<option value="${v}" ${v === ui.kind ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <div style="display:flex;flex-wrap:wrap;gap:4px 18px"><button class="link" data-sheet="import">Paste messages or load a statement</button>${ui.all ? '' : '<button class="link" data-act="all">Search all months</button>'}<button class="link" data-act="picking">${ui.picking ? 'Done selecting' : 'Select several'}</button><button class="link" data-act="csv">Save as CSV</button></div>
    <div id="list">${list()}</div>`);
}
function list() {
  const l = filtered(), shown = l.slice(0, ui.show); let day = '', o = '';
  if (!l.length) return `<div class="empty"><p>${st().tx.length ? 'Nothing matches. Try another month or clear the filters.' : 'No transactions yet.'}</p>${st().tx.length ? '<button class="btn alt" data-act="clear">Clear filters</button>' : addBtns}</div>`;
  const bulk = ui.picking ? `<div class="bulk"><b>${ui.picked.size} selected</b><button class="link" style="color:inherit" data-act="pickall">Select all ${l.length}</button><select id="bulk-cat" aria-label="New category"><option value="">Move to category</option>${catOpts('')}</select><button class="btn" data-act="bulkdel" ${ui.picked.size ? '' : 'disabled'}>Delete</button></div>` : '';
  const out = sum(l, C.spendOf), inn = sum(l, C.incomeOf);
  for (const t of shown) {
    if (t.date !== day) { if (day) o += '</ul>'; day = t.date; const d = sum(l.filter(x => x.date === day), C.spendOf); o += `<h3 class="day"><span>${day === now() ? 'Today' : day === C.addDays(now(), -1) ? 'Yesterday' : new Date(day + 'T12:00').toLocaleDateString('en-IN', { weekday: 'short' }) + ' ' + fmtDate(day, day.slice(0, 4) !== now().slice(0, 4))}</span><span class="num">${d ? inr(d) : ''}</span></h3><ul class="rows">`; }
    o += ui.picking ? `<li class="pick"><input type="checkbox" data-pick="${h(t.id)}" ${ui.picked.has(t.id) ? 'checked' : ''} aria-label="Select ${h(t.who)}">${txRow(t)}</li>` : `<li>${txRow(t)}</li>`;
  }
  return `<p style="margin-top:8px"><b class="num">${inr(out)}</b> spent${inn ? `, <b class="num">${inr(inn)}</b> earned` : ''} <span class="soft">across ${l.length} ${l.length === 1 ? 'entry' : 'entries'}</span></p>` + bulk + o + '</ul>' + (l.length > ui.show ? '<p style="margin-top:14px"><button class="btn alt" data-act="showmore">Show more</button></p>' : '');
}

/* ---------- trends ---------- */
function trends() {
  const T = st().tx, c = cyc(), end = ui.off ? c.end : now(), cs = [5, 4, 3, 2, 1, 0].map(i => C.shiftCycle(c, -i, sd())), L = cs.map(x => C.inRange(T, x.start, x.end));
  const inc = L.map(l => sum(l, C.incomeOf)), sp = L.map(l => sum(l, C.spendOf)), inv = L.map(l => sum(l, C.investOf)), cats = C.byCat(L[5]), rows = Object.entries(cats).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const prev = L.slice(2, 5).filter(l => l.length), avg = k => prev.length ? sum(prev, l => C.byCat(l)[k] || 0) / prev.length : 0, top = Math.max(1, ...rows.map(r => Math.max(r[1], avg(r[0])))), who = C.byWho(L[5]).slice(0, 8);
  if (!T.length) return page(head('Trends') + `<div class="empty"><p>Add some transactions to see where your money goes.</p>${addBtns}</div>`);
  const kept = inc[5] - sp[5], days = C.daysBetween(c.start, end) + 1;
  const series = [{ name: 'Earned', color: 'var(--c2)' }, { name: 'Spent', color: 'var(--c1)' }];
  return page(head(rows.length ? `${catName(rows[0][0])} took the most` : 'Nothing spent yet', '', period()) +
    `<section class="plain"><dl class="facts" style="margin:0 0 22px">${[['Earned', inc[5]], ['Spent', sp[5]], ['Invested', inv[5]], [kept < 0 ? 'Short by' : 'Left over', Math.abs(kept)], ['Average a day', sp[5] / days]].map(([a, b]) => `<div><dt>${a}</dt><dd class="num">${inr(b)}</dd></div>`).join('')}</dl></section>
    <section><header><h2>Six months of money in and out</h2></header>${chart('flow', el => Charts.bars(el, { groups: cs.map((x, i) => ({ name: C.cycleShort(x), vals: [inc[i], sp[i]] })), series, h: 250, label: 'Earned and spent for six months' }))}
    <ul class="key soft">${series.map(s => `<li><i style="background:${s.color}"></i>${s.name}</li>`).join('')}</ul>
    <details><summary>See the numbers</summary><div class="scroll"><table><thead><tr><th>Month</th><th>Earned</th><th>Spent</th><th>Invested</th></tr></thead><tbody>${cs.map((x, i) => `<tr><td>${h(C.cycleShort(x))}</td><td>${inr(inc[i])}</td><td>${inr(sp[i])}</td><td>${inr(inv[i])}</td></tr>`).join('')}</tbody></table></div></details></section>
    <div class="cols" style="margin-top:36px"><section><header><h2>By category</h2></header>${rows.map(([k, v]) => { const a = avg(k); return `<button class="cat" data-act="see" data-cat="${k}" data-keep="1"><span><b>${catName(k)}</b><b class="num">${inr(v)}</b></span><div class="meter"><i style="width:${v / top * 100}%"></i>${a ? `<s style="left:${Math.min(99.5, a / top * 100)}%"></s>` : ''}</div>${a ? `<small>Usually ${inr(a)} a month</small>` : ''}</button>`; }).join('') || '<p class="empty">Nothing spent in this month.</p>'}${prev.length ? '<p class="hint">The line on each bar marks your average for the three months before.</p>' : ''}</section>
    <section><header><h2>Where it went</h2></header><ul class="rows">${who.map(w => `<li><button class="row" data-act="see" data-q="${h(w.who)}" data-keep="1"><span class="av" aria-hidden="true">${letter(w.who)}</span><span><b>${h(w.who)}</b><span class="soft">${w.n} ${w.n === 1 ? 'time' : 'times'}</span></span><span class="amt num">${inr(w.amt)}</span></button></li>`).join('')}</ul></section></div>`);
}

/* ---------- budget ---------- */
function budget() {
  const s = st(), c = cyc(), T = C.inRange(s.tx, c.start, c.end), cats = C.byCat(T), spent = sum(T, C.spendOf), limit = limitOf(), t = now(), B = Object.entries(s.budgets).filter(x => x[1] > 0);
  const gone = ui.off ? 1 : (C.daysBetween(c.start, t) + 1) / c.len, left = limit - spent, rest = Object.entries(cats).filter(([k, v]) => !s.budgets[k] && v > 0).sort((a, b) => b[1] - a[1]);
  const steady = ['rent', 'emi', 'insurance', 'utilities'];
  return `<div class="band field"><div class="wrap">${head(limit ? (left >= 0 ? inr(left) + ' left of ' + inr(limit) : inr(-left) + ' over your ' + inr(limit) + ' limit') : 'Set a limit for the month', limit && !ui.off ? `${Math.round(gone * 100)}% of the month has passed and ${Math.round(spent / limit * 100)}% of the limit is used.` : '', period())}
    ${limit ? `<div class="meter" style="height:16px"><i style="width:${Math.min(100, Math.max(0, spent / limit * 100))}%"></i>${ui.off ? '' : `<s style="left:${gone * 100}%;height:24px"></s>`}</div>` : ''}<p style="margin-top:18px"><button class="btn gold" data-sheet="limit">${limit ? 'Change limits' : 'Set limits'}</button></p></div></div>` +
    page(`<div class="cols"><section><header><h2>Category limits</h2></header>${B.sort((a, b) => (cats[b[0]] || 0) / b[1] - (cats[a[0]] || 0) / a[1]).map(([k, lim]) => { const v = cats[k] || 0, over = v > lim, fast = !over && !ui.off && !steady.includes(k) && v > 300 && v / lim > gone * 1.2;
      return `<button class="cat" data-act="see" data-cat="${k}" data-keep="1"><span><b>${catName(k)}</b><span class="num" style="margin:0">${inr(v)} of ${inr(lim)}</span></span><div class="meter ${over ? 'over' : ''}"><i style="width:${Math.min(100, Math.max(0, v / lim * 100))}%"></i>${ui.off || steady.includes(k) ? '' : `<s style="left:${gone * 100}%"></s>`}</div><small class="${over ? 'bad' : ''}">${over ? 'Over by ' + inr(v - lim) : fast ? 'Going faster than the month, ' + inr(lim - v) + ' left' : lim - v < 1 ? 'All used' : inr(lim - v) + ' left'}</small></button>`; }).join('') || '<div class="empty"><p>No category limits yet. They are optional.</p></div>'}${B.length && !ui.off ? '<p class="hint">The line on each bar is today.</p>' : ''}</section>
    <section><header><h2>Spending without a limit</h2></header>${rest.length ? `<ul class="rows">${rest.map(([k, v]) => `<li><button class="row" data-act="see" data-cat="${k}" data-keep="1"><span class="av" aria-hidden="true">${letter(catName(k))}</span><span><b>${catName(k)}</b></span><span class="amt num">${inr(v)}</span></button></li>`).join('')}</ul>` : '<p class="empty">Everything you spent has a limit.</p>'}</section></div>`);
}

/* ---------- bills ---------- */
function bills() {
  const s = st(), B = vals(s.bills), t = now(), soon = C.dueWithin(B, '0000', C.addDays(t, 30)), rep = C.findRepeats(s.tx, B, t, s.ignored), monthly = sum(B.filter(b => catKind(b.cat) !== 'move'), b => b.amt * C.PER_MONTH[b.every]);
  return page(head('Bills and subscriptions', B.length ? `About ${inr(monthly)} a month is already promised, not counting card bills.` : 'Keep rent, EMIs, cards and subscriptions in one list.', '<button class="btn" data-sheet="bill">' + icon('add') + 'Add a bill</button>') +
    `<div class="cols"><div class="stack"><section><header><h2>Next 30 days</h2>${soon.length ? `<b class="num">${inr(sum(soon, x => x.bill.amt))}</b>` : ''}</header>${soon.length ? `<ul class="rows">${soon.map(billRow).join('')}</ul>` : '<p class="empty">Nothing due.</p>'}</section></div>
    <div class="stack">${rep.length ? `<section><header><h2>These look like they repeat</h2></header><ul class="look">${rep.slice(0, 6).map(r => `<li><div><b>${h(r.name)}</b><span class="soft">${inr(r.amt)} every month, seen ${r.n} times</span></div><div style="display:flex"><button class="link" data-act="track" data-id="${h(r.key)}">Track</button><button class="link soft" data-act="ignore" data-id="${h(r.key)}" aria-label="Ignore ${h(r.name)}">Ignore</button></div></li>`).join('')}</ul></section>` : ''}
    <section><header><h2>Everything you track</h2></header>${B.length ? `<ul class="rows">${B.slice().sort((a, b) => b.amt * C.PER_MONTH[b.every] - a.amt * C.PER_MONTH[a.every]).map(b => `<li><button class="row" data-sheet="bill" data-arg="${h(b.id)}"><span class="av" aria-hidden="true">${letter(b.name)}</span><span><b>${h(b.name)}</b><span class="soft">${C.EVERY[b.every]}, next ${fmtDate(b.next)}</span></span><span class="amt num">${inr(b.amt)}</span></button></li>`).join('')}</ul>` : '<p class="empty">Nothing tracked yet.</p>'}</section></div></div>`);
}

/* ---------- splits ---------- */
function split() {
  const O = C.owed(st().tx, vals(st().ious)).filter(x => Math.abs(x.net) > 0.004), me = sum(O.filter(x => x.net > 0), x => x.net), them = -sum(O.filter(x => x.net < 0), x => x.net);
  return page(head(O.length ? (me >= them ? `Friends owe you ${inr(me - them)}` : `You owe friends ${inr(them - me)}`) : 'All square', O.length ? `${inr(me)} coming to you, ${inr(them)} to pay back.` : 'Split a payment from its entry, or note down something a friend paid for.', '<button class="btn" data-sheet="iou">' + icon('add') + 'Add by hand</button>') +
    (O.length ? O.map(x => `<section style="margin-bottom:30px"><header><h2>${h(x.name)} <span class="num ${x.net > 0 ? 'good' : 'bad'}" style="font-weight:600">${x.net > 0 ? 'owes you ' : 'is owed '}${inr(Math.abs(x.net), 1)}</span></h2><button class="btn alt" data-sheet="settle" data-arg="${h(C.keyOf(x.name))}">Settle up</button></header><ul class="rows">${x.items.map(i => `<li><button class="row" data-sheet="${i.tx ? 'tx' : 'iou'}" data-arg="${h(i.tx || i.iou)}"><span class="av date">${fmtDate(i.date).replace(' ', '<br>')}</span><span><b>${h(i.note || 'No note')}</b><span class="soft">${i.amt > 0 ? 'You paid' : h(x.name) + ' paid'}</span></span><span class="amt num">${inr(Math.abs(i.amt), 1)}</span></button></li>`).join('')}</ul></section>`).join('')
      : `<div class="empty"><p>Open any payment and choose “Split with friends”. Only your share then counts as your spending.</p><a class="btn alt" href="#activity">Go to activity</a></div>`));
}

/* ---------- wealth ---------- */
const KINDS = { mf: 'Mutual fund', stock: 'Stocks', pf: 'EPF or PPF', nps: 'NPS', fd: 'Fixed deposit', gold: 'Gold', property: 'Property', other: 'Something else', loan: 'Loan' };
function wealthView() {
  const W = wealth(), nw = Object.entries({ ...st().nw, [now().slice(0, 7)]: W.net }).sort(), g = k => sum(W.own.filter(x => k.includes(x.kind)), x => x.value), got = sum(W.own, x => x.value - (x.invested || x.value)), put = sum(W.own, x => x.invested || x.value);
  const parts = [['Cash and bank', W.cash, 1], ['Funds and stocks', g(['mf', 'stock']), 2], ['Retirement', g(['pf', 'nps']), 3], ['Fixed deposits', g(['fd']), 4], ['Gold, property, other', g(['gold', 'property', 'other']), 5]].filter(p => p[1] > 0), tot = sum(parts, p => p[1]);
  const first = nw[0], name = k => C.MON[+k.slice(5) - 1] + ' ' + k.slice(0, 4);
  const hrow = x => { const gain = x.invested ? x.value - x.invested : 0; return `<li><button class="row" data-sheet="holding" data-arg="${h(x.id)}"><span class="av" aria-hidden="true">${letter(x.name)}</span><span><b>${h(x.name)}</b><span class="soft">${KINDS[x.kind]}${x.sip ? ', SIP ' + inr(x.sip) : ''}${x.rate ? ', ' + x.rate + '%' : ''}${x.kind === 'loan' && x.emi ? ', EMI ' + inr(x.emi) : ''}</span></span><span class="amt num">${inr(x.value)}${gain ? `<span class="${gain > 0 ? 'good' : 'bad'} small" style="display:block">${gain > 0 ? 'Up' : 'Down'} ${inr(Math.abs(gain))}</span>` : ''}</span></button></li>`; };
  return `<div class="band field"><div class="wrap"><div class="hero"><div><h1 class="lead">Net worth</h1><p class="big num" style="font-size:clamp(42px,6.6vw,76px)">${inr(W.net)}</p>${nw.length > 1 ? `<p class="soft">${inr(Math.abs(W.net - first[1]))} ${W.net >= first[1] ? 'more' : 'less'} than ${name(first[0])}.</p>` : '<p class="soft">A point is saved each month, so the line grows from here.</p>'}<dl class="facts"><div><dt>You own</dt><dd class="num">${inr(W.cash + W.inv)}</dd></div><div><dt>You owe</dt><dd class="num">${inr(W.cards + W.debt)}</dd></div></dl></div>
    <div>${nw.length > 1 ? chart('nw', el => Charts.line(el, { lines: [{ name: 'Net worth', color: 'var(--gold)', vals: nw.map(x => x[1]), width: 3.5, dot: true, area: true }], n: nw.length, x: i => name(nw[i][0]), xt: nw.length > 2 ? [0, nw.length >> 1, nw.length - 1] : [0, nw.length - 1], h: 230, surface: 'var(--field)', grid: '#ffffff2e', guideColor: '#ffd3e3', label: 'Net worth by month' })) : ''}</div></div></div></div>` +
    page(`${parts.length ? `<section style="margin-bottom:36px"><header><h2>What you own</h2></header><div class="alloc" role="img" aria-label="Share of what you own by type">${parts.map(p => `<i style="flex:${p[1] / tot * 1000} 0 0;background:var(--c${p[2]})"></i>`).join('')}</div><ul class="key">${parts.map(p => `<li><i style="background:var(--c${p[2]})"></i>${p[0]} <b class="num">${Math.round(p[1] / tot * 100)}%</b> <span class="soft num">${short(p[1])}</span></li>`).join('')}</ul></section>` : ''}
    <div class="cols"><section><header><h2>Investments and savings</h2><button class="link" data-sheet="holding">Add</button></header>${W.own.length ? `<p class="soft">Put in ${inr(put)}, now worth ${inr(W.inv)}${got ? ` <b class="${got > 0 ? 'good' : 'bad'}">(${got > 0 ? '+' : ''}${(got / put * 100).toFixed(1)}%)</b>` : ''}</p><ul class="rows">${W.own.map(hrow).join('')}</ul>` : '<p class="empty">Add funds, stocks, EPF, NPS, FDs, gold or property. You update their values yourself.</p>'}</section>
    <div class="stack"><section><header><h2>Accounts and cards</h2><button class="link" data-sheet="account">Add</button></header>${acctList(W.a)}</section><section><header><h2>Loans</h2><button class="link" data-sheet="holding" data-arg="+loan">Add</button></header>${W.loans.length ? `<ul class="rows">${W.loans.map(hrow).join('')}</ul>` : '<p class="empty">No loans.</p>'}</section></div></div>`);
}

/* ---------- plan ---------- */
const DEF = { sip: { monthly: 10000, rate: 12, years: 15, stepUp: 10 }, loan: { left: 2500000, rate: 8.5, emi: 25000, extra: 5000, lump: 0 }, tax: { gross: 1500000, c80: 150000, nps: 0, d80: 25000, hra: 0, homeLoan: 0, employerNps: 0 } };
const calc = k => { const s = st().calc[k]; if (!s && k === 'loan') { const l = vals(st().holdings).find(x => x.kind === 'loan' && x.emi && x.rate); if (l) return { ...DEF.loan, left: l.value, rate: l.rate, emi: l.emi, extra: Math.round(l.emi / 4 / 500) * 500 }; } return { ...DEF[k], ...s }; };
const field = (k, n, label, hint, x = '') => `<label>${label}<input id="calc-${k}-${n}" data-calc="${k}" data-k="${n}" inputmode="decimal" value="${h(calc(k)[n])}" ${x}>${hint ? `<small>${hint}</small>` : ''}</label>`;
const ym = n => { const y = Math.floor(n / 12), m = n % 12; return [y ? y + (y === 1 ? ' year' : ' years') : '', m ? m + (m === 1 ? ' month' : ' months') : ''].filter(Boolean).join(' ') || '0 months'; };
const results = {
  sip() { const v = calc('sip'), yrs = Math.min(50, Math.max(1, Math.round(v.years) || 1)), p = C.sip({ ...v, years: yrs }), e = p[p.length - 1];
    return `<p class="soft">In ${yrs} ${yrs === 1 ? 'year' : 'years'} you could have about</p><p class="result num">${short(e.v)}</p><p>You put in ${short(e.put)}. Growth adds ${short(e.v - e.put)}.</p>` + chart('sip', el => Charts.line(el, { lines: [{ name: 'Value', color: 'var(--c1)', vals: p.map(x => x.v), width: 3, dot: true, area: true }, { name: 'You put in', color: 'var(--c2)', vals: p.map(x => x.put) }], n: p.length, x: i => i ? 'Year ' + i : 'Start', xt: p.length > 2 ? [0, p.length >> 1, p.length - 1] : [0, 1], h: 240, label: 'SIP value by year' })) + '<ul class="key soft"><li><i style="background:var(--c1)"></i>Value</li><li><i style="background:var(--c2)"></i>You put in</li></ul><p class="hint">A steady return is an assumption. Real markets go up and down, and tax is not counted.</p>'; },
  loan() { const v = calc('loan'), a = C.payoff(v.left, v.rate, v.emi), b = C.payoff(v.left, v.rate, v.emi, v.extra, v.lump);
    if (!b || !a) return `<h2>This EMI never clears the loan</h2><p class="soft" style="margin-top:8px">Interest alone is ${inr(v.left * v.rate / 1200)} a month. Pay more than that to bring the balance down.</p>`;
    const top = Math.max(a.interest, 1);
    return `<p class="soft">Paying extra saves you</p><p class="result num">${inr(a.interest - b.interest)}</p><p>and you finish ${ym(a.n - b.n)} sooner.</p><div class="versus"><div><span><b>EMI only, ${ym(a.n)}</b><b class="num">${inr(a.interest)}</b></span><div class="bar" style="width:100%"></div></div><div><span><b>With extra, ${ym(b.n)}</b><b class="num">${inr(b.interest)}</b></span><div class="bar alt" style="width:${b.interest / top * 100}%"></div></div></div><p class="hint">Bars show total interest from today. Check your lender’s rules on prepaying.</p>`; },
  tax() { const r = C.taxCompare(calc('tax')), n = r.new.tax, o = r.old.tax, top = Math.max(n, o, 1), win = n <= o ? 'new' : 'old';
    return `<p class="soft">${n === o ? 'Both regimes cost the same' : `The ${win} regime saves you`}</p><p class="result num">${n === o ? inr(n) : inr(Math.abs(n - o))}</p><div class="versus">${[['New regime', r.new, win === 'new'], ['Old regime', r.old, win === 'old']].map(([a, x, w]) => `<div><span><b>${a}</b><b class="num">${inr(x.tax)}</b></span><div class="bar ${w ? '' : 'alt'}" style="width:${x.tax / top * 100}%"></div><small class="soft">On ${inr(x.income)} taxable</small></div>`).join('')}</div><p class="hint">For tax year 2026-27, salary income, resident under 60. It includes the ₹75,000 (new) and ₹50,000 (old) standard deductions, the low-income rebate, surcharge and 4% cess. Capital gains are not covered. This is an estimate, so confirm before you file.</p>`; }
};
function plan() {
  const t = ui.plan, G = vals(st().goals), tabs = [['goals', 'Goals'], ['sip', 'SIP'], ['loan', 'Loan'], ['tax', 'Tax']];
  let body = '';
  if (t === 'goals') body = `<div style="max-width:760px">${G.map(g => { const m = g.by ? Math.max(0, Math.round(C.daysBetween(now(), g.by) / 30.44)) : 0, need = C.needMonthly(g.target, g.saved, m), done = g.saved >= g.target; return `<div class="goal"><div><h2>${h(g.name)}</h2><b class="num">${inr(g.saved)} of ${inr(g.target)}</b></div><div class="meter"><i style="width:${Math.min(100, g.saved / g.target * 100)}%"></i></div><p>${done ? 'Done. You have the full amount.' : g.by ? (m ? `Put aside ${inr(Math.ceil(need))} a month to get there by ${fmtDate(g.by, 1)}.` : `The date has passed, with ${inr(g.target - g.saved)} to go.`) : inr(g.target - g.saved) + ' to go.'}</p><div class="acts"><button class="link" data-sheet="addto" data-arg="${h(g.id)}">Add money</button><button class="link" data-sheet="goal" data-arg="${h(g.id)}">Edit</button></div></div>`; }).join('') || '<p class="empty">Name something you are saving for and see what it takes each month.</p>'}<p style="margin-top:16px"><button class="btn" data-sheet="goal">${icon('add')}Add a goal</button></p></div>`;
  else { const f = { sip: () => field('sip', 'monthly', 'Each month (₹)') + '<div class="two">' + field('sip', 'rate', 'Yearly return (%)') + field('sip', 'years', 'Years') + '</div>' + field('sip', 'stepUp', 'Raise it every year by (%)', 'Use 0 to keep it the same.'),
      loan: () => field('loan', 'left', 'Loan left (₹)') + '<div class="two">' + field('loan', 'rate', 'Interest rate (%)') + field('loan', 'emi', 'EMI (₹)') + field('loan', 'extra', 'Extra each month (₹)') + field('loan', 'lump', 'One-time payment now (₹)') + '</div>',
      tax: () => field('tax', 'gross', 'Salary for the year, before tax (₹)') + '<div class="two">' + field('tax', 'c80', '80C investments (₹)', 'Up to 1.5 lakh') + field('tax', 'nps', 'Extra NPS (₹)', 'Up to 50,000') + field('tax', 'd80', 'Health insurance (₹)') + field('tax', 'hra', 'HRA exemption (₹)') + field('tax', 'homeLoan', 'Home loan interest (₹)', 'Up to 2 lakh') + field('tax', 'employerNps', 'Employer NPS (₹)', 'Counts in both') + '</div>' }[t]();
    body = `<div class="calc"><div class="form">${f}</div><div id="result" aria-live="polite">${results[t]()}</div></div>`; }
  return page(head('Plan ahead') + `<div class="seg" style="max-width:520px;margin-bottom:28px">${tabs.map(([k, n]) => `<button data-act="plan" data-id="${k}" aria-pressed="${k === t}">${n}</button>`).join('')}</div>${body}`);
}

/* ---------- ask ---------- */
const QS = ['Where can I cut ₹5,000 a month?', 'How much did I spend on eating out in the last 3 months?', 'Can I afford a ₹60,000 phone?', 'Which subscriptions should I look at?'];
function ask() {
  const off = ui.canAsk === false;
  return page(head('Ask Claude about your money', 'Answers come from the entries in this app.') +
    (off ? '<p class="empty">Asking works when the app is open in Claude. Everything else here works without it.</p>' :
    `<div style="max-width:800px">${ui.chat.length ? '' : `<div class="chips">${QS.map(q => `<button data-act="ask" data-q="${h(q)}">${h(q)}</button>`).join('')}</div>`}
    <div class="chat" id="chat" aria-live="polite">${ui.chat.map(m => `<p class="${m.role === 'user' ? 'me' : 'ai'}">${h(m.content)}</p>`).join('')}</div>
    <form class="askbar" id="askform"><input id="ask-q" placeholder="Ask anything about your money" aria-label="Your question" autocomplete="off"><button class="btn" ${ui.asking ? 'disabled' : ''}>Ask</button></form>
    <p class="hint">Your question goes to Claude with totals and matching entries. Account numbers and bank messages are left out. It can be wrong, so check before big decisions.</p></div>`));
}

/* ---------- settings ---------- */
function setup() {
  const s = st(), demo = Store.mode === 'demo', R = Object.entries(s.rules);
  return page(head('Settings') + `<div class="cols"><div class="stack">
    <section><header><h2>Your month</h2></header><div class="form"><label>Month starts on day<select id="set-start" data-set="startDay">${Array.from({ length: 28 }, (_, i) => `<option ${i + 1 === sd() ? 'selected' : ''}>${i + 1}</option>`).join('')}</select><small>Pick your salary day to budget from one salary to the next.</small></label><p><button class="btn alt" data-sheet="limit">Change spending limits</button></p></div></section>
    <section><header><h2>Shops you have sorted</h2></header>${R.length ? `<ul class="look">${R.map(([k, c]) => `<li><div><b style="text-transform:capitalize">${h(k)}</b><span class="soft">${catName(c)}</span></div><button class="link" data-act="unrule" data-id="${h(k)}" aria-label="Forget ${h(k)}">Forget</button></li>`).join('')}</ul>` : '<p class="soft">When you change a category and choose “always”, it is remembered here.</p>'}</section></div>
    <div class="stack"><section><header><h2>Your data</h2></header><p class="soft">${demo ? 'You are looking at a made-up household. Nothing you change in it is saved.' : Store.kind === 'db' ? 'Saved privately to your Claude account, and only you can see it. It follows you to your other devices.' : 'Saved in this browser only. Clearing the browser clears it, so take a backup now and then.'}</p>
    <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:14px">${demo ? '<button class="btn" data-sheet="start">Use my own money</button>' : '<button class="btn alt" data-act="backup">Save a backup</button><button class="btn alt" data-act="csv-all">Save all as CSV</button>'}<button class="btn alt" data-sheet="restore">Open a backup</button>${demo ? '' : '<button class="btn danger" data-sheet="wipe">Delete everything</button>'}</div></section>
    <section><header><h2>What this app does not do</h2></header><p class="soft">It cannot read your SMS inbox or log in to your bank, so you paste messages or load a CSV. It does not move money, sell loans or fetch credit scores. Investment values are the ones you type in.</p></section></div></div>`);
}

window.Views = { h, icon, NAV, ui, st, vals, now, sd, cyc, acctName, balOf, wealth, limitOf, catOpts, KINDS, list, filtered, results, calc, DEF,
  draw(name) { charts = []; const html = ({ home, activity, trends, budget, bills, split, wealth: wealthView, plan, ask, setup }[name] || home)(); return { html, charts }; },
  result(k) { charts = []; return { html: results[k](), charts }; } };
})();
