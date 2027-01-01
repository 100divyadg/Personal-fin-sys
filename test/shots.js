const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), errs = [], url = 'file://' + path.resolve(__dirname, '../index.html'), out = process.argv[2] || require('os').tmpdir();
  for (const [n, w, h, dark] of [['d', 1280, 860], ['m', 375, 780, 1]]) {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? 'dark' : 'light', ignoreHTTPSErrors: false })).newPage();
    p.on('pageerror', e => errs.push(n + ' ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push(n + ' ' + m.text()));
    await p.goto(url);
    for (const r of ['home', 'activity', 'trends', 'budget', 'bills', 'split', 'wealth', 'plan', 'ask', 'setup']) {
      await p.goto(url + '#' + r); await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${n}-${r}.png`, fullPage: r !== 'activity' });
      const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(`${n} ${r} overflows by ${o}`);
    }
  }
  console.log(errs.join('\n') || 'no errors'); await b.close();
})();
