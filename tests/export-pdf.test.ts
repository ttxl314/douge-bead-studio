// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PDF_OPTIONS,
  PDF_MAX_PAGES,
  PDF_WARN_PAGES,
  buildPdf,
  estimatePdf,
  normalizePdfOptions,
  pdfGeomFor,
  pdfMmToPx,
  pdfPxToMm,
  planPdf,
  type PdfOptions,
} from '../src/lib/export/pdf';
import { getPatternStats } from '../src/lib/pattern';
import type { BoardPreset, Palette, PaletteColor, Pattern } from '../src/types';
import {
  BOARD_29,
  EMPTY_PATTERN,
  MOCK_COLORS,
  MOCK_PALETTE,
  ctx104,
  ctx52,
  ctx80,
  ctxFit29,
  ctxFree40,
  ctxMulti2,
  cyclingPattern,
  makeCtx,
  patternFromRows,
} from './export-fixtures';

const OPTS = (over: Partial<PdfOptions> = {}): PdfOptions => ({ ...DEFAULT_PDF_OPTIONS, ...over });

function bigPalette(n: number, prefix = 'X'): Palette {
  const colors: PaletteColor[] = [];
  for (let i = 0; i < n; i++) {
    const hexNum = (0x101010 + i * 70001) % 0x1000000;
    const hex = `#${hexNum.toString(16).padStart(6, '0').toUpperCase()}`;
    const r = Number.parseInt(hex.slice(1, 3), 16);
    const g = Number.parseInt(hex.slice(3, 5), 16);
    const b = Number.parseInt(hex.slice(5, 7), 16);
    colors.push({ code: `${prefix}${i + 1}`, name: `色${i + 1}`, hex, rgb: [r, g, b], group: 'X' });
  }
  return {
    ...MOCK_PALETTE,
    id: `mock-big-${n}`,
    name: `大数据色卡 ${n} 色`,
    shortName: `Big${n}`,
    count: n,
    matchableCount: n,
    colors,
  };
}

function patternWithColors(width: number, height: number, palette: Palette): Pattern {
  return cyclingPattern(
    width,
    height,
    palette.colors.map((c) => c.code),
    palette.id,
  );
}

describe('PDF 版心几何与单位换算', () => {
  it('300 DPI 换算：1mm = 11.811px，50mm 校准尺 = 590.55px', () => {
    expect(pdfMmToPx(25.4)).toBeCloseTo(300, 6);
    expect(pdfMmToPx(50)).toBeCloseTo(590.551, 2);
    expect(pdfPxToMm(pdfMmToPx(210))).toBeCloseTo(210, 6);
  });

  it('A4/A3 竖横版心：A4P 186×245、A4L 273×158、A3P 273×368、A3L 396×245', () => {
    expect(pdfGeomFor('a4', 'portrait').body).toMatchObject({ x: 12, y: 24, width: 186, height: 245 });
    expect(pdfGeomFor('a4', 'portrait').grid).toMatchObject({ x: 20, y: 30.5, width: 176.5, height: 237 });
    expect(pdfGeomFor('a4', 'landscape').body).toMatchObject({ width: 273, height: 158 });
    expect(pdfGeomFor('a4', 'landscape').grid).toMatchObject({ width: 263.5, height: 150 });
    expect(pdfGeomFor('a3', 'portrait').body).toMatchObject({ width: 273, height: 368 });
    expect(pdfGeomFor('a3', 'portrait').grid).toMatchObject({ width: 263.5, height: 360 });
    expect(pdfGeomFor('a3', 'landscape').body).toMatchObject({ width: 396, height: 245 });
    expect(pdfGeomFor('a3', 'landscape').grid).toMatchObject({ width: 386.5, height: 237 });
    expect(pdfGeomFor('a4', 'portrait').footerY).toBe(271);
    expect(pdfGeomFor('a4', 'portrait').footerH).toBe(14);
  });

  it('选项归一化与默认值', () => {
    expect(DEFAULT_PDF_OPTIONS).toMatchObject({
      paper: 'a4',
      orientation: 'auto',
      scaleMode: 'actual',
      enlarge: 1,
      boardPaging: true,
      showCodes: true,
      showCoordinates: true,
      includeCover: true,
      includeBom: true,
      includeColorSteps: false,
      colorStepGroupSize: 6,
      includeSource: true,
    });
    expect(normalizePdfOptions({ enlarge: 9 as unknown as 1 }).enlarge).toBe(1);
    expect(normalizePdfOptions({ enlarge: 1.5 }).enlarge).toBe(1.5);
    expect(normalizePdfOptions({ colorStepGroupSize: 999 }).colorStepGroupSize).toBe(24);
    expect(normalizePdfOptions({ colorStepGroupSize: 0 }).colorStepGroupSize).toBe(1);
    expect(normalizePdfOptions({ paper: 'b5' as unknown as 'a4' }).paper).toBe('a4');
  });
});

