// SPDX-License-Identifier: MIT
/**
 * 豆格 · 端到端验收（单文件离线版）
 *
 * 运行：npm run e2e
 * 前置：npm run build 已生成 dist/index.html；本机有 Chrome 或 Edge。
 * 覆盖：离线加载、初始生成、填充/撤销/重做、吸管/画笔、全图替换、备料、板型（单板/多板/自由/留边/自定义）、
 *      色卡切换、选色、自定义色卡、上传图片、工程保存/恢复、导出中心（PDF/PNG/SVG/CSV/JSON/BLE/ZIP）、
 *      PDF 页数/尺寸、PNG 尺寸、CSV/JSON 结构、BLE 帧、ZIP 内容、无网络请求、无控制台错误。
 * 产物保存到 tests/e2e/out/ 以便人工复核。
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import JSZip from 'jszip';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const outDir = path.join(here, 'out');
fs.mkdirSync(outDir, { recursive: true });

const distHtml = path.join(root, 'dist', 'index.html');
if (!fs.existsSync(distHtml)) {
  console.error('未找到 dist/index.html；请先运行 npm run build（或直接 npm run e2e）。');
  process.exit(2);
}
const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
const chromePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!chromePath) {
  console.error('未找到 Chrome / Edge，无法运行 e2e。');
  process.exit(2);
}

/* 生成测试素材 */
const uploadPath = path.join(outDir, 'upload-test.png');
execFileSync('python', [
  '-c',
  `from PIL import Image, ImageDraw
im=Image.new('RGB',(300,200),(250,240,225)); d=ImageDraw.Draw(im)
for i in range(300):
    d.line([(i,0),(i,200)], fill=(int(80+150*i/300), int(100+80*i/300), int(180-80*i/300)))
d.ellipse((90,40,210,160), fill=(240,90,60))
im.save(r'${uploadPath}')`,
]);
const csvPath = path.join(outDir, 'custom-palette.csv');
fs.writeFileSync(csvPath, 'code,name,hex\nT1,奶油,#FFF3DC\nT2,橘,#EA8D3A\nT3,墨,#3A2A21\nT4,青,#2F7A68\n', 'utf8');
const formatsDir = path.join(outDir, 'formats');
fs.mkdirSync(formatsDir, { recursive: true });
execFileSync('python', [
  '-c',
  `from PIL import Image, ImageDraw
import os
out=r'${formatsDir}'
base=Image.new('RGB',(240,160),(245,235,220)); d=ImageDraw.Draw(base)
d.rectangle((60,30,180,130), fill=(220,90,60)); d.ellipse((100,50,140,90), fill=(47,122,104))
base.save(os.path.join(out,'test.jpg'), quality=90)
base.save(os.path.join(out,'test.webp'), quality=90)
base.save(os.path.join(out,'test.bmp'))
base.save(os.path.join(out,'test.gif'))
rgba=base.convert('RGBA'); rgba.putpixel((0,0),(0,0,0,0)); rgba.save(os.path.join(out,'test-alpha.png'))
open(os.path.join(out,'test.svg'),'w',encoding='utf-8').write('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><rect width="240" height="160" fill="#f5ebdc"/><circle cx="120" cy="80" r="55" fill="#dc5a3c"/><rect x="95" y="60" width="50" height="40" fill="#2f7a68"/></svg>')`,
]);

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--disable-gpu', '--font-render-hinting=none', '--allow-file-access-from-files'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
const netRequests = [];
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
page.on('request', (r) => {
  const u = r.url();
  if (/^https?:/i.test(u)) netRequests.push(u);
});

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
}
async function settle(ms = 900) {
  await page.waitForTimeout(ms);
  await page
    .waitForFunction(() => !document.querySelector('.stage-loading'), null, { timeout: 30000 })
    .catch(() => {});
  await page.waitForTimeout(180);
}
async function stats() {
  const texts = await page.locator('.summary-stats > div strong').allInnerTexts();
  return texts.map((t) => t.trim());
}
async function clickCell(row, col, W = 29, H = 29) {
  const b = await page.locator('.pattern-canvas').boundingBox();
  await page.mouse.click(b.x + ((col + 0.5) / W) * b.width, b.y + ((row + 0.5) / H) * b.height);
}
async function downloadBy(btn, filename) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 180000 }), btn.click()]);
  const p = path.join(outDir, filename);
  await dl.saveAs(p);
  return p;
}
async function makePdf(filename) {
  return downloadBy(page.getByRole('button', { name: /生成并下载 PDF/ }), filename);
}
function pdfPageCount(p) {
  const txt = fs.readFileSync(p).toString('latin1');
  return (txt.match(/\/Type\s*\/Page\b/g) || []).length;
}
function pngSize(p) {
  const b = fs.readFileSync(p);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), sig: b.subarray(0, 8).toString('hex') };
}

