// SPDX-License-Identifier: MIT
/**
 * 豆格 · 手机/平板端到端验收
 *
 * 运行：npm run e2e（会先构建，再依次跑桌面 run.mjs 与 mobile.mjs）；也可 node tests/e2e/mobile.mjs。
 * 覆盖：390×844 手机竖屏的主界面、底部导航、四个底部面板、触屏编辑、取色弹窗层级、顶栏菜单、工程保存/打开、
 *      导出中心、PDF 下载；360/430 宽、768 平板、844×390 横屏与 320 小屏的溢出/可用性检查。
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const outDir = path.join(here, 'out');
fs.mkdirSync(outDir, { recursive: true });
const distHtml = path.join(root, 'dist', 'index.html');
if (!fs.existsSync(distHtml)) {
  console.error('未找到 dist/index.html；请先运行 npm run build（或 npm run e2e）。');
  process.exit(2);
}
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));
if (!CHROME) {
  console.error('未找到 Chrome / Edge，无法运行移动端 e2e。');
  process.exit(2);
}

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--disable-gpu', '--font-render-hinting=none'],
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
  acceptDownloads: true,
});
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
  if (/^https?:/i.test(r.url())) netRequests.push(r.url());
});

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
}
async function settle(ms = 800) {
  await page.waitForTimeout(ms);
  await page
    .waitForFunction(() => !document.querySelector('.stage-loading'), null, { timeout: 30000 })
    .catch(() => {});
  await page.waitForTimeout(180);
}
async function stats() {
  // 手机端摘要面板默认不挂载；从画布下方状态条读取颗数/色数/板数。
  const left = await page.locator('.status-left').innerText();
  const right = await page.locator('.status-right').innerText();
  const beads = (right.match(/([\d,]+)\s*颗/) || [])[1]?.replace(/,/g, '') ?? null;
  const colors = (right.match(/(\d+)\s*色/) || [])[1] ?? null;
  const boards = (left.match(/(\d+)\s*块/) || [])[1] ?? null;
  return [beads, colors, boards];
}
async function noOverflow(label) {
  const m = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    bodyW: document.body.scrollWidth,
  }));
  check(`${label}无横向溢出`, m.scrollW <= m.innerW + 1 && m.bodyW <= m.innerW + 1, `${m.scrollW}/${m.bodyW} vs ${m.innerW}`);
}
async function openTab(label) {
  await page.locator('.mobile-dock .dock-item', { hasText: label }).tap();
  await page.waitForSelector('.ms-sheet');
  await page.waitForTimeout(450);
}
async function closeSheetByDone() {
  await page.locator('.ms-done').tap();
  await page.waitForTimeout(450);
}
async function sheetTitle() {
  return (await page.locator('.ms-head h2').innerText()).trim();
}
async function tapCanvasCell(row, col, W = 29, H = 29) {
  const b = await page.locator('.pattern-canvas').boundingBox();
  await page.touchscreen.tap(b.x + ((col + 0.5) / W) * b.width, b.y + ((row + 0.5) / H) * b.height);
}

/* ====================================================================== */
/* 1. 手机首屏                                                             */
/* ====================================================================== */
await page.goto(pathToFileURL(distHtml).href, { waitUntil: 'load' });
await settle(1800);
check('手机端离线加载', page.url().startsWith('file://'));
await noOverflow('首屏');
const dockCount = await page.locator('.mobile-dock .dock-item').count();
check('底部导航 5 项（图片/板型/色号/清单/导出）', dockCount === 5, `count=${dockCount}`);
check('桌面左右栏不渲染', (await page.locator('.left-panel').count()) === 0 && (await page.locator('.right-panel').count()) === 0);
check('顶栏更多按钮可见', await page.locator('.topbar-more').isVisible());
check('顶栏导出按钮可见', await page.locator('.topbar-export').isVisible());
await page.screenshot({ path: path.join(outDir, 'mobile-01-home.png') });

