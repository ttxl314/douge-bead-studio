// SPDX-License-Identifier: MIT
/**
 * PDF 打印包构建（300 DPI 离屏 Canvas → 整页图片 → jsPDF）。
 *
 * - 分页计划与页数预估由 `pdf-plan.ts` 提供，`estimatePdf` 与 `buildPdf` 共用同一份计划；
 * - 页面尺寸以 mm 写入 jsPDF；每页以 300 DPI 渲染后整页嵌入（A4 2480×3508px / A3 3508×4961px）；
 * - 中文字体使用系统字体栈（Canvas 栅格化，PDF 内无需嵌字体）；
 * - 1:1 打印精度：mm → px 严格按 300 DPI 换算，校准尺 50 mm 精确绘制；
 * - 封面：标题、统计、图案预览、原图缩略图、板图/页码示意、目录、50mm 校准尺与打印提示；
 * - 图案页：坐标带 + 色号 + 网格/板线 + 板号/行列范围 + 拼接提示 + 页脚；
 * - BOM 页：多列自动分页；分色施工图页：按用量分组，本页色全彩、其余色淡化 60%。
 */
import { jsPDF } from 'jspdf';
import type { ExportContext, PaletteColor, UsedColor } from '../../types';
import { expandToWorkspace } from '../pattern';
import { boardLabel } from '../layout';
import { mixHex, readableTextColor } from '../color';
import {
  FONT_SANS,
  FONT_SERIF,
  awaitFontsReady,
  canvasAvailable,
  canvasToDataUrl,
  createCanvas2D,
  fillRoundedRect,
  loadImage,
  roundedRectPath,
  setFont,
  strokeRoundedRect,
  truncateToWidth,
  wrapTextToWidth,
} from './canvas';
import {
  assertExportContext,
  colorByCode,
  formatInt,
  formatMmValue,
  formatShare,
  resolveColor,
  type BomRow,
} from './common';
import {
  PDF_BOM_LAYOUT,
  PDF_DPI,
  PDF_MAX_PAGES,
  estimatePdf,
  normalizePdfOptions,
  pdfMmToPx,
  pdfGeomFor,
  planPdf,
  type Paper,
  type PdfBomPlan,
  type PdfColorStepGroup,
  type PdfEstimate,
  type PdfOptions,
  type PdfOrientation,
  type PdfPatternPage,
  type PdfPlan,
  type PdfScaleMode,
} from './pdf-plan';

export type {
  Paper,
  PdfOrientation,
  PdfScaleMode,
  PdfOptions,
  PdfEstimate,
  PdfPlan,
  PdfPatternPage,
} from './pdf-plan';
export {
  DEFAULT_PDF_OPTIONS,
  PDF_BOM_LAYOUT,
  PDF_DPI,
  PDF_MAX_PAGES,
  PDF_WARN_PAGES,
  estimatePdf,
  normalizePdfOptions,
  pdfGeomFor,
  pdfMmToPx,
  pdfPxToMm,
  planPdf,
} from './pdf-plan';

/* ------------------------------------------------------------------ 颜色常量（复用 tokens 色值；打印页白底） */

const INK = '#231F1A';
const INK_SOFT = '#4D453B';
const MUTED = '#857B6D';
const LINE = '#E3DAC9';
const LINE_SOFT = '#EDE6D9';
const LINE_FAINT = '#F1ECE2';
const ACCENT = '#E45A3B';
const ACCENT_DARK = '#C8482C';
const ACCENT_SOFT = '#FBE8E1';
const SAGE = '#2F7A68';
const PAPER = '#FBF8F2';
const WARM_CARD = '#FAF7F2';
const CHIP_BG = '#FAF7F1';
const EMPTY_CELL = '#F7F3EC';
const EMPTY_DOT = '#D5CBBB';
const ZEBRA = '#FAF8F3';

/* ------------------------------------------------------------------ 基础绘制工具 */

const ptPx = (pt: number): number => (pt * PDF_DPI) / 72;
const mmPx = (mm: number): number => pdfMmToPx(mm);

interface TxtOpts {
  size: number;
  weight?: number;
  family?: string;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  maxWidth?: number;
}

/** 绘制文本（size 单位 pt）；返回实际绘制宽度（含截断） */
function text(
  c: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  o: TxtOpts,
): number {
  setFont(c, ptPx(o.size), o.weight ?? 400, o.family ?? FONT_SANS);
  c.fillStyle = o.color ?? INK;
  c.textAlign = o.align ?? 'left';
  c.textBaseline = o.baseline ?? 'alphabetic';
  let str = String(value ?? '');
  if (o.maxWidth != null) str = truncateToWidth(c, str, o.maxWidth);
  c.fillText(str, x, y);
  const w = c.measureText(str).width;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  return w;
}

function measure(
  c: CanvasRenderingContext2D,
  value: string,
  size: number,
  weight = 400,
  family: string = FONT_SANS,
): number {
  setFont(c, ptPx(size), weight, family);
  return c.measureText(value).width;
}

function hline(c: CanvasRenderingContext2D, x0: number, x1: number, y: number, color: string, lw: number): void {
  c.fillStyle = color;
  c.fillRect(Math.round(x0), Math.round(y), Math.round(x1 - x0), Math.max(1, Math.round(lw)));
}

function drawCard(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill = '#FFFFFF',
  stroke = LINE,
  radiusMm = 3.4,
): void {
  const r = mmPx(radiusMm);
  fillRoundedRect(c, x, y, w, h, r, fill);
  strokeRoundedRect(c, x + 1, y + 1, w - 2, h - 2, r, stroke, Math.max(1, mmPx(0.26)));
}

function fmtMm(v: number): string {
  return formatMmValue(v, 2);
}

/* ------------------------------------------------------------------ 校准尺 */

interface RulerOpts {
  lengthMm: number;
  /** 需要标注的刻度（mm） */
  labelMms: number[];
  majorTickMm: number;
  minorTickMm: number;
  labelPt: number;
  lineWidthPx: number;
  color?: string;
  labelColor?: string;
}

/** 精确 50mm（或指定长度）校准尺：每 5mm 小刻度、每 10mm 大刻度，右端标 "50 mm" */
function drawRuler(c: CanvasRenderingContext2D, xPx: number, lineYpx: number, o: RulerOpts): void {
  const color = o.color ?? INK_SOFT;
  const labelColor = o.labelColor ?? MUTED;
  const totalPx = mmPx(o.lengthMm);
  const ly = Math.round(lineYpx);
  c.fillStyle = color;
  c.fillRect(Math.round(xPx), ly - Math.floor(o.lineWidthPx / 2), Math.round(totalPx), o.lineWidthPx);
  for (let mm = 0; mm <= o.lengthMm + 1e-6; mm += 5) {
    const isMajor =
      mm === 0 || Math.abs(mm % 10) < 1e-6 || Math.abs(mm - o.lengthMm) < 1e-6;
    const h = Math.round(mmPx(isMajor ? o.majorTickMm : o.minorTickMm));
    const tx = Math.round(xPx + mmPx(mm)) - 1;
    c.fillRect(tx, ly - h, 2, h + 1);
  }
  const labelPx = ptPx(o.labelPt);
  const baseline = lineYpx + labelPx * 0.88 + mmPx(0.55);
  for (const mm of o.labelMms) {
    const isEnd = Math.abs(mm - o.lengthMm) < 1e-6;
    const label = isEnd ? `${o.lengthMm} mm` : String(mm);
    const x = Math.round(xPx + mmPx(mm));
    const align: CanvasTextAlign = mm <= 0.001 ? 'left' : isEnd ? 'right' : 'center';
    text(c, label, x, baseline, { size: o.labelPt, weight: 500, color: labelColor, align });
  }
}

/* ------------------------------------------------------------------ 页眉 / 页脚 */

interface HeaderInfo {
  eyebrow: string;
  title: string;
  badge: string;
  meta?: string;
}

function drawHeader(c: CanvasRenderingContext2D, plan: PdfPlan, info: HeaderInfo): void {
  const g = plan.geom;
  const x0 = mmPx(g.marginX);
  const x1 = mmPx(g.pageWidthMm - g.marginX);
  const fullW = x1 - x0;
  const top = mmPx(g.headerY);

  /* 徽标（右上） */
  const badge = info.badge;
  setFont(c, ptPx(7), 700, FONT_SANS);
  const badgeW = c.measureText(badge).width + mmPx(7.2);
  const badgeH = mmPx(5.0);
  const badgeX = x1 - badgeW;
  const badgeY = top + mmPx(0.2);
  fillRoundedRect(c, badgeX, badgeY, badgeW, badgeH, badgeH / 2, ACCENT_SOFT);
  text(c, badge, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1, {
    size: 7,
    weight: 700,
    color: ACCENT_DARK,
    align: 'center',
    baseline: 'middle',
  });

  /* 眉题 */
  text(c, info.eyebrow, x0, top + mmPx(2.8), {
    size: 5.6,
    weight: 600,
    color: MUTED,
    maxWidth: fullW - badgeW - mmPx(7),
  });

  /* 右侧元信息（与标题同基线） */
  let metaStr = info.meta ?? '';
  let metaW = 0;
  if (metaStr) {
    setFont(c, ptPx(5.6), 500, FONT_SANS);
    metaStr = truncateToWidth(c, metaStr, fullW * 0.48);
    metaW = c.measureText(metaStr).width;
  }
  const titleMax = fullW - Math.max(badgeW, metaW) - mmPx(8);
  text(c, info.title, x0, top + mmPx(7.9), {
    size: 9.2,
    weight: 700,
    family: FONT_SERIF,
    color: INK,
    maxWidth: Math.max(0, titleMax),
  });
  if (metaStr) {
    text(c, metaStr, x1, top + mmPx(7.9), {
      size: 5.6,
      weight: 500,
      color: MUTED,
      align: 'right',
    });
  }

  /* 页眉分隔线 */
  hline(c, x0, x1, top + mmPx(9.9), LINE, mmPx(0.22));
}

