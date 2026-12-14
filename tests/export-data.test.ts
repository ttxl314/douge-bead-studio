// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import {
  buildBomCsv,
  buildCoordsCsv,
  buildHardwareJson,
  coordsChecksum,
  exportFileNames,
  exportSlug,
  stringifyHardwareJson,
} from '../src/lib/export/data';
import { buildBomData } from '../src/lib/export/common';
import { fnv1aHex } from '../src/lib/export/common';
import { patternHash } from '../src/lib/pattern';
import {
  DEMO_PATTERN,
  EMPTY_PATTERN,
  MOCK_COLORS,
  MOCK_PALETTE,
  ctx52,
  ctxFit29,
  ctxFree40,
  ctxMulti2,
  makeCtx,
  patternFromRows,
} from './export-fixtures';

const BOM = '\uFEFF';

/** 独立实现的 FNV-1a-32（UTF-8）用于校验，不复用被测函数 */
function fnvReference(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

describe('文件名与 slug', () => {
  it('exportSlug：保留中文、去掉非法字符、合并空白、限制长度', () => {
    expect(exportSlug('落日山丘')).toBe('落日山丘');
    expect(exportSlug('我的猫咪 2026/新年 贺图！')).toBe('我的猫咪-2026-新年-贺图！');
    expect(exportSlug('落日山丘 · 2026 新年拼豆贺图')).toBe('落日山丘-2026-新年拼豆贺图');
    expect(exportSlug('四板拼接 · 2×2')).toBe('四板拼接-2×2');
    expect(exportSlug('  a\\b:c*d?e"f<g>h|i  ')).toBe('a-b-c-d-e-f-g-h-i');
    expect(exportSlug('')).toBe('douge');
    expect(exportSlug('   ')).toBe('douge');
    expect(exportSlug('///')).toBe('douge');
    expect(exportSlug('a\nb\tc')).toBe('a-b-c');
    const long = exportSlug('春'.repeat(80));
    expect(long.length).toBeLessThanOrEqual(48);
    expect(long.startsWith('春')).toBe(true);
    expect(exportSlug('a'.repeat(60) + '-tail')).not.toMatch(/-$/);
  });

  it('所有下载文件名由 slug 派生', () => {
    const names = exportFileNames({ title: '落日山丘' });
    expect(names.slug).toBe('落日山丘');
    expect(names.patternPng).toBe('落日山丘-pattern.png');
    expect(names.blocksPng).toBe('落日山丘-blocks.png');
    expect(names.hardwarePng).toBe('落日山丘-hardware.png');
    expect(names.patternSvg).toBe('落日山丘-pattern.svg');
    expect(names.blocksSvg).toBe('落日山丘-blocks.svg');
    expect(names.printPdf).toBe('落日山丘-print.pdf');
    expect(names.hardwareZip).toBe('落日山丘-hardware.zip');
    expect(names.bomCsv).toBe('落日山丘-bom.csv');
    expect(names.coordsCsv).toBe('落日山丘-coords.csv');
    expect(names.hardwareJson).toBe('落日山丘-hardware.json');
    expect(names.bleBin).toBe('落日山丘-ble.bin');
    expect(names.bleManifest).toBe('落日山丘-ble-manifest.json');
  });
});

describe('BOM CSV', () => {
  it('无备料记录：5 列、UTF-8 BOM、CRLF、按用量降序', () => {
    const ctx = ctxFit29();
    const csv = buildBomCsv(ctx);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    const stats = buildBomData(ctx);
    expect(lines[0]).toBe('色号,名称,HEX,颗数,占比');
    expect(lines.length).toBe(stats.rows.length + 1);
    expect(lines[1].startsWith(`${stats.rows[0].code},`)).toBe(true);
    expect(lines[1]).toContain(String(stats.rows[0].count));
    const counts = lines.slice(1).map((l) => Number(l.split(',')[3]));
    expect([...counts].sort((a, b) => b - a)).toEqual(counts);
    expect(csv).not.toContain('已有');
    expect(csv).not.toContain('还差');
  });

  it('有备料记录：追加 已有/还差；已有超过需求按需求封顶；未记录视为 0', () => {
    const owned = { A1: 10, C5: 500, H7: 5 };
    const ctx = ctxFit29({ owned });
    const data = buildBomData(ctx);
    const csv = buildBomCsv(ctx);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines[0]).toBe('色号,名称,HEX,颗数,占比,已有,还差');
    expect(lines.length).toBe(data.rows.length + 1);
    for (const row of data.rows) {
      const line = lines.find((l) => l.startsWith(`${row.code},`))!;
      const cols = line.split(',');
      expect(cols.length).toBe(7);
      expect(Number(cols[4]?.replace('%', ''))).toBeCloseTo(row.share * 100, 1);
      expect(Number(cols[5])).toBe(row.owned);
      expect(Number(cols[6])).toBe(row.remaining);
      expect(Number(cols[5])).toBeLessThanOrEqual(row.count);
      expect(Number(cols[6])).toBe(row.count - Number(cols[5]));
    }
    // A1 已有 10（需求 30）→ 还差 20；C5 已有 500 超过需求 → 按需求封顶；H7 已有 5
    const a1 = data.rows.find((r) => r.code === 'A1')!;
    const c5 = data.rows.find((r) => r.code === 'C5')!;
    const h7 = data.rows.find((r) => r.code === 'H7')!;
    expect(a1.owned).toBe(10);
    expect(a1.remaining).toBe(a1.count - 10);
    expect(c5.owned).toBe(c5.count);
    expect(c5.remaining).toBe(0);
    expect(h7.owned).toBe(5);
    // 未记录的色号视为已有 0
    const unlisted = data.rows.find((r) => !(r.code in owned))!;
    expect(unlisted.owned).toBe(0);
    expect(unlisted.remaining).toBe(unlisted.count);
    // 总结：已有合计 = Σ min(已有, 需求)；还差合计 = Σ max(0, 需求-已有)
    expect(data.summary.hasOwned).toBe(true);
    expect(data.summary.ownedTotal).toBeLessThanOrEqual(data.summary.totalBeads);
    expect(data.summary.remainingTotal).toBe(
      data.summary.totalBeads - (data.summary.ownedTotal ?? 0),
    );
    expect(data.summary.missingColorCount).toBe(
      data.rows.filter((r) => (r.remaining ?? 0) > 0).length,
    );
  });

  it('名称含逗号/引号时正确转义', () => {
    const palette = {
      ...MOCK_PALETTE,
      colors: MOCK_COLORS.map((cl) =>
        cl.code === 'A1' ? { ...cl, name: '奶油,黄"特"' } : cl,
      ),
    };
    const pattern = patternFromRows(['ya.']); // A1, A2, 空
    const ctx = makeCtx({ pattern, palette, title: '转义测试' });
    const csv = buildBomCsv(ctx);
    expect(csv).toContain('"奶油,黄""特"""');
    const lines = csv.slice(1).trimEnd().split('\r\n');
    // 带引号的字段不应导致列数错乱：简单解析一次
    const row = lines.find((l) => l.startsWith('A1,'))!;
    expect(row).toContain('"奶油,黄""特"""');
    expect(row.split('"').length % 2).toBe(1);
  });

  it('空图纸：只有表头', () => {
    const ctx = makeCtx({ pattern: EMPTY_PATTERN });
    const csv = buildBomCsv(ctx);
    expect(csv).toBe(`${BOM}色号,名称,HEX,颗数,占比\r\n`);
  });
});