describe('estimatePdf：29×29 5mm 单板（25×19，偏移 2,5）', () => {
  it('默认 A4 自动 / 1:1 / 按板分页：封面 1 + 图纸 1 + BOM 1 = 3 页，竖版', () => {
    const ctx = ctxFit29();
    const est = estimatePdf(ctx, OPTS());
    expect(est).toEqual({
      pages: 3,
      coverPages: 1,
      bomPages: 1,
      patternPages: 1,
      colorStepPages: 0,
      paper: 'a4',
      orientation: 'portrait',
      warnings: [],
    });
    const plan = planPdf(ctx, OPTS());
    expect(plan.totalPages).toBe(3);
    expect(plan.cover).toEqual({ enabled: true, pageNo: 1 });
    const p = plan.pattern.pages[0];
    expect(p).toMatchObject({
      pageNo: 2,
      index: 0,
      layout: 'board',
      fit: false,
      cellMm: 5,
      badge: '板 A1',
      tileLabel: '板 A1',
      boardLabels: ['A1'],
      rowFrom: 1,
      rowTo: 29,
      colFrom: 1,
      colTo: 29,
      neighbors: {},
      hasCutEdge: false,
      emptyBoard: false,
    });
    expect(p.tile).toEqual({ x: 0, y: 0, width: 29, height: 29 });
    expect(p.patternCoverage).toEqual({ colFrom: 3, colTo: 27, rowFrom: 6, rowTo: 24 });
    expect(plan.bomPlan).toMatchObject({ enabled: true, pages: 1, pageNos: [3], cols: 2, rowsPerPage: 33 });
    expect(plan.bomPlan.pageNos).toEqual([3]);
    expect(plan.colorSteps).toMatchObject({ enabled: false, pages: 0, groups: [] });
    expect(plan.pageWpx).toBe(2480);
    expect(plan.pageHpx).toBe(3508);
  });

  it('estimate 与 plan 页数完全一致，页码连续从 1 到 N', () => {
    const ctx = ctxFit29();
    const opts = OPTS({ includeColorSteps: true, colorStepGroupSize: 6 });
    const plan = planPdf(ctx, opts);
    const est = estimatePdf(ctx, opts);
    expect(est.pages).toBe(plan.totalPages);
    expect(est.patternPages).toBe(plan.pattern.pages.length);
    expect(est.bomPages).toBe(plan.bomPlan.pages);
    expect(est.colorStepPages).toBe(plan.colorSteps.pages);
    expect(est.coverPages).toBe(plan.cover.enabled ? 1 : 0);
    expect(est.orientation).toBe(plan.orientation);
    const pageNos = [
      ...(plan.cover.enabled ? [1] : []),
      ...plan.pattern.pages.map((p) => p.pageNo),
      ...plan.bomPlan.pageNos,
      ...plan.colorSteps.groups.map((g) => g.pageNo),
    ];
    expect(pageNos).toEqual(Array.from({ length: plan.totalPages }, (_, i) => i + 1));
  });

  it('分色施工图：11 色 / 每组 6 色 → 2 页；按用量降序分组、页头含色号与颗数', () => {
    const ctx = ctxFit29();
    const opts = OPTS({ includeColorSteps: true, colorStepGroupSize: 6 });
    const plan = planPdf(ctx, opts);
    const stats = getPatternStats(ctx.pattern, ctx.palette);
    expect(plan.colorSteps.pages).toBe(2);
    expect(plan.totalPages).toBe(1 + 1 + 1 + 2);
    const [g1, g2] = plan.colorSteps.groups;
    expect(g1.pageNo).toBe(4);
    expect(g2.pageNo).toBe(5);
    expect(g1.colors).toHaveLength(6);
    expect(g2.colors).toHaveLength(stats.colorCount - 6);
    expect(g1.colors.map((c) => c.color.code)).toEqual(
      stats.usedColors.slice(0, 6).map((c) => c.color.code),
    );
    expect(g1.count).toBe(g1.colors.reduce((s, c) => s + c.count, 0));
    expect(g1.count + g2.count).toBe(stats.totalBeads);
    expect(estimatePdf(ctx, opts).colorStepPages).toBe(2);
  });

  it('适应页面 + 整图一页：29×29 缩放到 A4 版心（约 6.086 mm/格）', () => {
    const ctx = ctxFit29();
    const opts = OPTS({ scaleMode: 'fit', boardPaging: false });
    const plan = planPdf(ctx, opts);
    expect(plan.orientation).toBe('portrait');
    expect(plan.pattern.pages).toHaveLength(1);
    const p = plan.pattern.pages[0];
    expect(p).toMatchObject({ layout: 'fit', fit: true, badge: '整图', tileLabel: '整图', pageNo: 2 });
    expect(p.tile).toEqual({ x: 0, y: 0, width: 29, height: 29 });
    expect(p.cellMm).toBeCloseTo(176.5 / 29, 5);
    expect(plan.pattern.cellMm).toBeCloseTo(176.5 / 29, 5);
    expect(estimatePdf(ctx, opts)).toMatchObject({ pages: 3, patternPages: 1, orientation: 'portrait' });
  });

  it('actual + boardPaging=false：能放下时整图 1 页（整图徽标）', () => {
    const ctx = ctxFit29();
    const plan = planPdf(ctx, OPTS({ boardPaging: false }));
    expect(plan.pattern.pages).toHaveLength(1);
    const p = plan.pattern.pages[0];
    expect(p).toMatchObject({
      layout: 'area',
      fit: false,
      cellMm: 5,
      badge: '整图',
      tileLabel: '整图',
      hasCutEdge: false,
    });
    expect(p.neighbors).toEqual({});
    expect(plan.pattern.fallbackToArea).toBe(false);
    expect(plan.totalPages).toBe(3);
  });

  it('关闭封面 / BOM / 原图提示', () => {
    const ctx = ctxFit29();
    const est = estimatePdf(ctx, OPTS({ includeCover: false, includeBom: false, includeSource: false }));
    expect(est).toMatchObject({ pages: 1, coverPages: 0, bomPages: 0, patternPages: 1 });
    const plan = planPdf(ctx, OPTS({ includeCover: false, includeBom: false, includeSource: false }));
    expect(plan.pattern.pages[0].pageNo).toBe(1);
    expect(plan.bomPlan.pageNos).toEqual([]);

    const noSource = estimatePdf(ctxFit29({ sourceDataUrl: null, sourceName: undefined }), OPTS());
    expect(noSource.warnings.some((w) => w.includes('原图'))).toBe(true);
    const coverOff = estimatePdf(ctx, OPTS({ includeCover: false }));
    expect(coverOff.warnings.some((w) => w.includes('原图'))).toBe(true);
  });

  it('适应页面下放大倍数不生效并给出提示', () => {
    const est = estimatePdf(ctxFit29(), OPTS({ scaleMode: 'fit', enlarge: 2 }));
    expect(est.warnings.some((w) => w.includes('放大倍数不生效'))).toBe(true);
    expect(est.orientation).toBe('portrait');
  });
});