function drawFooter(
  c: CanvasRenderingContext2D,
  plan: PdfPlan,
  info: { infoLine: string; pageNo: number; title: string },
): void {
  const g = plan.geom;
  const x0 = mmPx(g.marginX);
  const x1 = mmPx(g.pageWidthMm - g.marginX);
  const fy = mmPx(g.footerY);
  const total = plan.totalPages;

  /* 页脚顶部分隔线 */
  hline(c, x0, x1, fy, LINE, mmPx(0.26));

  /* 第一行右侧：打印提示 + 页码 */
  const pageStr = `第 ${info.pageNo} / ${total} 页`;
  const pageW = measure(c, pageStr, 7.2, 700);
  text(c, pageStr, x1, fy + mmPx(3.95), {
    size: 7.2,
    weight: 700,
    color: INK,
    align: 'right',
  });
  const hint = '打印请选 100% 实际大小';
  const hintW = measure(c, hint, 5.8, 500);
  text(c, hint, x1 - pageW - mmPx(4.5), fy + mmPx(3.85), {
    size: 5.8,
    weight: 500,
    color: ACCENT_DARK,
    align: 'right',
  });

  /* 第一行左侧：品牌 + 标题 */
  const leftMaxA = x1 - x0 - pageW - hintW - mmPx(13);
  const brand = '豆格 · 拼豆图纸';
  setFont(c, ptPx(6.6), 700, FONT_SANS);
  const brandW = c.measureText(brand).width;
  const brandDrawW = text(c, brand, x0, fy + mmPx(3.95), {
    size: 6.6,
    weight: 700,
    color: INK_SOFT,
    maxWidth: Math.max(0, leftMaxA),
  });
  const titleX = x0 + Math.min(brandW, leftMaxA) + 1;
  text(c, `  /  ${info.title || '未命名图纸'}`, titleX, fy + mmPx(3.95), {
    size: 6.4,
    weight: 400,
    color: MUTED,
    maxWidth: Math.max(0, leftMaxA - brandDrawW - 1),
  });

  /* 第二行：板号/范围/比例/拼接信息 + 50mm 校准尺 */
  const rulerW = mmPx(50);
  const rulerX = x1 - rulerW;
  text(c, info.infoLine, x0, fy + mmPx(8.25), {
    size: 5.8,
    weight: 400,
    color: MUTED,
    maxWidth: Math.max(0, rulerX - x0 - mmPx(8)),
  });
  drawRuler(c, rulerX, fy + mmPx(11.0), {
    lengthMm: 50,
    labelMms: [0, 25, 50],
    majorTickMm: 2.0,
    minorTickMm: 1.1,
    labelPt: 5,
    lineWidthPx: 2,
    color: INK_SOFT,
    labelColor: MUTED,
  });
}

function summarizeLabels(labels: string[], max = 3): string {
  if (labels.length === 0) return '';
  if (labels.length <= max) return labels.join('、');
  return `${labels.slice(0, max).join('、')} 等 ${labels.length} 块`;
}

/* ------------------------------------------------------------------ 图案预览（封面） */

/** 在指定框内按比例绘制 pattern 本体（空单元格浅底；板界线按图案内板边界） */
function drawPatternPreview(
  c: CanvasRenderingContext2D,
  source: ExportContext,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const pattern = source.pattern;
  const W = pattern.width;
  const H = pattern.height;
  if (W <= 0 || H <= 0 || w <= 0 || h <= 0) return;
  const cp = Math.min(w / W, h / H);
  const gw = cp * W;
  const gh = cp * H;
  const gx = x + (w - gw) / 2;
  const gy = y + (h - gh) / 2;
  const bx = (i: number) => Math.round(gx + i * cp);
  const by = (j: number) => Math.round(gy + j * cp);
  const map = colorByCode(source);

  for (let r = 0; r < H; r++) {
    for (let col = 0; col < W; col++) {
      const code = pattern.cells[r * W + col];
      c.fillStyle = code == null ? EMPTY_CELL : resolveColor(map, code).hex;
      c.fillRect(bx(col), by(r), Math.max(1, bx(col + 1) - bx(col)), Math.max(1, by(r + 1) - by(r)));
    }
  }

  /* 图案内部的板界线 */
  const pl = source.placement;
  const board = pl.board;
  const lw = Math.max(2, Math.round(cp * 0.07));
  c.fillStyle = INK;
  for (let k = 1; k < pl.boardsAcross; k++) {
    const local = k * board.cols - pl.offsetX;
    if (local > 0 && local < W) {
      c.fillRect(Math.round(gx + local * cp) - Math.floor(lw / 2), Math.round(gy), lw, Math.round(gh));
    }
  }
  for (let k = 1; k < pl.boardsDown; k++) {
    const local = k * board.rows - pl.offsetY;
    if (local > 0 && local < H) {
      c.fillRect(Math.round(gx), Math.round(gy + local * cp) - Math.floor(lw / 2), Math.round(gw), lw);
    }
  }
  /* 细边框 */
  const borderLw = Math.max(1, Math.round(cp * 0.035));
  c.strokeStyle = '#D8CFBE';
  c.lineWidth = borderLw;
  c.strokeRect(Math.round(gx) + 0.5, Math.round(gy) + 0.5, Math.round(gw) - 1, Math.round(gh) - 1);
}

