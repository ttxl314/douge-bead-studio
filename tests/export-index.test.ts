// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import * as api from '../src/lib/export';
import { ctxFit29 } from './export-fixtures';

describe('导出模块统一出口（src/lib/export/index.ts）', () => {
  it('关键 API 均可从 barrel 导入且为函数', () => {
    const names = [
      'buildExportContext',
      'exportSlug',
      'exportFileNames',
      'planPngOutput',
      'renderPatternPng',
      'renderPatternSvg',
      'describeSvg',
      'buildBomCsv',
      'buildCoordsCsv',
      'buildHardwareJson',
      'stringifyHardwareJson',
      'buildBlePackage',
      'checkBleFit',
      'parseBlePackets',
      'splitBleBin',
      'buildHardwareZip',
      'buildHardwareManifestText',
      'hardwareZipFileList',
      'estimatePdf',
      'planPdf',
      'buildPdf',
      'pdfGeomFor',
      'pdfMmToPx',
      'normalizePngOptions',
      'normalizeSvgOptions',
      'normalizePdfOptions',
      'buildBomData',
      'coordsChecksum',
    ] as const;
    for (const n of names) {
      expect(typeof (api as Record<string, unknown>)[n], n).toBe('function');
    }
  });

  it('barrel 常量与类型值一致：默认选项/上限/协议版本', () => {
    expect(api.DEFAULT_PDF_OPTIONS.paper).toBe('a4');
    expect(api.DEFAULT_PNG_OPTIONS.cellPx).toBe(48);
    expect(api.DEFAULT_HARDWARE_PNG_OPTIONS.cellPx).toBe(24);
    expect(api.PNG_MAX_SIDE).toBe(16000);
    expect(api.PDF_MAX_PAGES).toBe(200);
    expect(api.BLE_PROTOCOL_VERSION).toBe('1.3.0');
    expect(api.BLE_WARNING).toContain('未经实机验证');
    expect(api.BLE_WARNING).not.toContain('开源协议');
  });

  it('barrel 可直接跑通一次 estimatePdf + 文件名 + BOM', () => {
    const ctx = ctxFit29();
    const est = api.estimatePdf(ctx, api.DEFAULT_PDF_OPTIONS);
    expect(est.pages).toBe(3);
    expect(api.exportFileNames(ctx).printPdf).toBe('落日山丘-print.pdf');
    expect(api.buildBomCsv(ctx).startsWith('\uFEFF色号,名称,HEX,颗数,占比')).toBe(true);
  });
});
