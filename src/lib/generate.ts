// SPDX-License-Identifier: MIT
/**
 * 图片 → 拼豆图纸的核心管线。
 *
 * 流程：
 *  1. 预处理：旋转/翻转 → 边缘背景去除 → 亮度/对比度/饱和度 → 限制到 1400px 工作分辨率
 *  2. 采样：把图片放进目标格网，逐格采样（平均 / 主导色 / 像素硬边）
 *  3. 配色：sRGB → CIELAB → CIEDE2000 最近色；用色上限时先在 Lab 做加权 k-means，
 *           再把聚类中心映射到色卡，最后按 CIEDE2000 重新归色
 *  4. 抖动：Floyd–Steinberg 误差扩散 / Bayer 4×4 有序抖动（可开关）
 *  5. 清理：极少量色合并、孤立单颗清理（默认关闭）
 *
 * 纯逻辑（removeBackgroundPixels / computePatternFromCells 等）与 DOM 分开，便于单测。
 */
import type {
  BoardConfig,
  BoardPreset,
  DitherMode,
  GenerateSettings,
  ImageSettings,
  Lab,
  Palette,
  Pattern,
  RGB,
  SamplingMode,
} from '../types';
import type { GenerationTarget } from './layout';
import { getGenerationTarget } from './layout';
import {
  clamp,
  ciede2000,
  hexToRgb,
  labDistanceSq,
  rgbToLab,
} from './color';
import { getActiveColors, nearestActiveColor, type ActiveColor } from './palette';
import { colorMap } from './pattern';

/* ------------------------------------------------------------------ 常量 */

export const MAX_SOURCE_SIDE = 1400;
export const SAMPLE_SUPERSAMPLE = 8;

type ImageMode = 'fill' | 'contain' | 'cover' | 'stretch';

/* ------------------------------------------------------------------ 像素缓冲（可单测） */

export interface PixelBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

function packRgb(rgb: RGB): number {
  const r = clamp(Math.round(rgb[0]), 0, 255);
  const g = clamp(Math.round(rgb[1]), 0, 255);
  const b = clamp(Math.round(rgb[2]), 0, 255);
  return (r << 16) | (g << 8) | b;
}

function unpackRgb(key: number): RGB {
  return [(key >> 16) & 255, (key >> 8) & 255, key & 255];
}

/* ------------------------------------------------------------------ 背景去除 */