function drawImageContain(
  c: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const iw = img.naturalWidth || img.width || 0;
  const ih = img.naturalHeight || img.height || 0;
  if (!iw || !ih) return;
  const scale = Math.min(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  c.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/* ------------------------------------------------------------------ 板图 / 页码示意（封面） */

function drawBoardMap(
  c: CanvasRenderingContext2D,
  plan: PdfPlan,
  source: ExportContext,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const pl = source.placement;
  const board = pl.board;
  const wsW = pl.workspaceWidth;
  const wsH = pl.workspaceHeight;
  if (wsW <= 0 || wsH <= 0 || w <= 0 || h <= 0) return;
  const scale = Math.min(w / wsW, h / wsH); // mm / cell
  const mapW = wsW * scale;
  const mapH = wsH * scale;
  const ox = x + (w - mapW) / 2;
  const oy = y + (h - mapH) / 2;
  const X = (cx: number) => ox + cx * scale;
  const Y = (cy: number) => oy + cy * scale;

  /* 板格底色（轻微交替，便于区分板） */
  for (let br = 0; br < pl.boardsDown; br++) {
    for (let bc = 0; bc < pl.boardsAcross; bc++) {
      const bx0 = Math.round(X(bc * board.cols));
      const by0 = Math.round(Y(br * board.rows));
      const bx1 = Math.round(X((bc + 1) * board.cols));
      const by1 = Math.round(Y((br + 1) * board.rows));
      c.fillStyle = (bc + br) % 2 === 0 ? '#FFFFFF' : '#FBF9F5';
      c.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
    }
  }

  /* 页码区域填充 */
  for (const p of plan.pattern.pages) {
    c.fillStyle = 'rgba(228, 90, 59, 0.12)';
    c.fillRect(
      Math.round(X(p.tile.x)),
      Math.round(Y(p.tile.y)),
      Math.round(p.tile.width * scale),
      Math.round(p.tile.height * scale),
    );
  }

  /* 板界线 */
  const gridLw = Math.max(1, Math.round(mmPx(0.22)));
  c.fillStyle = '#D8CFBF';
  for (let bc = 0; bc <= pl.boardsAcross; bc++) {
    const px = Math.round(X(bc * board.cols));
    c.fillRect(px - Math.floor(gridLw / 2), Math.round(oy), gridLw, Math.round(mapH));
  }
  for (let br = 0; br <= pl.boardsDown; br++) {
    const py = Math.round(Y(br * board.rows));
    c.fillRect(Math.round(ox), py - Math.floor(gridLw / 2), Math.round(mapW), gridLw);
  }

  /* 图案范围虚线 */
  c.save();
  c.strokeStyle = INK;
  c.lineWidth = Math.max(1.5, mmPx(0.3));
  c.setLineDash([mmPx(1.2), mmPx(0.9)]);
  c.strokeRect(
    X(pl.offsetX) + 1,
    Y(pl.offsetY) + 1,
    Math.max(1, pl.patternWidth * scale - 2),
    Math.max(1, pl.patternHeight * scale - 2),
  );
  c.restore();

  /* 页码区域描边 */
  const pageLw = Math.max(1.5, mmPx(0.38));
  c.strokeStyle = ACCENT;
  c.lineWidth = pageLw;
  for (const p of plan.pattern.pages) {
    const rx = X(p.tile.x);
    const ry = Y(p.tile.y);
    const rw = p.tile.width * scale;
    const rh = p.tile.height * scale;
    c.strokeRect(rx + pageLw / 2, ry + pageLw / 2, Math.max(1, rw - pageLw), Math.max(1, rh - pageLw));
  }

  /* 板标签（板足够大且数量不多时） */
  const cellWpx = board.cols * scale;
  const cellHpx = board.rows * scale;
  if (pl.boardCount <= 36 && Math.min(cellWpx, cellHpx) >= mmPx(7)) {
    for (let br = 0; br < pl.boardsDown; br++) {
      for (let bc = 0; bc < pl.boardsAcross; bc++) {
        const label = boardLabel(bc, br);
        text(c, label, X(bc * board.cols) + mmPx(1.4), Y(br * board.rows) + mmPx(3.4), {
          size: 4.8,
          weight: 700,
          color: MUTED,
        });
      }
    }
  }

  /* P 页码标签 */
  for (const p of plan.pattern.pages) {
    const label = `P${p.pageNo}`;
    const tileWpx = p.tile.width * scale;
    const tileHpx = p.tile.height * scale;
    const len = label.length;
    // 所有坐标均为 300dpi 像素；字号用 px 推导后再换算为 pt，避免把 px 当 mm 导致标签过小。
    const maxByW = (tileWpx * 0.86) / (0.62 * len * 1.03);
    const fontPx = Math.max(mmPx(1.6), Math.min(mmPx(4.4), maxByW, tileHpx * 0.42));
    const fontPt = fontPx * (72 / PDF_DPI);
    setFont(c, ptPx(fontPt), 700, FONT_SANS);
    const tw = c.measureText(label).width;
    const padX = fontPx * 0.6;
    const pillW = tw + padX * 2;
    const pillH = fontPx * 1.8;
    const cx = X(p.tile.x + p.tile.width / 2);
    const cy = Y(p.tile.y + p.tile.height / 2);
    fillRoundedRect(c, cx - pillW / 2, cy - pillH / 2, pillW, pillH, pillH / 2, ACCENT);
    text(c, label, cx, cy + 1, {
      size: fontPt,
      weight: 700,
      color: '#FFFFFF',
      align: 'center',
      baseline: 'middle',
    });
  }
}

/* ------------------------------------------------------------------ 封面 */

function buildDirectoryRows(plan: PdfPlan): Array<{ label: string; range: string }> {
  const rows: Array<{ label: string; range: string }> = [];
  if (plan.cover.enabled) {
    rows.push({ label: '封面 · 标题 / 统计 / 板图 / 校准', range: 'P1' });
  }
  const pp = plan.pattern.pages;
  if (pp.length) {
    const first = pp[0].pageNo;
    const last = pp[pp.length - 1].pageNo;
    const range = first === last ? `P${first}` : `P${first}–P${last}`;
    const suffix = plan.pattern.fallbackToArea ? '（按区域分页）' : '';
    rows.push({ label: `图纸 · ${pp.length} 页${suffix}`, range });
  }
  if (plan.bomPlan.enabled) {
    const first = plan.bomPlan.pageNos[0];
    const last = plan.bomPlan.pageNos[plan.bomPlan.pageNos.length - 1];
    rows.push({
      label: `备料清单 · ${plan.bomPlan.pages} 页`,
      range: first === last ? `P${first}` : `P${first}–P${last}`,
    });
  }
  if (plan.colorSteps.enabled) {
    const first = plan.colorSteps.groups[0].pageNo;
    const last = plan.colorSteps.groups[plan.colorSteps.groups.length - 1].pageNo;
    rows.push({
      label: `分色施工 · ${plan.colorSteps.pages} 页`,
      range: first === last ? `P${first}` : `P${first}–P${last}`,
    });
  }
  return rows;
}

function drawCover(
  c: CanvasRenderingContext2D,
  plan: PdfPlan,
  source: ExportContext,
  sourceImg: HTMLImageElement | null,
): void {
  const g = plan.geom;
  const W = plan.pageWpx;
  const H = plan.pageHpx;
  const px = mmPx;
  const fs = plan.paper === 'a3' ? 1.16 : 1;

  /* 纸底 + 顶部珊瑚条 */
  c.fillStyle = PAPER;
  c.fillRect(0, 0, W, H);
  c.fillStyle = ACCENT;
  c.fillRect(0, 0, W, Math.max(2, px(2.4)));

  const B = g.body;
  const bx = px(B.x);
  const by = px(B.y);
  const bw = px(B.width);
  const bh = px(B.height);
  const bodyBottom = by + bh;
  const pad = px(4.6);
  const pl = source.placement;
  const board = pl.board;
  const pattern = source.pattern;

  /* 品牌行 */
  const brandTop = by + px(2.4);
  const logoS = px(5.6);
  fillRoundedRect(c, bx, brandTop, logoS, logoS, px(1.6), ACCENT);
  for (const [dx, dy] of [
    [0.31, 0.31],
    [0.69, 0.31],
    [0.31, 0.69],
    [0.69, 0.69],
  ]) {
    c.beginPath();
    c.arc(bx + logoS * dx, brandTop + logoS * dy, logoS * 0.115, 0, Math.PI * 2);
    c.fillStyle = '#FFFFFF';
    c.fill();
  }
  const brandX = bx + logoS + px(2.6);
  const brandBase = brandTop + logoS * 0.74;
  const logoTextW = text(c, '豆格', brandX, brandBase, {
    size: 12 * fs,
    weight: 700,
    family: FONT_SERIF,
    color: INK,
  });
  text(c, ' · 拼豆图纸转换器', brandX + logoTextW, brandBase - px(0.15), {
    size: 7 * fs,
    weight: 500,
    color: MUTED,
  });
  text(c, 'PRINT PACK · 打印包', bx + bw, brandBase - px(0.2), {
    size: 6 * fs,
    weight: 600,
    color: MUTED,
    align: 'right',
  });

  /* 标题 */
  const titlePt = 21 * fs;
  setFont(c, ptPx(titlePt), 700, FONT_SERIF);
  const titleLines = wrapTextToWidth(c, source.title || '未命名图纸', bw - px(10), 2);
  const titleLineH = ptPx(titlePt) * 1.2;
  const titleTop = brandTop + logoS + px(4.4);
  let ty = titleTop + ptPx(titlePt) * 0.84;
  for (const line of titleLines) {
    text(c, line, bx, ty, { size: titlePt, weight: 700, family: FONT_SERIF, color: INK });
    ty += titleLineH;
  }
  const titleBottom = ty - titleLineH + ptPx(titlePt) * 0.28;

  /* 副标题 */
  const subY = titleBottom + px(4.6);
  const orientLabel = plan.orientation === 'portrait' ? '竖版' : '横版';
  const sub = `${plan.paper.toUpperCase()} ${orientLabel} · ${board.shortName} ×${pl.boardCount} 块 · ${pattern.width}×${pattern.height} 格 · ${formatInt(plan.stats.totalBeads)} 颗 / ${plan.stats.colorCount} 色 · 共 ${plan.totalPages} 页`;
  text(c, sub, bx, subY, { size: 8 * fs, weight: 500, color: INK_SOFT, maxWidth: bw });

  /* 强调线 */
  const ruleY = subY + px(3.4);
  c.fillStyle = ACCENT;
  c.fillRect(bx, ruleY, px(18), Math.max(2, px(1.1)));
  c.fillStyle = LINE;
  c.fillRect(bx + px(21), ruleY + px(0.35), Math.max(0, bw - px(21)), Math.max(1, px(0.35)));

  /* 内容区 */
  const contentTop = ruleY + px(6.2);
  const remH = bodyBottom - contentTop;
  const gap = px(4.2);
  const rowAH = Math.min(px(84), Math.max(px(54), remH * 0.38));
  const rowBH = remH - rowAH - px(5);
  const rowBY = contentTop + rowAH + px(5);

  /* ---------- Row A：图案预览 / 原图 / 图纸数据 ---------- */
  const hasSource = !!(sourceImg && plan.opts.includeSource);
  let patternCardW: number;
  let sourceCardW = 0;
  let statsCardW: number;
  if (hasSource) {
    const avail = bw - gap * 2;
    patternCardW = avail * 0.38;
    sourceCardW = avail * 0.24;
    statsCardW = avail * 0.38;
  } else {
    const avail = bw - gap;
    patternCardW = avail * 0.58;
    statsCardW = avail * 0.42;
  }

  /* 图案预览卡 */
  drawCard(c, bx, contentTop, patternCardW, rowAH);
  text(c, '图案预览', bx + pad, contentTop + px(5.3), { size: 5.8 * fs, weight: 600, color: MUTED });
  drawPatternPreview(
    c,
    source,
    bx + pad,
    contentTop + px(8.4),
    patternCardW - pad * 2,
    rowAH - px(8.4) - px(9.6),
  );
  text(
    c,
    `${pattern.width} × ${pattern.height} 格 · ${fmtMm(pl.patternWidthMm)} × ${fmtMm(pl.patternHeightMm)} mm`,
    bx + patternCardW / 2,
    contentTop + rowAH - px(3.7),
    { size: 5.8 * fs, weight: 500, color: MUTED, align: 'center', maxWidth: patternCardW - pad * 2 },
  );

  /* 原图卡 */
  if (hasSource && sourceImg) {
    const sx = bx + patternCardW + gap;
    drawCard(c, sx, contentTop, sourceCardW, rowAH);
    text(c, '原图', sx + pad, contentTop + px(5.3), { size: 5.8 * fs, weight: 600, color: MUTED });
    const svX = sx + pad;
    const svY = contentTop + px(8.4);
    const svW = sourceCardW - pad * 2;
    const svH = rowAH - px(8.4) - px(9.6);
    c.save();
    roundedRectPath(c, svX, svY, svW, svH, px(2.0));
    c.clip();
    c.fillStyle = '#F4EFE6';
    c.fillRect(svX, svY, svW, svH);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    drawImageContain(c, sourceImg, svX, svY, svW, svH);
    c.restore();
    text(c, source.sourceName || '原图', sx + sourceCardW / 2, contentTop + rowAH - px(3.7), {
      size: 5.8 * fs,
      weight: 500,
      color: MUTED,
      align: 'center',
      maxWidth: sourceCardW - pad * 2,
    });
  }

  /* 图纸数据卡 */
  const statsX = hasSource
    ? bx + patternCardW + gap + sourceCardW + gap
    : bx + patternCardW + gap;
  drawCard(c, statsX, contentTop, statsCardW, rowAH);
  text(c, '图纸数据', statsX + pad, contentTop + px(5.3), { size: 5.8 * fs, weight: 600, color: MUTED });

  let printMode: string;
  if (plan.opts.scaleMode === 'fit') printMode = '适应页面';
  else if (plan.pattern.fallbackToArea) printMode = '按可打印区域分页';
  else if (plan.opts.enlarge === 1) printMode = '1:1 实际大小';
  else printMode = `放大 ${plan.opts.enlarge}×`;

  const statRows: Array<[string, string]> = [
    ['总颗数', `${formatInt(plan.stats.totalBeads)} 颗`],
    ['颜色数', `${plan.stats.colorCount} 色`],
    ['成品尺寸', `${fmtMm(pl.patternWidthMm)} × ${fmtMm(pl.patternHeightMm)} mm`],
    ['拼豆板', `${board.shortName} × ${pl.boardCount} 块`],
    ['工作区', `${pl.workspaceWidth}×${pl.workspaceHeight} 格`],
    ['打印方式', printMode],
  ];
  const rowsTop = contentTop + px(9.4);
  const rowsH = rowAH - px(9.4) - px(3.0);
  const rowH = rowsH / statRows.length;
  const valPt = (rowH > px(8) ? 8.4 : 7.0) * fs;
  const labPt = (rowH > px(8) ? 6.0 : 5.4) * fs;
  const statInnerX = statsX + pad;
  const statInnerW = statsCardW - pad * 2;
  statRows.forEach(([label, value], i) => {
    const rowMid = rowsTop + (i + 0.5) * rowH;
    const base = rowMid + ptPx(valPt) * 0.34;
    const labW = measure(c, label, labPt, 500);
    text(c, label, statInnerX, base - px(0.1), { size: labPt, weight: 500, color: MUTED });
    text(c, value, statInnerX + statInnerW, base, {
      size: valPt,
      weight: 700,
      color: INK,
      align: 'right',
      maxWidth: Math.max(0, statInnerW - labW - px(4)),
    });
    if (i < statRows.length - 1) {
      hline(c, statInnerX, statInnerX + statInnerW, rowsTop + (i + 1) * rowH, LINE_FAINT, 1);
    }
  });

  /* ---------- Row B：板图 / 目录 + 校准 ---------- */
  const mapW = (bw - gap) * 0.58;
  const rightX = bx + mapW + gap;
  const rightW = bw - mapW - gap;

  /* 板图卡 */
  drawCard(c, bx, rowBY, mapW, rowBH);
  text(c, '板图 / 页码示意', bx + pad, rowBY + px(5.3), { size: 5.8 * fs, weight: 600, color: MUTED });
  text(c, 'P = PDF 页码', bx + mapW - pad, rowBY + px(5.3), {
    size: 5.4 * fs,
    weight: 500,
    color: MUTED,
    align: 'right',
  });
  drawBoardMap(
    c,
    plan,
    source,
    bx + pad,
    rowBY + px(8.8),
    mapW - pad * 2,
    rowBH - px(8.8) - px(10.8),
  );
  text(
    c,
    '每格 = 一块拼豆板 · 虚线 = 图案范围 · 按 P 页码拼接（A1 为左上角）',
    bx + mapW / 2,
    rowBY + rowBH - px(3.9),
    { size: 5.4 * fs, weight: 500, color: MUTED, align: 'center', maxWidth: mapW - pad * 2 },
  );

  /* 目录卡 */
  const dirH = Math.min(px(58), Math.max(px(30), rowBH * 0.36));
  drawCard(c, rightX, rowBY, rightW, dirH);
  text(c, '打印包目录', rightX + pad, rowBY + px(5.3), { size: 5.8 * fs, weight: 600, color: MUTED });
  const dirItems = buildDirectoryRows(plan);
  const dirTop = rowBY + px(9.4);
  const dirInnerH = dirH - px(9.4) - px(3.2);
  const dirRowH = dirInnerH / Math.max(1, dirItems.length);
  const dirFontPt = dirRowH > px(7.6) ? 7.0 * fs : 6.2 * fs;
  const dirInnerX = rightX + pad;
  const dirInnerW = rightW - pad * 2;
  dirItems.forEach((item, i) => {
    const mid = dirTop + (i + 0.5) * dirRowH;
    const base = mid + ptPx(dirFontPt) * 0.34;
    const rangeW = measure(c, item.range, dirFontPt, 700);
    const labelW = text(c, item.label, dirInnerX, base, {
      size: dirFontPt,
      weight: 500,
      color: INK_SOFT,
      maxWidth: Math.max(0, dirInnerW - rangeW - px(8)),
    });
    text(c, item.range, dirInnerX + dirInnerW, base, {
      size: dirFontPt,
      weight: 700,
      color: ACCENT_DARK,
      align: 'right',
    });
    const lineStart = dirInnerX + labelW + px(2.2);
    const lineEnd = dirInnerX + dirInnerW - rangeW - px(2.2);
    if (lineEnd - lineStart > px(3)) {
      c.save();
      c.strokeStyle = LINE;
      c.lineWidth = Math.max(1, px(0.28));
      c.setLineDash([px(0.35), px(1.25)]);
      c.beginPath();
      c.moveTo(lineStart, base - px(0.7));
      c.lineTo(lineEnd, base - px(0.7));
      c.stroke();
      c.restore();
    }
  });

  /* 校准卡 */
  const calY = rowBY + dirH + px(4);
  const calH = rowBY + rowBH - calY;
  drawCard(c, rightX, calY, rightW, calH);
  text(c, '打印校准', rightX + pad, calY + px(5.3), { size: 5.8 * fs, weight: 600, color: MUTED });
  const rulerX = rightX + pad;
  /* 卡片较高时在底部补一块“尺寸核对”信息，避免留白；较矮（如 A4 横版）则省略 */
  const calInfoH = calH >= px(46) ? px(15) : 0;
  const infoTop = calY + calH - calInfoH;
  const tipInnerW = rightW - pad * 2;
  const tipFontPt = 5.8 * fs;
  const tipLineH = ptPx(tipFontPt) * 1.55;

  const tips: string[] = [
    '打印时选择「实际大小 / 100%」，不要选「适应页面」或「缩小到可打印区域」。',
    '打印后用直尺量上方标尺，应为 50.0 mm；有偏差请检查打印缩放。',
    plan.pattern.fallbackToArea
      ? '本次 1:1 超出可打印区域，已按区域分页；请按页眉的列/行范围与 P 页码拼接。'
      : `1:1 页每格 ${fmtMm(pl.board.pitchMm * plan.opts.enlarge)} mm；拼板时按页眉的列/行范围对齐，沿格线裁切。`,
    '多板拼合：先按板号（A1、B1…）摆好各板，再按页眉列/行范围对齐；裁切线为珊瑚橙。',
    plan.opts.includeColorSteps
      ? '分色施工图：按组逐页拼装，先拼本页高亮色，淡化色仅作定位参考。'
      : '封面为暖纸底；图纸与 BOM 页为白底。如需省墨，可只打印图纸页。',
    '色卡 HEX 为屏幕参考值，实物颜色以品牌豆为准；建议先比对实物再大批量拼装。',
  ];

  /* 先按可用高度决定能放几行提示，再把“标尺 + 提示”整体在卡片内垂直居中 */
  const calAvailH = infoTop - (calY + px(9)) - px(2.5);
  const maxLines = Math.max(0, Math.floor((calAvailH - px(2.6) - px(4.8)) / tipLineH));
  setFont(c, ptPx(tipFontPt), 400, FONT_SANS);
  const tipLines: string[] = [];
  for (const tip of tips) {
    if (tipLines.length >= maxLines) break;
    setFont(c, ptPx(tipFontPt), 400, FONT_SANS);
    const wrapped = wrapTextToWidth(c, `· ${tip}`, tipInnerW, 3);
    if (tipLines.length + wrapped.length > maxLines && tipLines.length > 0) break;
    for (const line of wrapped) {
      if (tipLines.length >= maxLines) break;
      tipLines.push(line);
    }
  }
  const tipBlockH = px(2.6) + px(4.8) + tipLines.length * tipLineH;
  const tipTopPad = Math.max(0, (calAvailH - tipBlockH) / 2);
  const rulerLineY = calY + px(9) + tipTopPad + px(2.6);
  drawRuler(c, rulerX, rulerLineY, {
    lengthMm: 50,
    labelMms: [0, 10, 20, 30, 40, 50],
    majorTickMm: 2.6,
    minorTickMm: 1.5,
    labelPt: 5.6 * fs,
    lineWidthPx: 3,
    color: INK_SOFT,
    labelColor: MUTED,
  });
  const tipTop = rulerLineY + px(4.8);
  tipLines.forEach((line, i) => {
    text(c, line, rightX + pad, tipTop + i * tipLineH + ptPx(tipFontPt) * 0.82, {
      size: tipFontPt,
      weight: 400,
      color: INK_SOFT,
      maxWidth: tipInnerW,
    });
  });

  /* 尺寸核对（仅高卡显示；锚定卡片底部） */
  if (calInfoH > 0) {
    hline(c, rightX + pad, rightX + rightW - pad, infoTop + px(1.0), LINE_FAINT, Math.max(1, px(0.22)));
    const calCellMm = plan.pattern.cellMm;
    const line1 = `成品 ${fmtMm(pl.patternWidthMm)} × ${fmtMm(pl.patternHeightMm)} mm · 工作区 ${fmtMm(pl.workspaceWidthMm)} × ${fmtMm(pl.workspaceHeightMm)} mm`;
    const line2 = `每格 ${calCellMm.toFixed(2)} mm · ${board.shortName} × ${pl.boardCount} 块 · 共 ${plan.totalPages} 页`;
    text(c, line1, rightX + pad, infoTop + px(5.2), {
      size: 5.7 * fs,
      weight: 600,
      color: INK_SOFT,
      maxWidth: tipInnerW,
    });
    text(c, line2, rightX + pad, infoTop + px(9.6), {
      size: 5.4 * fs,
      weight: 400,
      color: MUTED,
      maxWidth: tipInnerW,
    });
  }

  /* 页脚 */
  drawFooter(c, plan, {
    pageNo: 1,
    title: source.title || '未命名图纸',
    infoLine: `封面 · ${board.shortName} ×${pl.boardCount} 块 · 图案 ${pattern.width}×${pattern.height} 格 · ${fmtMm(pl.patternWidthMm)}×${fmtMm(pl.patternHeightMm)} mm · 共 ${plan.totalPages} 页`,
  });
}

/* ------------------------------------------------------------------ 网格绘制（图案页 / 分色页共用） */

interface GridSpec {
  /** 可用网格区域（px，已扣除坐标带） */
  area: { x: number; y: number; width: number; height: number };
  tile: { x: number; y: number; width: number; height: number };
  cellPx: number;
  /** 淡化/全彩目标：null 表示全彩 */
  targetCodes: Set<string> | null;
  /** 淡化程度（默认 0.6 白化） */
  fade?: number;
  showCodes: boolean;
  showCoordinates: boolean;
}

function drawWorkspaceGrid(
  c: CanvasRenderingContext2D,
  plan: PdfPlan,
  source: ExportContext,
  ws: { width: number; height: number; cells: (string | null)[] },
  spec: GridSpec,
): { gridX: number; gridY: number; gridW: number; gridH: number } {
  const { area, tile, cellPx, targetCodes } = spec;
  const fade = spec.fade ?? 0.6;
  const board = source.placement.board;
  const pl = source.placement;
  const map = colorByCode(source);
  const gridW = Math.round(tile.width * cellPx);
  const gridH = Math.round(tile.height * cellPx);
  const gridX = Math.round(area.x + (area.width - gridW) / 2);
  const gridY = Math.round(area.y + (area.height - gridH) / 2);
  const bx = (i: number) => gridX + Math.round(i * cellPx);
  const by = (j: number) => gridY + Math.round(j * cellPx);
  const x1 = bx(tile.width);
  const y1 = by(tile.height);
  const width = tile.width;
  const height = tile.height;

  /* 单元格 */
  const dots: Array<[number, number]> = [];
  const dotR = Math.max(1, Math.round(cellPx * 0.06));
  const showDots = cellPx >= 9;
  for (let r = 0; r < height; r++) {
    const wy = tile.y + r;
    const yTop = by(r);
    const yBot = by(r + 1);
    for (let col = 0; col < width; col++) {
      const wx = tile.x + col;
      const code = ws.cells[wy * ws.width + wx] ?? null;
      const xL = bx(col);
      const xR = bx(col + 1);
      if (code == null) {
        c.fillStyle = EMPTY_CELL;
        c.fillRect(xL, yTop, xR - xL, yBot - yTop);
        if (showDots) dots.push([(xL + xR) / 2, (yTop + yBot) / 2]);
      } else {
        const color = resolveColor(map, code);
        let fill = color.hex;
        if (targetCodes && !targetCodes.has(code)) fill = mixHex(color.hex, '#FFFFFF', fade);
        c.fillStyle = fill;
        c.fillRect(xL, yTop, xR - xL, yBot - yTop);
      }
    }
  }
  if (showDots && dots.length) {
    c.fillStyle = EMPTY_DOT;
    c.beginPath();
    for (const [cx, cy] of dots) {
      c.moveTo(cx + dotR, cy);
      c.arc(cx, cy, dotR, 0, Math.PI * 2);
    }
    c.fill();
  }

  /* 网格线 */
  const lwGrid = Math.max(1, Math.round(cellPx * 0.028));
  const lwFive = Math.max(1, Math.round(cellPx * 0.045));
  for (let col = 1; col < width; col++) {
    c.fillStyle = 'rgba(35,31,26,0.15)';
    c.fillRect(bx(col) - Math.floor(lwGrid / 2), gridY, lwGrid, y1 - gridY);
  }
  for (let r = 1; r < height; r++) {
    c.fillStyle = 'rgba(35,31,26,0.15)';
    c.fillRect(gridX, by(r) - Math.floor(lwGrid / 2), x1 - gridX, lwGrid);
  }
  /* 每 5 格强调线（按工作区全局坐标） */
  for (let col = 1; col < width; col++) {
    if ((tile.x + col) % 5 === 0) {
      c.fillStyle = 'rgba(35,31,26,0.33)';
      c.fillRect(bx(col) - Math.floor(lwFive / 2), gridY, lwFive, y1 - gridY);
    }
  }
  for (let r = 1; r < height; r++) {
    if ((tile.y + r) % 5 === 0) {
      c.fillStyle = 'rgba(35,31,26,0.33)';
      c.fillRect(gridX, by(r) - Math.floor(lwFive / 2), x1 - gridX, lwFive);
    }
  }

  /* 板界线（图案内部的板边界） */
  const lwBoard = Math.max(2, Math.round(cellPx * 0.09));
  for (let k = 1; k < pl.boardsAcross; k++) {
    const local = k * board.cols - tile.x;
    if (local > 0 && local < width) {
      c.fillStyle = INK;
      c.fillRect(bx(local) - Math.floor(lwBoard / 2), gridY, lwBoard, y1 - gridY);
    }
  }
  for (let k = 1; k < pl.boardsDown; k++) {
    const local = k * board.rows - tile.y;
    if (local > 0 && local < height) {
      c.fillStyle = INK;
      c.fillRect(gridX, by(local) - Math.floor(lwBoard / 2), x1 - gridX, lwBoard);
    }
  }

  /* 外框：板边 = 墨色；裁切线 = 珊瑚橙（区域分页时提示拼接） */
  const leftAligned = tile.x % board.cols === 0;
  const rightAligned = (tile.x + tile.width) % board.cols === 0;
  const topAligned = tile.y % board.rows === 0;
  const bottomAligned = (tile.y + tile.height) % board.rows === 0;
  const borderLw = Math.max(2, Math.round(cellPx * 0.1));
  c.fillStyle = leftAligned ? INK : ACCENT;
  c.fillRect(gridX, gridY, borderLw, y1 - gridY);
  c.fillStyle = rightAligned ? INK : ACCENT;
  c.fillRect(x1 - borderLw, gridY, borderLw, y1 - gridY);
  c.fillStyle = topAligned ? INK : ACCENT;
  c.fillRect(gridX, gridY, x1 - gridX, borderLw);
  c.fillStyle = bottomAligned ? INK : ACCENT;
  c.fillRect(gridX, y1 - borderLw, x1 - gridX, borderLw);

  /* 色号 */
  if (spec.showCodes) {
    const baseFontPx = Math.max(7, Math.round(cellPx * 0.4));
    const cache = new Map<string, { fontPx: number; color: string }>();
    let lastFont = -1;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let r = 0; r < height; r++) {
      const wy = tile.y + r;
      const cy = by(r) + (by(r + 1) - by(r)) / 2 + 0.5;
      for (let col = 0; col < width; col++) {
        const wx = tile.x + col;
        const code = ws.cells[wy * ws.width + wx];
        if (code == null) continue;
        if (targetCodes && !targetCodes.has(code)) continue;
        let entry = cache.get(code);
        if (!entry) {
          const hex = resolveColor(map, code).hex;
          setFont(c, 100, 600, FONT_SANS);
          const ratio = c.measureText(code).width / 100;
          const fontPx = Math.min(baseFontPx, (cellPx * 0.84) / Math.max(0.01, ratio));
          entry = { fontPx, color: readableTextColor(hex) };
          cache.set(code, entry);
          // 测量时把字体临时改成了 100px；这里必须让 lastFont 失效，确保下方重新设置。
          lastFont = -1;
        }
        if (entry.fontPx < 5.5) continue;
        if (entry.fontPx !== lastFont) {
          setFont(c, entry.fontPx, 600, FONT_SANS);
          lastFont = entry.fontPx;
        }
        c.fillStyle = entry.color;
        c.fillText(code, (bx(col) + bx(col + 1)) / 2, cy);
      }
    }
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
  }

  /* 坐标（每 5 格 + 边缘；工作区 1 起） */
  if (spec.showCoordinates) {
    setFont(c, ptPx(6.5), 600, FONT_SANS);
    c.fillStyle = '#6E6557';
    const topBase = gridY - mmPx(1.6);
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    for (let col = 0; col < width; col++) {
      const gcol = tile.x + col + 1;
      if (col === 0 || col === width - 1 || gcol % 5 === 0) {
        c.fillText(String(gcol), (bx(col) + bx(col + 1)) / 2, topBase);
      }
    }
    c.textAlign = 'right';
    c.textBaseline = 'middle';
    const leftX = gridX - mmPx(1.9);
    for (let r = 0; r < height; r++) {
      const grow = tile.y + r + 1;
      if (r === 0 || r === height - 1 || grow % 5 === 0) {
        c.fillText(String(grow), leftX, (by(r) + by(r + 1)) / 2 + 1);
      }
    }
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
  }

  return { gridX, gridY, gridW, gridH };
}

/* ------------------------------------------------------------------ 图纸页 */

function patternPageMeta(page: PdfPatternPage): string {
  const parts: string[] = [`列 ${page.colFrom}–${page.colTo} · 行 ${page.rowFrom}–${page.rowTo}`];
  const nb: string[] = [];
  if (page.neighbors.left != null) nb.push(`左接 P${page.neighbors.left}`);
  if (page.neighbors.right != null) nb.push(`右接 P${page.neighbors.right}`);
  if (page.neighbors.up != null) nb.push(`上接 P${page.neighbors.up}`);
  if (page.neighbors.down != null) nb.push(`下接 P${page.neighbors.down}`);
  if (nb.length) parts.push(nb.join(' · '));
  return parts.join(' · ');
}

function patternPageFooterInfo(plan: PdfPlan, page: PdfPatternPage, source: ExportContext): string {
  const board = source.placement.board;
  const parts: string[] = [];
  if (page.layout === 'board') {
    parts.push(`板 ${page.boardLabels[0] ?? ''}`);
  } else if (page.boardLabels.length) {
    parts.push(`含板 ${summarizeLabels(page.boardLabels)}`);
  }
  parts.push(`列 ${page.colFrom}–${page.colTo} 行 ${page.rowFrom}–${page.rowTo}`);
  if (page.patternCoverage) {
    parts.push(
      `图案 列 ${page.patternCoverage.colFrom}–${page.patternCoverage.colTo} 行 ${page.patternCoverage.rowFrom}–${page.patternCoverage.rowTo}`,
    );
  } else {
    parts.push('本页无图案（留白板位）');
  }
  if (page.fit) {
    const pct = Math.round((page.cellMm / board.pitchMm) * 100);
    parts.push(`缩放至 ${page.cellMm.toFixed(2)} mm/格（${pct}%）`);
  } else if (plan.opts.enlarge === 1) {
    parts.push(`1:1 实际大小（每格 ${page.cellMm.toFixed(2)} mm）`);
  } else {
    parts.push(`放大 ${plan.opts.enlarge}×（每格 ${page.cellMm.toFixed(2)} mm）`);
  }
  return parts.join(' · ');
}

function drawPatternPage(
  c: CanvasRenderingContext2D,
  plan: PdfPlan,
  page: PdfPatternPage,
  source: ExportContext,
  ws: { width: number; height: number; cells: (string | null)[] },
): void {
  const g = plan.geom;
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, plan.pageWpx, plan.pageHpx);

  const board = source.placement.board;
  const pl = source.placement;
  const pattern = source.pattern;
  drawHeader(c, plan, {
    eyebrow: `豆格 · 拼豆图纸 / ${board.shortName} · 图案 ${pattern.width}×${pattern.height} 格（${fmtMm(pl.patternWidthMm)}×${fmtMm(pl.patternHeightMm)} mm）`,
    title: source.title || '未命名图纸',
    badge: page.badge,
    meta: patternPageMeta(page),
  });

  const gridArea = {
    x: mmPx(g.grid.x),
    y: mmPx(g.grid.y),
    width: mmPx(g.grid.width),
    height: mmPx(g.grid.height),
  };
  drawWorkspaceGrid(c, plan, source, ws, {
    area: gridArea,
    tile: page.tile,
    cellPx: mmPx(page.cellMm),
    targetCodes: null,
    showCodes: plan.opts.showCodes,
    showCoordinates: plan.opts.showCoordinates,
  });

  drawFooter(c, plan, {
    pageNo: page.pageNo,
    title: source.title || '未命名图纸',
    infoLine: patternPageFooterInfo(plan, page, source),
  });
}

