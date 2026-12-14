// SPDX-License-Identifier: MIT
/**
 * PNG 导出选项与纯逻辑排版预算（不依赖 Canvas / DOM）。
 *
 * `planPngOutput` 同时供：
 * - 弹窗实时显示输出像素尺寸与自动缩放提示；
 * - `renderPatternPng` 决定最终画布尺寸；
 * - node 单测验证尺寸预算。
 */
import type { ExportContext, PaletteColor, UsedColor } from '../../types';
import { getPatternStats } from '../pattern';
import { readableTextColor } from '../color';
import {
  assertExportContext,
  buildBomData,
  formatDate,
  formatInt,
  formatMmValue,
  resolveColor,
  colorByCode,
  type BomRow,
} from './common';
import {
  estimateTextWidth,
  truncateByEstimate,
  wrapByEstimate,
} from './text';

/* ------------------------------------------------------------------ 类型 */

export type PngKind = 'annotated' | 'blocks' | 'hardware';

export interface PngOptions {
  kind: PngKind;
  /** 每个豆格像素；annotated 建议 36-64，hardware 建议 16/24/32 */
  cellPx: number;
  showCodes: boolean;
  showCoordinates: boolean;
  showGrid: boolean;
  showBoardLines: boolean;
  /** 仅 annotated */
  showLegend: boolean;
  /** 仅 annotated */
  showBom: boolean;
  /** 仅 hardware：四周静区（格），默认 2 */
  quietZoneCells: number;
  /** 仅 hardware：四角定位标记（黑白方块），默认 true */
  fiducials: boolean;
  /** hardware 空白格；blocks 也复用该字段（transparent / white / matte） */
  emptyCells: 'transparent' | 'white' | 'matte';
}

export const EMPTY_CELL_OPTIONS: ReadonlyArray<{
  value: PngOptions['emptyCells'];
  label: string;
  hint: string;
}> = [
  { value: 'transparent', label: '透明', hint: '空白格不绘制，适合叠加或机器视觉' },
  { value: 'white', label: '白色', hint: '空白格填纯白' },
  { value: 'matte', label: '哑光暖灰', hint: '空白格填哑光暖灰底，便于相机区分' },
];

/** 硬件模式空白格“哑光”底色 */
export const MATTE_HEX = '#E8E2D6';

/** 最大边长（px）与最大像素数（≈48MP，避免浏览器画布内存爆掉） */
export const PNG_MAX_SIDE = 16000;
export const PNG_MAX_PIXELS = 48_000_000;

export const DEFAULT_PNG_OPTIONS: PngOptions = {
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
};

export const DEFAULT_HARDWARE_PNG_OPTIONS: PngOptions = {
  ...DEFAULT_PNG_OPTIONS,
  kind: 'hardware',
  cellPx: 24,
  showCodes: false,
  showCoordinates: false,
  showGrid: false,
  showBoardLines: false,
  showLegend: false,
  showBom: false,
  quietZoneCells: 2,
  fiducials: true,
  emptyCells: 'transparent',
};

export const DEFAULT_BLOCKS_PNG_OPTIONS: PngOptions = {
  ...DEFAULT_PNG_OPTIONS,
  kind: 'blocks',
  cellPx: 48,
  showCodes: false,
  showCoordinates: false,
  showGrid: false,
  showBoardLines: false,
  showLegend: false,
  showBom: false,
  emptyCells: 'transparent',
};

/* ------------------------------------------------------------------ 归一化 */

export function normalizePngOptions(input: Partial<PngOptions> | undefined): PngOptions {
  const src = input ?? {};
  const kind: PngKind =
    src.kind === 'blocks' || src.kind === 'hardware' || src.kind === 'annotated'
      ? src.kind
      : 'annotated';
  const fallback = kind === 'hardware' ? DEFAULT_HARDWARE_PNG_OPTIONS : DEFAULT_PNG_OPTIONS;
  const cellRaw = Number(src.cellPx ?? fallback.cellPx);
  const cellPx = Number.isFinite(cellRaw) ? Math.round(cellRaw) : fallback.cellPx;
  const quietRaw = Number(src.quietZoneCells ?? fallback.quietZoneCells);
  const quietZoneCells = Number.isFinite(quietRaw)
    ? Math.max(0, Math.min(12, Math.round(quietRaw)))
    : 2;
  const emptyCells: PngOptions['emptyCells'] =
    src.emptyCells === 'white' || src.emptyCells === 'matte' || src.emptyCells === 'transparent'
      ? src.emptyCells
      : 'transparent';
  return {
    kind,
    cellPx,
    showCodes: src.showCodes ?? fallback.showCodes,
    showCoordinates: src.showCoordinates ?? fallback.showCoordinates,
    showGrid: src.showGrid ?? fallback.showGrid,
    showBoardLines: src.showBoardLines ?? fallback.showBoardLines,
    showLegend: src.showLegend ?? fallback.showLegend,
    showBom: src.showBom ?? fallback.showBom,
    quietZoneCells,
    fiducials: src.fiducials ?? fallback.fiducials,
    emptyCells,
  };
}

