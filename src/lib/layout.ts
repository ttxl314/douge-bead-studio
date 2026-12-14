// SPDX-License-Identifier: MIT
/**
 * 拼豆板落位、目标尺寸与分板切片。
 *
 * 坐标模型：
 * - pattern：最终图纸，W×H 格，用户看到的格子/编辑对象。
 * - workspace：对齐拼豆板后的完整工作区（整板或整组板），打印与硬件输出以它为准。
 *   · fit   ：workspace = 1 块板；图案居中于板内（含留边）。
 *   · multi ：workspace = N×M 块板；图案铺满工作区。
 *   · free  ：workspace = 覆盖图案所需的最少整板（四周可多出空钉位）；图案从左上角落位。
 * - offsetX/Y：pattern 在 workspace 中的偏移（格）。
 */
import type {
  BoardConfig,
  BoardPlacement,
  BoardPreset,
  FitMode,
  LayoutMode,
  WorkspaceTile,
} from '../types';
import { clamp } from './color';

export type { WorkspaceTile } from '../types';

export const MAX_DIM = 160;
export const MAX_MULTI = 8;
/** 多板拼接的画布单边上限（格）：2×2 的 104 板为 208 */
export const MAX_MULTI_DIM = 208;

export interface GenerationTarget {
  width: number;
  height: number;
  /** 图片放入目标格网的方式：fill=直接铺满（比例已匹配）/ contain=留白 / cover=裁切 / stretch=拉伸 */
  imageMode: 'fill' | 'contain' | 'cover' | 'stretch';
  /** fit 模式下的有效区域（已扣除留边） */
  usableWidth: number;
  usableHeight: number;
  margin: number;
  /** 顺时针旋转 90/270 后的图片像素尺寸 */
  rotatedWidth: number;
  rotatedHeight: number;
}

function toInt(v: number, fallback: number): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : fallback;
}

/** 旋转后的有效宽高比（宽/高） */
export function effectiveAspect(width: number, height: number, rotation: number): number {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  return rotation === 90 || rotation === 270 ? h / w : w / h;
}

export function resolveBoard(config: BoardConfig, presets: BoardPreset[]): BoardPreset {
  if (config.presetId !== 'custom') {
    const found = presets.find((b) => b.id === config.presetId);
    if (found) return found;
  }
  const cols = clamp(toInt(config.custom?.cols, 29), 2, MAX_DIM);
  const rows = clamp(toInt(config.custom?.rows, 29), 2, MAX_DIM);
  const pitchMm = clamp(Number(config.custom?.pitchMm) || 5, 0.8, 20);
  const category = pitchMm >= 8 ? '10mm' : pitchMm >= 4 ? '5mm' : '2.6mm';
  return {
    id: 'custom',
    name: `自定义拼豆板 ${cols}×${rows}`,
    shortName: '自定义板',
    category,
    pitchMm,
    beadDiameterMm: pitchMm,
    cols,
    rows,
    popular: false,
    description: `自定义 ${cols}×${rows} 钉位，钉距 ${pitchMm} mm；按你手上的实际底板填写。`,
  };
}

export function getUsableSize(board: BoardPreset, marginRaw: number): {
  width: number;
  height: number;
  margin: number;
} {
  const maxMargin = Math.max(0, Math.floor((Math.min(board.cols, board.rows) - 1) / 2));
  const margin = clamp(toInt(marginRaw, 0), 0, Math.min(6, maxMargin));
  return {
    width: Math.max(1, board.cols - margin * 2),
    height: Math.max(1, board.rows - margin * 2),
    margin,
  };
}

/**
 * 计算图纸目标格数。fit/multi 的格数由板型决定；free 由用户输入决定。
 */
export function getGenerationTarget(
  board: BoardPreset,
  config: BoardConfig,
  srcWidth: number,
  srcHeight: number,
  rotation: number,
): GenerationTarget {
  const rotW = rotation === 90 || rotation === 270 ? Math.max(1, srcHeight) : Math.max(1, srcWidth);
  const rotH = rotation === 90 || rotation === 270 ? Math.max(1, srcWidth) : Math.max(1, srcHeight);
  const aspect = rotW / rotH;
  const usable = getUsableSize(board, config.margin);
  const mode: LayoutMode = config.mode;

  if (mode === 'fit') {
    let width: number;
    let height: number;
    let imageMode: GenerationTarget['imageMode'];
    if (config.fitMode === 'contain') {
      const scale = Math.min(usable.width / rotW, usable.height / rotH);
      width = clamp(Math.round(rotW * scale), 1, usable.width);
      height = clamp(Math.round(rotH * scale), 1, usable.height);
      // 极端比例下四舍五入后可能略有偏差，仍直接铺满目标，避免二次留白
      imageMode = 'fill';
    } else {
      width = usable.width;
      height = usable.height;
      imageMode = config.fitMode;
    }
    return {
      width,
      height,
      imageMode,
      usableWidth: usable.width,
      usableHeight: usable.height,
      margin: usable.margin,
      rotatedWidth: rotW,
      rotatedHeight: rotH,
    };
  }

  if (mode === 'multi') {
    const { across, down } = getMultiCounts(board, config);
    const width = board.cols * across;
    const height = board.rows * down;
    return {
      width,
      height,
      imageMode: config.fitMode,
      usableWidth: width,
      usableHeight: height,
      margin: 0,
      rotatedWidth: rotW,
      rotatedHeight: rotH,
    };
  }

  // free
  const width = clamp(toInt(config.freeWidth, 29), 1, MAX_DIM);
  let height: number;
  let imageMode: GenerationTarget['imageMode'];
  if (config.lockAspect) {
    height = clamp(Math.round(width / aspect), 1, MAX_DIM);
    imageMode = 'fill';
  } else {
    height = clamp(toInt(config.freeHeight, 29), 1, MAX_DIM);
    imageMode = config.fitMode;
  }
  return {
    width,
    height,
    imageMode,
    usableWidth: width,
    usableHeight: height,
    margin: 0,
    rotatedWidth: rotW,
    rotatedHeight: rotH,
  };
}