describe('estimatePdf：多板 / 溢出 / 大图', () => {
  it('2×2 多板默认：一页一块板 → 4 张图纸页（板 A1/B1/A2/B2）', () => {
    const ctx = ctxMulti2();
    const plan = planPdf(ctx, OPTS());
    expect(plan.orientation).toBe('portrait');
    expect(plan.pattern.mode).toBe('board');
    expect(plan.pattern.fallbackToArea).toBe(false);
    expect(plan.pattern.pages.map((p) => p.badge)).toEqual(['板 A1', '板 B1', '板 A2', '板 B2']);
    expect(plan.pattern.pages.map((p) => p.pageNo)).toEqual([2, 3, 4, 5]);
    expect(plan.pattern.pages.map((p) => p.tile)).toEqual([
      { x: 0, y: 0, width: 29, height: 29 },
      { x: 29, y: 0, width: 29, height: 29 },
      { x: 0, y: 29, width: 29, height: 29 },
      { x: 29, y: 29, width: 29, height: 29 },
    ]);
    const b1 = plan.pattern.pages[1];
    expect(b1.boardLabels).toEqual(['B1']);
    expect(b1.patternCoverage).toEqual({ colFrom: 30, colTo: 58, rowFrom: 1, rowTo: 29 });
    expect(plan.bomPlan.pageNos).toEqual([6]);
    expect(plan.totalPages).toBe(6);
    expect(estimatePdf(ctx, OPTS())).toMatchObject({ pages: 6, patternPages: 4, bomPages: 1 });
  });

  it('2×2 多板 fit + boardPaging=false：整幅 58×58 一页（约 3.043 mm/格）', () => {
    const ctx = ctxMulti2();
    const plan = planPdf(ctx, OPTS({ scaleMode: 'fit', boardPaging: false }));
    expect(plan.pattern.pages).toHaveLength(1);
    const p = plan.pattern.pages[0];
    expect(p).toMatchObject({ layout: 'fit', fit: true, badge: '整图' });
    expect(p.cellMm).toBeCloseTo(176.5 / 58, 5);
    expect(p.boardLabels).toEqual(['A1', 'B1', 'A2', 'B2']);
    expect(plan.totalPages).toBe(3);
  });

  it('2×2 多板 actual + boardPaging=false：A4 按可打印区域分 4 页，邻页提示正确', () => {
    const ctx = ctxMulti2();
    const plan = planPdf(ctx, OPTS({ boardPaging: false }));
    expect(plan.orientation).toBe('portrait');
    expect(plan.pattern.mode).toBe('area');
    expect(plan.pattern.fallbackToArea).toBe(false);
    expect(plan.pattern.pages).toHaveLength(4);
    expect(plan.pattern.colsPerPage).toBe(35);
    expect(plan.pattern.rowsPerPage).toBe(47);
    expect(plan.pattern.pages.map((p) => p.tile)).toEqual([
      { x: 0, y: 0, width: 35, height: 47 },
      { x: 35, y: 0, width: 23, height: 47 },
      { x: 0, y: 47, width: 35, height: 11 },
      { x: 35, y: 47, width: 23, height: 11 },
    ]);
    expect(plan.pattern.pages.map((p) => p.badge)).toEqual([
      '区域 1 / 4',
      '区域 2 / 4',
      '区域 3 / 4',
      '区域 4 / 4',
    ]);
    expect(plan.pattern.pages.map((p) => p.pageNo)).toEqual([2, 3, 4, 5]);
    expect(plan.pattern.pages[0].neighbors).toEqual({ right: 3, down: 4 });
    expect(plan.pattern.pages[1].neighbors).toEqual({ left: 2, down: 5 });
    expect(plan.pattern.pages[2].neighbors).toEqual({ up: 2, right: 5 });
    expect(plan.pattern.pages[3].neighbors).toEqual({ left: 4, up: 3 });
    expect(plan.pattern.pages.every((p) => p.hasCutEdge)).toBe(true);
    for (const p of plan.pattern.pages) {
      expect(p.layout).toBe('area');
      expect(p.fit).toBe(false);
      expect(p.cellMm).toBe(5);
    }
    /* 最后一页覆盖 行 48–58 / 列 36–58 */
    expect(plan.pattern.pages[3]).toMatchObject({ rowFrom: 48, rowTo: 58, colFrom: 36, colTo: 58 });
  });

  it('2.6mm 52 板：1:1 135.2mm 放进 A4 竖版 → 1 页；无回退警告', () => {
    const ctx = ctx52();
    const plan = planPdf(ctx, OPTS());
    expect(plan.orientation).toBe('portrait');
    expect(plan.pattern.mode).toBe('board');
    expect(plan.pattern.fallbackToArea).toBe(false);
    expect(plan.pattern.pages).toHaveLength(1);
    const p = plan.pattern.pages[0];
    expect(p).toMatchObject({ layout: 'board', fit: false, cellMm: 2.6, pageNo: 2 });
    expect(p.patternCoverage).toEqual({ colFrom: 1, colTo: 52, rowFrom: 1, rowTo: 52 });
    expect(plan.totalPages).toBe(3);
    expect(plan.warnings).toEqual([]);
  });

  it('2.6mm 104 板 A4 默认：1:1 超出可打印区 → 自动回退按区域分页（4 页）+ 警告', () => {
    const ctx = ctx104();
    const opts = OPTS();
    const est = estimatePdf(ctx, opts);
    expect(est.pages).toBe(6);
    expect(est.patternPages).toBe(4);
    expect(est.bomPages).toBe(1);
    expect(est.orientation).toBe('portrait');
    expect(est.warnings.some((w) => w.includes('回退') && w.includes('270.40') && w.includes('A4'))).toBe(true);
    const plan = planPdf(ctx, opts);
    expect(plan.pattern.mode).toBe('area');
    expect(plan.pattern.fallbackToArea).toBe(true);
    expect(plan.pattern.pages).toHaveLength(4);
    expect(plan.pattern.colsPerPage).toBe(67);
    expect(plan.pattern.rowsPerPage).toBe(91);
    expect(plan.pattern.pages.map((p) => p.tile)).toEqual([
      { x: 0, y: 0, width: 67, height: 91 },
      { x: 67, y: 0, width: 37, height: 91 },
      { x: 0, y: 91, width: 67, height: 13 },
      { x: 67, y: 91, width: 37, height: 13 },
    ]);
    expect(plan.pattern.pages.map((p) => p.pageNo)).toEqual([2, 3, 4, 5]);
    expect(plan.bomPlan.pageNos).toEqual([6]);
    expect(plan.colorSteps.pages).toBe(0);
  });

  it('2.6mm 104 板 A3 默认：仍回退（2 页），警告提到 A3；分色施工图 2 组接在 BOM 后', () => {
    const ctx = ctx104();
    const opts = OPTS({ paper: 'a3', includeColorSteps: true, colorStepGroupSize: 6 });
    const plan = planPdf(ctx, opts);
    expect(plan.orientation).toBe('portrait');
    expect(plan.pattern.mode).toBe('area');
    expect(plan.pattern.fallbackToArea).toBe(true);
    expect(plan.pattern.pages).toHaveLength(2);
    expect(plan.pattern.pages.map((p) => p.tile)).toEqual([
      { x: 0, y: 0, width: 101, height: 104 },
      { x: 101, y: 0, width: 3, height: 104 },
    ]);
    const est = estimatePdf(ctx, opts);
    expect(est.warnings.some((w) => w.includes('回退') && w.includes('A3'))).toBe(true);
    expect(est).toMatchObject({ pages: 6, patternPages: 2, bomPages: 1, colorStepPages: 2 });
    expect(plan.bomPlan.pageNos).toEqual([4]);
    expect(plan.colorSteps.groups.map((g) => g.pageNo)).toEqual([5, 6]);
    expect(plan.colorSteps.groups.map((g) => g.colors.length)).toEqual([6, 2]);
    expect(plan.colorSteps.groups.reduce((s, g) => s + g.count, 0)).toBe(104 * 104);
  });

  it('104 板 fit：一页一块板（1 页，缩放 ~65%）；关掉 boardPaging 也是整图 1 页', () => {
    const ctx = ctx104();
    const one = planPdf(ctx, OPTS({ scaleMode: 'fit' }));
    expect(one.pattern.pages).toHaveLength(1);
    expect(one.pattern.fallbackToArea).toBe(false);
    expect(one.pattern.pages[0]).toMatchObject({ layout: 'board', fit: true, badge: '板 A1' });
    expect(one.pattern.pages[0].cellMm).toBeCloseTo(176.5 / 104, 5);
    expect(one.totalPages).toBe(3);
    const whole = planPdf(ctx, OPTS({ scaleMode: 'fit', boardPaging: false }));
    expect(whole.pattern.pages).toHaveLength(1);
    expect(whole.pattern.pages[0]).toMatchObject({ layout: 'fit', fit: true, badge: '整图' });
    expect(whole.pattern.pages[0].cellMm).toBeCloseTo(176.5 / 104, 5);
  });

  it('80×80 5mm 自由尺寸：A4 默认按板 9 页；A4 关板分页 6 页；A3 关板分页 4 页', () => {
    const ctx = ctx80();
    expect(ctx.placement.workspaceWidth).toBe(87);
    expect(ctx.placement.boardCount).toBe(9);
    const a4Board = planPdf(ctx, OPTS());
    expect(a4Board.orientation).toBe('portrait');
    expect(a4Board.pattern.mode).toBe('board');
    expect(a4Board.pattern.pages).toHaveLength(9);
    expect(a4Board.pattern.pages.map((p) => p.badge)).toEqual([
      '板 A1',
      '板 B1',
      '板 C1',
      '板 A2',
      '板 B2',
      '板 C2',
      '板 A3',
      '板 B3',
      '板 C3',
    ]);
    expect(a4Board.totalPages).toBe(11);
    const c3 = a4Board.pattern.pages[8];
    expect(c3.tile).toEqual({ x: 58, y: 58, width: 29, height: 29 });
    expect(c3.patternCoverage).toEqual({ colFrom: 59, colTo: 80, rowFrom: 59, rowTo: 80 });
    expect(c3.emptyBoard).toBe(false);

    const a4Area = planPdf(ctx, OPTS({ boardPaging: false }));
    expect(a4Area.orientation).toBe('portrait');
    expect(a4Area.pattern.pages).toHaveLength(6);
    expect(a4Area.pattern.pages.every((p) => p.hasCutEdge)).toBe(true);

    const a3Area = planPdf(ctx, OPTS({ paper: 'a3', boardPaging: false }));
    expect(a3Area.orientation).toBe('portrait');
    expect(a3Area.pattern.pages).toHaveLength(4);
    expect(a3Area.pattern.pages.map((p) => p.tile)).toEqual([
      { x: 0, y: 0, width: 52, height: 72 },
      { x: 52, y: 0, width: 28, height: 72 },
      { x: 0, y: 72, width: 52, height: 8 },
      { x: 52, y: 72, width: 28, height: 8 },
    ]);
    expect(a3Area.pattern.pages[3]).toMatchObject({
      rowFrom: 73,
      rowTo: 80,
      colFrom: 53,
      colTo: 80,
    });
    expect(a3Area.totalPages).toBe(1 + 4 + 1);
  });

  it('free 40×40 溢出 29 板：末板有内容；按板分页时 B2 仅 11×11 图案', () => {
    const ctx = ctxFree40();
    const plan = planPdf(ctx, OPTS());
    expect(plan.pattern.pages).toHaveLength(4);
    const b2 = plan.pattern.pages[3];
    expect(b2.badge).toBe('板 B2');
    expect(b2.tile).toEqual({ x: 29, y: 29, width: 29, height: 29 });
    expect(b2.patternCoverage).toEqual({ colFrom: 30, colTo: 40, rowFrom: 30, rowTo: 40 });
    expect(plan.totalPages).toBe(6);
  });
});

