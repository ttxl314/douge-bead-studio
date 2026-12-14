// SPDX-License-Identifier: MIT
/**
 * 纯矢量 SVG 导出（无 DOM 依赖）。
 *
 * - 按色号分组：`<g id="color-A5" data-code="A5" data-count="12">`
 * - 每格一个 `<rect>`；annotated 额外包含标题、行列坐标、色号文字与网格
 * - 单位：mm（viewBox 与 width/height 均以 mm 标注），1 单位 = 1 mm，可直接进
 *   激光/CNC/Illustrator/Inkscape；纯色块（blocks）无文字、无背景，空单元格不绘制
 * - 所有文本与属性均做 XML 转义；组 id 做 XML 安全化并去重
 */
import type { ExportContext } from '../../types';
import { colorMap, getPatternStats } from '../pattern';
import { readableTextColor } from '../color';
import {
  assertExportContext,
  colorByCode,
  formatInt,
  resolveColor,
} from './common';
import { estimateTextWidth } from './text';

export type SvgKind = 'blocks' | 'annotated';

export interface SvgOptions {
  kind: SvgKind;
  showCodes: boolean;
  showCoordinates: boolean;
  showGrid: boolean;
  showBoardLines: boolean;
}

export const DEFAULT_SVG_OPTIONS: SvgOptions = {
  kind: 'annotated',
  showCodes: true,
  showCoordinates: true,
  showGrid: true,
  showBoardLines: true,
};

export const DEFAULT_BLOCKS_SVG_OPTIONS: SvgOptions = {
  kind: 'blocks',
  showCodes: false,
  showCoordinates: false,
  showGrid: false,
  showBoardLines: true,
};

export function normalizeSvgOptions(input: Partial<SvgOptions> | undefined): SvgOptions {
  const src = input ?? {};
  const kind: SvgKind = src.kind === 'blocks' ? 'blocks' : 'annotated';
  const fallback = kind === 'blocks' ? DEFAULT_BLOCKS_SVG_OPTIONS : DEFAULT_SVG_OPTIONS;
  return {
    kind,
    showCodes: src.showCodes ?? fallback.showCodes,
    showCoordinates: src.showCoordinates ?? fallback.showCoordinates,
    showGrid: src.showGrid ?? fallback.showGrid,
    showBoardLines: src.showBoardLines ?? fallback.showBoardLines,
  };
}

/* ------------------------------------------------------------------ 转义与数字格式 */

function xmlText(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function xmlAttr(value: string): string {
  return xmlText(value)
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/\r/g, '&#13;')
    .replace(/\n/g, '&#10;');
}

/** 毫米数值：最多 4 位小数，去掉多余 0 */
function n(v: number): string {
  if (!Number.isFinite(v)) return '0';
  return String(Number(v.toFixed(4)));
}

const SANS_FAMILY = "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', 'Segoe UI', sans-serif";
const SERIF_FAMILY = "'Noto Serif SC', 'Songti SC', 'STSong', 'SimSun', serif";

/* ------------------------------------------------------------------ 主函数 */

/**
 * 渲染纯矢量 SVG 字符串。
 * - blocks：viewBox = 图案物理尺寸（mm），只含色块分组 + 可选网格/板线；背景透明。
 * - annotated：viewBox 额外包含标题、坐标带；含浅底空格、网格、板线、坐标与色号。
 */