/* ====================================================================== */
/* 1. 离线加载与初始状态                                                  */
/* ====================================================================== */
const url = pathToFileURL(distHtml).href;
await page.goto(url, { waitUntil: 'load' });
await settle(1700);
check('单文件离线加载（file://）', page.url().startsWith('file://'));
check('初始 538 颗 / 12 色 / 1 块板', JSON.stringify(await stats()) === JSON.stringify(['538', '12', '1']), (await stats()).join('/'));
check('页面标题', (await page.title()).includes('橘猫头像') && (await page.title()).includes('豆格'), await page.title());
check('初始无网络请求', netRequests.length === 0, netRequests.join(', '));
await page.screenshot({ path: path.join(outDir, '01-initial.png') });

/* ====================================================================== */
/* 2. 编辑：填充 / 撤销 / 重做 / 吸管 / 画笔 / 替换                       */
/* ====================================================================== */
await page.locator('.tool-btn', { hasText: '填充' }).click();
await clickCell(0, 0);
await settle(450);
check('填充连通空白区 → 598 颗', (await stats())[0] === '598', (await stats()).join('/'));
await page.locator('.canvas-tools .icon-only').first().click();
await settle(350);
check('撤销 → 538 颗', (await stats())[0] === '538', (await stats()).join('/'));
check('重做可用', !(await page.locator('.canvas-tools .icon-only').nth(1).isDisabled()));
await page.locator('.canvas-tools .icon-only').nth(1).click();
await settle(350);
check('重做 → 598 颗', (await stats())[0] === '598', (await stats()).join('/'));
await page.locator('.canvas-tools .icon-only').first().click();
await settle(300);

await page.locator('.tool-btn', { hasText: '吸管' }).click();
await clickCell(14, 14);
await settle(300);
check('吸管取色成功', ((await page.locator('.canvas-tools .brush-code').innerText()) || '').trim().length > 0);
await page.locator('.tool-btn', { hasText: '画笔' }).click();
await clickCell(2, 14);
await settle(350);
check('画笔编辑后可撤销', !(await page.locator('.canvas-tools .icon-only').first().isDisabled()));
await page.locator('.canvas-tools .icon-only').first().click();
await settle(300);

const beforeColors = (await stats())[1];
await page.locator('.bom-row').first().hover();
await page.locator('.bom-row').first().locator('.bom-replace').click();
await settle(350);
check('全图替换弹窗标题正确', (await page.locator('#cp-title').innerText()).includes('替换'));
await page.locator('.cp-color', { hasText: 'G10' }).first().click();
await settle(750);
check('全图替换减少一种颜色', Number((await stats())[1]) === Number(beforeColors) - 1, `${beforeColors} → ${(await stats())[1]}`);
await page.locator('.canvas-tools .icon-only').first().click();
await settle(350);
check('撤销替换恢复颜色数', (await stats())[1] === beforeColors, (await stats()).join('/'));

/* ====================================================================== */
/* 3. 备料                                                                */
/* ====================================================================== */
await page.locator('.bom-head-actions .chip-btn', { hasText: '备料' }).click();
await settle(250);
const prepInput = page.locator('.bom-row').first().locator('.prep-input-wrap input');
await prepInput.fill('100');
await settle(350);
const prepTxt = (await page.locator('.prep-summary').innerText()).replace(/\s+/g, ' ');
check('备料缺口计算', prepTxt.includes('还差') && prepTxt.includes('438'), prepTxt);
await page.screenshot({ path: path.join(outDir, '02-prep.png') });
await prepInput.fill('');
await page.locator('.bom-head-actions .chip-btn', { hasText: '备料' }).click();