const layout0 = await page.evaluate(() => {
  const r = (s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height };
  };
  const canvas = document.querySelector('.pattern-canvas');
  return {
    dock: r('.mobile-dock'),
    canvas: r('.pattern-canvas'),
    viewport: r('.stage-viewport'),
    toolbar: r('.canvas-tools'),
    scroll: { w: document.querySelector('.canvas-scroll')?.clientWidth, h: document.querySelector('.canvas-scroll')?.clientHeight },
    touchAction: canvas ? getComputedStyle(canvas).touchAction : null,
  };
});
check('底部导航贴底且占满宽度', Math.abs(layout0.dock.bottom - 844) < 1.5 && layout0.dock.width === 390);
check('画布位于视口内、未被工具栏遮挡', layout0.canvas.bottom <= layout0.toolbar.top + 1 && layout0.canvas.right <= 390);
check('浏览模式触屏允许平移', layout0.touchAction === 'pan-x pan-y', String(layout0.touchAction));
check('首屏状态为 538/12/1', JSON.stringify(await stats()) === JSON.stringify(['538', '12', '1']));

/* ====================================================================== */
/* 2. 底部面板：图片 / 板型 / 色号 / 清单                                  */
/* ====================================================================== */
await openTab('图片');
check('图片面板标题', (await sheetTitle()) === '图片与构图');
const sheetRect = await page.locator('.ms-sheet').boundingBox();
check('底部面板不超出屏幕', sheetRect.x >= 0 && sheetRect.x + sheetRect.width <= 390.5 && sheetRect.height <= 844);
await page.screenshot({ path: path.join(outDir, 'mobile-02-image-sheet.png') });
await page.locator('.sample-card', { hasText: '像素郁金香' }).tap();
await settle(1500);
check('选示例后面板自动收起', (await page.locator('.ms-sheet').count()) === 0);
check('示例切换为像素郁金香', (await page.title()).includes('像素郁金香') && Number((await stats())[0]) > 0, (await page.title()) + ' / ' + (await stats()).join('/'));
await openTab('图片');
await page.locator('.sample-card', { hasText: '橘猫头像' }).tap();
await settle(1500);

await openTab('板型');
check('板型面板标题', (await sheetTitle()) === '拼豆板与尺寸');
await page.locator('.segmented button', { hasText: '自由尺寸' }).tap();
await page.waitForTimeout(300);
await page.locator('.free-grid input').nth(0).fill('40');
await page.locator('.free-grid input').nth(1).fill('40');
await page.waitForTimeout(900);
await closeSheetByDone();
check('手机端自由 40×40 → 4 块板', (await stats())[2] === '4', (await stats()).join('/'));
await openTab('板型');
await page.locator('.segmented button', { hasText: '单板适配' }).tap();
await page.waitForTimeout(900);
await closeSheetByDone();
check('手机端回到单板 538', (await stats())[0] === '538' && (await stats())[2] === '1', (await stats()).join('/'));

await openTab('色号');
check('色号面板标题', (await sheetTitle()) === '色号库与配色');
await page.locator('#palette-select').selectOption('hama');
await page.waitForTimeout(1200);
await closeSheetByDone();
await openTab('清单');
const metaText = (await page.locator('.summary-meta').innerText()).replace(/\s+/g, ' ');
check('手机端切换色卡为 Hama', metaText.includes('Hama'), metaText);
await closeSheetByDone();
await openTab('色号');
await page.locator('#palette-select').selectOption('mard-221');
await page.waitForTimeout(1200);
// 取色弹窗在面板之上：Esc 只关取色，不关面板
await page.locator('.enabled-row .btn').tap();
await page.waitForSelector('.cp-modal');
check('取色弹窗在色号面板上层打开', (await page.locator('.cp-modal').count()) === 1 && (await page.locator('.ms-sheet').count()) === 1);
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
check('Esc 只关闭取色弹窗，保留面板', (await page.locator('.cp-modal').count()) === 0 && (await page.locator('.ms-sheet').count()) === 1);
await page.keyboard.press('Escape');
await page.waitForTimeout(450);
check('再按 Esc 关闭面板', (await page.locator('.ms-sheet').count()) === 0);

