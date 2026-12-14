// SPDX-License-Identifier: MIT
/**
 * 导出模块测试 / 验证用 fixtures（不依赖 src/data/*）。
 * 所有数据均为测试用 mock，色值仅作演示。
 */
import { computePlacement } from '../src/lib/layout';
import type {
  BoardConfig,
  BoardPreset,
  ExportContext,
  LayoutMode,
  Palette,
  PaletteColor,
  Pattern,
} from '../src/types';

/* ------------------------------------------------------------------ 色卡 */

function c(code: string, name: string, hex: string, group: string): PaletteColor {
  const h = hex.replace('#', '');
  return {
    code,
    name,
    hex,
    rgb: [
      Number.parseInt(h.slice(0, 2), 16),
      Number.parseInt(h.slice(2, 4), 16),
      Number.parseInt(h.slice(4, 6), 16),
    ],
    group,
  };
}

export const MOCK_COLORS: PaletteColor[] = [
  c('A1', '奶油黄', '#FAF5CD', 'A'),
  c('A2', '柠檬黄', '#FCFED6', 'A'),
  c('A4', '暖橙', '#F6A23C', 'A'),
  c('B3', '草绿', '#7BB661', 'B'),
  c('B5', '墨绿', '#2F7A4F', 'B'),
  c('C5', '天蓝', '#6EC5E9', 'C'),
  c('C7', '深海蓝', '#1F4E79', 'C'),
  c('D2', '樱粉', '#F2C6B4', 'D'),
  c('E4', '藤紫', '#8E6BBF', 'E'),
  c('F5', '朱红', '#E30328', 'F'),
  c('G1', '焦糖棕', '#7A4B2A', 'G'),
  c('H2', '纯白', '#FFFFFF', 'H'),
  c('H3', '雾灰', '#B8B8B8', 'H'),
  c('H7', '墨黑', '#010101', 'H'),
];

export const MOCK_PALETTE: Palette = {
  id: 'mock-mard',
  brand: 'MARD',
  name: 'MARD Mock 14 色（测试色卡）',
  shortName: 'MARD Mock',
  count: MOCK_COLORS.length,
  matchableCount: MOCK_COLORS.length,
  beadSize: '5mm',
  beadSizeNote: '测试数据，非真实色值',
  description: '导出模块测试用 mock 色卡。',
  sourceLabel: '测试 fixture',
  sourceUrl: '',
  license: '仅测试用',
  colors: MOCK_COLORS,
};

export function colorOf(code: string): PaletteColor {
  const found = MOCK_COLORS.find((x) => x.code === code);
  if (!found) throw new Error(`fixture 缺少色号 ${code}`);
  return found;
}

/* ------------------------------------------------------------------ 拼豆板 */

export const BOARD_29: BoardPreset = {
  id: '5mm-29',
  name: '5mm 标准方板 29×29',
  shortName: '5mm 标准板',
  category: '5mm',
  pitchMm: 5,
  beadDiameterMm: 5,
  cols: 29,
  rows: 29,
  popular: true,
  description: '测试用 5mm 29×29 板',
};

export const BOARD_52: BoardPreset = {
  id: '2.6-52',
  name: '2.6mm MARD 标准板 52×52',
  shortName: '2.6mm 52 板',
  category: '2.6mm',
  pitchMm: 2.6,
  beadDiameterMm: 2.6,
  cols: 52,
  rows: 52,
  description: '测试用 2.6mm 52×52 板',
};

export const BOARD_104: BoardPreset = {
  id: '2.6-104',
  name: '2.6mm MARD 104×104 板',
  shortName: '2.6mm 104 板',
  category: '2.6mm',
  pitchMm: 2.6,
  beadDiameterMm: 2.6,
  cols: 104,
  rows: 104,
  description: '测试用 2.6mm 104×104 板',
};

/* ------------------------------------------------------------------ 图案 */

