const C = require('../js/core.js'), test = require('node:test'), A = require('node:assert/strict');
const R = '2027-01-01';
const sms = [
 ['Sent Rs.250.00\nFrom HDFC Bank A/C *1234\nTo SWIGGY\nOn 28/12/26\nRef 636212345678\nNot You?\nCall 18002586161/SMS BLOCK UPI to 7308080808', {type:'out',amt:250,date:'2026-12-28',who:'Swiggy',cat:'food',last4:'1234',bank:'HDFC Bank',ref:'636212345678',isCard:false}],
 ['Spent Rs.1299 On HDFC Bank Card 4321 At AMAZON PAY On 2026-12-27:14:22:11.Not You? To Block+Reissue Call 18002586161', {type:'out',amt:1299,date:'2026-12-27',who:'Amazon Pay',cat:'shopping',last4:'4321',isCard:true}],
 ['ICICI Bank Acct XX123 debited for Rs 450.00 on 26-Dec-26; ZOMATO credited. UPI:636112345678. Call 18002662 for dispute. SMS BLOCK 123 to 9215676766.', {type:'out',amt:450,date:'2026-12-26',who:'Zomato',cat:'food',last4:'123',ref:'636112345678'}],
 ['INR 2,499.00 spent using ICICI Bank Card XX7008 on 25-Dec-26 on MYNTRA. Avl Limit: INR 1,20,000.00. If not you, call 1800 2662', {type:'out',amt:2499,date:'2026-12-25',who:'Myntra',cat:'shopping',last4:'7008',isCard:true,bal:null}],
 ['Dear UPI user A/C X5678 debited by 120.0 on date 24Dec26 trf to RAMESH KUMAR Refno 636012345678. If not u? call 1800111109. -SBI', {type:'out',amt:120,date:'2026-12-24',who:'Ramesh Kumar',cat:'other',last4:'5678',ref:'636012345678'}],
 ['Dear SBI User, your A/c X5678-credited by Rs.5000 on 23Dec26 transfer from ANITA S Ref No 635912345678 -SBI', {type:'in',amt:5000,date:'2026-12-23',who:'Anita S',cat:'incoming',last4:'5678',bank:'SBI'}],
 ['INR 899.00 debited\nA/c no. XX9012\n22-12-26, 18:22:10\nUPI/P2M/635812345678/BIGBASKET\nNot you? SMS BLOCKUPI Cust ID to 919951860002\nAxis Bank', {type:'out',amt:899,date:'2026-12-22',who:'BigBasket',cat:'groceries',last4:'9012',ref:'635812345678'}],
 ['Sent Rs.60.00 from Kotak Bank AC X3344 to metrorecharge@paytm on 21-12-26.UPI Ref 635712345678. Not you, https://kotak.com/KBANKT/Fraud', {type:'out',amt:60,date:'2026-12-21',who:'Metrorecharge',cat:'transport',last4:'3344',ref:'635712345678'}],
 ['Update! INR 1,12,000.00 deposited in HDFC Bank A/c XX1234 on 25-DEC-26 for NEFT Cr-CITI0000001-ACME TECHNOLOGIES PVT LTD-SALARY DEC. Avl bal INR 1,84,220.50. Cheque deposits in A/C are subject to clearing', {type:'in',amt:112000,date:'2026-12-25',who:'Acme Technologies',cat:'salary',last4:'1234',bal:184220.5}],
 ['Rs.5000 withdrawn from HDFC Bank Card x4321 at +MG ROAD on 2026-12-20:11:02:33 Avl bal Rs.42,110.10', {type:'out',amt:5000,date:'2026-12-20',who:'ATM withdrawal',cat:'cash',last4:'4321',isCard:false,bal:42110.1}],
 ['Dear Customer, refund of Rs.799.00 from MYNTRA has been credited to your HDFC Bank Card XX4321 on 19-12-2026', {type:'in',amt:799,date:'2026-12-19',who:'Myntra',cat:'shopping'}],
 ['Payment of Rs 18,240.00 has been received on your ICICI Bank Credit Card XX7008 on 18-DEC-26.', {type:'in',amt:18240,cat:'transfer',isCard:true,last4:'7008'}],
];
sms.forEach(([m, want], i) => test('SMS ' + (i + 1) + ': ' + m.slice(0, 40).replace(/\n/g, ' '), () => { const g = C.parseSms(m, R); A.equal(g.status, 'tx', g.reason); for (const k in want) A.deepEqual(g[k], want[k], k); }));
test('messages that are not payments', () => {
  for (const m of ['123456 is your OTP for txn of INR 500.00 at AMAZON on HDFC Bank card 4321. Do not share', 'Txn of Rs.900 on HDFC Bank Card 4321 at UBER declined due to insufficient limit', 'RAHUL has requested money Rs.500 from you on Google Pay', 'Get a loan of Rs 5,00,000 at 10.5%! Apply now', 'Your parcel arrives today'])
    A.equal(C.parseSms(m, R).status, 'skip', m);
});
test('statements and mandates become bills', () => {
  const b = C.parseSms('HDFC Bank Credit Card XX4321 Statement is generated. Total due: Rs.18,240.00 Min. due: Rs.920.00 Due date: 12-01-2027. Pay now', R);
  A.deepEqual([b.status, b.amt, b.due, b.cat], ['bill', 18240, '2027-01-12', 'transfer']);
  const n = C.parseSms('Rs.649.00 will be debited on 05/01/2027 from HDFC Bank A/C XX1234 for Netflix mandate.', R);
  A.deepEqual([n.status, n.amt, n.due, n.name, n.cat], ['bill', 649, '2027-01-05', 'Netflix', 'fun']);
});
test('splitting a paste', () => { A.equal(C.splitSms(sms.map(s => s[0]).join('\n\n')).length, 12); A.equal(C.splitSms([sms[2][0], sms[4][0], sms[5][0]].join('\n')).length, 3); });
test('remembered category wins', () => A.equal(C.guessCat('Ramesh Kumar', '', 'out', { 'ramesh kumar': 'rent' }), 'rent'));
test('duplicates', () => {
  const t = [{ type: 'out', amt: 250, date: '2026-12-28', who: 'Swiggy', ref: '636212345678' }];
  A.ok(C.isDup({ type: 'out', amt: 250, date: '2026-12-28', who: 'Swiggy', ref: '636212345678' }, t));
  A.ok(!C.isDup({ type: 'out', amt: 250, date: '2026-12-28', who: 'Swiggy', ref: '999999999999' }, t));
  A.ok(C.isDup({ type: 'out', amt: 250, date: '2026-12-28', who: 'Swiggy', ref: '' }, t));
});
test('bank CSV with separate columns', () => {
  const rows = C.parseCsv('Account Statement,,\nDate,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance\n28/12/26,"UPI-SWIGGY-SWIGGY@YBL-636212345678-FOOD",0000636212345678,28/12/26,"1,250.00",,"50,000.00"\n25/12/26,NEFT CR-CITI0000001-ACME TECHNOLOGIES-SALARY DEC,N123,25/12/26,,"1,12,000.00","51,250.00"\n');
  const x = C.readCsv(rows, C.mapCsv(rows), R);
  A.deepEqual(x.map(r => [r.date, r.type, r.amt, r.who, r.cat]), [['2026-12-28', 'out', 1250, 'Swiggy', 'food'], ['2026-12-25', 'in', 112000, 'Acme Technologies', 'salary']]);
  A.equal(x[0].ref, '636212345678');
});
test('bank CSV with one amount column', () => {
  const rows = C.parseCsv('Date;Description;Amount;Dr/Cr\n01-12-2026;UBER TRIP;220.50;DR\n02-12-2026;INTEREST PAID;12;CR');
  A.deepEqual(C.readCsv(rows, C.mapCsv(rows), R).map(r => [r.type, r.amt, r.cat]), [['out', 220.5, 'transport'], ['in', 12, 'interest']]);
});
test('dates and money months', () => {
  A.deepEqual(C.cycle('2027-01-01', 25), { start: '2026-12-25', end: '2027-01-24', len: 31 });
  A.deepEqual(C.cycle('2027-02-10', 1), { start: '2027-02-01', end: '2027-02-28', len: 28 });
  A.equal(C.addMonths('2026-01-31', 1), '2026-02-28'); A.equal(C.nextDue('2026-02-28', 'month', 31), '2026-03-31');
  A.equal(C.readDate('on 31-02-26'), null);
});
test('splits and refunds in spending', () => {
  A.equal(C.spendOf({ type: 'out', cat: 'food', amt: 900, split: [{ n: 'A', amt: 300 }, { n: 'B', amt: 300, done: true }] }), 300);
  A.equal(C.spendOf({ type: 'in', cat: 'shopping', amt: 799 }), -799); A.equal(C.spendOf({ type: 'out', cat: 'transfer', amt: 1 }), 0);
});
test('balance counts only what came later', () => {
  const a = { id: 'a', bal: 1000, asOf: '2026-12-28', asOfTs: 5 };
  A.equal(C.balance(a, [{ acct: 'a', type: 'out', amt: 100, date: '2026-12-27', made: 9 }, { acct: 'a', type: 'out', amt: 50, date: '2026-12-28', made: 9 }, { acct: 'a', type: 'out', amt: 7, date: '2026-12-28', made: 3 }, { acct: 'b', to: 'a', type: 'move', amt: 20, date: '2026-12-29' }]), 970);
});
test('safe to spend holds back bills', () => {
  const c = C.cycle('2027-01-01', 25), s = C.safeToSpend({ limit: 50000, spent: 10000, bills: [{ cat: 'rent', amt: 16000, every: 'month', next: '2027-01-05' }, { cat: 'transfer', amt: 9999, every: 'month', next: '2027-01-05' }], ref: '2027-01-01', c });
  A.deepEqual([s.held, s.left, s.days, s.perDay], [16000, 24000, 24, 1000]);
});
test('income tax 2026-27', () => {
  A.equal(C.taxOn(1200000, 'new'), 0); A.equal(C.taxOn(1210000, 'new'), 10400);          // marginal relief
  A.equal(C.taxOn(1600000, 'new'), 124800); A.equal(C.taxOn(2400000, 'new'), 312000);
  A.equal(C.taxOn(500000, 'old'), 0); A.equal(C.taxOn(1000000, 'old'), 117000);
  A.equal(C.taxCompare({ gross: 1275000 }).new.tax, 0);
  A.equal(C.taxOn(5000000, 'new'), Math.round(1080000 * 1.04)); A.equal(C.taxOn(5010000, 'new'), Math.round(1090000 * 1.04)); // surcharge relief
});
test('loans and SIPs', () => {
  A.equal(Math.round(C.emi(1000000, 10, 120)), 13215); A.equal(C.payoff(1000000, 10, C.emi(1000000, 10, 120)).n, 120); A.equal(C.payoff(1e6, 12, 9000), null);
  const s = C.sip({ monthly: 10000, rate: 12, years: 10 }).pop(); A.equal(s.put, 1200000); A.ok(s.v > 2.2e6 && s.v < 2.3e6);
});
test('Indian number format', () => { A.equal(C.inr(1234567), '₹12,34,567'); A.equal(C.inr(-50.5, 1), '−₹50.50'); A.equal(C.short(150000), '₹1.5 L'); A.equal(C.short(25000000), '₹2.5 Cr'); A.equal(C.money('₹ 1,20,000.50'), 120000.5); });
test('repeats', () => { const t = ['2026-10-05', '2026-11-05', '2026-12-05'].map((d, i) => ({ id: i, type: 'out', who: 'Netflix', cat: 'fun', amt: 649, date: d })); const r = C.findRepeats(t, [], R); A.equal(r[0].next, '2027-01-05'); A.equal(C.findRepeats(t, [{ name: 'Netflix' }], R).length, 0); });