await openTab('清单');
check('清单面板标题', (await sheetTitle()) === '图纸摘要与备料');
await page.screenshot({ path: path.join(outDir, 'mobile-03-bom-sheet.png') });
await page.locator('.bom-head-actions .chip-btn', { hasText: '备料' }).tap();
await page.waitForTimeout(250);
await page.locator('.bom-row').first().locator('.prep-input-wrap input').fill('100');
await page.waitForTimeout(450);
const prepTxt = (await page.locator('.prep-summary').innerText()).replace(/\s+/g, ' ');
check('手机端备料缺口 438', prepTxt.includes('还差') && prepTxt.includes('438'), prepTxt);
await page.locator('.bom-row').first().locator('.prep-input-wrap input').fill('');
await page.locator('.bom-head-actions .chip-btn', { hasText: '备料' }).tap();
await page.waitForTimeout(300);
await closeSheetByDone();

/* ====================================================================== */
/* 3. 触屏编辑                                                             */
/* ====================================================================== */
await page.locator('.canvas-tools .tool-btn', { hasText: '填充' }).tap();
await page.waitForTimeout(250);
const taFill = await page.locator('.pattern-canvas').evaluate((el) => getComputedStyle(el).touchAction);
check('绘制模式禁用浏览器滚动', taFill === 'none', taFill);
await tapCanvasCell(0, 0);
await settle(600);
check('触屏填充空白区 → 598 颗', (await stats())[0] === '598', (await stats()).join('/'));
await page.locator('.canvas-tools .icon-only').first().tap();
await page.waitForTimeout(400);
check('触屏撤销 → 538 颗', (await stats())[0] === '538', (await stats()).join('/'));
await page.locator('.canvas-tools .tool-btn', { hasText: '浏览' }).tap();
await page.waitForTimeout(250);
const taBrowse = await page.locator('.pattern-canvas').evaluate((el) => getComputedStyle(el).touchAction);
check('切回浏览恢复平移', taBrowse === 'pan-x pan-y', taBrowse);

/* 放大后单指平移：用 CDP 触摸事件验证 canvas-scroll 真的可滚动 */
await page.locator('.zoom-group button').last().tap();
await page.locator('.zoom-group button').last().tap();
await page.waitForTimeout(500);
const overflowBefore = await page.locator('.canvas-scroll').evaluate((el) => ({
  sw: el.scrollWidth,
  cw: el.clientWidth,
  sh: el.scrollHeight,
  ch: el.clientHeight,
  sl: el.scrollLeft,
  st: el.scrollTop,
}));
const canScroll = overflowBefore.sw > overflowBefore.cw + 4 || overflowBefore.sh > overflowBefore.ch + 4;
if (canScroll) {
  const client = await context.newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 230, y: 420, id: 1 }],
  });
  for (let i = 1; i <= 6; i++) {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 230 - i * 16, y: 420 - i * 16, id: 1 }],
    });
    await page.waitForTimeout(40);
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(600);
  const overflowAfter = await page.locator('.canvas-scroll').evaluate((el) => ({ sl: el.scrollLeft, st: el.scrollTop }));
  check(
    '放大后浏览模式单指拖动可平移画布',
    overflowAfter.sl > 8 || overflowAfter.st > 8,
    `scroll ${overflowAfter.sl},${overflowAfter.st} (content ${overflowBefore.sw}×${overflowBefore.sh} in ${overflowBefore.cw}×${overflowBefore.ch})`,
  );
} else {
  check('放大后浏览模式单指拖动可平移画布', false, '画布放大后仍未溢出，无法验证平移');
}
// 复位缩放
for (let i = 0; i < 4; i++) {
  await page.locator('.zoom-group .zoom-value').tap().catch(() => {});
}
await page.waitForTimeout(300);

