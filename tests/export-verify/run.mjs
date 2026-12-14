// SPDX-License-Identifier: MIT
/**
 * 导出模块浏览器验证脚本（人工/回归用，不参与 vitest）。
 *
 * 用法：node tests/export-verify/run.mjs
 * 前置：依赖已安装（jspdf / jszip / playwright-core / vite），本机有 Chrome 或 Edge。
 * 流程：临时启动 Vite dev server（5199）+ 本地上传服务（5198）→ Playwright 无头 Chrome 打开
 *       tests/export-verify/verify.html → 真实生成 PDF / PNG / SVG / CSV / JSON / BLE / ZIP →
 *       写入 tests/export-verify/out/，并输出 verify-result.json。
 */
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const outDir = path.join(here, 'out');
fs.mkdirSync(outDir, { recursive: true });

const VITE_PORT = 5199;
const UPLOAD_PORT = 5198;
const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
const chromePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!chromePath) {
  console.error('未找到 Chrome / Edge 可执行文件，无法进行浏览器验证。');
  process.exit(2);
}

function log(...args) {
  console.log('[verify]', ...args);
}

/* ---------- 上传服务 ---------- */
const uploaded = [];
const uploadServer = http.createServer((req, res) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': '*',
  };
  if (req.method === 'OPTIONS') {
    res.writeHead(204, headers);
    res.end();
    return;
  }
  if (req.method === 'POST' && req.url?.startsWith('/upload')) {
    const url = new URL(req.url, `http://127.0.0.1:${UPLOAD_PORT}`);
    const name = path.basename(url.searchParams.get('name') || '');
    if (!name || name.includes('..')) {
      res.writeHead(400, headers);
      res.end('bad name');
      return;
    }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      fs.writeFileSync(path.join(outDir, name), buf);
      uploaded.push({ name, bytes: buf.length });
      res.writeHead(200, { ...headers, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ name, bytes: buf.length }));
    });
    return;
  }
  res.writeHead(404, headers);
  res.end('not found');
});

let vite = null;
let browser = null;
let viteLog = '';
/** 若已有 Vite dev server（如 127.0.0.1:5173）在运行，可设 VERIFY_USE_RUNNING=1 复用 */
const USE_RUNNING = process.env.VERIFY_USE_RUNNING === '1';
const RUNNING_BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:5173';

async function waitFor(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`等待 ${url} 超时`);
}

async function main() {
  await new Promise((resolve) => uploadServer.listen(UPLOAD_PORT, '127.0.0.1', resolve));
  log('上传服务已启动：', `http://127.0.0.1:${UPLOAD_PORT}`);

  let pageUrl;
  if (USE_RUNNING) {
    pageUrl = `${RUNNING_BASE}/tests/export-verify/verify.html`;
    await waitFor(pageUrl);
    log('复用已运行的 Vite dev server：', pageUrl);
  } else {
    const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
    /* 专用配置：关闭 HMR / 文件监听，避免其他进程编辑源码导致验证页刷新中断；
       --bypass-lock：允许与已运行的 App dev server（5173）并存 */
    vite = spawn(
      process.execPath,
      [
        viteBin,
        '--config',
        path.join(here, 'vite.verify.config.mjs'),
        '--host',
        '127.0.0.1',
        '--port',
        String(VITE_PORT),
        '--strictPort',
        '--bypass-lock',
      ],
      {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NO_COLOR: '1' },
    });
    vite.stdout?.on('data', (d) => (viteLog += String(d)));
    vite.stderr?.on('data', (d) => (viteLog += String(d)));
    pageUrl = `http://127.0.0.1:${VITE_PORT}/tests/export-verify/verify.html`;
    await waitFor(pageUrl);
    log('Vite dev server 就绪：', pageUrl);
  }

  browser = await chromium.launch({ executablePath: chromePath, headless: true });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') log(`[page ${msg.type()}]`, msg.text());
  });
  page.on('pageerror', (err) => log('[pageerror]', err.message));

  await page.goto(pageUrl, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => typeof window.__verify === 'function', null, { timeout: 30000 });
  const t0 = Date.now();
  const result = await page.evaluate(() => window.__verify());
  const wallMs = Date.now() - t0;
  fs.writeFileSync(
    path.join(outDir, 'verify-result.json'),
    JSON.stringify({ wallMs, ...result }, null, 2),
  );

  log(`验证完成：${result.ok ? 'OK' : 'FAILED'}，耗时 ${wallMs}ms，输出 ${result.outputs.length} 个文件`);
  if (!result.ok) {
    console.error(result.error);
    process.exitCode = 1;
  }
  const table = result.outputs
    .map((o) => `${o.name.padEnd(38)} ${String(o.bytes).padStart(9)} B  ${String(o.ms).padStart(6)} ms  ${o.note ?? ''}`)
    .join('\n');
  console.log(table);
  const checks = result.checks;
  for (const [key, value] of Object.entries(checks)) {
    if (key.startsWith('pdf:')) {
      const v = value;
      console.log(
        `${key} → pages=${v.estimate.pages} (${v.estimate.paper}/${v.estimate.orientation}) pattern=${v.estimate.patternPages} bom=${v.estimate.bomPages} color=${v.estimate.colorStepPages} ${v.bytes}B ${v.ms}ms`,
      );
    }
  }
  if (viteLog && !result.ok) log('vite log:', viteLog.slice(-2000));
}

try {
  await main();
} catch (err) {
  console.error('[verify] 失败：', err);
  process.exitCode = 1;
} finally {
  try {
    await browser?.close();
  } catch {
    /* ignore */
  }
  try {
    vite?.kill();
  } catch {
    /* ignore */
  }
  uploadServer.close();
  log('已上传文件：', uploaded.map((u) => u.name).join(', '));
}
