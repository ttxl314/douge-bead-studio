// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { DEFAULT_PALETTE_ID, PALETTES } from '../src/data/palettes';
import { BOARDS, DEFAULT_BOARD_ID } from '../src/data/boards';
import { ATTRIBUTIONS, DATA_SOURCES_TEXT } from '../src/data/attribution';
import { getDefaultEnabledCodes, recommendedBoardForPalette } from '../src/lib/palette';
import { computePlacement, getGenerationTarget, resolveBoard } from '../src/lib/layout';
import type { BoardConfig, BoardPreset, Palette, PaletteColor } from '../src/types';

/* ------------------------------------------------------------------ 测试基线（口径锁定） */

const HEX_RE = /^#[0-9A-F]{6}$/;

/** 12 套色卡的最终计数基线：total / matchable / special / transparent / unidentified */
const EXPECTED = [
  { id: 'mard-221', total: 221, matchable: 221, special: 0, transparent: 0, unidentified: 0 },
  { id: 'mard-291', total: 291, matchable: 221, special: 70, transparent: 1, unidentified: 0 },
  { id: 'coco-291', total: 291, matchable: 231, special: 60, transparent: 0, unidentified: 0 },
  { id: 'manman-278', total: 278, matchable: 221, special: 57, transparent: 0, unidentified: 0 },
  { id: 'panpan-289', total: 289, matchable: 221, special: 64, transparent: 0, unidentified: 4 },
  { id: 'mixiaowo-290', total: 290, matchable: 221, special: 65, transparent: 0, unidentified: 4 },
  { id: 'artkal-c-197', total: 197, matchable: 174, special: 14, transparent: 9, unidentified: 0 },
  { id: 'artkal-m-221', total: 221, matchable: 220, special: 0, transparent: 1, unidentified: 0 },
  { id: 'artkal-418', total: 418, matchable: 394, special: 14, transparent: 10, unidentified: 0 },
  { id: 'artkal-s-199', total: 199, matchable: 173, special: 20, transparent: 6, unidentified: 0 },
  { id: 'perler', total: 103, matchable: 102, special: 1, transparent: 0, unidentified: 0 },
  { id: 'hama', total: 92, matchable: 65, special: 17, transparent: 10, unidentified: 0 },
] as const;

const EXPECTED_TOTALS = {
  palettes: 12,
  colors: 2890,
  matchable: 2464,
  special: 382,
  transparent: 37,
  unidentified: 8,
  // MARD 291 的 T1 同时是 special 与 transparent，因此 special + transparent + unidentified 比“非常规色”多 1
  bothSpecialAndTransparent: 1,
};

const DOMESTIC_MARD_EQUIV = ['coco-291', 'manman-278', 'panpan-289', 'mixiaowo-290'] as const;

const BOARD_URLS = [
  'https://makebead.com/zh-Hans/perler-bead-pegboard/',
  'https://mypindou.com/zh-tw/guides/baseboard/',
  'https://pindouai.app/blog/pegboard-size-and-bead-count-guide',
];

/** 板型基线：id / cols / rows / pitchMm / 期望钉位区宽高（mm） */
const EXPECTED_BOARDS = [
  { id: '5mm-14', cols: 14, rows: 14, pitch: 5, widthMm: 70, heightMm: 70, pins: 196 },
  { id: '5mm-29', cols: 29, rows: 29, pitch: 5, widthMm: 145, heightMm: 145, pins: 841 },
  { id: '5mm-49x69', cols: 49, rows: 69, pitch: 5, widthMm: 245, heightMm: 345, pins: 3381 },
  { id: '2.6-28', cols: 28, rows: 28, pitch: 2.6, widthMm: 72.8, heightMm: 72.8, pins: 784 },
  { id: '2.6-50', cols: 50, rows: 50, pitch: 2.6, widthMm: 130, heightMm: 130, pins: 2500 },
  { id: '2.6-52', cols: 52, rows: 52, pitch: 2.6, widthMm: 135.2, heightMm: 135.2, pins: 2704 },
  { id: '2.6-57', cols: 57, rows: 57, pitch: 2.6, widthMm: 148.2, heightMm: 148.2, pins: 3249 },
  { id: '2.6-78', cols: 78, rows: 78, pitch: 2.6, widthMm: 202.8, heightMm: 202.8, pins: 6084 },
  { id: '2.6-104', cols: 104, rows: 104, pitch: 2.6, widthMm: 270.4, heightMm: 270.4, pins: 10816 },
  { id: '10mm-12', cols: 12, rows: 12, pitch: 10, widthMm: 120, heightMm: 120, pins: 144 },
] as const;

/* ------------------------------------------------------------------ 辅助函数 */

function getPalette(id: string): Palette {
  const p = PALETTES.find((x) => x.id === id);
  if (!p) throw new Error(`缺少色卡 ${id}`);
  return p;
}

function colorOf(p: Palette, code: string): PaletteColor {
  const c = p.colors.find((x) => x.code === code);
  if (!c) throw new Error(`${p.id} 缺少色号 ${code}`);
  return c;
}

function rgbFromHex(hex: string): [number, number, number] {
  const h = hex.slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function codesOf(p: Palette, predicate: (c: PaletteColor) => boolean | undefined): string[] {
  return p.colors.filter((c) => Boolean(predicate(c))).map((c) => c.code);
}

function hexToCodes(p: Palette): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const c of p.colors) {
    const list = map.get(c.hex);
    if (list) list.push(c.code);
    else map.set(c.hex, [c.code]);
  }
  return map;
}