/* ------------------------------------------------------------------ BOM 页 */

interface BomFieldsPx {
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

function bomFieldsFor(
  contentX: number,
  contentW: number,
  hasOwned: boolean,
  swatchPx: number,
  swatchGapPx: number,
): BomFieldsPx {
  const rem = contentW - swatchPx - swatchGapPx;
  const frac = hasOwned
    ? { code: 0.17, name: 0.31, count: 0.14, share: 0.13, owned: 0.12, remain: 0.13 }
    : { code: 0.2, name: 0.44, count: 0.18, share: 0.18, owned: 0, remain: 0 };
  const e0 = contentX + swatchPx + swatchGapPx;
  const edge = (acc: number) => e0 + Math.round(rem * acc);
  const e1 = edge(frac.code);
  const e2 = edge(frac.code + frac.name);
  const e3 = edge(frac.code + frac.name + frac.count);
  const e4 = edge(frac.code + frac.name + frac.count + frac.share);
  const e5 = edge(frac.code + frac.name + frac.count + frac.share + frac.owned);
  return {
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
    remainW: hasOwned ? e0 + rem - e5 : 0,
  };
}

function drawBomPage(
  c: CanvasRenderingContext2D,
  plan: PdfPlan,
  pageIndex: number,
  source: ExportContext,
): void {
  const g = plan.geom;
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, plan.pageWpx, plan.pageHpx);

