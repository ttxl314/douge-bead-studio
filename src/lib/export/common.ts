// SPDX-License-Identifier: MIT
/**
 * 导出模块共享工具：上下文校验、BOM 数据、坐标映射、格式化与哈希。
 *
 * 本文件为纯逻辑（不依赖 DOM / Canvas），可在 Node 测试与浏览器中直接使用。
 */
import type {
  BoardPlacement,
  ExportContext,
  PaletteColor,
  PatternStats,
  RGB,
  UsedColor,
} from '../../types';
import { colorMap, formatShare, getPatternStats, patternHash } from '../pattern';

export { formatShare, patternHash };

/* ------------------------------------------------------------------ 上下文 */

/** 校验导出上下文；不合法时抛出带中文说明的 Error */
export function assertExportContext(ctx: ExportContext): void {
  if (!ctx || typeof ctx !== 'object') {
    throw new Error('导出上下文为空，无法导出。');
  }
  const pattern = ctx.pattern;
  if (!pattern || !Number.isInteger(pattern.width) || !Number.isInteger(pattern.height)) {
    throw new Error('图纸数据无效：缺少 pattern 宽高。');
  }
  if (pattern.width <= 0 || pattern.height <= 0) {
    throw new Error('图纸数据无效：宽高必须大于 0。');
  }
  if (!Array.isArray(pattern.cells) || pattern.cells.length !== pattern.width * pattern.height) {
    throw new Error(
      `图纸数据不完整：格子数量（${Array.isArray(pattern.cells) ? pattern.cells.length : 0}）与宽高（${pattern.width}×${pattern.height}）不一致，无法导出。`,
    );
  }
  if (!ctx.palette || !Array.isArray(ctx.palette.colors)) {
    throw new Error('导出上下文缺少色卡数据，无法导出。');
  }
  const pl = ctx.placement;
  if (!pl || !pl.board || !(pl.workspaceWidth > 0) || !(pl.workspaceHeight > 0)) {
    throw new Error('导出上下文缺少拼豆板落位数据，无法导出。');
  }
  if (!Number.isFinite(pl.board.pitchMm) || pl.board.pitchMm <= 0) {
    throw new Error('拼豆板钉距无效，无法换算物理尺寸。');
  }
}

export function colorByCode(ctx: ExportContext): Map<string, PaletteColor> {
  return colorMap(ctx.palette);
}

/** 取色号对应颜色；未知色号回退为中性灰（与 getUsedColors 的 fallback 一致） */
export function resolveColor(
  map: Map<string, PaletteColor>,
  code: string,
): PaletteColor {
  return (
    map.get(code) ?? {
      code,
      name: code,
      hex: '#CCCCCC',
      rgb: [204, 204, 204],
      group: '?',
    }
  );
}

/* ------------------------------------------------------------------ 备料 BOM */

export interface BomRow {
  code: string;
  name: string;
  hex: string;
  rgb: RGB;
  count: number;
  /** 0-1 */
  share: number;
  /** 已有颗数；未提供备料记录时为 null（且按需求封顶） */
  owned: number | null;
  /** 还差颗数；未提供备料记录时为 null */
  remaining: number | null;
}

export interface BomSummary {
  totalBeads: number;
  emptyCells: number;
  colorCount: number;
  /** 是否提供了备料记录（ctx.owned 存在且至少有一个键） */
  hasOwned: boolean;
  /** 已有合计（按本图需求封顶） */
  ownedTotal: number | null;
  /** 还差合计 */
  remainingTotal: number | null;
  /** 还差 > 0 的色号数 */
  missingColorCount: number;
}

export interface BomData {
  rows: BomRow[];
  summary: BomSummary;
  stats: PatternStats;
}

export function ownedProvided(ctx: ExportContext): boolean {
  return !!ctx.owned && Object.keys(ctx.owned).length > 0;
}

function normalizeOwned(v: unknown): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * 按用量降序生成备料表。
 * - 备料记录：ctx.owned 存在且至少一个键时视为“有值”；
 * - 某色号已有量超过本图需求时，按需求数封顶（已有合计与还差合计保持一致）；
 * - 未出现在 ctx.owned 中的色号视为已有 0。
 */
