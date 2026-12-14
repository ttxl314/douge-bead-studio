// SPDX-License-Identifier: MIT
/**
 * 收集运行时依赖与直接开发依赖的许可文本 → licenses/npm/
 *
 * 用法：npm run licenses:collect
 * 说明：读取 package-lock.json 的运行时依赖 + package.json 里的直接 devDependencies；
 * 每个包复制其 LICENSE / COPYING / NOTICE 文件到 licenses/npm/，
 * 没有独立许可文件的包写入 package.json 中的 license 表达式与来源。生成索引 README.md。
 * 仅用于归档第三方许可，不会修改任何依赖。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'licenses', 'npm');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
function readPkg(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
}
function safeName(name) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '__');
}
function licenseFiles(dir) {
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  return names.filter((n) => /^(LICENSE|LICENCE|COPYING|NOTICE)(\.|$)/i.test(n) && fs.statSync(path.join(dir, n)).isFile());
}

/* 依赖来源：package-lock.json（运行时 + 直接 devDependencies） */
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const lockPackages = lock.packages || {};
const dirs = [];
for (const [key, entry] of Object.entries(lockPackages)) {
  if (!key.startsWith('node_modules/')) continue;
  if (entry.dev === true) continue;
  dirs.push(path.join(root, ...key.split('/')));
}
for (const name of Object.keys(pkg.devDependencies || {})) {
  const dir = path.join(root, 'node_modules', ...name.split('/'));
  if (fs.existsSync(path.join(dir, 'package.json'))) dirs.push(dir);
}

const rows = [];
const seen = new Set();
for (const dir of dirs) {
  const meta = readPkg(dir);
  if (!meta?.name) continue;
  const key = `${meta.name}@${meta.version || ''}`;
  if (seen.has(key)) continue;
  seen.add(key);
  const files = licenseFiles(dir);
  const base = `${safeName(meta.name)}@${meta.version || 'unknown'}`;
  const saved = [];
  for (const f of files) {
    const target = `${base}-${safeName(f)}${f.endsWith('.txt') ? '' : '.txt'}`;
    fs.copyFileSync(path.join(dir, f), path.join(outDir, target));
    saved.push(target);
  }
  if (saved.length === 0) {
    const target = `${base}-LICENSE.txt`;
    fs.writeFileSync(
      path.join(outDir, target),
      `Package: ${meta.name}@${meta.version || 'unknown'}\nLicense (package.json): ${meta.license || 'not declared'}\nRepository: ${
        typeof meta.repository === 'string' ? meta.repository : meta.repository?.url || 'unknown'
      }\n\n该包未随 npm 包附带独立 LICENSE 文件；以上为 package.json 声明，完整许可见包仓库。\n`,
      'utf8',
    );
    saved.push(target);
  }
  rows.push({ name: meta.name, version: meta.version || '', license: meta.license || '未声明', files: saved });
}

rows.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
const lines = [
  '# npm 依赖许可文本（自动收集）',
  '',
  '> 由 `npm run licenses:collect` 生成；来源为当前 `node_modules` 中各包自带的 LICENSE/COPYING/NOTICE 文件。',
  '> 本目录只归档许可文本，不改变任何依赖的许可。范围：package-lock.json 中的运行时依赖（`dev !== true`）+ package.json 的直接 devDependencies。',
  '> JSZip 为 MIT / GPL-3.0 双许可；本项目按 **MIT** 使用（见 `jszip` 条目）。',
  '',
  '| 包 | 版本 | 许可（package.json） | 文本文件 |',
  '| --- | --- | --- | --- |',
  ...rows.map((r) => `| ${r.name} | ${r.version} | ${String(r.license).replace(/\|/g, '\\|')} | ${r.files.map((f) => `\`${f}\``).join('、')} |`),
  '',
];
fs.writeFileSync(path.join(outDir, 'README.md'), lines.join('\n'), 'utf8');
console.log(`collected ${rows.length} packages → ${path.relative(root, outDir)}`);
