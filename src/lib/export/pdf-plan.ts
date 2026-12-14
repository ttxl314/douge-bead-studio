// SPDX-License-Identifier: MIT
/**
 * PDF 打印包：选项、分页计划与页数预估（纯逻辑，不依赖 Canvas / DOM）。
 *
 * `estimatePdf` 与 `buildPdf` 共用 `planPdf` 生成的分页计划，确保页数、方向、
 * 每页覆盖的板/行列范围完全一致。
 */
import type {
  ExportContext,
  PatternStats,
  UsedColor,
} from '../../types';
import {
  boardLabel,
  getBoardTiles,
  type WorkspaceTile,
} from '../layout';
import { getPatternStats } from '../pattern';
import {
  assertExportContext,
  buildBomData,
  resolveGeneratedAt,
  type BomData,
} from './common';

/* ------------------------------------------------------------------ 类型 */

export type Paper = 'a4' | 'a3';
export type PdfOrientation = 'auto' | 'portrait' | 'landscape';
export type PdfScaleMode = 'actual' | 'fit';

export interface PdfOptions {
  paper: Paper;
  orientation: PdfOrientation;
  scaleMode: PdfScaleMode;
  /** scaleMode=actual 时的放大倍数（1=1:1） */
  enlarge: 1 | 1.5 | 2;
  /** true: 一页一块板；false: fit=整图一页，actual=按可打印区域分页 */
  boardPaging: boolean;
  showCodes: boolean;
  showCoordinates: boolean;
  includeCover: boolean;
  includeBom: boolean;
  includeColorSteps: boolean;
  /** 每页几个色号，默认 6 */
  colorStepGroupSize: number;
  /** 封面附原图缩略图 */
  includeSource: boolean;
}

export interface PdfEstimate {
  pages: number;
  coverPages: number;
  bomPages: number;
  patternPages: number;
  colorStepPages: number;
  paper: Paper;
  orientation: 'portrait' | 'landscape';
  warnings: string[];
}

export const DEFAULT_PDF_OPTIONS: PdfOptions = {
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
};

export const PDF_DPI = 300;
export const PDF_MM_PER_INCH = 25.4;
export const PDF_MAX_PAGES = 200;
export const PDF_WARN_PAGES = 30;

/** 毫米 → 300DIP 像素 */
export function pdfMmToPx(mm: number): number {
  return (mm / PDF_MM_PER_INCH) * PDF_DPI;
}

/** 300DIP 像素 → 毫米 */
export function pdfPxToMm(px: number): number {
  return (px / PDF_DPI) * PDF_MM_PER_INCH;
}

/** 页图坐标带：上（列号）/ 左（行号）占用的毫米数 */
export const PDF_PAGE = {
  gridBandTop: 6.5,
  gridBandLeft: 8,
  gridPadRight: 1.5,
  gridPadBottom: 1.5,
} as const;

/**
 * 实际版心（mm）：
 * - 左右边距 12；页眉 12–21（9mm）；版心 y=24；页脚 14mm（底部留 12mm、与版心间隔 2mm）；
 * - A4 竖：版心 186×245；A4 横：273×158；A3 竖：273×368；A3 横：396×245。
 */
export const PDF_BODY = {
  x: 12,
  y: 24,
  marginX: 12,
  marginTop: 12,
  marginBottom: 12,
  footerH: 14,
  footerGap: 2,
  headerH: 9,
  bodyGap: 3,
} as const;

export const PDF_BOM_LAYOUT = {
  summaryH: 14,
  headerH: 7,
  rowH: 6.6,
  colGap: 8,
  minColW: 92,
  colPadX: 3,
  swatchSize: 4.8,
} as const;

const PAPER_SIZES: Record<Paper, { width: number; height: number }> = {
  a4: { width: 210, height: 297 },
  a3: { width: 297, height: 420 },
};

export type ResolvedOrientation = 'portrait' | 'landscape';

export interface NormalizedPdfOptions extends Omit<PdfOptions, 'enlarge' | 'colorStepGroupSize'> {
  enlarge: 1 | 1.5 | 2;
  colorStepGroupSize: number;
}

