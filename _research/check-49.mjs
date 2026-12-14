// SPDX-License-Identifier: MIT
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await p.waitForTimeout(1900);
await p.locator('#board-preset').selectOption('5mm-49x69');
await p.waitForTimeout(1800);
console.log('summary:', (await p.locator('.summary-card').innerText()).replace(/\s+/g,' '));
await p.locator('.topbar-export').click();
await p.waitForSelector('.em-dialog');
await p.waitForTimeout(1200);
console.log('sub:', (await p.locator('.em-sub').innerText()).replace(/\s+/g,' '));
console.log('warns:', (await p.locator('.em-warn').allInnerTexts()).map(x=>x.replace(/\s+/g,' ')));
await p.screenshot({ path: '_research/shots/34-49x69-modal.png' });
await b.close();
