// SPDX-License-Identifier: MIT
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const b = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; p.on('pageerror', e=>{errs.push(String(e)); console.log('[pageerror]', String(e));});
await p.goto(pathToFileURL(path.resolve('dist/index.html')).href, { waitUntil: 'load' });
await p.waitForTimeout(1700);
const input = p.locator('.side-card').filter({ hasText: '图片与构图' }).locator('input[type=file]');
for (const f of ['test.jpg','test.webp','test.bmp','test.gif','test-alpha.png','test.svg']) {
  await input.setInputFiles(path.resolve('_research/formats', f));
  await p.waitForTimeout(1500);
  const title = await p.locator('.title-input').inputValue();
  const st = await p.locator('.summary-stats').innerText();
  console.log(f, '→ title:', title, '| stats:', st.replace(/\s+/g,' '), '| loading:', await p.locator('.stage-loading').count());
}
// HEIC error
await input.setInputFiles({ name: 'photo.heic', mimeType: 'image/heic', buffer: Buffer.from('fake') });
await p.waitForTimeout(900);
console.log('HEIC toast:', (await p.locator('.toast').innerText().catch(()=>'NO TOAST')).replace(/\s+/g,' '));
await p.screenshot({ path: '_research/shots/40-heic-error.png' });
console.log('errors', errs.length);
await b.close();
