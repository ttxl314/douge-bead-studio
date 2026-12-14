// SPDX-License-Identifier: MIT
/**
 * PNG 导出渲染器（浏览器 Canvas）。
 *
 * 三种 kind：
 * - annotated：标注图纸（pattern 本体 W×H，含标题、行列坐标、色号、图例与 BOM）；
 * - blocks：纯色块（无文字；可带网格/板线；空单元格透明/白/哑光）；
 * - hardware：硬件识别底图（workspace 尺寸 + 静区 + 四角定位标记；无文字、无网格、无抗锯齿）。
 *
 * 纯尺寸预算与布局规划在 `png-plan.ts`，本文件只负责真正绘制。
 */
import type { ExportContext, PaletteColor } from '../../types';
import { colorMap } from '../pattern';
import { readableTextColor } from '../color';
import {
  FONT_SANS,
  FONT_SERIF,
  awaitFontsReady,
  canvasAvailable,
  canvasToBlob,
  createCanvas2D,
  fillRoundedRect,
  setFont,
  strokeRoundedRect,
} from './canvas';
import {
  assertExportContext,
  colorByCode,
  formatInt,
  formatShare,
  resolveColor,
} from './common';
import {
  DEFAULT_BLOCKS_PNG_OPTIONS,
  DEFAULT_HARDWARE_PNG_OPTIONS,
  DEFAULT_PNG_OPTIONS,
  EMPTY_CELL_OPTIONS,
  MATTE_HEX,
  PNG_MAX_PIXELS,
  PNG_MAX_SIDE,
  buildAnnotatedPlan,
  codeTextColor,
  normalizePngOptions,
  planPngOutput,
  type AnnotatedPlan,
  type BomFields,
  type HardwarePlan,
  type LegendChip,
  type PngKind,
  type PngOptions,
  type PngPlan,
} from './png-plan';
import { estimateTextWidth, truncateByEstimate } from './text';

export type { PngKind, PngOptions, PngPlan } from './png-plan';
export {
  DEFAULT_BLOCKS_PNG_OPTIONS,
  DEFAULT_HARDWARE_PNG_OPTIONS,
  DEFAULT_PNG_OPTIONS,
  EMPTY_CELL_OPTIONS,
  MATTE_HEX,
  PNG_MAX_PIXELS,
  PNG_MAX_SIDE,
  buildAnnotatedPlan,
  codeTextColor,
  normalizePngOptions,
  planPngOutput,
};

/* ------------------------------------------------------------------ 配色 */

const INK = '#231F1A';
const INK_SOFT = '#4D453B';
const MUTED = '#857B6D';
const PAPER = '#FBF8F2';
const EMPTY_CELL = '#F5F0E7';
const EMPTY_DOT = '#D5CBB9';
const CHIP_BG = '#F3EEE4';
const RULE = '#EEE8DC';
const ZEBRA = '#FAF7F1';

/* ------------------------------------------------------------------ 小工具 */

function fillV(
  ctx: CanvasRenderingContext2D,
  xPx: number,
  y0: number,
  y1: number,
  lw: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(xPx - lw / 2), y0, lw, y1 - y0);
}

function fillH(
  ctx: CanvasRenderingContext2D,
  yPx: number,
  x0: number,
  x1: number,
  lw: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x0, Math.round(yPx - lw / 2), x1 - x0, lw);
}

function fillVClamped(
  ctx: CanvasRenderingContext2D,
  xPx: number,
  y0: number,
  y1: number,
  lw: number,
  color: string,
  canvasW: number,
): void {
  const x0 = Math.max(0, Math.min(canvasW - lw, Math.round(xPx - lw / 2)));
  ctx.fillStyle = color;
  ctx.fillRect(x0, y0, lw, y1 - y0);
}

function fillHClamped(
  ctx: CanvasRenderingContext2D,
  yPx: number,
  x0: number,
  x1: number,
  lw: number,
  color: string,
  canvasH: number,
): void {
  const y0 = Math.max(0, Math.min(canvasH - lw, Math.round(yPx - lw / 2)));
  ctx.fillStyle = color;
  ctx.fillRect(x0, y0, x1 - x0, lw);
}