/* ------------------------------------------------------------------ 标注图排版计划 */

export interface LegendChip {
  x: number;
  y: number;
  w: number;
  h: number;
  swatchX: number;
  swatchY: number;
  swatchSize: number;
  codeX: number;
  codeW: number;
  nameX: number;
  nameW: number;
  textY: number;
  code: string;
  name: string;
  hex: string;
  codePx: number;
  namePx: number;
}

export interface BomFields {
  contentX: number;
  contentW: number;
  swatchX: number;
  codeX: number;
  codeW: number;
  nameX: number;
  nameW: number;
  countX: number;
  countW: number;
  shareX: number;
  shareW: number;
  ownedX: number;
  ownedW: number;
  remainX: number;
  remainW: number;
}

export interface AnnotatedPlan {
  cellPx: number;
  cols: number;
  rows: number;
  width: number;
  height: number;
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  padX: number;
  padTop: number;
  padBottom: number;
  innerW: number;
  leftBand: number;
  topBand: number;
  eyebrowLeft: string;
  eyebrowRight: string;
  eyebrowPx: number;
  eyebrowY: number;
  titleText: string;
  titlePx: number;
  titleY: number;
  subtitleLines: string[];
  subtitlePx: number;
  subtitleLineH: number;
  subtitleY: number;
  labelPx: number;
  showCodes: boolean;
  showCoordinates: boolean;
  showGrid: boolean;
  showBoardLines: boolean;
  /** 图案内部（pattern 局部坐标，格）的板界线位置 */
  boardLinesX: number[];
  boardLinesY: number[];
  legend: {
    heading: string;
    meta: string;
    headingPx: number;
    metaPx: number;
    headingY: number;
    metaY: number;
    chips: LegendChip[];
    sectionTop: number;
  } | null;
  bom: {
    heading: string;
    meta: string;
    headingPx: number;
    metaPx: number;
    headingY: number;
    metaY: number;
    tableTop: number;
    headerH: number;
    rowH: number;
    fontPx: number;
    headPx: number;
    cols: number;
    colW: number;
    colGap: number;
    rowsPerCol: number;
    rows: BomRow[];
    hasOwned: boolean;
    swatchSize: number;
    fields: BomFields[];
    sectionTop: number;
  } | null;
  footerY: number;
  footerH: number;
  footerTextY: number;
  footerPx: number;
  footerLeft: string;
  footerRight: string;
}

export interface HardwarePlan {
  cellPx: number;
  quiet: number;
  cellsW: number;
  cellsH: number;
  width: number;
  height: number;
  workspaceX: number;
  workspaceY: number;
  fiducialsDrawn: boolean;
  emptyCells: PngOptions['emptyCells'];
}

export interface PngPlan {
  kind: PngKind;
  requestedCellPx: number;
  cellPx: number;
  width: number;
  height: number;
  scaled: boolean;
  warnings: string[];
  options: PngOptions;
  annotated?: AnnotatedPlan;
  hardware?: HardwarePlan;
}

/* ------------------------------------------------------------------ 标注图排版 */