export function renderPatternSvg(ctx: ExportContext, optsIn: SvgOptions): string {
  assertExportContext(ctx);
  const opts = normalizeSvgOptions(optsIn);
  const pattern = ctx.pattern;
  const placement = ctx.placement;
  const board = placement.board;
  const pitch = board.pitchMm;
  const W = pattern.width;
  const H = pattern.height;
  const wMm = W * pitch;
  const hMm = H * pitch;
  const stats = getPatternStats(pattern, ctx.palette);
  const colorByCodeMap = colorMap(ctx.palette);
  const annotated = opts.kind === 'annotated';
  /* 纯色块（blocks）不输出任何文字：色号与坐标仅 annotated 生效 */
  const showCodes = annotated && opts.showCodes;
  const showCoordinates = annotated && opts.showCoordinates;

  /* 排版尺寸（mm） */
  const titleFont = Math.max(3.6, pitch * 0.72);
  const subFont = Math.max(2.1, pitch * 0.36);
  const coordFont = Math.max(1.5, pitch * 0.36);
  const codeBaseFont = Math.max(1.15, pitch * 0.36);
  const leftBand = showCoordinates ? Math.max(4.2, pitch * 0.9) : 0;
  const topBand = showCoordinates ? Math.max(3.0, pitch * 0.62) : 0;
  const rightPad = annotated ? Math.max(1.6, pitch * 0.3) : 0;
  const bottomPad = annotated ? Math.max(1.6, pitch * 0.3) : 0;
  const titleBase = titleFont * 1.05;
  const subBase = titleBase + subFont * 1.55;
  const gridTop = annotated ? subBase + subFont * 0.85 + topBand : 0;
  const gridLeft = leftBand;
  const titleText = annotated ? ctx.title || '未命名图纸' : '';
  const subtitleText = annotated
    ? [
        `${W}×${H} 格`,
        `${n(wMm)}×${n(hMm)} mm`,
        `${n(pitch)} mm 钉距`,
        `${formatInt(stats.totalBeads)} 颗`,
        `${stats.colorCount} 色`,
        `${board.shortName} ×${placement.boardCount}`,
        '行/列从 1 起',
      ].join(' · ')
    : '';
  const titleW = annotated ? estimateTextWidth(titleText, titleFont, { bold: true }) : 0;
  const subW = annotated ? estimateTextWidth(subtitleText, subFont) : 0;
  const totalW = annotated
    ? Math.max(leftBand + wMm + rightPad, Math.max(titleW, subW) + rightPad, 10)
    : wMm;
  const totalH = annotated ? gridTop + hMm + bottomPad : hMm;

  /* 分组 id 去重 */
  const usedIds = new Set<string>();
  const nextGroupId = (code: string): string => {
    let base = `color-${code.replace(/[^A-Za-z0-9_-]/g, '_')}`;
    if (base === 'color-') base = 'color-_';
    let id = base;
    let k = 2;
    while (usedIds.has(id)) id = `${base}-${k++}`;
    usedIds.add(id);
    return id;
  };

  /* 逐色收集格子 */
  const cellsByCode = new Map<string, Array<[number, number]>>();
  for (const u of stats.usedColors) cellsByCode.set(u.color.code, []);
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const code = pattern.cells[r * W + c];
      if (code == null) continue;
      let arr = cellsByCode.get(code);
      if (!arr) {
        arr = [];
        cellsByCode.set(code, arr);
      }
      arr.push([c, r]);
    }
  }

  const lines: string[] = [];
  const push = (s: string) => lines.push(s);

  /* 根元素 */
  push('<?xml version="1.0" encoding="UTF-8"?>');
  const rootAttrs = [
    'xmlns="http://www.w3.org/2000/svg"',
    'version="1.1"',
    `viewBox="0 0 ${n(totalW)} ${n(totalH)}"`,
    `width="${n(totalW)}mm"`,
    `height="${n(totalH)}mm"`,
    'data-generator="douge"',
    'data-app="豆格 · 拼豆图纸转换器"',
    `data-kind="${opts.kind}"`,
    'data-units="mm"',
    `data-pitch-mm="${n(pitch)}"`,
    `data-cols="${W}"`,
    `data-rows="${H}"`,
    `data-pattern-width-mm="${n(wMm)}"`,
    `data-pattern-height-mm="${n(hMm)}"`,
    `data-beads="${stats.totalBeads}"`,
    `data-colors="${stats.colorCount}"`,
    `data-palette-id="${xmlAttr(ctx.palette.id)}"`,
    `data-title="${xmlAttr(ctx.title || '未命名图纸')}"`,
    `data-generated-at="${xmlAttr(ctx.generatedAt || '')}"`,
  ];
  push(`<svg ${rootAttrs.join(' ')}>`);
  push(`  <title>${xmlText(ctx.title || '未命名图纸')} · 拼豆图纸</title>`);
  if (annotated) {
    push(`  <rect id="background" x="0" y="0" width="${n(totalW)}" height="${n(totalH)}" fill="#FBF8F2"/>`);
    push(`  <g id="heading" font-family="${SERIF_FAMILY}">`);
    push(
      `    <text x="0" y="${n(titleBase)}" font-size="${n(titleFont)}" font-weight="700" fill="#231F1A">${xmlText(titleText)}</text>`,
    );
    push(
      `    <text x="0" y="${n(subBase)}" font-family="${SANS_FAMILY}" font-size="${n(subFont)}" fill="#6E6557">${xmlText(subtitleText)}</text>`,
    );
    push('  </g>');
  }

  /* 图案本体（annotated 用 translate 定位；blocks 原点即图案左上角） */
  if (annotated) {
    push(`  <g id="pattern" transform="translate(${n(gridLeft)} ${n(gridTop)})">`);
  } else {
    push('  <g id="pattern">');
  }
  const P = annotated ? '    ' : '    ';

  /* 空单元格：annotated 浅底；blocks 不绘制 */
  if (annotated) {
    const empties: string[] = [];
    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        if (pattern.cells[r * W + c] == null) {
          empties.push(
            `<rect x="${n(c * pitch)}" y="${n(r * pitch)}" width="${n(pitch)}" height="${n(pitch)}"/>`,
          );
        }
      }
    }
    if (empties.length) {
      push(`${P}<g id="empty-cells" fill="#F6F2EA" shape-rendering="crispEdges">`);
      for (const e of empties) push(`${P}  ${e}`);
      push(`${P}</g>`);
    }
  }

  /* 按色号分组的色块 */
  for (const u of stats.usedColors) {
    const code = u.color.code;
    const color = resolveColor(colorByCodeMap, code);
    const cells = cellsByCode.get(code) ?? [];
    if (cells.length === 0) continue;
    const gid = nextGroupId(code);
    push(
      `${P}<g id="${gid}" data-code="${xmlAttr(code)}" data-name="${xmlAttr(color.name || code)}" data-hex="${xmlAttr(color.hex)}" data-count="${cells.length}" fill="${xmlAttr(color.hex)}" shape-rendering="crispEdges">`,
    );
    // 同色矩形合并在一个 path 里不便于“每格矩形”的要求，这里保持每格 <rect>
    const rects: string[] = [];
    for (const [c, r] of cells) {
      rects.push(
        `<rect x="${n(c * pitch)}" y="${n(r * pitch)}" width="${n(pitch)}" height="${n(pitch)}"/>`,
      );
    }
    for (let i = 0; i < rects.length; i += 12) {
      push(`${P}  ${rects.slice(i, i + 12).join('')}`);
    }
    push(`${P}</g>`);
  }

  /* 网格 */
  const gridW = Math.max(0.08, pitch * 0.035);
  const fiveW = Math.max(0.12, pitch * 0.05);
  const boardW = Math.max(0.2, pitch * 0.085);
  if (opts.showGrid) {
    const minor: string[] = [];
    const major: string[] = [];
    for (let c = 1; c < W; c++) {
      const seg = `M${n(c * pitch)} 0V${n(hMm)}`;
      if (c % 5 === 0) major.push(seg);
      else minor.push(seg);
    }
    for (let r = 1; r < H; r++) {
      const seg = `M0 ${n(r * pitch)}H${n(wMm)}`;
      if (r % 5 === 0) major.push(seg);
      else minor.push(seg);
    }
    if (minor.length) {
      push(
        `${P}<g id="grid" fill="none" stroke="#231F1A" stroke-opacity="0.18" stroke-width="${n(gridW)}" shape-rendering="crispEdges">`,
      );
      push(`${P}  <path d="${minor.join('')}"/>`);
      push(`${P}</g>`);
    }
    if (major.length) {
      push(
        `${P}<g id="grid-major" fill="none" stroke="#231F1A" stroke-opacity="0.36" stroke-width="${n(fiveW)}" shape-rendering="crispEdges">`,
      );
      push(`${P}  <path d="${major.join('')}"/>`);
      push(`${P}</g>`);
    }
  }

  /* 板界线：图案内部 / 边缘（按板边界在 pattern 局部坐标中的位置） */
  const vBoard: number[] = [];
  const hBoard: number[] = [];
  for (let k = 0; k <= placement.boardsAcross; k++) {
    const local = k * board.cols - placement.offsetX;
    if (annotated) {
      if (local > 0 && local < W) vBoard.push(local);
    } else if (local >= 0 && local <= W) {
      vBoard.push(local);
    }
  }
  for (let k = 0; k <= placement.boardsDown; k++) {
    const local = k * board.rows - placement.offsetY;
    if (annotated) {
      if (local > 0 && local < H) hBoard.push(local);
    } else if (local >= 0 && local <= H) {
      hBoard.push(local);
    }
  }
  if (opts.showBoardLines) {
    const segs: string[] = [];
    for (const x of vBoard) segs.push(`M${n(x * pitch)} 0V${n(hMm)}`);
    for (const y of hBoard) segs.push(`M0 ${n(y * pitch)}H${n(wMm)}`);
    if (segs.length) {
      push(
        `${P}<g id="board-lines" fill="none" stroke="#231F1A" stroke-width="${n(boardW)}" stroke-linecap="square">`,
      );
      push(`${P}  <path d="${segs.join('')}"/>`);
      push(`${P}</g>`);
    }
  }

  /* annotated 外框（始终绘制） */
  if (annotated) {
    push(
      `${P}<rect id="pattern-border" x="${n(boardW / 2)}" y="${n(boardW / 2)}" width="${n(wMm - boardW)}" height="${n(hMm - boardW)}" fill="none" stroke="#231F1A" stroke-width="${n(boardW)}"/>`,
    );
  }

  /* 色号文字 */
  if (showCodes) {
    const texts: string[] = [];
    for (const u of stats.usedColors) {
      const code = u.color.code;
      const color = resolveColor(colorByCodeMap, code);
      const cells = cellsByCode.get(code) ?? [];
      if (!cells.length) continue;
      const wAt1 = estimateTextWidth(code, 1, { bold: true });
      let font = codeBaseFont;
      if (wAt1 * font > pitch * 0.84) font = (pitch * 0.84) / wAt1;
      if (font < 0.62) continue;
      const fill = readableTextColor(color.hex);
      for (const [c, r] of cells) {
        const cx = c * pitch + pitch / 2;
        const cy = r * pitch + pitch / 2 + font * 0.34;
        texts.push(
          `<text x="${n(cx)}" y="${n(cy)}" font-size="${n(font)}" fill="${fill}" text-anchor="middle">${xmlText(code)}</text>`,
        );
      }
    }
    if (texts.length) {
      push(`${P}<g id="cell-codes" font-family="${SANS_FAMILY}" font-weight="600" pointer-events="none">`);
      for (let i = 0; i < texts.length; i += 10) {
        push(`${P}  ${texts.slice(i, i + 10).join('')}`);
      }
      push(`${P}</g>`);
    }
  }

  push('  </g>');

  /* 坐标 */
  if (showCoordinates) {
    const topY = gridTop - pitch * 0.2;
    const leftX = gridLeft - pitch * 0.18;
    push(
      `  <g id="coordinates" font-family="${SANS_FAMILY}" font-size="${n(coordFont)}" font-weight="600" fill="#6E6557">`,
    );
    for (let c = 0; c < W; c++) {
      if (c === 0 || c === W - 1 || (c + 1) % 5 === 0) {
        push(
          `    <text x="${n(gridLeft + (c + 0.5) * pitch)}" y="${n(topY)}" text-anchor="middle">${c + 1}</text>`,
        );
      }
    }
    for (let r = 0; r < H; r++) {
      if (r === 0 || r === H - 1 || (r + 1) % 5 === 0) {
        push(
          `    <text x="${n(leftX)}" y="${n(gridTop + (r + 0.5) * pitch + coordFont * 0.34)}" text-anchor="end">${r + 1}</text>`,
        );
      }
    }
    push('  </g>');
  }

  push('</svg>');
  return `${lines.join('\n')}\n`;
}

/** 便于 UI 显示：SVG 文件头信息（不含全部内容） */
export function describeSvg(ctx: ExportContext, optsIn: SvgOptions): {
  kind: SvgKind;
  cols: number;
  rows: number;
  pitchMm: number;
  widthMm: number;
  heightMm: number;
  groups: number;
  beads: number;
} {
  const opts = normalizeSvgOptions(optsIn);
  const stats = getPatternStats(ctx.pattern, ctx.palette);
  const pitch = ctx.placement.board.pitchMm;
  const W = ctx.pattern.width;
  const H = ctx.pattern.height;
  return {
    kind: opts.kind,
    cols: W,
    rows: H,
    pitchMm: pitch,
    widthMm: W * pitch,
    heightMm: H * pitch,
    groups: stats.colorCount,
    beads: stats.totalBeads,
  };
}

export type { ExportContext };