/* ------------------------------------------------------------------ 标注图绘制 */

function drawAnnotated(ctx: CanvasRenderingContext2D, plan: AnnotatedPlan, source: ExportContext): void {
  const { width, height, cellPx: cp } = plan;
  const cols = plan.cols;
  const rows = plan.rows;
  const cells = source.pattern.cells;
  const map = colorMap(source.palette);

  /* 纸底 */
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, width, height);

  /* 页眉 */
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  setFont(ctx, plan.eyebrowPx, 600, FONT_SANS);
  ctx.fillStyle = MUTED;
  ctx.fillText(plan.eyebrowLeft, plan.padX, plan.eyebrowY);
  ctx.textAlign = 'right';
  setFont(ctx, plan.eyebrowPx, 400, FONT_SANS);
  ctx.fillText(plan.eyebrowRight, plan.padX + plan.innerW, plan.eyebrowY);

  ctx.textAlign = 'left';
  setFont(ctx, plan.titlePx, 700, FONT_SERIF);
  ctx.fillStyle = INK;
  ctx.fillText(plan.titleText, plan.padX, plan.titleY);

  setFont(ctx, plan.subtitlePx, 400, FONT_SANS);
  ctx.fillStyle = '#6E6557';
  plan.subtitleLines.forEach((line, i) => {
    ctx.fillText(line, plan.padX, plan.subtitleY + i * plan.subtitleLineH);
  });

  /* 坐标 */
  if (plan.showCoordinates) {
    setFont(ctx, plan.labelPx, 600, FONT_SANS);
    ctx.fillStyle = '#6E6557';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const labelY = plan.gridY - Math.round(cp * 0.22);
    for (let c = 0; c < cols; c++) {
      if (c === 0 || c === cols - 1 || (c + 1) % 5 === 0) {
        ctx.fillText(String(c + 1), plan.gridX + c * cp + cp / 2, labelY);
      }
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const labelX = plan.gridX - Math.round(cp * 0.2);
    for (let r = 0; r < rows; r++) {
      if (r === 0 || r === rows - 1 || (r + 1) % 5 === 0) {
        ctx.fillText(String(r + 1), labelX, plan.gridY + r * cp + cp / 2 + 1);
      }
    }
    ctx.textBaseline = 'alphabetic';
  }

  /* 单元格 */
  const dotR = Math.max(1, Math.round(cp * 0.055));
  const showDots = cp >= 10;
  let dotPath: Path2D | null = null;
  const dots: Array<[number, number]> = [];
  for (let r = 0; r < rows; r++) {
    const y = plan.gridY + r * cp;
    for (let c = 0; c < cols; c++) {
      const x = plan.gridX + c * cp;
      const code = cells[r * cols + c];
      if (code == null) {
        ctx.fillStyle = EMPTY_CELL;
        ctx.fillRect(x, y, cp, cp);
        if (showDots) dots.push([x + cp / 2, y + cp / 2]);
      } else {
        const color = map.get(code);
        ctx.fillStyle = color?.hex ?? '#CCCCCC';
        ctx.fillRect(x, y, cp, cp);
      }
    }
  }
  if (showDots && dots.length) {
    ctx.fillStyle = EMPTY_DOT;
    ctx.beginPath();
    for (const [cx, cy] of dots) {
      ctx.moveTo(cx + dotR, cy);
      ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  void dotPath;

  /* 网格与板线 */
  const gx0 = plan.gridX;
  const gx1 = plan.gridX + plan.gridW;
  const gy0 = plan.gridY;
  const gy1 = plan.gridY + plan.gridH;
  if (plan.showGrid) {
    const lwGrid = Math.max(1, Math.round(cp * 0.028));
    const lwFive = Math.max(1, Math.round(cp * 0.045));
    ctx.fillStyle = 'rgba(35,31,26,0.16)';
    for (let c = 1; c < cols; c++) fillV(ctx, gx0 + c * cp, gy0, gy1, lwGrid, 'rgba(35,31,26,0.16)');
    for (let r = 1; r < rows; r++) fillH(ctx, gy0 + r * cp, gx0, gx1, lwGrid, 'rgba(35,31,26,0.16)');
    for (let c = 5; c < cols; c += 5) fillV(ctx, gx0 + c * cp, gy0, gy1, lwFive, 'rgba(35,31,26,0.34)');
    for (let r = 5; r < rows; r += 5) fillH(ctx, gy0 + r * cp, gx0, gx1, lwFive, 'rgba(35,31,26,0.34)');
  }
  if (plan.showBoardLines) {
    const lwBoard = Math.max(2, Math.round(cp * 0.09));
    for (const bx of plan.boardLinesX) fillV(ctx, gx0 + bx * cp, gy0, gy1, lwBoard, INK);
    for (const by of plan.boardLinesY) fillH(ctx, gy0 + by * cp, gx0, gx1, lwBoard, INK);
  }
  /* 外框（始终绘制） */
  const borderLw = Math.max(2, Math.round(cp * 0.075));
  ctx.fillStyle = INK;
  ctx.fillRect(gx0, gy0, plan.gridW, borderLw);
  ctx.fillRect(gx0, gy1 - borderLw, plan.gridW, borderLw);
  ctx.fillRect(gx0, gy0, borderLw, plan.gridH);
  ctx.fillRect(gx1 - borderLw, gy0, borderLw, plan.gridH);

  /* 格内色号 */
  if (plan.showCodes && cp >= 8) {
    const baseFont = Math.max(7, Math.round(cp * 0.38));
    const cache = new Map<string, { font: number; color: string }>();
    let lastFont = -1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < rows; r++) {
      const y = plan.gridY + r * cp;
      for (let c = 0; c < cols; c++) {
        const code = cells[r * cols + c];
        if (code == null) continue;
        let entry = cache.get(code);
        if (!entry) {
          const color = map.get(code);
          const hex = color?.hex ?? '#CCCCCC';
          const w = estimateTextWidth(code, baseFont, { bold: true });
          let font = baseFont;
          if (w > cp * 0.84) font = Math.floor((baseFont * cp * 0.84) / w);
          entry = { font, color: readableTextColor(hex) };
          cache.set(code, entry);
        }
        if (entry.font < 6) continue;
        if (entry.font !== lastFont) {
          setFont(ctx, entry.font, 600, FONT_SANS);
          lastFont = entry.font;
        }
        ctx.fillStyle = entry.color;
        ctx.fillText(code, plan.gridX + c * cp + cp / 2, y + cp / 2 + 0.5);
      }
    }
    ctx.textBaseline = 'alphabetic';
  }

  /* 图例 */
  if (plan.legend) {
    const lg = plan.legend;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    setFont(ctx, lg.headingPx, 700, FONT_SERIF);
    ctx.fillStyle = INK;
    ctx.fillText(lg.heading, plan.padX, lg.headingY);
    ctx.textAlign = 'right';
    setFont(ctx, lg.metaPx, 400, FONT_SANS);
    ctx.fillStyle = MUTED;
    ctx.fillText(lg.meta, plan.padX + plan.innerW, lg.metaY);

    for (const chip of lg.chips) {
      drawLegendChip(ctx, chip);
    }
  }

  /* BOM */
  if (plan.bom) {
    const b = plan.bom;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    setFont(ctx, b.headingPx, 700, FONT_SERIF);
    ctx.fillStyle = INK;
    ctx.fillText(b.heading, plan.padX, b.headingY);
    ctx.textAlign = 'right';
    setFont(ctx, b.metaPx, 400, FONT_SANS);
    ctx.fillStyle = MUTED;
    ctx.fillText(b.meta, plan.padX + plan.innerW, b.metaY);

    const headerBaseline = b.tableTop + Math.round(b.headerH * 0.66);
    const underlineLw = Math.max(1, Math.round(cp * 0.04));
    for (let c = 0; c < b.cols; c++) {
      const f: BomFields = b.fields[c];
      ctx.fillStyle = 'rgba(35,31,26,0.5)';
      ctx.fillRect(f.contentX, b.tableTop + b.headerH - underlineLw, f.contentW, underlineLw);
      setFont(ctx, b.headPx, 600, FONT_SANS);
      ctx.fillStyle = MUTED;
      ctx.textAlign = 'left';
      ctx.fillText('色号', f.codeX, headerBaseline);
      ctx.fillText('名称', f.nameX, headerBaseline);
      ctx.textAlign = 'right';
      ctx.fillText('颗数', f.countX + f.countW, headerBaseline);
      ctx.fillText('占比', f.shareX + f.shareW, headerBaseline);
      if (b.hasOwned) {
        ctx.fillText('已有', f.ownedX + f.ownedW, headerBaseline);
        ctx.fillText('还差', f.remainX + f.remainW, headerBaseline);
      }
    }

    for (let c = 0; c < b.cols; c++) {
      const f = b.fields[c];
      const slice = b.rows.slice(c * b.rowsPerCol, (c + 1) * b.rowsPerCol);
      slice.forEach((row, i) => {
        const rowY = b.tableTop + b.headerH + i * b.rowH;
        if (i % 2 === 1) {
          ctx.fillStyle = ZEBRA;
          ctx.fillRect(f.contentX, rowY, f.contentW, b.rowH);
        }
        ctx.fillStyle = RULE;
        ctx.fillRect(f.contentX, rowY + b.rowH - 1, f.contentW, 1);

        const sw = b.swatchSize;
        const sx = f.swatchX;
        const sy = rowY + Math.round((b.rowH - sw) / 2);
        fillRoundedRect(ctx, sx, sy, sw, sw, Math.max(3, Math.round(sw * 0.28)), row.hex);
        strokeRoundedRect(ctx, sx + 0.5, sy + 0.5, sw - 1, sw - 1, Math.max(3, Math.round(sw * 0.28)), 'rgba(35,31,26,0.18)', 1);

        const ty = rowY + Math.round(b.rowH / 2) + 1;
        ctx.textBaseline = 'middle';

        ctx.textAlign = 'left';
        setFont(ctx, b.fontPx, 700, FONT_SANS);
        ctx.fillStyle = INK;
        ctx.fillText(truncateByEstimate(row.code, b.fontPx, f.codeW, { bold: true }), f.codeX, ty);

        setFont(ctx, b.fontPx, 400, FONT_SANS);
        ctx.fillStyle = INK_SOFT;
        ctx.fillText(truncateByEstimate(row.name || row.code, b.fontPx, f.nameW), f.nameX, ty);

        ctx.textAlign = 'right';
        setFont(ctx, b.fontPx, 600, FONT_SANS);
        ctx.fillStyle = INK;
        ctx.fillText(formatInt(row.count), f.countX + f.countW, ty);

        setFont(ctx, b.fontPx, 400, FONT_SANS);
        ctx.fillStyle = '#6E6557';
        ctx.fillText(formatShare(row.share), f.shareX + f.shareW, ty);

        if (b.hasOwned && row.owned != null && row.remaining != null) {
          setFont(ctx, b.fontPx, 500, FONT_SANS);
          ctx.fillStyle = INK_SOFT;
          ctx.fillText(formatInt(row.owned), f.ownedX + f.ownedW, ty);

          setFont(ctx, b.fontPx, 700, FONT_SANS);
          ctx.fillStyle = row.remaining > 0 ? '#C8482C' : '#2F7A68';
          ctx.fillText(formatInt(row.remaining), f.remainX + f.remainW, ty);
        }
        ctx.textBaseline = 'alphabetic';
      });
    }
  }

  /* 页脚 */
  ctx.fillStyle = '#DED5C5';
  ctx.fillRect(plan.padX, plan.footerY, plan.innerW, Math.max(1, Math.round(cp * 0.03)));
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  setFont(ctx, plan.footerPx, 600, FONT_SANS);
  ctx.fillStyle = INK_SOFT;
  ctx.fillText(plan.footerLeft, plan.padX, plan.footerTextY);
  ctx.textAlign = 'right';
  setFont(ctx, plan.footerPx, 400, FONT_SANS);
  ctx.fillStyle = MUTED;
  ctx.fillText(plan.footerRight, plan.padX + plan.innerW, plan.footerTextY);
}

function drawLegendChip(ctx: CanvasRenderingContext2D, chip: LegendChip): void {
  fillRoundedRect(ctx, chip.x, chip.y, chip.w, chip.h, chip.h / 2, CHIP_BG);
  const r = Math.max(3, Math.round(chip.swatchSize * 0.28));
  fillRoundedRect(ctx, chip.swatchX, chip.swatchY, chip.swatchSize, chip.swatchSize, r, chip.hex);
  strokeRoundedRect(
    ctx,
    chip.swatchX + 0.5,
    chip.swatchY + 0.5,
    chip.swatchSize - 1,
    chip.swatchSize - 1,
    r,
    'rgba(35,31,26,0.18)',
    1,
  );
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  setFont(ctx, chip.codePx, 700, FONT_SANS);
  ctx.fillStyle = INK;
  ctx.fillText(chip.code, chip.codeX, chip.textY);
  setFont(ctx, chip.namePx, 400, FONT_SANS);
  ctx.fillStyle = '#6E6557';
  ctx.fillText(chip.name, chip.nameX, chip.textY);
  ctx.textBaseline = 'alphabetic';
}

/* ------------------------------------------------------------------ 纯色块绘制 */

function drawBlocks(ctx: CanvasRenderingContext2D, plan: PngPlan, source: ExportContext): void {
  const opts = plan.options;
  const cp = plan.cellPx;
  const W = source.pattern.width;
  const H = source.pattern.height;
  const { width, height } = plan;
  const map = colorMap(source.palette);

  ctx.imageSmoothingEnabled = false;
  if (opts.emptyCells !== 'transparent') {
    ctx.fillStyle = opts.emptyCells === 'white' ? '#FFFFFF' : MATTE_HEX;
    ctx.fillRect(0, 0, width, height);
  }

  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const code = source.pattern.cells[r * W + c];
      if (code == null) continue;
      const color = map.get(code);
      ctx.fillStyle = color?.hex ?? '#CCCCCC';
      ctx.fillRect(c * cp, r * cp, cp, cp);
    }
  }

  if (opts.showGrid) {
    const lw = Math.max(1, Math.round(cp * 0.05));
    const color = opts.emptyCells === 'transparent' ? 'rgba(35,31,26,0.3)' : '#D5CDBE';
    for (let c = 1; c < W; c++) fillVClamped(ctx, c * cp, 0, height, lw, color, width);
    for (let r = 1; r < H; r++) fillHClamped(ctx, r * cp, 0, width, lw, color, height);
  }

  if (opts.showBoardLines) {
    const lw = Math.max(2, Math.round(cp * 0.1));
    const pl = source.placement;
    const board = pl.board;
    for (let k = 0; k <= pl.boardsAcross; k++) {
      const local = k * board.cols - pl.offsetX;
      if (local >= 0 && local <= W) {
        fillVClamped(ctx, local * cp, 0, height, lw, INK, width);
      }
    }
    for (let k = 0; k <= pl.boardsDown; k++) {
      const local = k * board.rows - pl.offsetY;
      if (local >= 0 && local <= H) {
        fillHClamped(ctx, local * cp, 0, width, lw, INK, height);
      }
    }
  }
}