export function normalizePdfOptions(input: Partial<PdfOptions> | undefined): NormalizedPdfOptions {
  const src = input ?? {};
  const paper: Paper = src.paper === 'a3' ? 'a3' : 'a4';
  const orientation: PdfOrientation =
    src.orientation === 'portrait' || src.orientation === 'landscape' || src.orientation === 'auto'
      ? src.orientation
      : 'auto';
  const scaleMode: PdfScaleMode = src.scaleMode === 'fit' ? 'fit' : 'actual';
  const enlargeRaw = Number(src.enlarge ?? 1);
  const enlarge: 1 | 1.5 | 2 = enlargeRaw === 2 ? 2 : enlargeRaw === 1.5 ? 1.5 : 1;
  const groupRaw = Number(src.colorStepGroupSize ?? 6);
  const colorStepGroupSize = Number.isFinite(groupRaw)
    ? Math.max(1, Math.min(24, Math.round(groupRaw)))
    : 6;
  return {
    paper,
    orientation,
    scaleMode,
    enlarge,
    boardPaging: src.boardPaging ?? true,
    showCodes: src.showCodes ?? true,
    showCoordinates: src.showCoordinates ?? true,
    includeCover: src.includeCover ?? true,
    includeBom: src.includeBom ?? true,
    includeColorSteps: src.includeColorSteps ?? false,
    colorStepGroupSize,
    includeSource: src.includeSource ?? true,
  };
}

export interface PdfPageGeom {
  pageWidthMm: number;
  pageHeightMm: number;
  headerY: number;
  headerH: number;
  body: { x: number; y: number; width: number; height: number };
  /** 页图网格可用区域（版心扣除坐标带） */
  grid: { x: number; y: number; width: number; height: number };
  footerY: number;
  footerH: number;
  marginX: number;
  marginTop: number;
  marginBottom: number;
}

export function pdfGeomFor(paper: Paper, orientation: ResolvedOrientation): PdfPageGeom {
  const base = PAPER_SIZES[paper];
  const pageWidthMm = orientation === 'portrait' ? base.width : base.height;
  const pageHeightMm = orientation === 'portrait' ? base.height : base.width;
  const body = {
    x: PDF_BODY.x,
    y: PDF_BODY.y,
    width: pageWidthMm - PDF_BODY.marginX * 2,
    height: pageHeightMm - PDF_BODY.y - PDF_BODY.footerH - PDF_BODY.footerGap - PDF_BODY.marginBottom,
  };
  const grid = {
    x: body.x + PDF_PAGE.gridBandLeft,
    y: body.y + PDF_PAGE.gridBandTop,
    width: body.width - PDF_PAGE.gridBandLeft - PDF_PAGE.gridPadRight,
    height: body.height - PDF_PAGE.gridBandTop - PDF_PAGE.gridPadBottom,
  };
  return {
    pageWidthMm,
    pageHeightMm,
    headerY: PDF_BODY.marginTop,
    headerH: PDF_BODY.headerH,
    body,
    grid,
    footerY: pageHeightMm - PDF_BODY.marginBottom - PDF_BODY.footerH,
    footerH: PDF_BODY.footerH,
    marginX: PDF_BODY.marginX,
    marginTop: PDF_BODY.marginTop,
    marginBottom: PDF_BODY.marginBottom,
  };
}

export type PatternPageLayout = 'board' | 'fit' | 'area';

export interface PdfPatternPage {
  kind: 'pattern';
  /** 1 起的 PDF 页码 */
  pageNo: number;
  /** 0 起的图案页序号 */
  index: number;
  /** 该页覆盖的工作区格范围 */
  tile: { x: number; y: number; width: number; height: number };
  layout: PatternPageLayout;
  /** true = 缩放到页面（非 1:1）；false = 实际尺寸 */
  fit: boolean;
  /** 每格毫米数（该页实际使用值） */
  cellMm: number;
  /** 该页涉及的板标签（行优先） */
  boardLabels: string[];
  rowFrom: number;
  rowTo: number;
  colFrom: number;
  colTo: number;
  /** 页面徽标 / 区域标签，如 "板 A1" / "整图" / "区域 1 / 4" */
  badge: string;
  tileLabel: string;
  /** 该页内实际包含的图案范围（工作区 1 起）；null 表示本页无图案 */
  patternCoverage: { rowFrom: number; rowTo: number; colFrom: number; colTo: number } | null;
  /** 相邻页的 PDF 页码（仅按区域分页时有值） */
  neighbors: { left?: number; right?: number; up?: number; down?: number };
  /** 该页边界是否切在拼豆板内部（需要裁切/拼接） */
  hasCutEdge: boolean;
  /** 本页是否没有图案（留白板位） */
  emptyBoard: boolean;
  /** 在区域分页网格中的位置 */
  gridPos?: { col: number; row: number; cols: number; rows: number };
}

