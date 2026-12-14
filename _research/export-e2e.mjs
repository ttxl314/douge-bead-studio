// SPDX-License-Identifier: MIT
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const outDir = fileURLToPath(new URL('./e2e-out/', import.meta.url));
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--disable-gpu', '--font-render-hinting=none'],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(String(e));
  console.log('[pageerror]', String(e));
});
page.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text());
    console.log('[console.error]', m.text());
  }
});

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
}
async function settle(ms = 900) {
  await page.waitForTimeout(ms);
  await page.waitForFunction(() => !document.querySelector('.stage-loading'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(200);
}
async function downloadBy(btn, filename) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), btn.click()]);
  const p = `${outDir}${filename}`;
  await dl.saveAs(p);
  return p;
}

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await settle(1600);

// 备料：给首色填 100，验证 BOM 已有/还差
await page.locator('.bom-head-actions .chip-btn', { hasText: '备料' }).click();
await page.locator('.bom-row').first().locator('.prep-input-wrap input').fill('100');
await page.locator('.bom-head-actions .chip-btn', { hasText: '备料' }).click();

// 打开导出中心
await page.locator('.topbar-export').click();
await page.waitForSelector('.em-dialog');
await page.waitForTimeout(600);
check('export modal opened', (await page.locator('.em-dialog').count()) === 1);
check('default PDF estimate 3 pages', (await page.locator('.em-tab').filter({ hasText: '打印 PDF' }).innerText()).includes('共 3 页'), (await page.locator('.em-tab').filter({ hasText: '打印 PDF' }).innerText()).replace(/\s+/g, ' '));

// --- PDF default ---
const pdfPath = await downloadBy(page.getByRole('button', { name: /生成并下载 PDF/ }), 'cat-default.pdf');
check('PDF downloaded', statSync(pdfPath).size > 10000, `${Math.round(statSync(pdfPath).size / 1024)} KB`);
await settle(500);

// --- PDF with color steps ---
await page.locator('label.em-switch', { hasText: '分色施工图' }).click();
await page.waitForTimeout(600);
const withSteps = (await page.locator('.em-tab').filter({ hasText: '打印 PDF' }).innerText()).replace(/\s+/g, ' ');
check('color steps estimate adds pages', /共 [5-9] 页/.test(withSteps), withSteps);
const pdfStepsPath = await downloadBy(page.getByRole('button', { name: /生成并下载 PDF/ }), 'cat-steps.pdf');
check('PDF with color steps downloaded', statSync(pdfStepsPath).size > 10000, `${Math.round(statSync(pdfStepsPath).size / 1024)} KB`);
await settle(500);
await page.screenshot({ path: `${outDir}pdf-steps-modal.png` });
// 关闭分色，避免影响后续预算（输出 tab 独立，仅 PDF）
await page.locator('label.em-switch', { hasText: '分色施工图' }).click();
await page.waitForTimeout(300);

// --- PNG tab ---
await page.locator('.em-tab', { hasText: '高清 PNG' }).click();
await page.waitForTimeout(500);
const pngA = await downloadBy(page.getByRole('button', { name: /下载 PNG/ }), 'cat-annotated.png');
check('annotated PNG downloaded', statSync(pngA).size > 10000, `${Math.round(statSync(pngA).size / 1024)} KB`);
await settle(500);
await page.locator('.em-kind', { hasText: '纯色块' }).click();
await page.waitForTimeout(400);
const pngB = await downloadBy(page.getByRole('button', { name: /下载 PNG/ }), 'cat-blocks.png');
check('blocks PNG downloaded', statSync(pngB).size > 1000, `${Math.round(statSync(pngB).size / 1024)} KB`);
await settle(500);
await page.locator('.em-kind', { hasText: '硬件底图' }).click();
await page.waitForTimeout(400);
const pngH = await downloadBy(page.getByRole('button', { name: /下载 PNG/ }), 'cat-hardware.png');
check('hardware PNG downloaded', statSync(pngH).size > 1000, `${Math.round(statSync(pngH).size / 1024)} KB`);
await settle(500);