function borderIndices(w: number, h: number): number[] {
  const out: number[] = [];
  for (let x = 0; x < w; x++) {
    out.push(x);
    if (h > 1) out.push((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    out.push(y * w);
    if (w > 1) out.push(y * w + (w - 1));
  }
  return out;
}

/**
 * 从图片四边向内做连通洪水填充，去掉背景。
 * - auto：取边框主色作为目标色；若边框大多是透明，则不处理（保留透明底）。
 * - white / black / custom：去掉与目标色相近且与边缘连通的区域。
 * 容差 0-100 映射到 Lab 欧氏距离 1 ~ 36。
 */
export function removeBackgroundPixels(
  buf: PixelBuffer,
  mode: ImageSettings['bgMode'],
  bgColor: string,
  tolerance: number,
): { removed: number; targetRgb: RGB | null } {
  if (mode === 'off') return { removed: 0, targetRgb: null };
  const { width: w, height: h, data } = buf;
  if (w < 2 || h < 2) return { removed: 0, targetRgb: null };
  const border = borderIndices(w, h);
  let transparentBorder = 0;
  for (const idx of border) if (data[idx * 4 + 3] < 128) transparentBorder++;

  let targetRgb: RGB | null = null;
  if (mode === 'auto') {
    // 透明底图（常见于贴纸/PNG）不强行抠图
    if (transparentBorder > border.length * 0.5) return { removed: 0, targetRgb: null };
    // 5-bit 量化统计边框主色
    const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
    let opaque = 0;
    for (const idx of border) {
      const o = idx * 4;
      if (data[o + 3] < 128) continue;
      opaque++;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      const bin = bins.get(key);
      if (bin) {
        bin.n++;
        bin.r += r;
        bin.g += g;
        bin.b += b;
      } else {
        bins.set(key, { n: 1, r, g, b });
      }
    }
    if (opaque === 0 || opaque < border.length * 0.2) return { removed: 0, targetRgb: null };
    let best: { n: number; r: number; g: number; b: number } | null = null;
    for (const bin of bins.values()) {
      if (!best || bin.n > best.n) best = bin;
    }
    if (!best) return { removed: 0, targetRgb: null };
    targetRgb = [
      Math.round(best.r / best.n),
      Math.round(best.g / best.n),
      Math.round(best.b / best.n),
    ];
  } else if (mode === 'white') {
    targetRgb = [255, 255, 255];
  } else if (mode === 'black') {
    targetRgb = [0, 0, 0];
  } else {
    targetRgb = hexToRgb(bgColor);
  }

  const targetLab = rgbToLab(targetRgb);
  const threshold = 1 + clamp(tolerance, 0, 100) * 0.35;
  const thresholdSq = threshold * threshold;
  const visited = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let sp = 0;
  let removed = 0;

  const consider = (idx: number): void => {
    if (visited[idx]) return;
    visited[idx] = 1;
    const o = idx * 4;
    const a = data[o + 3];
    if (a < 128) {
      // 透明像素允许连通穿过，但不计入去除数量
      stack[sp++] = idx;
      return;
    }
    const lab = rgbToLab([data[o], data[o + 1], data[o + 2]]);
    if (labDistanceSq(lab, targetLab) <= thresholdSq) {
      data[o + 3] = 0;
      removed++;
      stack[sp++] = idx;
    }
  };

  for (const idx of border) consider(idx);
  while (sp > 0) {
    const idx = stack[--sp];
    const x = idx % w;
    const y = (idx / w) | 0;
    if (x > 0) consider(idx - 1);
    if (x < w - 1) consider(idx + 1);
    if (y > 0) consider(idx - w);
    if (y < h - 1) consider(idx + w);
  }
  return { removed, targetRgb };
}

/* ------------------------------------------------------------------ 画面调整 */

export function applyAdjustmentsPixels(buf: PixelBuffer, s: ImageSettings): void {
  const b = clamp(s.brightness, -100, 100);
  const c = clamp(s.contrast, -100, 100);
  const sat = clamp(s.saturation, -100, 100);
  if (b === 0 && c === 0 && sat === 0) return;
  const bf = 1 + b / 100;
  const cf = c >= 0 ? 1 + (c / 100) * 1.6 : 1 + c / 100;
  const sf = 1 + sat / 100;
  const data = buf.data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let r = data[i] * bf;
    let g = data[i + 1] * bf;
    let bl = data[i + 2] * bf;
    r = (r - 128) * cf + 128;
    g = (g - 128) * cf + 128;
    bl = (bl - 128) * cf + 128;
    if (sf !== 1) {
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
      r = luma + (r - luma) * sf;
      g = luma + (g - luma) * sf;
      bl = luma + (bl - luma) * sf;
    }
    data[i] = clamp(Math.round(r), 0, 255);
    data[i + 1] = clamp(Math.round(g), 0, 255);
    data[i + 2] = clamp(Math.round(bl), 0, 255);
  }
}

/* ------------------------------------------------------------------ 源图预处理（DOM） */

export interface PreparedSource {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  removedBackground: number;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function preprocessSource(
  image: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  settings: ImageSettings,
): PreparedSource {
  const rot = settings.rotation;
  const rotW = rot === 90 || rot === 270 ? srcHeight : srcWidth;
  const rotH = rot === 90 || rot === 270 ? srcWidth : srcHeight;
  const scale = Math.min(1, MAX_SOURCE_SIDE / Math.max(1, rotW, rotH));
  const cw = Math.max(1, Math.round(rotW * scale));
  const ch = Math.max(1, Math.round(rotH * scale));
  const canvas = makeCanvas(cw, ch);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('无法创建画布上下文，请换用 Chrome / Edge 打开。');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const dw = srcWidth * scale;
  const dh = srcHeight * scale;
  ctx.save();
  ctx.translate(cw / 2, ch / 2);
  ctx.scale(settings.flipH ? -1 : 1, settings.flipV ? -1 : 1);
  if (rot) ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(image, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();

  const imgData = ctx.getImageData(0, 0, cw, ch);
  const pixelBuf: PixelBuffer = { width: cw, height: ch, data: imgData.data };
  let removed = 0;
  if (settings.bgMode !== 'off') {
    removed = removeBackgroundPixels(
      pixelBuf,
      settings.bgMode,
      settings.bgColor,
      settings.bgTolerance,
    ).removed;
  }
  applyAdjustmentsPixels(pixelBuf, settings);
  ctx.putImageData(imgData, 0, 0);
  return { canvas, width: cw, height: ch, removedBackground: removed };
}

/* ------------------------------------------------------------------ 采样（DOM） */

/**
 * 把预处理后的源图按 imageMode 放进目标格网并逐格采样。
 * 使用 8× 超采样画布：每个格子取 64 个样本，再做平均 / 主导色 / 最近邻。
 */
export function sampleGridCells(
  prepared: HTMLCanvasElement,
  sourceW: number,
  sourceH: number,
  targetW: number,
  targetH: number,
  imageMode: ImageMode,
  sampling: SamplingMode,
): (RGB | null)[] {
  const S = SAMPLE_SUPERSAMPLE;
  const placedW = Math.max(1, targetW * S);
  const placedH = Math.max(1, targetH * S);
  const placed = makeCanvas(placedW, placedH);
  const ctx = placed.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('无法创建采样画布。');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, placedW, placedH);

  if (imageMode === 'fill' || imageMode === 'stretch') {
    ctx.drawImage(prepared, 0, 0, placedW, placedH);
  } else {
    const scale =
      imageMode === 'cover'
        ? Math.max(placedW / sourceW, placedH / sourceH)
        : Math.min(placedW / sourceW, placedH / sourceH);
    const dw = sourceW * scale;
    const dh = sourceH * scale;
    ctx.drawImage(prepared, (placedW - dw) / 2, (placedH - dh) / 2, dw, dh);
  }

  const { data } = ctx.getImageData(0, 0, placedW, placedH);
  const cells: (RGB | null)[] = new Array(targetW * targetH).fill(null);
  const sampleCount = S * S;

  for (let row = 0; row < targetH; row++) {
    for (let col = 0; col < targetW; col++) {
      const x0 = col * S;
      const y0 = row * S;
      let rgb: RGB | null = null;

      if (sampling === 'nearest') {
        const px = x0 + (S >> 1);
        const py = y0 + (S >> 1);
        const o = (py * placedW + px) * 4;
        if (data[o + 3] >= 128) rgb = [data[o], data[o + 1], data[o + 2]];
      } else if (sampling === 'average') {
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let sumW = 0;
        for (let dy = 0; dy < S; dy++) {
          let o = ((y0 + dy) * placedW + x0) * 4;
          for (let dx = 0; dx < S; dx++, o += 4) {
            const a = data[o + 3];
            if (a === 0) continue;
            const wgt = a / 255;
            sumR += data[o] * wgt;
            sumG += data[o + 1] * wgt;
            sumB += data[o + 2] * wgt;
            sumW += wgt;
          }
        }
        if (sumW >= sampleCount * 0.42 && sumW > 0) {
          rgb = [
            Math.round(sumR / sumW),
            Math.round(sumG / sumW),
            Math.round(sumB / sumW),
          ];
        }
      } else {
        // dominant：5-bit 颜色直方图，忽略透明像素
        const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
        let opaque = 0;
        for (let dy = 0; dy < S; dy++) {
          let o = ((y0 + dy) * placedW + x0) * 4;
          for (let dx = 0; dx < S; dx++, o += 4) {
            if (data[o + 3] < 128) continue;
            opaque++;
            const r = data[o];
            const g = data[o + 1];
            const b = data[o + 2];
            const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
            const bin = bins.get(key);
            if (bin) {
              bin.n++;
              bin.r += r;
              bin.g += g;
              bin.b += b;
            } else {
              bins.set(key, { n: 1, r, g, b });
            }
          }
        }
        if (opaque >= sampleCount * 0.35) {
          let best: { n: number; r: number; g: number; b: number } | null = null;
          for (const bin of bins.values()) {
            if (!best || bin.n > best.n) best = bin;
          }
          if (best) {
            rgb = [
              Math.round(best.r / best.n),
              Math.round(best.g / best.n),
              Math.round(best.b / best.n),
            ];
          }
        }
      }
      cells[row * targetW + col] = rgb;
    }
  }
  return cells;
}

/* ------------------------------------------------------------------ 加权 k-means（Lab） */

interface WeightedLab {
  lab: Lab;
  w: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function runKMeans(points: WeightedLab[], k: number, seed: number): { centers: Lab[]; inertia: number } {
  const n = points.length;
  const kk = Math.min(k, n);
  const rng = mulberry32(seed);
  const centers: Lab[] = [];
  // 初始中心：出现次数最多的颜色
  let first = 0;
  for (let i = 1; i < n; i++) if (points[i].w > points[first].w) first = i;
  centers.push(points[first].lab.slice() as Lab);
  // k-means++ 加权初始化
  const dist2 = new Float64Array(n);
  while (centers.length < kk) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      let best = Infinity;
      for (const c of centers) {
        const d = labDistanceSq(points[i].lab, c);
        if (d < best) best = d;
      }
      dist2[i] = best;
      sum += best * points[i].w;
    }
    if (!(sum > 0)) {
      // 退化：补一个未使用的点
      const used = new Set(centers.map((c) => c.join(',')));
      const pick = points.find((p) => !used.has(p.lab.join(',')));
      if (!pick) break;
      centers.push(pick.lab.slice() as Lab);
      continue;
    }
    let r = rng() * sum;
    let chosen = -1;
    for (let i = 0; i < n; i++) {
      r -= dist2[i] * points[i].w;
      if (r <= 0) {
        chosen = i;
        break;
      }
    }
    if (chosen < 0) chosen = n - 1;
    centers.push(points[chosen].lab.slice() as Lab);
  }

  const kUse = centers.length;
  const assign = new Int32Array(n).fill(-1);
  let inertia = 0;
  for (let iter = 0; iter < 30; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < kUse; c++) {
        const d = labDistanceSq(points[i].lab, centers[c]);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      if (assign[i] !== best) {
        assign[i] = best;
        changed = true;
      }
    }
    const sums = new Float64Array(kUse * 3);
    const weights = new Float64Array(kUse);
    for (let i = 0; i < n; i++) {
      const c = assign[i];
      const w = points[i].w;
      weights[c] += w;
      sums[c * 3] += points[i].lab[0] * w;
      sums[c * 3 + 1] += points[i].lab[1] * w;
      sums[c * 3 + 2] += points[i].lab[2] * w;
    }
    for (let c = 0; c < kUse; c++) {
      if (weights[c] > 0) {
        centers[c] = [
          sums[c * 3] / weights[c],
          sums[c * 3 + 1] / weights[c],
          sums[c * 3 + 2] / weights[c],
        ];
      }
    }
    // 空簇：拉回离其中心最远的点（简单处理）
    for (let c = 0; c < kUse; c++) {
      if (weights[c] === 0) {
        let far = 0;
        let farD = -1;
        for (let i = 0; i < n; i++) {
          const d = labDistanceSq(points[i].lab, centers[assign[i]]);
          if (d > farD) {
            farD = d;
            far = i;
          }
        }
        centers[c] = points[far].lab.slice() as Lab;
        changed = true;
      }
    }
    if (!changed) break;
  }
  inertia = 0;
  for (let i = 0; i < n; i++) inertia += labDistanceSq(points[i].lab, centers[assign[i]]) * points[i].w;
  return { centers, inertia };
}

