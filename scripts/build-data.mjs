#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * 豆格 · 拼豆图纸转换器 — 数据构建脚本
 *
 * 读取 `_research/palettes/` 与 `_research/craft-color-codes/` 的原始数据，清洗、校验并生成：
 *   - src/data/palettes.ts     12 套色卡（运行时直接 import）
 *   - src/data/boards.ts       10 种常见拼豆板预设
 *   - src/data/attribution.ts  数据来源 / 许可 / 署名文本
 *   - _research/palettes/normalized.json  规范化数据 + 校验报告（审阅 / 二次开发用）
 *
 * 用法（在项目根目录执行）：
 *   npm run data:build                  # 读取本地原始数据（缺 pindou 原始文件时自动从 jsDelivr 下载）并重建全部产物
 *   node scripts/build-data.mjs --check # 只校验现有生成物是否与原始数据一致，不写文件
 *   node scripts/build-data.mjs --no-download            # 缺原始文件时直接报错，不联网
 *   node scripts/build-data.mjs --no-mark-mard-specials  # 关闭“按 MARD 291 特殊系列 HEX 等价”推断（默认开启）
 *
 * 说明：
 * - 仅使用 Node 内置模块（Node >= 20，原生 fetch）。不依赖 npm 包、不引入第三方库。
 * - 输出无时间戳、无随机性，重复运行结果逐字节一致（幂等）；`--check` 即基于此。
 * - 本脚本只写 `src/data/`、`_research/palettes/`；不改动 `_research/` 根目录及其他源码。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/* ------------------------------------------------------------------ 路径与参数 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RAW_DIR = join(ROOT, '_research', 'palettes');
const CRAFT_DIR = join(ROOT, '_research', 'craft-color-codes', 'package', 'data', 'json');
const OUT_PALETTES = join(ROOT, 'src', 'data', 'palettes.ts');
const OUT_BOARDS = join(ROOT, 'src', 'data', 'boards.ts');
const OUT_ATTRIBUTION = join(ROOT, 'src', 'data', 'attribution.ts');
const OUT_NORMALIZED = join(RAW_DIR, 'normalized.json');

const ARGS = new Set(process.argv.slice(2));
if (ARGS.has('--help') || ARGS.has('-h')) {
  console.log(
    [
      '用法：node scripts/build-data.mjs [选项]',
      '  --check                     只校验生成物与原始数据是否一致，不写文件',
      '  --no-download               缺原始文件时不联网下载，直接报错',
      '  --mark-mard-specials        按 MARD 291 特殊系列 HEX 等价标记国内色卡特殊色（默认开启）',
      '  --no-mark-mard-specials     关闭上述推断，仅标记来源明确标注的特殊材质',
    ].join('\n'),
  );
  process.exit(0);
}
const CHECK = ARGS.has('--check');
const NO_DOWNLOAD = ARGS.has('--no-download');
const MARK_MARD_SPECIALS = !ARGS.has('--no-mark-mard-specials');

/* ------------------------------------------------------------------ 来源常量 */

const PINDOU_REPO = 'https://github.com/HansBug/pindou-color-data';
const PINDOU_CDN = 'https://cdn.jsdelivr.net/gh/HansBug/pindou-color-data@main';
const CRAFT_REPO = 'https://github.com/makebead/craft-color-codes';
const BEADCOLORS_REPO = 'https://github.com/maxcleme/beadcolors';
const BITBEAD_URL = 'https://bitbead.pomodiary.com/zh/colors';
const PIXELBEADS_MARD_URL = 'https://www.pixel-beads.com/zh/mard-bead-color-chart';
const MAKEBEAD_PEGBOARD_URL = 'https://makebead.com/zh-Hans/perler-bead-pegboard/';
const MYPINDOU_BASEBOARD_URL = 'https://mypindou.com/zh-tw/guides/baseboard/';
const PINDOUAI_BOARD_URL = 'https://pindouai.app/blog/pegboard-size-and-bead-count-guide';
const CC_BY_URL = 'https://creativecommons.org/licenses/by/4.0/';

/** 需要读取的 pindou-color-data 原始数据（目录名）。前两个仅用于 MARD 221 对照与校验。 */
const PINDOU_FILES = [
  'mard-221-github',
  'mard-221-alfonse-doudou',
  'mard-291-github',
  'coco-291',
  'manman-278',
  'panpan-289',
  'mixiaowo-290',
  'artkal-c-197-official',
  'artkal-m-221-official',
  'artkal-c197-m221-418-official',
];

/** 需要读取的 craft-color-codes 原始数据（JSON 文件名）。 */
const CRAFT_FILES = ['perler-midi.json', 'hama-midi.json', 'artkal-s.json', 'mard-221.json', 'mard-291.json'];

/* ------------------------------------------------------------------ 通用工具 */

const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

/** 单引号 TS 字符串字面量。 */
function q(value) {
  const s = String(value);
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, '\\n')}'`;
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/**
 * 规范化 HEX：大写 #RRGGBB。
 * 上游 Artkal 透明色使用 #RRGGBBAA 表达 alpha（如 #C6C6D280 / #FFFFFF00）；本应用 PaletteColor
 * 只保留 RGB 三通道，alpha 通过 transparent 标记表达，因此这里截断 alpha 并记录。
 */
function normalizeHex(raw, label) {
  const s = String(raw ?? '').trim().toUpperCase();
  const m = /^#?([0-9A-F]{6})([0-9A-F]{2})?$/.exec(s);
  if (!m) throw new Error(`${label}: 非法 HEX ${JSON.stringify(raw)}`);
  return { hex: `#${m[1]}`, hasAlpha: Boolean(m[2]) };
}

/** 校验原始 rgb 与 HEX 一致（忽略可选 alpha 通道），并返回三通道整数数组。 */
function normalizeRgb(rawRgb, hex, label) {
  if (!Array.isArray(rawRgb) || rawRgb.length < 3) {
    throw new Error(`${label}: 缺少 RGB（HEX ${hex}）`);
  }
  const rgb = rawRgb.slice(0, 3).map(Number);
  if (rgb.some((v) => !Number.isInteger(v) || v < 0 || v > 255)) {
    throw new Error(`${label}: RGB 非法 ${JSON.stringify(rawRgb)}（HEX ${hex}）`);
  }
  const expected = hexToRgb(hex);
  if (rgb[0] !== expected[0] || rgb[1] !== expected[1] || rgb[2] !== expected[2]) {
    throw new Error(`${label}: RGB ${JSON.stringify(rgb)} 与 HEX ${hex} 不一致`);
  }
  return rgb;
}

/** 取色号字母前缀（P01→P，SE1→SE，C01→C，ZG1→ZG，UNKNOWN-01→UNKNOWN）。 */
function prefixOf(code) {
  const m = /^([A-Za-z]+)/.exec(code);
  return m ? m[1].toUpperCase() : code.toUpperCase();
}

/** 色号拆分：字母前缀 + 数字 + 其余（用于自然排序）。 */
function codeParts(code) {
  const m = /^([A-Za-z]*)-?(\d+)(.*)$/.exec(code);
  if (!m) return { prefix: code.toUpperCase(), num: Number.MAX_SAFE_INTEGER, rest: '' };
  return { prefix: m[1].toUpperCase(), num: Number(m[2]), rest: m[3].toUpperCase() };
}

function naturalCompare(a, b) {
  const pa = codeParts(a);
  const pb = codeParts(b);
  if (pa.prefix !== pb.prefix) return pa.prefix < pb.prefix ? -1 : 1;
  if (pa.num !== pb.num) return pa.num - pb.num;
  if (pa.rest !== pb.rest) return pa.rest < pb.rest ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * 名称关键词规则（仅用于 Perler / Hama / Artkal S 这类带英文品名的海外色卡）。
 * - transparent：Transparent / Clear / Translucent。
 * - special：Glow / Glitter / Pearl / Pearlescent / Metallic / Striped / Neon / Fluorescent /
 *   Thermo / Photochromic / Iridescent / Holographic / Jelly / UV。
 * 不把 Pastel、Frosted、Cloudy、Matt、Copper、Silver 等普通色名/普通金属色名误判为特殊色
 * （Hama 的金属色 H61–H63 用显式色号表补足；Artkal S 的 S41 Copper / S42 Silver 保持可配色）。
 */
const KEYWORD_TRANSPARENT = /\b(?:transparent|translucent|clear|see-through)\b/i;
const KEYWORD_SPECIAL =
  /\b(?:glow|glitter|pearl|pearlescent|metallic|striped|neon|fluorescent|thermo|thermochromic|photochromic|iridescent|holographic|jelly|uv)\b/i;

/* ------------------------------------------------------------------ 色卡定义 */

const MARD_STANDARD_GROUPS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'M'];
const MARD_SPECIAL_GROUPS = ['P', 'Q', 'R', 'T', 'Y', 'ZG'];

const MARD_BEAD_NOTE = '国内主流；2.6mm 与 5mm 均有同色号产品，以实际商品豆径为准';

/**
 * 每套色卡的元数据 + 来源 + 分类规则 + 期望计数。
 * - kind='pindou'：读取 pindou-color-data 的 colors.json（可选 craft 英文名，仅 MARD）。
 * - kind='craft'：读取 craft-color-codes 的 JSON（自带英文名；Perler 带 sku）。
 * - rules.specialGroups / transparentGroups：按分组标记（MARD 291 扩展组、Artkal 特殊材质/透明组、Artkal S 效果组）。
 * - rules.specialCodes / transparentCodes：按色号显式标记（Hama 金属色、Artkal S63、MARD T1）。
 * - keywords：按名称关键词标记（Perler / Hama / Artkal S）。
 * - mardSpecialEquiv：国内色卡按与 MARD 291 特殊系列（P/Q/R/T/Y/ZG）HEX 等价推断特殊色。
 * - expected：构建后必须命中的计数（total / matchable / special / transparent / unidentified）。
 */