  const bomPlan: PdfBomPlan = plan.bomPlan;
  const bom = plan.bomData;
  const totalBeads = plan.stats.totalBeads;
  const colorCount = bom.rows.length;
  const totalPages = bomPlan.pages;
  const bodyX = mmPx(g.body.x);
  const bodyY = mmPx(g.body.y);
  const bodyW = mmPx(g.body.width);
  const bodyH = mmPx(g.body.height);

  drawHeader(c, plan, {
    eyebrow: '豆格 · 拼豆图纸 / 备料清单',
    title: '备料清单 BOM',
    badge: `第 ${pageIndex + 1} / ${totalPages} 页`,
    meta: bom.summary.hasOwned
      ? `已有 ${formatInt(bom.summary.ownedTotal ?? 0)} 颗 · 还差 ${formatInt(bom.summary.remainingTotal ?? 0)} 颗`
      : '按用量降序 · 占比按颗数',
  });

  /* 概览条 */
  const summaryH = mmPx(12);
  const summaryY = bodyY;
  fillRoundedRect(c, bodyX, summaryY, bodyW, summaryH, mmPx(2.6), WARM_CARD);
  strokeRoundedRect(c, bodyX + 0.5, summaryY + 0.5, bodyW - 1, summaryH - 1, mmPx(2.6), LINE, 1);
  const items: Array<{ label: string; value: string; color?: string }> = [
    { label: '色号数', value: `${colorCount} 色` },
    { label: '总颗数', value: `${formatInt(totalBeads)} 颗` },
  ];
  if (bom.summary.hasOwned) {
    items.push({ label: '已有合计', value: `${formatInt(bom.summary.ownedTotal ?? 0)} 颗` });
    items.push({
      label: '还差合计',
      value: `${formatInt(bom.summary.remainingTotal ?? 0)} 颗`,
      color: (bom.summary.remainingTotal ?? 0) > 0 ? ACCENT_DARK : SAGE,
    });
  } else {
    items.push({ label: '色卡', value: source.palette.shortName || source.palette.name });
    items.push({ label: '用量排序', value: '由多到少' });
  }
  const itemW = bodyW / items.length;
  items.forEach((it, i) => {
    const ix = bodyX + i * itemW;
    text(c, it.label, ix + mmPx(4.5), summaryY + mmPx(4.6), { size: 5.6, weight: 600, color: MUTED });
    text(c, it.value, ix + mmPx(4.5), summaryY + mmPx(9.5), {
      size: 9.2,
      weight: 700,
      color: it.color ?? INK,
      maxWidth: itemW - mmPx(9),
    });
    if (i > 0) {
      c.fillStyle = LINE;
      c.fillRect(Math.round(ix), Math.round(summaryY + mmPx(2.6)), Math.max(1, mmPx(0.25)), Math.round(summaryH - mmPx(5.2)));
    }
  });

