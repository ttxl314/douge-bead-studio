// SPDX-License-Identifier: MIT
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const outDir = fileURLToPath(new URL('./shots/', import.meta.url));
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--disable-gpu', '--font-render-hinting=none'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') console.log(`[console.${m.type()}]`, m.text());
});
page.on('pageerror', (e) => {
  errors.push(String(e));
  console.log('[pageerror]', String(e));
});

async function settle(ms = 900) {
  await page.waitForTimeout(ms);
  await page.waitForFunction(() => !document.querySelector('.stage-loading'), null, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(250);
}

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await settle(1500);
await page.screenshot({ path: `${outDir}02-initial.png` });

// 落日山海
await page.locator('.sample-card', { hasText: '落日山海' }).click();
await settle(1400);
await page.screenshot({ path: `${outDir}03-sunset.png` });

// 蓝色弹珠
await page.locator('.sample-card', { hasText: '蓝色弹珠' }).click();
await settle(1600);
await page.screenshot({ path: `${outDir}04-earth.png` });

// 像素郁金香
await page.locator('.sample-card', { hasText: '像素郁金香' }).click();
await settle(1100);
await page.screenshot({ path: `${outDir}05-tulip.png` });

// 回橘猫 + 聚焦
await page.locator('.sample-card', { hasText: '橘猫头像' }).click();
await settle(1100);
await page.locator('.bom-row').nth(2).click();
await settle(300);
await page.screenshot({ path: `${outDir}06-cat-focus.png` });

// 成品模拟
await page.locator('.stage-modes button', { hasText: '成品' }).click();
await settle(500);
await page.screenshot({ path: `${outDir}07-cat-beads.png` });

// 选色弹窗
await page.locator('.stage-modes button', { hasText: '图纸' }).click();
await page.locator('.palette-foot .link-btn').first().scrollIntoViewIfNeeded().catch(() => {});
await page.locator('.enabled-row .btn').click();
await settle(400);
await page.screenshot({ path: `${outDir}08-color-picker.png` });
await page.locator('.cp-modal .modal-close').click();
await settle(250);

// 信息弹窗：调研
await page.locator('.topnav .nav-item', { hasText: '调研笔记' }).click();
await settle(400);
await page.screenshot({ path: `${outDir}09-research.png` });
await page.locator('.info-tab', { hasText: '数据来源' }).click();
await settle(350);
await page.screenshot({ path: `${outDir}10-sources.png` });
await page.locator('.info-tab', { hasText: '使用指南' }).click();
await settle(350);
await page.screenshot({ path: `${outDir}11-help.png` });
await page.locator('.info-modal .modal-close').click();
await settle(250);

console.log('errors:', errors.length);
await browser.close();
