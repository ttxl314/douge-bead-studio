// SPDX-License-Identifier: MIT
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const url = pathToFileURL(path.resolve('dist/index.html')).href;
const out = '_research/mobile-shots';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--disable-gpu', '--font-render-hinting=none'],
});
const ctx = await b.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
});
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => { errs.push(String(e)); console.log('[pageerror]', String(e)); });
p.on('console', (m) => { if (m.type() === 'error') { errs.push(m.text()); console.log('[console]', m.text()); } });
async function settle(ms = 800) {
  await p.waitForTimeout(ms);
  await p.waitForFunction(() => !document.querySelector('.stage-loading'), null, { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(200);
}
async function metrics(tag) {
  const m = await p.evaluate(() => {
    const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
    return {
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
      scrollH: document.documentElement.scrollHeight, innerH: window.innerHeight,
      topbar: r('.topbar'), workspace: r('.workspace'), stage: r('.stage'), viewport: r('.stage-viewport'), canvas: r('.pattern-canvas'), dock: r('.mobile-dock'), toolbar: r('.canvas-tools'), status: r('.stage-status'), sheet: r('.ms-sheet'), sheetBody: r('.ms-body'),
      left: document.querySelectorAll('.left-panel').length, right: document.querySelectorAll('.right-panel').length,
    };
  });
  console.log(tag, JSON.stringify(m));
}
await p.goto(url, { waitUntil: 'load' });
await settle(1800);
await metrics('INITIAL');
await p.screenshot({ path: `${out}/01-mobile-home.png` });

// open image sheet
await p.locator('.mobile-dock .dock-item', { hasText: '图片' }).tap();
await p.waitForTimeout(600);
await metrics('IMAGE_SHEET');
await p.screenshot({ path: `${out}/02-mobile-image-sheet.png` });
// tablet screenshot while sheet open? later
await p.locator('.ms-close').tap();
await p.waitForTimeout(400);

// board sheet
await p.locator('.mobile-dock .dock-item', { hasText: '板型' }).tap();
await p.waitForTimeout(600);
await metrics('BOARD_SHEET');
await p.screenshot({ path: `${out}/03-mobile-board-sheet.png` });
await p.locator('.ms-done').tap();
await p.waitForTimeout(400);

// palette sheet
await p.locator('.mobile-dock .dock-item', { hasText: '色号' }).tap();
await p.waitForTimeout(600);
await p.screenshot({ path: `${out}/04-mobile-palette-sheet.png` });
await p.locator('.ms-done').tap();
await p.waitForTimeout(400);

// bom sheet
await p.locator('.mobile-dock .dock-item', { hasText: '清单' }).tap();
await p.waitForTimeout(600);
await metrics('BOM_SHEET');
await p.screenshot({ path: `${out}/05-mobile-bom-sheet.png` });
await p.locator('.ms-done').tap();
await p.waitForTimeout(400);

// topbar menu
await p.locator('.topbar-more').tap();
await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/06-mobile-menu.png` });
await p.locator('.tm-overlay').tap({ position: { x: 200, y: 80 } });
await p.waitForTimeout(400);

// export modal
await p.locator('.mobile-dock .dock-export').tap();
await p.waitForSelector('.em-dialog');
await p.waitForTimeout(800);
await metrics('EXPORT');
await p.screenshot({ path: `${out}/07-mobile-export.png` });
await p.locator('.em-close').tap();
await p.waitForTimeout(500);

// tablet
await p.setViewportSize({ width: 768, height: 1024 });
await settle(600);
await metrics('TABLET');
await p.screenshot({ path: `${out}/08-tablet.png` });

// landscape phone
await p.setViewportSize({ width: 844, height: 390 });
await settle(700);
await metrics('LANDSCAPE');
await p.screenshot({ path: `${out}/09-landscape.png`, fullPage: true });

console.log('errors', errs.length);
await b.close();