export function buildBomData(ctx: ExportContext): BomData {
  const stats = getPatternStats(ctx.pattern, ctx.palette);
  const hasOwned = ownedProvided(ctx);
  let ownedTotal = 0;
  let remainingTotal = 0;
  let missingColorCount = 0;

  const rows: BomRow[] = stats.usedColors.map((u: UsedColor) => {
    let owned: number | null = null;
    let remaining: number | null = null;
    if (hasOwned) {
      const raw = normalizeOwned(ctx.owned?.[u.color.code]);
      owned = Math.min(raw, u.count);
      remaining = u.count - owned;
      ownedTotal += owned;
      remainingTotal += remaining;
      if (remaining > 0) missingColorCount++;
    }
    return {
      code: u.color.code,
      name: u.color.name,
      hex: u.color.hex,
      rgb: u.color.rgb,
      count: u.count,
      share: u.share,
      owned,
      remaining,
    };
  });

  return {
    rows,
    stats,
    summary: {
      totalBeads: stats.totalBeads,
      emptyCells: stats.emptyCells,
      colorCount: stats.colorCount,
      hasOwned,
      ownedTotal: hasOwned ? ownedTotal : null,
      remainingTotal: hasOwned ? remainingTotal : null,
      missingColorCount,
    },
  };
}

/* ------------------------------------------------------------------ 坐标映射 */

export interface BoardMapping {
  /** 板标签，如 "A1" */
  board: string;
  /** 0 起的板列 / 板行 */
  boardCol: number;
  boardRow: number;
  /** 1 起的板内行 / 列 */
  boardRow1: number;
  boardCol1: number;
  /** 1 起的工作区行 / 列 */
  workspaceRow: number;
  workspaceCol: number;
}

/** 工作区 (0 起) → 板号与板内坐标 */
export function mapWorkspaceToBoard(
  placement: BoardPlacement,
  workspaceX: number,
  workspaceY: number,
): BoardMapping {
  const board = placement.board;
  const boardCol = Math.floor(workspaceX / board.cols);
  const boardRow = Math.floor(workspaceY / board.rows);
  return {
    board: `${columnLetter(boardCol)}${boardRow + 1}`,
    boardCol,
    boardRow,
    boardRow1: (workspaceY % board.rows) + 1,
    boardCol1: (workspaceX % board.cols) + 1,
    workspaceRow: workspaceY + 1,
    workspaceCol: workspaceX + 1,
  };
}

/** 与 layout.ts 的 columnLetter 等价的本地实现，避免导出层对布局实现的隐性依赖 */
function columnLetter(index: number): string {
  let n = Math.max(0, Math.floor(index));
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

/* ------------------------------------------------------------------ 格式化 */

export function roundTo(v: number, digits = 2): number {
  const p = 10 ** digits;
  return Math.round((v + Number.EPSILON) * p) / p;
}

/** 固定小数位（用于 CSV 等机器可读输出） */
export function fixed(v: number, digits = 2): string {
  return (Number.isFinite(v) ? v : 0).toFixed(digits);
}

/** 人类可读数字：1234 → "1,234" */
export function formatInt(n: number): string {
  const v = Math.round(Number(n) || 0);
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 毫米数值的紧凑显示：125.00 → "125"，3.90 → "3.9" */
export function formatMmValue(v: number, digits = 2): string {
  const n = roundTo(v, digits);
  return String(n);
}

/** 取生成时间；无效时回退到当前时间，保证输出稳定为 ISO 字符串 */
export function resolveGeneratedAt(iso?: string): string {
  if (typeof iso === 'string' && iso.trim()) {
    const t = new Date(iso);
    if (!Number.isNaN(t.getTime())) return t.toISOString();
  }
  return new Date().toISOString();
}

/** ISO 时间 → 本地 "YYYY-MM-DD HH:mm"（用于页眉/页脚/封面） */
export function formatDateTime(iso?: string): string {
  const safe = resolveGeneratedAt(iso);
  const d = new Date(safe);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** ISO 时间 → 本地 "YYYY-MM-DD" */
export function formatDate(iso?: string): string {
  return formatDateTime(iso).slice(0, 10);
}

/* ------------------------------------------------------------------ CSV 转义 */

/** CSV 字段转义：含逗号 / 引号 / 换行时加双引号，内部引号翻倍 */
export function escapeCsv(value: string | number | null | undefined): string {
  const s = value == null ? '' : String(value);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function csvLine(fields: Array<string | number | null | undefined>): string {
  return fields.map(escapeCsv).join(',');
}

/* ------------------------------------------------------------------ 哈希 */

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** FNV-1a 32bit → 8 位大写十六进制 */
export function fnv1aBytesHex(bytes: Uint8Array): string {
  let h = FNV_OFFSET;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i] & 0xff;
    h = Math.imul(h, FNV_PRIME) >>> 0;
  }
  return (h >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

/** 对 UTF-8 字节做 FNV-1a 32bit（跨语言可复现） */
export function fnv1aHex(text: string): string {
  return fnv1aBytesHex(new TextEncoder().encode(text));
}

/** 统一换行（避免不同平台换行导致校验和变化） */
export function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}
