// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import {
  applyAdjustmentsPixels,
  computePatternFromCells,
  despeckleCells,
  kmeansLab,
  mergeRareColors,
  removeBackgroundPixels,
  type PixelBuffer,
} from '../src/lib/generate';
import { getDefaultEnabledCodes } from '../src/lib/palette';
import { getPatternStats } from '../src/lib/pattern';
import type { GenerateSettings, ImageSettings, Palette, PaletteColor, RGB } from '../src/types';

function col(code: string, hex: string, extra: Partial<PaletteColor> = {}): PaletteColor {
  const h = hex.replace('#', '');
  const rgb: RGB = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  return { code, name: code, hex, rgb, group: code[0], ...extra };
}

const COLORS = [
  col('A1', '#FFFFFF'),
  col('A2', '#000000'),
  col('A3', '#FF0000'),
  col('A4', '#00FF00'),
  col('A5', '#0000FF'),
  col('A6', '#FFFF00'),
  col('A7', '#FFA500'),
  col('A8', '#808080'),
  col('A9', '#FF00FF'),
  col('A10', '#00FFFF'),
  col('A11', '#800000'),
  col('A12', '#008000'),
  col('A13', '#000080'),
  col('A14', '#C0C0C0'),
  col('A15', '#FFC0CB'),
  col('A16', '#800080'),
  col('A17', '#008080'),
  col('A18', '#FFD700'),
];

const PALETTE: Palette = {
  id: 'test',
  brand: 'Test',
  name: 'Test palette',
  shortName: 'Test',
  count: COLORS.length,
  matchableCount: COLORS.length,
  beadSize: '5mm',
  beadSizeNote: '测试',
  description: '',
  sourceLabel: 'test',
  sourceUrl: '',
  license: 'test',
  colors: COLORS,
};

const GEN: GenerateSettings = {
  paletteId: 'test',
  maxColors: 0,
  dithering: 'none',
  ditherStrength: 60,
  rareMergePct: 0,
  despeckle: false,
  enabledCodes: null,
};

const IMG: ImageSettings = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  bgMode: 'off',
  bgColor: '#FFFFFF',
  bgTolerance: 25,
  sampling: 'average',
};

function buffer(w: number, h: number, fill: RGB, pixels: Array<[number, number, RGB, number?]> = []): PixelBuffer {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = fill[0];
    data[i * 4 + 1] = fill[1];
    data[i * 4 + 2] = fill[2];
    data[i * 4 + 3] = 255;
  }
  for (const [x, y, rgb, a] of pixels) {
    const o = (y * w + x) * 4;
    data[o] = rgb[0];
    data[o + 1] = rgb[1];
    data[o + 2] = rgb[2];
    data[o + 3] = a ?? 255;
  }
  return { width: w, height: h, data };
}

function cell(rgb: RGB | null, index = 0): RGB | null {
  return rgb;
}

describe('background removal', () => {
  it('removes a white border connected to edges and keeps the subject', () => {
    const buf = buffer(5, 5, [255, 255, 255], [[2, 2, [220, 40, 40]]]);
    const res = removeBackgroundPixels(buf, 'white', '#FFFFFF', 10);
    expect(res.removed).toBe(24);
    expect(buf.data[(2 * 5 + 2) * 4 + 3]).toBe(255);
    expect(buf.data[0 * 4 + 3]).toBe(0);
    expect(res.targetRgb).toEqual([255, 255, 255]);
  });

  it('auto-detects the dominant border color', () => {
    const buf = buffer(6, 6, [22, 24, 28], [[3, 3, [240, 200, 80]]]);
    const res = removeBackgroundPixels(buf, 'auto', '#000000', 10);
    expect(res.targetRgb).toEqual([22, 24, 28]);
    expect(res.removed).toBe(35);
    expect(buf.data[(3 * 6 + 3) * 4 + 3]).toBe(255);
  });

  it('does not auto-remove when the border is mostly transparent', () => {
    const buf = buffer(5, 5, [255, 255, 255], []);
    // 把除中心外的像素设为透明
    for (let i = 0; i < 25; i++) if (i !== 12) buf.data[i * 4 + 3] = 0;
    const res = removeBackgroundPixels(buf, 'auto', '#FFFFFF', 30);
    expect(res.removed).toBe(0);
    expect(buf.data[12 * 4 + 3]).toBe(255);
  });

  it('stops at the tolerance boundary', () => {
    const buf = buffer(5, 5, [255, 255, 255], [[2, 2, [230, 230, 230]]]);
    const tight = removeBackgroundPixels(
      { width: 5, height: 5, data: new Uint8ClampedArray(buf.data) },
      'white',
      '#FFFFFF',
      0,
    );
    expect(tight.removed).toBe(24);
    // 230 灰与原图白色相连；容差足够大时会被一起去掉，容差为 0 时保留
    const loose = removeBackgroundPixels(
      { width: 5, height: 5, data: new Uint8ClampedArray(buf.data) },
      'white',
      '#FFFFFF',
      80,
    );
    expect(loose.removed).toBe(25);
  });

  it('ignores empty buffer and off mode', () => {
    const buf = buffer(3, 3, [255, 255, 255]);
    expect(removeBackgroundPixels(buf, 'off', '#fff', 50).removed).toBe(0);
    expect(removeBackgroundPixels({ width: 1, height: 1, data: new Uint8ClampedArray(4) }, 'auto', '#fff', 50).removed).toBe(0);
  });
});