export function kmeansLab(points: WeightedLab[], k: number): Lab[] {
  if (points.length === 0 || k <= 0) return [];
  const a = runKMeans(points, k, 0x9e3779b9);
  const b = runKMeans(points, k, 0x51ed270b);
  return b.inertia < a.inertia ? b.centers : a.centers;
}

/* ------------------------------------------------------------------ 清理工具 */

export function mergeRareColors(
  cells: (string | null)[],
  palette: Palette,
  rarePct: number,
): (string | null)[] {
  if (!(rarePct > 0)) return cells;
  const counts = new Map<string, number>();
  let total = 0;
  for (const c of cells) {
    if (c == null) continue;
    counts.set(c, (counts.get(c) ?? 0) + 1);
    total++;
  }
  if (total === 0 || counts.size <= 1) return cells;
  const threshold = (total * rarePct) / 100;
  const rare = [...counts.entries()].filter(([, n]) => n < threshold).map(([c]) => c);
  if (rare.length === 0 || rare.length >= counts.size) return cells;
  const byCode = colorMap(palette);
  const labOf = (code: string): Lab => {
    const col = byCode.get(code);
    return col ? rgbToLab(col.rgb) : [50, 0, 0];
  };
  const targets = [...counts.entries()]
    .filter(([c, n]) => n >= threshold && !rare.includes(c))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([c]) => c);
  if (targets.length === 0) return cells;
  const targetLabs = targets.map(labOf);
  const remap = new Map<string, string>();
  for (const code of rare) {
    const lab = labOf(code);
    let best = targets[0];
    let bestD = Infinity;
    for (let i = 0; i < targets.length; i++) {
      const d = ciede2000(lab, targetLabs[i]);
      if (d < bestD) {
        bestD = d;
        best = targets[i];
      }
    }
    remap.set(code, best);
  }
  return cells.map((c) => (c == null ? null : (remap.get(c) ?? c)));
}