describe('PDF 自动方向选择', () => {
  it('3×1 长条：按区域分页时自动横版（2 页 vs 竖版 3 页）；按板分页时竖版 3 页', () => {
    const pattern = cyclingPattern(87, 29, ['A1', 'C5', 'F5', 'B3']);
    const ctx = makeCtx({
      title: '三连板',
      pattern,
      board: BOARD_29,
      mode: 'multi',
      multiCols: 3,
      multiRows: 1,
      sourceDataUrl: null,
    });
    const area = planPdf(ctx, OPTS({ boardPaging: false }));
    expect(area.orientation).toBe('landscape');
    expect(area.pattern.pages).toHaveLength(2);
    expect(area.pattern.pages.map((p) => p.tile)).toEqual([
      { x: 0, y: 0, width: 52, height: 29 },
      { x: 52, y: 0, width: 35, height: 29 },
    ]);
    expect(area.pattern.pages[0].neighbors).toEqual({ right: 3 });
    expect(area.pattern.pages[0].pageNo).toBe(2);
    expect(area.pattern.pages[1].pageNo).toBe(3);
    expect(area.pattern.pages[1].neighbors).toEqual({ left: 2 });
    expect(area.totalPages).toBe(1 + 2 + 1);

    const board = planPdf(ctx, OPTS({ boardPaging: true }));
    expect(board.orientation).toBe('portrait');
    expect(board.pattern.pages).toHaveLength(3);
    expect(board.pattern.pages.map((p) => p.badge)).toEqual(['板 A1', '板 B1', '板 C1']);
    expect(board.pattern.pages[2].tile).toEqual({ x: 58, y: 0, width: 29, height: 29 });
    expect(board.totalPages).toBe(1 + 3 + 1);
  });

  it('49×69 竖长板：A4 1:1 放不下 → 回退并按区域自动横版（3 页）；A3 竖版一页一块板', () => {
    const board49x69: BoardPreset = {
      ...BOARD_29,
      id: 'perler-49x69',
      name: '5mm 49×69 板',
      shortName: '5mm 49×69',
      cols: 49,
      rows: 69,
    };
    const pattern = cyclingPattern(49, 69, ['A1', 'C5', 'F5', 'B3']);
    const ctx = makeCtx({ title: '竖长板', pattern, board: board49x69, mode: 'fit', sourceDataUrl: null });
    const a4 = planPdf(ctx, OPTS());
    expect(a4.orientation).toBe('landscape');
    expect(a4.pattern.mode).toBe('area');
    expect(a4.pattern.fallbackToArea).toBe(true);
    expect(a4.pattern.pages).toHaveLength(3);
    expect(a4.pattern.pages.map((p) => p.tile)).toEqual([
      { x: 0, y: 0, width: 49, height: 30 },
      { x: 0, y: 30, width: 49, height: 30 },
      { x: 0, y: 60, width: 49, height: 9 },
    ]);
    expect(a4.pattern.pages[0].neighbors).toEqual({ down: 3 });
    expect(a4.pattern.pages[1].neighbors).toEqual({ up: 2, down: 4 });
    expect(a4.pattern.pages[2].neighbors).toEqual({ up: 3 });
    expect(a4.warnings.some((w) => w.includes('回退') && w.includes('245.00') && w.includes('345.00'))).toBe(true);
    expect(a4.totalPages).toBe(5);

    const a3 = planPdf(ctx, OPTS({ paper: 'a3' }));
    expect(a3.orientation).toBe('portrait');
    expect(a3.pattern.mode).toBe('board');
    expect(a3.pattern.fallbackToArea).toBe(false);
    expect(a3.pattern.pages).toHaveLength(1);
    expect(a3.pattern.pages[0]).toMatchObject({ tile: { x: 0, y: 0, width: 49, height: 69 }, fit: false, cellMm: 5 });
    expect(a3.totalPages).toBe(3);
    /* 该 ctx 未提供原图，仅应有“封面不含原图”一条提示 */
    expect(a3.warnings.filter((w) => !w.includes('原图'))).toEqual([]);
  });
});