function makeBoardConfig(presetId: string): BoardConfig {
  return {
    presetId,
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
}

function getBoard(id: string): BoardPreset {
  const b = BOARDS.find((x) => x.id === id);
  if (!b) throw new Error(`缺少板型 ${id}`);
  return b;
}

/* ------------------------------------------------------------------ 1. 整体结构 / 元数据 */

describe('色卡库：结构与元数据', () => {
  it('12 套色卡、顺序与默认色卡符合约定', () => {
    expect(PALETTES).toHaveLength(12);
    expect(PALETTES.map((p) => p.id)).toEqual(EXPECTED.map((e) => e.id));
    expect(new Set(PALETTES.map((p) => p.id)).size).toBe(12);
    expect(DEFAULT_PALETTE_ID).toBe('mard-221');
    expect(PALETTES[0].id).toBe(DEFAULT_PALETTE_ID);
    expect(PALETTES.find((p) => p.id === DEFAULT_PALETTE_ID)).toBeTruthy();
  });

  it('每套色卡的 total / matchable / special / transparent / unidentified 与基线一致', () => {
    for (const exp of EXPECTED) {
      const p = getPalette(exp.id);
      expect(p.colors.length, `${exp.id} colors.length`).toBe(exp.total);
      expect(p.count, `${exp.id} count`).toBe(exp.total);
      expect(p.matchableCount, `${exp.id} matchableCount`).toBe(exp.matchable);
      expect(codesOf(p, (c) => c.special).length, `${exp.id} special`).toBe(exp.special);
      expect(codesOf(p, (c) => c.transparent).length, `${exp.id} transparent`).toBe(exp.transparent);
      expect(codesOf(p, (c) => c.unidentified).length, `${exp.id} unidentified`).toBe(exp.unidentified);
      // matchableCount 必须等于公式值
      expect(p.matchableCount).toBe(p.colors.filter((c) => !c.special && !c.transparent && !c.unidentified).length);
      expect(p.count).toBe(p.colors.length);
    }
  });

  it('全库合计与基线一致，且每套可配色数合理', () => {
    const totals = {
      palettes: PALETTES.length,
      colors: PALETTES.reduce((n, p) => n + p.colors.length, 0),
      matchable: PALETTES.reduce((n, p) => n + p.matchableCount, 0),
      special: PALETTES.reduce((n, p) => n + p.colors.filter((c) => c.special).length, 0),
      transparent: PALETTES.reduce((n, p) => n + p.colors.filter((c) => c.transparent).length, 0),
      unidentified: PALETTES.reduce((n, p) => n + p.colors.filter((c) => c.unidentified).length, 0),
      bothSpecialAndTransparent: PALETTES.reduce(
        (n, p) => n + p.colors.filter((c) => c.special && c.transparent).length,
        0,
      ),
    };
    expect(totals).toEqual(EXPECTED_TOTALS);
    for (const p of PALETTES) {
      expect(p.matchableCount, `${p.id} matchable`).toBeGreaterThanOrEqual(60);
      expect(p.matchableCount).toBeLessThanOrEqual(p.count);
      // 常规色（非 special/transparent/unidentified）必须全部可配色
      expect(p.matchableCount).toBe(p.count - p.colors.filter((c) => c.special || c.transparent || c.unidentified).length);
    }
  });

  it('每套色卡元数据字段完整、来源与许可非空', () => {
    for (const p of PALETTES) {
      for (const key of [
        'brand',
        'name',
        'shortName',
        'beadSize',
        'beadSizeNote',
        'tier',
        'description',
        'sourceLabel',
        'sourceUrl',
        'license',
      ] as const) {
        expect(typeof p[key], `${p.id}.${key}`).toBe('string');
        expect((p[key] as string).trim().length, `${p.id}.${key} 非空`).toBeGreaterThan(0);
      }
      expect(p.sourceUrl, `${p.id} sourceUrl`).toMatch(/^https:\/\//);
      expect(p.license).toMatch(/MIT|CC BY 4\.0|参考站/);
    }
  });

  it('豆径口径：MARD 双口径，国内 2.6mm，Artkal C/M 2.6mm、S 5mm，Perler/Hama 5mm', () => {
    for (const id of ['mard-221', 'mard-291']) {
      const p = getPalette(id);
      expect(p.beadSize).toBe('2.6mm / 5mm');
      expect(p.beadSizeNote).toBe('国内主流；2.6mm 与 5mm 均有同色号产品，以实际商品豆径为准');
      expect(p.description).toContain('以实际商品豆径为准');
    }
    for (const id of ['coco-291', 'manman-278', 'panpan-289', 'mixiaowo-290']) {
      const p = getPalette(id);
      expect(p.beadSize, `${id} beadSize`).toBe('2.6mm');
      expect(p.beadSizeNote).toContain('2.6mm');
      expect(p.description).toContain('5mm 板型');
    }
    expect(getPalette('artkal-c-197').beadSize).toBe('2.6mm');
    expect(getPalette('artkal-m-221').beadSize).toBe('2.6mm');
    expect(getPalette('artkal-418').beadSize).toBe('2.6mm');
    for (const id of ['artkal-s-199', 'perler', 'hama']) {
      expect(getPalette(id).beadSize, `${id} beadSize`).toBe('5mm');
    }
  });

  it('recommendedBoardForPalette：MARD 双口径不强行推荐板；其余按豆径推荐存在的板型', () => {
    // MARD 同时写 2.6mm 与 5mm，helper 返回 null（不强行推荐）
    for (const id of ['mard-221', 'mard-291']) {
      expect(recommendedBoardForPalette(getPalette(id), BOARDS), id).toBeNull();
    }
    for (const id of ['coco-291', 'manman-278', 'panpan-289', 'mixiaowo-290', 'artkal-c-197', 'artkal-m-221', 'artkal-418']) {
      const b = recommendedBoardForPalette(getPalette(id), BOARDS);
      expect(b?.id, `${id} 推荐板`).toBe('2.6-52');
      expect(BOARDS.some((x) => x.id === b?.id)).toBe(true);
    }
    for (const id of ['artkal-s-199', 'perler', 'hama']) {
      const b = recommendedBoardForPalette(getPalette(id), BOARDS);
      expect(b?.id, `${id} 推荐板`).toBe('5mm-29');
      expect(BOARDS.some((x) => x.id === b?.id)).toBe(true);
    }
    // 推荐函数内部实际验算：默认启用码数 = matchableCount
    for (const p of PALETTES) {
      const enabled = getDefaultEnabledCodes(p);
      expect(enabled.length, `${p.id} enabled`).toBe(p.matchableCount);
      const enabledSet = new Set(enabled);
      for (const c of p.colors) {
        expect(enabledSet.has(c.code), `${p.id}/${c.code} enabled`).toBe(!c.special && !c.transparent && !c.unidentified);
      }
    }
  });
});

/* ------------------------------------------------------------------ 2. 颜色条目完整性 */

describe('色卡库：颜色条目完整性', () => {
  it('色号唯一、HEX 合法、RGB 与 HEX 一致、字段齐全且 flag 为 boolean', () => {
    for (const p of PALETTES) {
      const seen = new Set<string>();
      for (const c of p.colors) {
        const label = `${p.id}/${c.code}`;
        expect(c.code.trim().length, `${label} code`).toBeGreaterThan(0);
        expect(seen.has(c.code), `${label} 色号重复`).toBe(false);
        seen.add(c.code);
        expect(c.hex, `${label} hex`).toMatch(HEX_RE);
        expect(c.hex, `${label} hex 大写`).toBe(c.hex.toUpperCase());
        expect(Array.isArray(c.rgb), `${label} rgb`).toBe(true);
        expect(c.rgb).toHaveLength(3);
        expect(c.rgb, `${label} rgb 与 hex`).toEqual(rgbFromHex(c.hex));
        for (const v of c.rgb) {
          expect(Number.isInteger(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(255);
        }
        expect(c.name.trim().length, `${label} name`).toBeGreaterThan(0);
        expect(c.group.trim().length, `${label} group`).toBeGreaterThan(0);
        expect(typeof c.special, `${label} special`).toBe('boolean');
        expect(typeof c.transparent, `${label} transparent`).toBe('boolean');
        expect(typeof c.unidentified, `${label} unidentified`).toBe('boolean');
        if (c.unidentified) {
          expect(c.originalCode, `${label} originalCode`).toBe('-');
          expect(c.name, `${label} name=code`).toBe(c.code);
        } else {
          expect(c.originalCode, `${label} 非 unidentified 不应有 originalCode`).toBeUndefined();
        }
      }
      expect(seen.size, `${p.id} 色号唯一`).toBe(p.colors.length);
    }
  });

  it('名称规则：MARD 补英文描述名；COCO/漫漫/盼盼/咪小窝/Artkal C/M 用 code；海外色卡用英文名', () => {
    // MARD：同 code 的 MakeBead 英文名（非 code）
    const m221 = getPalette('mard-221');
    const m291 = getPalette('mard-291');
    expect(colorOf(m221, 'A1').name).toBe('Light Amber');
    expect(colorOf(m291, 'P1').name).toBe('Pale Pink');
    expect(colorOf(m291, 'T1').name).toBe('White');
    expect(codesOf(m221, (c) => c.name !== c.code).length).toBeGreaterThan(200);
    expect(codesOf(m291, (c) => c.name !== c.code).length).toBeGreaterThan(280);

    // 国内非 MARD：name = code
    for (const id of ['coco-291', 'manman-278', 'panpan-289', 'mixiaowo-290', 'artkal-c-197', 'artkal-m-221', 'artkal-418']) {
      const p = getPalette(id);
      expect(codesOf(p, (c) => c.name !== c.code), `${id} name=code`).toEqual([]);
    }

    // 海外色卡：保留英文名
    const perler = getPalette('perler');
    expect(colorOf(perler, 'P01').name).toBe('White');
    expect(colorOf(perler, 'C08').name).toBe("Robin's Egg"); // 含单引号，验证 TS 字符串转义
    expect(colorOf(perler, 'N01').name).toBe('Neon Blue');
    const hama = getPalette('hama');
    expect(colorOf(hama, 'H55').name).toBe('Green (Glow in the Dark)');
    expect(colorOf(hama, 'H64').name).toBe('Pearl');
    expect(colorOf(hama, 'H77').name).toBe('Cloudy White');
    const artkalS = getPalette('artkal-s-199');
    expect(colorOf(artkalS, 'S01').name).toBe('White');
    expect(colorOf(artkalS, 'S63').name).toBe('Metallic Gold');
    expect(colorOf(artkalS, 'ST1').name).toBe('Transparent');
    expect(codesOf(artkalS, (c) => c.name === c.code)).toEqual([]);
  });

  it('Perler 保留零售 SKU；其他色卡不写 sku', () => {
    const perler = getPalette('perler');
    expect(perler.colors.every((c) => typeof c.sku === 'string' && /^80-\d+$/.test(c.sku))).toBe(true);
    expect(colorOf(perler, 'P01').sku).toBe('80-19001');
    expect(colorOf(perler, 'N01').sku).toBe('80-15089');
    for (const p of PALETTES) {
      if (p.id === 'perler') continue;
      expect(codesOf(p, (c) => c.sku !== undefined), `${p.id} sku`).toEqual([]);
    }
  });

  it('重复 HEX：保留全部条目，仅色号唯一；按唯一 HEX 数核对', () => {
    const uniqueHex = Object.fromEntries(PALETTES.map((p) => [p.id, new Set(p.colors.map((c) => c.hex)).size]));
    expect(uniqueHex).toMatchObject({
      'mard-221': 221,
      'mard-291': 291,
      'coco-291': 289, // 291 条 - 2 条重复（#FFFFFF、#FFFDF7）
      'manman-278': 277, // 278 条 - 1 条重复（#D093BC）
      'panpan-289': 289,
      'mixiaowo-290': 290,
      'artkal-c-197': 197,
      'artkal-m-221': 220, // 221 条 - 1 条重复（MH1/MH2 #FFFFFF）
      'artkal-418': 415, // 418 条 - 3 条重复（#FFFFFF 三条、#000000 两条）
      'artkal-s-199': 199,
      perler: 103,
      hama: 92,
    });

    // COCO：2 组重复 HEX（保留条目）
    const coco = getPalette('coco-291');
    expect(coco.count).toBe(291);
    expect(coco.colors.filter((c) => c.hex === '#FFFFFF').map((c) => c.code)).toEqual(['A01', 'L14']);
    expect(coco.colors.filter((c) => c.hex === '#FFFDF7').map((c) => c.code)).toEqual(['A03', 'A11']);
    expect(colorOf(coco, 'A01').hex).toBe(colorOf(coco, 'L14').hex);

    // 漫漫：1 组重复 HEX（保留条目）
    const manman = getPalette('manman-278');
    expect(manman.count).toBe(278);
    expect(manman.colors.filter((c) => c.hex === '#D093BC').map((c) => c.code)).toEqual(['S8', 'S9']);

    // Artkal M221 / 418：透明占位色与常规色重复
    const artkalM = getPalette('artkal-m-221');
    expect(artkalM.colors.filter((c) => c.hex === '#FFFFFF').map((c) => c.code)).toEqual(['MH1', 'MH2']);
    const a418 = getPalette('artkal-418');
    expect(a418.colors.filter((c) => c.hex === '#FFFFFF').map((c) => c.code)).toEqual(['C01', 'MH1', 'MH2']);
    expect(a418.colors.filter((c) => c.hex === '#000000').map((c) => c.code)).toEqual(['C02', 'MH7']);
  });

  it('排序：按分组与色号自然排序，常用色卡顺序稳定', () => {
    const m221 = getPalette('mard-221');
    expect(m221.colors[0].code).toBe('A1');
    expect(m221.colors[m221.colors.length - 1].code).toBe('M15');

    // MARD 291：A–H、M 之后按 P → Q → R → T → Y → ZG 排列
    const m291 = getPalette('mard-291');
    expect(m291.colors[0].code).toBe('A1');
    expect(m291.colors[m291.colors.length - 1].code).toBe('ZG8');
    const idx291 = (code: string) => m291.colors.findIndex((c) => c.code === code);
    expect(idx291('M15')).toBeLessThan(idx291('P1'));
    expect(idx291('P23')).toBeLessThan(idx291('Q1'));
    expect(idx291('Q5')).toBeLessThan(idx291('R1'));
    expect(idx291('R28')).toBeLessThan(idx291('T1'));
    expect(idx291('T1')).toBeLessThan(idx291('Y1'));
    expect(idx291('Y5')).toBeLessThan(idx291('ZG1'));

    const coco = getPalette('coco-291');
    expect(coco.colors[0].code).toBe('A01');
    expect(coco.colors[coco.colors.length - 1].code).toBe('Z24');

    // 盼盼 / 咪小窝：数字色号升序在前；咪小窝再接 ZG1–8；UNKNOWN-01~04 最后
    const panpan = getPalette('panpan-289');
    expect(panpan.colors.slice(0, 5).map((c) => c.code)).toEqual(['1', '2', '3', '4', '5']);
    expect(panpan.colors.slice(-4).map((c) => c.code)).toEqual(['UNKNOWN-01', 'UNKNOWN-02', 'UNKNOWN-03', 'UNKNOWN-04']);
    const mixiaowo = getPalette('mixiaowo-290');
    expect(mixiaowo.colors.slice(0, 5).map((c) => c.code)).toEqual(['1', '2', '3', '4', '5']);
    expect(mixiaowo.colors.slice(-12).map((c) => c.code)).toEqual([
      'ZG1', 'ZG2', 'ZG3', 'ZG4', 'ZG5', 'ZG6', 'ZG7', 'ZG8',
      'UNKNOWN-01', 'UNKNOWN-02', 'UNKNOWN-03', 'UNKNOWN-04',
    ]);

    const artkalS = getPalette('artkal-s-199');
    expect(artkalS.colors[0].code).toBe('S01');
    expect(artkalS.colors[artkalS.colors.length - 1].code).toBe('ST6');
    const perler = getPalette('perler');
    expect(perler.colors[0].code).toBe('P01');
    expect(perler.colors[perler.colors.length - 1].code).toBe('N01');
    const hama = getPalette('hama');
    expect(hama.colors[0].code).toBe('H01');
    expect(hama.colors[hama.colors.length - 1].code).toBe('H119');
  });
});

/* ------------------------------------------------------------------ 3. MARD 221 / 291 */

describe('MARD 221 / 291：同 lineage、子集关系与特殊系列', () => {
  const m221 = getPalette('mard-221');
  const m291 = getPalette('mard-291');

  it('MARD 221 ⊂ MARD 291（code 与 HEX 逐色一致），291 多出的 70 色全部 special', () => {
    expect(m221.count).toBe(221);
    expect(m291.count).toBe(291);
    const m291ByCode = new Map(m291.colors.map((c) => [c.code, c]));
    for (const c of m221.colors) {
      const x = m291ByCode.get(c.code);
      expect(x, `MARD 291 缺少 ${c.code}`).toBeTruthy();
      expect(x!.hex, `MARD 221/${c.code} 与 291 HEX 不一致`).toBe(c.hex);
      expect(x!.group).toBe(c.group);
      expect(x!.special).toBe(false);
    }
    const extra = m291.colors.filter((c) => !m221.colors.some((x) => x.code === c.code));
    expect(extra).toHaveLength(70);
    expect(extra.every((c) => c.special)).toBe(true);
    // 291 的 221 个标准色 = MARD 221
    const base291 = m291.colors.filter((c) => !c.special);
    expect(base291.map((c) => c.code)).toEqual(m221.colors.map((c) => c.code));
  });

  it('MARD 221 全部 221 色可配色（无 special/transparent/unidentified）', () => {
    expect(m221.matchableCount).toBe(221);
    expect(codesOf(m221, (c) => c.special || c.transparent || c.unidentified)).toEqual([]);
  });

  it('MARD 291：P/Q/R/T/Y/ZG 70 色全部 special；其中仅 T1 同时 transparent', () => {
    const specialGroups = new Set(['P', 'Q', 'R', 'T', 'Y', 'ZG']);
    for (const c of m291.colors) {
      expect(c.special, `${c.code} special`).toBe(specialGroups.has(c.group));
      expect(c.transparent, `${c.code} transparent`).toBe(c.code === 'T1');
    }
    const special = m291.colors.filter((c) => c.special);
    expect(special).toHaveLength(70);
    const byGroup = special.reduce<Record<string, number>>((acc, c) => {
      acc[c.group] = (acc[c.group] ?? 0) + 1;
      return acc;
    }, {});
    expect(byGroup).toEqual({ P: 23, Q: 5, R: 28, T: 1, Y: 5, ZG: 8 });
    expect(m291.matchableCount).toBe(221);

    // 抽查：T1 双标记；R（果冻）只标 special；P/Q/Y/ZG 不透明
    expect(colorOf(m291, 'T1')).toMatchObject({ special: true, transparent: true, group: 'T' });
    expect(colorOf(m291, 'R1').special).toBe(true);
    expect(colorOf(m291, 'R1').transparent).toBe(false);
    expect(colorOf(m291, 'P1').special).toBe(true);
    expect(colorOf(m291, 'Q3').special).toBe(true);
    expect(colorOf(m291, 'Y1').special).toBe(true);
    expect(colorOf(m291, 'ZG1').special).toBe(true);
    // 标准色不得受影响
    expect(colorOf(m291, 'A1').special).toBe(false);
    expect(colorOf(m291, 'H2').special).toBe(false);
  });

  it('MARD 221 采用 mard-221-github（不混用 alfonse-doudou 版 HEX）', () => {
    // github 版取值（与 MARD 291 一致）
    expect(colorOf(m221, 'A1').hex).toBe('#FAF5CD');
    expect(colorOf(m221, 'A4').hex).toBe('#F7EC5C');
    expect(colorOf(m221, 'A5').hex).toBe('#FFE44B');
    expect(colorOf(m221, 'A8').hex).toBe('#F9E045');
    expect(colorOf(m221, 'H1').hex).toBe('#FBFBFB');
    expect(colorOf(m221, 'H2').hex).toBe('#FFFFFF');
    // 对照版 alfonse-doudou 在同一色号上不同（例如 A5 #F0D83A、H1 #FFFFFF、H2 #FBFBFB）
    expect(colorOf(m221, 'A5').hex).not.toBe('#F0D83A');
    expect(colorOf(m221, 'H1').hex).not.toBe('#FFFFFF');
    expect(colorOf(m221, 'H2').hex).not.toBe('#FBFBFB');
    // 与 MARD 291 同 code 完全一致
    for (const code of ['A5', 'H1', 'H2', 'M14']) {
      expect(colorOf(m221, code).hex).toBe(colorOf(m291, code).hex);
    }
  });
});

/* ------------------------------------------------------------------ 4. 国内色卡：按 HEX 等价推断特殊色 */

describe('国内色卡：按与 MARD 291 特殊系列 HEX 等价推断 special', () => {
  const m291 = getPalette('mard-291');
  const m221 = getPalette('mard-221');
  const mardSpecialHex = new Set(m291.colors.filter((c) => c.special).map((c) => c.hex));
  const mardBaseHex = new Set(m221.colors.map((c) => c.hex));

  it('MARD 291 特殊系列共 70 个唯一 HEX（作为等价推断基准）', () => {
    expect(mardSpecialHex.size).toBe(70);
    // 与 221 标准色 HEX 不相交
    expect([...mardSpecialHex].filter((h) => mardBaseHex.has(h))).toEqual([]);
  });

  it('漫漫 278：57 色 special（P/S/T/Y/N/L），其余 221 色全部可配色', () => {
    const p = getPalette('manman-278');
    expect(p.matchableCount).toBe(221);
    expect(codesOf(p, (c) => c.special)).toHaveLength(57);
    const special = p.colors.filter((c) => c.special);
    expect(special.every((c) => mardSpecialHex.has(c.hex))).toBe(true);
    // 等价是双向的：凡 HEX 落在 MARD 特殊系列的都标 special
    expect(p.colors.filter((c) => mardSpecialHex.has(c.hex)).every((c) => c.special)).toBe(true);
    const byGroup = special.reduce<Record<string, number>>((acc, c) => {
      acc[c.group] = (acc[c.group] ?? 0) + 1;
      return acc;
    }, {});
    expect(byGroup).toEqual({ P: 23, S: 15, T: 7, Y: 5, N: 4, L: 3 });
    // 常规色 221 中 212 色与 MARD 221 HEX 一致，9 色不同；特殊色 57 色全部与 MARD 特殊系列一致
    const normal = p.colors.filter((c) => !c.special && !c.transparent && !c.unidentified);
    expect(normal).toHaveLength(221);
    expect(normal.filter((c) => mardBaseHex.has(c.hex))).toHaveLength(212);
    // 抽查：S8/S9 重复 HEX 均 special；P1/Y1/T1 与 MARD 特殊系列同 HEX
    expect(colorOf(p, 'S8').special).toBe(true);
    expect(colorOf(p, 'S9').special).toBe(true);
    expect(colorOf(p, 'P1').hex).toBe(colorOf(m291, 'P1').hex);
    expect(colorOf(p, 'Y1').hex).toBe(colorOf(m291, 'Y1').hex);
    expect(colorOf(p, 'T1').hex).toBe(colorOf(m291, 'R1').hex);
    // Q/R 组不是 MARD 特殊系列 HEX，保持可配色
    expect(colorOf(p, 'Q1').special).toBe(false);
    expect(colorOf(p, 'R01').special).toBe(false);
  });

  it('盼盼 289：64 色 special、4 个 UNKNOWN unidentified，其余 221 色全部可配色', () => {
    const p = getPalette('panpan-289');
    expect(p.matchableCount).toBe(221);
    const special = p.colors.filter((c) => c.special);
    expect(special).toHaveLength(64);
    expect(special.every((c) => mardSpecialHex.has(c.hex))).toBe(true);
    expect(p.colors.filter((c) => mardSpecialHex.has(c.hex)).every((c) => c.special)).toBe(true);
    const normal = p.colors.filter((c) => !c.special && !c.transparent && !c.unidentified);
    expect(normal).toHaveLength(221);
    expect(normal.filter((c) => mardBaseHex.has(c.hex))).toHaveLength(201);

    const unknown = p.colors.filter((c) => c.unidentified);
    expect(unknown.map((c) => c.code)).toEqual(['UNKNOWN-01', 'UNKNOWN-02', 'UNKNOWN-03', 'UNKNOWN-04']);
    expect(unknown.every((c) => c.originalCode === '-' && c.name === c.code && !c.special && !c.transparent)).toBe(true);
    expect(unknown.every((c) => !mardSpecialHex.has(c.hex))).toBe(true);
    // 抽查：254–261（ZG 等价色）为 special；UNKNOWN 不参与配色
    for (const code of ['254', '255', '256', '257', '258', '259', '260', '261']) {
      expect(colorOf(p, code).special, `盼盼 ${code}`).toBe(true);
    }
    expect(p.colors.find((c) => c.code === 'UNKNOWN-01')).toMatchObject({
      special: false,
      transparent: false,
      unidentified: true,
    });
    // 特殊色之外没有透明色
    expect(codesOf(p, (c) => c.transparent)).toEqual([]);
  });

  it('咪小窝 290：65 色 special（含 ZG1–ZG8）、4 个 UNKNOWN unidentified，其余 221 色全部可配色', () => {
    const p = getPalette('mixiaowo-290');
    expect(p.matchableCount).toBe(221);
    const special = p.colors.filter((c) => c.special);
    expect(special).toHaveLength(65);
    expect(special.every((c) => mardSpecialHex.has(c.hex))).toBe(true);
    expect(p.colors.filter((c) => mardSpecialHex.has(c.hex)).every((c) => c.special)).toBe(true);
    const normal = p.colors.filter((c) => !c.special && !c.transparent && !c.unidentified);
    expect(normal).toHaveLength(221);
    expect(normal.filter((c) => mardBaseHex.has(c.hex))).toHaveLength(202);
    // ZG1–ZG8 与 MARD ZG 同 HEX，全部 special
    for (let i = 1; i <= 8; i++) {
      const code = `ZG${i}`;
      expect(colorOf(p, code).special, code).toBe(true);
      expect(colorOf(p, code).hex).toBe(colorOf(m291, code).hex);
    }
    const unknown = p.colors.filter((c) => c.unidentified);
    expect(unknown.map((c) => c.code)).toEqual(['UNKNOWN-01', 'UNKNOWN-02', 'UNKNOWN-03', 'UNKNOWN-04']);
    expect(unknown.every((c) => c.originalCode === '-' && c.name === c.code && !c.special)).toBe(true);
    expect(codesOf(p, (c) => c.transparent)).toEqual([]);
  });

  it('COCO 291：仅 60/291 色按 HEX 等价标 special（部分识别），其余 231 色可配色', () => {
    const coco = getPalette('coco-291');
    expect(coco.matchableCount).toBe(231);
    expect(coco.count).toBe(291);
    const special = coco.colors.filter((c) => c.special);
    expect(special).toHaveLength(60);
    // 特殊色 = 与 MARD 291 特殊系列 HEX 精确重合的 60 色
    expect(special.every((c) => mardSpecialHex.has(c.hex))).toBe(true);
    expect(coco.colors.filter((c) => mardSpecialHex.has(c.hex)).map((c) => c.code).sort()).toEqual(
      special.map((c) => c.code).sort(),
    );
    // 不在 MARD 特殊系列 HEX 中的 231 色均为可配色（包括 #FFFFFF 的 A01/L14、L/M/N/S/W 组中未重合的 L14/W1）
    expect(codesOf(coco, (c) => !c.special && !c.transparent && !c.unidentified)).toHaveLength(231);
    expect(colorOf(coco, 'A01').special).toBe(false);
    expect(colorOf(coco, 'L14').special).toBe(false);
    expect(colorOf(coco, 'W1').special).toBe(false);
    expect(colorOf(coco, 'GB1').special).toBe(false);
    // 特殊色分布：L 13 + M 23 + N 5 + S 15 + W 4 = 60（L14、W1 未重合，保持常规）
    const byGroup = special.reduce<Record<string, number>>((acc, c) => {
      acc[c.group] = (acc[c.group] ?? 0) + 1;
      return acc;
    }, {});
    expect(byGroup).toEqual({ L: 13, M: 23, N: 5, S: 15, W: 4 });
    // 明确“部分识别（60/291）”，且不宣称完整材质判定
    expect(coco.description).toContain('部分识别（60/291）');
    expect(coco.description).toContain('非 COCO 官方材质声明');
    expect(coco.description).not.toContain('同色异码');
    // 特殊色 HEX 等价抽查（仅颜色等价，不代表色号对应）
    expect(colorOf(coco, 'M01').hex).toBe(colorOf(m291, 'P1').hex);
    expect(colorOf(coco, 'N1').hex).toBe(colorOf(m291, 'Y1').hex);
    expect(colorOf(coco, 'S1').hex).toBe(colorOf(m291, 'R14').hex);
    expect(colorOf(coco, 'W3').hex).toBe(colorOf(m291, 'Q1').hex);
    expect(colorOf(coco, 'L1').hex).toBe(colorOf(m291, 'R1').hex);
  });

  it('COCO 与 MARD 是两套不同编号体系与不同色集：仅 61 个 HEX（62 对色号）重合、0 对同码', () => {
    const coco = getPalette('coco-291');
    const cocoByHex = hexToCodes(coco);
    const mardByHex = hexToCodes(m291);

    // 全部重合 HEX（不限于特殊系列）：61 个唯一 HEX，62 对色号
    const sharedHexes = [...cocoByHex.keys()].filter((h) => mardByHex.has(h));
    expect(sharedHexes).toHaveLength(61);
    const pairs: { hex: string; cocoCode: string; mardCode: string }[] = [];
    for (const hex of sharedHexes) {
      for (const cocoCode of cocoByHex.get(hex)!) {
        for (const mardCode of mardByHex.get(hex)!) pairs.push({ hex, cocoCode, mardCode });
      }
    }
    expect(pairs).toHaveLength(62);
    // 其中 60 对落在 MARD 291 特殊系列，另 2 对为 #FFFFFF ↔ MARD H2
    const specialPairs = pairs.filter((p) => mardSpecialHex.has(p.hex));
    expect(specialPairs).toHaveLength(60);
    expect(pairs.filter((p) => !mardSpecialHex.has(p.hex))).toEqual([
      { hex: '#FFFFFF', cocoCode: 'A01', mardCode: 'H2' },
      { hex: '#FFFFFF', cocoCode: 'L14', mardCode: 'H2' },
    ]);
    // 两套编号体系不同：重合色对没有同码
    expect(pairs.filter((p) => p.cocoCode === p.mardCode)).toEqual([]);

    // COCO 与 MARD 221 仅 2 色重合（均为 #FFFFFF），说明 COCO 是明显不同的色集
    const m221Hex = new Set(m221.colors.map((c) => c.hex));
    const overlap221 = coco.colors.filter((c) => m221Hex.has(c.hex));
    expect(overlap221.map((c) => c.code)).toEqual(['A01', 'L14']);
    expect(overlap221.every((c) => c.hex === '#FFFFFF')).toBe(true);
    expect(colorOf(m221, 'H2').hex).toBe('#FFFFFF');
    // 同编号不同色：COCO A01 与 MARD A1 不同色
    expect(colorOf(coco, 'A01').hex).not.toBe(colorOf(m221, 'A1').hex);
    // COCO 特殊色识别为部分识别：60 个特殊 + 231 个可配色 = 291
    expect(coco.colors.filter((c) => c.special).length + coco.matchableCount).toBe(coco.count);
  });
});

/* ------------------------------------------------------------------ 5. Artkal 系列 */

describe('Artkal 系列：C197 / M221 / 418 / S199', () => {
  it('Artkal C 197：CG/CP 14 色 special、CT 9 色 transparent，174 色可配色', () => {
    const p = getPalette('artkal-c-197');
    expect(p.tier).toBe('A');
    expect(p.matchableCount).toBe(174);
    expect(p.colors.filter((c) => c.special)).toHaveLength(14);
    expect(p.colors.filter((c) => c.transparent)).toHaveLength(9);
    for (const c of p.colors) {
      expect(c.special, `${c.code} special`).toBe(c.group === 'CG' || c.group === 'CP');
      expect(c.transparent, `${c.code} transparent`).toBe(c.group === 'CT');
    }
    const groups = p.colors.reduce<Record<string, number>>((acc, c) => {
      acc[c.group] = (acc[c.group] ?? 0) + 1;
      return acc;
    }, {});
    expect(groups).toEqual({ C: 157, CE: 17, CG: 7, CP: 7, CT: 9 });
    // 透明色：原始 #RRGGBBAA 的 alpha 被截断为 6 位 HEX，RGB 为三通道
    expect(colorOf(p, 'CT01')).toMatchObject({
      hex: '#C6C6D2',
      rgb: [198, 198, 210],
      special: false,
      transparent: true,
      group: 'CT',
    });
    expect(colorOf(p, 'CT01').hex).toMatch(HEX_RE);
    expect(codesOf(p, (c) => /^#/.test(c.hex) && c.hex.length !== 7)).toEqual([]);
    // CG/CP 特殊材质不透明
    expect(colorOf(p, 'CG01').special).toBe(true);
    expect(colorOf(p, 'CG01').transparent).toBe(false);
    expect(colorOf(p, 'CP01').special).toBe(true);
    expect(colorOf(p, 'CP01').transparent).toBe(false);
    // 常规 C/CE 可配色
    expect(colorOf(p, 'C01').special || colorOf(p, 'C01').transparent).toBe(false);
    expect(colorOf(p, 'CE01').special || colorOf(p, 'CE01').transparent).toBe(false);
  });

  it('Artkal M 221：MH1 透明；其余 220 色可配色；无 special', () => {
    const p = getPalette('artkal-m-221');
    expect(p.matchableCount).toBe(220);
    expect(codesOf(p, (c) => c.transparent)).toEqual(['MH1']);
    expect(codesOf(p, (c) => c.special)).toEqual([]);
    expect(colorOf(p, 'MH1')).toMatchObject({
      hex: '#FFFFFF',
      rgb: [255, 255, 255],
      group: 'MH',
      transparent: true,
      special: false,
    });
    // 分组与 MARD 221 的 A–H/M 一一对应
    const groups = p.colors.reduce<Record<string, number>>((acc, c) => {
      acc[c.group] = (acc[c.group] ?? 0) + 1;
      return acc;
    }, {});
    expect(groups).toEqual({ MA: 26, MB: 32, MC: 29, MD: 26, ME: 24, MF: 25, MG: 21, MH: 23, MM: 15 });
    expect(p.colors[0].code).toBe('MA1');
    expect(p.colors[p.colors.length - 1].code).toBe('MM15');
  });

  it('Artkal M221 与 MARD 221 色号结构对应（M + MARD 码），但 HEX 几乎完全不同（仅 1 色同 HEX）', () => {
    const m221 = getPalette('mard-221');
    const artkalM = getPalette('artkal-m-221');
    const artkalByCode = new Map(artkalM.colors.map((c) => [c.code, c]));
    let mapped = 0;
    const sameHex: string[] = [];
    for (const c of m221.colors) {
      const m = artkalByCode.get('M' + c.code);
      expect(m, `Artkal M 缺少 M${c.code}`).toBeTruthy();
      mapped++;
      if (m!.hex === c.hex) sameHex.push(`${c.code}↔${m!.code} ${c.hex}`);
    }
    expect(mapped).toBe(221);
    expect(sameHex).toEqual(['H2↔MH2 #FFFFFF']);
  });

  it('Artkal 418 = C197 ∪ M221：14 special + 10 transparent，394 色可配色', () => {
    const c197 = getPalette('artkal-c-197');
    const m221 = getPalette('artkal-m-221');
    const a418 = getPalette('artkal-418');
    expect(a418.count).toBe(418);
    expect(a418.count).toBe(c197.count + m221.count);
    expect(a418.matchableCount).toBe(394);
    expect(a418.colors.filter((c) => c.special)).toHaveLength(14);
    expect(a418.colors.filter((c) => c.transparent)).toHaveLength(10);

    const cMap = new Map(c197.colors.map((c) => [c.code, c]));
    const mMap = new Map(m221.colors.map((c) => [c.code, c]));
    const aMap = new Map(a418.colors.map((c) => [c.code, c]));
    // C/M 色号不相交，并集完整
    expect([...cMap.keys()].filter((k) => mMap.has(k))).toEqual([]);
    expect(a418.colors.every((c) => cMap.has(c.code) || mMap.has(c.code))).toBe(true);
    expect(a418.colors.every((c) => aMap.has(c.code))).toBe(true);
    // 同码 HEX 与来源一致
    for (const c of a418.colors) {
      const ref = cMap.get(c.code) ?? mMap.get(c.code)!;
      expect(c.hex, `${c.code} HEX`).toBe(ref.hex);
    }
    // special / transparent 集合 = C197 的 CG/CP/CT + MH1
    expect(codesOf(a418, (c) => c.special).sort()).toEqual(codesOf(c197, (c) => c.special).sort());
    expect(codesOf(a418, (c) => c.transparent).sort()).toEqual([...codesOf(c197, (c) => c.transparent), 'MH1'].sort());
    // 抽查：CT 透明组 + MH1；MH1 与 C01 同为 #FFFFFF 但一个透明一个不透明
    expect(colorOf(a418, 'CT05').transparent).toBe(true);
    expect(colorOf(a418, 'MH1').transparent).toBe(true);
    expect(colorOf(a418, 'C01').transparent).toBe(false);
    expect(colorOf(a418, 'C01').hex).toBe('#FFFFFF');
    // 排序：C 系列在前，M 系列在后；Z 组无
    expect(a418.colors[0].code).toBe('C01');
    expect(a418.colors[a418.colors.length - 1].code).toBe('MM15');
    expect(a418.colors.findIndex((c) => c.code === 'CT09')).toBeLessThan(a418.colors.findIndex((c) => c.code === 'MA1'));
  });

  it('Artkal S 199：SG/SL/SN/SP + S63 Metallic Gold 共 20 色 special；ST 6 色 transparent；173 色可配色', () => {
    const p = getPalette('artkal-s-199');
    expect(p.matchableCount).toBe(173);
    const specialCodes = codesOf(p, (c) => c.special).sort();
    const expectedSpecial = [
      'SG1', 'SG2', 'SG3',
      'SL1', 'SL2', 'SL3', 'SL4',
      'SN1', 'SN2', 'SN3', 'SN4',
      'SP1', 'SP2', 'SP3', 'SP4', 'SP5', 'SP6', 'SP7', 'SP8',
      'S63',
    ].sort();
    expect(specialCodes).toEqual(expectedSpecial);
    expect(codesOf(p, (c) => c.transparent)).toEqual(['ST1', 'ST2', 'ST3', 'ST4', 'ST5', 'ST6']);
    const groups = p.colors.reduce<Record<string, number>>((acc, c) => {
      acc[c.group] = (acc[c.group] ?? 0) + 1;
      return acc;
    }, {});
    expect(groups).toEqual({ S: 159, SE: 15, SG: 3, SL: 4, SN: 4, SP: 8, ST: 6 });
    // 不误伤：普通金属色名（S41 Copper / S42 Silver）与常规色保持可配色
    for (const code of ['S41', 'S42', 'S01', 'SE1', 'S159']) {
      expect(colorOf(p, code).special, code).toBe(false);
      expect(colorOf(p, code).transparent, code).toBe(false);
    }
    // ST 组名称含 Transparent，标 transparent 而非 special
    expect(colorOf(p, 'ST1')).toMatchObject({ special: false, transparent: true });
    // 透明色保留 6 位 HEX
    for (const c of p.colors.filter((x) => x.transparent)) expect(c.hex).toMatch(HEX_RE);
  });
});

/* ------------------------------------------------------------------ 6. Perler / Hama 海外色卡 */

describe('Perler 103 / Hama 92：名称关键词 + 显式色号的特殊色标记', () => {
  it('Perler 103：仅 N01 Neon Blue 为 special；无 transparent；102 色可配色', () => {
    const p = getPalette('perler');
    expect(p.count).toBe(103);
    expect(p.matchableCount).toBe(102);
    expect(codesOf(p, (c) => c.special)).toEqual(['N01']);
    expect(codesOf(p, (c) => c.transparent)).toEqual([]);
    expect(codesOf(p, (c) => c.unidentified)).toEqual([]);
    expect(colorOf(p, 'N01')).toMatchObject({ special: true, transparent: false, group: 'N' });
    // 常规色抽查：P01 White、P18 Black、C08 Robin's Egg（含撇号）
    expect(colorOf(p, 'P01').name).toBe('White');
    expect(colorOf(p, 'P18').name).toBe('Black');
    expect(colorOf(p, 'C08')).toMatchObject({ name: "Robin's Egg", special: false, transparent: false });
    // 分组 = 色号前缀：P / C / N
    expect(new Set(p.colors.map((c) => c.group))).toEqual(new Set(['P', 'C', 'N']));
    expect(p.colors.every((c) => c.code.startsWith(c.group))).toBe(true);
  });

  it('Hama 92：special 17 色、transparent 10 色，其余 65 色可配色', () => {
    const p = getPalette('hama');
    expect(p.count).toBe(92);
    expect(p.matchableCount).toBe(65);
    expect(codesOf(p, (c) => c.special).sort()).toEqual(
      [
        'H32', 'H34', 'H35', 'H36', 'H37', 'H38', // Neon 6
        'H39', 'H40', 'H41', 'H42', // Fluorescent 4
        'H55', 'H56', 'H57', // Glow in the Dark 3
        'H61', 'H62', 'H63', // Metallic: Gold / Silver / Bronze 3
        'H64', // Pearl 1
      ].sort(),
    );
    expect(codesOf(p, (c) => c.transparent).sort()).toEqual(
      [
        'H13', 'H14', 'H15', 'H16', // Transparent 4
        'H19', // Clear 1
        'H24', 'H25', 'H72', 'H73', 'H74', // Translucent 5
      ].sort(),
    );
    expect(codesOf(p, (c) => c.unidentified)).toEqual([]);
    // 抽查：透明/夜光/金属/珠光/霓虹/荧光
    expect(colorOf(p, 'H13')).toMatchObject({ name: 'Transparent Red', transparent: true, special: false });
    expect(colorOf(p, 'H19')).toMatchObject({ name: 'Clear', transparent: true, special: false });
    expect(colorOf(p, 'H24')).toMatchObject({ name: 'Translucent Purple', transparent: true, special: false });
    expect(colorOf(p, 'H55')).toMatchObject({ name: 'Green (Glow in the Dark)', special: true, transparent: false });
    expect(colorOf(p, 'H61')).toMatchObject({ name: 'Gold', special: true, transparent: false });
    expect(colorOf(p, 'H64')).toMatchObject({ name: 'Pearl', special: true, transparent: false });
    expect(colorOf(p, 'H32')).toMatchObject({ name: 'Neon Fuchsia', special: true, transparent: false });
    expect(colorOf(p, 'H39')).toMatchObject({ name: 'Fluorescent Yellow', special: true, transparent: false });
    // 不过度排除：Pastel / Cloudy / Matt 等普通色名保持可配色
    for (const code of ['H26', 'H43', 'H44', 'H45', 'H46', 'H47', 'H48', 'H77', 'H109']) {
      expect(colorOf(p, code).special, code).toBe(false);
      expect(colorOf(p, code).transparent, code).toBe(false);
    }
    expect(colorOf(p, 'H26').name).toBe('Matt Rose');
    expect(colorOf(p, 'H77').name).toBe('Cloudy White');
    expect(p.colors.every((c) => c.group === 'H' && c.code.startsWith('H'))).toBe(true);
  });
});

/* ------------------------------------------------------------------ 7. 拼豆板 */

describe('拼豆板：规格、命名与物理尺寸换算', () => {
  it('10 种板型齐全、顺序与 id 约定正确；默认板为 5mm-29', () => {
    expect(BOARDS).toHaveLength(10);
    expect(BOARDS.map((b) => b.id)).toEqual(EXPECTED_BOARDS.map((b) => b.id));
    expect(new Set(BOARDS.map((b) => b.id)).size).toBe(10);
    expect(DEFAULT_BOARD_ID).toBe('5mm-29');
    expect(getBoard(DEFAULT_BOARD_ID).popular).toBe(true);
    expect(BOARDS.filter((b) => b.popular).map((b) => b.id)).toEqual(['5mm-29', '2.6-52']);
  });

  it('每项含 name/shortName/category/pitchMm/beadDiameterMm/cols/rows/popular/description/sourceUrl', () => {
    for (const exp of EXPECTED_BOARDS) {
      const b = getBoard(exp.id);
      const cat = exp.pitch >= 8 ? '10mm' : exp.pitch >= 4 ? '5mm' : '2.6mm';
      expect(b.cols, `${b.id} cols`).toBe(exp.cols);
      expect(b.rows, `${b.id} rows`).toBe(exp.rows);
      expect(b.cols * b.rows, `${b.id} 钉数`).toBe(exp.pins);
      expect(b.pitchMm, `${b.id} pitchMm`).toBe(exp.pitch);
      expect(b.beadDiameterMm, `${b.id} beadDiameterMm`).toBe(exp.pitch);
      expect(b.category, `${b.id} category`).toBe(cat);
      // id 前缀与 category 约定：5mm-* / 2.6-* / 10mm-*
      expect(b.id.startsWith(cat === '2.6mm' ? '2.6-' : `${cat}-`), `${b.id} 前缀`).toBe(true);
      for (const key of ['name', 'shortName', 'description'] as const) {
        expect(b[key].trim().length, `${b.id}.${key}`).toBeGreaterThan(0);
      }
      expect(typeof b.popular, `${b.id} popular`).toBe('boolean');
      expect(b.sourceUrl, `${b.id} sourceUrl`).toMatch(/^https:\/\//);
      expect(BOARD_URLS, `${b.id} sourceUrl 属于参考站`).toContain(b.sourceUrl);
    }
  });

  it('物理尺寸 = 钉数 × 钉距（与 layout.ts 的 boardWidthMm 一致）', () => {
    for (const exp of EXPECTED_BOARDS) {
      const b = getBoard(exp.id);
      const cfg = makeBoardConfig(b.id);
      const placement = computePlacement(b, cfg, b.cols, b.rows);
      expect(placement.board.id).toBe(b.id);
      expect(placement.workspaceWidth).toBe(b.cols);
      expect(placement.workspaceHeight).toBe(b.rows);
      expect(placement.boardWidthMm, `${b.id} 宽 mm`).toBeCloseTo(exp.widthMm, 6);
      expect(placement.boardHeightMm, `${b.id} 高 mm`).toBeCloseTo(exp.heightMm, 6);
      expect(placement.patternWidthMm, `${b.id} 图宽 mm`).toBeCloseTo(exp.widthMm, 6);
      expect(placement.patternHeightMm, `${b.id} 图高 mm`).toBeCloseTo(exp.heightMm, 6);
      expect(placement.workspaceWidthMm).toBeCloseTo(exp.widthMm, 6);
      expect(placement.workspaceHeightMm).toBeCloseTo(exp.heightMm, 6);
      expect(placement.boardCount).toBe(1);
      expect(placement.offsetX).toBe(0);
      expect(placement.offsetY).toBe(0);
      // 直接按公式复核：cols/pitchMm 的乘积
      expect(b.cols * b.pitchMm).toBeCloseTo(exp.widthMm, 6);
      expect(b.rows * b.pitchMm).toBeCloseTo(exp.heightMm, 6);
    }
    // 题目示例：29×29 @5mm = 145mm；52×52 @2.6mm = 135.2mm
    expect(getBoard('5mm-29').cols * getBoard('5mm-29').pitchMm).toBe(145);
    expect(getBoard('2.6-52').cols * getBoard('2.6-52').pitchMm).toBeCloseTo(135.2, 10);
  });

  it('Perler 超大板 49×69：cols=49、rows=69（按来源 49×69），钉位区 245×345mm，描述写明横放 69×49', () => {
    const b = getBoard('5mm-49x69');
    expect(b.cols).toBe(49);
    expect(b.rows).toBe(69);
    expect(b.cols * b.pitchMm).toBe(245);
    expect(b.rows * b.pitchMm).toBe(345);
    expect(b.description).toContain('24.5 × 34.5 cm');
    expect(b.description).toContain('69×49');
    expect(b.description).toContain('不可拼接');
    expect(b.popular).toBe(false);
  });

  it('2.6-57 命名与说明、2.6-52 为 MARD 常见板', () => {
    const b57 = getBoard('2.6-57');
    expect(b57.name).toBe('2.6mm 大板 57×57（Hama / Artkal CB02 等）');
    expect(b57.description).toContain('Perler Mini 入门板实为 28×28');
    expect(b57.description).toContain('Hama');
    expect(b57.description).toContain('Artkal CB02');
    expect(b57.description).toContain('不能互拼');
    const b52 = getBoard('2.6-52');
    expect(b52.name).toContain('MARD 常见板');
    expect(b52.popular).toBe(true);
    expect(b52.description).toContain('135.2 mm');
    const b50 = getBoard('2.6-50');
    expect(b50.name).toContain('Artkal');
    expect(b50.description).toContain('不能互拼');
    expect(getBoard('2.6-28').description).toContain('Perler Mini');
    expect(getBoard('10mm-12').description).toContain('Hama Maxi');
    expect(getBoard('10mm-12').category).toBe('10mm');
  });

  it('板型与 layout.ts 协同：resolveBoard / getGenerationTarget / 多板拼接', () => {
    // 所有预设均可被 resolveBoard 命中
    for (const b of BOARDS) {
      expect(resolveBoard(makeBoardConfig(b.id), BOARDS).id).toBe(b.id);
    }
    // 未知名回退自定义板
    const custom = resolveBoard(makeBoardConfig('not-exist'), BOARDS);
    expect(custom.id).toBe('custom');
    expect(custom.cols).toBe(29);

    // 5mm-29 单板适配（contain）：目标格数不越界，比例保持
    const b29 = getBoard('5mm-29');
    const fit = getGenerationTarget(b29, makeBoardConfig('5mm-29'), 100, 50, 0);
    expect(fit.width).toBeLessThanOrEqual(29);
    expect(fit.height).toBeLessThanOrEqual(29);
    // 29×29 内 contain 100×50：scale = 29/100 → 29×14.5 → 浮点取整 29×14
    expect(fit.width).toBe(29);
    expect(fit.height).toBe(14);
    expect(fit.width / fit.height).toBeGreaterThan(1.8);
    expect(fit.usableWidth).toBe(29);
    expect(fit.usableHeight).toBe(29);
    expect(fit.margin).toBe(0);
    // 单板适配 + 留边 2：有效区 25×25
    const fitMargin = getGenerationTarget(b29, { ...makeBoardConfig('5mm-29'), margin: 2 }, 100, 50, 0);
    expect(fitMargin.usableWidth).toBe(25);
    expect(fitMargin.usableHeight).toBe(25);
    // 多板 2×2：58×58（29 × 2）
    const multi = getGenerationTarget(b29, { ...makeBoardConfig('5mm-29'), mode: 'multi' }, 100, 50, 0);
    expect(multi.width).toBe(58);
    expect(multi.height).toBe(58);
    const multiPlacement = computePlacement(b29, { ...makeBoardConfig('5mm-29'), mode: 'multi' }, 58, 58);
    expect(multiPlacement.boardsAcross).toBe(2);
    expect(multiPlacement.boardsDown).toBe(2);
    expect(multiPlacement.boardCount).toBe(4);
    expect(multiPlacement.workspaceWidthMm).toBe(290);
    expect(multiPlacement.workspaceHeightMm).toBe(290);
    // 自由尺寸：40×30
    const free = getGenerationTarget(b29, { ...makeBoardConfig('5mm-29'), mode: 'free', freeWidth: 40, freeHeight: 30 }, 100, 50, 0);
    expect(free.width).toBe(40);
    expect(free.height).toBe(30);
    // 2.6-52 单板适配：52 格 → 135.2mm
    const b52 = getBoard('2.6-52');
    const p52 = computePlacement(b52, makeBoardConfig('2.6-52'), 52, 52);
    expect(p52.workspaceWidthMm).toBeCloseTo(135.2, 6);
    expect(p52.boardWidthMm).toBeCloseTo(135.2, 6);
    // 5mm-49x69 放 70×50 图（free）：需要 2 块板（横向 2 块 49）
    const pBig = computePlacement(getBoard('5mm-49x69'), { ...makeBoardConfig('5mm-49x69'), mode: 'free', freeWidth: 70, freeHeight: 50 }, 70, 50);
    expect(pBig.boardsAcross).toBe(2);
    expect(pBig.boardsDown).toBe(1);
    expect(pBig.workspaceWidthMm).toBe(490);
    expect(pBig.workspaceHeightMm).toBe(345);
  });
});

/* ------------------------------------------------------------------ 8. 署名与许可 */

describe('数据来源、许可与署名', () => {
  it('ATTRIBUTIONS 覆盖必需来源与板型参考站，字段完整', () => {
    const urls = ATTRIBUTIONS.map((a) => a.url);
    expect(urls).toContain('https://github.com/HansBug/pindou-color-data');
    expect(urls).toContain('https://github.com/makebead/craft-color-codes');
    expect(urls).toContain('https://github.com/maxcleme/beadcolors');
    expect(urls).toContain('https://bitbead.pomodiary.com/zh/colors');
    expect(urls).toContain('https://www.pixel-beads.com/zh/mard-bead-color-chart');
    expect(urls).toContain('https://makebead.com/zh-Hans/perler-bead-pegboard/');
    expect(urls).toContain('https://mypindou.com/zh-tw/guides/baseboard/');
    expect(urls).toContain('https://pindouai.app/blog/pegboard-size-and-bead-count-guide');
    for (const a of ATTRIBUTIONS) {
      expect(a.name.trim().length, 'name').toBeGreaterThan(0);
      expect(a.url).toMatch(/^https:\/\//);
      expect(a.license.trim().length, `${a.name} license`).toBeGreaterThan(0);
      expect(a.note.trim().length, `${a.name} note`).toBeGreaterThan(0);
    }
    const byUrl = (url: string) => ATTRIBUTIONS.find((a) => a.url === url)!;
    // HansBug：MIT
    expect(byUrl('https://github.com/HansBug/pindou-color-data').license).toContain('MIT');
    // craft-color-codes：CC BY 4.0 + 署名文本；Perler/Hama/Artkal S 源自 maxcleme/beadcolors（MIT）
    const craft = byUrl('https://github.com/makebead/craft-color-codes');
    expect(craft.license).toContain('CC BY 4.0');
    expect(craft.note).toContain('Color data: craft-color-codes by MakeBead (https://makebead.com)');
    expect(craft.license).toContain('maxcleme/beadcolors');
    expect(byUrl('https://github.com/maxcleme/beadcolors').license).toContain('MIT');
    // Bitbead：CC BY 4.0，注明 COCO 数据为另一套公开数据、未采用
    const bitbead = byUrl('https://bitbead.pomodiary.com/zh/colors');
    expect(bitbead.license).toContain('CC BY 4.0');
    expect(bitbead.note).toContain('COCO');
    expect(bitbead.note).toMatch(/未采用|不采用/);
    // 板型参考站
    for (const url of BOARD_URLS) {
      expect(byUrl(url).note, `${url} note`).toContain('核对');
    }
  });

  it('DATA_SOURCES_TEXT 为完整中文署名说明，含 CC BY 4.0 署名、板型来源与口径说明', () => {
    const text = DATA_SOURCES_TEXT;
    for (const needle of [
      'HansBug/pindou-color-data',
      'MIT License',
      'Copyright © 2026 HansBug',
      'craft-color-codes',
      'CC BY 4.0',
      'Color data: craft-color-codes by MakeBead (https://makebead.com)',
      'maxcleme/beadcolors',
      'Copyright © 2020 maxcleme',
      'Bitbead',
      'pixel-beads',
      'https://makebead.com/zh-Hans/perler-bead-pegboard/',
      'https://mypindou.com/zh-tw/guides/baseboard/',
      'https://pindouai.app/blog/pegboard-size-and-bead-count-guide',
      'mard-221-github',
      'mard-291-github',
      'mard-221-alfonse-doudou',
      '77/221',
      'MARD 221',
      'MARD 291',
      '部分识别（60/291）',
      'COCO 231',
      '漫漫 221',
      '盼盼 221',
      '咪小窝 221',
      'UNKNOWN-01~04',
      '以实际商品豆径为准',
      'Color data: craft-color-codes by MakeBead',
    ]) {
      expect(text.includes(needle), `DATA_SOURCES_TEXT 应包含：${needle}`).toBe(true);
    }
    // 不再使用“同色异码”描述 COCO 与 MARD
    expect(text).not.toContain('同色异码');
    // 明确 COCO 与 MARD 是两套不同编号体系
    expect(text).toContain('两套不同的编号体系');
  });

  it('每套色卡的 sourceLabel / sourceUrl / license 指向正确来源', () => {
    for (const id of ['mard-221', 'mard-291']) {
      const p = getPalette(id);
      expect(p.sourceUrl).toContain('https://github.com/HansBug/pindou-color-data/');
      expect(p.sourceUrl).toContain(id === 'mard-221' ? 'mard-221-github' : 'mard-291-github');
      expect(p.sourceLabel).toContain('HansBug/pindou-color-data');
      expect(p.sourceLabel).toContain('MakeBead');
      expect(p.license).toContain('MIT');
      expect(p.license).toContain('CC BY 4.0');
    }
    const domesticPindou: Record<string, string> = {
      'coco-291': 'coco-291',
      'manman-278': 'manman-278',
      'panpan-289': 'panpan-289',
      'mixiaowo-290': 'mixiaowo-290',
      'artkal-c-197': 'artkal-c-197-official',
      'artkal-m-221': 'artkal-m-221-official',
      'artkal-418': 'artkal-c197-m221-418-official',
    };
    for (const [id, path] of Object.entries(domesticPindou)) {
      const p = getPalette(id);
      expect(p.sourceUrl, id).toBe(`https://github.com/HansBug/pindou-color-data/tree/main/${path}`);
      expect(p.sourceLabel, id).toContain('HansBug/pindou-color-data');
      expect(p.license, id).toContain('MIT');
    }
    // COCO 锁定 A01…Z 18 组版本
    expect(getPalette('coco-291').sourceLabel).toContain('A01…Z 18 组');
    for (const id of ['artkal-s-199', 'perler', 'hama']) {
      const p = getPalette(id);
      expect(p.sourceUrl, id).toBe('https://github.com/makebead/craft-color-codes');
      expect(p.sourceLabel, id).toContain('MakeBead craft-color-codes');
      expect(p.sourceLabel, id).toContain('maxcleme/beadcolors');
      expect(p.license, id).toContain('MIT');
      expect(p.license, id).toContain('maxcleme/beadcolors');
    }
    // 描述里写明特殊色为“推断 / 非官方声明 / 可手动启用”
    for (const id of DOMESTIC_MARD_EQUIV) {
      const p = getPalette(id);
      expect(p.description, id).toContain('可在选色面板手动启用');
      expect(p.description, id).toMatch(/非\s*(?:品牌|COCO|漫漫)\s*官方材质声明/);
      expect(p.description, id).toContain('HEX');
    }
  });
});