/** 清理被异色四邻包围的孤立单颗（仅当邻居中有 ≥2 个同色时归并） */
export function despeckleCells(
  cells: (string | null)[],
  width: number,
  height: number,
  passes = 2,
): (string | null)[] {
  let cur = cells.slice();
  for (let p = 0; p < passes; p++) {
    const next = cur.slice();
    let changed = 0;
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const idx = r * width + c;
        const me = cur[idx];
        if (me == null) continue;
        const neighborCodes: string[] = [];
        if (c > 0 && cur[idx - 1] != null) neighborCodes.push(cur[idx - 1]!);
        if (c < width - 1 && cur[idx + 1] != null) neighborCodes.push(cur[idx + 1]!);
        if (r > 0 && cur[idx - width] != null) neighborCodes.push(cur[idx - width]!);
        if (r < height - 1 && cur[idx + width] != null) neighborCodes.push(cur[idx + width]!);
        if (neighborCodes.length === 0) continue;
        if (neighborCodes.includes(me)) continue;
        const counts = new Map<string, number>();
        for (const n of neighborCodes) counts.set(n, (counts.get(n) ?? 0) + 1);
        let best: string | null = null;
        let bestN = 0;
        for (const [code, n] of counts) {
          if (n > bestN) {
            bestN = n;
            best = code;
          }
        }
        if (best != null && bestN >= 2) {
          next[idx] = best;
          changed++;
        }
      }
    }
    cur = next;
    if (changed === 0) break;
  }
  return cur;
}