/** 构造标注图完整排版；纯逻辑，可在 node 中调用 */
export function buildAnnotatedPlan(
  ctx: ExportContext,
  opts: PngOptions,
  cellPxIn: number,
): AnnotatedPlan {
  const cellPx = Math.max(6, Math.round(cellPxIn));
  const pattern = ctx.pattern;
  const cols = pattern.width;
  const rows = pattern.height;
  const placement = ctx.placement;
  const board = placement.board;
  const stats = getPatternStats(pattern, ctx.palette);
  const bomData = buildBomData(ctx);
  const colors: UsedColor[] = stats.usedColors;

  const padX = Math.max(24, Math.round(cellPx * 0.9));
  const padTop = Math.max(22, Math.round(cellPx * 0.8));
  const padBottom = Math.max(20, Math.round(cellPx * 0.7));
  const leftBand = opts.showCoordinates ? Math.max(30, Math.round(cellPx * 0.95)) : 0;
  const topBand = opts.showCoordinates ? Math.max(22, Math.round(cellPx * 0.68)) : 0;
  const rightPad = Math.max(16, Math.round(cellPx * 0.4));
  const gridW = cols * cellPx;
  const gridH = rows * cellPx;
  const minCanvasW = Math.max(960, Math.round(cellPx * 20));
  const width = Math.max(gridW + leftBand + rightPad + padX * 2, minCanvasW);
  const innerW = width - padX * 2;
  const gridX = Math.max(padX + leftBand, Math.floor((width - gridW) / 2));

  /* 字体与间距 */
  const eyebrowPx = Math.max(12, Math.round(cellPx * 0.29));
  const titlePx = Math.max(22, Math.round(cellPx * 0.78));
  const subtitlePx = Math.max(12, Math.round(cellPx * 0.34));
  const sectionTitlePx = Math.max(15, Math.round(cellPx * 0.44));
  const sectionMetaPx = Math.max(11, Math.round(cellPx * 0.28));
  const labelPx = Math.max(11, Math.round(cellPx * 0.32));
  const footerPx = Math.max(11, Math.round(cellPx * 0.28));
  const sectionGap = Math.round(cellPx * 0.95);

  /* 标题区 */
  const eyebrowLeft = '豆格 · 拼豆图纸 · 标注图';
  const eyebrowRight = `生成于 ${formatDate(ctx.generatedAt)}`;
  const eyebrowY = padTop + Math.round(eyebrowPx * 0.85);
  const titleText = truncateByEstimate(
    ctx.title || '未命名图纸',
    titlePx,
    innerW,
    { bold: true },
  );
  const titleTop = padTop + Math.round(eyebrowPx * 1.3) + Math.round(cellPx * 0.14);
  const titleY = titleTop + Math.round(titlePx * 0.82);

  const mmW = formatMmValue(placement.patternWidthMm);
  const mmH = formatMmValue(placement.patternHeightMm);
  const subtitleParts = [
    `${cols}×${rows} 格`,
    `图案 ${mmW}×${mmH} mm`,
    stats.totalBeads > 0 ? `${formatInt(stats.totalBeads)} 颗` : '0 颗（空白图纸）',
    `${stats.colorCount} 色`,
    `${board.shortName} ×${placement.boardCount} 块`,
    '行/列从 1 起',
  ];
  const subtitleText = subtitleParts.join(' · ');
  const subtitleLines = wrapByEstimate(subtitleText, subtitlePx, innerW, 2);
  const subtitleLineH = Math.round(subtitlePx * 1.42);
  const subtitleY = titleTop + Math.round(titlePx * 1.12) + Math.round(cellPx * 0.22) + Math.round(subtitlePx * 0.82);
  const headerBottom = subtitleY - Math.round(subtitlePx * 0.82) + subtitleLines.length * subtitleLineH;

  /* 网格 */
  const gridY = headerBottom + Math.round(cellPx * 0.55) + topBand;
  const gridBottom = gridY + gridH;

  /* 板界线（pattern 局部格坐标；只取图案内部的板边界） */
  const boardLinesX: number[] = [];
  const boardLinesY: number[] = [];
  for (let k = 1; k < placement.boardsAcross; k++) {
    const local = k * board.cols - placement.offsetX;
    if (local > 0 && local < cols) boardLinesX.push(local);
  }
  for (let k = 1; k < placement.boardsDown; k++) {
    const local = k * board.rows - placement.offsetY;
    if (local > 0 && local < rows) boardLinesY.push(local);
  }

  /* 图例 / BOM */
  let cursor = gridBottom + sectionGap;
  let legend: AnnotatedPlan['legend'] = null;
  let bom: AnnotatedPlan['bom'] = null;

  const chipBase = Math.max(11, Math.round(cellPx * 0.29));
  const showLegend = opts.showLegend && colors.length > 0;
  const showBom = opts.showBom && colors.length > 0;

  if (showLegend) {
    const headingPx = sectionTitlePx;
    const metaPx = sectionMetaPx;
    const headingY = cursor + Math.round(headingPx * 0.85);
    const metaY = cursor + Math.round(headingPx * 0.78);
    const chipH = Math.max(24, Math.round(cellPx * 0.62));
    const chipGapY = Math.max(6, Math.round(cellPx * 0.17));
    const itemGap = Math.max(8, Math.round(cellPx * 0.28));
    const chipPad = Math.max(6, Math.round(cellPx * 0.14));
    const swatch = Math.max(12, Math.round(chipH * 0.62));
    const innerGap = Math.max(5, Math.round(cellPx * 0.12));
    const midGap = Math.max(4, Math.round(cellPx * 0.1));
    const chipsTop = headingY - Math.round(headingPx * 0.85) + Math.round(headingPx * 1.38);
    const chips: LegendChip[] = [];
    const colorMap = colorByCode(ctx);
    let x = padX;
    let row = 0;
    for (const u of colors) {
      const color: PaletteColor = resolveColor(colorMap, u.color.code);
      const codeW = estimateTextWidth(color.code, chipBase, { bold: true });
      const fixedW = chipPad * 2 + swatch + innerGap + codeW + midGap;
      const nameRaw = color.name || color.code;
      const nameMax = Math.max(24, innerW - fixedW);
      const nameText = truncateByEstimate(nameRaw, chipBase, nameMax);
      const nameW = estimateTextWidth(nameText, chipBase);
      const chipW = Math.min(innerW, fixedW + nameW);
      if (x > padX && x + chipW > padX + innerW) {
        x = padX;
        row++;
      }
      const y = chipsTop + row * (chipH + chipGapY);
      const swatchX = x + chipPad;
      const swatchY = y + Math.round((chipH - swatch) / 2);
      const codeX = swatchX + swatch + innerGap;
      const nameX = codeX + codeW + midGap;
      chips.push({
        x,
        y,
        w: chipW,
        h: chipH,
        swatchX,
        swatchY,
        swatchSize: swatch,
        codeX,
        codeW,
        nameX,
        nameW,
        textY: y + Math.round(chipH / 2) + 1,
        code: color.code,
        name: nameText,
        hex: color.hex,
        codePx: chipBase,
        namePx: chipBase,
      });
      x += chipW + itemGap;
    }
    const rowsCount = row + 1;
    const chipsH = rowsCount * chipH + (rowsCount - 1) * chipGapY;
    const sectionHeight = Math.round(headingPx * 1.38) + chipsH;
    legend = {
      heading: '图例',
      meta: `${stats.colorCount} 色 · 共 ${formatInt(stats.totalBeads)} 颗`,
      headingPx,
      metaPx,
      headingY,
      metaY,
      chips,
      sectionTop: cursor,
    };
    cursor += sectionHeight + sectionGap;
  }

  if (showBom) {
    const headingPx = sectionTitlePx;
    const metaPx = sectionMetaPx;
    const headingY = cursor + Math.round(headingPx * 0.85);
    const metaY = cursor + Math.round(headingPx * 0.78);
    const fontPx = Math.max(11, Math.round(cellPx * 0.3));
    const headPx = Math.max(10, Math.round(cellPx * 0.26));
    const rowH = Math.max(26, Math.round(cellPx * 0.72));
    const headerH = Math.max(22, Math.round(cellPx * 0.58));
    const colGap = Math.max(16, Math.round(cellPx * 0.5));
    const minColW = Math.max(320, Math.round(cellPx * 8.2));
    const colCount = Math.max(1, Math.min(3, Math.floor((innerW + colGap) / (minColW + colGap))));
    const colW = Math.floor((innerW - (colCount - 1) * colGap) / colCount);
    const rowsPerCol = Math.ceil(bomData.rows.length / colCount);
    const colPadX = Math.max(10, Math.round(cellPx * 0.28));
    const swatchSize = Math.max(14, Math.round(rowH * 0.62));
    const swatchGap = Math.max(6, Math.round(cellPx * 0.14));
    const hasOwned = bomData.summary.hasOwned;

    const fields: BomFields[] = [];
    for (let c = 0; c < colCount; c++) {
      const colX = padX + c * (colW + colGap);
      const contentX = colX + colPadX;
      const contentW = colW - colPadX * 2;
      const rem = contentW - (swatchSize + swatchGap);
      const frac = hasOwned
        ? { code: 0.17, name: 0.31, count: 0.14, share: 0.13, owned: 0.12, remain: 0.13 }
        : { code: 0.2, name: 0.44, count: 0.18, share: 0.18, owned: 0, remain: 0 };
      const edge = (acc: number) => contentX + swatchSize + swatchGap + Math.round(rem * acc);
      const e0 = edge(0);
      const e1 = edge(frac.code);
      const e2 = edge(frac.code + frac.name);
      const e3 = edge(frac.code + frac.name + frac.count);
      const e4 = edge(frac.code + frac.name + frac.count + frac.share);
      const e5 = edge(frac.code + frac.name + frac.count + frac.share + frac.owned);
      fields.push({
        contentX,
        contentW,
        swatchX: contentX,
        codeX: e0,
        codeW: e1 - e0,
        nameX: e1,
        nameW: e2 - e1,
        countX: e2,
        countW: e3 - e2,
        shareX: e3,
        shareW: e4 - e3,
        ownedX: hasOwned ? e4 : 0,
        ownedW: hasOwned ? e5 - e4 : 0,
        remainX: hasOwned ? e5 : 0,
        remainW: hasOwned ? contentX + contentW - e5 : 0,
      });
    }

    const tableTop = cursor + Math.round(headingPx * 1.38) + Math.round(cellPx * 0.08);
    const tableH = headerH + rowsPerCol * rowH;
    bom = {
      heading: '备料清单',
      meta: hasOwned
        ? `已有 ${formatInt(bomData.summary.ownedTotal ?? 0)} 颗 · 还差 ${formatInt(bomData.summary.remainingTotal ?? 0)} 颗`
        : '按用量降序 · 占比按颗数',
      headingPx,
      metaPx,
      headingY,
      metaY,
      tableTop,
      headerH,
      rowH,
      fontPx,
      headPx,
      cols: colCount,
      colW,
      colGap,
      rowsPerCol,
      rows: bomData.rows,
      hasOwned,
      swatchSize,
      fields,
      sectionTop: cursor,
    };
    cursor = tableTop + tableH + sectionGap;
  }

  /* 页脚 */
  const footerH = Math.max(28, Math.round(cellPx * 0.72));
  const footerY = cursor;
  const footerTextY = footerY + Math.round(footerH * 0.62);
  const height = footerY + footerH + padBottom;
  const footerLeft = `豆格 · 拼豆图纸转换器 · 生成于 ${formatDate(ctx.generatedAt)}`;
  const footerRight = `${cols}×${rows} 格 · ${cellPx} px/格`;

  return {
    cellPx,
    cols,
    rows,
    width,
    height,
    gridX,
    gridY,
    gridW,
    gridH,
    padX,
    padTop,
    padBottom,
    innerW,
    leftBand,
    topBand,
    eyebrowLeft,
    eyebrowRight,
    eyebrowPx,
    eyebrowY,
    titleText,
    titlePx,
    titleY,
    subtitleLines,
    subtitlePx,
    subtitleLineH,
    subtitleY,
    labelPx,
    showCodes: opts.showCodes,
    showCoordinates: opts.showCoordinates,
    showGrid: opts.showGrid,
    showBoardLines: opts.showBoardLines,
    boardLinesX,
    boardLinesY,
    legend,
    bom,
    footerY,
    footerH,
    footerTextY,
    footerPx,
    footerLeft,
    footerRight,
  };
}