/* ====================================================================== */
/* 4. 板型：自由 / 多板 / 留边 / 自定义                                     */
/* ====================================================================== */
await page.locator('.segmented button', { hasText: '自由尺寸' }).click();
await settle(650);
await page.locator('.free-grid input').nth(0).fill('40');
await page.locator('.free-grid input').nth(1).fill('40');
await settle(900);
check('自由 40×40 → 4 块板', (await stats())[2] === '4', (await stats()).join('/'));
await page.screenshot({ path: path.join(outDir, '03-free40.png') });
await page.locator('.segmented button', { hasText: '单板适配' }).click();
await settle(900);
check('回到单板 → 1 块板', (await stats())[2] === '1');

await page.locator('.segmented button', { hasText: '多板拼接' }).click();
await settle(900);
check('多板 2×2 → 4 块板', (await stats())[2] === '4', (await stats()).join('/'));
await page.locator('.segmented button', { hasText: '单板适配' }).click();
await settle(900);

await page.locator('.mode-body .segmented button', { hasText: '2 格' }).click();
await settle(1100);
const fitLine = (await page.locator('.summary-line').first().innerText()).replace(/\s+/g, ' ');
check('单板留边 2 格 → 25×25', fitLine.includes('25 × 25') && fitLine.includes('留边 2 格'), fitLine);
await page.locator('.mode-body .segmented button', { hasText: '0 格' }).click();
await settle(1100);

await page.locator('#board-preset').selectOption('custom');
await settle(500);
const customInputs = page.locator('.custom-board-grid input');
await customInputs.nth(0).fill('30');
await customInputs.nth(1).fill('30');
await customInputs.nth(2).fill('5');
await settle(1100);
check('自定义 30×30 板 → 30×30 图', (await page.locator('.summary-line').first().innerText()).includes('30 × 30'));
await page.locator('#board-preset').selectOption('5mm-29');
await settle(1100);
check('回到 5mm 29 板 → 538 颗', (await stats())[0] === '538', (await stats()).join('/'));

/* ====================================================================== */
/* 5. 色卡、选色、自定义色卡                                               */
/* ====================================================================== */
await page.locator('#palette-select').selectOption('coco-291');
await settle(1400);
const cocoMeta = (await page.locator('.palette-meta').innerText()).replace(/\s+/g, ' ');
check('COCO 291 色 / 可配 231', cocoMeta.includes('291 色') && cocoMeta.includes('231'), cocoMeta);
await page.locator('#palette-select').selectOption('mard-221');
await settle(1300);

await page.locator('.enabled-row .btn').click();
await settle(350);
await page.locator('.cp-tools .link-btn', { hasText: '清空' }).click();
await page.locator('.cp-color[title^="A2 ·"]').click();
await page.locator('.cp-color[title^="A10 ·"]').click();
await page.locator('.cp-modal .btn-primary').click();
await settle(1400);
const limitedColors = Number((await stats())[1]);
check('选色限制 ≤2 色', limitedColors > 0 && limitedColors <= 2, (await stats()).join('/'));
check('选色后可恢复默认', (await page.locator('.enabled-row .link-btn').count()) === 1);
await page.locator('.enabled-row .link-btn').click();
await settle(1300);
check('恢复默认 → 538/12', (await stats())[0] === '538' && (await stats())[1] === '12', (await stats()).join('/'));

const paletteInput = page.locator('.side-card').filter({ hasText: '色号库与配色' }).locator('input[type=file]');
await paletteInput.setInputFiles(csvPath);
await settle(1400);
check('自定义色卡生效', (await page.locator('#palette-select').inputValue()) === 'custom');
check('自定义色卡 4 色', (await page.locator('.palette-meta').innerText()).includes('4 色'));
await page.locator('#palette-select').selectOption('mard-221');
await settle(1300);

