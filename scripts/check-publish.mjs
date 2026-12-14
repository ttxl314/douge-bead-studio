// SPDX-License-Identifier: MIT
/**
 * 开源发布前脱敏检查。
 *
 * 用法：
 *   npm run check:publish
 *   PUBLISH_DENYLIST="旧名字,旧邮箱,机器名" npm run check:publish
 *   # 也可以在本机放一个 .publish-denylist（已 gitignore）：每行一个词，用 # 注释
 *
 * 检查内容：
 * - 版权人/作者与 GitHub handle（默认 ttxl314）是否一致；
 * - 个人姓名/邮箱、机器名、用户目录路径、非 Program Files 的 Windows 绝对路径；
 * - 常见密钥/令牌/私钥特征；
 * - 系统文件（Thumbs.db、desktop.ini、.DS_Store、.env、.npmrc 等）是否出现在可发布目录；
 * - .gitignore 是否覆盖需要排除的产物与系统文件。
 *
 * 说明：不检查 node_modules/、dist/、测试输出、原始调研克隆与第三方 license 文本（其中的上游作者邮箱属正常署名）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const handle = process.env.PUBLISH_GITHUB_HANDLE || 'ttxl314';
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git']);
const SKIP_PREFIX = [
  'tests/e2e/out/',
  'tests/export-verify/out/',
  '_research/craft-color-codes/',
  '_research/e2e-out/',
  '_research/shots/',
  '_research/mobile-shots/',
  '_research/formats/',
  '_research/fonts/',
  'licenses/npm/',
  '交付/示例导出/',
];
const BINARY_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.woff2', '.ttf', '.pdf', '.zip', '.bin', '.tgz', '.ico',
]);
const SYSTEM_FILES = [
  /^Thumbs\.db$/i,
  /^desktop\.ini$/i,
  /^\.DS_Store$/,
  /^\.env(\.|$)/i,
  /^\.npmrc$/i,
  /^\.publish-denylist$/,
  /^~\$/,
  /\.(pem|key|pfx|crt|log|tmp)$/i,
];
// 说明“检查哪些模式”的文档与检查器自身：不参与通用模式扫描，但仍参与脱敏词扫描。
const SELF_DOCS = new Set(['PUBLISHING.md', '交付/PUBLISHING.md', 'scripts/check-publish.mjs']);

function toPosix(p) {
  return p.split(path.sep).join('/');
}
function skipped(rel) {
  return SKIP_PREFIX.some((p) => rel.startsWith(p));
}
function readDenylist() {
  const list = [];
  if (fs.existsSync(path.join(root, '.publish-denylist'))) {
    for (const line of fs.readFileSync(path.join(root, '.publish-denylist'), 'utf8').split(/\r?\n/)) {
      const v = line.trim();
      if (v && !v.startsWith('#')) list.push(v);
    }
  }
  for (const v of (process.env.PUBLISH_DENYLIST || '').split(',')) {
    if (v.trim()) list.push(v.trim());
  }
  return [...new Set(list)];
}

const denylist = readDenylist();
const issues = [];
const warnings = [];
let scanned = 0;
const files = [];
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    const rel = toPosix(path.relative(root, full));
    if (skipped(rel) || rel === '交付.zip') continue;
    if (ent.isDirectory()) walk(full);
    else files.push({ full, rel });
  }
}
walk(root);

/* 1. 版权人 / package.json author */
const licensePath = path.join(root, 'LICENSE');
if (!fs.existsSync(licensePath)) issues.push('缺少 LICENSE 文件');
else if (!fs.readFileSync(licensePath, 'utf8').includes(`Copyright (c) 2026 ${handle}`)) {
  issues.push(`LICENSE 中的版权人与 GitHub handle "${handle}" 不一致`);
}
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  if (pkg.author !== handle) issues.push(`package.json author 应为 "${handle}"，当前为 "${pkg.author || '未设置'}"`);
} catch {
  issues.push('package.json 读取失败');
}