// --- vector/data tab ---
await page.locator('.em-tab', { hasText: '矢量与数据' }).click();
await page.waitForTimeout(500);
const svgA = await downloadBy(page.getByRole('button', { name: /下载 SVG/ }), 'cat-annotated.svg');
check('annotated SVG downloaded', statSync(svgA).size > 5000, `${Math.round(statSync(svgA).size / 1024)} KB`);
await settle(400);
await page.locator('.em-seg-item', { hasText: '纯色块' }).click().catch(async () => {
  await page.locator('label.em-seg-item', { hasText: '纯色块' }).click();
});
await page.waitForTimeout(400);
const svgB = await downloadBy(page.getByRole('button', { name: /下载 SVG/ }), 'cat-blocks.svg');
check('blocks SVG downloaded', statSync(svgB).size > 2000, `${Math.round(statSync(svgB).size / 1024)} KB`);
await settle(400);
const fileBtns = page.locator('.em-file button');
const bomPath = await downloadBy(fileBtns.nth(0), 'cat-bom.csv');
const coordsPath = await downloadBy(fileBtns.nth(1), 'cat-coords.csv');
const jsonPath = await downloadBy(fileBtns.nth(2), 'cat-hardware.json');
check('BOM CSV downloaded', statSync(bomPath).size > 100, `${statSync(bomPath).size} B`);
check('coords CSV downloaded', statSync(coordsPath).size > 1000, `${statSync(coordsPath).size} B`);
check('hardware JSON downloaded', statSync(jsonPath).size > 1000, `${statSync(jsonPath).size} B`);

// --- hardware tab ---
await page.locator('.em-tab', { hasText: '硬件与设备' }).click();
await page.waitForTimeout(600);
const blePath = await downloadBy(page.getByRole('button', { name: /仅下载 BLE \.bin/ }), 'cat-ble.bin');
check('BLE bin downloaded', statSync(blePath).size > 100, `${statSync(blePath).size} B`);
await settle(400);
const zipPath = await downloadBy(page.getByRole('button', { name: /下载硬件包 ZIP/ }), 'cat-hardware.zip');
check('hardware ZIP downloaded', statSync(zipPath).size > 1000, `${Math.round(statSync(zipPath).size / 1024)} KB`);
await settle(400);

// --- close modal via Esc, test quick entry initialTab ---
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
check('Esc closes export modal', (await page.locator('.em-dialog').count()) === 0);
await page.locator('.export-quick button', { hasText: '硬件识别包' }).click();
await page.waitForSelector('.em-dialog');
await page.waitForTimeout(500);
const activeTab = await page.locator('.em-tab[aria-selected="true"]').innerText();
check('quick entry opens hardware tab', activeTab.includes('硬件与设备'), activeTab.replace(/\s+/g, ' '));
await page.screenshot({ path: `${outDir}hw-tab.png` });
await page.locator('.em-close').click();
await page.waitForTimeout(300);

/* ------------------------------ 校验文件 ------------------------------ */
const pdfBuf = readFileSync(pdfPath);
const pdfText = pdfBuf.toString('latin1');
const pageCount = (pdfText.match(/\/Type\s*\/Page\b/g) || []).length;
check('PDF default has 3 pages', pageCount === 3, `pages=${pageCount}`);
const mediaBoxes = [...pdfText.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map((m) => m[1].trim());
check('PDF page size A4', mediaBoxes.every((m) => /0 0 595\.\d+ 841\.\d+/.test(m)), mediaBoxes.join(' | '));
const stepsBuf = readFileSync(pdfStepsPath);
const stepsCount = (stepsBuf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
check('PDF steps has more pages than default', stepsCount > pageCount, `steps=${stepsCount}, default=${pageCount}`);

function pngSize(p) {
  const b = readFileSync(p);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), sig: b.subarray(0, 8).toString('hex') };
}
const aSize = pngSize(pngA);
const bSize = pngSize(pngB);
const hSize = pngSize(pngH);
check('annotated PNG valid PNG', aSize.sig === '89504e470d0a1a0a' && aSize.w > 1000 && aSize.h > 1000, `${aSize.w}×${aSize.h}`);
check('blocks PNG valid PNG', bSize.sig === '89504e470d0a1a0a' && bSize.w > 500, `${bSize.w}×${bSize.h}`);
check('hardware PNG valid PNG', hSize.sig === '89504e470d0a1a0a' && hSize.w === 33 * 24 && hSize.h === 33 * 24, `${hSize.w}×${hSize.h}`);

