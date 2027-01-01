/* Batua core: dates, categories, message reading and money maths.
   No page access here, so `node test/core.test.js` can check all of it. */
(function (root) {
'use strict';

/* ---------- dates: plain 'YYYY-MM-DD' strings, no time zones ---------- */
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const p2 = n => String(n).padStart(2, '0');
const iso = (y, m, d) => y + '-' + p2(m) + '-' + p2(d);
const today = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const dayNo = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const fromNo = n => { const d = new Date(n * 864e5); return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };
const addDays = (s, n) => fromNo(dayNo(s) + n);
const daysBetween = (a, b) => dayNo(b) - dayNo(a);
const addMonths = (s, n) => {
  const [y, m, d] = s.split('-').map(Number), t = y * 12 + m - 1 + n;
  const ny = Math.floor(t / 12), nm = t - ny * 12 + 1;
  return iso(ny, nm, Math.min(d, new Date(Date.UTC(ny, nm, 0)).getUTCDate()));
};
const validDate = s => /^\d{4}-\d\d-\d\d$/.test(s || '') && fromNo(dayNo(s)) === s;
const fmtDate = (s, year) => { const [y, m, d] = s.split('-').map(Number); return d + ' ' + MON[m - 1] + (year ? ' ' + y : ''); };

/* A money month starts on the day the person chooses, such as salary day. */
function cycle(date, startDay) {
  const sd = Math.min(28, Math.max(1, startDay || 1));
  let start = date.slice(0, 8) + p2(sd);
  if (date < start) start = addMonths(start, -1);
  const end = addDays(addMonths(start, 1), -1);
  return { start, end, len: daysBetween(start, end) + 1 };
}
const shiftCycle = (c, n, sd) => cycle(addMonths(c.start, n), sd);
const cycleName = c => c.start.slice(8) === '01'
  ? MON[+c.start.slice(5, 7) - 1] + ' ' + c.start.slice(0, 4)
  : fmtDate(c.start) + ' to ' + fmtDate(c.end);
const cycleShort = c => MON[+c.start.slice(5, 7) - 1];

/* ---------- money ---------- */
const nf0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inr = (n, paise) => {
  const a = Math.abs(n), whole = Math.abs(a - Math.round(a)) < 0.005;
  const s = paise && !whole ? nf2.format(a) : nf0.format(a);
  return (n < 0 && s !== '0' ? '\u2212' : '') + '\u20b9' + s;
};
const short = n => {
  const a = Math.abs(n), s = n < 0 ? '\u2212' : '';
  const f = (v, u) => s + '\u20b9' + String(+v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0)) + u;
  return a >= 1e7 ? f(a / 1e7, ' Cr') : a >= 1e5 ? f(a / 1e5, ' L') : a >= 1e4 ? f(a / 1e3, 'K') : inr(n);
};
const money = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[₹,\s]/g, '')); return isFinite(n) ? Math.round(n * 100) / 100 : NaN; };
const sum = (a, f) => a.reduce((t, x) => t + (f ? f(x) : x), 0);

/* ---------- categories ---------- */
const CATS = {
  food: ['Eating out', 'spend'], groceries: ['Groceries', 'spend'], rent: ['Rent and home', 'spend'],
  utilities: ['Utilities and phone', 'spend'], transport: ['Cabs and commute', 'spend'], fuel: ['Fuel', 'spend'],
  shopping: ['Shopping', 'spend'], fun: ['Entertainment', 'spend'], trips: ['Trips', 'spend'],
  health: ['Health', 'spend'], care: ['Personal care', 'spend'], education: ['Education', 'spend'],
  insurance: ['Insurance', 'spend'], emi: ['Loan EMI', 'spend'], family: ['Family and gifts', 'spend'],
  fees: ['Fees and charges', 'spend'], cash: ['Cash withdrawn', 'spend'], other: ['Everything else', 'spend'],
  salary: ['Salary', 'income'], interest: ['Interest and dividends', 'income'], incoming: ['Other income', 'income'],
  invest: ['Investments', 'invest'], transfer: ['Own transfer or card bill', 'move'], settle: ['Split settled', 'move']
};
const catName = c => (CATS[c] || CATS.other)[0];
const catKind = c => (CATS[c] || CATS.other)[1];
const SPEND = Object.keys(CATS).filter(c => CATS[c][1] === 'spend');

