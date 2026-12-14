// SPDX-License-Identifier: MIT
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await p.waitForTimeout(2200);
const info = await p.evaluate(() => {
  const el = document.querySelector('.bom-replace');
  if (!el) return { found: false };
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const row = el.closest('.bom-row');
  const rr = row?.getBoundingClientRect();
  return { found: true, rect: [r.x, r.y, r.width, r.height], opacity: cs.opacity, color: cs.color, display: cs.display, row: rr ? [rr.x, rr.y, rr.width, rr.height] : null, html: el.outerHTML.slice(0,200) };
});
console.log(JSON.stringify(info));
await b.close();