/* ====================================================================== */
/* 4. 顶栏菜单：使用指南、保存/打开工程                                     */
/* ====================================================================== */
await page.locator('.topbar-more').tap();
await page.waitForSelector('.tm-sheet');
check('顶栏菜单打开', (await page.locator('.tm-item').count()) === 5);
await page.screenshot({ path: path.join(outDir, 'mobile-04-menu.png') });
await page.locator('.tm-item', { hasText: '使用指南' }).tap();
await page.waitForSelector('.info-modal');
await page.waitForTimeout(500);
check('使用指南含手机使用说明', (await page.locator('.info-modal').innerText()).includes('手机 / 平板怎么用'));
await page.screenshot({ path: path.join(outDir, 'mobile-05-help.png') });
await page.locator('.info-modal .modal-close').tap();
await page.waitForTimeout(500);

// 保存工程
await page.locator('.topbar-more').tap();
await page.waitForSelector('.tm-sheet');
const [dl] = await Promise.all([
  page.waitForEvent('download', { timeout: 30000 }),
  page.locator('.tm-item', { hasText: '保存工程' }).tap(),
]);
const projectPath = path.join(outDir, 'mobile-project.douge.json');
await dl.saveAs(projectPath);
await page.waitForTimeout(500);
const project = JSON.parse(fs.readFileSync(projectPath, 'utf8'));
check('手机端保存工程有效', project.app === 'douge' && project.pattern.cells.length === 841);

// 手改 → 用菜单打开工程恢复
await page.locator('.canvas-tools .tool-btn', { hasText: '填充' }).tap();
await tapCanvasCell(0, 0);
await settle(600);
check('手改后 598', (await stats())[0] === '598');
await page.locator('.canvas-tools .tool-btn', { hasText: '浏览' }).tap();
await page.locator('.topbar-more').tap();
await page.waitForSelector('.tm-sheet');
const [fc] = await Promise.all([
  page.waitForEvent('filechooser', { timeout: 15000 }),
  page.locator('.tm-item', { hasText: '打开工程' }).tap(),
]);
await fc.setFiles(projectPath);
await settle(1600);
check('手机端菜单打开工程恢复 538', (await stats())[0] === '538' && (await page.locator('.ms-sheet').count()) === 0, (await stats()).join('/'));

/* ====================================================================== */
/* 5. 导出：清单面板内入口 + 底部导航导出                                  */
/* ====================================================================== */
await openTab('清单');
const exportBtn = page.locator('.ms-body .export-card .btn-primary');
await exportBtn.scrollIntoViewIfNeeded();
await exportBtn.tap();
await page.waitForSelector('.em-dialog');
await page.waitForTimeout(700);
check('清单面板内导出入口打开导出中心并收起面板', (await page.locator('.ms-sheet').count()) === 0 && (await page.locator('.em-dialog').count()) === 1);
const emBox = await page.locator('.em-dialog').boundingBox();
check('手机端导出中心不超出屏幕', emBox.x >= -1 && emBox.x + emBox.width <= 391 && emBox.y >= -1 && emBox.y + emBox.height <= 845, JSON.stringify({ x: Math.round(emBox.x), y: Math.round(emBox.y), w: Math.round(emBox.width), h: Math.round(emBox.height) }));
await page.screenshot({ path: path.join(outDir, 'mobile-06-export.png') });
const [pdfDl] = await Promise.all([
  page.waitForEvent('download', { timeout: 180000 }),
  page.getByRole('button', { name: /生成并下载 PDF/ }).tap(),
]);
const pdfPath = path.join(outDir, 'mobile-print.pdf');
await pdfDl.saveAs(pdfPath);
const pdfTxt = fs.readFileSync(pdfPath).toString('latin1');
check('手机端下载 PDF 3 页', fs.statSync(pdfPath).size > 20000 && (pdfTxt.match(/\/Type\s*\/Page\b/g) || []).length === 3, `${Math.round(fs.statSync(pdfPath).size / 1024)}KB`);
await page.locator('.em-close').tap();
await page.waitForTimeout(500);

