// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BLOCKS_SVG_OPTIONS,
  DEFAULT_SVG_OPTIONS,
  describeSvg,
  normalizeSvgOptions,
  renderPatternSvg,
} from '../src/lib/export/svg';
import { getPatternStats } from '../src/lib/pattern';
import {
  DEMO_PATTERN,
  MOCK_COLORS,
  MOCK_PALETTE,
  ctx52,
  ctxFit29,
  ctxMulti2,
  makeCtx,
  patternFromRows,
} from './export-fixtures';

const BLOCKS = { ...DEFAULT_BLOCKS_SVG_OPTIONS };

function countMatches(text: string, re: RegExp): number {
  return (text.match(re) ?? []).length;
}

describe('SVG blocks（纯色块）', () => {
  it('viewBox/width/height 以 mm 标注；按色号分组；每格矩形；总数一致', () => {
    const ctx = ctxFit29();
    const stats = getPatternStats(ctx.pattern, ctx.palette);
    const svg = renderPatternSvg(ctx, BLOCKS);

    expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('viewBox="0 0 125 95"');
    expect(svg).toContain('width="125mm"');
    expect(svg).toContain('height="95mm"');
    expect(svg).toContain('data-kind="blocks"');
    expect(svg).toContain('data-pitch-mm="5"');
    expect(svg).toContain('data-cols="25"');
    expect(svg).toContain('data-rows="19"');
    expect(svg).toContain('data-beads="475"');

    /* 色号分组 */
    expect(countMatches(svg, /<g id="color-/g)).toBe(stats.colorCount);
    for (const u of stats.usedColors) {
      const id = `color-${u.color.code.replace(/[^A-Za-z0-9_-]/g, '_')}`;
      expect(svg).toContain(`<g id="${id}" data-code="${u.color.code}"`);
      expect(svg).toContain(`data-count="${u.count}"`);
    }
    const dataCounts = [...svg.matchAll(/data-count="(\d+)"/g)].map((m) => Number(m[1]));
    expect(dataCounts.reduce((s, n) => s + n, 0)).toBe(stats.totalBeads);
    expect(dataCounts.reduce((s, n) => s + n, 0)).toBe(475);

    /* 每格一个矩形（blocks 无背景、无空单元格、无文字） */
    expect(countMatches(svg, /<rect /g)).toBe(475);
    expect(svg).not.toContain('<text');
    expect(svg).not.toContain('id="coordinates"');
    expect(svg).not.toContain('id="cell-codes"');
    expect(svg).not.toContain('empty-cells');
    expect(svg).not.toContain('background');
  });

  it('空单元格不绘制；加网格/板线仍不产生文字', () => {
    const pattern = patternFromRows(['y.b', '...']);
    const ctx = makeCtx({ pattern });
    const svg = renderPatternSvg(ctx, {
      kind: 'blocks',
      showCodes: true,
      showCoordinates: true,
      showGrid: true,
      showBoardLines: true,
    });
    expect(svg).toContain('viewBox="0 0 15 10"');
    expect(countMatches(svg, /<rect /g)).toBe(2);
    expect(svg).toContain('data-code="A1"');
    expect(svg).toContain('data-code="C5"');
    expect(svg).not.toContain('<text');
    expect(svg).not.toContain('empty-cells');
    expect(svg).not.toContain('id="coordinates"');
    expect(svg).not.toContain('id="cell-codes"');
    expect(svg).toContain('id="grid"');
  });

  it('板界线：多板图案在板边界处绘制（29 格 × 5mm = 145mm）', () => {
    const ctx = ctxMulti2();
    const svg = renderPatternSvg(ctx, { ...BLOCKS, showBoardLines: true });
    expect(svg).toContain('id="board-lines"');
    expect(svg).toContain('M145 0V290');
    expect(svg).toContain('M0 145H290');
    expect(svg).toContain('viewBox="0 0 290 290"');
    expect(svg).toContain('width="290mm"');
  });

  it('2.6mm × 52 板：mm 尺寸精确（135.2mm）', () => {
    const ctx = ctx52();
    const svg = renderPatternSvg(ctx, BLOCKS);
    expect(svg).toContain('viewBox="0 0 135.2 135.2"');
    expect(svg).toContain('width="135.2mm"');
    expect(svg).toContain('data-pitch-mm="2.6"');
    expect(countMatches(svg, /<rect /g)).toBe(52 * 52);
  });
});

describe('SVG annotated（带标题/坐标/色号）', () => {
  it('包含标题、坐标、色号、浅底空格与网格；viewBox 含坐标带', () => {
    const pattern = patternFromRows(['.y.b', '.r..', '...j']);
    const ctx = makeCtx({ pattern, title: '标注测试' });
    const svg = renderPatternSvg(ctx, { ...DEFAULT_SVG_OPTIONS });
    expect(svg).toContain('id="background"');
    expect(svg).toContain('id="heading"');
    expect(svg).toContain('标注测试');
    expect(svg).toContain('id="empty-cells"');
    expect(svg).toContain('id="coordinates"');
    expect(svg).toContain('id="cell-codes"');
    expect(svg).toContain('id="grid"');
    expect(svg).toContain('id="pattern-border"');
    const vb = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    expect(vb).not.toBeNull();
    expect(Number(vb![1])).toBeGreaterThanOrEqual(20); // 4 格 × 5mm = 20mm
    expect(Number(vb![2])).toBeGreaterThan(15); // 3 格 × 5mm + 标题/坐标带
    expect(svg).toContain('width="' + vb![1] + 'mm"');
    expect(svg).toContain('height="' + vb![2] + 'mm"');
    /* 坐标：4 列 3 行 → 仅边缘（1 与 4；1 与 3），每 5 格规则在 5 格以上才出现 */
    for (const n of [1, 3, 4]) expect(svg).toMatch(new RegExp(`>${n}</text>`));
    const coordBlock = svg.slice(svg.indexOf('id="coordinates"'), svg.indexOf('</g>', svg.indexOf('id="coordinates"')));
    expect(coordBlock).toMatch(/>1<\/text>/);
    expect(coordBlock).toMatch(/>4<\/text>/);
    expect(coordBlock).not.toMatch(/>2<\/text>/);
    /* 色号文字 */
    expect(svg).toMatch(/>A1<\/text>/);
    expect(svg).toMatch(/>F5<\/text>/);
    expect(svg).toMatch(/>B5<\/text>/);
    /* 空单元格浅底 rect 数量 = 12 - 4 = 8 */
    const emptyBlock = svg.slice(svg.indexOf('id="empty-cells"'), svg.indexOf('</g>', svg.indexOf('id="empty-cells"')));
    expect(countMatches(emptyBlock, /<rect /g)).toBe(8);
  });

  it('25×19 fit：图案内无板界，不生成 board-lines 分组；有标题与色号', () => {
    const ctx = ctxFit29({ title: '落日山丘' });
    const svg = renderPatternSvg(ctx, { ...DEFAULT_SVG_OPTIONS });
    expect(svg).not.toContain('id="board-lines"');
    expect(svg).toContain('id="cell-codes"');
    expect(svg).toContain('落日山丘');
    expect(svg).toContain('id="coordinates"');
    /* 统计与说明 */
    expect(svg).toContain('data-beads="475"');
    expect(svg).toContain('475 颗');
    expect(svg).toContain('行/列从 1 起');
  });

  it('多板 annotated：板界线内部绘制（145mm 处）', () => {
    const ctx = ctxMulti2();
    const svg = renderPatternSvg(ctx, { ...DEFAULT_SVG_OPTIONS });
    expect(svg).toContain('id="board-lines"');
    expect(svg).toContain('M145 0V290');
    expect(svg).toContain('M0 145H290');
  });

  it('showCodes=false / showCoordinates=false 时省略文字与坐标带', () => {
    const ctx = ctxFit29();
    const svg = renderPatternSvg(ctx, {
      ...DEFAULT_SVG_OPTIONS,
      showCodes: false,
      showCoordinates: false,
      showGrid: false,
      showBoardLines: false,
    });
    expect(svg).not.toContain('id="cell-codes"');
    expect(svg).not.toContain('id="coordinates"');
    expect(svg).not.toContain('id="grid"');
    expect(svg).not.toContain('id="board-lines"');
    /* 坐标带为 0 时 viewBox 宽 = 图案宽 + 右侧小留白 */
    const vb = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)!;
    expect(Number(vb[1])).toBeLessThan(140);
    expect(Number(vb[2])).toBeLessThan(125);
  });
});

describe('SVG XML 转义与组 id 安全化', () => {
  it('标题/色号/名称含 XML 特殊字符时正确转义，且不产生原始标签', () => {
    const palette = {
      ...MOCK_PALETTE,
      colors: [
        ...MOCK_COLORS,
        {
          code: 'A&B',
          name: '加号<色>&"引号"',
          hex: '#112233',
          rgb: [17, 34, 51] as [number, number, number],
          group: 'X',
        },
      ],
    };
    const pattern = patternFromRows(['ya.']);
    pattern.cells = ['A&B', 'A1', null];
    const ctx = makeCtx({ pattern, palette, title: '落日 <script>&"x"</script>' });
    const annotated = renderPatternSvg(ctx, { ...DEFAULT_SVG_OPTIONS });
    expect(annotated).not.toContain('<script>');
    expect(annotated).toContain('&lt;script&gt;');
    expect(annotated).toContain('data-title="落日 &lt;script&gt;&amp;&quot;x&quot;&lt;/script&gt;"');
    expect(annotated).toContain('data-code="A&amp;B"');
    expect(annotated).toContain('data-name="加号&lt;色&gt;&amp;&quot;引号&quot;"');
    expect(annotated).toMatch(/>A&amp;B<\/text>/);
    /* 组 id 不含 &，安全化 */
    expect(annotated).toContain('<g id="color-A_B"');
    expect(annotated).not.toContain('id="color-A&B"');
  });

  it('组 id 冲突时自动加后缀，data-code 仍保留原始色号', () => {
    const palette = {
      ...MOCK_PALETTE,
      colors: [
        ...MOCK_COLORS,
        { code: 'A+B', name: '加号色', hex: '#112233', rgb: [17, 34, 51] as [number, number, number], group: 'X' },
        { code: 'A_B', name: '下划线色', hex: '#445566', rgb: [68, 85, 102] as [number, number, number], group: 'X' },
      ],
    };
    const cells: (string | null)[] = ['A+B', 'A_B', 'A+B', 'A_B'];
    const pattern = { width: 4, height: 1, paletteId: palette.id, cells };
    const ctx = makeCtx({ pattern, palette });
    const svg = renderPatternSvg(ctx, { ...BLOCKS });
    /* 色号自然序下 A_B 先于 A+B 出现，因此 A_B 拿到基础 id，A+B 拿到 -2 后缀 */
    expect(svg).toContain('<g id="color-A_B" data-code="A_B"');
    expect(svg).toContain('<g id="color-A_B-2" data-code="A+B"');
    expect(svg).toMatch(/data-code="A_B"[^>]*data-count="2"/);
    expect(svg).toMatch(/data-code="A\+B"[^>]*data-count="2"/);
    /* id 唯一 */
    const ids = [...svg.matchAll(/<g id="(color-[^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('SVG 选项与工具', () => {
  it('normalizeSvgOptions 默认值：annotated 全开；blocks 默认无文字/无坐标', () => {
    expect(normalizeSvgOptions(undefined)).toEqual(DEFAULT_SVG_OPTIONS);
    expect(normalizeSvgOptions({ kind: 'blocks' })).toEqual(DEFAULT_BLOCKS_SVG_OPTIONS);
    expect(DEFAULT_SVG_OPTIONS).toMatchObject({
      kind: 'annotated',
      showCodes: true,
      showCoordinates: true,
      showGrid: true,
      showBoardLines: true,
    });
  });

  it('describeSvg 返回 mm 尺寸、色组数与豆数', () => {
    const ctx = ctxFit29();
    const info = describeSvg(ctx, { ...BLOCKS });
    expect(info).toMatchObject({
      kind: 'blocks',
      cols: 25,
      rows: 19,
      pitchMm: 5,
      widthMm: 125,
      heightMm: 95,
      groups: getPatternStats(DEMO_PATTERN, MOCK_PALETTE).colorCount,
      beads: 475,
    });
  });
});