/* ====================================================================== */
/* 6. 上传图片、示例切换                                                   */
/* ====================================================================== */
const imageInput = page.locator('.side-card').filter({ hasText: '图片与构图' }).locator('input[type=file]');
await imageInput.setInputFiles(uploadPath);
await settle(1500);
check('上传图片 → 标题=文件名', (await page.locator('.title-input').inputValue()) === 'upload-test', await page.locator('.title-input').inputValue());
check('上传图片生成图纸', Number((await stats())[0]) > 0, (await stats()).join('/'));

/* 6b. 多格式导入：JPG / WebP / BMP / GIF / SVG / 透明 PNG / HEIC 提示 */
for (const [file, titleExpected] of [
  ['test.jpg', 'test'],
  ['test.webp', 'test'],
  ['test.bmp', 'test'],
  ['test.gif', 'test'],
  ['test.svg', 'test'],
  ['test-alpha.png', 'test-alpha'],
]) {
  await imageInput.setInputFiles(path.join(formatsDir, file));
  await settle(1300);
  const titleNow = await page.locator('.title-input').inputValue();
  const beadsNow = Number((await stats())[0]);
  check(`导入格式 ${file}`, titleNow === titleExpected && beadsNow > 0, `${titleNow} / ${beadsNow} 颗`);
}
await imageInput.setInputFiles({
  name: 'photo.heic',
  mimeType: 'image/heic',
  buffer: Buffer.from('not-a-real-heic'),
});
await settle(700);
const heicToast = await page.locator('.toast').innerText().catch(() => '');
check('HEIC 给出中文转换提示', heicToast.includes('HEIC') && heicToast.includes('JPG'), heicToast.replace(/\s+/g, ' '));
await page.locator('.sample-card', { hasText: '橘猫头像' }).click();
await settle(1300);
check('示例切回橘猫 → 538', (await stats())[0] === '538', (await stats()).join('/'));

/* ====================================================================== */
/* 7. 工程保存 / 恢复                                                      */
/* ====================================================================== */
await page.locator('.title-input').fill('橘猫挂件-验收');
await page.locator('.bom-head-actions .chip-btn', { hasText: '备料' }).click();
await page.locator('.bom-row').first().locator('.prep-input-wrap input').fill('100');
await page.locator('.bom-head-actions .chip-btn', { hasText: '备料' }).click();
await page.locator('.tool-btn', { hasText: '填充' }).click();
await clickCell(0, 0);
await settle(500);
check('保存前手改 → 598', (await stats())[0] === '598');
const projectPath = await downloadBy(page.locator('.topbar-btn', { hasText: '保存工程' }), 'e2e-project.douge.json');
const project = JSON.parse(fs.readFileSync(projectPath, 'utf8'));
check('工程文件有效', project.app === 'douge' && project.pattern.cells.length === 841 && project.title === '橘猫挂件-验收');
check('工程保存备料记录', project.owned && project.owned.G8 === 100, JSON.stringify(project.owned));

await page.reload({ waitUntil: 'load' });
await settle(1700);
await page.locator('.topbar input[type=file]').setInputFiles(projectPath);
await settle(1400);
check('工程恢复标题', (await page.locator('.title-input').inputValue()) === '橘猫挂件-验收');
check('工程恢复手改图纸 598', (await stats())[0] === '598', (await stats()).join('/'));
check('工程恢复色卡 MARD', (await page.locator('#palette-select').inputValue()) === 'mard-221');
await page.screenshot({ path: path.join(outDir, '04-restored.png') });

/* ====================================================================== */
/* 8. 导出中心：PDF / PNG / SVG / 数据 / 硬件                              */
/* ====================================================================== */
await page.locator('.topbar-export').click();
await page.waitForSelector('.em-dialog');
await page.waitForTimeout(700);
check('导出弹窗打开', (await page.locator('.em-dialog').count()) === 1);
check('默认 PDF 预估 3 页', (await page.locator('.em-tab').filter({ hasText: '打印 PDF' }).innerText()).includes('共 3 页'));