  /* 表格 */
  const tableTop = bodyY + mmPx(PDF_BOM_LAYOUT.summaryH);
  const cols = bomPlan.cols;
  const rowsPerPage = bomPlan.rowsPerPage;
  const rowH = mmPx(PDF_BOM_LAYOUT.rowH);
  const headerH = mmPx(PDF_BOM_LAYOUT.headerH);
  const colGap = mmPx(PDF_BOM_LAYOUT.colGap);
  const colW = (bodyW - colGap * (cols - 1)) / cols;
  const colPadX = mmPx(PDF_BOM_LAYOUT.colPadX);
  const swatchPx = mmPx(PDF_BOM_LAYOUT.swatchSize);
  const swatchGap = mmPx(1.8);
  const hasOwned = bom.summary.hasOwned;

  const capacity = cols * rowsPerPage;
  const start = pageIndex * capacity;
  const pageRows = bom.rows.slice(start, start + capacity);
  const rowsForThisPage = Math.max(1, Math.ceil(pageRows.length / cols));

  const headerBase = tableTop + headerH * 0.66;
  const underlineLw = Math.max(1, mmPx(0.4));
  /* 列间分隔线只画到本页实际用到的行，避免几色时拖出一条长线 */
  const tableH = headerH + rowsForThisPage * rowH;