await page.locator('.mobile-dock .dock-export').tap();
await page.waitForSelector('.em-dialog');
await page.waitForTimeout(400);
check('底部导航「导出」打开导出中心', (await page.locator('.em-dialog').count()) === 1);
await page.locator('.em-close').tap();
await page.waitForTimeout(400);

/* ====================================================================== */
/* 6. 多尺寸：360 / 430 / 768 平板 / 320 小屏 / 844×390 横屏                */
/* ====================================================================== */
for (const [w, h, name] of [
  [360, 800, '360'],
  [430, 932, '430'],
  [768, 1024, '768-tablet'],
]) {
  await page.setViewportSize({ width: w, height: h });
  await settle(700);
  await noOverflow(`${name} `);
  const m = await page.evaluate(() => {
    const dock = document.querySelector('.mobile-dock')?.getBoundingClientRect();
    const canvas = document.querySelector('.pattern-canvas')?.getBoundingClientRect();
    const more = document.querySelector('.topbar-more')?.getBoundingClientRect();
    const exp = document.querySelector('.topbar-export')?.getBoundingClientRect();
    return {
      dockBottom: dock?.bottom ?? 0,
      canvasW: canvas?.width ?? 0,
      moreRight: more?.right ?? 0,
      expRight: exp?.right ?? 0,
      innerW: window.innerWidth,
    };
  });
  check(`${name} 底部导航与顶栏不溢出`, Math.abs(m.dockBottom - h) < 2 && m.moreRight <= w && m.expRight <= w && m.canvasW > 100, JSON.stringify(m));
  await page.screenshot({ path: path.join(outDir, `mobile-07-${name}.png`) });
}
// 小屏 320
await page.setViewportSize({ width: 320, height: 640 });
await settle(700);
await noOverflow('320 ');
const m320 = await page.evaluate(() => {
  const exp = document.querySelector('.topbar-export')?.getBoundingClientRect();
  const more = document.querySelector('.topbar-more')?.getBoundingClientRect();
  const dock = document.querySelector('.mobile-dock')?.getBoundingClientRect();
  return { expRight: exp?.right ?? 0, moreRight: more?.right ?? 0, dockBottom: dock?.bottom ?? 0, innerW: innerWidth };
});
check('320 小屏顶栏与底部导航可见', m320.moreRight <= 320 && m320.expRight <= 320 && Math.abs(m320.dockBottom - 640) < 2, JSON.stringify(m320));
await page.screenshot({ path: path.join(outDir, 'mobile-08-320.png') });

// 横屏 844×390
await page.setViewportSize({ width: 844, height: 390 });
await settle(700);
await noOverflow('横屏 ');
const land = await page.evaluate(() => {
  const stage = document.querySelector('.stage')?.getBoundingClientRect();
  const dock = document.querySelector('.mobile-dock')?.getBoundingClientRect();
  return { stageH: stage?.height ?? 0, scrollH: document.documentElement.scrollHeight, innerH: innerHeight, dockTop: dock?.top ?? 0 };
});
check('横屏页面可滚动且图纸区域足够高', land.scrollH > land.innerH && land.stageH >= 420, JSON.stringify(land));
await page.screenshot({ path: path.join(outDir, 'mobile-09-landscape.png') });
await page.evaluate(() => window.scrollTo(0, 120));
await page.waitForTimeout(350);
await page.screenshot({ path: path.join(outDir, 'mobile-10-landscape-scrolled.png') });

/* ====================================================================== */
/* 7. 收尾                                                                 */
/* ====================================================================== */
check('全程无 console/page 错误', errors.length === 0, errors.slice(0, 2).join(' | '));
check('全程无外部网络请求', netRequests.length === 0, netRequests.slice(0, 3).join(', '));

const failed = results.filter((r) => !r.ok);
console.log(`\nMOBILE E2E SUMMARY: ${results.length - failed.length}/${results.length} passed, ${failed.length} failed`);
if (failed.length) console.log('FAILED:', failed.map((f) => f.name).join('; '));
await browser.close();
process.exit(failed.length ? 1 : 0);