const PALETTE_SPECS = [
  {
    id: 'mard-221',
    kind: 'pindou',
    rawId: 'mard-221-github',
    brand: 'MARD',
    name: 'MARD 221 色（国内主流标准色）',
    shortName: 'MARD 221',
    tier: 'S',
    beadSize: '2.6mm / 5mm',
    beadSizeNote: MARD_BEAD_NOTE,
    description:
      'MARD 221 色是国内图纸与零售最常见的标准色卡，覆盖 A–H、M 九个系列。色值采用公开源码库版（与 MARD 291 的前 221 色逐色一致，便于 221/291 切换）；英文名来自 MakeBead 的描述性命名，仅作识别参考。MARD 豆径有 2.6mm 与 5mm 两种口径，请以实际商品豆径为准。',
    sourceLabel: 'HansBug/pindou-color-data · mard-221-github（色值）；MakeBead craft-color-codes（英文描述名）',
    sourceUrl: `${PINDOU_REPO}/tree/main/mard-221-github`,
    license: 'MIT（色值，HansBug/pindou-color-data）· CC BY 4.0（英文描述名，MakeBead craft-color-codes）',
    names: { kind: 'craft', file: 'mard-221.json' },
    groupOrder: MARD_STANDARD_GROUPS,
    rules: {},
    expected: { total: 221, matchable: 221, special: 0, transparent: 0, unidentified: 0 },
  },
  {
    id: 'mard-291',
    kind: 'pindou',
    rawId: 'mard-291-github',
    brand: 'MARD',
    name: 'MARD 291 色（221 标准色 + 70 特殊色）',
    shortName: 'MARD 291',
    tier: 'S',
    beadSize: '2.6mm / 5mm',
    beadSizeNote: MARD_BEAD_NOTE,
    description:
      'MARD 291 色 = 标准 221 色（A–H、M）+ 70 个扩展特殊色：P 珠光 23、Q 温变 5、R 果冻 28、T 透明 1、Y 夜光 5、ZG 光变 8。P/Q/R/T/Y/ZG 全标 special（其中 T1 同时标 transparent），默认不参与自动配色；221 个标准色可配色，需要特殊色时可在选色面板手动启用。英文名为 MakeBead 描述性命名。MARD 豆径有 2.6mm 与 5mm 两种口径，请以实际商品豆径为准。',
    sourceLabel: 'HansBug/pindou-color-data · mard-291-github（色值）；MakeBead craft-color-codes（英文描述名）',
    sourceUrl: `${PINDOU_REPO}/tree/main/mard-291-github`,
    license: 'MIT（色值，HansBug/pindou-color-data）· CC BY 4.0（英文描述名，MakeBead craft-color-codes）',
    names: { kind: 'craft', file: 'mard-291.json' },
    groupOrder: [...MARD_STANDARD_GROUPS, ...MARD_SPECIAL_GROUPS],
    rules: {
      specialGroups: MARD_SPECIAL_GROUPS,
      transparentCodes: ['T1'],
    },
    expected: { total: 291, matchable: 221, special: 70, transparent: 1, unidentified: 0 },
  },
  {
    id: 'coco-291',
    kind: 'pindou',
    rawId: 'coco-291',
    brand: 'COCO',
    name: 'COCO 291 色（A–Z 18 组，国内常见平价色卡）',
    shortName: 'COCO 291',
    tier: 'A-',
    beadSize: '2.6mm',
    beadSizeNote: '国内常见平价品牌 · 2.6mm 小豆常用 · 以实际商品豆径为准',
    description: ({ special, matchable }) =>
      `COCO 291 色，锁定 HansBug/pindou-color-data 的 A01…Z 18 组版本（与 MARD 等国内色卡同源整理，编号体系独立）。COCO 是明显不同于 MARD 的色集：与 MARD 221 仅 2 色 HEX 重合（A01、L14 的 #FFFFFF ↔ MARD H2），与 MARD 291 共 61 个 HEX（62 对色号）重合。${
        MARK_MARD_SPECIALS
          ? `其中 ${special} 色与 MARD 291 的 P/Q/R/T/Y/ZG 特殊系列 HEX 精确重合，按 HEX 等价推断标为 special；COCO 特殊色识别为“部分识别（${special}/291）”：其余 ${matchable} 色中 229 色与 MARD 291 无 HEX 重合、A01/L14 为 #FFFFFF 重合色，均无法判断材质，按常规色可配色。该推断非 COCO 官方材质声明，可在选色面板手动启用。`
          : '上游未标注特殊材质，本版全部按常规色处理。'
      }如实际购买到 5mm 中豆版本，请以商品豆径为准并改用 5mm 板型。`,
    sourceLabel: 'HansBug/pindou-color-data · coco-291（A01…Z 18 组版本）',
    sourceUrl: `${PINDOU_REPO}/tree/main/coco-291`,
    license: 'MIT（HansBug/pindou-color-data）',
    groupOrder: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'GB', 'H', 'J', 'K', 'L', 'M', 'N', 'S', 'W', 'Y', 'Z'],
    rules: {},
    mardSpecialEquiv: { hex: true },
    comment: () =>
      MARK_MARD_SPECIALS
        ? '特殊色推断：仅 60/291 色与 MARD 291 特殊系列 HEX 精确重合（部分识别，非完整判定；A01/L14 的 #FFFFFF 与 MARD H2 重合、W1 等无可比 HEX，均保持可配色）；非品牌官方材质声明，可在选色中手动启用。'
        : '特殊色：本版未启用 MARD 特殊色等价推断（--no-mark-mard-specials）。',
    expected: MARK_MARD_SPECIALS
      ? { total: 291, matchable: 231, special: 60, transparent: 0, unidentified: 0 }
      : { total: 291, matchable: 291, special: 0, transparent: 0, unidentified: 0 },
  },
  {
    id: 'manman-278',
    kind: 'pindou',
    rawId: 'manman-278',
    brand: '漫漫家',
    name: '漫漫家 278 色（老牌图纸生态常见）',
    shortName: '漫漫 278',
    tier: 'B+',
    beadSize: '2.6mm',
    beadSizeNote: '国内老牌 · 2.6mm 小豆常用 · 以实际商品豆径为准',
    description: ({ special, matchable }) =>
      `漫漫家 278 色，覆盖 A–S 等 18 个分组，早期图纸与工具生态常见；色值集合与 MARD 高度重合（基本可视为 MARD 色集），但编号体系独立、不可按色号平移。上游原始页面有 5 处色号错标，已按多路公开映射修正（A8/A9/A20/G1/Q1），HEX/RGB 沿用原始采样值。${
        MARK_MARD_SPECIALS
          ? `P/S/T/Y/N/L 组共 ${special} 色与 MARD 291 特殊系列 HEX 完全相同，按 HEX 等价推断标为 special（非漫漫官方材质声明，可在选色面板手动启用）；其余 ${matchable} 色可配色。`
          : `上游未标注特殊材质，${matchable} 色全部可配色。`
      }如实际购买到 5mm 中豆版本，请以商品豆径为准并改用 5mm 板型。`,
    sourceLabel: 'HansBug/pindou-color-data · manman-278',
    sourceUrl: `${PINDOU_REPO}/tree/main/manman-278`,
    license: 'MIT（HansBug/pindou-color-data）',
    groupOrder: ['A', 'B', 'C', 'D', 'DH', 'E', 'F', 'G', 'IC', 'L', 'N', 'P', 'Q', 'R', 'S', 'T', 'Y', 'YX'],
    rules: {},
    mardSpecialEquiv: { hex: true },
    comment: () =>
      MARK_MARD_SPECIALS
        ? '特殊色推断：P/S/T/Y/N/L 共 57 色与 MARD 291 特殊系列 HEX 完全相同，按 HEX 等价标为 special；非品牌官方材质声明，可在选色中手动启用。'
        : '特殊色：本版未启用 MARD 特殊色等价推断（--no-mark-mard-specials）。',
    expected: MARK_MARD_SPECIALS
      ? { total: 278, matchable: 221, special: 57, transparent: 0, unidentified: 0 }
      : { total: 278, matchable: 278, special: 0, transparent: 0, unidentified: 0 },
  },
  {
    id: 'panpan-289',
    kind: 'pindou',
    rawId: 'panpan-289',
    brand: '盼盼家',
    name: '盼盼家 289 色（含 4 个未知色号）',
    shortName: '盼盼 289',
    tier: 'B+',
    beadSize: '2.6mm',
    beadSizeNote: '国内工具生态常见 · 2.6mm 小豆常用 · 以实际商品豆径为准',
    description: ({ special, matchable }) =>
      `盼盼家 289 色，按色系分组；色值集合与 MARD 高度重合（基本可视为 MARD 色集），但编号体系独立、不可按色号平移。上游有 4 个色号为 “-” 的无法确认色号（UNKNOWN-01~04，originalCode 为 “-”），标 unidentified 且默认不参与配色。${
        MARK_MARD_SPECIALS
          ? `另有 ${special} 色与 MARD 291 特殊系列 HEX 完全相同，按 HEX 等价推断标为 special（非品牌官方材质声明，可在选色面板手动启用）；其余 ${matchable} 色可配色。`
          : `上游未标注特殊材质，其余 ${matchable} 色可配色。`
      }如实际购买到 5mm 中豆版本，请以商品豆径为准并改用 5mm 板型。`,
    sourceLabel: 'HansBug/pindou-color-data · panpan-289',
    sourceUrl: `${PINDOU_REPO}/tree/main/panpan-289`,
    license: 'MIT（HansBug/pindou-color-data）',
    sortMode: 'numericFirst',
    rules: {},
    mardSpecialEquiv: { hex: true },
    comment: () =>
      MARK_MARD_SPECIALS
        ? '特殊色推断：64 色与 MARD 291 特殊系列 HEX 完全相同，按 HEX 等价标为 special；非品牌官方材质声明，可在选色中手动启用。UNKNOWN-01~04 为 unidentified（上游色号 “-”）。'
        : '特殊色：本版未启用 MARD 特殊色等价推断（--no-mark-mard-specials）。UNKNOWN-01~04 为 unidentified（上游色号 “-”）。',
    expected: MARK_MARD_SPECIALS
      ? { total: 289, matchable: 221, special: 64, transparent: 0, unidentified: 4 }
      : { total: 289, matchable: 285, special: 0, transparent: 0, unidentified: 4 },
  },
  {
    id: 'mixiaowo-290',
    kind: 'pindou',
    rawId: 'mixiaowo-290',
    brand: '咪小窝',
    name: '咪小窝 290 色（含 4 个未知色号 + ZG1–8）',
    shortName: '咪小窝 290',
    tier: 'B',
    beadSize: '2.6mm',
    beadSizeNote: '国内工具/玩家圈常见 · 2.6mm 小豆常用 · 以实际商品豆径为准',
    description: ({ special, matchable }) =>
      `咪小窝 290 色，按色系分组；色值集合与 MARD 高度重合（基本可视为 MARD 色集），但编号体系独立、不可按色号平移。上游有 4 个色号为 “-” 的无法确认色号（UNKNOWN-01~04），标 unidentified 且默认不参与配色。${
        MARK_MARD_SPECIALS
          ? `ZG1–ZG8 与另外 57 色共 ${special} 色与 MARD 291 特殊系列（含 ZG 光变）HEX 完全相同，按 HEX 等价推断标为 special（非品牌官方材质声明，可在选色面板手动启用）；其余 ${matchable} 色可配色。`
          : `上游未标注特殊材质，其余 ${matchable} 色可配色。`
      }如实际购买到 5mm 中豆版本，请以商品豆径为准并改用 5mm 板型。`,
    sourceLabel: 'HansBug/pindou-color-data · mixiaowo-290',
    sourceUrl: `${PINDOU_REPO}/tree/main/mixiaowo-290`,
    license: 'MIT（HansBug/pindou-color-data）',
    sortMode: 'numericFirst',
    rules: {},
    mardSpecialEquiv: { hex: true },
    comment: () =>
      MARK_MARD_SPECIALS
        ? '特殊色推断：ZG1–ZG8 与另外 57 色共 65 色与 MARD 291 特殊系列 HEX 完全相同（色集基本可视为 MARD 色集），按 HEX 等价标为 special；非品牌官方材质声明，可在选色中手动启用。UNKNOWN-01~04 为 unidentified（上游色号 “-”）。'
        : '特殊色：本版未启用 MARD 特殊色等价推断（--no-mark-mard-specials）。UNKNOWN-01~04 为 unidentified（上游色号 “-”）。',
    expected: MARK_MARD_SPECIALS
      ? { total: 290, matchable: 221, special: 65, transparent: 0, unidentified: 4 }
      : { total: 290, matchable: 286, special: 0, transparent: 0, unidentified: 4 },
  },
  {
    id: 'artkal-c-197',
    kind: 'pindou',
    rawId: 'artkal-c-197-official',
    brand: 'Artkal',
    name: 'Artkal C 系列 197 色（2.6mm 小豆）',
    shortName: 'Artkal C 197',
    tier: 'A',
    beadSize: '2.6mm',
    beadSizeNote: '官方 C 系列 · 2.6mm 小豆（硬豆）',
    description:
      'Artkal（优肯）C 系列 197 色，官方 RGB 色卡整理，2.6mm 小豆（C 系列硬豆）。C 157 + CE 17 为常规色；CG 7、CP 7 为特殊材质（官方 RGB PDF 未发布数值，采用官方色卡图可见色块采样参考值），标 special；CT 9 为透明色（原始数据带 alpha，本应用截断为 RGB 并以 transparent 标记），标 transparent。共 14 special + 9 transparent，174 色可配色。',
    sourceLabel: 'HansBug/pindou-color-data · artkal-c-197-official（官方 RGB 色卡整理）',
    sourceUrl: `${PINDOU_REPO}/tree/main/artkal-c-197-official`,
    license: 'MIT（HansBug/pindou-color-data）',
    groupOrder: ['C', 'CE', 'CG', 'CP', 'CT'],
    rules: {
      specialGroups: ['CG', 'CP'],
      transparentGroups: ['CT'],
    },
    expected: { total: 197, matchable: 174, special: 14, transparent: 9, unidentified: 0 },
  },
  {
    id: 'artkal-m-221',
    kind: 'pindou',
    rawId: 'artkal-m-221-official',
    brand: 'Artkal',
    name: 'Artkal M 系列 221 色（MARD 兼容）',
    shortName: 'Artkal M 221',
    tier: 'A-',
    beadSize: '2.6mm',
    beadSizeNote: 'MARD 兼容 221 色 · 2.6mm 小豆',
    description:
      'Artkal（优肯）M 系列 221 色，2.6mm 小豆，色号结构对应 MARD 221（MA1↔A1 … MH↔H、MM↔M），但 HEX 为 Artkal 官方 M 系列色值，与 MARD 221 仅 1 色同 HEX，跨品牌请按颜色而非色号换算。MH1 为透明色（官方仅标 Transparent，无 RGB 数值，显示值取 #FFFFFF，原始 alpha=0），标 transparent；MH1 的显示值 #FFFFFF 与 MH2 重复 HEX（保留条目、色号唯一）；其余 220 色可配色。',
    sourceLabel: 'HansBug/pindou-color-data · artkal-m-221-official（官方 M 系列整理）',
    sourceUrl: `${PINDOU_REPO}/tree/main/artkal-m-221-official`,
    license: 'MIT（HansBug/pindou-color-data）',
    groupOrder: ['MA', 'MB', 'MC', 'MD', 'ME', 'MF', 'MG', 'MH', 'MM'],
    rules: {},
    expected: { total: 221, matchable: 220, special: 0, transparent: 1, unidentified: 0 },
  },
  {
    id: 'artkal-418',
    kind: 'pindou',
    rawId: 'artkal-c197-m221-418-official',
    brand: 'Artkal',
    name: 'Artkal C197 + M221 418 色（官方合并）',
    shortName: 'Artkal 418',
    tier: 'A',
    beadSize: '2.6mm',
    beadSizeNote: 'C197 + M221 官方合并 · 2.6mm 小豆',
    description:
      'Artkal（优肯）C197 + M221 官方合并 418 色，覆盖 C 系列与 M 系列全部色号。C 系列 CG/CP 14 色为特殊材质（special）、CT 9 色透明；M 系列 MH1 透明；共 14 special + 10 transparent，394 色可配色。因 C/M 合并，纯白（C01/MH1/MH2）与纯黑（C02/MH7）各有重复 HEX，色号仍唯一。',
    sourceLabel: 'HansBug/pindou-color-data · artkal-c197-m221-418-official（C197 + M221 官方合并）',
    sourceUrl: `${PINDOU_REPO}/tree/main/artkal-c197-m221-418-official`,
    license: 'MIT（HansBug/pindou-color-data）',
    groupOrder: ['C', 'CE', 'CG', 'CP', 'CT', 'MA', 'MB', 'MC', 'MD', 'ME', 'MF', 'MG', 'MH', 'MM'],
    rules: {
      specialGroups: ['CG', 'CP'],
      transparentGroups: ['CT'],
    },
    expected: { total: 418, matchable: 394, special: 14, transparent: 10, unidentified: 0 },
  },
  {
    id: 'artkal-s-199',
    kind: 'craft',
    craftFile: 'artkal-s.json',
    brand: 'Artkal',
    name: 'Artkal S 系列 199 色（5mm 中豆）',
    shortName: 'Artkal S 199',
    tier: '国际',
    beadSize: '5mm',
    beadSizeNote: 'S 系列 · 5mm 中豆（软豆）',
    description:
      'Artkal（优肯）S 系列 199 色，5mm 中豆（软豆），色值来自社区对实物采样（非 Artkal 官方 RGB）。S01–S159 主系列与 SE1–SE15 为常规色；SG 夜光 3、SL 闪光 4、SN 霓虹 4、SP 珠光 8 与 S63 Metallic Gold 共 20 色标 special；ST 透明 6 色标 transparent；173 色可配色。S41 Copper / S42 Silver 为普通色，保持可配色。',
    sourceLabel: 'MakeBead craft-color-codes · artkal-s（数值源自 maxcleme/beadcolors）',
    sourceUrl: CRAFT_REPO,
    license: 'MIT（maxcleme/beadcolors，经 MakeBead craft-color-codes 整理）',
    groupOrder: ['S', 'SE', 'SG', 'SL', 'SN', 'SP', 'ST'],
    keywords: true,
    rules: {
      specialGroups: ['SG', 'SL', 'SN', 'SP'],
      transparentGroups: ['ST'],
    },
    expected: { total: 199, matchable: 173, special: 20, transparent: 6, unidentified: 0 },
  },
  {
    id: 'perler',
    kind: 'craft',
    craftFile: 'perler-midi.json',
    brand: 'Perler',
    name: 'Perler 103 色（5mm 中豆）',
    shortName: 'Perler 103',
    tier: '国际',
    beadSize: '5mm',
    beadSizeNote: 'Perler 中豆 · 5mm',
    description:
      'Perler 103 色，5mm 中豆，社区实测色值（Perler 未发布官方 RGB），保留英文名与零售 SKU（80-xxxxx）。N01 Neon Blue 为霓虹效果色，标 special；本套 103 色中没有透明/夜光/亮片/珠光/金属款，102 色可配色。',
    sourceLabel: 'MakeBead craft-color-codes · perler-midi（数值源自 maxcleme/beadcolors）',
    sourceUrl: CRAFT_REPO,
    license: 'MIT（maxcleme/beadcolors，经 MakeBead craft-color-codes 整理）',
    groupOrder: ['P', 'C', 'N'],
    keywords: true,
    skuFromRaw: true,
    rules: {},
    expected: { total: 103, matchable: 102, special: 1, transparent: 0, unidentified: 0 },
  },
  {
    id: 'hama',
    kind: 'craft',
    craftFile: 'hama-midi.json',
    brand: 'Hama',
    name: 'Hama 92 色（5mm 中豆）',
    shortName: 'Hama 92',
    tier: '国际',
    beadSize: '5mm',
    beadSizeNote: 'Hama 中豆 · 5mm',
    description:
      'Hama 92 色，5mm 中豆，社区实测色值（Hama 未发布官方 RGB），保留英文名。Transparent 4 色、Clear 1 色、Translucent 5 色共 10 色标 transparent；Glow in the Dark 3 色、金属 H61–H63、Pearl H64、Neon 6 色、Fluorescent 4 色共 17 色标 special；其余 65 色可配色（Pastel、Cloudy、Matt 等普通色名保持可配色）。',
    sourceLabel: 'MakeBead craft-color-codes · hama-midi（数值源自 maxcleme/beadcolors）',
    sourceUrl: CRAFT_REPO,
    license: 'MIT（maxcleme/beadcolors，经 MakeBead craft-color-codes 整理）',
    groupOrder: ['H'],
    keywords: true,
    rules: {
      specialCodes: ['H61', 'H62', 'H63'], // 金属色：Gold / Silver / Bronze（名称不含 Metallic，按 Hama 官方系列补足）
    },
    expected: { total: 92, matchable: 65, special: 17, transparent: 10, unidentified: 0 },
  },
];

/* ------------------------------------------------------------------ 拼豆板定义 */

const BOARDS = [
  {
    id: '5mm-14',
    name: '5mm 小方板 14×14',
    shortName: '5mm 14 板',
    category: '5mm',
    pitchMm: 5,
    beadDiameterMm: 5,
    cols: 14,
    rows: 14,
    popular: false,
    description:
      '5mm 中豆入门小板，196 钉，满板约 7.0 × 7.0 cm；适合钥匙扣、冰箱贴、小挂件。多数品牌 14×14 小板四周不带拼接卡扣，不能与 29×29 标准板拼接。',
    sourceUrl: MAKEBEAD_PEGBOARD_URL,
  },
  {
    id: '5mm-29',
    name: '5mm 标准方板 29×29',
    shortName: '5mm 标准板',
    category: '5mm',
    pitchMm: 5,
    beadDiameterMm: 5,
    cols: 29,
    rows: 29,
    popular: true,
    description:
      '5mm 中豆最通用的标准拼接方板，841 钉，满板约 14.5 × 14.5 cm（成品约 14.5 cm）。Perler / Hama / Artkal S/R / MARD 5mm 均可使用；跨品牌豆可混摆，但多板拼接需使用同品牌卡扣。',
    sourceUrl: MAKEBEAD_PEGBOARD_URL,
  },
  {
    id: '5mm-49x69',
    name: 'Perler 超大板 49×69',
    shortName: 'Perler 超大板',
    category: '5mm',
    pitchMm: 5,
    beadDiameterMm: 5,
    cols: 49,
    rows: 69,
    popular: false,
    description:
      'Perler 一体成型 49×69 矩形大板（按来源记 cols=49、rows=69，横放即 69×49），3,381 钉，钉位区约 24.5 × 34.5 cm；四周无拼接卡扣，不可拼接。',
    sourceUrl: MAKEBEAD_PEGBOARD_URL,
  },
  {
    id: '2.6-28',
    name: '2.6mm 小豆小板 28×28',
    shortName: '2.6mm 28 板',
    category: '2.6mm',
    pitchMm: 2.6,
    beadDiameterMm: 2.6,
    cols: 28,
    rows: 28,
    popular: false,
    description:
      '2.6mm 小豆入门方板，784 钉，钉位区约 7.3 × 7.3 cm；Perler Mini 入门装常见的小尺寸拼接板，适合小挂件、耳饰与试色。',
    sourceUrl: MAKEBEAD_PEGBOARD_URL,
  },
  {
    id: '2.6-50',
    name: '2.6mm 小豆方板 50×50（Artkal）',
    shortName: '2.6mm 50 板',
    category: '2.6mm',
    pitchMm: 2.6,
    beadDiameterMm: 2.6,
    cols: 50,
    rows: 50,
    popular: false,
    description:
      'Artkal 经典 2.6mm 小豆方板，2,500 钉，钉位区约 13.0 × 13.0 cm；与 MARD 52×52、Hama/Artkal 57×57 的钉数与卡扣不同，不能互拼。',
    sourceUrl: MYPINDOU_BASEBOARD_URL,
  },
  {
    id: '2.6-52',
    name: '2.6mm MARD 常见板 52×52',
    shortName: '2.6mm 52 板',
    category: '2.6mm',
    pitchMm: 2.6,
    beadDiameterMm: 2.6,
    cols: 52,
    rows: 52,
    popular: true,
    description:
      'MARD 2.6mm 小豆最常用的 52×52 拼接方板（Beadles 同规格），2,704 钉，钉位区约 13.5 × 13.5 cm（52 × 2.6 mm = 135.2 mm）；与 Artkal 50 钉、Hama/Artkal 57 钉板不能互拼。',
    sourceUrl: MYPINDOU_BASEBOARD_URL,
  },
  {
    id: '2.6-57',
    name: '2.6mm 大板 57×57（Hama / Artkal CB02 等）',
    shortName: '2.6mm 57 板',
    category: '2.6mm',
    pitchMm: 2.6,
    beadDiameterMm: 2.6,
    cols: 57,
    rows: 57,
    popular: false,
    description:
      '2.6mm 小豆 57×57 大方板，3,249 钉，钉位区约 14.8 × 14.8 cm；Hama 小豆（No.594）与 Artkal CB02 等常用规格，也常被 Perler Mini 玩家当作大板使用（Perler Mini 入门板实为 28×28）。与 MARD 52×52 不能互拼。',
    sourceUrl: MYPINDOU_BASEBOARD_URL,
  },
  {
    id: '2.6-78',
    name: '2.6mm MARD 中板 78×78',
    shortName: '2.6mm 78 板',
    category: '2.6mm',
    pitchMm: 2.6,
    beadDiameterMm: 2.6,
    cols: 78,
    rows: 78,
    popular: false,
    description:
      'MARD 2.6mm 小豆中板，6,084 钉，钉位区约 20.3 × 20.3 cm；78 格图可一块放下，适合精细人像与中型摆件。',
    sourceUrl: MYPINDOU_BASEBOARD_URL,
  },
  {
    id: '2.6-104',
    name: '2.6mm MARD 大板 104×104',
    shortName: '2.6mm 104 板',
    category: '2.6mm',
    pitchMm: 2.6,
    beadDiameterMm: 2.6,
    cols: 104,
    rows: 104,
    popular: false,
    description:
      'MARD 2.6mm 小豆大板，10,816 钉，钉位区约 27.0 × 27.0 cm；104 格图可一块放下，也常见于 104×104 LED 智能拼豆板生态。',
    sourceUrl: MYPINDOU_BASEBOARD_URL,
  },
  {
    id: '10mm-12',
    name: '10mm 儿童大豆板 12×12',
    shortName: '10mm 儿童板',
    category: '10mm',
    pitchMm: 10,
    beadDiameterMm: 10,
    cols: 12,
    rows: 12,
    popular: false,
    description:
      '10mm 大豆儿童方板（Hama Maxi / Perler Biggie 一类），144 钉，满板约 12.0 × 12.0 cm；专为低龄儿童抓握设计，通常不能与 5mm / 2.6mm 板互拼。',
    sourceUrl: MAKEBEAD_PEGBOARD_URL,
  },
];

/* ------------------------------------------------------------------ 署名与许可 */

const ATTRIBUTIONS = [
  {
    name: 'HansBug/pindou-color-data',
    url: PINDOU_REPO,
    license: 'MIT License（Copyright © 2026 HansBug）',
    note: '国内色卡主来源：MARD 221/291、COCO 291（A01…Z 18 组版本）、漫漫 278、盼盼 289、咪小窝 290、Artkal C197/M221/418 的色号、HEX/RGB、分组、特殊/透明/未识别标记。MARD 221 采用 mard-221-github、MARD 291 采用 mard-291-github（同一 lineage，221 ⊂ 291）；mard-221-alfonse-doudou 仅作对照。',
  },
  {
    name: 'MakeBead craft-color-codes',
    url: CRAFT_REPO,
    license: `数据 CC BY 4.0（© MakeBead，${'https://makebead.com'}）；Perler/Hama/Artkal S 数值源自 maxcleme/beadcolors（MIT）`,
    note: `Perler 103、Hama 92、Artkal S 199 的色值、英文名与 Perler SKU；MARD 221/291 的英文描述性名称；MARD 291 特殊系列（P 珠光 / Q 温变 / R 果冻 / T 透明 / Y 夜光 / ZG 光变）口径核对。CC BY 4.0 署名文本：Color data: craft-color-codes by MakeBead (https://makebead.com)。`,
  },
  {
    name: 'maxcleme/beadcolors',
    url: BEADCOLORS_REPO,
    license: 'MIT License（Copyright © 2020 maxcleme）',
    note: 'Perler、Hama、Artkal S 色值的原始实物采样来源（经 MakeBead craft-color-codes 再分发）。',
  },
  {
    name: 'Bitbead 比特拼豆',
    url: BITBEAD_URL,
    license: 'CC BY 4.0',
    note: '跨品牌色卡对照、材质口径与主流度分析参考。其 COCO 色卡是另一套不同的公开数据（编号与 HEX 与 HansBug/pindou-color-data 的 COCO 不同），本应用锁定 HansBug 版 COCO，不采用 Bitbead 的 COCO 数据；本应用未直接复制其页面数据。',
  },
  {
    name: 'pixel-beads MARD 拼豆色号大全',
    url: PIXELBEADS_MARD_URL,
    license: '参考站（仅作口径核对，不复制数据）',
    note: '核对 MARD 291 扩展系列的材质语义与命名：P 珠光、Q 温变、R 果冻半透明、T 透明、Y 夜光、ZG 光变。',
  },
  {
    name: 'MakeBead 拼豆板尺寸计算器',
    url: MAKEBEAD_PEGBOARD_URL,
    license: '参考站（仅作规格核对）',
    note: '5mm 14×14 / 29×29 / Perler 49×69、2.6mm 28×28 / 52×52 / 57×57、10mm 12×12 的钉数与物理尺寸核对。',
  },
  {
    name: 'mypindou 拼豆底板指南',
    url: MYPINDOU_BASEBOARD_URL,
    license: '参考站（仅作规格核对）',
    note: '2.6mm 50×50（Artkal）、52×52（MARD）、57×57（Hama/Artkal CB02）、78×78、104×104 的钉数与尺寸核对。',
  },
  {
    name: 'PindouAI 拼豆尺寸与模板换算指南',
    url: PINDOUAI_BOARD_URL,
    license: '参考站（仅作规格核对）',
    note: '5mm / 2.6mm 成品边长换算（格数 × 0.5 cm / × 0.26 cm）与 29×29 标准板分板估算核对。',
  },
];