export interface PatternPlanSummary {
  mode: PatternPageLayout;
  pages: PdfPatternPage[];
  fallbackToArea: boolean;
  cellMm: number;
  colsPerPage?: number;
  rowsPerPage?: number;
  warnings: string[];
}

export interface PdfBomPlan {
  enabled: boolean;
  pages: number;
  pageNos: number[];
  cols: number;
  rowsPerPage: number;
  rowH: number;
  headerH: number;
  colorCount: number;
}

export interface PdfColorStepGroup {
  index: number;
  pageNo: number;
  colors: UsedColor[];
  count: number;
}

export interface PdfColorStepPlan {
  enabled: boolean;
  pages: number;
  groupSize: number;
  groups: PdfColorStepGroup[];
}

export interface PdfPlan {
  paper: Paper;
  orientation: ResolvedOrientation;
  pageWidthMm: number;
  pageHeightMm: number;
  pageWpx: number;
  pageHpx: number;
  geom: PdfPageGeom;
  opts: NormalizedPdfOptions;
  stats: PatternStats;
  bomData: BomData;
  generatedAt: string;
  cover: { enabled: boolean; pageNo: number | null };
  pattern: PatternPlanSummary;
  bomPlan: PdfBomPlan;
  colorSteps: PdfColorStepPlan;
  totalPages: number;
  warnings: string[];
}

/* ------------------------------------------------------------------ 工具 */

function range(start: number, count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(start + i);
  return out;
}

function boardsInRange(
  ctx: ExportContext,
  x: number,
  y: number,
  width: number,
  height: number,
): string[] {
  const pl = ctx.placement;
  const board = pl.board;
  if (width <= 0 || height <= 0) return [];
  const c0 = Math.max(0, Math.floor(x / board.cols));
  const c1 = Math.min(pl.boardsAcross - 1, Math.floor((x + width - 1) / board.cols));
  const r0 = Math.max(0, Math.floor(y / board.rows));
  const r1 = Math.min(pl.boardsDown - 1, Math.floor((y + height - 1) / board.rows));
  const out: string[] = [];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) out.push(boardLabel(c, r));
  }
  return out;
}

function coverageFor(
  ctx: ExportContext,
  x: number,
  y: number,
  width: number,
  height: number,
): PdfPatternPage['patternCoverage'] {
  const pl = ctx.placement;
  const px0 = Math.max(x, pl.offsetX);
  const px1 = Math.min(x + width, pl.offsetX + ctx.pattern.width);
  const py0 = Math.max(y, pl.offsetY);
  const py1 = Math.min(y + height, pl.offsetY + ctx.pattern.height);
  if (px1 <= px0 || py1 <= py0) return null;
  return {
    colFrom: px0 + 1,
    colTo: px1,
    rowFrom: py0 + 1,
    rowTo: py1,
  };
}

function isAlignedToBoards(ctx: ExportContext, x: number, y: number, width: number, height: number): boolean {
  const board = ctx.placement.board;
  return (
    x % board.cols === 0 &&
    y % board.rows === 0 &&
    (x + width) % board.cols === 0 &&
    (y + height) % board.rows === 0
  );
}

function buildPage(
  ctx: ExportContext,
  coverPages: number,
  index: number,
  tile: { x: number; y: number; width: number; height: number },
  layout: PatternPageLayout,
  fit: boolean,
  cellMm: number,
  neighbors: PdfPatternPage['neighbors'],
  gridPos?: PdfPatternPage['gridPos'],
): PdfPatternPage {
  const labels = boardsInRange(ctx, tile.x, tile.y, tile.width, tile.height);
  const coverage = coverageFor(ctx, tile.x, tile.y, tile.width, tile.height);
  return {
    kind: 'pattern',
    pageNo: coverPages + index + 1,
    index,
    tile,
    layout,
    fit,
    cellMm,
    boardLabels: labels,
    rowFrom: tile.y + 1,
    rowTo: tile.y + tile.height,
    colFrom: tile.x + 1,
    colTo: tile.x + tile.width,
    badge: '',
    tileLabel: '',
    patternCoverage: coverage,
    neighbors,
    hasCutEdge: !isAlignedToBoards(ctx, tile.x, tile.y, tile.width, tile.height),
    emptyBoard: coverage === null,
    gridPos,
  };
}