/* ------------------------------------------------------------------ 硬件底图绘制 */

function drawFiducials(ctx: CanvasRenderingContext2D, hw: HardwarePlan): void {
  const { cellPx, quiet, width, height } = hw;
  const band = quiet * cellPx;
  if (band <= 0) return;
  /* 白底方块 + 黑方块：默认静区 2 格时约 1.8 格白底、0.94 格黑块，便于视觉/相机定位 */
  const marker = Math.max(2, Math.round(Math.min(band * 0.78, cellPx * 1.8)));
  const inner = Math.max(1, Math.round(marker * 0.52));
  const centers: Array<[number, number]> = [
    [band / 2, band / 2],
    [width - band / 2, band / 2],
    [band / 2, height - band / 2],
    [width - band / 2, height - band / 2],
  ];
  const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
  for (const [cx, cy] of centers) {
    const wx = clamp(Math.round(cx - marker / 2), 0, Math.max(0, width - marker));
    const wy = clamp(Math.round(cy - marker / 2), 0, Math.max(0, height - marker));
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(wx, wy, marker, marker);
    const bx = clamp(Math.round(cx - inner / 2), 0, Math.max(0, width - inner));
    const by = clamp(Math.round(cy - inner / 2), 0, Math.max(0, height - inner));
    ctx.fillStyle = '#000000';
    ctx.fillRect(bx, by, inner, inner);
  }
}