/* ------------------------------------------------------------------ 图纸配色 */

export interface PatternComputation {
  pattern: Pattern;
  warnings: string[];
  meta: {
    uniqueColors: number;
    quantized: boolean;
    selectedColors: string[];
    activeColorCount: number;
    totalBeads: number;
  };
}

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/**
 * 纯逻辑：给定逐格 RGB（null 为空），按色卡、限色、抖动与清理设置生成图纸。
 */
export function computePatternFromCells(
  width: number,
  height: number,
  cells: (RGB | null)[],
  palette: Palette,
  settings: GenerateSettings,
): PatternComputation {
  const n = width * height;
  const keyByCell = new Int32Array(n).fill(-1);
  const unique = new Map<number, { rgb: RGB; count: number }>();
  let nonEmpty = 0;
  for (let i = 0; i < n; i++) {
    const rgb = cells[i];
    if (!rgb) continue;
    const key = packRgb(rgb);
    keyByCell[i] = key;
    nonEmpty++;
    const found = unique.get(key);
    if (found) found.count++;
    else unique.set(key, { rgb: unpackRgb(key), count: 1 });
  }

  const active = getActiveColors(palette, settings.enabledCodes);
  if (active.length === 0) {
    throw new Error('没有可用的色号：请至少启用一个颜色，或恢复默认选色。');
  }

  if (nonEmpty === 0) {
    return {
      pattern: { width, height, paletteId: palette.id, cells: new Array(n).fill(null) },
      warnings: ['图纸为空：图片可能全透明，或背景去除范围过大。可尝试关闭背景去除或换一张图。'],
      meta: {
        uniqueColors: 0,
        quantized: false,
        selectedColors: [],
        activeColorCount: active.length,
        totalBeads: 0,
      },
    };
  }

  const points = [...unique.entries()].map(([key, v]) => ({
    key,
    rgb: v.rgb,
    w: v.count,
    lab: rgbToLab(v.rgb),
  }));
  const pointByKey = new Map<number, (typeof points)[number]>();
  for (const p of points) pointByKey.set(p.key, p);

  const maxColors = Math.max(0, Math.round(settings.maxColors || 0));
  const quantized = maxColors > 0 && points.length > maxColors;
  const activeByCode = new Map<string, ActiveColor>();
  for (const a of active) activeByCode.set(a.color.code, a);

  const codeByKey = new Map<number, string>();
  let selectedActive: ActiveColor[] = [];
  const selectedSet = new Set<string>();

  if (quantized) {
    const centers = kmeansLab(
      points.map((p) => ({ lab: p.lab, w: p.w })),
      maxColors,
    );
    // 贪心选择互不相同的目标色号：每个聚类中心在尚未选中的色号中取最近色。
    // 这样「用色上限 32」能真正落到最多 32 个互异色号，而不是多个中心撞到同一色。
    const pickedCodes = new Set<string>();
    for (const c of centers) {
      let best: ActiveColor | null = null;
      let bestD = Infinity;
      for (const a of active) {
        if (pickedCodes.has(a.color.code)) continue;
        const d = ciede2000(c, a.lab);
        if (d < bestD) {
          bestD = d;
          best = a;
        }
      }
      if (best) pickedCodes.add(best.color.code);
    }
    selectedActive = active.filter((a) => pickedCodes.has(a.color.code));
    if (selectedActive.length === 0) selectedActive = active.slice();
    for (const p of points) {
      const chosen = nearestActiveColor(p.lab, selectedActive);
      codeByKey.set(p.key, chosen.color.code);
    }
  } else {
    for (const p of points) {
      const chosen = nearestActiveColor(p.lab, active);
      codeByKey.set(p.key, chosen.color.code);
      selectedSet.add(chosen.color.code);
    }
    selectedActive = active.filter((a) => selectedSet.has(a.color.code));
    if (selectedActive.length === 0) selectedActive = active.slice();
  }

  const warns: string[] = [];
  if (quantized && selectedActive.length < Math.min(maxColors, points.length)) {
    warns.push(
      `当前色卡只有 ${active.length} 个可用色号，少于用色上限 ${maxColors}；已按 ${selectedActive.length} 色生成。`,
    );
  }

  let codes: (string | null)[];
  const dithering: DitherMode = settings.dithering;
  const strength = clamp(settings.ditherStrength, 0, 100) / 100;

  if (dithering !== 'none' && strength > 0) {
    const allowed = maxColors > 0 ? selectedActive : active;
    codes = new Array<string | null>(n).fill(null);
    if (dithering === 'floyd') {
      const err = new Float32Array(n * 3);
      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          const idx = r * width + c;
          const key = keyByCell[idx];
          if (key < 0) continue;
          const p = pointByKey.get(key)!;
          const target: Lab = [
            clamp(p.lab[0] + err[idx * 3], 0, 100),
            p.lab[1] + err[idx * 3 + 1],
            p.lab[2] + err[idx * 3 + 2],
          ];
          const chosen = nearestActiveColor(target, allowed);
          codes[idx] = chosen.color.code;
          const eL = clamp((target[0] - chosen.lab[0]) * strength, -40, 40);
          const eA = clamp((target[1] - chosen.lab[1]) * strength, -30, 30);
          const eB = clamp((target[2] - chosen.lab[2]) * strength, -30, 30);
          const spread: Array<[number, number, number]> = [
            [c + 1, r, 7 / 16],
            [c - 1, r + 1, 3 / 16],
            [c, r + 1, 5 / 16],
            [c + 1, r + 1, 1 / 16],
          ];
          for (const [nc, nr, wgt] of spread) {
            if (nc < 0 || nc >= width || nr < 0 || nr >= height) continue;
            const nidx = nr * width + nc;
            if (keyByCell[nidx] < 0) continue;
            err[nidx * 3] += eL * wgt;
            err[nidx * 3 + 1] += eA * wgt;
            err[nidx * 3 + 2] += eB * wgt;
          }
        }
      }
    } else {
      const amp = strength * 18;
      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          const idx = r * width + c;
          const key = keyByCell[idx];
          if (key < 0) continue;
          const p = pointByKey.get(key)!;
          const m = (BAYER4[r & 3][c & 3] / 16 - 0.5) * amp;
          const target: Lab = [clamp(p.lab[0] + m, 0, 100), p.lab[1] + m * 0.6, p.lab[2] + m * 0.6];
          const chosen = nearestActiveColor(target, allowed);
          codes[idx] = chosen.color.code;
        }
      }
    }
  } else {
    codes = new Array<string | null>(n).fill(null);
    for (let i = 0; i < n; i++) {
      const key = keyByCell[i];
      if (key >= 0) codes[i] = codeByKey.get(key) ?? null;
    }
  }

  if (settings.rareMergePct > 0) {
    codes = mergeRareColors(codes, palette, settings.rareMergePct);
  }
  if (settings.despeckle) {
    codes = despeckleCells(codes, width, height);
  }

  let totalBeads = 0;
  for (const c of codes) if (c != null) totalBeads++;
  const usedNow = new Set(codes.filter((c): c is string => c != null));
  return {
    pattern: { width, height, paletteId: palette.id, cells: codes },
    warnings: warns,
    meta: {
      uniqueColors: points.length,
      quantized,
      selectedColors: [...usedNow],
      activeColorCount: active.length,
      totalBeads,
    },
  };
}