/* ------------------------------------------------------------------ 图案页分页 */

/**
 * 按区域（可打印区域）分页：适用于 actual 溢出 / boardPaging=false 的 actual。
 * 页边界按 grid 可用区域能容纳的整格数切分；页与页之间不重叠，行列范围明确标注。
 */
function planAreaPages(
  ctx: ExportContext,
  cellMmIn: number,
  geom: PdfPageGeom,
  coverPages: number,
  warnings: string[],
): { pages: PdfPatternPage[]; cellMm: number; colsPerPage: number; rowsPerPage: number } {
  const pl = ctx.placement;
  const wsW = pl.workspaceWidth;
  const wsH = pl.workspaceHeight;
  const grid = geom.grid;
  let cellMm = cellMmIn;
  if (cellMm > grid.width || cellMm > grid.height) {
    const next = Math.min(cellMm, grid.width, grid.height);
    warnings.push(
      `当前每格 ${cellMm.toFixed(2)} mm 超过可打印区域（${grid.width.toFixed(1)}×${grid.height.toFixed(1)} mm），已自动缩小为 ${next.toFixed(2)} mm/格 以保证打印。`,
    );
    cellMm = next;
  }
  const colsPerPage = Math.max(1, Math.floor((grid.width + 1e-6) / cellMm));
  const rowsPerPage = Math.max(1, Math.floor((grid.height + 1e-6) / cellMm));
  // 区域分页不是按板分页，只覆盖图案实际占用的范围，避免把单板适配的空白边距
  // 或自由尺寸多出的空钉位印成整页空白。页坐标仍使用工作区坐标（便于对板/对位）。
  let xStart = Math.max(0, Math.min(pl.offsetX, wsW - pl.patternWidth));
  let yStart = Math.max(0, Math.min(pl.offsetY, wsH - pl.patternHeight));
  let spanW = Math.min(pl.patternWidth, wsW - xStart);
  let spanH = Math.min(pl.patternHeight, wsH - yStart);
  // 若整块工作区（含板内留边/空钉位）本身能放进一页，则保留整板上下文（不产生裁切边）；
  // 否则只覆盖图案实际范围，避免把空白边距印成整页空白。
  const workspaceFitsOnePage =
    wsW <= colsPerPage && wsH <= rowsPerPage && spanW <= colsPerPage && spanH <= rowsPerPage;
  if (workspaceFitsOnePage) {
    xStart = 0;
    yStart = 0;
    spanW = wsW;
    spanH = wsH;
  }
  const nCols = Math.max(1, Math.ceil(spanW / colsPerPage));
  const nRows = Math.max(1, Math.ceil(spanH / rowsPerPage));
  const pages: PdfPatternPage[] = [];
  for (let r = 0; r < nRows; r++) {
    for (let c = 0; c < nCols; c++) {
      const x = xStart + c * colsPerPage;
      const y = yStart + r * rowsPerPage;
      const width = Math.min(colsPerPage, xStart + spanW - x);
      const height = Math.min(rowsPerPage, yStart + spanH - y);
      const idx = pages.length;
      const pageNo = coverPages + idx + 1;
      const neighbors = {
        left: c > 0 ? pageNo - 1 : undefined,
        right: c < nCols - 1 ? pageNo + 1 : undefined,
        up: r > 0 ? pageNo - nCols : undefined,
        down: r < nRows - 1 ? pageNo + nCols : undefined,
      };
      pages.push(
        buildPage(ctx, coverPages, idx, { x, y, width, height }, 'area', false, cellMm, neighbors, {
          col: c,
          row: r,
          cols: nCols,
          rows: nRows,
        }),
      );
    }
  }
  const single = pages.length === 1 && workspaceFitsOnePage;
  pages.forEach((p, i) => {
    if (single) {
      p.badge = '整图';
      p.tileLabel = '整图';
    } else {
      p.badge = `区域 ${i + 1} / ${pages.length}`;
      p.tileLabel = `区域 ${i + 1} / ${pages.length}`;
    }
  });
  return { pages, cellMm, colsPerPage, rowsPerPage };
}

