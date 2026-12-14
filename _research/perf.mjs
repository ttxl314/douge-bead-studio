// SPDX-License-Identifier: MIT
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; p.on('pageerror', e=>errs.push(String(e))); p.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await p.waitForTimeout(1800);
await p.locator('.sample-card', { hasText: '蓝色弹珠' }).click();
await p.waitForTimeout(1600);
async function measure(label, action) {
  const t = Date.now();
  await action();
  await p.waitForFunction(() => !document.querySelector('.stage-loading'), null, { timeout: 60000 }).catch(()=>{});
  await p.waitForTimeout(120);
  console.log(label, 'ms=', Date.now()-t, 'stats=', await p.locator('.summary-stats').innerText().then(s=>s.replace(/\s+/g,' ')));
}
await measure('earth 29x29 32c floyd', async()=>{});
await p.locator('#board-preset').selectOption('2.6-104');
await measure('earth 104x104 32c floyd', async()=>{});
await p.locator('.segmented button', { hasText: '多板拼接' }).click();

await measure('earth 208x208 2x2 32c floyd', async()=>{});
await p.locator('#board-preset').selectOption('5mm-29');
await p.locator('.segmented button', { hasText: '自由尺寸' }).click();
await p.locator('.free-grid input').nth(0).fill('160');
await p.locator('.free-grid input').nth(1).fill('160');
await p.locator('#max-colors').selectOption('48');
await measure('free 160x160 48c floyd', async()=>{});
console.log('errors', errs.length, errs.slice(0,3));
await b.close();