/** 25×19 落日山丘（11 色，无空格）——演示用图案 */
const DEMO_ROWS = [
  'bbbbbbbbbbbbbbbbbbbbbbbbb',
  'bbbbbkkbbbbbbbbbbbkkbbbbb',
  'bbbbbbbbbbbbbbbbbbbbbbbbb',
  'bbbbbbbbbbbbbbbbbbbbbbbbb',
  'bbbbbbbbbbbooooooobbbbbbb',
  'bbbbbbbbbboooyyyyooobbbbb',
  'bbbbbbbbbooyywwyyyyyobbbb',
  'bbbbbbbbbooyywwyyyyyobbbb',
  'bbbbbbbbbooyyyyyyyyoobbbb',
  'bbbbbbbbbboooyyyyooobbbbb',
  'bbbbbbbbbbbboooooobbbbbbb',
  'nnnnnnnnnnnnnnnnnnnnnnnnn',
  'nnuuuunnnnuuuuuuunnnnuuun',
  'uuuuuuuuuuuuuuuuuuuuuuuuu',
  'jggggggjjjggggggjjjgggggj',
  'jjjgggjjkjjjjggjjjkjjggjj',
  'jjjjjjjjjkjjjjjjjjjkjjjjj',
  'jjrjjjjjjjjjjpjjjjjjjjjjj',
  'jjjjjjjjjjjjjjjjjjjjjjjjj',
];

const CHAR_TO_CODE: Record<string, string> = {
  b: 'C5',
  n: 'C7',
  o: 'A4',
  y: 'A1',
  w: 'H2',
  u: 'E4',
  j: 'B5',
  g: 'B3',
  k: 'H7',
  r: 'F5',
  p: 'D2',
  m: 'G1',
  s: 'H3',
  a: 'A2',
};

/** 由字符画构造 pattern；'.' 表示空单元格，未知字符视为空 */
export function patternFromRows(rows: string[], paletteId = MOCK_PALETTE.id): Pattern {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const cells: (string | null)[] = [];
  for (const row of rows) {
    if (row.length !== width) {
      throw new Error(`fixture 行宽不一致：期望 ${width}，实际 ${row.length}`);
    }
    for (const ch of row) {
      cells.push(ch === '.' || ch === ' ' ? null : (CHAR_TO_CODE[ch] ?? null));
    }
  }
  return { width, height, paletteId, cells };
}

export const DEMO_PATTERN: Pattern = patternFromRows(DEMO_ROWS);

/** 行优先循环填色（无空格） */
export function cyclingPattern(
  width: number,
  height: number,
  codes: string[] = MOCK_COLORS.map((x) => x.code),
  paletteId = MOCK_PALETTE.id,
): Pattern {
  const cells: (string | null)[] = [];
  for (let i = 0; i < width * height; i++) cells.push(codes[i % codes.length]);
  return { width, height, paletteId, cells };
}

/** 带空格的图案：四周空一圈 + 内部按循环填色 */
export function borderedPattern(
  width: number,
  height: number,
  codes: string[] = ['A1', 'C5', 'F5', 'B3'],
): Pattern {
  const cells: (string | null)[] = [];
  let k = 0;
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const border = r === 0 || c === 0 || r === height - 1 || c === width - 1;
      cells.push(border ? null : codes[k++ % codes.length]);
    }
  }
  return { width, height, paletteId: MOCK_PALETTE.id, cells };
}

export const EMPTY_PATTERN: Pattern = {
  width: 29,
  height: 29,
  paletteId: MOCK_PALETTE.id,
  cells: new Array<string | null>(29 * 29).fill(null),
};

/* ------------------------------------------------------------------ 上下文 */

export interface CtxArgs {
  title?: string;
  pattern: Pattern;
  board?: BoardPreset;
  mode?: LayoutMode;
  multiCols?: number;
  multiRows?: number;
  freeWidth?: number;
  freeHeight?: number;
  margin?: number;
  owned?: Record<string, number>;
  sourceDataUrl?: string | null;
  sourceName?: string;
  generatedAt?: string;
  palette?: Palette;
}

/** 1×1 透明 PNG（仅用于测试 sourceDataUrl 存在性） */
export const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

export const DEFAULT_GENERATED_AT = '2026-12-14T10:00:00.000Z';