/** 生成图案页计划（不含封面/BOM/分色） */
export function planPatternPages(
  ctx: ExportContext,
  opts: NormalizedPdfOptions,
  geom: PdfPageGeom,
  coverPages: number,
): PatternPlanSummary {
  const pl = ctx.placement;
  const board = pl.board;
  const tiles: WorkspaceTile[] = getBoardTiles(pl);
  const wsW = pl.workspaceWidth;
  const wsH = pl.workspaceHeight;
  const warnings: string[] = [];
  const actualCellMm = board.pitchMm * opts.enlarge;

  /* ---------------- fit：缩放模式 ---------------- */
  if (opts.scaleMode === 'fit') {
    if (opts.boardPaging && tiles.length > 0) {
      const pages: PdfPatternPage[] = tiles.map((t, i) => {
        const cellMm = Math.min(geom.grid.width / t.width, geom.grid.height / t.height);
        const p = buildPage(
          ctx,
          coverPages,
          i,
          { x: t.x, y: t.y, width: t.width, height: t.height },
          'board',
          true,
          cellMm,
          {},
        );
        p.badge = `板 ${t.label}`;
        p.tileLabel = `板 ${t.label}`;
        return p;
      });
      return {
        mode: 'board',
        pages,
        fallbackToArea: false,
        cellMm: pages[0]?.cellMm ?? actualCellMm,
        warnings,
      };
    }
    const cellMm = Math.min(geom.grid.width / wsW, geom.grid.height / wsH);
    const page = buildPage(
      ctx,
      coverPages,
      0,
      { x: 0, y: 0, width: wsW, height: wsH },
      'fit',
      true,
      cellMm,
      {},
    );
    page.badge = '整图';
    page.tileLabel = '整图';
    return {
      mode: 'fit',
      pages: [page],
      fallbackToArea: false,
      cellMm,
      warnings,
    };
  }

  /* ---------------- actual：1:1 / 放大 ---------------- */
  if (opts.boardPaging && tiles.length > 0) {
    const fitsAll = tiles.every(
      (t) =>
        t.width * actualCellMm <= geom.grid.width + 1e-6 &&
        t.height * actualCellMm <= geom.grid.height + 1e-6,
    );
    if (fitsAll) {
      const pages: PdfPatternPage[] = tiles.map((t, i) => {
        const p = buildPage(
          ctx,
          coverPages,
          i,
          { x: t.x, y: t.y, width: t.width, height: t.height },
          'board',
          false,
          actualCellMm,
          {},
        );
        p.badge = `板 ${t.label}`;
        p.tileLabel = `板 ${t.label}`;
        return p;
      });
      return {
        mode: 'board',
        pages,
        fallbackToArea: false,
        cellMm: actualCellMm,
        warnings,
      };
    }
    /* 1:1 单板超过可打印区 → 回退为按可打印区域分页 */
    const area = planAreaPages(ctx, actualCellMm, geom, coverPages, warnings);
    const worst = tiles.reduce(
      (acc, t) => ({
        w: Math.max(acc.w, t.width),
        h: Math.max(acc.h, t.height),
      }),
      { w: 0, h: 0 },
    );
    // A3 是否能把最宽/最高的单板放下（1:1 或当前放大倍数）？104×104@2.6mm、58×58@5mm 在 A3 也放不下。
    const a3Fits =
      opts.paper !== 'a3' &&
      (['portrait', 'landscape'] as const).some((o) => {
        const g = pdfGeomFor('a3', o).grid;
        return (
          worst.w * actualCellMm <= g.width + 1e-6 &&
          worst.h * actualCellMm <= g.height + 1e-6
        );
      });
    const hint =
      opts.paper === 'a3'
        ? '建议改用“适应页面”或减少放大倍数。'
        : a3Fits
          ? '如需改回一页一块板，请换 A3 或改用“适应页面”。'
          : '换 A3 也放不下，请改用“适应页面”、减少放大倍数，或接受按可打印区域分页。';
    warnings.unshift(
      `1:1 打印时单板 ${worst.w}×${worst.h} 格（${(worst.w * actualCellMm).toFixed(2)}×${(worst.h * actualCellMm).toFixed(2)} mm）超出 ${opts.paper.toUpperCase()} 可打印区域（${geom.grid.width.toFixed(1)}×${geom.grid.height.toFixed(1)} mm），已自动回退为按可打印区域分页（共 ${area.pages.length} 页）；${hint}`,
    );
    return {
      mode: 'area',
      pages: area.pages,
      fallbackToArea: true,
      cellMm: area.cellMm,
      colsPerPage: area.colsPerPage,
      rowsPerPage: area.rowsPerPage,
      warnings,
    };
  }

  const area = planAreaPages(ctx, actualCellMm, geom, coverPages, warnings);
  return {
    mode: 'area',
    pages: area.pages,
    fallbackToArea: false,
    cellMm: area.cellMm,
    colsPerPage: area.colsPerPage,
    rowsPerPage: area.rowsPerPage,
    warnings,
  };
}