/* ------------------------------------------------------------------ 完整生成入口（DOM） */

export interface GenerateRequest {
  image: CanvasImageSource;
  srcWidth: number;
  srcHeight: number;
  board: BoardPreset;
  boardConfig: BoardConfig;
  imageSettings: ImageSettings;
  generate: GenerateSettings;
  palette: Palette;
}

export interface GenerateResult {
  pattern: Pattern;
  target: GenerationTarget;
  warnings: string[];
  meta: PatternComputation['meta'];
  removedBackground: number;
}

export function generatePattern(req: GenerateRequest): GenerateResult {
  const { image, srcWidth, srcHeight, board, boardConfig, imageSettings, generate, palette } = req;
  const target = getGenerationTarget(
    board,
    boardConfig,
    Math.max(1, srcWidth),
    Math.max(1, srcHeight),
    imageSettings.rotation,
  );
  const prepared = preprocessSource(image, srcWidth, srcHeight, imageSettings);
  const cells = sampleGridCells(
    prepared.canvas,
    prepared.width,
    prepared.height,
    target.width,
    target.height,
    target.imageMode,
    imageSettings.sampling,
  );
  const computed = computePatternFromCells(
    target.width,
    target.height,
    cells,
    palette,
    generate,
  );
  return {
    pattern: computed.pattern,
    target,
    warnings: computed.warnings,
    meta: computed.meta,
    removedBackground: prepared.removedBackground,
  };
}
