// SPDX-License-Identifier: MIT
/**
 * 仅用于验证「ExportModal + jsPDF + JSZip + lucide」在生产构建下可正常打包。
 * 产物输出到 tests/export-verify/out-modal-build/（验证后可删除）。
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');

export default defineConfig({
  root,
  base: './',
  plugins: [react()],
  build: {
    outDir: path.join(here, 'out-modal-build'),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: path.join(here, 'modal.html'),
    },
  },
});