/** 供 UI「数据来源」弹窗展示的中文署名说明；随 --no-mark-mard-specials 调整第三节口径。 */
function buildDataSourcesText(mark) {
  const domesticSpecial = mark
    ? [
        '• 国内色卡的特殊色按“与 MARD 291 扩展 70 色（P/Q/R/T/Y/ZG）HEX 精确重合”推断：漫漫 57 色（P/S/T/Y/N/L）、盼盼 64 色、咪小窝 65 色（含 ZG1–8）、COCO 60 色。漫漫/盼盼/咪小窝的色值集合与 MARD 高度重合（基本可视为 MARD 色集）；COCO 是明显不同的色集，仅 60/291 色与 MARD 291 特殊系列 HEX 重合，属“部分识别（60/291）”，其余 231 色（229 色与 MARD 291 无 HEX 重合 + A01/L14 两个 #FFFFFF 重合色）无法判断材质、按常规色处理。该推断非品牌官方材质声明，只表示颜色/效果接近，不代表色号体系相同或可平移；可在选色面板手动启用。',
        '• 因此可配色数：COCO 231、漫漫 221、盼盼 221、咪小窝 221；盼盼/咪小窝各有 4 个 UNKNOWN-01~04（上游色号为“-”）标 unidentified，不参与配色。',
      ]
    : [
        '• 本次构建未启用 MARD 特殊色等价推断（--no-mark-mard-specials）：COCO 291、漫漫 278、盼盼 285（另有 4 个 UNKNOWN-01~04 为 unidentified）、咪小窝 286（另有 4 个 UNKNOWN-01~04 为 unidentified）均可配色；仅 MARD 291、Artkal、Perler、Hama 按来源/名称标记特殊色与透明色。',
      ];
  return `豆格 · 拼豆图纸转换器 — 数据来源与许可

一、色卡数据
• 国内色卡：MARD 221/291、COCO 291、漫漫 278、盼盼 289、咪小窝 290、Artkal C197/M221/418
  来源：HansBug/pindou-color-data（${PINDOU_REPO}），MIT License，Copyright © 2026 HansBug。
  MARD 221 采用 mard-221-github、MARD 291 采用 mard-291-github，二者同一 lineage（MARD 221 的 code 与 HEX 完全包含于 MARD 291 前 221 色）；mard-221-alfonse-doudou 为对照版，两版有 77/221 个 HEX 不同，未混用。
  COCO 锁定该仓库的 A01…Z 18 组版本（与 MARD 等国内色卡同源整理，但编号体系独立）；Bitbead 的另一套 COCO 公开数据未采用。
• MARD 英文名称、Perler 103 / Hama 92 / Artkal S 199 的色值与英文名
  来源：MakeBead craft-color-codes（${CRAFT_REPO}），数据许可 CC BY 4.0（${CC_BY_URL}）。
  署名（CC BY 4.0 要求）：Color data: craft-color-codes by MakeBead (https://makebead.com)。
  修改说明：从原数据提取 Perler 103 / Hama 92 / Artkal S 199 / MARD 英文名等子集，统一字段与 HEX 大小写，与 HansBug/pindou-color-data、maxcleme/beadcolors 合并，并推断部分特殊/透明标记。
  其中 Perler、Hama、Artkal S 与 Nabbi 的数值源自 maxcleme/beadcolors（${BEADCOLORS_REPO}），MIT License，Copyright © 2020 maxcleme。
• 跨品牌分析参考：Bitbead 比特拼豆（${BITBEAD_URL}），CC BY 4.0；仅作色号、材质口径与主流度对照，未直接复制其页面数据。
• MARD 291 扩展系列材质语义核对：pixel-beads MARD 拼豆色号大全（${PIXELBEADS_MARD_URL}）：P 珠光、Q 温变、R 果冻半透明、T 透明、Y 夜光、ZG 光变。

二、拼豆板规格
• MakeBead 拼豆板尺寸计算器：${MAKEBEAD_PEGBOARD_URL}
• mypindou 拼豆底板指南：${MYPINDOU_BASEBOARD_URL}
• PindouAI 拼豆尺寸与模板换算指南：${PINDOUAI_BOARD_URL}
板型尺寸按“钉数 × 钉距”换算（5mm 板 5.0 mm/钉、2.6mm 板 2.6 mm/钉、10mm 板 10 mm/钉），不含外框；实物外框通常比钉位区大 1–2 cm。

三、默认配色口径
• 自动配色只使用可配色（matchable）色号：排除 special（特殊材质/效果色）、transparent（透明/半透明）、unidentified（无法确认色号）后剩余的颜色；特殊色与透明色可在选色面板中手动启用。
• MARD 291 的 P/Q/R/T/Y/ZG 共 70 色标为 special（P 珠光 23、Q 温变 5、R 果冻 28、T 透明 1、Y 夜光 5、ZG 光变 8），其中 T1 同时标 transparent；MARD 221 与 MARD 291 的前 221 色完全一致，221 色全部可配色。
${domesticSpecial.join('\n')}
• Artkal C 系列：CG/CP 14 色为特殊材质（special），CT 9 色透明（transparent）；Artkal M 系列 MH1 透明（transparent）；C197+M221 合并后共 14 special + 10 transparent，394 色可配色。
• Artkal S 系列：SG 夜光、SL 闪光、SN 霓虹、SP 珠光与 S63 Metallic Gold 共 20 色标 special；ST 透明 6 色标 transparent；173 色可配色。
• Perler：N01 Neon Blue 标 special，其余 102 色可配色。
• Hama：Transparent/Clear/Translucent 10 色标 transparent；Glow in the Dark 3 色、金属 H61–H63、Pearl H64、Neon 6 色、Fluorescent 4 色共 17 色标 special；其余 65 色可配色。

四、已知差异与限制
• MARD 221 两套公开 HEX：mard-221-github 与 mard-221-alfonse-doudou 在 144 个色号上一致、77 个不同；本应用采用前者，保证 MARD 221 ⊂ MARD 291（code 与 HEX 完全一致）。
• COCO 与 MARD 是两套不同的编号体系与不同的色集：COCO 与 MARD 221 仅 2 色 HEX 重合（A01、L14 的 #FFFFFF ↔ MARD H2）；与 MARD 291 共 61 个 HEX（62 对色号）重合，其中 60 对落在 MARD 291 的 P/Q/R/T/Y/ZG 特殊系列、2 对为 #FFFFFF。所有重合色号的 code 均不相同，两套色号不可平移或互换；COCO 特殊色识别为部分识别（60/291），不可视为完整材质判定。漫漫/盼盼/咪小窝的色值集合基本可视为 MARD 色集，但编号同样独立。
• 漫漫修正了 5 处上游错标色号（A8/A9/A20/G1/Q1），HEX/RGB 保持原始采样值。
• Artkal C/M 的 CG/CP/CT/MH1 官方未发布 RGB 数值：CG/CP/CT 为官方色卡图采样参考值，MH1 为显示占位 #FFFFFF；原始透明色带 alpha（如 #C6C6D280），本应用仅保留 RGB 三通道并置 transparent=true，alpha 不代表官方透光率。
• 同色重复（保留条目、仅色号唯一）：COCO #FFFFFF(A01/L14)、#FFFDF7(A03/A11)；漫漫 #D093BC(S8/S9)；Artkal M 221 #FFFFFF(MH1/MH2)；Artkal 418 因 C/M 合并，#FFFFFF(C01/MH1/MH2) 与 #000000(C02/MH7) 重复。
• RGB/HEX 为屏幕参考值，不是分光测色结果；同一色号在不同屏幕、批次、光线与熨烫状态下观感不同，特殊材质（珠光/温变/光变/夜光/果冻/透明）尤其无法用单一 HEX 表示。采购请以实物色卡为准。
• 豆径：MARD 以 2.6mm 小豆常用，同时有 5mm 口径，以实际商品豆径为准；COCO/漫漫/盼盼/咪小窝以 2.6mm 小豆常用；Artkal C/M 为 2.6mm、S 为 5mm；Perler/Hama 为 5mm。国内部分渠道如出现 5mm 版本，以商品豆径为准。
• 品牌名称与色号归各品牌所有；本应用与 MARD、COCO、漫漫、盼盼、咪小窝、Artkal、Perler、Hama 等品牌无关联，也未获其官方认证。`;
}