describe('坐标 CSV', () => {
  it('行优先、空单元格不输出、板号/板内坐标/毫米坐标正确', () => {
    const pattern = patternFromRows(['..y..', '.br..', '.....']);
    const ctx = makeCtx({ pattern, title: '空格测试' });
    expect(ctx.placement.offsetX).toBe(12);
    expect(ctx.placement.offsetY).toBe(13);
    const csv = buildCoordsCsv(ctx);
    expect(csv.startsWith(BOM)).toBe(true);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines[0]).toBe('序号,行,列,板号,板内行,板内列,X_mm,Y_mm,色号,名称,HEX,R,G,B');
    expect(lines.length).toBe(4);
    // (r0,c2)=A1 → 工作区 (14,13) → 板 A1；板内 行 14 列 15
    expect(lines[1]).toBe('1,1,3,A1,14,15,12.50,2.50,A1,奶油黄,#FAF5CD,250,245,205');
    // (r1,c1)=C5 → 工作区 (13,14) → 板内 行 15 列 14
    expect(lines[2]).toBe('2,2,2,A1,15,14,7.50,7.50,C5,天蓝,#6EC5E9,110,197,233');
    // (r1,c2)=F5
    expect(lines[3]).toBe('3,2,3,A1,15,15,12.50,7.50,F5,朱红,#E30328,227,3,40');
  });

  it('多板：跨板单元格映射到 B1/B2，行列号连续（工作区坐标）', () => {
    const ctx = ctxMulti2();
    const csv = buildCoordsCsv(ctx);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines.length).toBe(58 * 58 + 1);
    // 第 30 列（pattern c=29）属于 B1 的第 1 列
    const row30 = lines[30].split(',');
    expect(row30[0]).toBe('30');
    expect(row30[1]).toBe('1');
    expect(row30[2]).toBe('30');
    expect(row30[3]).toBe('B1');
    expect(row30[4]).toBe('1');
    expect(row30[5]).toBe('1');
    expect(row30[6]).toBe('147.50');
    expect(row30[7]).toBe('2.50');
    // 第 30 行第 1 列（序号 = 29*58 + 1 = 1683）属于 A2
    const rowA2 = lines[29 * 58 + 1].split(',');
    expect(rowA2[3]).toBe('A2');
    expect(rowA2[4]).toBe('1');
    expect(rowA2[5]).toBe('1');
    expect(rowA2[6]).toBe('2.50');
    expect(rowA2[7]).toBe('147.50');
    // 第 30 行第 30 列（序号 = 29*58 + 30）属于 B2
    const rowB2 = lines[29 * 58 + 30].split(',');
    expect(rowB2[3]).toBe('B2');
    expect(rowB2[4]).toBe('1');
    expect(rowB2[5]).toBe('1');
  });

  it('free 40×40 溢出：第 30 行第 30 列为 B2 板内 (1,1)，X_mm 按 pattern 坐标', () => {
    const ctx = ctxFree40();
    expect(ctx.placement.workspaceWidth).toBe(58);
    const csv = buildCoordsCsv(ctx);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines.length).toBe(40 * 40 + 1);
    const seq = 30 * 40 + 30; // 第 30 行第 30 列（1 起）→ 0 起 index 29*40+29=1189 → 序号 1190
    expect(seq).toBe(1230);
    const row = lines[1190].split(',');
    expect(row[0]).toBe('1190');
    expect(row[1]).toBe('30');
    expect(row[2]).toBe('30');
    expect(row[3]).toBe('B2');
    expect(row[4]).toBe('1');
    expect(row[5]).toBe('1');
    expect(row[6]).toBe('147.50'); // (29 + 0.5) * 5
    expect(row[7]).toBe('147.50');
  });

  it('空图纸：只有表头', () => {
    const ctx = makeCtx({ pattern: EMPTY_PATTERN });
    expect(buildCoordsCsv(ctx)).toBe(
      `${BOM}序号,行,列,板号,板内行,板内列,X_mm,Y_mm,色号,名称,HEX,R,G,B\r\n`,
    );
  });
});

