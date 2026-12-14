// SPDX-License-Identifier: MIT
/**
 * 图纸统计与基础操作。
 */
import type {
  BoardPlacement,
  Palette,
  PaletteColor,
  Pattern,
  PatternStats,
  UsedColor,
} from '../types';

export function colorMap(palette: Palette): Map<string, PaletteColor> {
  const map = new Map<string, PaletteColor>();
  for (const color of palette.colors) map.set(color.code, color);
  return map;
}

export function createEmptyPattern(width: number, height: number, paletteId: string): Pattern {
  return {
    width,
    height,
    paletteId,
    cells: new Array<string | null>(width * height).fill(null),
  };
}

export function cloneCells(cells: (string | null)[]): (string | null)[] {
  return cells.slice();
}

export function patternBeadCount(pattern: Pattern): number {
  let n = 0;
  for (const c of pattern.cells) if (c != null) n++;
  return n;
}

export function isPatternEmpty(pattern: Pattern | null | undefined): boolean {
  if (!pattern) return true;
  return !pattern.cells.some((c) => c != null);
}

/** 返回按用量降序排列的已用色；同一色号只出现一次 */
export function getUsedColors(pattern: Pattern, palette: Palette): UsedColor[] {
  const byCode = colorMap(palette);
  const counts = new Map<string, number>();
  let total = 0;
  for (const code of pattern.cells) {
    if (code == null) continue;
    counts.set(code, (counts.get(code) ?? 0) + 1);
    total++;
  }
  const out: UsedColor[] = [];
  for (const [code, count] of counts) {
    const color: PaletteColor =
      byCode.get(code) ??
      ({
        code,
        name: code,
        hex: '#CCCCCC',
        rgb: [204, 204, 204],
        group: '?',
      } satisfies PaletteColor);
    out.push({ color, count, share: total > 0 ? count / total : 0 });
  }
  out.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.color.code.localeCompare(b.color.code, 'en', { numeric: true });
  });
  return out;
}

export function getPatternStats(pattern: Pattern, palette: Palette): PatternStats {
  const usedColors = getUsedColors(pattern, palette);
  let total = 0;
  for (const u of usedColors) total += u.count;
  const emptyCells = Math.max(0, pattern.cells.length - total);
  return {
    totalBeads: total,
    emptyCells,
    colorCount: usedColors.length,
    usedColors,
  };
}

/** 确定性短哈希（FNV-1a 32bit），用于文件名与硬件 manifest 校验 */
export function patternHash(pattern: Pattern): string {
  let h = 0x811c9dc5;
  const mix = (n: number) => {
    h ^= n & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  mix(pattern.width);
  mix(pattern.width >> 8);
  mix(pattern.height);
  mix(pattern.height >> 8);
  for (let i = 0; i < pattern.paletteId.length; i++) mix(pattern.paletteId.charCodeAt(i));
  for (const code of pattern.cells) {
    if (code == null) {
      mix(0);
      continue;
    }
    mix(1);
    for (let i = 0; i < code.length; i++) mix(code.charCodeAt(i));
    mix(0);
  }
  return h.toString(16).padStart(8, '0').toUpperCase();
}

/**
 * 把图案展开到拼豆板工作区（含板内偏移与板外空白）。
 * 返回行优先的 cells（长度 = workspaceWidth × workspaceHeight）。
 */
export function expandToWorkspace(
  pattern: Pattern,
  placement: BoardPlacement,
): { width: number; height: number; cells: (string | null)[] } {
  const { workspaceWidth: w, workspaceHeight: h, offsetX, offsetY } = placement;
  const cells = new Array<string | null>(w * h).fill(null);
  for (let r = 0; r < pattern.height; r++) {
    const wy = r + offsetY;
    if (wy < 0 || wy >= h) continue;
    for (let c = 0; c < pattern.width; c++) {
      const wx = c + offsetX;
      if (wx < 0 || wx >= w) continue;
      cells[wy * w + wx] = pattern.cells[r * pattern.width + c] ?? null;
    }
  }
  return { width: w, height: h, cells };
}

/** 取工作区某个切片的网格（宽×高），空缺补 null */
export function sliceWorkspace(
  workspace: { width: number; height: number; cells: (string | null)[] },
  x: number,
  y: number,
  width: number,
  height: number,
): (string | null)[] {
  const out = new Array<string | null>(width * height).fill(null);
  for (let r = 0; r < height; r++) {
    const wy = y + r;
    if (wy < 0 || wy >= workspace.height) continue;
    for (let c = 0; c < width; c++) {
      const wx = x + c;
      if (wx < 0 || wx >= workspace.width) continue;
      out[r * width + c] = workspace.cells[wy * workspace.width + wx] ?? null;
    }
  }
  return out;
}

/** 按列自然顺序排序色号（如 A1, A2, A10） */
export function compareCodes(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
}

export function formatShare(share: number): string {
  return `${(share * 100).toFixed(share < 0.01 ? 2 : 1)}%`;
}