/* ------------------------------------------------------------------ 方向选择 */

function contentAspect(ctx: ExportContext, opts: NormalizedPdfOptions, plan: PatternPlanSummary): number {
  const board = ctx.placement.board;
  if (opts.boardPaging && plan.mode === 'board') return board.cols / board.rows;
  return ctx.placement.workspaceWidth / ctx.placement.workspaceHeight;
}

function pickOrientation(
  ctx: ExportContext,
  opts: NormalizedPdfOptions,
  portrait: { plan: PatternPlanSummary; geom: PdfPageGeom },
  landscape: { plan: PatternPlanSummary; geom: PdfPageGeom },
): { orientation: ResolvedOrientation; plan: PatternPlanSummary; geom: PdfPageGeom } {
  const pCount = portrait.plan.pages.length;
  const lCount = landscape.plan.pages.length;
  if (pCount !== lCount) {
    return pCount < lCount
      ? { orientation: 'portrait', ...portrait }
      : { orientation: 'landscape', ...landscape };
  }
  const aspect = contentAspect(ctx, opts, portrait.plan);
  const bodyP = portrait.geom.body.width / portrait.geom.body.height;
  const bodyL = landscape.geom.body.width / landscape.geom.body.height;
  const dP = Math.abs(Math.log(aspect / bodyP));
  const dL = Math.abs(Math.log(aspect / bodyL));
  if (dL + 1e-9 < dP) return { orientation: 'landscape', ...landscape };
  return { orientation: 'portrait', ...portrait };
}

/* ------------------------------------------------------------------ 主计划 */

