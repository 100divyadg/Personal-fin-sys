/* Drives the real page: once saving in the browser, once against a stand-in for Claude's database. */
const { chromium } = require('playwright'), path = require('path'), A = require('assert/strict'), fs = require('fs');
const OUT = fs.mkdtempSync(path.join(require('os').tmpdir(), 'batua-'));
const url = 'file://' + path.resolve(__dirname, '../index.html');
const fake = () => {
  const K = 'fakedb', rd = () => JSON.parse(localStorage.getItem(K) || '{}'), wr = d => localStorage.setItem(K, JSON.stringify(d)); let subs = [];
  const mg = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? mg(o[k] && typeof o[k] === 'object' ? o[k] : {}, b[k]) : b[k]; return o; };
  const snap = () => { const d = rd(); return { metadata: { fromCache: false }, docs: Object.keys(d).map(id => ({ id, exists: true, data: () => Object.freeze(d[id]) })) }; };
  const fire = () => setTimeout(() => subs.forEach(f => f(snap())), 5), wait = () => new Promise(r => setTimeout(r, 20));
  const col = { doc: id => ({ async set(v) { await wait(); window.writes = (window.writes || 0) + 1; if (window.failNext) { window.failNext--; throw { code: 'unavailable' }; } const d = rd(); d[id] = v; wr(d); fire(); }, async update(v) { await wait(); if (window.failNext) { window.failNext--; throw { code: 'unavailable' }; } const d = rd(); if (!d[id]) throw { code: 'invalid_argument' }; d[id] = mg(d[id], v); wr(d); fire(); }, async delete() { const d = rd(); delete d[id]; wr(d); fire(); } }), onSnapshot(f) { subs.push(f); fire(); return () => {}; } };
  const caps = { db: { collection: p => { if (p !== 'data/users/u1') throw Error(p); return col; } }, user: { id: async () => 'u1' }, downloads: { save: async x => { window.saved = { n: x.filename, t: await x.data.text() }; } },
    sample: async (m, o) => { window.asked = m; const r = o.tools[0].execute({ text: 'swiggy' }); o.onText({ text: 'Thinking', delta: '' }); return { text: 'You spent ₹' + r.my_spending + ' on Swiggy.' }; } };
  window.claude = { use: async n => caps[n] || null };
};
(async () => {
  const b = await chromium.launch();
  for (const mode of process.argv[2] ? [process.argv[2]] : ['browser', 'claude']) {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 850 } }), p = await ctx.newPage(), _ = p.setDefaultTimeout(5000), errs = []; p.on('pageerror', e => errs.push(e.message));
    if (mode === 'claude') await p.addInitScript(fake);
    const S = f => p.evaluate(f), tx = () => S(() => Store.state.tx), go = async r => { await p.goto(url + '#' + r); await p.waitForTimeout(60); }, save = async () => { await p.click('#sheet .foot .btn:last-child'); await p.waitForTimeout(120); }, closed = async () => A.equal(await S(() => document.querySelector('#sheet').open), false, await S(() => (document.querySelector('.err') || {}).textContent));
    await p.goto(url); await p.waitForTimeout(300); A.equal(await S(() => Store.mode), 'demo');
    await p.click('#notice [data-sheet=start]'); await p.fill('#limit', '50,000'); await p.fill('#name', 'HDFC savings'); await p.fill('#last4', '1234'); await p.fill('#bal', '20000'); await save(); await closed();
    A.equal(await S(() => Store.mode), 'live'); A.match(await p.textContent('h1'), /ready/);
    await p.click('#main [data-sheet=import]'); await p.click('[data-act=example]'); await save(); A.equal(await p.locator('.review li').count(), 3); if (mode === 'browser') await p.screenshot({ path: OUT + '/review.png' });
    await p.selectOption('#rc-2', 'rent'); await save(); await closed();
    A.equal((await tx()).length, 3); A.equal(await S(() => Object.keys(Store.state.accounts).length), 2); A.equal(await S(() => Store.state.rules['ramesh kumar']), 'rent');
    await p.waitForTimeout(500); await p.reload(); await p.waitForTimeout(400); A.equal((await tx()).length, 3, 'survives reload'); A.equal(await S(() => Store.mode), 'live');
    // same messages again are caught
    await go('activity'); await p.click('#main [data-sheet=import]'); await p.click('[data-act=example]'); await save(); A.equal(await p.locator('.review input:checked').count(), 0); await p.click('[data-act=close]');
    // statement CSV
    await p.click('#main [data-sheet=import]'); await p.setInputFiles('#csvfile', { name: 's.csv', mimeType: 'text/csv', buffer: Buffer.from('Date,Narration,Withdrawal,Deposit,Balance\n05/11/2026,UPI-ZEPTO-ZEPTO@YBL-636299345678-X,540.00,,1\n06/11/2026,NEFT CR-CITI0000001-ACME LTD-SALARY NOV,,"90,000.00",1\n') }); await save(); await save(); await closed(); A.equal((await tx()).length, 5);
    // add with split, check share, undo
    await p.click('#side [data-sheet=tx]'); await p.fill('#amt', '900'); await p.fill('#who', 'Toit <b>x</b>'); await p.selectOption('#cat', 'food'); await p.fill('#split', 'Asha, Kabir'); A.equal(await p.inputValue('#sh-0'), '300'); if (mode === 'browser') await p.screenshot({ path: OUT + '/tx.png' }); await save(); await closed();
    let t = (await tx()).find(x => x.who.startsWith('Toit')); A.equal(t.split.length, 2); await p.click('#toast button'); await p.waitForTimeout(80); A.equal((await tx()).length, 5, 'undo');
    await p.click('#side [data-sheet=tx]'); await p.fill('#amt', '900'); await p.fill('#who', 'Toit'); await p.fill('#split', 'Asha'); await save(); await p.click('#side [data-sheet=tx]'); await p.fill('#amt', '-5'); await save(); A.match(await p.textContent('.err'), /above zero/); await p.click('[data-act=close]');
    await go('split'); A.match(await p.textContent('h1'), /₹450/); await p.click('[data-sheet=settle]'); await save(); await closed(); A.match(await p.textContent('h1'), /square/i);
    // edit date to another month moves it
    await go('activity'); await p.locator('.row', { hasText: 'Toit' }).first().click(); await p.fill('#date', '2026-10-10'); await save(); await closed(); A.equal((await tx()).filter(x => x.who === 'Toit').length, 1);
    // bill, paid, goal, limit, holding
    await go('bills'); await p.click('.top [data-sheet=bill]'); await p.fill('#name', 'Rent'); await p.fill('#amt', '15000'); await save(); await closed(); const n0 = await S(() => Object.values(Store.state.bills)[0].next); await p.click('[data-act=pay]'); await p.waitForTimeout(80); A.notEqual(await S(() => Object.values(Store.state.bills)[0].next), n0);
    await go('plan'); await p.click('.top ~ div [data-sheet=goal], [data-sheet=goal]'); await p.fill('#name', 'Trip'); await p.fill('#target', '10000'); await save(); await closed(); await p.click('[data-sheet=addto]'); await p.fill('#amt', '2500'); await save(); await closed(); A.equal(await S(() => Object.values(Store.state.goals)[0].saved), 2500);
    await p.click('[data-id=tax]'); await p.fill('#calc-tax-gross', '2000000'); A.ok((await p.textContent('#result')).includes('New regime')); await p.click('[data-id=loan]'); await p.fill('#calc-loan-emi', '10'); A.match(await p.textContent('#result'), /never clears/);
    await go('wealth'); await p.click('section [data-sheet=holding]'); await p.fill('#name', 'Index fund'); await p.fill('#value', '50000'); await save(); await closed();
    await go('budget'); await p.click('[data-sheet=limit]'); await p.fill('#b-food', '4000'); await save(); await closed(); await p.click('[data-sheet=limit]'); await p.fill('#b-food', ''); await save(); A.equal(await S(() => Store.state.budgets.food), undefined);
    for (const r of ['home', 'trends', 'setup', 'ask']) await go(r);
    if (mode === 'claude') {
      await p.fill('#ask-q', 'Swiggy?'); await p.click('#askform .btn'); await p.waitForTimeout(150); A.match(await p.textContent('#chat'), /₹318 on Swiggy/); A.ok(!JSON.stringify(await S(() => window.asked)).includes('1234'), 'no account digits sent');
      await S(() => { window.failNext = 1; App.commit([{ c: 'rules', id: 'zz', v: 'food' }]); }); await p.waitForTimeout(450); A.match(await p.textContent('#notice'), /not saved yet/); await p.click('[data-act=retry]'); await p.waitForTimeout(300); A.ok(await S(() => JSON.parse(localStorage.fakedb).main.rules.zz === 'food')); A.equal(await p.textContent('#notice'), '');
      await go('setup'); await p.click('[data-act=backup]'); await p.waitForTimeout(80);
      const bk = await S(() => window.saved.t), n = (await tx()).length; await p.click('[data-sheet=wipe]'); await save(); await p.waitForTimeout(200); A.equal(await S(() => Store.mode), 'demo'); A.equal(await S(() => localStorage.fakedb), '{}');
      await go('setup'); await p.click('[data-sheet=restore]'); await p.setInputFiles('#backup', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(bk) }); await save(); await p.waitForTimeout(700); A.equal((await tx()).length, n, 'restored'); await p.reload(); await p.waitForTimeout(300); A.equal((await tx()).length, n);
    }
    A.deepEqual(errs, []); console.log('ok', mode); await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('FAILED', e.message, (e.stack || '').split('\n').find(l => /e2e\.js/.test(l))); process.exit(1); });
