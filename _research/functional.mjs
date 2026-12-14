// SPDX-License-Identifier: MIT
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const outDir = fileURLToPath(new URL('./shots/', import.meta.url));
mkdirSync(outDir, { recursive: true });
const uploadPath = fileURLToPath(new URL('./test-upload.png', import.meta.url));
execFileSync('python', [
  '-c',
  `from PIL import Image, ImageDraw
im=Image.new('RGB',(300,200),(250,240,225)); d=ImageDraw.Draw(im)
for i in range(300):
    d.line([(i,0),(i,200)], fill=(int(80+150*i/300), int(100+80*i/300), int(180-80*i/300)))
d.ellipse((90,40,210,160), fill=(240,90,60))
im.save(r'${uploadPath}')`,
]);
const csvPath = fileURLToPath(new URL('./test-palette.csv', import.meta.url));
writeFileSync(csvPath, 'code,name,hex\nT1,奶油,#FFF3DC\nT2,橘,#EA8D3A\nT3,墨,#3A2A21\nT4,青,#2F7A68\n', 'utf8');

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--disable-gpu', '--font-render-hinting=none'],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') console.log('[console.error]', m.text());
});
page.on('pageerror', (e) => {
  errors.push(String(e));
  console.log('[pageerror]', String(e));
});

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
}
async function settle(ms = 900) {
  await page.waitForTimeout(ms);
  await page.waitForFunction(() => !document.querySelector('.stage-loading'), null, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(220);
}
async function statNth(i) {
  return (await page.locator('.summary-stats > div').nth(i).locator('strong').innerText()).trim();
}
async function clickCell(row, col, W = 29, H = 29) {
  const b = await page.locator('.pattern-canvas').boundingBox();
  await page.mouse.click(b.x + ((col + 0.5) / W) * b.width, b.y + ((row + 0.5) / H) * b.height);
}

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await settle(1600);
check('initial beads 538', (await statNth(0)) === '538', await statNth(0));
check('initial colors 12', (await statNth(1)) === '12', await statNth(1));
check('initial boards 1', (await statNth(2)) === '1', await statNth(2));

// FILL
await page.locator('.tool-btn', { hasText: '填充' }).click();
await clickCell(0, 0);
await settle(450);
check('fill connected empty region → 598 beads', (await statNth(0)) === '598', await statNth(0));
await page.locator('.canvas-tools .icon-only').first().click();
await settle(350);
check('undo fill → 538 beads', (await statNth(0)) === '538', await statNth(0));
check('redo available', !(await page.locator('.canvas-tools .icon-only').nth(1).isDisabled()));
await page.locator('.canvas-tools .icon-only').nth(1).click();
await settle(350);
check('redo fill → 598 beads', (await statNth(0)) === '598', await statNth(0));
await page.locator('.canvas-tools .icon-only').first().click();
await settle(300);

// EYEDROPPER
await page.locator('.tool-btn', { hasText: '吸管' }).click();
await clickCell(14, 14);
await settle(300);
const brushChip = (await page.locator('.canvas-tools .brush-code').innerText()).trim();
check('eyedropper sets brush color', brushChip.length > 0, brushChip);
// switch back to brush & paint a cell
await page.locator('.tool-btn', { hasText: '画笔' }).click();
await clickCell(2, 14);
await settle(350);
check('brush edit enables undo', !(await page.locator('.canvas-tools .icon-only').first().isDisabled()));
await page.locator('.canvas-tools .icon-only').first().click();
await settle(300);

// REPLACE G8 → G10
const beforeColors = await statNth(1);
await page.locator('.bom-row').first().hover();
await page.locator('.bom-row').first().locator('.bom-replace').click();
await settle(350);
const replaceTitle = await page.locator('#cp-title').innerText();
check('replace modal opens', replaceTitle.includes('G8') && replaceTitle.includes('替换'), replaceTitle);
await page.locator('.cp-color', { hasText: 'G10' }).first().click();
await settle(700);
const afterColors = await statNth(1);
check('replace reduces color count', Number(afterColors) === Number(beforeColors) - 1, `${beforeColors} → ${afterColors}`);
check('G8 removed from BOM', (await page.locator('.bom-row', { hasText: 'G8' }).count()) === 0);
await page.locator('.canvas-tools .icon-only').first().click();
await settle(350);
check('undo replace restores color count', (await statNth(1)) === beforeColors, await statNth(1));

// PREP
await page.locator('.bom-head-actions .chip-btn', { hasText: '备料' }).click();
await settle(250);
const firstPrep = page.locator('.bom-row').first().locator('.prep-input-wrap input');
await firstPrep.fill('100');
await settle(350);
const prepTxt = (await page.locator('.prep-summary').innerText()).replace(/\s+/g, ' ');
check('prep shows shortage', prepTxt.includes('还差') && prepTxt.includes('颗'), prepTxt);
await page.screenshot({ path: `${outDir}20-prep.png` });
await firstPrep.fill('');
await page.locator('.bom-head-actions .chip-btn', { hasText: '备料' }).click();

// FREE 40x40
await page.locator('.segmented button', { hasText: '自由尺寸' }).click();
await settle(700);
await page.locator('.free-grid input').nth(0).fill('40');
await page.locator('.free-grid input').nth(1).fill('40');
await settle(900);
check('free 40x40 → 4 boards', (await statNth(2)) === '4', await statNth(2));
await page.screenshot({ path: `${outDir}21-free40.png` });
await page.locator('.segmented button', { hasText: '单板适配' }).click();
await settle(900);
check('back to fit → 1 board', (await statNth(2)) === '1', await statNth(2));

// MULTI 2x2
await page.locator('.segmented button', { hasText: '多板拼接' }).click();
await settle(900);
check('multi 2x2 → 4 boards', (await statNth(2)) === '4', await statNth(2));
await page.locator('.segmented button', { hasText: '单板适配' }).click();
await settle(900);

// FIT margin 2 → 25x25
await page.locator('.mode-body .segmented button', { hasText: '2 格' }).click();
await settle(1100);
const fitLine = (await page.locator('.summary-line').first().innerText()).replace(/\s+/g, ' ');
check('fit margin 2 → 25×25', fitLine.includes('25 × 25') && fitLine.includes('留边 2 格'), fitLine);
await page.locator('.mode-body .segmented button', { hasText: '0 格' }).click();
await settle(1100);
check('fit margin 0 → 538 beads', (await statNth(0)) === '538', await statNth(0));

// PALETTE COCO
await page.locator('#palette-select').selectOption('coco-291');
await settle(1400);
const meta = (await page.locator('.palette-meta').innerText()).replace(/\s+/g, ' ');
check('COCO palette selected', meta.includes('291 色') && meta.includes('231'), meta);
await page.locator('#palette-select').selectOption('mard-221');
await settle(1200);

// ENABLED COLORS: choose only 2
await page.locator('.enabled-row .btn').click();
await settle(350);
await page.locator('.cp-tools .link-btn', { hasText: '清空' }).click();
await page.locator('.cp-color[title^="A2 ·"]').click();
await page.locator('.cp-color[title^="A10 ·"]').click();
await page.locator('.cp-modal .btn-primary').click();
await settle(1400);
const limitedColors = Number(await statNth(1));
check('enabled colors limits palette → ≤2 colors', limitedColors > 0 && limitedColors <= 2, await statNth(1));
check('enabled colors has reset link', (await page.locator('.enabled-row .link-btn').count()) === 1);
await page.locator('.enabled-row .link-btn').click();
await settle(1300);
check('reset enabled colors restores 538/12', (await statNth(0)) === '538' && (await statNth(1)) === '12', `${await statNth(0)}/${await statNth(1)}`);

// CUSTOM PALETTE
const paletteInput = page.locator('.side-card').filter({ hasText: '色号库与配色' }).locator('input[type=file]');
await paletteInput.setInputFiles(csvPath);
await settle(1400);
check('custom palette selected', (await page.locator('#palette-select').inputValue()) === 'custom');
const customMeta = (await page.locator('.palette-meta').innerText()).replace(/\s+/g, ' ');
check('custom palette meta 4 colors', customMeta.includes('4 色'), customMeta);
await page.locator('#palette-select').selectOption('mard-221');
await settle(1200);

// UPLOAD IMAGE
const imageInput = page.locator('.side-card').filter({ hasText: '图片与构图' }).locator('input[type=file]');
await imageInput.setInputFiles(uploadPath);
await settle(1500);
check('upload sets title', (await page.locator('.title-input').inputValue()) === 'test-upload', await page.locator('.title-input').inputValue());
check('upload generates pattern', Number(await statNth(0)) > 0, await statNth(0));
await page.screenshot({ path: `${outDir}22-upload.png` });
// back to cat
await page.locator('.sample-card', { hasText: '橘猫头像' }).click();
await settle(1300);
check('sample returns to 538', (await statNth(0)) === '538', await statNth(0));

// SAVE PROJECT with edits + owned + title
await page.locator('.title-input').fill('橘猫挂件-工程测试');
await page.locator('.bom-head-actions .chip-btn', { hasText: '备料' }).click();
await page.locator('.bom-row').first().locator('.prep-input-wrap input').fill('100');
await page.locator('.bom-head-actions .chip-btn', { hasText: '备料' }).click();
await page.locator('.tool-btn', { hasText: '填充' }).click();
await clickCell(0, 0);
await settle(500);
check('edited before save → 598', (await statNth(0)) === '598', await statNth(0));
const downloadPromise = page.waitForEvent('download');
await page.locator('.topbar-btn', { hasText: '保存工程' }).click();
const download = await downloadPromise;
const projectPath = fileURLToPath(new URL('./test-project.douge.json', import.meta.url));
await download.saveAs(projectPath);
const saved = JSON.parse(readFileSync(projectPath, 'utf8'));
check('project file valid', saved.app === 'douge' && saved.pattern.cells.length === 841, `${saved.pattern?.width}x${saved.pattern?.height}`);
check('project stores owned', saved.owned && Object.keys(saved.owned).length > 0, JSON.stringify(saved.owned));
check('project stores title', saved.title === '橘猫挂件-工程测试', saved.title);

// reload & open
await page.reload({ waitUntil: 'networkidle' });
await settle(1600);
await page.locator('.topbar input[type=file]').setInputFiles(projectPath);
await settle(1300);
check('restored title', (await page.locator('.title-input').inputValue()) === '橘猫挂件-工程测试', await page.locator('.title-input').inputValue());
check('restored edited pattern 598', (await statNth(0)) === '598', await statNth(0));
check('restored palette MARD', (await page.locator('#palette-select').inputValue()) === 'mard-221');
await page.screenshot({ path: `${outDir}23-restored.png` });

// responsive shots
await page.setViewportSize({ width: 1280, height: 800 });
await settle(400);
await page.screenshot({ path: `${outDir}24-1280.png` });
await page.setViewportSize({ width: 1024, height: 900 });
await settle(500);
await page.screenshot({ path: `${outDir}25-1024.png` });
await page.setViewportSize({ width: 390, height: 844 });
await settle(500);
await page.screenshot({ path: `${outDir}26-390.png` });

console.log('\nSUMMARY', results.filter((r) => !r.ok).length, 'failed of', results.length);
console.log('pageerrors:', errors.length);
await browser.close();
