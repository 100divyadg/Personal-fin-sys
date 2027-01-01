/* A made-up household, built around today's date. It is never saved. */
(function () {
'use strict';
const C = Core;
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
window.sampleDocs = function (ref) {
  const r = rng(7), pick = a => a[Math.floor(r() * a.length)], between = (a, b) => a + r() * (b - a);
  const dom = +ref.slice(8), sd = dom <= 12 || dom >= 25 ? 25 : 1, c0 = C.cycle(ref, sd), docs = { main: {} };
  let n = 0; const all = [];
  const put = (date, amt, who, cat, acct, x) => {
    if (date > ref) return; const t = { id: 's' + n, date, amt: Math.round(amt), type: 'out', who, cat, acct, made: n++, ...x };
    all.push(t); ((docs['tx-' + date.slice(0, 7)] = docs['tx-' + date.slice(0, 7)] || { tx: {} }).tx)[t.id] = t;
  };
  const SP = [ // merchants, category, chance per day, low, high, account
    [['Swiggy', 'Zomato', 'Third Wave Coffee', 'Chaayos', 'Truffles'], 'food', .52, 160, 780, 'card'],
    [['Blinkit', 'BigBasket', 'Zepto', 'Country Delight'], 'groceries', .36, 180, 1350, 'bank'],
    [['Uber', 'Rapido', 'Namma Metro', 'Ola'], 'transport', .42, 45, 420, 'bank'],
    [['Amazon', 'Myntra', 'Decathlon', 'Flipkart'], 'shopping', .09, 499, 3200, 'card'],
    [['Apollo Pharmacy', 'PharmEasy'], 'health', .05, 180, 900, 'bank'],
    [['Indian Oil'], 'fuel', .08, 400, 900, 'card'], [['BookMyShow', 'PVR Inox'], 'fun', .06, 350, 1100, 'card'],
    [['Naturals Salon'], 'care', .03, 450, 1400, 'bank']];
  for (let i = -6; i <= 0; i++) {
    const c = C.shiftCycle(c0, i, sd), at = d => C.addDays(c.start, d);
    put(at(0), 112000, 'Acme Technologies', 'salary', 'bank', { type: 'in' });
    put(at(1), 15000, 'Groww SIP', 'invest', 'bank'); put(at(2), 5000, 'NPS Tier 1', 'invest', 'bank');
    put(at(5), 26000, 'Rent to Lakshmi', 'rent', 'bank'); put(at(3), 8450, 'Education loan EMI', 'emi', 'bank');
    put(at(9), i === 0 ? 1310 : between(900, 1900), 'BESCOM Electricity', 'utilities', 'bank'); put(at(4), 799, 'Airtel Broadband', 'utilities', 'card');
    put(at(6), i >= 0 ? 649 : 499, 'Netflix', 'fun', 'card'); put(at(2), 119, 'Spotify', 'fun', 'card');
    put(at(12), between(9000, 14000), 'Card bill, ICICI', 'transfer', 'bank', { type: 'move', to: 'card' });
    if (i % 2 === 0) put(at(15), 5000, 'ATM withdrawal', 'transfer', 'bank', { type: 'move', to: 'cash' });
    if (i % 3 === 0) put(at(8), 2400, 'Anita S', 'incoming', 'bank', { type: 'in', note: 'Sold old monitor' });
    for (let d = 0; d < c.len; d++) for (const [w, cat, p, lo, hi, a] of SP) {
      const wk = [0, 6].includes(new Date(at(d) + 'T12:00').getDay());
      if (r() < p * (wk ? 1.35 : 1)) put(at(d), between(lo, hi) * (i === 0 && cat === 'food' ? 1.45 : 1), pick(w), cat, a);
    }
  }
  const nearly = C.addDays(ref, -3);
  put(nearly, 1840, 'Toit Brewpub', 'food', 'card', { note: 'Birthday dinner', tags: ['friends'], split: [{ n: 'Asha', amt: 460 }, { n: 'Kabir', amt: 460 }, { n: 'Meera', amt: 460 }] });
  put(C.addDays(ref, -2), 349, 'Uber', 'transport', 'bank'); put(C.addDays(ref, -2), 349, 'Uber', 'transport', 'bank');
  put(C.addDays(ref, -5), 1299, 'Myntra', 'shopping', 'card', { type: 'in', note: 'Refund, wrong size' });
  put(C.addDays(ref, -20), 590, 'ICICI late payment fee', 'fees', 'card'); put(ref, 212, 'Chaayos', 'food', 'card'); put(ref, 486, 'Zepto', 'groceries', 'bank');

  const due = d => { let x = C.addDays(c0.start, d); while (x <= ref) x = C.addMonths(x, 1); return x; };
  const bill = (id, name, amt, cat, d, every) => ({ id, name, amt, cat, every: every || 'month', next: due(d), day: +due(d).slice(8), acct: 'bank' });
  const bills = [bill('b1', 'Rent to Lakshmi', 26000, 'rent', 5), bill('b2', 'Education loan EMI', 8450, 'emi', 3), bill('b3', 'BESCOM Electricity', 1400, 'utilities', 9),
    bill('b4', 'Airtel Broadband', 799, 'utilities', 4), bill('b5', 'Netflix', 649, 'fun', 6), bill('b6', 'ICICI card bill', 13480, 'transfer', 12),
    { id: 'b7', name: 'Star Health insurance', amt: 14200, cat: 'insurance', every: 'year', next: C.addDays(ref, 41), day: +C.addDays(ref, 41).slice(8), acct: 'bank' }];
  const acct = (id, name, type, last4, bal) => ({ id, name, type, last4, bal, asOf: ref, asOfTs: 1e6 });
  const H = (id, kind, name, invested, value, x) => ({ id, kind, name, invested, value, asOf: ref, ...x });
  const map = l => Object.fromEntries(l.map(x => [x.id, x])), ym = i => C.addMonths(ref.slice(0, 8) + '01', i).slice(0, 7);
  const accounts = [acct('bank', 'HDFC savings', 'bank', '1234', 86420), acct('card', 'ICICI card', 'card', '7008', -13480), acct('cash', 'Cash', 'cash', '', 2150)];
  const holdings = [H('h1', 'mf', 'Nifty 50 index fund', 310000, 368400, { sip: 10000 }), H('h2', 'mf', 'Flexi cap fund', 145000, 161900, { sip: 5000 }), H('h3', 'stock', 'Direct stocks', 82000, 77300),
    H('h4', 'pf', 'EPF', 286000, 318000), H('h5', 'nps', 'NPS Tier 1', 90000, 101200, { sip: 5000 }), H('h6', 'fd', 'Emergency FD', 150000, 158600, { rate: 7.1 }), H('h7', 'gold', 'Digital gold', 40000, 52300),
    H('h8', 'loan', 'Education loan', 0, 264000, { rate: 10.5, emi: 8450 })];
  const now = 86420 - 13480 + 2150 + C.sum(holdings, h => h.kind === 'loan' ? -h.value : h.value), nw = {};
  [.66, .7, .72, .77, .79, .83, .86, .885, .91, .935, .965].forEach((f, i) => { nw[ym(i - 11)] = Math.round(now * f / 100) * 100; }); nw[ym(0)] = now;
  docs.main = { settings: { startDay: sd, limit: 82000 }, accounts: map(accounts), bills: map(bills), holdings: map(holdings), nw,
    budgets: { food: 9000, groceries: 9000, transport: 4500, shopping: 5000, utilities: 3000, fun: 2500, rent: 26000, emi: 8450 },
    goals: map([{ id: 'g1', name: 'Ladakh trip', target: 90000, saved: 52000, by: C.addMonths(ref, 5) }, { id: 'g2', name: 'Emergency fund, 6 months', target: 450000, saved: 158600, by: C.addMonths(ref, 24) }]),
    ious: map([{ id: 'i1', n: 'Kabir', amt: -750, note: 'Movie tickets', date: C.addDays(ref, -9) }]), rules: { lakshmi: 'rent' }, ignored: {}, calc: {} };
  return docs;
};
})();