const RULES = [
  ['transfer', /credit card (bill|payment)|\bcred\b|cred club|billdesk.*card|card payment|self transfer|own account/i],
  ['invest', /zerodha|groww|kuvera|\bcoin\b|upstox|mutual fund|\bamc\b|\bsip\b|bse star|nse clearing|indian clearing|\bnps\b|\bppf\b|smallcase|indmoney|digital gold|safegold|mmtc/i],
  ['emi', /\bemi\b|loan|bajaj fin|home credit|\bach d\b.*fin/i],
  ['insurance', /insurance|\blic\b|policybazaar|acko|digit general|star health|hdfc life|max life|niva bupa/i],
  ['groceries', /big ?basket|blinkit|grofers|zepto|instamart|dmart|d-mart|jiomart|reliance (fresh|smart)|more retail|nature'?s basket|kirana|super ?market|provision|dairy|milk|licious|country delight|spencer/i],
  ['food', /swiggy|zomato|domino|pizza|mcdonald|burger|kfc|starbucks|cafe|coffee|chaayos|chai|restaurant|biryani|bakery|eatclub|eatsure|haldiram|barbeque|dhaba|sweets|foods?\b|kitchen|third wave|blue tokai/i],
  ['fuel', /petrol|fuel|hpcl|bpcl|indian ?oil|\biocl\b|shell|bharat petro|hindustan petro|filling station/i],
  ['transport', /\buber\b|\bola\b|rapido|metro|\bbmtc\b|fastag|parking|namma yatri|blusmart|\bbest\b bus|toll|auto fare/i],
  ['trips', /irctc|makemytrip|goibibo|cleartrip|indigo|air india|akasa|redbus|\boyo\b|airbnb|booking\.?com|agoda|ixigo|hotel|yatra/i],
  ['utilities', /airtel|\bjio\b|\bvi\b|vodafone|bsnl|electric|bescom|msedcl|tata power|adani (elec|gas)|\bbses\b|tneb|water board|\bgas\b|indane|broadband|act fibernet|hathway|tata (play|sky)|dth|recharge|postpaid/i],
  ['rent', /\brent\b|nobroker|maintenance|society|mygate|landlord|urban company|pepperfry|ikea/i],
  ['fun', /netflix|spotify|hotstar|prime video|sony ?liv|zee5|youtube|bookmyshow|pvr|inox|steam|playstation|apple\.com|google play|audible|cinema/i],
  ['health', /pharma|apollo|1mg|netmeds|medplus|hospital|clinic|diagnostic|lab\b|practo|cult\.?fit|\bgym\b|dental|doctor|pharmeasy/i],
  ['care', /salon|spa\b|nykaa|lakme|barber|parlour|naturals/i],
  ['education', /school|college|university|udemy|coursera|unacademy|byju|tuition|books?\b|exam/i],
  ['shopping', /amazon|flipkart|myntra|ajio|meesho|croma|reliance digital|decathlon|zara|\bh&m\b|westside|tata cliq|snapdeal|lenskart|firstcry|uniqlo|lifestyle|shoppers stop|max fashion|mall/i],
  ['fees', /charges?\b|\bfee\b|penalty|\bgst\b|annual fee|min(imum)? bal|late payment/i],
  ['family', /gift|donation|temple|ngo|ferns/i]
];
const keyOf = who => String(who || '').toLowerCase().replace(/[^a-z0-9\u0900-\u0d7f]+/g, ' ').trim();
function guessCat(who, text, dir, rules) {
  const k = keyOf(who);
  if (rules && k && rules[k] && CATS[rules[k]] && (dir === 'out' || catKind(rules[k]) !== 'spend')) return rules[k];
  const hay = who + ' ' + (text || '');
  if (dir === 'in') {
    if (/salary|payroll|\bsal\b/i.test(hay)) return 'salary';
    if (/interest|int\.? ?pd|dividend|\bint cr/i.test(hay)) return 'interest';
    if (/refund|revers|cashback/i.test(hay)) { const g = RULES.find(r => r[1].test(who)); return g && catKind(g[0]) === 'spend' ? g[0] : 'other'; }
    if (/credit card|card payment|self transfer|own account/i.test(hay) && /payment|transfer/i.test(hay)) return 'transfer';
    return 'incoming';
  }
  if (/withdrawn|\batm\b|\bnwd\b|\batw\b/i.test(hay)) return 'cash';
  const r = RULES.find(r => r[1].test(who)) || (text && RULES.slice(0, 4).find(r => r[1].test(text)));
  return r ? r[0] : 'other';
}

/* ---------- reading bank messages ---------- */
const BANKS = [['HDFC Bank', /hdfc/i], ['ICICI Bank', /icici/i], ['SBI', /\bsbi\b|state bank/i], ['Axis Bank', /axis/i], ['Kotak Bank', /kotak/i],
  ['IDFC FIRST', /idfc/i], ['IndusInd Bank', /indusind/i], ['Yes Bank', /yes bank/i], ['PNB', /\bpnb\b|punjab national/i], ['Bank of Baroda', /\bbob\b|bank of baroda/i],
  ['Canara Bank', /canara/i], ['Union Bank', /union bank/i], ['Federal Bank', /federal/i], ['RBL Bank', /\brbl\b/i], ['AU Bank', /\bau (small|bank)/i],
  ['Bank of India', /bank of india|\bboi\b/i], ['Indian Bank', /indian bank/i], ['Paytm', /paytm (wallet|bank)/i], ['Amazon Pay', /amazon pay (wallet|balance)/i]];

function readDate(s, ref) {
  const yy = y => (y = +y) < 100 ? 2000 + y : y;
  const ok = (y, m, d) => { const r = iso(y, m, d); return m >= 1 && m <= 12 && validDate(r) ? r : null; };
  let m;
  if ((m = /\b(20\d\d)-(\d\d)-(\d\d)/.exec(s))) { const r = ok(+m[1], +m[2], +m[3]); if (r) return r; }
  if ((m = /(?:^|[^\d])(\d{1,2})[-\s\/.]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-\s\/.,]*('?\d{4}|'?\d{2})(?!\d)/i.exec(s))) {
    const r = ok(yy(m[3].replace("'", '')), MON.findIndex(x => x.toLowerCase() === m[2].toLowerCase()) + 1, +m[1]); if (r) return r; }
  if ((m = /(?:^|[^\d\/-])(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?!\d)/.exec(s))) { const r = ok(yy(m[3]), +m[2], +m[1]); if (r) return r; }
  if (ref && (m = /\bon\s+(\d{1,2})[-\/](\d{1,2})(?![-\/\d])/i.exec(s))) {
    let r = ok(+ref.slice(0, 4), +m[2], +m[1]); if (r && r > ref) r = ok(+ref.slice(0, 4) - 1, +m[2], +m[1]); if (r) return r; }
  return null;
}
const BRANDS = [[/swiggy.*instamart|instamart/i, 'Swiggy Instamart'], [/swiggy/i, 'Swiggy'], [/zomato/i, 'Zomato'], [/amazon ?pay/i, 'Amazon Pay'], [/amazon/i, 'Amazon'],
  [/big ?basket/i, 'BigBasket'], [/blinkit|grofers/i, 'Blinkit'], [/zepto/i, 'Zepto'], [/flipkart/i, 'Flipkart'], [/bookmyshow/i, 'BookMyShow'], [/irctc/i, 'IRCTC'],
  [/netflix/i, 'Netflix'], [/spotify/i, 'Spotify'], [/\buber/i, 'Uber'], [/\bola ?(cabs|money)?\b/i, 'Ola'], [/rapido/i, 'Rapido'], [/makemytrip/i, 'MakeMyTrip'], [/^cred\b|cred club/i, 'CRED'], [/dmart|d-mart/i, 'DMart']];