/* ------------------------------------------------------------------ 读取原始数据 */

async function loadPindou(id) {
  const file = join(RAW_DIR, id, 'colors.json');
  if (existsSync(file)) {
    const text = readFileSync(file, 'utf8');
    return { text, sha256: sha256(text), path: `_research/palettes/${id}/colors.json`, downloaded: false };
  }
  if (NO_DOWNLOAD) {
    throw new Error(`缺少原始数据 ${file}；去掉 --no-download 或先下载 pindou-color-data。`);
  }
  const url = `${PINDOU_CDN}/${id}/colors.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`下载失败 ${url}：HTTP ${res.status}`);
  const text = await res.text();
  JSON.parse(text); // 提前校验 JSON
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text, 'utf8');
  return { text, sha256: sha256(text), path: `_research/palettes/${id}/colors.json`, downloaded: true };
}

function loadCraft(fileName) {
  const file = join(CRAFT_DIR, fileName);
  if (!existsSync(file)) {
    throw new Error(
      `缺少 craft-color-codes 原始数据 ${file}。请确认已解压 craft-color-codes 到 _research/craft-color-codes/（见 _research/craft-color-codes-1.1.0.tgz），或执行 npm pack / tar 解压后重试。`,
    );
  }
  const text = readFileSync(file, 'utf8');
  return { json: JSON.parse(text), sha256: sha256(text), path: `_research/craft-color-codes/package/data/json/${fileName}` };
}

/* ------------------------------------------------------------------ 色卡清洗 */

/** 计算名称：MARD 用 craft 同 code 的英文描述名；craft 色卡用自带英文名；其余用 code。 */
function resolveName(spec, raw, code, ctx) {
  if (spec.kind === 'craft') {
    const n = String(raw.name ?? '').trim();
    return n || code;
  }
  if (spec.names?.kind === 'craft') {
    return ctx.craftNames[spec.names.file]?.get(code) ?? code;
  }
  return code;
}

function resolveGroup(spec, raw, code) {
  if (spec.kind === 'craft') return prefixOf(code);
  const g = raw.group == null ? '' : String(raw.group).trim();
  return g || prefixOf(code);
}

function classifyColor(spec, raw, norm, ctx) {
  let special = false;
  let transparent = false;
  let unidentified = false;
  let originalCode;

  if (raw.unidentified === true) {
    unidentified = true;
    if (raw.original_code !== undefined && raw.original_code !== null) {
      originalCode = String(raw.original_code);
    }
  }
  // 来源显式透明标记 / 原始 HEX 带 alpha（#RRGGBBAA）
  if (raw.transparency === 'transparent' || norm.hasAlpha) transparent = true;

  const rules = spec.rules ?? {};
  if ((rules.specialGroups ?? []).includes(norm.group)) special = true;
  if ((rules.transparentGroups ?? []).includes(norm.group)) transparent = true;
  if ((rules.specialCodes ?? []).includes(norm.code)) special = true;
  if ((rules.transparentCodes ?? []).includes(norm.code)) transparent = true;

  if (spec.keywords) {
    if (KEYWORD_SPECIAL.test(norm.name)) special = true;
    if (KEYWORD_TRANSPARENT.test(norm.name)) transparent = true;
  }

  // 国内色卡：按与 MARD 291 特殊系列 HEX 等价推断（COCO 另含 L/M/N/S/W 组补色）
  if (ctx.markMardSpecials && spec.mardSpecialEquiv) {
    if (spec.mardSpecialEquiv.hex && ctx.mardSpecialHex.has(norm.hex)) special = true;
    if ((spec.mardSpecialEquiv.groups ?? []).includes(norm.group)) special = true;
  }

  return { special, transparent, unidentified, originalCode };
}

function sortColors(colors, spec) {
  const groupRank = new Map((spec.groupOrder ?? []).map((g, i) => [g, i]));
  const numericRank = (code) => (/^\d+$/.test(code) ? 0 : /^ZG/i.test(code) ? 1 : 2);
  return [...colors].sort((a, b) => {
    if (spec.sortMode === 'numericFirst') {
      const ra = numericRank(a.code);
      const rb = numericRank(b.code);
      if (ra !== rb) return ra - rb;
      if (ra === 0) return Number(a.code) - Number(b.code);
      return naturalCompare(a.code, b.code);
    }
    if (groupRank.size > 0) {
      const ga = groupRank.has(a.group) ? groupRank.get(a.group) : 999;
      const gb = groupRank.has(b.group) ? groupRank.get(b.group) : 999;
      if (ga !== gb) return ga - gb;
    }
    return naturalCompare(a.code, b.code);
  });
}

function buildPalette(spec, rawColors, ctx) {
  const seen = new Set();
  const colors = [];
  for (const raw of rawColors) {
    if (!raw || typeof raw !== 'object') throw new Error(`${spec.id}: 原始颜色条目不是对象`);
    const code = String(raw.code ?? '').trim();
    if (!code) throw new Error(`${spec.id}: 存在空色号`);
    if (seen.has(code)) throw new Error(`${spec.id}: 色号重复 ${code}`);
    seen.add(code);

    const label = `${spec.id}/${code}`;
    const name = resolveName(spec, raw, code, ctx);
    const { hex, hasAlpha } = normalizeHex(raw.hex, label);
    const rgb = normalizeRgb(raw.rgb, hex, label);
    const group = resolveGroup(spec, raw, code);
    const flags = classifyColor(spec, raw, { code, name, hex, rgb, group, hasAlpha }, ctx);

    const color = {
      code,
      name,
      hex,
      rgb,
      group,
      special: flags.special,
      transparent: flags.transparent,
      unidentified: flags.unidentified,
    };
    if (flags.originalCode !== undefined) color.originalCode = flags.originalCode;
    if (spec.skuFromRaw) {
      const sku = String(raw.sku ?? '').trim();
      if (!sku) throw new Error(`${label}: 缺少 SKU`);
      color.sku = sku;
    }
    colors.push(color);
  }

  const sorted = sortColors(colors, spec);
  const matchableCount = sorted.filter((c) => !c.special && !c.transparent && !c.unidentified).length;
  const special = sorted.filter((c) => c.special).length;
  const transparent = sorted.filter((c) => c.transparent).length;
  const unidentified = sorted.filter((c) => c.unidentified).length;
  const counts = { total: sorted.length, matchable: matchableCount, special, transparent, unidentified };

  const description =
    typeof spec.description === 'function'
      ? spec.description({ ...counts, markMardSpecials: ctx.markMardSpecials })
      : spec.description;

  return {
    meta: {
      id: spec.id,
      brand: spec.brand,
      name: spec.name,
      shortName: spec.shortName,
      count: sorted.length,
      matchableCount,
      beadSize: spec.beadSize,
      beadSizeNote: spec.beadSizeNote,
      tier: spec.tier,
      description,
      sourceLabel: spec.sourceLabel,
      sourceUrl: spec.sourceUrl,
      license: spec.license,
    },
    comment: typeof spec.comment === 'function' ? spec.comment() : spec.comment,
    colors: sorted,
    counts,
  };
}

/* ------------------------------------------------------------------ 报告与校验 */

function duplicateHexGroups(colors) {
  const byHex = new Map();
  for (const c of colors) {
    if (!byHex.has(c.hex)) byHex.set(c.hex, []);
    byHex.get(c.hex).push(c.code);
  }
  return [...byHex.entries()]
    .filter(([, codes]) => codes.length > 1)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([hex, codes]) => ({ hex, codes: codes.slice().sort(naturalCompare) }));
}

function groupCounts(colors) {
  const out = {};
  for (const c of colors) out[c.group] = (out[c.group] ?? 0) + 1;
  return out;
}

function buildReport(palettes, ctx, rawMeta) {
  const byId = Object.fromEntries(palettes.map((p) => [p.meta.id, p]));
  const m221 = byId['mard-221'];
  const m291 = byId['mard-291'];
  const coco = byId['coco-291'];

  // MARD 221 ⊂ MARD 291（code/hex）
  const m291Map = new Map(m291.colors.map((c) => [c.code, c]));
  let missingIn291 = 0;
  let hexMismatch = 0;
  for (const c of m221.colors) {
    const x = m291Map.get(c.code);
    if (!x) missingIn291++;
    else if (x.hex !== c.hex) hexMismatch++;
  }
  const mardSubset = {
    compared: m221.colors.length,
    missingIn291,
    hexMismatch,
    extraIn291: m291.colors.length - m221.colors.length,
    extraAllSpecial: m291.colors.filter((c) => !m221.colors.some((x) => x.code === c.code)).every((c) => c.special),
  };

  // MARD 221 对照版（alfonse-doudou）：仅作差异统计，不进入 PALETTES
  const altColors = ctx.pindouRaw['mard-221-alfonse-doudou'].colors;
  const altMap = new Map(altColors.map((c) => [String(c.code).trim(), String(c.hex).trim().toUpperCase().slice(0, 7)]));
  const diffByGroup = {};
  const diffCodes = [];
  let altSame = 0;
  for (const c of m221.colors) {
    const a = altMap.get(c.code);
    if (a === c.hex) altSame++;
    else {
      diffByGroup[c.group] = (diffByGroup[c.group] ?? 0) + 1;
      diffCodes.push(c.code);
    }
  }
  const mard221Alternate = {
    comparedWith: 'mard-221-alfonse-doudou',
    compared: m221.colors.length,
    sameHex: altSame,
    differentHex: diffCodes.length,
    differentByGroup: diffByGroup,
    differentCodes: diffCodes,
    note: '两套均为 MARD 221 公开版本；本应用采用 mard-221-github 以保持 MARD 221 ⊂ MARD 291。',
  };

  // COCO 291 vs MARD 291：两套独立编号体系，仅部分 HEX 重合
  const cocoHexMap = new Map();
  for (const c of coco.colors) {
    if (!cocoHexMap.has(c.hex)) cocoHexMap.set(c.hex, []);
    cocoHexMap.get(c.hex).push(c.code);
  }
  const mardHexMap = new Map();
  for (const c of m291.colors) {
    if (!mardHexMap.has(c.hex)) mardHexMap.set(c.hex, []);
    mardHexMap.get(c.hex).push(c.code);
  }
  const sharedHexes = [...cocoHexMap.keys()].filter((h) => mardHexMap.has(h)).sort();
  const sharedPairs = [];
  for (const hex of sharedHexes) {
    for (const cocoCode of cocoHexMap.get(hex).sort(naturalCompare)) {
      for (const mardCode of mardHexMap.get(hex).sort(naturalCompare)) {
        sharedPairs.push({ hex, cocoCode, mardCode });
      }
    }
  }
  const sharedSpecialPairs = sharedPairs.filter((p) => ctx.mardSpecialHex.has(p.hex)).length;
  const sameCodePairs = sharedPairs.filter((p) => p.cocoCode === p.mardCode).length;
  const cocoSpecialHexMatched = coco.colors.filter((c) => c.special && ctx.mardSpecialHex.has(c.hex)).length;
  const cocoSpecialGroupOnly = coco.colors.filter((c) => c.special && !ctx.mardSpecialHex.has(c.hex)).map((c) => c.code);
  const cocoVsMard291 = {
    note: 'COCO 与 MARD 291 是两套不同的编号体系；仅部分 HEX 重合，重合色号的 code 均不相同，不作色号平移或互换。',
    cocoUniqueHex: cocoHexMap.size,
    mardUniqueHex: mardHexMap.size,
    mardSpecialHexCount: ctx.mardSpecialHex.size,
    sharedUniqueHex: sharedHexes.length,
    sharedColorPairs: sharedPairs.length,
    sharedPairsInMardSpecial: sharedSpecialPairs,
    sameCodePairs,
    cocoSpecialHexMatched,
    cocoSpecialGroupOnly,
    sharedPairs,
  };

  // Artkal 418 = C197 ∪ M221
  const c197 = byId['artkal-c-197'];
  const artkalM221 = byId['artkal-m-221'];
  const a418 = byId['artkal-418'];
  const cMap = new Map(c197.colors.map((c) => [c.code, c]));
  const mmMap = new Map(artkalM221.colors.map((c) => [c.code, c]));
  const a418Map = new Map(a418.colors.map((c) => [c.code, c]));
  let unionMissing = 0;
  let unionHexMismatch = 0;
  for (const c of a418.colors) {
    const ref = cMap.get(c.code) ?? mmMap.get(c.code);
    if (!ref) unionMissing++;
    else if (ref.hex !== c.hex) unionHexMismatch++;
  }
  const artkal418 = {
    total: a418.colors.length,
    c197: c197.colors.length,
    m221: artkalM221.colors.length,
    cCodesMissingIn418: [...cMap.keys()].filter((k) => !a418Map.has(k)).length,
    mCodesMissingIn418: [...mmMap.keys()].filter((k) => !a418Map.has(k)).length,
    overlappingCodes: [...cMap.keys()].filter((k) => mmMap.has(k)).length,
    unionMissing,
    unionHexMismatch,
  };

  // Artkal M 221 与 MARD 221 的色号映射关系（M + MARD code；HEX 不同）
  const mard221ByCode = new Map(m221.colors.map((c) => [c.code, c]));
  let mMappingFound = 0;
  const mSameHex = [];
  for (const c of artkalM221.colors) {
    const src = mard221ByCode.get(c.code.slice(1));
    if (src) {
      mMappingFound++;
      if (src.hex === c.hex) mSameHex.push({ mardCode: src.code, artkalCode: c.code, hex: c.hex });
    }
  }
  const artkalMMapping = {
    note: 'Artkal M 221 的色号 = "M" + MARD 221 色号（如 MA1↔A1、MM1↔M1），但 HEX 为 Artkal 官方 M 系列色值，与 MARD 221 仅 1 色同 HEX。',
    mappedCodes: mMappingFound,
    sameHex: mSameHex,
  };

  // 特殊色推断明细
  const specialInference = {};
  for (const id of ['coco-291', 'manman-278', 'panpan-289', 'mixiaowo-290']) {
    const p = byId[id];
    const specialColors = p.colors.filter((c) => c.special);
    specialInference[id] = {
      markMardSpecials: ctx.markMardSpecials,
      special: specialColors.length,
      matchable: p.meta.matchableCount,
      hexMatched: specialColors.filter((c) => ctx.mardSpecialHex.has(c.hex)).length,
      groupOnly: specialColors.filter((c) => !ctx.mardSpecialHex.has(c.hex)).map((c) => c.code),
      method:
        id === 'coco-291'
          ? '与 MARD 291 特殊系列（P/Q/R/T/Y/ZG）HEX 精确重合；COCO 为部分识别（60/291），其余 231 色无法判断材质'
          : '与 MARD 291 特殊系列（P/Q/R/T/Y/ZG）HEX 完全相同',
      caveat: '按 HEX 等价推断，非品牌官方材质声明；只表示颜色/效果接近，不代表色号体系相同或可平移；可在选色面板手动启用。',
    };
  }

  // 重复 HEX
  const duplicateHex = {};
  for (const p of palettes) {
    const dup = duplicateHexGroups(p.colors);
    if (dup.length) duplicateHex[p.meta.id] = dup;
  }

  // 分套统计
  const stats = {};
  for (const p of palettes) {
    stats[p.meta.id] = {
      count: p.colors.length,
      matchableCount: p.meta.matchableCount,
      special: p.colors.filter((c) => c.special).length,
      transparent: p.colors.filter((c) => c.transparent).length,
      unidentified: p.colors.filter((c) => c.unidentified).length,
      uniqueHex: new Set(p.colors.map((c) => c.hex)).size,
      groups: groupCounts(p.colors),
    };
  }
  const totals = {
    palettes: palettes.length,
    colors: palettes.reduce((n, p) => n + p.colors.length, 0),
    matchable: palettes.reduce((n, p) => n + p.meta.matchableCount, 0),
    special: palettes.reduce((n, p) => n + p.colors.filter((c) => c.special).length, 0),
    transparent: palettes.reduce((n, p) => n + p.colors.filter((c) => c.transparent).length, 0),
    unidentified: palettes.reduce((n, p) => n + p.colors.filter((c) => c.unidentified).length, 0),
    bothSpecialAndTransparent: palettes.reduce(
      (n, p) => n + p.colors.filter((c) => c.special && c.transparent).length,
      0,
    ),
  };

  return {
    markMardSpecials: ctx.markMardSpecials,
    totals,
    stats,
    mardSubset,
    mard221Alternate,
    cocoVsMard291,
    artkal418,
    artkalMMapping,
    specialInference,
    duplicateHex,
    raw: rawMeta,
  };
}

/* ------------------------------------------------------------------ 校验 */

function validateAll(palettes, report) {
  const errors = [];
  const check = (cond, msg) => {
    if (!cond) errors.push(msg);
  };
  const byId = Object.fromEntries(palettes.map((p) => [p.meta.id, p]));

  // 1) 期望计数与元数据
  for (const spec of PALETTE_SPECS) {
    const p = byId[spec.id];
    if (!p) {
      errors.push(`缺少色卡 ${spec.id}`);
      continue;
    }
    const c = p.counts;
    const exp = spec.expected;
    check(
      c.total === exp.total,
      `${spec.id}: total 期望 ${exp.total}，实际 ${c.total}`,
    );
    check(
      c.matchable === exp.matchable,
      `${spec.id}: matchable 期望 ${exp.matchable}，实际 ${c.matchable}`,
    );
    check(c.special === exp.special, `${spec.id}: special 期望 ${exp.special}，实际 ${c.special}`);
    check(
      c.transparent === exp.transparent,
      `${spec.id}: transparent 期望 ${exp.transparent}，实际 ${c.transparent}`,
    );
    check(
      c.unidentified === exp.unidentified,
      `${spec.id}: unidentified 期望 ${exp.unidentified}，实际 ${c.unidentified}`,
    );
    check(p.meta.count === p.colors.length, `${spec.id}: count 与 colors.length 不一致`);
    check(
      p.meta.matchableCount === p.colors.filter((x) => !x.special && !x.transparent && !x.unidentified).length,
      `${spec.id}: matchableCount 计算不一致`,
    );
    if (p.meta.matchableCount <= 0 || p.meta.matchableCount > p.meta.count) {
      errors.push(`${spec.id}: matchableCount 不在合理范围`);
    }
    for (const key of ['brand', 'name', 'shortName', 'beadSize', 'beadSizeNote', 'tier', 'description', 'sourceLabel', 'sourceUrl', 'license']) {
      check(typeof p.meta[key] === 'string' && p.meta[key].length > 0, `${spec.id}: 元数据 ${key} 为空`);
    }
    check(/^https:\/\//.test(p.meta.sourceUrl), `${spec.id}: sourceUrl 应为 https`);
  }
  check(
    palettes.map((p) => p.meta.id).join(',') === PALETTE_SPECS.map((s) => s.id).join(','),
    'PALETTES 顺序/集合与定义不一致',
  );
  check(new Set(palettes.map((p) => p.meta.id)).size === palettes.length, '色卡 id 重复');

  // 2) 每个颜色：唯一码、HEX、RGB、字段、计数
  for (const p of palettes) {
    const seen = new Set();
    for (const c of p.colors) {
      const label = `${p.meta.id}/${c.code}`;
      if (seen.has(c.code)) errors.push(`${label}: 色号重复`);
      seen.add(c.code);
      check(/^#[0-9A-F]{6}$/.test(c.hex), `${label}: HEX 非法 ${c.hex}`);
      const expectedRgb = hexToRgb(c.hex);
      check(
        Array.isArray(c.rgb) &&
          c.rgb.length === 3 &&
          c.rgb.every((v, i) => Number.isInteger(v) && v >= 0 && v <= 255 && v === expectedRgb[i]),
        `${label}: rgb 与 hex 不一致`,
      );
      check(typeof c.name === 'string' && c.name.length > 0, `${label}: name 为空`);
      check(typeof c.group === 'string' && c.group.length > 0, `${label}: group 为空`);
      for (const flag of ['special', 'transparent', 'unidentified']) {
        check(typeof c[flag] === 'boolean', `${label}: ${flag} 应为 boolean`);
      }
      if (c.unidentified) {
        check(c.originalCode !== undefined, `${label}: unidentified 缺少 originalCode`);
      } else {
        check(c.originalCode === undefined, `${label}: 非 unidentified 不应带 originalCode`);
      }
    }
    check(seen.size === p.colors.length, `${p.meta.id}: 色号不唯一`);
  }

  // 3) 各套特殊/透明/未识别标记的抽查
  const mard291 = byId['mard-291'];
  const mardSpecialGroups = new Set(MARD_SPECIAL_GROUPS);
  for (const c of mard291.colors) {
    check(c.special === mardSpecialGroups.has(c.group), `mard-291/${c.code}: 特殊色标记与分组不符`);
    check(c.transparent === (c.code === 'T1'), `mard-291/${c.code}: transparent 应仅 T1`);
  }
  check(mard291.colors.filter((c) => c.special).length === 70, 'mard-291: special 应为 70');
  check(mard291.colors.filter((c) => c.transparent).length === 1, 'mard-291: transparent 应仅 T1');

  const mard221 = byId['mard-221'];
  check(
    mard221.colors.every((c) => !c.special && !c.transparent && !c.unidentified),
    'mard-221: 全部 221 色应可配色',
  );

  const c197 = byId['artkal-c-197'];
  for (const c of c197.colors) {
    const expectSpecial = c.group === 'CG' || c.group === 'CP';
    const expectTransparent = c.group === 'CT';
    check(c.special === expectSpecial, `artkal-c-197/${c.code}: special 标记不符`);
    check(c.transparent === expectTransparent, `artkal-c-197/${c.code}: transparent 标记不符`);
  }
  const m221 = byId['artkal-m-221'];
  check(
    m221.colors.filter((c) => c.transparent).map((c) => c.code).join(',') === 'MH1',
    'artkal-m-221: transparent 应仅 MH1',
  );
  check(m221.colors.every((c) => !c.special), 'artkal-m-221: 不应有 special');
  const a418 = byId['artkal-418'];
  check(
    a418.colors.filter((c) => c.special).map((c) => c.code).sort(naturalCompare).join(',') ===
      c197.colors.filter((c) => c.special).map((c) => c.code).sort(naturalCompare).join(','),
    'artkal-418: special 集合应与 C197 一致',
  );
  check(
    a418.colors.filter((c) => c.transparent).map((c) => c.code).sort(naturalCompare).join(',') ===
      [...c197.colors.filter((c) => c.transparent).map((c) => c.code), 'MH1'].sort(naturalCompare).join(','),
    'artkal-418: transparent 集合应为 CT01–CT09 + MH1',
  );

  // Artkal S：预期特殊/透明精确集合
  const artkalS = byId['artkal-s-199'];
  const expectArtkalSSpecial = [
    ...Array.from({ length: 3 }, (_, i) => `SG${i + 1}`),
    ...Array.from({ length: 4 }, (_, i) => `SL${i + 1}`),
    ...Array.from({ length: 4 }, (_, i) => `SN${i + 1}`),
    ...Array.from({ length: 8 }, (_, i) => `SP${i + 1}`),
    'S63',
  ].sort(naturalCompare).join(',');
  check(
    artkalS.colors.filter((c) => c.special).map((c) => c.code).sort(naturalCompare).join(',') === expectArtkalSSpecial,
    'artkal-s-199: special 集合应为 SG/SL/SN/SP + S63',
  );
  const expectArtkalSTransparent = Array.from({ length: 6 }, (_, i) => `ST${i + 1}`).sort(naturalCompare).join(',');
  check(
    artkalS.colors.filter((c) => c.transparent).map((c) => c.code).sort(naturalCompare).join(',') ===
      expectArtkalSTransparent,
    'artkal-s-199: transparent 集合应为 ST1–ST6',
  );
  check(artkalS.colors.find((c) => c.code === 'S41')?.special === false, 'artkal-s-199: S41 Copper 不应为特殊色');
  check(artkalS.colors.find((c) => c.code === 'S42')?.special === false, 'artkal-s-199: S42 Silver 不应为特殊色');

  // Perler：仅 N01 特殊，无透明，全部带 SKU
  const perler = byId['perler'];
  check(
    perler.colors.filter((c) => c.special).map((c) => c.code).join(',') === 'N01',
    'perler: special 应仅 N01',
  );
  check(perler.colors.every((c) => !c.transparent && !c.unidentified), 'perler: 不应有透明/未识别');
  check(
    perler.colors.every((c) => typeof c.sku === 'string' && /^80-\d+$/.test(c.sku)),
    'perler: 所有颜色应带 80-xxxxx SKU',
  );

  // Hama：预期特殊/透明精确集合
  const hama = byId['hama'];
  const expectHamaSpecial = [
    'H32', 'H34', 'H35', 'H36', 'H37', 'H38', // Neon
    'H39', 'H40', 'H41', 'H42', // Fluorescent
    'H55', 'H56', 'H57', // Glow in the Dark
    'H61', 'H62', 'H63', // Metallic (Gold / Silver / Bronze)
    'H64', // Pearl
  ].sort(naturalCompare).join(',');
  check(
    hama.colors.filter((c) => c.special).map((c) => c.code).sort(naturalCompare).join(',') === expectHamaSpecial,
    'hama: special 集合不符（Neon/Fluorescent/Glow/Metallic/Pearl）',
  );
  const expectHamaTransparent = ['H13', 'H14', 'H15', 'H16', 'H19', 'H24', 'H25', 'H72', 'H73', 'H74']
    .sort(naturalCompare)
    .join(',');
  check(
    hama.colors.filter((c) => c.transparent).map((c) => c.code).sort(naturalCompare).join(',') ===
      expectHamaTransparent,
    'hama: transparent 集合不符（Transparent/Clear/Translucent）',
  );
  check(hama.colors.find((c) => c.code === 'H77')?.special === false, 'hama: H77 Cloudy White 不应为特殊色');
  check(hama.colors.find((c) => c.code === 'H43')?.special === false, 'hama: H43 Pastel Yellow 不应为特殊色');

  // 国内特殊色等价推断（默认开启）
  const mardSpecialHex = new Set(
    mard291.colors.filter((c) => c.special).map((c) => c.hex),
  );
  check(mardSpecialHex.size === 70, `MARD 291 特殊色 HEX 应 70 个，实际 ${mardSpecialHex.size}`);
  for (const id of ['coco-291', 'manman-278', 'panpan-289', 'mixiaowo-290']) {
    const p = byId[id];
    const specialHexMatched = p.colors.filter((c) => c.special && mardSpecialHex.has(c.hex)).length;
    if (MARK_MARD_SPECIALS) {
      for (const c of p.colors) {
        if (mardSpecialHex.has(c.hex)) {
          check(c.special === true, `${id}/${c.code}: HEX ${c.hex} 与 MARD 291 特殊系列相同，应标 special`);
        }
      }
    } else {
      check(specialHexMatched === 0, `${id}: 关闭推断时不应有基于 HEX 的 special`);
    }
    // 未识别色号固定为 UNKNOWN-01~04
    const unk = p.colors.filter((c) => c.unidentified).map((c) => c.code).sort(naturalCompare);
    if (id === 'panpan-289' || id === 'mixiaowo-290') {
      check(unk.join(',') === 'UNKNOWN-01,UNKNOWN-02,UNKNOWN-03,UNKNOWN-04', `${id}: unidentified 应为 UNKNOWN-01~04`);
      for (const c of p.colors.filter((x) => x.unidentified)) {
        check(c.originalCode === '-' && c.name === c.code, `${id}/${c.code}: UNKNOWN 字段不符`);
        check(!c.special && !c.transparent, `${id}/${c.code}: UNKNOWN 不应标 special/transparent`);
      }
    } else {
      check(unk.length === 0, `${id}: 不应有 unidentified`);
    }
  }
  const coco = byId['coco-291'];
  if (MARK_MARD_SPECIALS) {
    check(coco.colors.filter((c) => c.special).length === 60, 'coco-291: special 应为 60（与 MARD 291 特殊系列 HEX 精确重合）');
    for (const c of coco.colors) {
      check(c.special === mardSpecialHex.has(c.hex), `coco-291/${c.code}: special 应仅由 HEX 等价决定`);
    }
    check(coco.colors.find((c) => c.code === 'A01')?.special === false, 'coco-291: A01 不应为特殊色');
    check(coco.colors.find((c) => c.code === 'GB1')?.special === false, 'coco-291: GB1 不应为特殊色');
    check(coco.colors.find((c) => c.code === 'L14')?.special === false, 'coco-291: L14（#FFFFFF）不应为特殊色');
    check(coco.colors.find((c) => c.code === 'W1')?.special === false, 'coco-291: W1 不应为特殊色');
  } else {
    check(coco.colors.filter((c) => c.special).length === 0, 'coco-291: 关闭推断时不应有 special');
  }

  // 4) MARD 221 ⊂ MARD 291
  check(report.mardSubset.missingIn291 === 0, 'MARD 291 缺少 MARD 221 色号');
  check(report.mardSubset.hexMismatch === 0, 'MARD 221 与 MARD 291 前 221 色 HEX 不一致');
  check(report.mardSubset.extraIn291 === 70, 'MARD 291 应比 MARD 221 多 70 色');
  check(report.mardSubset.extraAllSpecial, 'MARD 291 多出的 70 色应全部为 special');

  // 5) COCO vs MARD 291：两套编号体系，仅部分 HEX 重合；不作同色异码/色号平移
  const overlap = report.cocoVsMard291;
  check(overlap.sharedUniqueHex === 61, `COCO 与 MARD 291 共享 HEX 应为 61，实际 ${overlap.sharedUniqueHex}`);
  check(overlap.sharedColorPairs === 62, `COCO 与 MARD 291 共享色号对应为 62，实际 ${overlap.sharedColorPairs}`);
  check(overlap.sameCodePairs === 0, 'COCO 与 MARD 291 重合色对的 code 不应相同');
  check(overlap.sharedPairsInMardSpecial === 60, '重合色对中应有 60 对落在 MARD 291 特殊系列');
  check(
    overlap.cocoSpecialHexMatched === (MARK_MARD_SPECIALS ? 60 : 0),
    `COCO 特殊色应为 ${MARK_MARD_SPECIALS ? 60 : 0}，实际 ${overlap.cocoSpecialHexMatched}`,
  );
  check(overlap.cocoSpecialGroupOnly.length === 0, 'COCO 特殊色应全部来自 HEX 精确重合，不应有分组补色');
  if (MARK_MARD_SPECIALS) {
    for (const p of overlap.sharedPairs) {
      const c = coco.colors.find((x) => x.code === p.cocoCode);
      if (mardSpecialHex.has(p.hex)) {
        check(c?.special === true, `coco-291/${p.cocoCode}: 与 MARD 特殊系列重合的 HEX ${p.hex} 应标 special`);
      } else {
        check(c?.special === false, `coco-291/${p.cocoCode}: 与 MARD 常规色重合的 HEX ${p.hex} 不应标 special`);
      }
    }
  }
  check(coco.colors.find((c) => c.code === 'A01')?.hex !== mard221.colors.find((c) => c.code === 'A1')?.hex, 'COCO A01 与 MARD A1 不应同色（编号体系不同）');
  const cocoMard221Hex = new Set(mard221.colors.map((c) => c.hex));
  const cocoMard221Overlap = coco.colors.filter((c) => cocoMard221Hex.has(c.hex));
  check(
    cocoMard221Overlap.length === 2 && cocoMard221Overlap.every((c) => c.hex === '#FFFFFF'),
    `COCO 与 MARD 221 应仅 2 色重合（均为 #FFFFFF），实际 ${cocoMard221Overlap.length} 色`,
  );

  // 6) MARD 221 两版差异
  check(report.mard221Alternate.differentHex === 77, `MARD 221 两版差异应为 77，实际 ${report.mard221Alternate.differentHex}`);
  check(report.mard221Alternate.sameHex === 144, `MARD 221 两版一致应为 144，实际 ${report.mard221Alternate.sameHex}`);

  // 7) Artkal 418 合并关系
  check(report.artkal418.total === 418, 'Artkal 418: 总数应为 418');
  check(report.artkal418.c197 === 197 && report.artkal418.m221 === 221, 'Artkal 418: 组成数量不符');
  check(report.artkal418.overlappingCodes === 0, 'Artkal C197 与 M221 色号不应重叠');
  check(report.artkal418.cCodesMissingIn418 === 0, 'Artkal 418 缺少 C197 色号');
  check(report.artkal418.mCodesMissingIn418 === 0, 'Artkal 418 缺少 M221 色号');
  check(report.artkal418.unionMissing === 0, 'Artkal 418 存在来源外色号');
  check(report.artkal418.unionHexMismatch === 0, 'Artkal 418 与 C197/M221 同码 HEX 不一致');

  // 8) Artkal M 221 ↔ MARD 221 色号映射（仅结构对照）
  check(report.artkalMMapping.mappedCodes === 221, 'Artkal M 221 应全部可映射到 MARD 221 色号结构');
  check(report.artkalMMapping.sameHex.length === 1, `Artkal M 221 与 MARD 221 同 HEX 应仅 1 色，实际 ${report.artkalMMapping.sameHex.length}`);

  // 9) 重复 HEX 抽查
  const dupKey = (id) =>
    (report.duplicateHex[id] ?? []).map((d) => `${d.hex}:${d.codes.join('/')}`).join(' | ');
  check(dupKey('coco-291') === '#FFFDF7:A03/A11 | #FFFFFF:A01/L14', `COCO 重复 HEX 不符：${dupKey('coco-291')}`);
  check(dupKey('manman-278') === '#D093BC:S8/S9', `漫漫 重复 HEX 不符：${dupKey('manman-278')}`);
  check(dupKey('artkal-m-221') === '#FFFFFF:MH1/MH2', `Artkal M 221 重复 HEX 不符：${dupKey('artkal-m-221')}`);
  check(
    dupKey('artkal-418') === '#000000:C02/MH7 | #FFFFFF:C01/MH1/MH2',
    `Artkal 418 重复 HEX 不符：${dupKey('artkal-418')}`,
  );
  for (const id of ['mard-221', 'mard-291', 'panpan-289', 'mixiaowo-290', 'artkal-c-197', 'artkal-s-199', 'perler', 'hama']) {
    check((report.duplicateHex[id] ?? []).length === 0, `${id}: 不应有重复 HEX`);
  }

  // 10) 板型校验
  const expectedBoards = [
    ['5mm-14', 14, 14, 5, 5],
    ['5mm-29', 29, 29, 5, 5],
    ['5mm-49x69', 49, 69, 5, 5],
    ['2.6-28', 28, 28, 2.6, 2.6],
    ['2.6-50', 50, 50, 2.6, 2.6],
    ['2.6-52', 52, 52, 2.6, 2.6],
    ['2.6-57', 57, 57, 2.6, 2.6],
    ['2.6-78', 78, 78, 2.6, 2.6],
    ['2.6-104', 104, 104, 2.6, 2.6],
    ['10mm-12', 12, 12, 10, 10],
  ];
  check(BOARDS.map((b) => b.id).join(',') === expectedBoards.map((b) => b[0]).join(','), 'BOARDS id/顺序不符');
  for (const [id, cols, rows, pitch, diameter] of expectedBoards) {
    const b = BOARDS.find((x) => x.id === id);
    if (!b) {
      errors.push(`缺少板型 ${id}`);
      continue;
    }
    check(b.cols === cols && b.rows === rows, `${id}: 钉数应为 ${cols}×${rows}`);
    check(b.pitchMm === pitch && b.beadDiameterMm === diameter, `${id}: 钉距/豆径应为 ${pitch}/${diameter}`);
    const cat = pitch >= 8 ? '10mm' : pitch >= 4 ? '5mm' : '2.6mm';
    check(b.category === cat, `${id}: category 应为 ${cat}`);
    const idPrefix = cat === '2.6mm' ? '2.6-' : `${cat}-`;
    check(b.id.startsWith(idPrefix), `${id}: id 前缀应为 ${idPrefix}`);
    check(b.name.length > 0 && b.shortName.length > 0 && b.description.length > 0, `${id}: 名称/说明为空`);
    check(/^https:\/\//.test(b.sourceUrl ?? ''), `${id}: sourceUrl 应为 https`);
    check(typeof b.popular === 'boolean', `${id}: popular 应为 boolean`);
    if (cols !== rows) check(b.description.includes(`${cols}×${rows}`), `${id}: 说明应写明 ${cols}×${rows}`);
  }
  check(new Set(BOARDS.map((b) => b.id)).size === BOARDS.length, '板型 id 重复');
  check(BOARDS.find((b) => b.id === '5mm-29')?.popular === true, '5mm-29 应为 popular');
  check(BOARDS.find((b) => b.id === '2.6-52')?.popular === true, '2.6-52 应为 popular');
  check((BOARDS.find((b) => b.id === '2.6-57')?.name ?? '').includes('Hama / Artkal CB02'), '2.6-57 名称应写明 Hama / Artkal CB02');
  check((BOARDS.find((b) => b.id === '2.6-57')?.description ?? '').includes('Perler Mini 入门板实为 28×28'), '2.6-57 描述应注明 Perler Mini 入门板 28×28');

  // 11) 署名完整性
  const requiredUrls = [PINDOU_REPO, CRAFT_REPO, BEADCOLORS_REPO, BITBEAD_URL, PIXELBEADS_MARD_URL, MAKEBEAD_PEGBOARD_URL, MYPINDOU_BASEBOARD_URL, PINDOUAI_BOARD_URL];
  for (const url of requiredUrls) {
    check(ATTRIBUTIONS.some((a) => a.url === url), `ATTRIBUTIONS 缺少 ${url}`);
  }
  check(ATTRIBUTIONS.length >= 8, 'ATTRIBUTIONS 条目不足');
  for (const a of ATTRIBUTIONS) {
    check(a.name && a.url && a.license && a.note, `ATTRIBUTIONS 条目字段不完整：${a.name || a.url}`);
  }
  const text = buildDataSourcesText(MARK_MARD_SPECIALS);
  for (const needle of [
    'HansBug/pindou-color-data',
    'MIT License',
    'craft-color-codes',
    'CC BY 4.0',
    'Color data: craft-color-codes by MakeBead',
    'maxcleme/beadcolors',
    'Bitbead',
    'makebead.com/zh-Hans/perler-bead-pegboard',
    'mypindou.com/zh-tw/guides/baseboard',
    'pindouai.app/blog/pegboard-size-and-bead-count-guide',
    '以实际商品豆径为准',
    'MARD 221',
  ]) {
    check(text.includes(needle), `DATA_SOURCES_TEXT 缺少关键署名/说明：${needle}`);
  }
  check(!text.includes('同色异码'), 'DATA_SOURCES_TEXT 不应再使用“同色异码”表述 COCO/MARD');

  return errors;
}

