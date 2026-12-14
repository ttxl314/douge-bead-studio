// SPDX-License-Identifier: MIT
/**
 * 专用 Vite 配置：只服务 tests/export-verify/verify.html 的导出引擎验证。
 * - 关闭 HMR / 文件监听：避免同事/其他进程编辑源码时页面被热更新打断长任务；
 * - 端口 5199 + --bypass-lock：可与 App 的 5173 dev server 并存。
 */
import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');

export default defineConfig({
  root,
  logLevel: 'warn',
  server: {
    host: '127.0.0.1',
    port: 5199,
    strictPort: true,
    hmr: false,
    watch: null,
  },
});
