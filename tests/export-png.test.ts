// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BLOCKS_PNG_OPTIONS,
  DEFAULT_HARDWARE_PNG_OPTIONS,
  DEFAULT_PNG_OPTIONS,
  PNG_MAX_PIXELS,
  PNG_MAX_SIDE,
  buildAnnotatedPlan,
  estimatePngSize,
  normalizePngOptions,
  planPngOutput,
  renderPatternPng,
  type PngOptions,
} from '../src/lib/export/png';
import { getPatternStats } from '../src/lib/pattern';
import {
  BOARD_104,
  BOARD_29,
  EMPTY_PATTERN,
  TINY_PNG_DATA_URL,
  ctx104,
  ctxFit29,
  ctxFree40,
  ctxMulti2,
  cyclingPattern,
  makeCtx,
} from './export-fixtures';

const ANN = (over: Partial<PngOptions> = {}): PngOptions => ({ ...DEFAULT_PNG_OPTIONS, ...over });
const HW = (over: Partial<PngOptions> = {}): PngOptions => ({ ...DEFAULT_HARDWARE_PNG_OPTIONS, ...over });

describe('PNG 默认选项与归一化', () => {
  it('annotated 默认全开、48px/格；hardware 默认 24px/格、静区 2、定位标记、透明底', () => {
    expect(DEFAULT_PNG_OPTIONS).toMatchObject({
      kind: 'annotated',
      cellPx: 48,
      showCodes: true,
      showCoordinates: true,
      showGrid: true,
      showBoardLines: true,
      showLegend: true,
      showBom: true,
      quietZoneCells: 2,
      fiducials: true,
      emptyCells: 'transparent',
    });
    expect(DEFAULT_HARDWARE_PNG_OPTIONS).toMatchObject({
      kind: 'hardware',
      cellPx: 24,
      quietZoneCells: 2,
      fiducials: true,
      emptyCells: 'transparent',
    });
    expect(DEFAULT_BLOCKS_PNG_OPTIONS.kind).toBe('blocks');

    expect(normalizePngOptions(undefined).kind).toBe('annotated');
    const hw = normalizePngOptions({ kind: 'hardware' });
    expect(hw.cellPx).toBe(24);
    expect(hw.quietZoneCells).toBe(2);
    expect(hw.fiducials).toBe(true);
    expect(hw.emptyCells).toBe('transparent');
    expect(normalizePngOptions({ kind: 'hardware', quietZoneCells: 99 }).quietZoneCells).toBe(12);
    expect(normalizePngOptions({ kind: 'hardware', quietZoneCells: -3 }).quietZoneCells).toBe(0);
    expect(normalizePngOptions({ emptyCells: 'nonsense' as PngOptions['emptyCells'] }).emptyCells).toBe(
      'transparent',
    );
  });
});