describe('BOM 多列分页与页数上限', () => {
  it('80 色：A4 竖 2 列 × 33 行 → 66/页 → 2 页；A3 横 4 列 → 1 页', () => {
    const palette = bigPalette(80);
    const pattern = patternWithColors(29, 29, palette);
    const ctx = makeCtx({ pattern, palette, title: '80 色测试', sourceDataUrl: null });
    const a4 = planPdf(ctx, OPTS());
    expect(a4.bomPlan).toMatchObject({ enabled: true, pages: 2, cols: 2, rowsPerPage: 33, colorCount: 80 });
    expect(a4.bomPlan.pageNos).toEqual([3, 4]);
    expect(a4.totalPages).toBe(4);
    const est = estimatePdf(ctx, OPTS());
    expect(est).toMatchObject({ pages: 4, patternPages: 1, bomPages: 2 });

    const a3l = planPdf(ctx, OPTS({ paper: 'a3', orientation: 'landscape' }));
    expect(a3l.orientation).toBe('landscape');
    expect(a3l.bomPlan).toMatchObject({ pages: 1, cols: 4, rowsPerPage: 33 });
    expect(a3l.totalPages).toBe(3);

    const a3p = planPdf(ctx, OPTS({ paper: 'a3', orientation: 'portrait' }));
    expect(a3p.bomPlan).toMatchObject({ pages: 1, cols: 2, rowsPerPage: 52 });
  });

  it('预计 >30 页时给出降规模提示（36 页）', () => {
    const palette = bigPalette(14);
    const pattern = patternWithColors(160, 160, palette);
    const ctx = makeCtx({
      title: '160 大图',
      pattern,
      board: BOARD_29,
      mode: 'free',
      freeWidth: 160,
      freeHeight: 160,
      sourceDataUrl: null,
    });
    expect(ctx.placement.workspaceWidth).toBe(174);
    /* 按可打印区域分页（关闭按板分页）+ 每色一组 */
    const opts = OPTS({
      boardPaging: false,
      includeColorSteps: true,
      colorStepGroupSize: 1,
      includeSource: false,
    });
    const est = estimatePdf(ctx, opts);
    expect(est.orientation).toBe('portrait');
    expect(est.patternPages).toBe(20);
    expect(est.colorStepPages).toBe(14);
    expect(est.bomPages).toBe(1);
    expect(est.pages).toBe(36);
    expect(est.pages).toBeGreaterThan(PDF_WARN_PAGES);
    expect(est.warnings.some((w) => w.includes('超过 30 页'))).toBe(true);
    const plan = planPdf(ctx, opts);
    expect(plan.pattern.pages[0].tile).toEqual({ x: 0, y: 0, width: 35, height: 47 });
    expect(plan.pattern.pages[0].neighbors).toEqual({ right: 3, down: 7 });
    expect(plan.pattern.pages[4].tile).toEqual({ x: 140, y: 0, width: 20, height: 47 });
    expect(plan.pattern.pages[19]).toMatchObject({
      rowFrom: 142,
      rowTo: 160,
      colFrom: 141,
      colTo: 160,
    });
  });

  it('超过 200 页上限：estimate 警告 + buildPdf 抛中文错误（无需 DOM）', async () => {
    const palette = bigPalette(221);
    const pattern = patternWithColors(29, 29, palette);
    const ctx = makeCtx({ pattern, palette, title: '221 色', sourceDataUrl: null });
    const opts = OPTS({ includeColorSteps: true, colorStepGroupSize: 1 });
    const est = estimatePdf(ctx, opts);
    expect(est.colorStepPages).toBe(221);
    expect(est.bomPages).toBe(4);
    expect(est.pages).toBe(1 + 1 + 4 + 221);
    expect(est.pages).toBeGreaterThan(PDF_MAX_PAGES);
    expect(est.warnings.some((w) => w.includes('超过单次生成上限'))).toBe(true);
    await expect(buildPdf(ctx, opts)).rejects.toThrow(/超过单次生成上限/);
  });

  it('空图纸：仅封面 + 空白板位页，BOM/分色不生成并提示', () => {
    const ctx = makeCtx({ pattern: EMPTY_PATTERN, sourceDataUrl: null });
    const opts = OPTS({ includeColorSteps: true });
    const plan = planPdf(ctx, opts);
    expect(plan.totalPages).toBe(2);
    expect(plan.bomPlan.pages).toBe(0);
    expect(plan.colorSteps.pages).toBe(0);
    expect(plan.pattern.pages).toHaveLength(1);
    /* 空图纸仍有图案几何范围（整板留白），因此不是“无图案板”；由 warnings 提示图纸为空 */
    expect(plan.pattern.pages[0].patternCoverage).toEqual({
      colFrom: 1,
      colTo: 29,
      rowFrom: 1,
      rowTo: 29,
    });
    expect(plan.pattern.pages[0].badge).toBe('板 A1');
    const warnings = plan.warnings.join('\n');
    expect(warnings).toContain('图纸为空');
    expect(warnings).toContain('BOM');
    expect(warnings).toContain('分色施工图');
    expect(estimatePdf(ctx, opts)).toMatchObject({ pages: 2, bomPages: 0, colorStepPages: 0 });
  });

  it('多板中小于工作区的图案：无图案的板页标记 emptyBoard / 无图案', () => {
    const pattern = cyclingPattern(25, 19, ['A1', 'C5']);
    const ctx = makeCtx({
      title: '小板图案',
      pattern,
      board: BOARD_29,
      mode: 'multi',
      multiCols: 2,
      multiRows: 2,
      sourceDataUrl: null,
    });
    expect(ctx.placement.workspaceWidth).toBe(58);
    const plan = planPdf(ctx, OPTS());
    expect(plan.pattern.pages).toHaveLength(4);
    expect(plan.pattern.pages[0].emptyBoard).toBe(false);
    expect(plan.pattern.pages[0].patternCoverage).toEqual({
      colFrom: 1,
      colTo: 25,
      rowFrom: 1,
      rowTo: 19,
    });
    for (const p of plan.pattern.pages.slice(1)) {
      expect(p.emptyBoard).toBe(true);
      expect(p.patternCoverage).toBeNull();
    }
    expect(plan.pattern.pages[1].badge).toBe('板 B1');
  });
});