const pdfDefault = await makePdf('e2e-default.pdf');
check('PDF 下载', fs.statSync(pdfDefault).size > 10000, `${Math.round(fs.statSync(pdfDefault).size / 1024)} KB`);
await settle(500);
check('PDF 默认 3 页', pdfPageCount(pdfDefault) === 3, `pages=${pdfPageCount(pdfDefault)}`);
const pdfText = fs.readFileSync(pdfDefault).toString('latin1');
check('PDF A4 尺寸', (pdfText.match(/\/MediaBox\s*\[0 0 595\.\d+ 841\.\d+\]/g) || []).length === 3);

await page.locator('label.em-switch', { hasText: '分色施工图' }).click();
await page.waitForTimeout(700);
check('分色施工图预计页数增加', /共 [5-9] 页/.test((await page.locator('.em-tab').filter({ hasText: '打印 PDF' }).innerText()).replace(/\s+/g, ' ')));
const pdfSteps = await makePdf('e2e-steps.pdf');
check('PDF 分色版下载', fs.statSync(pdfSteps).size > 10000, `${Math.round(fs.statSync(pdfSteps).size / 1024)} KB`);
check('PDF 分色版 5 页', pdfPageCount(pdfSteps) === 5, `pages=${pdfPageCount(pdfSteps)}`);
await settle(500);

await page.locator('label.em-switch', { hasText: '分色施工图' }).click();
await page.waitForTimeout(300);

await page.locator('.em-tab', { hasText: '高清 PNG' }).click();
await page.waitForTimeout(450);
const annotatedPng = await downloadBy(page.getByRole('button', { name: /下载 PNG/ }), 'e2e-annotated.png');
check('标注 PNG 下载', fs.statSync(annotatedPng).size > 10000, `${Math.round(fs.statSync(annotatedPng).size / 1024)} KB`);
await settle(450);
await page.locator('.em-kind', { hasText: '纯色块' }).click();
await page.waitForTimeout(350);
const blocksPng = await downloadBy(page.getByRole('button', { name: /下载 PNG/ }), 'e2e-blocks.png');
check('纯色块 PNG 下载', fs.statSync(blocksPng).size > 1000);
await settle(450);
await page.locator('.em-kind', { hasText: '硬件底图' }).click();
await page.waitForTimeout(350);
const hwPng = await downloadBy(page.getByRole('button', { name: /下载 PNG/ }), 'e2e-hardware.png');
check('硬件底图 PNG 下载', fs.statSync(hwPng).size > 1000);
const hwSize = pngSize(hwPng);
check('硬件底图 792×792（29+2×2 格 × 24px）', hwSize.sig === '89504e470d0a1a0a' && hwSize.w === 792 && hwSize.h === 792, `${hwSize.w}×${hwSize.h}`);
await settle(450);

await page.locator('.em-tab', { hasText: '矢量与数据' }).click();
await page.waitForTimeout(450);
const svgA = await downloadBy(page.getByRole('button', { name: /下载 SVG/ }), 'e2e-annotated.svg');
check('标注 SVG 下载', fs.statSync(svgA).size > 5000);
await settle(400);
await page.locator('label.em-seg-item', { hasText: '纯色块' }).click();
await page.waitForTimeout(350);
const svgB = await downloadBy(page.getByRole('button', { name: /下载 SVG/ }), 'e2e-blocks.svg');
const svgBText = fs.readFileSync(svgB, 'utf8');
check('纯色块 SVG 无文字、含分组', svgBText.includes('id="color-') && !/<text[\s>]/.test(svgBText));
await settle(350);
const fileBtns = page.locator('.em-file button');
const bomPath = await downloadBy(fileBtns.nth(0), 'e2e-bom.csv');
const coordsPath = await downloadBy(fileBtns.nth(1), 'e2e-coords.csv');
const jsonPath = await downloadBy(fileBtns.nth(2), 'e2e-hardware.json');
const bom = fs.readFileSync(bomPath, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/);
check('BOM CSV 表头含已有/还差', bom[0].includes('已有') && bom[0].includes('还差'), bom[0]);
check('BOM CSV 行数 = 12 色 + 1', bom.length === 13, `rows=${bom.length}`);
const g8Row = bom.find((l) => l.startsWith('G8,'));
const g8Fields = g8Row ? g8Row.split(',') : [];
check(
  'BOM CSV 记录已有 100 / 还差 = 颗数 − 100',
  !!g8Row && g8Fields[5] === '100' && Number(g8Fields[6]) === Number(g8Fields[3]) - 100,
  g8Row,
);
const coordsLines = fs.readFileSync(coordsPath, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/);
check('坐标 CSV 行数 = 598 + 1', coordsLines.length === 599, `rows=${coordsLines.length}`);
const hwJson = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
check('硬件 JSON schema/坐标/备料', hwJson.schema === 'douge-hardware' && hwJson.coords.length === 598 && hwJson.bom.hasOwned === true && hwJson.bom.ownedTotal === 100, `${hwJson.coords.length} coords`);
check('硬件 JSON 板映射字段', typeof hwJson.coords[0].board === 'string' && typeof hwJson.coords[0].boardRow === 'number' && typeof hwJson.coords[0].workspaceXMm === 'number');

