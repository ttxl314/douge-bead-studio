// SPDX-License-Identifier: MIT
import { chromium } from 'playwright-core';
import { mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const outDir = fileURLToPath(new URL('./e2e-out/', import.meta.url));
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--disable-gpu', '--font-render-hinting=none'],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => { errs.push(String(e)); console.log('[pageerror]', String(e)); });
page.on('console', (m) => { if (m.type() === 'error') { errs.push(m.text()); console.log('[console]', m.text()); } });
async function settle(ms = 900) {
  await page.waitForTimeout(ms);
  await page.waitForFunction(() => !document.querySelector('.stage-loading'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(200);
}
async function makePdf(name) {
  await page.locator('.topbar-export').click();
  await page.waitForSelector('.em-dialog');
  await page.waitForTimeout(800);
  const header = (await page.locator('.em-sub').innerText()).replace(/\s+/g, ' ');
  const warns = await page.locator('.em-warn').allInnerTexts().catch(() => []);
  const tabText = (await page.locator('.em-tab').filter({ hasText: '打印 PDF' }).innerText()).replace(/\s+/g, ' ');
  await page.screenshot({ path: `${outDir}pdf-${name}-modal.png` });
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 180000 }),
    page.getByRole('button', { name: /生成并下载 PDF/ }).click(),
  ]);
  const p = `${outDir}${name}.pdf`;
  await dl.saveAs(p);
  await page.waitForTimeout(600);
  await page.locator('.em-close').click();
  await page.waitForTimeout(400);
  console.log(`CASE ${name}: tab=[${tabText}] size=${Math.round(statSync(p).size / 1024)}KB`);
  console.log('  header:', header);
  console.log('  warns:', warns.map((w) => w.replace(/\s+/g, ' ').trim()));
}

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await settle(1600);

// 1. 2.6mm 52 (sunset)
await page.locator('.sample-card', { hasText: '落日山海' }).click();
await settle(1500);
await makePdf('sunset-52');

// 2. 104 board (earth)
await page.locator('.sample-card', { hasText: '蓝色弹珠' }).click();
await settle(1500);
await page.locator('#board-preset').selectOption('2.6-104');
await settle(1600);
await makePdf('earth-104');

// 3. multi 2x2 (cat)
await page.locator('.sample-card', { hasText: '橘猫头像' }).click();
await settle(1200);
await page.locator('.segmented button', { hasText: '多板拼接' }).click();
await settle(1100);
await makePdf('cat-multi2x2');

// 4. A3 + 49x69 board estimate only
await page.locator('.segmented button', { hasText: '单板适配' }).click();
await page.locator('#board-preset').selectOption('5mm-49x69');
await settle(1400);
await page.locator('.topbar-export').click();
await page.waitForSelector('.em-dialog');
await page.waitForTimeout(700);
const warn49 = (await page.locator('.em-warn').allInnerTexts()).map((w) => w.replace(/\s+/g, ' '));
console.log('CASE 49x69 A4 warns:', warn49);
await page.locator('.em-close').click();
await page.waitForTimeout(300);

console.log('pageerrors:', errs.length);
await browser.close();
