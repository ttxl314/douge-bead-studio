// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import {
  boardLabel,
  computePlacement,
  effectiveAspect,
  getBoardTiles,
  getGenerationTarget,
  getUsableSize,
  resolveBoard,
} from '../src/lib/layout';
import type { BoardConfig, BoardPreset } from '../src/types';

const B29: BoardPreset = {
  id: '5mm-29',
  name: '5mm 标准方板 29×29',
  shortName: '5mm 标准板',
  category: '5mm',
  pitchMm: 5,
  beadDiameterMm: 5,
  cols: 29,
  rows: 29,
  description: '',
};
const B52: BoardPreset = {
  id: '2.6-52',
  name: '2.6mm MARD 标准板 52×52',
  shortName: '2.6mm 52 板',
  category: '2.6mm',
  pitchMm: 2.6,
  beadDiameterMm: 2.6,
  cols: 52,
  rows: 52,
  description: '',
};

const base: BoardConfig = {
  presetId: '5mm-29',
  custom: { cols: 29, rows: 29, pitchMm: 5 },
  mode: 'fit',
  multiCols: 2,
  multiRows: 2,
  margin: 0,
  fitMode: 'contain',
  freeWidth: 29,
  freeHeight: 29,
  lockAspect: false,
};

describe('board resolve', () => {
  it('resolves preset and custom boards', () => {
    expect(resolveBoard(base, [B29, B52]).id).toBe('5mm-29');
    const custom = resolveBoard(
      { ...base, presetId: 'custom', custom: { cols: 40, rows: 30, pitchMm: 2.6 } },
      [B29],
    );
    expect(custom.cols).toBe(40);
    expect(custom.rows).toBe(30);
    expect(custom.pitchMm).toBe(2.6);
    expect(custom.category).toBe('2.6mm');
    expect(custom.id).toBe('custom');
  });

  it('clamps margin and computes usable area', () => {
    expect(getUsableSize(B29, 2)).toEqual({ width: 25, height: 25, margin: 2 });
    expect(getUsableSize(B29, 99).width).toBeGreaterThanOrEqual(1);
    expect(getUsableSize({ ...B29, cols: 4, rows: 4 }, 3)).toEqual({
      width: 2,
      height: 2,
      margin: 1,
    });
  });
});

describe('fit mode target', () => {
  it('fits a 4:3 image into 29×29 → 29×22', () => {
    const t = getGenerationTarget(B29, base, 400, 300, 0);
    expect(t.width).toBe(29);
    expect(t.height).toBe(22);
    expect(t.imageMode).toBe('fill');
  });

  it('fits a 4:3 image with 2-cell margin → 25×19', () => {
    const t = getGenerationTarget(B29, { ...base, margin: 2 }, 400, 300, 0);
    expect(t.width).toBe(25);
    expect(t.height).toBe(19);
    expect(t.margin).toBe(2);
  });

  it('covers the usable area for cover/stretch', () => {
    expect(getGenerationTarget(B29, { ...base, fitMode: 'cover' }, 400, 300, 0)).toMatchObject({
      width: 29,
      height: 29,
      imageMode: 'cover',
    });
    expect(getGenerationTarget(B29, { ...base, fitMode: 'stretch' }, 400, 300, 0)).toMatchObject({
      width: 29,
      height: 29,
      imageMode: 'stretch',
    });
  });

  it('swaps aspect on 90° rotation', () => {
    const t = getGenerationTarget(B29, base, 400, 300, 90);
    expect(t.width).toBe(22);
    expect(t.height).toBe(29);
    expect(effectiveAspect(400, 300, 90)).toBeCloseTo(0.75, 5);
  });

  it('handles tiny source images', () => {
    const t = getGenerationTarget(B29, base, 3, 2, 0);
    expect(t.width).toBe(29);
    expect(t.height).toBe(19);
  });
});

describe('multi mode target', () => {
  it('creates N×M board canvas', () => {
    const t = getGenerationTarget(B29, { ...base, mode: 'multi', multiCols: 2, multiRows: 3 }, 400, 300, 0);
    expect(t.width).toBe(58);
    expect(t.height).toBe(87);
    expect(t.imageMode).toBe('contain');
    const t2 = getGenerationTarget(B29, { ...base, mode: 'multi', fitMode: 'cover' }, 400, 300, 0);
    expect(t2.imageMode).toBe('cover');
  });
});