await page.locator('.em-tab', { hasText: '硬件与设备' }).click();
await page.waitForTimeout(600);
const blePath = await downloadBy(page.getByRole('button', { name: /仅下载 BLE \.bin/ }), 'e2e-ble.bin');
const ble = fs.readFileSync(blePath);
check('BLE 帧以清屏开始、提交结束', ble[0] === 0x01 && ble[ble.length - 1] === 0x03, `${ble[0]}…${ble[ble.length - 1]}, ${ble.length} B`);
check('BLE 许可提示显示', (await page.locator('.em-dialog').innerText()).includes('商用') && (await page.locator('.em-dialog').innerText()).includes('未经实机验证'));
await settle(400);
const zipPath = await downloadBy(page.getByRole('button', { name: /下载硬件包 ZIP/ }), 'e2e-hardware.zip');
const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
const zipNames = Object.keys(zip.files).filter((n) => !zip.files[n].dir).sort();
check('硬件 ZIP 文件齐全', ['pattern-hardware.png', 'pattern.json', 'coords.csv', 'bom.csv', 'manifest.txt', 'ble.bin', 'ble-manifest.json'].every((n) => zipNames.includes(n)), zipNames.join(', '));
const manifest = await zip.file('manifest.txt').async('string');
check('ZIP manifest 含许可与未实机验证提示', /商用/.test(manifest) && /未经实机验证/.test(manifest));
const bleManifest = JSON.parse(await zip.file('ble-manifest.json').async('string'));
check('BLE manifest 含协议/偏移/许可', bleManifest.device.width === 104 && bleManifest.offset && bleManifest.protocol && /pindouban/.test(JSON.stringify(bleManifest.protocol)) && /商用/.test(bleManifest.licenseNote || ''));

await page.keyboard.press('Escape');
await page.waitForTimeout(350);
check('Esc 关闭导出中心', (await page.locator('.em-dialog').count()) === 0);
await page.locator('.export-quick button', { hasText: '硬件识别包' }).click();
await page.waitForSelector('.em-dialog');
await page.waitForTimeout(450);
check('右侧快捷入口直达硬件标签', (await page.locator('.em-tab[aria-selected="true"]').innerText()).includes('硬件与设备'));
await page.locator('.em-close').click();
await page.waitForTimeout(300);

/* ====================================================================== */
/* 9. 响应式与收尾检查                                                     */
/* ====================================================================== */
await page.setViewportSize({ width: 1280, height: 800 });
await settle(350);
await page.screenshot({ path: path.join(outDir, '05-1280.png') });
await page.setViewportSize({ width: 390, height: 844 });
await settle(400);
await page.screenshot({ path: path.join(outDir, '06-390.png') });

check('全程无 console/page 错误', errors.length === 0, errors.slice(0, 2).join(' | '));
check('全程无外部网络请求', netRequests.length === 0, netRequests.slice(0, 3).join(', '));

const failed = results.filter((r) => !r.ok);
console.log(`\nE2E SUMMARY: ${results.length - failed.length}/${results.length} passed, ${failed.length} failed`);
if (failed.length) {
  console.log('FAILED:', failed.map((f) => f.name).join('; '));
}
await browser.close();
process.exit(failed.length ? 1 : 0);