/* ------------------------------------------------------------------ 输出渲染 */

const PALETTES_HEADER = `// SPDX-License-Identifier: MIT AND CC-BY-4.0
/**
 * 豆格 · 拼豆图纸转换器 — 色卡数据（运行时直接 import）
 *
 * 本文件由 \`scripts/build-data.mjs\` 自动生成，请勿手工编辑。
 * 修改数据请改 \`_research/palettes/\` 原始数据或脚本后运行 \`npm run data:build\`。
 *
 * 数据来源：
 * - 国内色卡（MARD 221/291、COCO 291、漫漫 278、盼盼 289、咪小窝 290、Artkal C197/M221/418）：
 *   HansBug/pindou-color-data（MIT License，Copyright © 2026 HansBug）
 * - Perler 103 / Hama 92 / Artkal S 199：MakeBead craft-color-codes（数据 CC BY 4.0；数值源自 maxcleme/beadcolors，MIT）
 * - MARD 221/291 英文描述名：MakeBead craft-color-codes（CC BY 4.0），仅用于同 code 的英文名，HEX/RGB 仍以 HansBug 主来源为准
 *
 * 约定：
 * - HEX 统一为 #RRGGBB 大写；rgb 与 hex 逐通道一致。原始 #RRGGBBAA 透明色的 alpha 已截断，由 transparent 标记表达。
 * - 自动配色默认只使用 !special && !transparent && !unidentified 的颜色（即 matchableCount）。
 * - MARD 291 的 P/Q/R/T/Y/ZG 为 special（T1 同时 transparent）；MARD 221 与其前 221 色逐色一致（code/HEX）。
 * - COCO/漫漫/盼盼/咪小窝的特殊色按“与 MARD 291 特殊系列 HEX 等价”推断（默认开启，可用 --no-mark-mard-specials 关闭），
 *   仅表示颜色/效果接近，不代表色号体系相同或可平移，亦非品牌官方材质声明；用户可在选色面板手动启用。
 *
 * 许可：本文件的选择/编排/字段结构为本项目原创（MIT，© 2026 ttxl314）；色卡数据保留上游许可
 * （HansBug MIT；MakeBead CC BY 4.0；maxcleme MIT），详见 LICENSING.md、THIRD_PARTY_NOTICES.md 与 licenses/。
 */
import type { Palette } from '../types';

export const DEFAULT_PALETTE_ID = 'mard-221';

export const PALETTES: Palette[] = [`;