describe('free mode target', () => {
  it('uses custom width/height', () => {
    const t = getGenerationTarget(B29, { ...base, mode: 'free', freeWidth: 40, freeHeight: 30 }, 400, 300, 0);
    expect(t).toMatchObject({ width: 40, height: 30, imageMode: 'contain' });
  });

  it('locks aspect and fills target', () => {
    const t = getGenerationTarget(
      B29,
      { ...base, mode: 'free', freeWidth: 60, freeHeight: 10, lockAspect: true },
      600,
      400,
      0,
    );
    expect(t.width).toBe(60);
    expect(t.height).toBe(40);
    expect(t.imageMode).toBe('fill');
  });

  it('clamps extreme dimensions', () => {
    const t = getGenerationTarget(
      B29,
      { ...base, mode: 'free', freeWidth: 9999, freeHeight: -4, lockAspect: false },
      400,
      300,
      0,
    );
    expect(t.width).toBe(160);
    expect(t.height).toBe(1);
  });
});

describe('placement and tiles', () => {
  it('centers a fit pattern on one board', () => {
    const p = computePlacement(B29, base, 25, 19);
    expect(p).toMatchObject({
      workspaceWidth: 29,
      workspaceHeight: 29,
      offsetX: 2,
      offsetY: 5,
      boardsAcross: 1,
      boardsDown: 1,
      boardCount: 1,
    });
    expect(p.patternWidthMm).toBe(125);
    expect(p.boardWidthMm).toBe(145);
    const tiles = getBoardTiles(p);
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toMatchObject({
      label: 'A1',
      x: 0,
      y: 0,
      width: 29,
      height: 29,
      patternX: 0,
      patternY: 0,
      patternWidth: 25,
      patternHeight: 19,
    });
  });

  it('uses margin offset for fit mode', () => {
    const p = computePlacement(B29, { ...base, margin: 2 }, 25, 19);
    expect(p.offsetX).toBe(2);
    expect(p.offsetY).toBe(5);
  });

  it('tiles a 2×2 multi-board pattern by board boundaries', () => {
    const p = computePlacement(B29, { ...base, mode: 'multi', multiCols: 2, multiRows: 2 }, 58, 58);
    expect(p).toMatchObject({
      workspaceWidth: 58,
      workspaceHeight: 58,
      boardsAcross: 2,
      boardsDown: 2,
      boardCount: 4,
      boardWidthMm: 145,
      workspaceWidthMm: 290,
    });
    const tiles = getBoardTiles(p);
    expect(tiles.map((t) => t.label)).toEqual(['A1', 'B1', 'A2', 'B2']);
    expect(tiles[1]).toMatchObject({ x: 29, y: 0, width: 29, height: 29 });
    expect(tiles[2]).toMatchObject({ x: 0, y: 29 });
  });

  it('handles free mode that overflows boards', () => {
    const cfg: BoardConfig = { ...base, mode: 'free', freeWidth: 40, freeHeight: 40 };
    const p = computePlacement(B29, cfg, 40, 40);
    expect(p).toMatchObject({
      boardsAcross: 2,
      boardsDown: 2,
      boardCount: 4,
      workspaceWidth: 58,
      workspaceHeight: 58,
      offsetX: 0,
      offsetY: 0,
    });
    expect(p.workspaceWidthMm).toBe(290);
    const tiles = getBoardTiles(p);
    expect(tiles[1]).toMatchObject({
      label: 'B1',
      x: 29,
      width: 29,
      patternX: 29,
      patternWidth: 11,
    });
    expect(tiles[3]).toMatchObject({
      label: 'B2',
      y: 29,
      patternX: 29,
      patternY: 29,
      patternWidth: 11,
      patternHeight: 11,
    });
  });

  it('uses 2.6mm pitch for MARD board sizing', () => {
    const p = computePlacement(B52, { ...base, presetId: '2.6-52' }, 52, 52);
    expect(p.boardWidthMm).toBeCloseTo(135.2, 5);
    expect(p.patternWidthMm).toBeCloseTo(135.2, 5);
    const tiles = getBoardTiles(p);
    expect(tiles).toHaveLength(1);
  });

  it('labels columns beyond Z', () => {
    expect(boardLabel(0, 0)).toBe('A1');
    expect(boardLabel(25, 0)).toBe('Z1');
    expect(boardLabel(26, 2)).toBe('AA3');
  });
});