export function makeCtx(args: CtxArgs): ExportContext {
  const board = args.board ?? BOARD_29;
  const pattern = args.pattern;
  const mode = args.mode ?? 'fit';
  const config: BoardConfig = {
    presetId: board.id,
    custom: { cols: board.cols, rows: board.rows, pitchMm: board.pitchMm },
    mode,
    multiCols: args.multiCols ?? 2,
    multiRows: args.multiRows ?? 2,
    margin: args.margin ?? 0,
    fitMode: 'contain',
    freeWidth: args.freeWidth ?? pattern.width,
    freeHeight: args.freeHeight ?? pattern.height,
    lockAspect: false,
  };
  const placement = computePlacement(board, config, pattern.width, pattern.height);
  const ctx: ExportContext = {
    title: args.title ?? '落日山丘',
    pattern,
    palette: args.palette ?? MOCK_PALETTE,
    placement,
    generatedAt: args.generatedAt ?? DEFAULT_GENERATED_AT,
  };
  if (args.owned !== undefined) ctx.owned = args.owned;
  if (args.sourceDataUrl !== undefined) ctx.sourceDataUrl = args.sourceDataUrl;
  if (args.sourceName !== undefined) ctx.sourceName = args.sourceName;
  return ctx;
}

/* ---------------- 常用上下文 ---------------- */

/** 29×29 5mm 单板 fit：25×19 图案，偏移 (2,5) */
export function ctxFit29(extra: Partial<CtxArgs> = {}): ExportContext {
  return makeCtx({
    title: '落日山丘',
    pattern: DEMO_PATTERN,
    board: BOARD_29,
    mode: 'fit',
    sourceDataUrl: TINY_PNG_DATA_URL,
    sourceName: 'sunset.png',
    ...extra,
  });
}

/** 2×2 多板：58×58 图案，4 块 29 板 */
export function ctxMulti2(extra: Partial<CtxArgs> = {}): ExportContext {
  return makeCtx({
    title: '四板拼接测试',
    pattern: cyclingPattern(58, 58, ['A1', 'C5', 'F5', 'B3', 'E4', 'H7']),
    board: BOARD_29,
    mode: 'multi',
    multiCols: 2,
    multiRows: 2,
    sourceDataUrl: TINY_PNG_DATA_URL,
    ...extra,
  });
}

/** free 40×40 溢出 29 板 → 工作区 58×58，偏移 (0,0) */
export function ctxFree40(extra: Partial<CtxArgs> = {}): ExportContext {
  return makeCtx({
    title: '自由 40×40 溢出',
    pattern: cyclingPattern(40, 40, ['A1', 'C5', 'F5', 'B3', 'E4']),
    board: BOARD_29,
    mode: 'free',
    freeWidth: 40,
    freeHeight: 40,
    sourceDataUrl: TINY_PNG_DATA_URL,
    ...extra,
  });
}

/** 2.6mm 52×52 单板（1:1 135.2mm，A4 竖可放下） */
export function ctx52(extra: Partial<CtxArgs> = {}): ExportContext {
  return makeCtx({
    title: '2.6mm 52 板测试',
    pattern: cyclingPattern(52, 52, ['A1', 'C5', 'F5', 'B3', 'E4', 'H7']),
    board: BOARD_52,
    mode: 'fit',
    sourceDataUrl: TINY_PNG_DATA_URL,
    ...extra,
  });
}

/** 2.6mm 104×104 单板：1:1 = 270.4mm，A4 放不下 → 触发回退 */
export function ctx104(extra: Partial<CtxArgs> = {}): ExportContext {
  return makeCtx({
    title: '2.6mm 104 板大图',
    pattern: cyclingPattern(104, 104, ['A1', 'C5', 'F5', 'B3', 'E4', 'H7', 'A4', 'B5']),
    board: BOARD_104,
    mode: 'fit',
    sourceDataUrl: TINY_PNG_DATA_URL,
    ...extra,
  });
}

/** 80×80 5mm 自由尺寸 → 工作区 87×87（3×3 板） */
export function ctx80(extra: Partial<CtxArgs> = {}): ExportContext {
  return makeCtx({
    title: '80×80 自由 5mm',
    pattern: cyclingPattern(80, 80, ['A1', 'C5', 'F5', 'B3', 'E4', 'H7']),
    board: BOARD_29,
    mode: 'free',
    freeWidth: 80,
    freeHeight: 80,
    sourceDataUrl: TINY_PNG_DATA_URL,
    ...extra,
  });
}