describe('adjustments', () => {
  it('brightens and clamps', () => {
    const buf = buffer(2, 1, [100, 150, 200]);
    applyAdjustmentsPixels(buf, { ...IMG, brightness: 100 });
    expect([buf.data[0], buf.data[1], buf.data[2]]).toEqual([200, 255, 255]);
  });

  it('fully desaturates to luma gray', () => {
    const buf = buffer(1, 1, [255, 0, 0]);
    applyAdjustmentsPixels(buf, { ...IMG, saturation: -100 });
    expect(buf.data[0]).toBe(buf.data[1]);
    expect(buf.data[1]).toBe(buf.data[2]);
  });

  it('leaves pixels untouched at zero settings', () => {
    const buf = buffer(1, 1, [12, 34, 56]);
    applyAdjustmentsPixels(buf, IMG);
    expect([buf.data[0], buf.data[1], buf.data[2]]).toEqual([12, 34, 56]);
  });
});

describe('kmeansLab', () => {
  it('clusters obvious groups and is deterministic', () => {
    const pts = [
      { lab: [20, 0, 0] as [number, number, number], w: 1 },
      { lab: [21, 0, 0] as [number, number, number], w: 1 },
      { lab: [80, 0, 0] as [number, number, number], w: 1 },
      { lab: [81, 0, 0] as [number, number, number], w: 1 },
    ];
    const c1 = kmeansLab(pts, 2);
    const c2 = kmeansLab(pts, 2);
    expect(c1).toEqual(c2);
    expect(c1).toHaveLength(2);
    const ls = c1.map((c) => c[0]).sort((a, b) => a - b);
    expect(ls[0]).toBeLessThan(40);
    expect(ls[1]).toBeGreaterThan(60);
  });
});