/* 2. 扫描文本 */
const checks = [
  { name: '用户目录路径', re: /C:[\\/]+Users[\\/]+|\/Users\/[A-Za-z]|\/home\/[A-Za-z]|AppData[\\/]/i },
  { name: '机器名', re: /\b(?:DESKTOP|LAPTOP)-[A-Z0-9]{4,}\b/ },
  { name: '非 Program Files 绝对路径', re: /\b[C-D]:[\\/]+(?!Program Files)/i },
  { name: '邮箱地址', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/ },
  { name: '疑似密钥/私钥', re: /ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY/ },
];
for (const { full, rel } of files) {
  const name = path.basename(full);
  for (const rx of SYSTEM_FILES) {
    if (rx.test(name)) issues.push(`系统文件/敏感文件在可发布目录：${rel}`);
  }
  if (BINARY_EXT.has(path.extname(full).toLowerCase())) continue;
  let text;
  try {
    text = fs.readFileSync(full, 'utf8');
  } catch {
    continue;
  }
  scanned++;
  for (const { name: label, re } of checks) {
    if (SELF_DOCS.has(rel)) continue;
    // `_research` 的一次性脚本使用 Windows 浏览器默认安装路径（Program Files），属通用路径而非个人信息。
    if (label === '非 Program Files 绝对路径' && rel.startsWith('_research/')) continue;
    // 第三方许可/引用资料/files 清单里出现上游作者邮箱或 @版本号 属正常；只检查我们自己的代码与文档。
    if (
      label === '邮箱地址' &&
      (rel.startsWith('licenses/') ||
        rel.startsWith('交付/licenses/') ||
        rel.startsWith('_research/palettes/') ||
        rel === '交付/交付清单.txt')
    ) {
      continue;
    }
    re.lastIndex = 0;
    const m = re.exec(text);
    if (m) {
      const line = text.slice(0, m.index).split(/\r?\n/).length;
      const snippet = text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 50).replace(/\s+/g, ' ');
      issues.push(`${label}：${rel}:${line} — ${snippet}`);
    }
  }
  for (const term of denylist) {
    const idx = text.toLowerCase().indexOf(term.toLowerCase());
    if (idx >= 0) {
      const line = text.slice(0, idx).split(/\r?\n/).length;
      issues.push(`脱敏词 "${term}"：${rel}:${line}`);
    }
  }
}

/* 3. .gitignore 覆盖检查 */
const gi = fs.existsSync(path.join(root, '.gitignore')) ? fs.readFileSync(path.join(root, '.gitignore'), 'utf8') : '';
for (const need of [
  'node_modules/',
  'dist/',
  'tests/e2e/out/',
  'tests/export-verify/out/',
  '_research/craft-color-codes/',
  '_research/shots/',
  '交付.zip',
  '.publish-denylist',
  '.env',
  'Thumbs.db',
  'desktop.ini',
  '.DS_Store',
  '*.pem',
  '*.key',
]) {
  if (!gi.includes(need)) warnings.push(`.gitignore 建议包含：${need}`);
}
if (fs.existsSync(path.join(root, '交付.zip')) && !gi.includes('交付.zip')) {
  warnings.push('交付.zip 存在但未在 .gitignore 中');
}

/* 4. 提示 */
if (denylist.length === 0) {
  warnings.push('未提供本地脱敏词（PUBLISH_DENYLIST 或 .publish-denylist）；建议把真实姓名/邮箱/机器名加入其中后重跑');
}
if (fs.existsSync(path.join(root, '交付.zip'))) {
  warnings.push('交付.zip 是本地打包产物（已 gitignore）；请确认它由最新交付目录生成，并通过 Releases 而非 git 分发');
}

console.log(`check-publish: 扫描 ${files.length} 个文件（其中文本 ${scanned} 个），版权人 ${handle}。`);
if (warnings.length) {
  console.log(`\n提示（${warnings.length}）：`);
  for (const w of warnings) console.log('  - ' + w);
}
if (issues.length) {
  console.log(`\n发现 ${issues.length} 个问题：`);
  for (const i of issues) console.log('  - ' + i);
  process.exit(1);
}
console.log('\n未发现个人路径/邮箱/机器名/密钥/系统文件；版权人与 .gitignore 检查通过。');