describe('标注图排版（planPngOutput / buildAnnotatedPlan）', () => {
  it('29×29 fit @48：尺寸、图例、BOM 与区块不重叠', () => {
    const ctx = ctxFit29();
    const stats = getPatternStats(ctx.pattern, ctx.palette);
    const plan = planPngOutput(ctx, ANN({ cellPx: 48 }));
    expect(plan.kind).toBe('annotated');
    expect(plan.cellPx).toBe(48);
    expect(plan.scaled).toBe(false);
    expect(plan.warnings).toEqual([]);
    const ap = plan.annotated!;
    /* annotated 以 pattern 本体 25×19 绘制（不扩展整板空白） */
    expect(ap.cols).toBe(25);
    expect(ap.rows).toBe(19);
    expect(ap.gridW).toBe(25 * 48);
    expect(ap.gridH).toBe(19 * 48);
    expect(ap.width).toBe(plan.width);
    expect(ap.height).toBe(plan.height);
    expect(plan.width).toBeGreaterThanOrEqual(25 * 48);
    expect(plan.height).toBeGreaterThan(19 * 48);
    expect(ap.gridX + ap.gridW).toBeLessThanOrEqual(plan.width);
    expect(ap.gridY + ap.gridH).toBeLessThan(plan.height);

    expect(ap.legend).not.toBeNull();
    expect(ap.legend!.chips).toHaveLength(stats.colorCount);
    expect(ap.legend!.chips[0].code).toBe(stats.usedColors[0].color.code);
    expect(ap.legend!.chips.every((c) => c.w > 0 && c.h > 0)).toBe(true);
    expect(ap.bom).not.toBeNull();
    expect(ap.bom!.rows).toHaveLength(stats.colorCount);
    expect(ap.bom!.rows[0].code).toBe(stats.usedColors[0].color.code);
    expect(ap.bom!.cols).toBeGreaterThanOrEqual(1);
    expect(ap.bom!.cols).toBeLessThanOrEqual(3);
    expect(ap.bom!.hasOwned).toBe(false);
    expect(ap.bom!.fields).toHaveLength(ap.bom!.cols);

    /* 图例 → BOM → 页脚 垂直顺序且不重叠 */
    const legendBottom = Math.max(...ap.legend!.chips.map((c) => c.y + c.h));
    expect(legendBottom).toBeLessThan(ap.bom!.tableTop);
    expect(ap.bom!.tableTop).toBeGreaterThan(ap.legend!.sectionTop);
    const bomBottom = ap.bom!.tableTop + ap.bom!.headerH + ap.bom!.rowsPerCol * ap.bom!.rowH;
    expect(bomBottom).toBeLessThanOrEqual(ap.footerY);
    expect(ap.footerY + ap.footerH).toBeLessThanOrEqual(ap.height);
    expect(ap.footerTextY).toBeGreaterThan(ap.footerY);
    /* 图例 chip 在画布内 */
    for (const chip of ap.legend!.chips) {
      expect(chip.x).toBeGreaterThanOrEqual(ap.padX - 0.01);
      expect(chip.x + chip.w).toBeLessThanOrEqual(plan.width - ap.padX + 0.01);
    }
  });

  it('pattern 内部板界线：multi 2×2 / free 40×40 在 29 格处；fit 无内部板界', () => {
    const multi = planPngOutput(ctxMulti2(), ANN()).annotated!;
    expect(multi.boardLinesX).toEqual([29]);
    expect(multi.boardLinesY).toEqual([29]);
    const fit = planPngOutput(ctxFit29(), ANN()).annotated!;
    expect(fit.boardLinesX).toEqual([]);
    expect(fit.boardLinesY).toEqual([]);
    const free = planPngOutput(ctxFree40(), ANN()).annotated!;
    expect(free.boardLinesX).toEqual([29]);
    expect(free.boardLinesY).toEqual([29]);
  });

  it('备料记录：BOM 含已有/还差列与合计，行数据带 owned/remaining', () => {
    const ctx = ctxFit29({ owned: { A1: 100, C5: 500 } });
    const ap = planPngOutput(ctx, ANN()).annotated!;
    expect(ap.bom!.hasOwned).toBe(true);
    expect(ap.bom!.meta).toContain('已有');
    expect(ap.bom!.meta).toContain('还差');
    expect(ap.bom!.rows.some((r) => r.owned != null && r.remaining != null)).toBe(true);
    const c5 = ap.bom!.rows.find((r) => r.code === 'C5')!;
    expect(c5.owned).toBe(c5.count);
    expect(c5.remaining).toBe(0);
  });

  it('关闭坐标 / 图例 / BOM 会缩小版面', () => {
    const ctx = ctxFit29();
    const full = planPngOutput(ctx, ANN()).annotated!;
    const noCoord = planPngOutput(ctx, ANN({ showCoordinates: false })).annotated!;
    expect(noCoord.leftBand).toBe(0);
    expect(noCoord.topBand).toBe(0);
    expect(noCoord.width).toBeLessThan(full.width);
    expect(noCoord.gridY).toBeLessThan(full.gridY);
    const bare = planPngOutput(ctx, ANN({ showLegend: false, showBom: false })).annotated!;
    expect(bare.legend).toBeNull();
    expect(bare.bom).toBeNull();
    expect(bare.height).toBeLessThan(full.height);
    expect(bare.footerY).toBeLessThan(full.footerY);
  });

  it('小图案（5×3）仍保持最小画布宽度 960 并居中网格', () => {
    const pattern = {
      width: 5,
      height: 3,
      paletteId: 'mock-mard',
      cells: ['A1', 'A1', 'C5', 'C5', 'F5', 'A1', null, 'C5', 'F5', 'F5', 'A1', 'C5', 'F5', 'F5', 'A1'],
    };
    const ctx = makeCtx({ pattern });
    const ap = planPngOutput(ctx, ANN()).annotated!;
    expect(ap.width).toBeGreaterThanOrEqual(960);
    expect(ap.gridX).toBeGreaterThanOrEqual(ap.padX);
    expect(ap.gridX + ap.gridW).toBeLessThanOrEqual(ap.width - ap.padX);
    expect(ap.leftBand).toBeGreaterThan(0);
  });

  it('色号很小（cellPx=8）时给出可读性提示', () => {
    const plan = planPngOutput(ctxFit29(), ANN({ cellPx: 8 }));
    expect(plan.cellPx).toBe(8);
    expect(plan.scaled).toBe(false);
    expect(plan.warnings.some((w) => w.includes('色号'))).toBe(true);
  });

  it('buildAnnotatedPlan 可直接调用且与 plan 一致', () => {
    const ctx = ctxFit29();
    const opts = ANN({ cellPx: 48 });
    const plan = planPngOutput(ctx, opts);
    const ap = buildAnnotatedPlan(ctx, opts, 48);
    expect(ap.width).toBe(plan.width);
    expect(ap.height).toBe(plan.height);
    expect(estimatePngSize(ctx, opts)).toMatchObject({
      width: plan.width,
      height: plan.height,
      cellPx: 48,
      scaled: false,
    });
  });
});

