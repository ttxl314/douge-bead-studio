// SPDX-License-Identifier: MIT
import { chromium } from 'playwright-core';
import JSZip from 'jszip';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const delivery = path.join(root, '交付');
const examples = path.join(delivery, '示例导出');
fs.rmSync(delivery, { recursive: true, force: true });
fs.mkdirSync(examples, { recursive: true });
fs.mkdirSync(path.join(delivery, 'licenses'), { recursive: true });
fs.mkdirSync(path.join(delivery, 'screenshots'), { recursive: true });

/* 交付文件 */
fs.copyFileSync(path.join(root, 'dist', 'index.html'), path.join(delivery, '豆格-拼豆图纸转换器.html'));
for (const f of ['使用说明.md', '调研报告.md', 'THIRD_PARTY_NOTICES.md', 'LICENSING.md', 'PUBLISHING.md', 'LICENSE', 'README.md']) {
  fs.copyFileSync(path.join(root, f), path.join(delivery, f));
}
for (const f of fs.readdirSync(path.join(root, 'licenses'))) {
  fs.cpSync(path.join(root, 'licenses', f), path.join(delivery, 'licenses', f), { recursive: true });
}
fs.copyFileSync(path.join(root, '_research', 'LICENSES.md'), path.join(delivery, 'licenses', 'RESEARCH-LICENSES.md'));
for (const f of fs.readdirSync(path.join(root, 'screenshots'))) {
  fs.copyFileSync(path.join(root, 'screenshots', f), path.join(delivery, 'screenshots', f));
}
fs.writeFileSync(
  path.join(delivery, '打开豆格.bat'),
  '@echo off\r\nchcp 65001 >nul\r\nstart "" "%~dp0豆格-拼豆图纸转换器.html"\r\n',
  'utf8',
);
fs.writeFileSync(
  path.join(delivery, '手机访问.bat'),
  [
    '@echo off',
    'chcp 65001 >nul',
    'cd /d "%~dp0"',
    'copy /Y "豆格-拼豆图纸转换器.html" "index.html" >nul',
    'where python >nul 2>nul',
    'if errorlevel 1 (',
    '  echo [豆格] 未找到 Python，请安装 Python 3，或按「手机访问说明.txt」用 npx serve。',
    '  pause',
    '  exit /b 1',
    ')',
    'echo [豆格] 正在启动本地预览服务...',
    'echo 电脑本机：http://localhost:8080/',
    'echo 手机（同一 Wi-Fi）：http://电脑局域网IP:8080/',
    'echo 查 IP：在命令行运行 ipconfig，找 IPv4 地址；首次运行如弹出防火墙提示请允许。',
    'echo 关闭服务：在此窗口按 Ctrl+C。',
    'python -m http.server 8080',
    '',
  ].join('\r\n'),
  'utf8',
);
fs.writeFileSync(
  path.join(delivery, '手机访问说明.txt'),
  `豆格 · 手机 / 平板访问说明
================================

方式 1：直接打开本地文件
1. 把「豆格-拼豆图纸转换器.html」通过数据线、网盘或聊天工具传到手机。
2. Android：在文件管理器里用 Chrome / Edge 打开。
3. iPhone / iPad：存到「文件」后用 Safari 或支持本地 HTML 的浏览器打开；
   若系统限制本地 HTML 运行，请用方式 2。

方式 2：同一 Wi-Fi 局域网访问（推荐）
1. 电脑和手机连接同一个 Wi-Fi。
2. 双击「手机访问.bat」：会自动启动本地服务并提示地址。
   （等价命令：在「交付」文件夹运行 python -m http.server 8080）
3. 在电脑命令行运行 ipconfig，找到 IPv4 地址（如 192.168.1.23）；
   手机浏览器打开 http://192.168.1.23:8080/
4. 首次运行如弹出 Windows 防火墙提示，请允许「专用网络」。
5. 用完在命令窗口按 Ctrl+C 关闭服务。
   （没有 Python 时：先手动复制一份 index.html，再运行 npx serve -l 8080。）

注意
- 服务只监听电脑本机局域网，不会上传到外网；图片仍只在浏览器本地处理。
- 推荐最新版 Chrome / Edge；iOS Safari 尚未完整实测。
- 手机端 HEIC 图片请先在相册中转成 JPG / PNG。
- 下载的 PDF / PNG / ZIP 保存在浏览器或系统「下载」目录。

手机界面说明见「使用说明.md」第 2.1 节。
`,
  'utf8',
);

/* 示例导出（用最终离线单文件生成） */
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu', '--font-render-hinting=none'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
async function settle(ms = 900) {
  await page.waitForTimeout(ms);
  await page.waitForFunction(() => !document.querySelector('.stage-loading'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(200);
}
async function download(btn, name) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 180000 }), btn.click()]);
  const p = path.join(examples, name);
  await dl.saveAs(p);
  await page.waitForTimeout(500);
  return p;
}
async function openExport() {
  await page.locator('.topbar-export').click();
  await page.waitForSelector('.em-dialog');
  await page.waitForTimeout(750);
}
async function closeExport() {
  await page.locator('.em-close').click();
  await page.waitForTimeout(350);
}

await page.goto(pathToFileURL(path.join(delivery, '豆格-拼豆图纸转换器.html')).href, { waitUntil: 'load' });
await settle(1700);