  for (let ci = 0; ci < cols; ci++) {
    const colX = bodyX + ci * (colW + colGap);
    const contentX = colX + colPadX;
    const contentW = colW - colPadX * 2;
    const f = bomFieldsFor(contentX, contentW, hasOwned, swatchPx, swatchGap);

    /* 列间细分隔线 */
    if (ci > 0) {
      c.fillStyle = LINE_FAINT;
      c.fillRect(Math.round(colX - colGap / 2), Math.round(tableTop), Math.max(1, mmPx(0.22)), Math.round(tableH));
    }

    /* 表头 */
    c.fillStyle = 'rgba(35,31,26,0.5)';
    c.fillRect(f.contentX, Math.round(tableTop + headerH) - Math.round(underlineLw), f.contentW, Math.round(underlineLw));
    text(c, '色号', f.codeX, headerBase, { size: 5.6, weight: 600, color: MUTED });
    text(c, '名称', f.nameX, headerBase, { size: 5.6, weight: 600, color: MUTED });
    text(c, '颗数', f.countX + f.countW, headerBase, { size: 5.6, weight: 600, color: MUTED, align: 'right' });
    text(c, '占比', f.shareX + f.shareW, headerBase, { size: 5.6, weight: 600, color: MUTED, align: 'right' });
    if (hasOwned) {
      text(c, '已有', f.ownedX + f.ownedW, headerBase, { size: 5.6, weight: 600, color: MUTED, align: 'right' });
      text(c, '还差', f.remainX + f.remainW, headerBase, { size: 5.6, weight: 600, color: MUTED, align: 'right' });
    }

    const slice = pageRows.slice(ci * rowsForThisPage, (ci + 1) * rowsForThisPage);
    slice.forEach((row: BomRow, i: number) => {
      const rowY = tableTop + headerH + i * rowH;
      if (i % 2 === 1) {
        c.fillStyle = ZEBRA;
        c.fillRect(f.contentX, Math.round(rowY), f.contentW, Math.round(rowH));
      }
      c.fillStyle = LINE_SOFT;
      c.fillRect(f.contentX, Math.round(rowY + rowH) - 1, f.contentW, 1);

      /* 色块 */
      const sy = rowY + (rowH - swatchPx) / 2;
      fillRoundedRect(c, f.swatchX, sy, swatchPx, swatchPx, mmPx(1.2), row.hex);
      strokeRoundedRect(c, f.swatchX + 0.5, sy + 0.5, swatchPx - 1, swatchPx - 1, mmPx(1.2), 'rgba(35,31,26,0.18)', 1.5);

      const ty = rowY + rowH / 2 + 1;
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      text(c, row.code, f.codeX, ty, { size: 6.9, weight: 700, color: INK, maxWidth: f.codeW, baseline: 'middle' });
      text(c, row.name || row.code, f.nameX, ty, {
        size: 6.9,
        weight: 400,
        color: INK_SOFT,
        maxWidth: f.nameW,
        baseline: 'middle',
      });
      text(c, formatInt(row.count), f.countX + f.countW, ty, {
        size: 6.9,
        weight: 600,
        color: INK,
        align: 'right',
        baseline: 'middle',
      });
      text(c, formatShare(row.share), f.shareX + f.shareW, ty, {
        size: 6.6,
        weight: 400,
        color: MUTED,
        align: 'right',
        baseline: 'middle',
      });
      if (hasOwned && row.owned != null && row.remaining != null) {
        text(c, formatInt(row.owned), f.ownedX + f.ownedW, ty, {
          size: 6.7,
          weight: 500,
          color: INK_SOFT,
          align: 'right',
          baseline: 'middle',
        });
        text(c, formatInt(row.remaining), f.remainX + f.remainW, ty, {
          size: 6.9,
          weight: 700,
          color: row.remaining > 0 ? ACCENT_DARK : SAGE,
          align: 'right',
          baseline: 'middle',
        });
      }
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
    });
  }

  /* 备料说明（锚定版心底部；行数很多时自动省略，避免压到表格） */
  const bomTableBottom = tableTop + headerH + rowsForThisPage * rowH;
  const bodyBottom = bodyY + bodyH;
  if (bodyBottom - bomTableBottom >= mmPx(6)) {
    const noteY = bodyBottom - mmPx(0.6);
    const noteRuleY = Math.max(bomTableBottom + mmPx(1.2), noteY - mmPx(4.4));
    hline(c, bodyX, bodyX + bodyW, noteRuleY, LINE_FAINT, Math.max(1, mmPx(0.22)));
    text(
      c,
      '备料说明：按本图用量统计；已有量超过需求时按需求封顶；未记录色号视为已有 0；占比按颗数计算；建议每色多备约 5% 余量。',
      bodyX,
      noteY,
      { size: 5.5, weight: 400, color: MUTED, maxWidth: bodyW },
    );
  }

  /* 页脚 */
  const infoParts = [
    `备料清单 · 第 ${pageIndex + 1} / ${totalPages} 页`,
    `共 ${colorCount} 色 / ${formatInt(totalBeads)} 颗`,
  ];
  if (bom.summary.hasOwned) {
    infoParts.push(`已有 ${formatInt(bom.summary.ownedTotal ?? 0)} 颗`);
    infoParts.push(`还差 ${formatInt(bom.summary.remainingTotal ?? 0)} 颗`);
  }
  drawFooter(c, plan, {
    pageNo: bomPlan.pageNos[pageIndex] ?? 0,
    title: source.title || '未命名图纸',
    infoLine: infoParts.join(' · '),
  });
}

/* ------------------------------------------------------------------ 分色施工图页 */