function renderColor(c) {
  const parts = [
    `code: ${q(c.code)}`,
    `name: ${q(c.name)}`,
    `hex: ${q(c.hex)}`,
    `rgb: [${c.rgb.join(', ')}]`,
    `group: ${q(c.group)}`,
    `special: ${c.special}`,
    `transparent: ${c.transparent}`,
    `unidentified: ${c.unidentified}`,
  ];
  if (c.originalCode !== undefined) parts.push(`originalCode: ${q(c.originalCode)}`);
  if (c.sku !== undefined) parts.push(`sku: ${q(c.sku)}`);
  return `{ ${parts.join(', ')} }`;
}

function renderPalettesTs(built) {
  const lines = [PALETTES_HEADER];
  for (const [index, p] of built.entries()) {
    const m = p.meta;
    if (index > 0) lines.push('');
    if (p.comment) {
      for (const cl of String(p.comment).split('\n')) lines.push(`  // ${cl}`);
    }
    lines.push(`  // ── ${m.id} · ${m.name} · ${m.count} 色（可配色 ${m.matchableCount}）`);
    lines.push('  {');
    lines.push(`    id: ${q(m.id)},`);
    lines.push(`    brand: ${q(m.brand)},`);
    lines.push(`    name: ${q(m.name)},`);
    lines.push(`    shortName: ${q(m.shortName)},`);
    lines.push(`    count: ${m.count},`);
    lines.push(`    matchableCount: ${m.matchableCount},`);
    lines.push(`    beadSize: ${q(m.beadSize)},`);
    lines.push(`    beadSizeNote: ${q(m.beadSizeNote)},`);
    lines.push(`    tier: ${q(m.tier)},`);
    lines.push(`    description: ${q(m.description)},`);
    lines.push(`    sourceLabel: ${q(m.sourceLabel)},`);
    lines.push(`    sourceUrl: ${q(m.sourceUrl)},`);
    lines.push(`    license: ${q(m.license)},`);
    lines.push('    colors: [');
    for (const c of p.colors) lines.push(`      ${renderColor(c)},`);
    lines.push('    ],');
    lines.push('  },');
  }
  lines.push('];');
  lines.push('');
  return lines.join('\n');
}

