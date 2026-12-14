// SPDX-License-Identifier: MIT
/**
 * ExportModal 浏览器实测（真实 Vite dev server + 真实下载 + 截图 + 文件内容校验）。
 *
 * 用法：node tests/export-verify/modal-run.mjs
 * 前置：Vite dev server 正在运行（默认 http://127.0.0.1:5173；可用 VERIFY_BASE 覆盖）。
 * 产物：tests/export-verify/out/modal-*.png 截图、dl-* 下载文件、modal-result.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import JSZip from 'jszip';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, 'out');
fs.mkdirSync(outDir, { recursive: true });
const base = process.env.VERIFY_BASE || 'http://127.0.0.1:5173';
const pageUrl = `${base}/tests/export-verify/modal.html`;
const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
const chromePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!chromePath) {
  console.error('未找到 Chrome / Edge 可执行文件。');
  process.exit(2);
}

const failures = [];
const notes = [];
function check(cond, message) {
  if (cond) notes.push(`✓ ${message}`);
  else {
    failures.push(`✗ ${message}`);
    notes.push(`✗ ${message}`);
  }
}

function pngSize(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), bytes: buf.length };
}

const browser = await chromium.launch({ executablePath: chromePath, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
});
page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));

const shot = async (name) => page.screenshot({ path: path.join(outDir, name) });

async function openTab(tab, scenario) {
  if ((await page.locator('.em-dialog').count()) > 0) {
    await page.keyboard.press('Escape');
    await page.waitForSelector('.em-dialog', { state: 'detached', timeout: 5000 });
  }
  if (scenario) await page.selectOption('#em-scenario', scenario);
  await page.click(`#em-open-${tab}`);
  await page.waitForSelector('.em-dialog', { timeout: 10000 });
  await page.waitForTimeout(350);
}

async function closeIfOpen() {
  if ((await page.locator('.em-dialog').count()) > 0) {
    await page.keyboard.press('Escape');
    await page.waitForSelector('.em-dialog', { state: 'detached', timeout: 5000 });
    await page.waitForTimeout(120);
  }
}

async function downloadByClick(locator, filename, timeout = 180000) {
  const dlPromise = page.waitForEvent('download', { timeout });
  await locator.click();
  const dl = await dlPromise;
  const suggested = dl.suggestedFilename();
  const target = path.join(outDir, filename);
  await dl.saveAs(target);
  return { suggested, file: target, bytes: fs.statSync(target).size };
}

try {
  await page.goto(pageUrl, { waitUntil: 'load', timeout: 30000 });
  await page.waitForSelector('#em-open-pdf', { timeout: 20000 });
  await page.waitForTimeout(400);

  /* ---------------- 1) 打开 / 焦点 / initialTab 同步 / 关闭 ---------------- */
  check((await page.locator('.em-dialog').count()) === 0, '初始未打开弹窗（open=false 不渲染）');
  await page.click('#em-open-png');
  await page.waitForSelector('.em-dialog');
  await page.waitForTimeout(350);
  check((await page.locator('.em-tab.is-active .em-tab-label').innerText()) === '高清 PNG', 'open 变为 true 时同步到 initialTab=png');
  const focusInside = await page.evaluate(() => {
    const dialog = document.querySelector('.em-dialog');
    return !!dialog && (dialog === document.activeElement || dialog.contains(document.activeElement));
  });
  check(focusInside, '打开后焦点位于弹窗内');
  let trapOk = true;
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => {
      const dialog = document.querySelector('.em-dialog');
      return !!dialog && dialog.contains(document.activeElement);
    });
    if (!inside) {
      trapOk = false;
      break;
    }
  }
  check(trapOk, 'Tab 焦点陷阱：连续 Tab 仍停留在弹窗内');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.em-dialog', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(200);
  check((await page.evaluate(() => document.activeElement?.id)) === 'em-open-png', 'Esc 关闭后焦点还原到触发按钮');
  await page.click('#em-open-pdf');
  await page.waitForSelector('.em-dialog');
  await page.waitForTimeout(350);
  check((await page.locator('.em-tab.is-active .em-tab-label').innerText()) === '打印 PDF', '再次打开时同步到 initialTab=pdf');
  await page.mouse.click(12, 12);
  await page.waitForSelector('.em-dialog', { state: 'detached', timeout: 5000 });
  check(true, '点击遮罩关闭弹窗');

  /* ---------------- 2) PDF：预估、动态分色页数、进度、下载 ---------------- */
  await openTab('pdf', 'fit29');
  await shot('modal-pdf.png');
  const pdfMeta = await page.locator('.em-tab.is-active .em-tab-meta').innerText();
  check(/共 \d+ 页/.test(pdfMeta), `PDF 标签显示预估页数：${pdfMeta}`);
  const pdfEstRows = await page.locator('.em-aside-card .em-est-row').allInnerTexts();
  check(pdfEstRows.some((t) => t.includes('合计') && t.includes('3')), `PDF 预览合计 3 页：${pdfEstRows.map((s) => s.replace(/\n/g, ' ')).join(' | ')}`);

  /* 动态勾选「分色施工图」→ 11 色 / 每组 6 色 → 2 页，合计应为 5 页 */
  await page.locator('.em-switch', { hasText: '分色施工图' }).click();
  await page.waitForTimeout(350);
  const stepsTotal = await page.locator('.em-est-row--total').innerText();
  check(/5\s*页/.test(stepsTotal), `勾选分色施工图后实时页数变为 5 页：${stepsTotal.replace(/\n/g, ' ')}`);
  await shot('modal-pdf-colorsteps.png');
  await page.locator('.em-switch', { hasText: '分色施工图' }).click();
  await page.waitForTimeout(300);
  check(/3\s*页/.test(await page.locator('.em-est-row--total').innerText()), '关闭分色施工图后恢复 3 页');

  const progressPromise = page
    .waitForSelector('.em-progress', { timeout: 10000 })
    .then(() => page.screenshot({ path: path.join(outDir, 'modal-pdf-progress.png') }))
    .catch(() => {});
  const pdfDl = await downloadByClick(page.locator('.em-foot-actions .em-btn--primary'), 'dl-print.pdf');
  await progressPromise;
  check(pdfDl.suggested.endsWith('-print.pdf'), `PDF 下载文件名：${pdfDl.suggested}`);
  check(pdfDl.bytes > 50000, `PDF 文件大小：${(pdfDl.bytes / 1024).toFixed(0)} KB`);
  await page.waitForTimeout(400);
  check((await page.locator('.em-alert--error').count()) === 0, 'PDF 生成后无错误提示');
  const btnText = await page.locator('.em-foot-actions .em-btn--primary').innerText();
  check(btnText.includes('生成并下载 PDF') && !btnText.includes('正在生成'), `PDF 按钮恢复空闲态：${btnText.trim()}`);

  /* 104 板默认 A4：回退区域分页 → 6 页 + 警告提示 */
  await openTab('pdf', '104');
  const warnText104 = await page.locator('.em-aside-warn').innerText();
  check(warnText104.includes('回退') && warnText104.includes('270.40'), '104 板 A4 显示“回退区域分页”警告');
  const total104 = await page.locator('.em-est-row--total').innerText();
  check(/6\s*页/.test(total104), `104 板 A4 预估 6 页：${total104.replace(/\n/g, ' ')}`);
  await shot('modal-pdf-104.png');

  /* ---------------- 3) PNG：三种类型 + 下载 + 像素尺寸校验 ---------------- */
  await openTab('png', 'fit29');
  await shot('modal-png.png');
  const pngMeta = await page.locator('.em-tab.is-active .em-tab-meta').innerText();
  check(/^\d+×\d+ px$/.test(pngMeta), `PNG 标签显示输出像素：${pngMeta}`);
  const pngDl = await downloadByClick(page.locator('.em-foot-actions .em-btn--primary'), 'dl-pattern.png');
  const pngInfo = pngSize(pngDl.file);
  check(pngDl.suggested.endsWith('-pattern.png'), `标注 PNG 文件名：${pngDl.suggested}`);
  check(!!pngInfo && pngInfo.w === 1351 && pngInfo.h === 1576, `标注 PNG 像素：${pngInfo?.w}×${pngInfo?.h}（与预估一致）`);
  check(pngDl.bytes > 20000, `标注 PNG 大小：${(pngDl.bytes / 1024).toFixed(0)} KB`);

  await page.locator('.em-kind').nth(1).click();
  await page.waitForTimeout(300);
  await shot('modal-png-blocks.png');
  const blocksDl = await downloadByClick(page.locator('.em-foot-actions .em-btn--primary'), 'dl-blocks.png');
  const blocksInfo = pngSize(blocksDl.file);
  check(blocksDl.suggested.endsWith('-blocks.png'), `纯色块 PNG 文件名：${blocksDl.suggested}`);
  check(!!blocksInfo && blocksInfo.w === 1200 && blocksInfo.h === 912, `纯色块 PNG 像素：${blocksInfo?.w}×${blocksInfo?.h}`);
  check(blocksDl.bytes > 10000, `纯色块 PNG 大小：${(blocksDl.bytes / 1024).toFixed(0)} KB`);

  await page.locator('.em-kind').nth(2).click();
  await page.waitForTimeout(300);
  await shot('modal-png-hardware.png');
  const hwKindMeta = await page.locator('.em-tab.is-active .em-tab-meta').innerText();
  check(/^\d+×\d+ px$/.test(hwKindMeta), `硬件类型显示输出像素：${hwKindMeta}`);
  const hwDl2 = await downloadByClick(page.locator('.em-foot-actions .em-btn--primary'), 'dl-hardware-from-png-tab.png');
  const hwInfo2 = pngSize(hwDl2.file);
  check(hwDl2.suggested.endsWith('-hardware.png'), `硬件底图（PNG 页）文件名：${hwDl2.suggested}`);
  check(!!hwInfo2 && hwInfo2.w === 792 && hwInfo2.h === 792, `硬件底图像素：(29+4)×24=792 → ${hwInfo2?.w}×${hwInfo2?.h}`);

  /* ---------------- 4) 矢量与数据：SVG + 三份数据 ---------------- */
  await openTab('vector', 'fit29');
  await shot('modal-vector.png');
  const svgDl = await downloadByClick(page.locator('.em-foot-actions .em-btn--primary'), 'dl-pattern.svg');
  check(svgDl.suggested.endsWith('-pattern.svg'), `SVG 下载文件名：${svgDl.suggested}`);
  const svgText = fs.readFileSync(svgDl.file, 'utf8');
  check(svgText.startsWith('<?xml') && svgText.includes('viewBox="0 0 '), `SVG 为有效 XML 且含 viewBox：${svgText.slice(0, 120).replace(/\n/g, ' ')}`);
  check(svgText.includes('data-kind="annotated"') && svgText.includes('id="cell-codes"') && svgText.includes('id="coordinates"'), 'SVG 含标题/坐标/色号（annotated）');
  check(svgText.includes('<g id="color-C5"') && svgText.includes('data-count="202"'), 'SVG 按色号分组（color-C5, count 202）');
  check(svgDl.bytes > 20000, `SVG 大小：${(svgDl.bytes / 1024).toFixed(0)} KB`);

  const dataButtons = page.locator('.em-file .em-btn');
  const dataExpected = [
    ['dl-bom.csv', '-bom.csv'],
    ['dl-coords.csv', '-coords.csv'],
    ['dl-hardware.json', '-hardware.json'],
  ];
  for (let i = 0; i < 3; i++) {
    const dl = await downloadByClick(dataButtons.nth(i), dataExpected[i][0]);
    check(dl.suggested.endsWith(dataExpected[i][1]), `数据文件 ${i + 1} 文件名：${dl.suggested}`);
  }
  const bomCsv = fs.readFileSync(path.join(outDir, 'dl-bom.csv'), 'utf8');
  check(bomCsv.startsWith('\uFEFF色号,名称,HEX,颗数,占比,已有,还差\r\n'), 'BOM CSV：UTF-8 BOM + 含已有/还差列');
  check(bomCsv.trimEnd().split('\r\n').length === 12, 'BOM CSV：表头 + 11 色 = 12 行');
  const coordsCsv = fs.readFileSync(path.join(outDir, 'dl-coords.csv'), 'utf8');
  check(coordsCsv.trimEnd().split('\r\n').length === 476, '坐标 CSV：表头 + 475 颗 = 476 行');
  const hwJson = JSON.parse(fs.readFileSync(path.join(outDir, 'dl-hardware.json'), 'utf8'));
  check(hwJson.schema === 'douge-hardware' && hwJson.coords.length === 475, '硬件 JSON：schema + 475 条坐标');
  check(hwJson.coords[0].board === 'A1' && hwJson.coords[0].boardRow === 6 && hwJson.coords[0].boardCol === 3, '硬件 JSON：坐标扁平字段 board / boardRow / boardCol（板 A1 内 6 行 3 列）');
  check(hwJson.bom.totalBeads === 475 && hwJson.bom.hasOwned === true && hwJson.bom.ownedTotal === 79, '硬件 JSON：bom 为平铺 summary（totalBeads=475 / owned=79）');
  check(typeof hwJson.checksum?.coords === 'string' && hwJson.checksum.coords === hwJson.pattern?.hash ? true : hwJson.checksum?.coords?.length === 8, '硬件 JSON：含 FNV-1a 校验和');

  /* ---------------- 5) 硬件与设备：amber 提示、映射、BLE、ZIP、PNG、manifest ---------------- */
  await openTab('hardware', 'fit29');
  await shot('modal-hardware.png');
  const amber = page.locator('.em-alert--amber');
  check((await amber.count()) === 1, '硬件页存在琥珀色（amber）协议许可提示');
  const amberText = await amber.innerText();
  check(amberText.includes('基于公开的 pindouban 协议文档 V1.3.0 生成，未经实机验证'), 'amber 提示包含“未经实机验证”完整措辞');
  check(amberText.includes('商用/收费产品集成前请阅读并遵守原项目许可（商用需授权）'), 'amber 提示包含“商用需授权”');
  check(amberText.includes('并非开源许可'), 'amber 提示注明“并非开源许可”');
  check(!amberText.includes('开源协议'), 'amber 提示不含“开源协议”措辞');
  check((await page.locator('.em-device-pattern canvas').count()) === 1, '设备映射图内渲染了图案缩略图');
  const hwCap = await page.locator('.em-device-cap').innerText();
  check(hwCap.includes('偏移 (37, 37)'), `设备映射显示居中偏移：${hwCap}`);
  const hwStats = await page.locator('.em-stats .em-stat').allInnerTexts();
  check(hwStats.length === 6, `BLE 摘要 6 项：${hwStats.map((s) => s.replace(/\n/g, '=')).join(' | ')}`);
  const bleDl = await downloadByClick(page.getByRole('button', { name: /下载 BLE \.bin/ }).first(), 'dl-ble.bin');
  check(bleDl.suggested.endsWith('-ble.bin'), `BLE .bin 文件名：${bleDl.suggested}`);
  const bleBytes = fs.readFileSync(bleDl.file);
  check(bleBytes.length === 1008 && bleBytes[0] === 0x01 && bleBytes[bleBytes.length - 1] === 0x03, `BLE .bin：1008 字节、首帧 0x01、末帧 0x03`);
  const manifestDl = await downloadByClick(page.getByRole('button', { name: /下载 manifest/ }), 'dl-ble-manifest.json');
  check(manifestDl.suggested.endsWith('-ble-manifest.json'), `BLE manifest 文件名：${manifestDl.suggested}`);
  const bleManifest = JSON.parse(fs.readFileSync(manifestDl.file, 'utf8'));
  check(bleManifest.offset.x === 37 && bleManifest.offset.y === 37 && bleManifest.points === 475 && bleManifest.frames === 16, `BLE manifest：offset(37,37) / 475 点 / 16 包 / 1008 字节`);
  check(bleManifest.warning.includes('未经实机验证') && bleManifest.licenseNote.includes('并非开源许可'), 'BLE manifest：含未实机验证与许可提醒');
  check(bleManifest.protocol.version === '1.3.0' && Math.max(...bleManifest.packetLengths) <= 180, 'BLE manifest：协议 V1.3.0、单包 ≤180 字节');
  const hwPngDl = await downloadByClick(page.getByRole('button', { name: /仅下载硬件底图 PNG/ }), 'dl-hardware.png');
  check(hwPngDl.suggested.endsWith('-hardware.png'), `硬件底图文件名：${hwPngDl.suggested}`);
  check(pngSize(hwPngDl.file)?.w === 792, `硬件底图 792×792（静区 2、24px/格）`);
  const zipDl = await downloadByClick(page.locator('.em-foot-actions .em-btn--primary'), 'dl-hardware.zip');
  check(zipDl.suggested.endsWith('-hardware.zip'), `硬件 ZIP 文件名：${zipDl.suggested}`);
  check(zipDl.bytes > 10000, `硬件 ZIP 大小：${(zipDl.bytes / 1024).toFixed(0)} KB`);
  const zip = await JSZip.loadAsync(fs.readFileSync(zipDl.file));
  const zipNames = Object.keys(zip.files).sort();
  check(
    JSON.stringify(zipNames) === JSON.stringify(['ble-manifest.json', 'ble.bin', 'bom.csv', 'coords.csv', 'manifest.txt', 'pattern-hardware.png', 'pattern.json']),
    `ZIP 内容：${zipNames.join(', ')}`,
  );
  const zipManifest = await zip.file('manifest.txt').async('string');
  check(zipManifest.includes('pindouban') && zipManifest.includes('V1.3.0') && zipManifest.includes('商用需授权'), 'ZIP manifest.txt：含协议来源 / 版本 / 许可提醒');
  check(zipManifest.includes('FNV-1a-32') && zipManifest.includes('未经实机验证'), 'ZIP manifest.txt：含校验与未实机验证提示');
  const zipPngBytes = await zip.file('pattern-hardware.png').async('nodebuffer');
  check(zipPngBytes.readUInt32BE(16) === 792 && zipPngBytes.readUInt32BE(20) === 792, 'ZIP 内 pattern-hardware.png = 792×792（24px/格、静区 2、定位标记）');
  const zipJson = JSON.parse(await zip.file('pattern.json').async('string'));
  check(zipJson.checksum.coords === hwJson.checksum.coords && zipJson.coords.length === 475, 'ZIP 内 pattern.json 与单独下载的硬件 JSON 一致');
  const zipBle = await zip.file('ble.bin').async('nodebuffer');
  check(zipBle.length === 1008, 'ZIP 内 ble.bin 与单独下载一致（1008 B）');

  /* ---------------- 6) 设备超限：BLE 禁用 + 中文原因 + ZIP 仍可用 ---------------- */
  await openTab('hardware', 'multi2');
  await page.locator('.em-section .em-select').first().selectOption('52');
  await page.waitForTimeout(500);
  await shot('modal-hardware-overflow.png');
  const overflowAlerts = await page.locator('.em-alert--error').allInnerTexts();
  check(overflowAlerts.length >= 1 && overflowAlerts[0].includes('超出设备'), `超设备显示中文原因：${overflowAlerts[0]?.split('\n').slice(0, 2).join(' / ')}`);
  const bleFooterDisabled = await page.locator('.em-foot-actions .em-btn--ghost').isDisabled();
  check(bleFooterDisabled, '超设备时“仅下载 BLE .bin”按钮禁用');
  const zipEnabled = await page.locator('.em-foot-actions .em-btn--primary').isEnabled();
  check(zipEnabled, '超设备时硬件 ZIP 仍可下载（自动不含 BLE）');
  const zipCodes = await page.locator('.em-aside-card').last().locator('.em-tip-list code').allInnerTexts();
  check(!zipCodes.includes('ble.bin') && zipCodes.length === 5, `超设备时 ZIP 内容为 5 个文件且不含 ble.bin：${zipCodes.join(', ')}`);
  await page.locator('.em-section .em-select').first().selectOption('104');
  await page.waitForTimeout(400);
  check((await page.locator('.em-alert--error').count()) === 0, '切回 104 设备后恢复可容纳（无错误提示）');

  /* ---------------- 7) 移动端全屏 ---------------- */
  const mobile = await context.newPage();
  await mobile.setViewportSize({ width: 390, height: 844 });
  const mobileErrors = [];
  mobile.on('console', (m) => {
    if (m.type() === 'error') mobileErrors.push(m.text());
  });
  mobile.on('pageerror', (e) => mobileErrors.push(`pageerror: ${e.message}`));
  await mobile.goto(pageUrl, { waitUntil: 'load', timeout: 30000 });
  await mobile.waitForSelector('#em-open-hardware', { timeout: 20000 });
  await mobile.click('#em-open-hardware');
  await mobile.waitForSelector('.em-dialog');
  await mobile.waitForTimeout(600);
  await mobile.screenshot({ path: path.join(outDir, 'modal-mobile-hardware.png') });
  const rect = await mobile.evaluate(() => {
    const d = document.querySelector('.em-dialog').getBoundingClientRect();
    const cs = getComputedStyle(document.querySelector('.em-dialog'));
    const body = document.querySelector('.em-body').getBoundingClientRect();
    const foot = document.querySelector('.em-foot').getBoundingClientRect();
    return { x: d.x, y: d.y, w: d.width, h: d.height, radius: cs.borderRadius, bodyH: body.height, footH: foot.height };
  });
  check(Math.abs(rect.w - 390) < 1 && Math.abs(rect.h - 844) < 2, `移动端弹窗全屏：${rect.w.toFixed(0)}×${rect.h.toFixed(0)}`);
  check(rect.radius === '0px', `移动端弹窗无圆角：${rect.radius}`);
  check(rect.footH < 140, `移动端页脚高度合理：${Math.round(rect.footH)}px（无多余留白）`);
  check(rect.bodyH > 400, `移动端内容区高度充足：${Math.round(rect.bodyH)}px`);
  check(mobileErrors.length === 0, `移动端无控制台错误${mobileErrors.length ? '：' + mobileErrors.join(' | ') : ''}`);
  await mobile.keyboard.press('Escape');
  await mobile.waitForSelector('.em-dialog', { state: 'detached', timeout: 5000 });
  await mobile.waitForTimeout(200);
  await mobile.click('#em-open-pdf');
  await mobile.waitForSelector('.em-dialog');
  await mobile.waitForTimeout(500);
  await mobile.screenshot({ path: path.join(outDir, 'modal-mobile-pdf.png') });
  await mobile.close();

  await closeIfOpen();
  check(consoleErrors.length === 0, `桌面端无控制台错误${consoleErrors.length ? '：' + consoleErrors.join(' | ') : ''}`);
} catch (err) {
  failures.push(`脚本异常：${err?.stack || err}`);
  console.error(err);
  try {
    await shot('modal-error.png');
  } catch {
    /* ignore */
  }
}

await browser.close();
const report = { base, failures, notes, consoleErrors };
fs.writeFileSync(path.join(outDir, 'modal-result.json'), JSON.stringify(report, null, 2));
console.log(notes.join('\n'));
console.log(`\n[modal-verify] ${failures.length === 0 ? '全部通过' : `${failures.length} 项失败`}`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
}