/** 多板模式实际生效的板数（受单边 208 格上限约束） */
export function getMultiCounts(
  board: BoardPreset,
  config: BoardConfig,
): { across: number; down: number } {
  const maxAcross = Math.max(1, Math.min(MAX_MULTI, Math.floor(MAX_MULTI_DIM / board.cols)));
  const maxDown = Math.max(1, Math.min(MAX_MULTI, Math.floor(MAX_MULTI_DIM / board.rows)));
  return {
    across: clamp(toInt(config.multiCols, 2), 1, maxAcross),
    down: clamp(toInt(config.multiRows, 2), 1, maxDown),
  };
}

export function computePlacement(
  board: BoardPreset,
  config: BoardConfig,
  patternWidth: number,
  patternHeight: number,
): BoardPlacement {
  const pw = clamp(toInt(patternWidth, 1), 1, 400);
  const ph = clamp(toInt(patternHeight, 1), 1, 400);
  const mode: LayoutMode = config.mode;
  const usable = getUsableSize(board, config.margin);
  let workspaceWidth: number;
  let workspaceHeight: number;
  let offsetX = 0;
  let offsetY = 0;
  let boardsAcross = 1;
  let boardsDown = 1;

  if (mode === 'fit') {
    workspaceWidth = board.cols;
    workspaceHeight = board.rows;
    offsetX = Math.max(0, usable.margin + Math.floor((usable.width - pw) / 2));
    offsetY = Math.max(0, usable.margin + Math.floor((usable.height - ph) / 2));
    boardsAcross = 1;
    boardsDown = 1;
  } else if (mode === 'multi') {
    const counts = getMultiCounts(board, config);
    boardsAcross = counts.across;
    boardsDown = counts.down;
    workspaceWidth = board.cols * boardsAcross;
    workspaceHeight = board.rows * boardsDown;
  } else {
    boardsAcross = Math.max(1, Math.ceil(pw / board.cols));
    boardsDown = Math.max(1, Math.ceil(ph / board.rows));
    workspaceWidth = boardsAcross * board.cols;
    workspaceHeight = boardsDown * board.rows;
  }

  const pitch = board.pitchMm;
  return {
    board,
    mode,
    patternWidth: pw,
    patternHeight: ph,
    workspaceWidth,
    workspaceHeight,
    offsetX,
    offsetY,
    boardsAcross,
    boardsDown,
    boardCount: boardsAcross * boardsDown,
    patternWidthMm: pw * pitch,
    patternHeightMm: ph * pitch,
    boardWidthMm: board.cols * pitch,
    boardHeightMm: board.rows * pitch,
    workspaceWidthMm: workspaceWidth * pitch,
    workspaceHeightMm: workspaceHeight * pitch,
    usableWidth: usable.width,
    usableHeight: usable.height,
    margin: usable.margin,
  };
}

export function columnLetter(index: number): string {
  let n = Math.max(0, Math.floor(index));
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

/** 板标签：A1、B1、A2…（列字母 + 行号） */
export function boardLabel(boardCol: number, boardRow: number): string {
  return `${columnLetter(boardCol)}${boardRow + 1}`;
}

/** 按拼豆板边界切分工作区，每个切片对应一块板 */
export function getBoardTiles(placement: BoardPlacement): WorkspaceTile[] {
  const { board, workspaceWidth, workspaceHeight, offsetX, offsetY, patternWidth, patternHeight } =
    placement;
  const tiles: WorkspaceTile[] = [];
  for (let br = 0; br < placement.boardsDown; br++) {
    for (let bc = 0; bc < placement.boardsAcross; bc++) {
      const x = bc * board.cols;
      const y = br * board.rows;
      const width = Math.min(board.cols, workspaceWidth - x);
      const height = Math.min(board.rows, workspaceHeight - y);
      if (width <= 0 || height <= 0) continue;
      const x0 = Math.max(x, offsetX);
      const x1 = Math.min(x + width, offsetX + patternWidth);
      const y0 = Math.max(y, offsetY);
      const y1 = Math.min(y + height, offsetY + patternHeight);
      const hasPattern = x1 > x0 && y1 > y0;
      tiles.push({
        x,
        y,
        width,
        height,
        boardCol: bc,
        boardRow: br,
        label: boardLabel(bc, br),
        patternX: hasPattern ? x0 - offsetX : 0,
        patternY: hasPattern ? y0 - offsetY : 0,
        patternWidth: hasPattern ? x1 - x0 : 0,
        patternHeight: hasPattern ? y1 - y0 : 0,
      });
    }
  }
  return tiles;
}

export function formatMm(mm: number): string {
  const cm = mm / 10;
  return cm >= 10 ? `${cm.toFixed(1)} cm` : `${cm.toFixed(2).replace(/0$/, '')} cm`;
}

export function describeFitMode(mode: FitMode): string {
  switch (mode) {
    case 'contain':
      return '完整显示';
    case 'cover':
      return '铺满裁切';
    case 'stretch':
      return '拉伸铺满';
  }
}

export function describeLayoutMode(mode: LayoutMode): string {
  switch (mode) {
    case 'fit':
      return '单板适配';
    case 'multi':
      return '多板拼接';
    case 'free':
      return '自由尺寸';
  }
}