/* 1. 橘猫：默认打印包 */
await openExport();
await download(page.getByRole('button', { name: /生成并下载 PDF/ }), '橘猫头像-打印包.pdf');
// 分色施工图
await page.locator('label.em-switch', { hasText: '分色施工图' }).click();
await page.waitForTimeout(650);
await download(page.getByRole('button', { name: /生成并下载 PDF/ }), '橘猫头像-分色施工图-打印包.pdf');
await page.locator('label.em-switch', { hasText: '分色施工图' }).click();
await page.waitForTimeout(350);
// 标注 PNG
await page.locator('.em-tab', { hasText: '高清 PNG' }).click();
await page.waitForTimeout(500);
await download(page.getByRole('button', { name: /下载 PNG/ }), '橘猫头像-标注图纸.png');
// 硬件 ZIP
await page.locator('.em-tab', { hasText: '硬件与设备' }).click();
await page.waitForTimeout(600);
await download(page.getByRole('button', { name: /下载硬件包 ZIP/ }), '橘猫头像-硬件包.zip');
await closeExport();

/* 2. 落日山海：2.6mm 52 板打印包 */
await page.locator('.sample-card', { hasText: '落日山海' }).click();
await settle(1500);
await openExport();
await page.screenshot({ path: path.join(examples, '..', '..', '_research', 'shots', '50-delivery-sunset-modal.png') });
await download(page.getByRole('button', { name: /生成并下载 PDF/ }), '落日山海-打印包.pdf');
await closeExport();

/* 3. 蓝色弹珠：104 板硬件包 */
await page.locator('.sample-card', { hasText: '蓝色弹珠' }).click();
await settle(1500);
await page.locator('#board-preset').selectOption('2.6-104');
await settle(1700);
await openExport();
await page.locator('.em-tab', { hasText: '硬件与设备' }).click();
await page.waitForTimeout(700);
await download(page.getByRole('button', { name: /下载硬件包 ZIP/ }), '蓝色弹珠-104板-硬件包.zip');
await closeExport();

console.log('page errors:', errs.length, errs.slice(0, 2));
await browser.close();

/* 示例说明 */
fs.writeFileSync(
  path.join(examples, '说明.txt'),
  `豆格 · 示例导出（由交付版离线单文件生成，2026-12-14）

- 橘猫头像-打印包.pdf            默认 A4 竖版、1:1、按板分页：封面 + 图纸 + 备料清单（3 页）
- 橘猫头像-分色施工图-打印包.pdf  在上面基础上追加分色施工图（12 色分 2 页，共 5 页）
- 橘猫头像-标注图纸.png          48 px/格，带行列坐标、色号、图例与 BOM（1543×2094）
- 橘猫头像-硬件包.zip            硬件底图 + pattern.json + coords.csv + bom.csv + manifest.txt + BLE 帧/manifest
- 落日山海-打印包.pdf            2.6mm 52 板、A4 1:1；2.6mm 默认关闭格内色号（可印 200% 读码版）
- 蓝色弹珠-104板-硬件包.zip      104×104 板自动去黑底、硬件底图与坐标、BLE 104×104 居中

说明：
1. 打印 PDF 请选择「实际大小 / 100%」，关闭「适合页面/缩放」，用纸上的 50mm 校准尺复核。
2. 104×104（2.6mm）在 A4/A3 的 1:1 都放不下，打印包会自动按可打印区域分页；一页看全图请用「适应页面」。
3. 硬件包中的 BLE 帧依据公开的 pindouban 协议文档 V1.3.0 示例生成，未经实机验证；个人免费、商用需授权（非开源许可）。
4. 色卡 HEX 为屏幕参考值，不是分光测色；采购请以实物色卡为准。
5. 许可：豆格原创代码/文档为 MIT；示例中的色卡、字体、依赖等沿用各自原许可，详见 ../LICENSING.md 与 ../THIRD_PARTY_NOTICES.md；BLE 相关输出不适用 MIT，商用需 pindouban 授权。
`,
  'utf8',
);

/* 清单 */
function walk(dir, prefix = '') {
  const rows = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) rows.push(...walk(p, `${prefix}${name}/`));
    else rows.push(`${prefix}${name}\t${(st.size / 1024).toFixed(1)} KB`);
  }
  return rows;
}
fs.writeFileSync(path.join(delivery, '交付清单.txt'), walk(delivery).join('\n') + '\n', 'utf8');
console.log(walk(delivery).join('\n'));

/* 同步更新根目录的交付 zip（.gitignore 已排除；用于本地分发 / GitHub Releases，避免旧压缩包残留旧许可与旧文件） */
const zip = new JSZip();
function addDir(dir, prefix = '') {
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) addDir(full, `${prefix}${name}/`);
    else zip.file(`${prefix}${name}`, fs.readFileSync(full));
  }
}
addDir(delivery, '交付/');
const zipBuf = await zip.generateAsync({
  type: 'nodebuffer',
  compression: 'DEFLATE',
  compressionOptions: { level: 6 },
});
fs.writeFileSync(path.join(root, '交付.zip'), zipBuf);
console.log(`\n交付.zip 已更新：${(zipBuf.length / 1048576).toFixed(2)} MB（${Object.keys(zip.files).filter((n) => !zip.files[n].dir).length} 个文件）`);