function cleanWho(w) {
  w = String(w || '').replace(/\s+/g, ' ').trim();
  if (!w) return '';
  for (const [r, n] of BRANDS) if (r.test(w)) return n;
  if (/^[\w.\-]+@[a-z]+$/i.test(w)) w = w.split('@')[0].replace(/[._-]+/g, ' ');
  w = w.replace(/^(?:\+|vpa\s+|upi[-\/ ]|mr\.? |mrs\.? |ms\.? |m\/s\.? )+/i, '').replace(/\b(pvt|private|ltd|limited|llp)\b\.?/gi, '')
    .replace(/[*_]+/g, ' ').replace(/\s+\d{5,}$/, '').replace(/[\s.,;:\-(]+$/, '').replace(/\s+/g, ' ').trim();
  if (/^\d+$/.test(w)) return 'UPI ' + w.slice(-4);
  const letters = w.replace(/[^a-z]/gi, '');
  if (letters === letters.toUpperCase() || letters === letters.toLowerCase())
    w = w.toLowerCase().replace(/(^|[\s\-&.])([a-z])/g, (m, a, b) => a + b.toUpperCase());
  return w.slice(0, 40);
}

/* One message in. Out: {status:'tx'|'bill'|'skip', ...} */
function parseSms(raw, ref, rules) {
  const full = String(raw).replace(/\r/g, '').trim(), skip = reason => ({ status: 'skip', reason, raw: full });
  if (/\botp\s*(is|for|:|-|\d)|\bis\s+(your\s+|the\s+)?(secret\s+)?otp\b|one[- ]time pass|verification code/i.test(full)) return skip('One-time password');
  const s = full.replace(/\s*(?:if\s+)?not\s+(?:you|u|done by you)\b[\s\S]*$/i, '').replace(/\s*(?:call|sms)\s+(?:block\s+)?\d[\s\S]*$/i, '') || full;
  const amts = []; let m;
  const re = /(?:\brs\.?|\binr\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)|\b(?:debited|credited)\s+(?:by|for|with)\s+([\d,]+(?:\.\d{1,2})?)/gi;
  while ((m = re.exec(s))) {
    const before = s.slice(Math.max(0, m.index - 26), m.index), v = money(m[1] || m[2]);
    if (v > 0) amts.push({ v, lim: /limit|lmt/i.test(before.slice(-14)), bal: /(bal(ance)?|limit|lmt)\b[^a-z0-9]*(is|of)?[^a-z0-9]*$/i.test(before), min: /min(imum)?\.?\s*(amt\.?|amount)?\s*(due)?[^a-z0-9]*(is|of)?[^a-z0-9]*$/i.test(before) });
  }
  const main = amts.find(a => !a.bal && !a.min);
  if (!main) return skip('No amount found');
  if (/declin|\bfailed\b|unsuccessful|could not be|not processed|insufficient/i.test(s)) return skip('Payment did not go through');
  if (/has requested|collect request|requested (money|rs|inr)|requesting/i.test(s)) return skip('A request, not a payment');

  const acc = /(a\/c|\bac\b|acct|account|card|wallet)(?:\s*(?:no\.?|number|ending(?:\s+(?:with|in))?))?[\s.:]*(?:[x*.]+)?[-\s]*(\d{3,6})\b|(a\/c|\bac\b|acct|account|card)(?:\s*no\.?)?\s*[x*]+(\d{3,6})/i.exec(s);
  const last4 = acc ? (acc[2] || acc[4]).slice(-4) : '';
  const word = acc ? (acc[1] || acc[3]).toLowerCase() : '';
  const bank = (BANKS.find(b => b[1].test(s)) || [''])[0];
  const isCard = /credit card/i.test(s) && !/debit card/i.test(s) && word !== 'a/c' && word !== 'acct' ? true : word === 'card' && !/withdrawn|debit card|\batm\b/i.test(s);

  /* statements and mandates become bills */
  const due = /(?:due\s*(?:date|on|by)?|pay by|payable by|on or before)[^\d]{0,14}([\d]{1,4}[-\/ ]?[\w]{2,9}[-\/ ,]*\d{2,4})/i.exec(s);
  if (/statement|total (amt|amount)? ?due|bill .*(generated|due)|is due|will be (auto[- ]?)?(debited|deducted)|payment due|amount due/i.test(s) && !/\b(has been|was|is) (debited|credited)/i.test(s)) {
    const d = (due && readDate(due[1], ref)) || readDate(s, ref);
    if (!d) return skip('A bill reminder with no date');
    const who = isCard ? (bank || 'Credit') + ' card bill' : cleanWho((/(?:for|towards|your)\s+([A-Za-z][\w &.'-]{2,30}?)(?=\s+(?:bill|emi|mandate|autopay|is|on|of|will|dated|subscription)\b|[.,]|$)/i.exec(s) || [])[1]) || 'Bill';
    return { status: 'bill', name: who, amt: main.v, due: d, cat: isCard ? 'transfer' : guessCat(who, s, 'out', rules), last4, bank, raw: full };
  }

  const di = s.search(/\b(debited|spent|sent|withdrawn|paid|purchase|deducted|debit(?! card))\b/i);
  const ci = s.search(/\b(credited|received|deposited|refund(ed)?|reversed|reversal)\b/i);
  if (di < 0 && ci < 0) return skip('Looks like an offer or notice');
  let type = di < 0 ? 'in' : ci < 0 ? 'out' : di < ci ? 'out' : 'in';
  const cardPay = /payment of[\s\S]*\b(received|credited)\b[\s\S]*card/i.test(s) || /card[\s\S]*payment of[\s\S]*\breceived\b/i.test(s);
  if (cardPay) type = 'in';
  if (/\brefund|revers(ed|al)/i.test(s) && ci >= 0) type = 'in';

  const stop = '(?=\\s+(?:on|ref|refno|via|upi|using|avl|dated|from a\\/c|info|for upi)\\b|\\s*[(;]|\\.\\s|\\.?upi\\b|\\.$|,\\s|\\n|$)';
  const tryAll = list => { for (const r of list) { const x = r.exec(s); if (x && x[1] && !/^(a\/c|acct|account|your|you|rs|inr|date|\d+[-\/])/i.test(x[1].trim())) return x[1]; } return ''; };
  let who;
  if (cardPay) who = 'Credit card payment';
  else if (/withdrawn|\batm\b/i.test(s)) who = 'ATM withdrawal';
  else if (type === 'out') who = tryAll([
    /(?:UPI|IMPS)\/P2[MA]\/\d+\/([^\/\n]+)/i, /;\s*([^;.\n]+?)\s+credited/i, new RegExp('\\bat\\s+\\+?(.+?)' + stop, 'i'),
    new RegExp('\\bto\\s+(?:vpa\\s+)?(.+?)' + stop, 'i'), /\bon\s+\d[\w\-\/:]+(?:\s+\d[\d:]+)?\s+(?:on|at)\s+([^.\n]+?)(?=\.|\s+avl|$)/im,
    new RegExp('\\b(?:towards|for)\\s+(.+?)' + stop, 'i'), /info[:\s]+(?:UPI[\/-])?([^.\n]+)/i]);
  else who = tryAll([
    /\bfor\s+(?:NEFT|IMPS|RTGS)\s*cr[-\s\/]+(?:[A-Z]{4}0?\w*[-\/])?([^-\n.]+)/i, /(?:UPI|IMPS)\/P2[MA]\/\d+\/([^\/\n]+)/i,
    /refund[\s\S]*?\bfrom\s+(.+?)(?=\s+(?:on|of|has|is)\b|[.\n]|$)/i, new RegExp('\\b(?:transfer\\s+)?from\\s+(?:vpa\\s+)?(.+?)' + stop, 'i'),
    new RegExp('\\bby\\s+(?!rs|inr|\\d)(.+?)' + stop, 'i'), new RegExp('\\b(?:towards|for)\\s+(.+?)' + stop, 'i')]);
  who = cleanWho(who) || (type === 'in' ? 'Money received' : 'Payment');
  const bal = amts.find(a => a.bal && !a.lim);
  const refNo = /(?:ref(?:erence)?\.?(?:\s*no\.?)?|refno|utr|upi)[\s.:\/-]*(?:P2[MA]\/)?(\d{9,16})/i.exec(s);
  return { status: 'tx', type, amt: main.v, date: readDate(s, ref) || ref, dated: !!readDate(s, ref), who, cat: cardPay ? 'transfer' : guessCat(who, s, type, rules),
    last4, bank, isCard, bal: bal && !isCard ? bal.v : null, ref: refNo ? refNo[1] : '', raw: full };
}
function splitSms(text) {
  const hit = l => /(?:\brs\.?|\binr|₹)\s*[\d,]+|(debited|credited) by \d/i.test(l) && /debited|credited|spent|sent|withdrawn|received|deposited|paid|refund|\bdue\b|otp|requested|declined/i.test(l);
  const out = [];
  for (const block of String(text).replace(/\r/g, '').split(/\n\s*\n+/)) {
    const lines = block.split('\n').filter(l => l.trim());
    if (lines.filter(hit).length > 1) {
      let cur = '';
      for (const l of lines) { if (hit(l) && cur) { out.push(cur); cur = l; } else cur += (cur ? '\n' : '') + l; }
      if (cur) out.push(cur);
    } else if (lines.length) out.push(lines.join('\n'));
  }
  return out;
}

/* ---------- bank statement CSV ---------- */
function parseCsv(text) {
  const first = text.split('\n').slice(0, 30).join('\n');
  const sep = [',', '\t', ';', '|'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { q = true; cell = ''; }
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '').trim()); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '').trim()); rows.push(row); }
  return rows.filter(r => r.some(c => c));
}
function mapCsv(rows) {
  const find = (r, re) => r.findIndex(c => re.test(c));
  for (let h = 0; h < Math.min(rows.length, 40); h++) {
    const r = rows[h], date = find(r, /date/i), desc = find(r, /narration|descri|particular|detail|remark|merchant|payee/i);
    const debit = find(r, /debit|withdraw|\bdr\b|paid out/i), credit = find(r, /credit|deposit|\bcr\b|paid in/i), amount = find(r, /^(?!.*bal).*(amount|amt|value \()/i);
    if (date >= 0 && desc >= 0 && (debit >= 0 || amount >= 0)) {
      const split = debit >= 0 && credit >= 0 && debit !== credit;
      return { head: h, date, desc, debit: split ? debit : -1, credit: split ? credit : -1, amount: split ? -1 : amount >= 0 ? amount : debit, kind: split ? -1 : find(r, /type|dr ?\/ ?cr|cr ?\/ ?dr/i), ref: find(r, /ref|chq|cheque|utr/i) };
    }
  }
  return null;
}
function whoFromNarration(n) {
  const s = n.trim(); let m;
  if ((m = /^UPI[-\/](?:P2[MA]\/)?(?:(?:DR|CR)\/)?(?:\d{6,}[-\/](?:(?:DR|CR)\/)?)?([^-\/@]+)/i.exec(s))) return cleanWho(m[1]);
  if ((m = /^(?:NEFT|IMPS|RTGS)[\s-]*(?:CR|DR)?[-\/ ]+(?:[A-Z]{4}\w{5,}[-\/])?(?:\d{6,}[-\/])?([^-\/]+)/i.exec(s))) return cleanWho(m[1]);
  if (/^(ATW|NWD|EAW|ATM)\b/i.test(s)) return 'ATM withdrawal';
  return cleanWho(s.replace(/^(POS|ACH D|ACH C|ECOM|PCD|BIL|INB|VPS|MPS)[-\/\s]+(\w*\d{6,}\w*[-\/\s]+)?/i, ''));
}
function readCsv(rows, map, ref, rules) {
  const out = [];
  for (const r of rows.slice(map.head + 1)) {
    const date = readDate(r[map.date] || '', ref), n = r[map.desc] || '';
    if (!date || !n) continue;
    let amt, type;
    if (map.debit >= 0) { const d = money(r[map.debit]), c = money(r[map.credit]); if (d > 0) { amt = d; type = 'out'; } else if (c > 0) { amt = c; type = 'in'; } }
    else {
      const rawA = r[map.amount] || '', v = money(rawA.replace(/\s*(cr|dr)\.?$/i, '')), k = (map.kind >= 0 ? r[map.kind] : '') + ' ' + rawA;
      amt = Math.abs(v); type = /\bcr|credit/i.test(k) ? 'in' : /\bdr|debit/i.test(k) ? 'out' : v < 0 ? 'out' : map.kind >= 0 ? 'out' : 'in';
    }
    if (!(amt > 0)) continue;
    const who = whoFromNarration(n) || 'Payment', rf = (map.ref >= 0 && /\d{9,16}/.exec(r[map.ref] || '') || /\d{12}/.exec(n) || [''])[0].replace(/^0+(?=\d{12}$)/, '');
    out.push({ status: 'tx', type, amt, date, dated: true, who, cat: guessCat(who, n, type, rules), last4: '', bank: '', ref: rf, raw: n, bal: null });
  }
  return out;
}
function isDup(x, txs) {
  const k = keyOf(x.who);
  return txs.some(t => t.type === x.type && Math.abs(t.amt - x.amt) < 0.005 && ((x.ref && t.ref && t.ref === x.ref) ||
    (!(x.ref && t.ref) && Math.abs(daysBetween(t.date, x.date)) <= 1 && (keyOf(t.who) === k || keyOf(t.who).startsWith(k.split(' ')[0]) || k.startsWith(keyOf(t.who).split(' ')[0])))));
}

/* ---------- what a transaction means ---------- */
const splitOut = t => t.split ? sum(t.split, x => x.amt) : 0;
/* My own spending: refunds count back, friends' shares never count. */
const spendOf = t => catKind(t.cat) !== 'spend' ? 0 : t.type === 'out' ? t.amt - splitOut(t) : -t.amt;
const incomeOf = t => t.type === 'in' && catKind(t.cat) === 'income' ? t.amt : 0;
const investOf = t => t.cat === 'invest' ? (t.type === 'out' ? t.amt : -t.amt) : 0;
const inRange = (txs, a, b) => txs.filter(t => t.date >= a && t.date <= b);
function byCat(txs) { const o = {}; for (const t of txs) { const v = spendOf(t); if (v) o[t.cat] = (o[t.cat] || 0) + v; } return o; }
function byWho(txs) {
  const o = {};
  for (const t of txs) { const v = spendOf(t); if (!v) continue; const k = keyOf(t.who); (o[k] = o[k] || { who: t.who, amt: 0, n: 0 }).amt += v; o[k].n++; }
  return Object.values(o).filter(x => x.amt > 0).sort((a, b) => b.amt - a.amt);
}
/* Running total for each day of a cycle, up to `upto`. */
function pace(txs, c, upto) {
  const day = new Array(c.len).fill(0);
  for (const t of inRange(txs, c.start, c.end)) day[daysBetween(c.start, t.date)] += spendOf(t);
  let r = 0; const n = upto < c.start ? 0 : Math.min(c.len, daysBetween(c.start, upto) + 1);
  return day.slice(0, n).map(v => (r += v));
}

/* Balance = what the person (or the bank's message) said, plus what came after. */
function balance(a, txs) {
  let b = a.bal || 0;
  for (const t of txs) {
    if (!(t.date > a.asOf || (t.date === a.asOf && (t.made || 0) > (a.asOfTs || 0)))) continue;
    if (t.acct === a.id) b += t.type === 'in' ? t.amt : -t.amt;
    if (t.to === a.id && t.type === 'move') b += t.amt;
  }
  return Math.round(b * 100) / 100;
}

/* ---------- bills ---------- */
const EVERY = { week: 'Every week', month: 'Every month', quarter: 'Every 3 months', half: 'Every 6 months', year: 'Every year', once: 'Just once' };
const PER_MONTH = { week: 52 / 12, month: 1, quarter: 1 / 3, half: 1 / 6, year: 1 / 12, once: 0 };
/* `day` keeps a bill due on the 31st from sliding to the 28th for good. */
function nextDue(d, every, day) {
  if (every === 'once') return null;
  if (every === 'week') return addDays(d, 7);
  const n = addMonths(d.slice(0, 8) + '01', { month: 1, quarter: 3, half: 6, year: 12 }[every]), last = +addDays(addMonths(n, 1), -1).slice(8);
  return n.slice(0, 8) + p2(Math.min(day || +d.slice(8), last));
}
function dueWithin(bills, a, b) {
  const out = [];
  for (const x of bills) { let d = x.next, g = 0; while (d && d <= b && g++ < 60) { if (d >= a || d === x.next) out.push({ bill: x, date: d }); d = nextDue(d, x.every, x.day); } }
  return out.sort((p, q) => p.date < q.date ? -1 : 1);
}
const sameWho = (a, b) => { a = keyOf(a); b = keyOf(b); return !!a && !!b && (a === b || a.startsWith(b + ' ') || b.startsWith(a + ' ')); };
function findRepeats(txs, bills, ref, ignored) {
  const g = {};
  for (const t of txs) if (t.type === 'out' && !['cash', 'transfer', 'settle'].includes(t.cat)) (g[keyOf(t.who)] = g[keyOf(t.who)] || []).push(t);
  const out = [];
  for (const k in g) {
    const l = g[k].sort((a, b) => a.date < b.date ? -1 : 1);
    if (l.length < 3 || (ignored || {})[k] || bills.some(b => sameWho(b.name, k))) continue;
    const gaps = l.slice(1).map((t, i) => daysBetween(l[i].date, t.date)), monthly = gaps.every(x => x >= 26 && x <= 35);
    const last = l[l.length - 1], mid = l.map(t => t.amt).sort((a, b) => a - b)[l.length >> 1];
    if (!monthly || daysBetween(last.date, ref) > 40 || !l.every(t => Math.abs(t.amt - mid) <= mid * 0.2)) continue;
    let next = nextDue(last.date, 'month'); while (next < ref) next = nextDue(next, 'month', +last.date.slice(8));
    out.push({ key: k, name: last.who, amt: last.amt, cat: last.cat, acct: last.acct, every: 'month', next, day: +last.date.slice(8), n: l.length });
  }
  return out.sort((a, b) => b.amt - a.amt);
}

/* ---------- planning ---------- */
function safeToSpend({ limit, spent, bills, ref, c }) {
  const held = sum(dueWithin(bills.filter(b => catKind(b.cat) === 'spend'), c.start, c.end), x => x.bill.amt);
  const left = limit - spent - held, days = daysBetween(ref, c.end) + 1;
  return { left, held, days, perDay: Math.max(0, left) / days };
}
function sip({ monthly, rate, years, stepUp = 0, start = 0 }) {
  const r = Math.pow(1 + rate / 100, 1 / 12) - 1; let v = start, put = start, m = monthly; const pts = [{ y: 0, v, put }];
  for (let y = 1; y <= years; y++) { for (let i = 0; i < 12; i++) { v = (v + m) * (1 + r); put += m; } m *= 1 + stepUp / 100; pts.push({ y, v, put }); }
  return pts;
}
const emi = (P, rate, n) => { const r = rate / 1200; return r ? P * r / (1 - Math.pow(1 + r, -n)) : P / n; };
function payoff(P, rate, pay, extra = 0, lump = 0) {
  const r = rate / 1200; let b = Math.max(0, P - lump), n = 0, interest = 0;
  if (b * r >= pay + extra) return null;
  while (b > 0.005 && n < 1200) { const i = b * r; interest += i; b = b + i - Math.min(b + i, pay + extra); n++; }
  return { n, interest };
}
const needMonthly = (target, saved, months, rate = 0) => {
  const gap = target - saved; if (gap <= 0) return 0; if (months <= 0) return gap;
  const r = rate / 1200; return r ? Math.max(0, (target - saved * Math.pow(1 + r, months)) * r / (Math.pow(1 + r, months) - 1)) : gap / months;
};

/* Income tax, tax year 2026-27, resident under 60, salary income only. */
const NEW = [[4e5, 0], [8e5, .05], [12e5, .10], [16e5, .15], [20e5, .20], [24e5, .25], [Infinity, .30]];
const OLD = [[2.5e5, 0], [5e5, .05], [10e5, .20], [Infinity, .30]];
const slab = (x, t) => { let p = 0, tax = 0; for (const [u, r] of t) { if (x > p) tax += (Math.min(x, u) - p) * r; p = u; } return tax; };
function taxOn(income, regime) {
  const T = regime === 'new' ? NEW : OLD, x = Math.max(0, income);
  const base = y => { const t = slab(y, T); if (regime === 'new') return y <= 12e5 ? 0 : Math.min(t, y - 12e5); return y <= 5e5 ? 0 : t; };
  const steps = regime === 'new' ? [[50e5, .10], [1e7, .15], [2e7, .25]] : [[50e5, .10], [1e7, .15], [2e7, .25], [5e7, .37]];
  let tax = base(x), prev = 0, out = tax;
  for (const [lim, rate] of steps) if (x > lim) { out = Math.min(tax * (1 + rate), base(lim) * (1 + prev) + (x - lim)); prev = rate; }
  return Math.round(out * 1.04);
}
function taxCompare({ gross, c80 = 0, nps = 0, d80 = 0, hra = 0, homeLoan = 0, employerNps = 0 }) {
  const n = Math.max(0, gross - 75000 - employerNps);
  const ded = Math.min(c80, 150000) + Math.min(nps, 50000) + Math.min(d80, 100000) + hra + Math.min(homeLoan, 200000) + employerNps;
  const o = Math.max(0, gross - 50000 - ded);
  return { new: { income: n, tax: taxOn(n, 'new') }, old: { income: o, tax: taxOn(o, 'old'), ded } };
}

/* ---------- things worth a look ---------- */
function insights(txs, bills, c, ref, sd) {
  const out = [], now = inRange(txs, c.start, ref), past = [1, 2, 3].map(i => shiftCycle(c, -i, sd)).filter(p => inRange(txs, p.start, p.end).length > 4);
  const d = daysBetween(c.start, ref);
  if (past.length) {
    const cur = byCat(now), prev = past.map(p => byCat(inRange(txs, p.start, addDays(p.start, Math.min(d, p.len - 1)))));
    const diff = SPEND.map(k => ({ k, now: cur[k] || 0, avg: sum(prev, o => o[k] || 0) / prev.length })).filter(x => x.now > 800 && x.avg > 0 && x.now > x.avg * 1.25 && x.now - x.avg > 500).sort((a, b) => (b.now - b.avg) - (a.now - a.avg))[0];
    if (diff) out.push({ id: 'up-' + diff.k, title: catName(diff.k) + ' is running high', text: inr(diff.now) + ' so far. By this day you have usually spent about ' + inr(diff.avg) + '.', cat: diff.k });
  }
  const recent = inRange(txs, addDays(ref, -35), ref).filter(t => t.type === 'out');
  for (let i = 0, found = 0; i < recent.length && !found; i++) for (let j = i + 1; j < recent.length; j++) {
    const a = recent[i], b = recent[j];
    if (a.date === b.date && a.amt === b.amt && a.amt >= 100 && keyOf(a.who) === keyOf(b.who) && !(a.ref && a.ref === b.ref)) { out.push({ id: 'dup-' + a.id, title: 'Charged twice by ' + a.who + '?', text: 'Two payments of ' + inr(a.amt, 1) + ' on ' + fmtDate(a.date) + '.', q: a.who }); found = 1; break; }
  }
  const g = {}; for (const t of txs) if (t.type === 'out' && ['fun', 'utilities', 'education', 'health'].includes(t.cat)) (g[keyOf(t.who)] = g[keyOf(t.who)] || []).push(t);
  for (const k in g) { const l = g[k].sort((a, b) => a.date < b.date ? -1 : 1), n = l.length; if (n < 3) continue; const a = l[n - 1], b = l[n - 2], e = l[n - 3];
    if (b.amt === e.amt && a.amt > b.amt && a.amt <= b.amt * 1.6 && daysBetween(b.date, a.date) > 25 && daysBetween(a.date, ref) < 35) { out.push({ id: 'price-' + k, title: a.who + ' now costs more', text: 'It went from ' + inr(b.amt) + ' to ' + inr(a.amt) + ', which is ' + inr((a.amt - b.amt) * 12) + ' more a year.', q: a.who }); break; } }
  const fees = inRange(txs, addDays(ref, -90), ref).filter(t => t.cat === 'fees'), f = sum(fees, spendOf);
  if (f > 0) out.push({ id: 'fees', title: inr(f) + ' went on fees', text: fees.length + (fees.length === 1 ? ' charge' : ' charges') + ' in the last 90 days. Banks often reverse one if you ask.', cat: 'fees' });
  return out;
}
/* Who owes what. Positive: they owe me. */
function owed(txs, ious) {
  const o = {}, add = (n, v, item) => { const k = keyOf(n); (o[k] = o[k] || { name: n, net: 0, items: [] }).net += v; o[k].items.push(item); };
  for (const t of txs) (t.split || []).forEach((s, i) => { if (!s.done) add(s.n, s.amt, { amt: s.amt, note: t.who, date: t.date, tx: t.id, i }); });
  for (const x of ious) if (!x.done) add(x.n, x.amt, { amt: x.amt, note: x.note, date: x.date, iou: x.id });
  return Object.values(o).map(x => ({ ...x, net: Math.round(x.net * 100) / 100 })).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
}

const api = { MON, today, addDays, addMonths, daysBetween, validDate, fmtDate, cycle, shiftCycle, cycleName, cycleShort, inr, short, money, sum, CATS, SPEND, catName, catKind,
  keyOf, guessCat, readDate, cleanWho, parseSms, splitSms, parseCsv, mapCsv, readCsv, isDup, splitOut, spendOf, incomeOf, investOf, inRange, byCat, byWho, pace, balance,
  EVERY, PER_MONTH, nextDue, dueWithin, sameWho, findRepeats, safeToSpend, sip, emi, payoff, needMonthly, taxOn, taxCompare, insights, owed };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(typeof window !== 'undefined' ? window : globalThis);
