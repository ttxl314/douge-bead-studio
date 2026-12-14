// SPDX-License-Identifier: MIT
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 豆格 · 拼豆图纸转换器
// 生产构建输出单文件 HTML（vite-plugin-singlefile），可完全离线双击运行。
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  build: {
    target: 'es2022',
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 6000,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