function drawHardware(ctx: CanvasRenderingContext2D, plan: PngPlan, source: ExportContext): void {
  const hw = plan.hardware;
  if (!hw) return;
  const { cellPx, quiet, width, height, emptyCells } = hw;
  const pl = source.placement;
  const board = pl.board;
  const wsW = pl.workspaceWidth;
  const wsH = pl.workspaceHeight;
  const pattern = source.pattern;
  const map = colorMap(source.palette);

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, width, height);
  if (emptyCells !== 'transparent') {
    ctx.fillStyle = emptyCells === 'white' ? '#FFFFFF' : MATTE_HEX;
    ctx.fillRect(0, 0, width, height);
  }

  /* 纯整数格、纯 palette 颜色、无抗锯齿、无文字/网格 */
  for (let r = 0; r < pattern.height; r++) {
    const wy = r + pl.offsetY;
    if (wy < 0 || wy >= wsH) continue;
    for (let c = 0; c < pattern.width; c++) {
      const wx = c + pl.offsetX;
      if (wx < 0 || wx >= wsW) continue;
      const code = pattern.cells[r * pattern.width + c];
      if (code == null) continue;
      const color = map.get(code);
      ctx.fillStyle = color?.hex ?? '#CCCCCC';
      ctx.fillRect((quiet + wx) * cellPx, (quiet + wy) * cellPx, cellPx, cellPx);
    }
  }

  if (hw.fiducialsDrawn) drawFiducials(ctx, hw);

  /* 静区不画网格/文字；若需要设备对齐信息请看 pattern.json / manifest.txt */
  void board;
}