export function planPdf(ctx: ExportContext, optsIn?: Partial<PdfOptions>): PdfPlan {
  assertExportContext(ctx);
  const opts = normalizePdfOptions(optsIn);
  const stats = getPatternStats(ctx.pattern, ctx.palette);
  const bomData = buildBomData(ctx);
  const coverEnabled = opts.includeCover;
  const coverPages = coverEnabled ? 1 : 0;
  const warnings: string[] = [];

  /* 方向：auto 时分别试排竖/横，取页数更少者；平手时取版心比例更贴近内容者 */
  let orientation: ResolvedOrientation;
  let geom: PdfPageGeom;
  let pattern: PatternPlanSummary;
  if (opts.orientation === 'auto') {
    const gp = pdfGeomFor(opts.paper, 'portrait');
    const gl = pdfGeomFor(opts.paper, 'landscape');
    const pp = planPatternPages(ctx, opts, gp, coverPages);
    const pl = planPatternPages(ctx, opts, gl, coverPages);
    const picked = pickOrientation(ctx, opts, { plan: pp, geom: gp }, { plan: pl, geom: gl });
    orientation = picked.orientation;
    geom = picked.geom;
    pattern = picked.plan;
  } else {
    orientation = opts.orientation;
    geom = pdfGeomFor(opts.paper, orientation);
    pattern = planPatternPages(ctx, opts, geom, coverPages);
  }
  warnings.push(...pattern.warnings);

  /* BOM 计划 */
  const colorCount = bomData.rows.length;
  const bomCols = Math.max(1, Math.min(4, Math.floor(geom.body.width / PDF_BOM_LAYOUT.minColW)));
  const bomRowsPerPage = Math.max(
    1,
    Math.floor(
      (geom.body.height - PDF_BOM_LAYOUT.summaryH - PDF_BOM_LAYOUT.headerH) /
        PDF_BOM_LAYOUT.rowH,
    ),
  );
  const bomEnabled = opts.includeBom && colorCount > 0;
  const bomPages = bomEnabled ? Math.ceil(colorCount / (bomCols * bomRowsPerPage)) : 0;
  const bomStart = coverPages + pattern.pages.length + 1;
  const bomPlan: PdfBomPlan = {
    enabled: bomEnabled,
    pages: bomPages,
    pageNos: range(bomStart, bomPages),
    cols: bomCols,
    rowsPerPage: bomRowsPerPage,
    rowH: PDF_BOM_LAYOUT.rowH,
    headerH: PDF_BOM_LAYOUT.headerH,
    colorCount,
  };

  /* 分色施工图计划 */
  const groupSize = opts.colorStepGroupSize;
  const colorStepEnabled = opts.includeColorSteps && stats.colorCount > 0;
  const stepStart = bomStart + bomPages;
  const groups: PdfColorStepGroup[] = [];
  if (colorStepEnabled) {
    for (let i = 0; i < stats.usedColors.length; i += groupSize) {
      const colors = stats.usedColors.slice(i, i + groupSize);
      groups.push({
        index: groups.length,
        pageNo: stepStart + groups.length,
        colors,
        count: colors.reduce((sum, c) => sum + c.count, 0),
      });
    }
  }
  const colorSteps: PdfColorStepPlan = {
    enabled: colorStepEnabled,
    pages: groups.length,
    groupSize,
    groups,
  };

  const totalPages = coverPages + pattern.pages.length + bomPages + groups.length;

  /* 提示信息 */
  if (opts.scaleMode === 'fit' && opts.enlarge !== 1) {
    warnings.push('已选择“适应页面”，放大倍数不生效（每页按版心自动缩放）。');
  }
  const emptyTiles = pattern.pages.filter((p) => p.emptyBoard).length;
  if (emptyTiles > 0) {
    warnings.push(`有 ${emptyTiles} 块板页不含图案（留白板位），仍会输出以保持拼板对齐。`);
  }
  if (stats.totalBeads === 0) {
    warnings.push('当前图纸为空（0 颗豆），图案页仅显示空白板位。');
  }
  if (opts.includeBom && colorCount === 0) {
    warnings.push('当前图纸为空，未生成备料清单（BOM）页。');
  }
  if (opts.includeColorSteps && stats.colorCount === 0) {
    warnings.push('当前图纸为空，未生成分色施工图。');
  }
  if (opts.includeSource && opts.includeCover && !ctx.sourceDataUrl) {
    warnings.push('未提供原图（sourceDataUrl），封面将不含原图缩略图。');
  }
  if (opts.includeSource && !opts.includeCover) {
    warnings.push('未生成封面，原图缩略图不会输出。');
  }
  if (totalPages > PDF_WARN_PAGES) {
    warnings.push(
      `预计共 ${totalPages} 页，超过 ${PDF_WARN_PAGES} 页：建议改用 A3、降低放大倍数、关闭分色施工图或减少拼豆板数量，以减轻打印负担。`,
    );
  }
  if (totalPages > PDF_MAX_PAGES) {
    warnings.push(
      `预计共 ${totalPages} 页，超过单次生成上限 ${PDF_MAX_PAGES} 页，无法生成；请降低规模或改用“适应页面”。`,
    );
  }

  const pageWidthMm = geom.pageWidthMm;
  const pageHeightMm = geom.pageHeightMm;
  const generatedAt = resolveGeneratedAt(ctx.generatedAt);

  return {
    paper: opts.paper,
    orientation,
    pageWidthMm,
    pageHeightMm,
    pageWpx: Math.round(pdfMmToPx(pageWidthMm)),
    pageHpx: Math.round(pdfMmToPx(pageHeightMm)),
    geom,
    opts,
    stats,
    bomData,
    generatedAt,
    cover: { enabled: coverEnabled, pageNo: coverEnabled ? 1 : null },
    pattern,
    bomPlan,
    colorSteps,
    totalPages,
    warnings,
  };
}

/**
 * 预估 PDF 页数、方向与提示（不依赖 Canvas / DOM，可在 node 中直接调用）。
 * 与 `buildPdf` 共用同一份分页计划，页数一致。
 */
export function estimatePdf(ctx: ExportContext, optsIn?: Partial<PdfOptions>): PdfEstimate {
  const plan = planPdf(ctx, optsIn);
  return {
    pages: plan.totalPages,
    coverPages: plan.cover.enabled ? 1 : 0,
    bomPages: plan.bomPlan.pages,
    patternPages: plan.pattern.pages.length,
    colorStepPages: plan.colorSteps.pages,
    paper: plan.paper,
    orientation: plan.orientation,
    warnings: plan.warnings,
  };
}