function drawColorStepPage(
  c: CanvasRenderingContext2D,
  plan: PdfPlan,
  group: PdfColorStepGroup,
  source: ExportContext,
  ws: { width: number; height: number; cells: (string | null)[] },
): void {
  const g = plan.geom;
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, plan.pageWpx, plan.pageHpx);

  const bodyX = mmPx(g.body.x);
  const bodyY = mmPx(g.body.y);
  const bodyW = mmPx(g.body.width);
  const bodyBottom = mmPx(g.body.y + g.body.height);
  const board = source.placement.board;
  const pl = source.placement;
  const wsW = pl.workspaceWidth;
  const wsH = pl.workspaceHeight;
  const map = colorByCode(source);

  /* ---- 本页色号 chips 布局 ---- */
  const chipFontPt = 6.6;
  const chipH = mmPx(7.0);
  const chipGapX = mmPx(2.0);
  const chipGapY = mmPx(1.6);
  const chipPadX = mmPx(2.2);
  const swatchPx = mmPx(3.6);
  const innerGap = mmPx(1.4);
  const nameMax = mmPx(24);
  interface StepChip {
    x: number;
    y: number;
    w: number;
    h: number;
    swatchX: number;
    swatchY: number;
    codeX: number;
    nameX: number;
    countX: number;
    textY: number;
    code: string;
    nameText: string;
    countText: string;
  }
  const chips: StepChip[] = [];
  const stripTop = bodyY + mmPx(1.2);
  let cx = 0;
  let row = 0;
  for (const u of group.colors) {
    const color = u.color;
    const codeW = measure(c, color.code, chipFontPt, 700);
    const nameRaw = color.name && color.name !== color.code ? color.name : '';
    let nameText = '';
    let nameW = 0;
    if (nameRaw) {
      setFont(c, ptPx(chipFontPt), 400, FONT_SANS);
      nameText = truncateToWidth(c, nameRaw, nameMax);
      nameW = c.measureText(nameText).width;
    }
    const countText = `× ${formatInt(u.count)}`;
    const countW = measure(c, countText, chipFontPt, 600);
    const chipW =
      chipPadX * 2 +
      swatchPx +
      innerGap +
      codeW +
      (nameText ? innerGap + nameW : 0) +
      innerGap +
      countW;
    if (cx > 0 && cx + chipW > bodyW) {
      cx = 0;
      row++;
    }
    const x = bodyX + cx;
    const y = stripTop + row * (chipH + chipGapY);
    chips.push({
      x,
      y,
      w: Math.min(chipW, bodyW),
      h: chipH,
      swatchX: x + chipPadX,
      swatchY: y + (chipH - swatchPx) / 2,
      codeX: x + chipPadX + swatchPx + innerGap,
      nameX: x + chipPadX + swatchPx + innerGap + codeW + innerGap,
      countX: x + Math.min(chipW, bodyW) - chipPadX,
      textY: y + chipH / 2 + 1,
      code: color.code,
      nameText,
      countText,
    });
    cx += chipW + chipGapX;
  }
  const chipRows = row + 1;
  const stripH = chipRows * chipH + (chipRows - 1) * chipGapY;

  /* ---- 网格区域 ---- */
  const gridArea = {
    x: bodyX + mmPx(8),
    y: bodyY + mmPx(1.2) + stripH + mmPx(4.6) + mmPx(6.5),
    width: bodyW - mmPx(9.5),
    height: 0,
  };
  gridArea.height = Math.max(mmPx(20), bodyBottom - gridArea.y - mmPx(1.5));
  // gridArea 是 300dpi 像素；先按 px/cell 适配，再换算为 mm/格用于页眉页脚与缩放百分比。
  const cellPx = Math.min(gridArea.width / wsW, gridArea.height / wsH);
  const cellMm = cellPx / mmPx(1);
  const pct = Math.round((cellMm / board.pitchMm) * 100);

  /* ---- 页眉 ---- */
  drawHeader(c, plan, {
    eyebrow: '豆格 · 拼豆图纸 / 分色施工图',
    title: `分色施工 · 第 ${group.index + 1} / ${plan.colorSteps.groups.length} 组`,
    badge: `本页 ${group.colors.length} 色 · ${formatInt(group.count)} 颗`,
    meta: `其余色淡化 60% · 缩放至 ${cellMm.toFixed(2)} mm/格（${pct}%）`,
  });

  /* ---- chips ---- */
  for (const chip of chips) {
    fillRoundedRect(c, chip.x, chip.y, chip.w, chip.h, chip.h / 2, CHIP_BG);
    strokeRoundedRect(c, chip.x + 0.5, chip.y + 0.5, chip.w - 1, chip.h - 1, chip.h / 2, LINE, 1.5);
    const color = map.get(chip.code);
    const hex = color?.hex ?? '#CCCCCC';
    fillRoundedRect(c, chip.swatchX, chip.swatchY, swatchPx, swatchPx, mmPx(0.9), hex);
    strokeRoundedRect(c, chip.swatchX + 0.5, chip.swatchY + 0.5, swatchPx - 1, swatchPx - 1, mmPx(0.9), 'rgba(35,31,26,0.18)', 1);
    c.textBaseline = 'middle';
    text(c, chip.code, chip.codeX, chip.textY, { size: chipFontPt, weight: 700, color: INK, baseline: 'middle' });
    if (chip.nameText) {
      text(c, chip.nameText, chip.nameX, chip.textY, {
        size: chipFontPt,
        weight: 400,
        color: INK_SOFT,
        baseline: 'middle',
        maxWidth: nameMax,
      });
    }
    text(c, chip.countText, chip.countX, chip.textY, {
      size: chipFontPt,
      weight: 700,
      color: ACCENT_DARK,
      align: 'right',
      baseline: 'middle',
    });
    c.textBaseline = 'alphabetic';
  }

  /* ---- 网格（本页目标色全彩，其余淡化 60%） ---- */
  const targetCodes = new Set(group.colors.map((u) => u.color.code));
  drawWorkspaceGrid(c, plan, source, ws, {
    area: gridArea,
    tile: { x: 0, y: 0, width: wsW, height: wsH },
    cellPx,
    targetCodes,
    fade: 0.6,
    showCodes: plan.opts.showCodes,
    showCoordinates: plan.opts.showCoordinates,
  });

  /* ---- 页脚 ---- */
  const codes = group.colors.map((u) => u.color.code).join('、');
  drawFooter(c, plan, {
    pageNo: group.pageNo,
    title: source.title || '未命名图纸',
    infoLine: `分色施工 第 ${group.index + 1} / ${plan.colorSteps.groups.length} 组 · 本页色号 ${codes} · 缩放至 ${cellMm.toFixed(2)} mm/格（${pct}%）`,
  });
}

/* ------------------------------------------------------------------ 对外入口 */

export type { ExportContext };

/**
 * 生成 PDF 打印包（Blob）。
 *
 * - 与 `estimatePdf` 共用 `planPdf` 的分页计划；预计超过 200 页时直接抛出中文错误；
 * - `onProgress(done, total, label)`：每页渲染前后回调，便于弹窗显示进度；
 * - 页面用 300 DPI 离屏 Canvas 渲染后整页嵌入：封面含原图时用 JPEG(q=0.94)，
 *   其余页面用 PNG（平面色块/文字更清晰、体积可控）。
 */
export async function buildPdf(
  ctx: ExportContext,
  opts: PdfOptions,
  onProgress?: (done: number, total: number, label: string) => void,
): Promise<Blob> {
  assertExportContext(ctx);
  const plan = planPdf(ctx, opts);
  if (plan.totalPages > PDF_MAX_PAGES) {
    throw new Error(
      `预计共 ${plan.totalPages} 页，超过单次生成上限 ${PDF_MAX_PAGES} 页，无法生成；请换 A3、改用“适应页面”、关闭分色施工图或减少拼豆板数量。`,
    );
  }
  if (plan.totalPages < 1) {
    throw new Error('分页计划为空，无法生成 PDF。');
  }
  if (!canvasAvailable()) {
    throw new Error('当前环境不支持 Canvas 渲染（需要在浏览器中运行）。');
  }

  await awaitFontsReady();
  const ws = expandToWorkspace(ctx.pattern, ctx.placement);
  const handle = createCanvas2D(plan.pageWpx, plan.pageHpx);
  const canvas = handle.canvas;
  const c = handle.ctx;

  /* 封面原图（仅在需要时加载） */
  let sourceImg: HTMLImageElement | null = null;
  if (plan.cover.enabled && plan.opts.includeSource && ctx.sourceDataUrl) {
    sourceImg = await loadImage(ctx.sourceDataUrl);
  }

  /* 页面任务列表（与计划严格同序：封面 → 图纸 → BOM → 分色） */
  const tasks: Array<{ label: string; draw: () => void }> = [];
  if (plan.cover.enabled) {
    tasks.push({ label: '封面', draw: () => drawCover(c, plan, ctx, sourceImg) });
  }
  for (const page of plan.pattern.pages) {
    tasks.push({
      label: `图纸 ${page.badge}`,
      draw: () => drawPatternPage(c, plan, page, ctx, ws),
    });
  }
  if (plan.bomPlan.enabled) {
    for (let i = 0; i < plan.bomPlan.pages; i++) {
      tasks.push({
        label: `备料清单 ${i + 1}/${plan.bomPlan.pages}`,
        draw: () => drawBomPage(c, plan, i, ctx),
      });
    }
  }
  for (const group of plan.colorSteps.groups) {
    tasks.push({
      label: `分色施工 ${group.index + 1}/${plan.colorSteps.groups.length}`,
      draw: () => drawColorStepPage(c, plan, group, ctx, ws),
    });
  }
  if (tasks.length !== plan.totalPages) {
    throw new Error(`PDF 分页计划与页面任务数量不一致（计划 ${plan.totalPages} 页，任务 ${tasks.length} 页）。`);
  }

  const doc = new jsPDF({
    unit: 'mm',
    format: [plan.pageWidthMm, plan.pageHeightMm],
    orientation: plan.orientation,
    compress: true,
  });

  const total = tasks.length;
  onProgress?.(0, total, '准备渲染…');

  try {
    for (let i = 0; i < total; i++) {
      const task = tasks[i];
      onProgress?.(i, total, task.label);
      /* 让出主线程，便于进度条刷新 */
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, plan.pageWpx, plan.pageHpx);
      task.draw();

      const useJpeg = i === 0 && plan.cover.enabled && !!sourceImg;
      const dataUrl = useJpeg
        ? canvasToDataUrl(canvas, 'image/jpeg', 0.94)
        : canvasToDataUrl(canvas, 'image/png');
      if (i > 0) {
        doc.addPage([plan.pageWidthMm, plan.pageHeightMm], plan.orientation);
      }
      doc.addImage(
        dataUrl,
        useJpeg ? 'JPEG' : 'PNG',
        0,
        0,
        plan.pageWidthMm,
        plan.pageHeightMm,
        undefined,
        'FAST',
      );
      onProgress?.(i + 1, total, task.label);
    }
    const out = doc.output('arraybuffer');
    return new Blob([out], { type: 'application/pdf' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith('PDF ') || msg.includes('分页计划')) throw err;
    throw new Error(`PDF 生成失败：${msg}`);
  }
}

export type { PaletteColor, UsedColor };