/* ------------------------------------------------------------------ 对外入口 */

/**
 * 渲染 PNG 并返回 Blob。
 *
 * 需要浏览器 Canvas 环境；尺寸/布局预算由 `planPngOutput` 计算（可在 node 中调用）。
 */
export async function renderPatternPng(
  ctx: ExportContext,
  opts: PngOptions,
): Promise<Blob> {
  assertExportContext(ctx);
  if (!canvasAvailable()) {
    throw new Error('当前环境不支持 Canvas 渲染（需要在浏览器中运行）。');
  }
  await awaitFontsReady();
  const plan = planPngOutput(ctx, opts);

  try {
    if (plan.kind === 'hardware') {
      const handle = createCanvas2D(plan.width, plan.height);
      drawHardware(handle.ctx, plan, ctx);
      return await canvasToBlob(handle.canvas, 'image/png');
    }
    if (plan.kind === 'blocks') {
      const handle = createCanvas2D(plan.width, plan.height);
      drawBlocks(handle.ctx, plan, ctx);
      return await canvasToBlob(handle.canvas, 'image/png');
    }
    const ap = plan.annotated;
    if (!ap) throw new Error('PNG 排版计划缺失，无法渲染。');
    const handle = createCanvas2D(ap.width, ap.height);
    drawAnnotated(handle.ctx, ap, ctx);
    return await canvasToBlob(handle.canvas, 'image/png');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('画布')) throw err;
    throw new Error(`PNG 渲染失败：${msg}`);
  }
}

/** 供测试/工具使用：不触碰 DOM 的尺寸预估别名 */
export function estimatePngSize(
  ctx: ExportContext,
  opts: PngOptions,
): { width: number; height: number; cellPx: number; scaled: boolean; warnings: string[] } {
  const plan = planPngOutput(ctx, opts);
  return {
    width: plan.width,
    height: plan.height,
    cellPx: plan.cellPx,
    scaled: plan.scaled,
    warnings: plan.warnings,
  };
}

export type { AnnotatedPlan, HardwarePlan, PaletteColor };
