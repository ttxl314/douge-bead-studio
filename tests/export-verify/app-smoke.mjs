// SPDX-License-Identifier: MIT
/**
 * 真实 App 集成冒烟：在已运行的 App（默认 http://127.0.0.1:5173）里点击「打开导出中心」/
 * 右侧快捷入口，确认 ExportModal 正常出现、initialTab 直达、关闭正常。
 *
 * 用法：node tests/export-verify/app-smoke.mjs
 * 前置：npm run dev 正在运行（或 VERIFY_BASE 指向运行中的 App）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, 'out');
fs.mkdirSync(outDir, { recursive: true });
const base = process.env.VERIFY_BASE || 'http://127.0.0.1:5173';
const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
const chromePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));

const notes = [];
const failures = [];
const check = (cond, msg) => {
  if (cond) notes.push(`✓ ${msg}`);
  else {
    failures.push(`✗ ${msg}`);
    notes.push(`✗ ${msg}`);
  }
};

const browser = await chromium.launch({ executablePath: chromePath, headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

try {
  await page.goto(base, { waitUntil: 'load', timeout: 30000 });
  const exportBtn = page.getByRole('button', { name: /打开导出中心/ });
  await exportBtn.waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(1200);
  const enabled = await exportBtn.isEnabled();
  check(enabled, 'App 已加载且「打开导出中心」可用');
  if (enabled) {
    await exportBtn.click();
    await page.waitForSelector('.em-dialog', { timeout: 10000 });
    await page.waitForTimeout(700);
    check((await page.locator('.em-tab.is-active .em-tab-label').innerText()) === '打印 PDF', '主按钮打开 → 默认 PDF 标签');
    await page.screenshot({ path: path.join(outDir, 'app-export-modal.png') });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.em-dialog', { state: 'detached', timeout: 5000 });
    check(true, 'Esc 关闭 App 内导出弹窗');

    /* 右侧快捷入口：硬件识别包 → hardware 标签 */
    const hwQuick = page.getByRole('button', { name: /硬件识别包/ });
    if ((await hwQuick.count()) > 0) {
      await hwQuick.first().click();
      await page.waitForSelector('.em-dialog', { timeout: 10000 });
      await page.waitForTimeout(600);
      check((await page.locator('.em-tab.is-active .em-tab-label').innerText()) === '硬件与设备', '快捷入口「硬件识别包」直达 硬件与设备');
      check((await page.locator('.em-alert--amber').count()) === 1, 'App 内硬件页 amber 许可提示存在');
      await page.screenshot({ path: path.join(outDir, 'app-export-hardware.png') });
      await page.keyboard.press('Escape');
      await page.waitForSelector('.em-dialog', { state: 'detached', timeout: 5000 });
    } else {
      check(false, '未找到「硬件识别包」快捷入口');
    }

    const vectorQuick = page.getByRole('button', { name: /矢量与数据/ });
    if ((await vectorQuick.count()) > 0) {
      await vectorQuick.first().click();
      await page.waitForSelector('.em-dialog', { timeout: 10000 });
      await page.waitForTimeout(500);
      check((await page.locator('.em-tab.is-active .em-tab-label').innerText()) === '矢量与数据', '快捷入口「矢量与数据」直达 矢量与数据');
      await page.keyboard.press('Escape');
      await page.waitForSelector('.em-dialog', { state: 'detached', timeout: 5000 });
      await page.waitForTimeout(800);
    } else {
      check(false, '未找到「矢量与数据」快捷入口');
    }
  }
  check(errors.length === 0, `App 冒烟无控制台错误${errors.length ? '：' + errors.join(' | ') : ''}`);
} catch (err) {
  failures.push(`脚本异常：${err?.stack || err}`);
  console.error(err);
  try {
    await page.screenshot({ path: path.join(outDir, 'app-smoke-error.png') });
  } catch {
    /* ignore */
  }
}

await browser.close();
fs.writeFileSync(path.join(outDir, 'app-smoke-result.json'), JSON.stringify({ base, notes, failures, errors }, null, 2));
console.log(notes.join('\n'));
console.log(`\n[app-smoke] ${failures.length === 0 ? '全部通过' : `${failures.length} 项失败`}`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
}