const BOARDS_HEADER = `// SPDX-License-Identifier: MIT
/**
 * 豆格 · 拼豆图纸转换器 — 拼豆板预设
 *
 * 本文件由 \`scripts/build-data.mjs\` 自动生成，请勿手工编辑。
 *
 * 命名约定（与 src/lib/layout.ts 兼容）：
 * - id = \`5mm-14\` / \`2.6-52\` / \`10mm-12\`，前缀即 category；\`5mm-49x69\` 中 cols=49、rows=69（按来源 49×69 记）。
 * - category 由钉距决定：pitchMm >= 8 → 10mm；>= 4 → 5mm；否则 2.6mm（与 layout.ts 的 resolveBoard 口径一致）。
 * - 物理尺寸 = 钉数 × 钉距（pitchMm），不含外框；与 layout.ts 的 boardWidthMm = cols × pitchMm 一致。
 *   例：29×29 @5mm = 145mm；52×52 @2.6mm = 135.2mm。
 *
 * 规格来源：
 * - MakeBead 拼豆板尺寸计算器：https://makebead.com/zh-Hans/perler-bead-pegboard/
 * - mypindou 拼豆底板指南：https://mypindou.com/zh-tw/guides/baseboard/
 * - PindouAI 拼豆尺寸与模板换算指南：https://pindouai.app/blog/pegboard-size-and-bead-count-guide
 *
 * 许可：本项目整理与代码为 MIT（© 2026 ttxl314）；规格为公开事实性信息，参考站链接见上。
 */
import type { BoardPreset } from '../types';

export const DEFAULT_BOARD_ID = '5mm-29';

export const BOARDS: BoardPreset[] = [`;