const svgTextA = readFileSync(svgA, 'utf8');
const svgTextB = readFileSync(svgB, 'utf8');
check('annotated SVG has groups/colors', svgTextA.includes('<svg') && (svgTextA.match(/id="color-/g) || []).length >= 10, `groups=${(svgTextA.match(/id="color-/g) || []).length}`);
check('blocks SVG has no text nodes', svgTextB.includes('<svg') && !/<text[\s>]/.test(svgTextB));
const bomText = readFileSync(bomPath, 'utf8').replace(/^\uFEFF/, '');
const bomLines = bomText.trim().split(/\r?\n/);
check('BOM CSV includes owned/remaining', bomLines[0].includes('已有') && bomLines[0].includes('还差'), bomLines[0]);
check('BOM CSV row count = colors + 1', bomLines.length === 13, `rows=${bomLines.length}`);
check('BOM CSV G8 owned 100', bomLines.some((l) => l.includes('G8') && l.includes('100')), bomLines.find((l) => l.startsWith('G8')));
const coordsText = readFileSync(coordsPath, 'utf8').replace(/^\uFEFF/, '');
const coordLines = coordsText.trim().split(/\r?\n/);
check('coords CSV row count = 538 + header', coordLines.length === 539, `rows=${coordLines.length}`);
const hw = JSON.parse(readFileSync(jsonPath, 'utf8'));
check('hardware JSON schema', hw.schema === 'douge-hardware' && hw.pattern && hw.placement && Array.isArray(hw.coords), hw.schema);
check('hardware JSON coords count 538', hw.coords.length === 538, `${hw.coords.length}`);
check('hardware JSON board mapping present', typeof hw.coords[0].board === 'string' && typeof hw.coords[0].boardRow === 'number' && typeof hw.coords[0].workspaceX === 'number' && typeof hw.coords[0].xMm === 'number' && typeof hw.coords[0].workspaceXMm === 'number', JSON.stringify(Object.keys(hw.coords[0])));
check('hardware JSON has owned/BOM', !!hw.bom && hw.bom.hasOwned === true && hw.bom.ownedTotal === 100 && hw.bom.remainingTotal === 438, JSON.stringify(hw.bom));

const ble = readFileSync(blePath);
let pos = 0;
const frames = [];
while (pos < ble.length) {
  const cmd = ble[pos];
  if (cmd === 0x01 || cmd === 0x03) {
    frames.push({ cmd, len: 1, points: 0 });
    pos += 1;
  } else if (cmd === 0x02) {
    if (pos + 4 > ble.length) break;
    const payloadLen = ble.length - pos;
    // 从 manifest 或解析规则还原：每包 4 + 2n；由后续帧推断
    let n = 0;
    // 寻找下一个 0x01/0x03/0x02 边界不可靠；按最大 88 点包长切分
    n = Math.min(88, Math.floor((ble.length - pos - 4) / 2));
    // 尝试按已知总点数修正：直接顺次解析看下一帧
    frames.push({ cmd, len: 4 + n * 2, points: n });
    pos += 4 + n * 2;
  } else {
    break;
  }
}
check('BLE starts with clear and ends with show', ble[0] === 0x01 && ble[ble.length - 1] === 0x03, `${ble[0]},${ble[ble.length - 1]}`);
check('BLE total bytes plausible', ble.length < 5000 && ble.length > 500, `${ble.length} B`);

const zip = await JSZip.loadAsync(readFileSync(zipPath));
const zipNames = Object.keys(zip.files).filter((n) => !zip.files[n].dir).sort();
check('ZIP has required files', ['pattern-hardware.png', 'pattern.json', 'coords.csv', 'bom.csv', 'manifest.txt', 'ble.bin', 'ble-manifest.json'].every((n) => zipNames.includes(n)), zipNames.join(', '));
const zipManifest = await zip.file('manifest.txt').async('string');
check('ZIP manifest has license & unverified warning', /商用/.test(zipManifest) && /未.*实机|未经实机/.test(zipManifest), zipManifest.slice(0, 80).replace(/\n/g, ' '));
const zipPng = await zip.file('pattern-hardware.png').async('nodebuffer');
check('ZIP hardware PNG dims 792×792', zipPng.readUInt32BE(16) === 792 && zipPng.readUInt32BE(20) === 792, `${zipPng.readUInt32BE(16)}×${zipPng.readUInt32BE(20)}`);
const zipBleManifest = JSON.parse(await zip.file('ble-manifest.json').async('string'));
check('ZIP BLE manifest has protocol/license/warning', !!zipBleManifest.protocol && /pindouban/.test(JSON.stringify(zipBleManifest)) && /商用|许可/.test(JSON.stringify(zipBleManifest)), Object.keys(zipBleManifest).join(','));

console.log('\nSUMMARY', results.filter((r) => !r.ok).length, 'failed of', results.length);
console.log('pageerrors:', errors.length);
await browser.close();
process.exit(results.some((r) => !r.ok) ? 1 : 0);