describe('PNG 尺寸预算（最大边 16000px / 48MP）', () => {
  function expectWithinBudget(plan: { width: number; height: number }): void {
    expect(plan.width).toBeLessThanOrEqual(PNG_MAX_SIDE);
    expect(plan.height).toBeLessThanOrEqual(PNG_MAX_SIDE);
    expect(plan.width * plan.height).toBeLessThanOrEqual(PNG_MAX_PIXELS);
  }

  it('blocks：25×19 @48 = 1200×912；160×160 @64 自动降为 43px/格（47.3MP）', () => {
    const small = planPngOutput(ctxFit29(), { ...DEFAULT_BLOCKS_PNG_OPTIONS, cellPx: 48 });
    expect(small.kind).toBe('blocks');
    expect(small.width).toBe(25 * 48);
    expect(small.height).toBe(19 * 48);
    expect(small.scaled).toBe(false);

    const bigCtx = makeCtx({
      pattern: cyclingPattern(160, 160, ['A1', 'C5', 'F5', 'B3']),
      board: BOARD_29,
      mode: 'free',
      freeWidth: 160,
      freeHeight: 160,
    });
    const big = planPngOutput(bigCtx, { ...DEFAULT_BLOCKS_PNG_OPTIONS, cellPx: 64 });
    expect(big.scaled).toBe(true);
    expect(big.cellPx).toBe(43);
    expect(big.width).toBe(160 * 43);
    expect(big.height).toBe(160 * 43);
    expectWithinBudget(big);
    expect(big.warnings.some((w) => w.includes('自动调整'))).toBe(true);
  });

  it('blocks：160×160 @8 不缩放；预算内', () => {
    const ctx = makeCtx({
      pattern: cyclingPattern(160, 160, ['A1', 'C5']),
      board: BOARD_29,
      mode: 'free',
      freeWidth: 160,
      freeHeight: 160,
    });
    const plan = planPngOutput(ctx, { ...DEFAULT_BLOCKS_PNG_OPTIONS, cellPx: 8 });
    expect(plan.scaled).toBe(false);
    expect(plan.width).toBe(1280);
    expectWithinBudget(plan);
  });

  it('annotated：104×104 @48 不缩放；160×160 @64 自动收缩且满足预算', () => {
    const c104 = ctx104();
    const p104 = planPngOutput(c104, ANN({ cellPx: 48 }));
    expect(p104.scaled).toBe(false);
    expect(p104.cellPx).toBe(48);
    expectWithinBudget(p104);
    expect(p104.warnings).toEqual([]);

    const bigCtx = makeCtx({
      pattern: cyclingPattern(160, 160, ['A1', 'A2', 'A4', 'B3', 'B5', 'C5', 'C7', 'D2', 'E4', 'F5', 'G1', 'H7']),
      board: BOARD_29,
      mode: 'free',
      freeWidth: 160,
      freeHeight: 160,
    });
    const big = planPngOutput(bigCtx, ANN({ cellPx: 64 }));
    expect(big.scaled).toBe(true);
    expect(big.cellPx).toBeLessThan(64);
    expectWithinBudget(big);
    expect(big.warnings.some((w) => w.includes('自动调整'))).toBe(true);
    const ap = big.annotated!;
    expect(ap.width).toBe(big.width);
    expect(ap.height).toBe(big.height);
  });

  it('annotated：160×160 @128 在硬上限内收敛（不超 16000 / 48MP）', () => {
    const ctx = makeCtx({
      pattern: cyclingPattern(160, 160, ['A1', 'C5', 'F5']),
      board: BOARD_29,
      mode: 'free',
      freeWidth: 160,
      freeHeight: 160,
    });
    const plan = planPngOutput(ctx, ANN({ cellPx: 128 }));
    expectWithinBudget(plan);
    expect(plan.scaled).toBe(true);
    expect(plan.cellPx).toBeLessThan(128);
    expect(plan.cellPx).toBeGreaterThanOrEqual(6);
  });
});