describe('PDF 在 node 环境（无 DOM）下的行为', () => {
  it('estimatePdf 不依赖 Canvas，可直接调用', () => {
    const est = estimatePdf(ctxFit29(), OPTS());
    expect(est.pages).toBe(3);
  });

  it('buildPdf 在无 Canvas 环境抛出中文环境错误（分页计划已通过）', async () => {
    await expect(buildPdf(ctxFit29(), OPTS())).rejects.toThrow(/Canvas|浏览器/);
  });

  it('单板 fit 含空格图案：图案覆盖范围正确', () => {
    const pattern = patternFromRows(['..y..', '.br..', '.....']);
    const ctx = makeCtx({ pattern, title: '空格测试' });
    const p = planPdf(ctx, OPTS()).pattern.pages[0];
    /* 覆盖范围是图案几何范围：5×3 在 29 板居中 → 偏移 (12,13) → 列 13–17、行 14–16 */
    expect(p.patternCoverage).toEqual({ colFrom: 13, colTo: 17, rowFrom: 14, rowTo: 16 });
  });

  it('多板每页一块板时，图案页页脚/页眉信息字段可推导（相邻页为空）', () => {
    const plan = planPdf(ctxMulti2(), OPTS());
    for (const p of plan.pattern.pages) {
      expect(p.neighbors).toEqual({});
      expect(p.rowFrom).toBe(p.tile.y + 1);
      expect(p.colTo).toBe(p.tile.x + p.tile.width);
      expect(p.fit).toBe(false);
      expect(p.layout).toBe('board');
    }
  });
});