describe('硬件 JSON', () => {
  it('结构完整、校验和可独立复算、坐标同时映射 pattern/workspace/board', () => {
    const ctx = ctxFit29({ owned: { A1: 100, C5: 500 } });
    const json = buildHardwareJson(ctx);
    expect(json.schema).toBe('douge-hardware');
    expect(json.version).toBe(1);
    expect(json.title).toBe('落日山丘');
    expect(json.generatedAt).toBe('2026-12-14T10:00:00.000Z');
    expect(json.source).toEqual({ name: 'sunset.png', hasImage: true, imageEmbedded: false });
    expect(json.pattern).toMatchObject({ width: 25, height: 19, paletteId: 'mock-mard' });
    expect(json.pattern.hash).toBe(patternHash(ctx.pattern));
    expect(json.checksum.algorithm).toBe('FNV-1a-32');
    expect(json.checksum.pattern).toBe(patternHash(ctx.pattern));
    expect(json.checksum.pattern).toBe(json.pattern.hash);

    expect(json.placement).toMatchObject({
      mode: 'fit',
      offsetX: 2,
      offsetY: 5,
      workspaceWidth: 29,
      workspaceHeight: 29,
      boardsAcross: 1,
      boardsDown: 1,
      boardCount: 1,
      patternWidthMm: 125,
      patternHeightMm: 95,
      workspaceWidthMm: 145,
      workspaceHeightMm: 145,
      boardWidthMm: 145,
      boardHeightMm: 145,
    });
    expect(json.board).toMatchObject({
      id: '5mm-29',
      pitchMm: 5,
      cols: 29,
      rows: 29,
      widthMm: 145,
      heightMm: 145,
    });
    expect(json.workspace).toMatchObject({
      width: 29,
      height: 29,
      offsetX: 2,
      offsetY: 5,
      boardCols: 29,
      boardRows: 29,
      patternColFrom: 3,
      patternColTo: 27,
      patternRowFrom: 6,
      patternRowTo: 24,
    });
    expect(json.palette.id).toBe('mock-mard');

    expect(json.coords).toHaveLength(475);
    expect(json.coords[0]).toMatchObject({
      index: 0,
      row: 1,
      col: 1,
      board: 'A1',
      boardRow: 6,
      boardCol: 3,
      workspaceRow: 6,
      workspaceCol: 3,
      workspaceX: 2,
      workspaceY: 5,
      xMm: 2.5,
      yMm: 2.5,
      workspaceXMm: 12.5,
      workspaceYMm: 27.5,
      boardXMm: 12.5,
      boardYMm: 27.5,
      code: 'C5',
      name: '天蓝',
      hex: '#6EC5E9',
      rgb: [110, 197, 233],
    });
    expect(json.coords[474].index).toBe(474);
    expect(json.coords[474]).toMatchObject({ row: 19, col: 25, workspaceRow: 24, workspaceCol: 27 });

    /* 独立复算 coords 校验和 */
    const expectedCoordsHash = fnvReference(
      json.coords.map((c) => `${c.row},${c.col},${c.code}`).join('\n'),
    );
    expect(json.checksum.coords).toBe(expectedCoordsHash);
    expect(json.checksum.coords).toBe(coordsChecksum(json.coords));

    /* 颜色 / BOM */
    expect(json.colors.reduce((s, c) => s + c.count, 0)).toBe(475);
    expect(json.bom).toMatchObject({
      totalBeads: 475,
      emptyCells: 0,
      colorCount: json.colors.length,
      hasOwned: true,
    });
    expect(json.bom.ownedTotal).toBe(475 - (json.bom.remainingTotal ?? 0));
    expect(json.coordinateSystem.origin).toBe('top-left');
    expect(json.coordinateSystem.rowCol).toBe('1-based');
    expect(json.coordinateSystem.workspaceXY).toBe('0-based');

    /* JSON 可序列化 / 可反序列化 */
    const roundTripped = JSON.parse(JSON.stringify(json));
    expect(roundTripped.checksum.coords).toBe(expectedCoordsHash);
    expect(stringifyHardwareJson(ctx).endsWith('\n')).toBe(true);
    expect(JSON.parse(stringifyHardwareJson(ctx)).coords).toHaveLength(475);
  });

  it('无备料记录时 owned/remaining 为 null；空图纸 coords 为空、校验和为空串哈希', () => {
    const ctx = ctxFit29();
    const json = buildHardwareJson(ctx);
    expect(json.bom.hasOwned).toBe(false);
    expect(json.bom.ownedTotal).toBeNull();
    expect(json.bom.remainingTotal).toBeNull();
    expect(json.colors.every((c) => c.owned === null && c.remaining === null)).toBe(true);

    const empty = buildHardwareJson(makeCtx({ pattern: EMPTY_PATTERN }));
    expect(empty.coords).toEqual([]);
    expect(empty.bom.totalBeads).toBe(0);
    expect(empty.checksum.coords).toBe(fnvReference(''));
    expect(fnv1aHex('')).toBe(fnvReference(''));
    expect(empty.colors).toEqual([]);
    expect(empty.source.hasImage).toBe(false);
  });

  it('free 40×40 溢出：第 30 行第 30 列映射到 B2 板内 (1,1)', () => {
    const json = buildHardwareJson(ctxFree40());
    expect(json.placement).toMatchObject({
      mode: 'free',
      workspaceWidth: 58,
      workspaceHeight: 58,
      boardsAcross: 2,
      boardsDown: 2,
      boardCount: 4,
    });
    const coord = json.coords.find((c) => c.row === 30 && c.col === 30)!;
    expect(coord).toMatchObject({
      index: 29 * 40 + 29,
      board: 'B2',
      boardRow: 1,
      boardCol: 1,
      workspaceRow: 30,
      workspaceCol: 30,
      workspaceX: 29,
      workspaceY: 29,
      xMm: 147.5,
      yMm: 147.5,
      workspaceXMm: 147.5,
      workspaceYMm: 147.5,
      boardXMm: 2.5,
      boardYMm: 2.5,
    });
    // 第 30 列第 1 行 → B1 板内 (1,1)
    const b1 = json.coords.find((c) => c.row === 1 && c.col === 30)!;
    expect(b1).toMatchObject({
      board: 'B1',
      boardRow: 1,
      boardCol: 1,
      workspaceX: 29,
      workspaceY: 0,
      boardXMm: 2.5,
      boardYMm: 2.5,
    });
  });

  it('52 板 2.6mm：物理尺寸与毫米坐标保留 2 位小数', () => {
    const json = buildHardwareJson(ctx52());
    expect(json.board.widthMm).toBeCloseTo(135.2, 5);
    expect(json.placement.patternWidthMm).toBeCloseTo(135.2, 5);
    expect(json.colors.reduce((s, c) => s + c.count, 0)).toBe(2704);
    const first = json.coords[0];
    expect(first.xMm).toBe(1.3);
    expect(first.yMm).toBe(1.3);
    const last = json.coords[json.coords.length - 1];
    expect(last.row).toBe(52);
    expect(last.col).toBe(52);
    expect(last.xMm).toBe(133.9);
    expect(last.yMm).toBe(133.9);
  });
});
