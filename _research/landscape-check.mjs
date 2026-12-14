// SPDX-License-Identifier: MIT
import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const b = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto(pathToFileURL(path.resolve('dist/index.html')).href, { waitUntil: 'load' });
await p.waitForTimeout(2000);
await p.screenshot({ path: '_research/mobile-shots/10-landscape-top.png' });
await p.evaluate(() => window.scrollTo(0, 140));
await p.waitForTimeout(500);
await p.screenshot({ path: '_research/mobile-shots/11-landscape-scrolled.png' });
await b.close();