/* ------------------------------------------------------------------ 尺寸预算 */

/**
 * 计算 PNG 最终输出尺寸（含自动缩放），不触碰 DOM。
 *
 * 预算规则：单边 ≤ 16000px，总像素 ≤ 48MP；超限时等比降低每格像素数
 * （annotated 每次重排以同时收缩图例/BOM 文字；blocks/hardware 直接按上限取整）。
 */
export function planPngOutput(
  ctx: ExportContext,
  optsIn: Partial<PngOptions> | PngOptions,
): PngPlan {
  assertExportContext(ctx);
  const options = normalizePngOptions(optsIn);
  const warnings: string[] = [];
  const pattern = ctx.pattern;
  const placement = ctx.placement;

  if (options.kind === 'hardware') {
    const requested = Math.max(2, Math.min(64, Math.round(options.cellPx) || 24));
    const quiet = options.quietZoneCells;
    const cellsW = placement.workspaceWidth + quiet * 2;
    const cellsH = placement.workspaceHeight + quiet * 2;
    const maxBySide = Math.max(1, Math.floor(PNG_MAX_SIDE / Math.max(cellsW, cellsH)));
    const maxByPixels = Math.max(1, Math.floor(Math.sqrt(PNG_MAX_PIXELS / (cellsW * cellsH))));
    const cellPx = Math.max(1, Math.min(requested, maxBySide, maxByPixels));
    const fiducialsDrawn = options.fiducials && quiet > 0;
    if (cellPx !== requested) {
      warnings.push(
        `输出尺寸超出预算（单边 ≤ ${PNG_MAX_SIDE}px / ${Math.round(PNG_MAX_PIXELS / 1e6)}MP），每格已从 ${requested}px 自动调整为 ${cellPx}px。`,
      );
    }
    if (options.fiducials && quiet === 0) {
      warnings.push('静区为 0 格，四角定位标记无处安放（已跳过）；建议静区 ≥ 1 格。');
    }
    const hardware: HardwarePlan = {
      cellPx,
      quiet,
      cellsW,
      cellsH,
      width: cellsW * cellPx,
      height: cellsH * cellPx,
      workspaceX: quiet,
      workspaceY: quiet,
      fiducialsDrawn,
      emptyCells: options.emptyCells,
    };
    return {
      kind: 'hardware',
      requestedCellPx: requested,
      cellPx,
      width: hardware.width,
      height: hardware.height,
      scaled: cellPx !== requested,
      warnings,
      options,
      hardware,
    };
  }

  if (options.kind === 'blocks') {
    const requested = Math.max(2, Math.min(128, Math.round(options.cellPx) || 48));
    const w = pattern.width;
    const h = pattern.height;
    const maxBySide = Math.max(1, Math.floor(PNG_MAX_SIDE / Math.max(w, h)));
    const maxByPixels = Math.max(1, Math.floor(Math.sqrt(PNG_MAX_PIXELS / (w * h))));
    const cellPx = Math.max(1, Math.min(requested, maxBySide, maxByPixels));
    if (cellPx !== requested) {
      warnings.push(
        `输出尺寸超出预算（单边 ≤ ${PNG_MAX_SIDE}px / ${Math.round(PNG_MAX_PIXELS / 1e6)}MP），每格已从 ${requested}px 自动调整为 ${cellPx}px。`,
      );
    }
    return {
      kind: 'blocks',
      requestedCellPx: requested,
      cellPx,
      width: w * cellPx,
      height: h * cellPx,
      scaled: cellPx !== requested,
      warnings,
      options,
    };
  }

  /* annotated：边排边算，超预算时整体收缩后重排 */
  const requested = Math.max(8, Math.min(128, Math.round(options.cellPx) || 48));
  let cellPx = requested;
  let plan = buildAnnotatedPlan(ctx, { ...options, cellPx }, cellPx);
  for (let iter = 0; iter < 10; iter++) {
    const w = plan.width;
    const h = plan.height;
    const scale = Math.min(
      1,
      PNG_MAX_SIDE / w,
      PNG_MAX_SIDE / h,
      Math.sqrt(PNG_MAX_PIXELS / (w * h)),
    );
    if (scale >= 0.999) break;
    const next = Math.max(6, Math.floor(cellPx * scale));
    if (next === cellPx) break;
    cellPx = next;
    plan = buildAnnotatedPlan(ctx, { ...options, cellPx }, cellPx);
  }
  if (cellPx !== requested) {
    warnings.push(
      `输出尺寸超出预算（单边 ≤ ${PNG_MAX_SIDE}px / ${Math.round(PNG_MAX_PIXELS / 1e6)}MP），每格已从 ${requested}px 自动调整为 ${cellPx}px。`,
    );
  }
  if (options.showCodes && cellPx < 12) {
    warnings.push('每格像素较小（< 12px），格内色号可能被省略或难以辨认；建议提高每格像素。');
  }
  if (
    plan.width > PNG_MAX_SIDE ||
    plan.height > PNG_MAX_SIDE ||
    plan.width * plan.height > PNG_MAX_PIXELS
  ) {
    warnings.push('当前图纸与色号过多，输出已接近画布上限；建议减少色号、拆分图纸或改用 SVG / PDF。');
  }
  return {
    kind: 'annotated',
    requestedCellPx: requested,
    cellPx,
    width: plan.width,
    height: plan.height,
    scaled: cellPx !== requested,
    warnings,
    options,
    annotated: plan,
  };
}

/** 文案辅助：用于弹窗里的色号标签色（与 PNG 内色号文字一致） */
export function codeTextColor(hex: string): string {
  return readableTextColor(hex);
}