describe('硬件底图尺寸（workspace + 静区）', () => {
  it('29 板 @24 静区 2：33 格 → 792×792，定位标记绘制', () => {
    const plan = planPngOutput(ctxFit29(), HW());
    expect(plan.kind).toBe('hardware');
    expect(plan.width).toBe(33 * 24);
    expect(plan.height).toBe(33 * 24);
    expect(plan.hardware).toMatchObject({
      cellPx: 24,
      quiet: 2,
      cellsW: 33,
      cellsH: 33,
      width: 792,
      height: 792,
      workspaceX: 2,
      workspaceY: 2,
      fiducialsDrawn: true,
      emptyCells: 'transparent',
    });
    expect(plan.warnings).toEqual([]);
  });

  it('2.6mm 52 板 @32 静区 2：56 格 → 1792×1792；104 板 @32：108 格 → 3456', () => {
    const p52 = planPngOutput(
      makeCtx({
        pattern: cyclingPattern(52, 52, ['A1', 'C5']),
        board: { ...BOARD_104, id: 'x', name: 'x', shortName: '52', cols: 52, rows: 52, pitchMm: 2.6, beadDiameterMm: 2.6 },
        mode: 'fit',
      }),
      HW({ cellPx: 32 }),
    );
    expect(p52.width).toBe(56 * 32);
    const p104 = planPngOutput(ctx104(), HW({ cellPx: 32 }));
    expect(p104.width).toBe(108 * 32);
    expect(p104.height).toBe(108 * 32);
    expect(p104.scaled).toBe(false);
  });

  it('静区为 0 时不绘制定位标记并给出提示；空单元格模式按选项传入', () => {
    const plan = planPngOutput(ctxFit29(), HW({ quietZoneCells: 0, fiducials: true, emptyCells: 'matte' }));
    expect(plan.hardware).toMatchObject({
      quiet: 0,
      cellsW: 29,
      cellsH: 29,
      width: 29 * 24,
      height: 29 * 24,
      fiducialsDrawn: false,
      emptyCells: 'matte',
    });
    expect(plan.warnings.some((w) => w.includes('静区为 0'))).toBe(true);
    const noFid = planPngOutput(ctxFit29(), HW({ quietZoneCells: 0, fiducials: false }));
    expect(noFid.hardware!.fiducialsDrawn).toBe(false);
    expect(noFid.warnings).toEqual([]);
  });

  it('大工作区（160×160 free on 104 → 208×208）：超预算时按整数 px 降档', () => {
    const ctx = makeCtx({
      pattern: cyclingPattern(160, 160, ['A1', 'C5', 'F5']),
      board: BOARD_104,
      mode: 'free',
      freeWidth: 160,
      freeHeight: 160,
    });
    expect(ctx.placement.workspaceWidth).toBe(208);
    const plan = planPngOutput(ctx, HW({ cellPx: 64 }));
    expect(plan.scaled).toBe(true);
    expect(plan.cellPx).toBe(32);
    expect(plan.width).toBe(212 * 32);
    expect(plan.height).toBe(212 * 32);
    expect(plan.width * plan.height).toBeLessThanOrEqual(PNG_MAX_PIXELS);
    expect(plan.warnings.some((w) => w.includes('自动调整'))).toBe(true);
  });

  it('空图纸也能生成硬件底图尺寸（工作区 + 静区）', () => {
    const ctx = makeCtx({ pattern: EMPTY_PATTERN, sourceDataUrl: TINY_PNG_DATA_URL });
    const plan = planPngOutput(ctx, HW());
    expect(plan.width).toBe(33 * 24);
    expect(plan.hardware!.workspaceX).toBe(2);
  });
});

describe('renderPatternPng 在无 DOM 环境下的报错', () => {
  it('node 环境无 Canvas 时抛出中文错误', async () => {
    await expect(renderPatternPng(ctxFit29(), ANN())).rejects.toThrow(/Canvas|浏览器/);
    await expect(renderPatternPng(ctxFit29(), HW())).rejects.toThrow(/Canvas|浏览器/);
  });
});