describe('computePatternFromCells', () => {
  it('maps exact palette colors to themselves', () => {
    const cells: (RGB | null)[] = [
      [255, 0, 0],
      [0, 255, 0],
      [0, 0, 255],
      [255, 255, 255],
    ];
    const { pattern } = computePatternFromCells(2, 2, cells, PALETTE, GEN);
    expect(pattern.cells).toEqual(['A3', 'A4', 'A5', 'A1']);
  });

  it('handles empty cells and all-empty grids', () => {
    const res = computePatternFromCells(2, 1, [null, [255, 0, 0]], PALETTE, GEN);
    expect(res.pattern.cells).toEqual([null, 'A3']);
    const empty = computePatternFromCells(2, 2, [null, null, null, null], PALETTE, GEN);
    expect(empty.pattern.cells.every((c) => c == null)).toBe(true);
    expect(empty.warnings[0]).toContain('图纸为空');
  });

  it('caps colors to maxColors using k-means and remains deterministic', () => {
    const cells: (RGB | null)[] = [];
    for (let i = 0; i < 64; i++) {
      const t = i / 63;
      cells.push([Math.round(255 * t), Math.round(255 * (1 - t)), Math.round(128 + 80 * Math.sin(t * 6))]);
    }
    const settings: GenerateSettings = { ...GEN, maxColors: 4 };
    const a = computePatternFromCells(8, 8, cells, PALETTE, settings);
    const b = computePatternFromCells(8, 8, cells, PALETTE, settings);
    expect(a.pattern.cells).toEqual(b.pattern.cells);
    const stats = getPatternStats(a.pattern, PALETTE);
    expect(stats.colorCount).toBeLessThanOrEqual(4);
    expect(stats.totalBeads).toBe(64);
    expect(a.meta.quantized).toBe(true);
  });

  it('respects enabled color codes', () => {
    const cells: (RGB | null)[] = [
      [255, 0, 0],
      [0, 0, 255],
    ];
    const res = computePatternFromCells(2, 1, cells, PALETTE, { ...GEN, enabledCodes: ['A4'] });
    expect(res.pattern.cells).toEqual(['A4', 'A4']);
  });

  it('throws when no color is available', () => {
    expect(() =>
      computePatternFromCells(1, 1, [[255, 0, 0]], PALETTE, { ...GEN, enabledCodes: ['NOPE'] }),
    ).toThrow(/没有可用的色号/);
  });

  it('dithers with Floyd-Steinberg within the allowed palette', () => {
    const cells: (RGB | null)[] = [];
    for (let i = 0; i < 100; i++) {
      const t = i / 99;
      cells.push([Math.round(255 * t), Math.round(255 * (1 - t)), 0]);
    }
    const res = computePatternFromCells(10, 10, cells, PALETTE, {
      ...GEN,
      maxColors: 3,
      dithering: 'floyd',
      ditherStrength: 70,
    });
    const used = new Set(res.pattern.cells);
    expect(used.size).toBeLessThanOrEqual(3);
    expect(res.pattern.cells.every((c) => c != null)).toBe(true);
  });

  it('dithers with Bayer and preserves empty cells', () => {
    const cells: (RGB | null)[] = [
      [255, 0, 0],
      [255, 255, 0],
      [0, 255, 0],
      null,
      [0, 0, 255],
      [255, 0, 255],
    ];
    const res = computePatternFromCells(3, 2, cells, PALETTE, {
      ...GEN,
      dithering: 'bayer',
      ditherStrength: 80,
    });
    expect(res.pattern.cells[3]).toBeNull();
    expect(res.pattern.cells.every((c, i) => (i === 3 ? c == null : c != null))).toBe(true);
  });

  it('allows unlimited colors and can use many palette entries', () => {
    const cells: (RGB | null)[] = [
      [255, 0, 0],
      [0, 255, 0],
      [0, 0, 255],
      [255, 255, 0],
      [255, 0, 255],
      [0, 255, 255],
    ];
    const res = computePatternFromCells(3, 2, cells, PALETTE, GEN);
    expect(new Set(res.pattern.cells).size).toBe(6);
    expect(res.meta.quantized).toBe(false);
  });

  it('merges rare colors when requested', () => {
    const cells: (RGB | null)[] = [
      ...Array.from({ length: 19 }, () => [255, 0, 0] as RGB),
      [0, 0, 255],
    ];
    const res = computePatternFromCells(20, 1, cells, PALETTE, { ...GEN, rareMergePct: 10 });
    expect(new Set(res.pattern.cells)).toEqual(new Set(['A3']));
  });

  it('despeckles an isolated bead but keeps a two-bead detail', () => {
    const cellsA: (string | null)[] = [
      'A1', 'A1', 'A1',
      'A1', 'A2', 'A1',
      'A1', 'A1', 'A1',
    ];
    expect(despeckleCells(cellsA, 3, 3)).toEqual([
      'A1', 'A1', 'A1',
      'A1', 'A1', 'A1',
      'A1', 'A1', 'A1',
    ]);
    const cellsB: (string | null)[] = [
      'A1', 'A1', 'A1',
      'A1', 'A2', 'A2',
      'A1', 'A1', 'A1',
    ];
    expect(despeckleCells(cellsB, 3, 3)).toEqual(cellsB);
  });

  it('rare merge ignores tiny grids where threshold < 1', () => {
    const cells = ['A1', 'A2', 'A1', 'A1'];
    expect(mergeRareColors(cells, PALETTE, 0.1)).toEqual(cells);
  });
});

describe('palette helpers', () => {
  it('default enabled codes exclude special/transparent/unidentified', () => {
    const p: Palette = {
      ...PALETTE,
      colors: [
        col('A1', '#FFFFFF'),
        col('A2', '#000000', { transparent: true }),
        col('A3', '#FF0000', { special: true }),
        col('A4', '#00FF00', { unidentified: true }),
      ],
    };
    expect(getDefaultEnabledCodes(p)).toEqual(['A1']);
  });
});