function renderBoardsTs(boards) {
  const lines = [BOARDS_HEADER];
  for (const b of boards) {
    lines.push('  {');
    lines.push(`    id: ${q(b.id)},`);
    lines.push(`    name: ${q(b.name)},`);
    lines.push(`    shortName: ${q(b.shortName)},`);
    lines.push(`    category: ${q(b.category)},`);
    lines.push(`    pitchMm: ${b.pitchMm},`);
    lines.push(`    beadDiameterMm: ${b.beadDiameterMm},`);
    lines.push(`    cols: ${b.cols},`);
    lines.push(`    rows: ${b.rows},`);
    lines.push(`    popular: ${b.popular},`);
    lines.push(`    description: ${q(b.description)},`);
    lines.push(`    sourceUrl: ${q(b.sourceUrl)},`);
    lines.push('  },');
  }
  lines.push('];');
  lines.push('');
  return lines.join('\n');
}

const ATTRIBUTION_HEADER = `// SPDX-License-Identifier: MIT AND CC-BY-4.0
/**
 * 豆格 · 拼豆图纸转换器 — 数据来源、许可与署名
 *
 * 本文件由 \`scripts/build-data.mjs\` 自动生成，请勿手工编辑。
 * 供 UI「数据来源」弹窗使用：ATTRIBUTIONS 为可点击的来源条目，DATA_SOURCES_TEXT 为完整中文署名说明。
 *
 * 许可摘要：
 * - HansBug/pindou-color-data：MIT License（Copyright © 2026 HansBug）
 * - MakeBead craft-color-codes：数据 CC BY 4.0；其中 Perler/Hama/Artkal S/Nabbi 数值源自 maxcleme/beadcolors（MIT）
 * - CC BY 4.0 署名文本：Color data: craft-color-codes by MakeBead (https://makebead.com)
 * - Bitbead：CC BY 4.0（仅作跨品牌分析参考；其 COCO 数据为另一套公开数据，未采用）
 *
 * 许可：本项目原创整理与代码为 MIT（© 2026 ttxl314）；引用的第三方来源/署名保留各自许可，
 * 其中 MakeBead 数据为 CC BY 4.0（全文与修改说明见 LICENSING.md、THIRD_PARTY_NOTICES.md）。
 */

export interface Attribution {
  name: string;
  url: string;
  license: string;
  note: string;
}

export const ATTRIBUTIONS: Attribution[] = [`;

function renderAttributionTs(attributions, text) {
  const lines = [ATTRIBUTION_HEADER];
  for (const a of attributions) {
    lines.push('  {');
    lines.push(`    name: ${q(a.name)},`);
    lines.push(`    url: ${q(a.url)},`);
    lines.push(`    license: ${q(a.license)},`);
    lines.push(`    note: ${q(a.note)},`);
    lines.push('  },');
  }
  lines.push('];');
  lines.push('');
  lines.push('/** 供「数据来源」弹窗展示的完整中文署名说明（含许可、口径与已知差异） */');
  lines.push('export const DATA_SOURCES_TEXT = `' + text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`;');
  lines.push('');
  return lines.join('\n');
}

/* ------------------------------------------------------------------ 主流程 */

async function main() {
  // 1) 读取原始数据
  const pindouRaw = {};
  const rawMeta = { pindou: {}, craft: {}, source: {} };
  for (const id of PINDOU_FILES) {
    const loaded = await loadPindou(id);
    pindouRaw[id] = JSON.parse(loaded.text);
    rawMeta.pindou[id] = { path: loaded.path, sha256: loaded.sha256 };
    if (loaded.downloaded) console.log(`↓ 已下载 ${loaded.path}`);
  }
  const craftRaw = {};
  for (const file of CRAFT_FILES) {
    const loaded = loadCraft(file);
    craftRaw[file] = loaded.json;
    rawMeta.craft[file] = { path: loaded.path, sha256: loaded.sha256 };
  }
  rawMeta.source = {
    pindou: { name: 'HansBug/pindou-color-data', url: PINDOU_REPO, license: 'MIT', licenseUrl: `${PINDOU_REPO}/blob/main/LICENSE` },
    craft: {
      name: 'MakeBead craft-color-codes',
      url: CRAFT_REPO,
      license: 'CC BY 4.0 (data); MIT for perler-midi / hama-midi / artkal-s / nabbi (maxcleme/beadcolors)',
      licenseUrl: CC_BY_URL,
      attribution: 'Color data: craft-color-codes by MakeBead (https://makebead.com)',
    },
  };

  // 2) 先构建 MARD 291，得到“特殊系列 HEX 集合”（供国内色卡等价推断）
  const mard291Spec = PALETTE_SPECS.find((s) => s.id === 'mard-291');
  const mardSpecialHex = new Set();
  for (const raw of pindouRaw[mard291Spec.rawId].colors) {
    const code = String(raw.code ?? '').trim();
    const group = resolveGroup(mard291Spec, raw, code);
    if (mard291Spec.rules.specialGroups.includes(group)) {
      mardSpecialHex.add(normalizeHex(raw.hex, `mard-291/${code}`).hex);
    }
  }

  const ctx = {
    markMardSpecials: MARK_MARD_SPECIALS,
    pindouRaw,
    craftNames: {
      'mard-221.json': new Map(craftRaw['mard-221.json'].colors.map((c) => [String(c.code).trim(), String(c.name ?? '').trim()])),
      'mard-291.json': new Map(craftRaw['mard-291.json'].colors.map((c) => [String(c.code).trim(), String(c.name ?? '').trim()])),
    },
    mardSpecialHex,
  };

  // 3) 构建 12 套色卡
  const built = [];
  for (const spec of PALETTE_SPECS) {
    const rawColors =
      spec.kind === 'craft' ? craftRaw[spec.craftFile].colors : pindouRaw[spec.rawId].colors;
    built.push(buildPalette(spec, rawColors, ctx));
  }
  const palettes = built.map((b) => ({ ...b.meta, colors: b.colors }));
  const report = buildReport(built, ctx, rawMeta);

  // 4) 校验
  const errors = validateAll(built, report);
  if (errors.length) {
    console.error(`\n✗ 校验失败（${errors.length} 项）：`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  // 5) 渲染产物
  const outputs = {
    [OUT_PALETTES]: renderPalettesTs(built),
    [OUT_BOARDS]: renderBoardsTs(BOARDS),
    [OUT_ATTRIBUTION]: renderAttributionTs(ATTRIBUTIONS, buildDataSourcesText(MARK_MARD_SPECIALS)),
    [OUT_NORMALIZED]: JSON.stringify(
      {
        schema: 'douge-normalized-data',
        version: 1,
        generatedBy: 'scripts/build-data.mjs',
        note: '由 build-data.mjs 生成的规范化色卡 / 板型 / 署名数据与校验报告；与 src/data/*.ts 内容一致。',
        markMardSpecials: MARK_MARD_SPECIALS,
        sources: rawMeta.source,
        rawFiles: { pindou: rawMeta.pindou, craft: rawMeta.craft },
        report,
        palettes,
        boards: BOARDS,
        attributions: ATTRIBUTIONS,
      },
      null,
      2,
    ) + '\n',
  };

  // 6) --check 模式：只比较不写
  if (CHECK) {
    const problems = [];
    for (const [file, content] of Object.entries(outputs)) {
      const rel = file.replace(ROOT, '').replace(/\\/g, '/').replace(/^\//, '');
      if (!existsSync(file)) {
        problems.push(`缺少生成物：${rel}`);
        continue;
      }
      if (readFileSync(file, 'utf8') !== content) problems.push(`内容不一致：${rel}`);
    }
    if (problems.length) {
      console.error('\n✗ --check 未通过：');
      for (const p of problems) console.error(`  - ${p}`);
      console.error('请运行 npm run data:build 重新生成。');
      process.exit(1);
    }
    console.log('✓ --check 通过：生成物与原始数据一致。');
    printSummary(report);
    return;
  }

  // 7) 写入
  for (const dir of [dirname(OUT_PALETTES), RAW_DIR]) mkdirSync(dir, { recursive: true });
  for (const [file, content] of Object.entries(outputs)) {
    writeFileSync(file, content, 'utf8');
  }
  console.log('✓ 已生成：');
  for (const file of Object.keys(outputs)) {
    console.log(`  - ${file.replace(ROOT, '').replace(/\\/g, '/').replace(/^\//, '')}`);
  }
  printSummary(report);
}

function printSummary(report) {
  const ids = ['mard-221', 'mard-291', 'coco-291', 'manman-278', 'panpan-289', 'mixiaowo-290', 'artkal-c-197', 'artkal-m-221', 'artkal-418', 'artkal-s-199', 'perler', 'hama'];
  console.log('\n色卡统计：');
  console.log('  id               total  matchable  special  transparent  unidentified');
  for (const id of ids) {
    const s = report.stats[id];
    console.log(
      `  ${id.padEnd(15)} ${String(s.count).padStart(5)} ${String(s.matchableCount).padStart(10)} ${String(s.special).padStart(8)} ${String(s.transparent).padStart(12)} ${String(s.unidentified).padStart(13)}`,
    );
  }
  const t = report.totals;
  console.log(
    `  ${'合计'.padEnd(14)} ${String(t.colors).padStart(5)} ${String(t.matchable).padStart(10)} ${String(t.special).padStart(8)} ${String(t.transparent).padStart(12)} ${String(t.unidentified).padStart(13)}  （special 与 transparent 重叠 ${t.bothSpecialAndTransparent} 色）`,
  );
  console.log('\n关键校验：');
  console.log(`  MARD 221 ⊂ MARD 291：${report.mardSubset.compared} 色比对，缺 ${report.mardSubset.missingIn291}，HEX 不一致 ${report.mardSubset.hexMismatch}，291 多出 ${report.mardSubset.extraIn291} 色全部 special=${report.mardSubset.extraAllSpecial}`);
  console.log(`  MARD 221 对照版（alfonse-doudou）：一致 ${report.mard221Alternate.sameHex}，不同 ${report.mard221Alternate.differentHex}（${JSON.stringify(report.mard221Alternate.differentByGroup)}）`);
  console.log(`  COCO 291 vs MARD 291：共享 HEX ${report.cocoVsMard291.sharedUniqueHex} 个 / 色号对 ${report.cocoVsMard291.sharedColorPairs} 对（落 MARD 特殊系列 ${report.cocoVsMard291.sharedPairsInMardSpecial} 对，另 2 对为 #FFFFFF ↔ H2），同码对 ${report.cocoVsMard291.sameCodePairs}；COCO 特殊色 HEX 命中 ${report.cocoVsMard291.cocoSpecialHexMatched}/291${MARK_MARD_SPECIALS ? '（部分识别）' : ''}`);
  console.log(`  Artkal 418 = C197 ∪ M221：缺 C ${report.artkal418.cCodesMissingIn418} / 缺 M ${report.artkal418.mCodesMissingIn418} / 重叠 ${report.artkal418.overlappingCodes} / HEX 不一致 ${report.artkal418.unionHexMismatch}`);
  console.log(`  Artkal M221 ↔ MARD 221：色号结构映射 ${report.artkalMMapping.mappedCodes}/221，同 HEX ${report.artkalMMapping.sameHex.length} 色（${report.artkalMMapping.sameHex.map((x) => `${x.mardCode}=${x.artkalCode} ${x.hex}`).join('、')}）`);
  console.log(`  国内特殊色推断：${MARK_MARD_SPECIALS ? '开启（--mark-mard-specials）' : '关闭（--no-mark-mard-specials）'}`);
  for (const id of ['coco-291', 'manman-278', 'panpan-289', 'mixiaowo-290']) {
    const x = report.specialInference[id];
    console.log(`    ${id}: special ${x.special}（HEX 命中 ${x.hexMatched}${x.groupOnly.length ? `，同组补色 ${x.groupOnly.join('/')}` : ''}），matchable ${x.matchable}`);
  }
  console.log(`  重复 HEX：${Object.entries(report.duplicateHex).map(([id, d]) => `${id} → ${d.map((x) => `${x.hex}(${x.codes.join('/')})`).join(' ')}`).join('；')}`);
}

main().catch((err) => {
  console.error(`\n✗ 构建失败：${err.stack || err.message}`);
  process.exit(1);
});
