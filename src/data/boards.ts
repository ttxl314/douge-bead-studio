// SPDX-License-Identifier: MIT
/**
 * 豆格 · 拼豆图纸转换器 — 拼豆板预设
 *
 * 本文件由 `scripts/build-data.mjs` 自动生成，请勿手工编辑。
 *
 * 命名约定（与 src/lib/layout.ts 兼容）：
 * - id = `5mm-14` / `2.6-52` / `10mm-12`，前缀即 category；`5mm-49x69` 中 cols=49、rows=69（按来源 49×69 记）。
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

export const BOARDS: BoardPreset[] = [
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
    description: '5mm 中豆入门小板，196 钉，满板约 7.0 × 7.0 cm；适合钥匙扣、冰箱贴、小挂件。多数品牌 14×14 小板四周不带拼接卡扣，不能与 29×29 标准板拼接。',
    sourceUrl: 'https://makebead.com/zh-Hans/perler-bead-pegboard/',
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
    description: '5mm 中豆最通用的标准拼接方板，841 钉，满板约 14.5 × 14.5 cm（成品约 14.5 cm）。Perler / Hama / Artkal S/R / MARD 5mm 均可使用；跨品牌豆可混摆，但多板拼接需使用同品牌卡扣。',
    sourceUrl: 'https://makebead.com/zh-Hans/perler-bead-pegboard/',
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
    description: 'Perler 一体成型 49×69 矩形大板（按来源记 cols=49、rows=69，横放即 69×49），3,381 钉，钉位区约 24.5 × 34.5 cm；四周无拼接卡扣，不可拼接。',
    sourceUrl: 'https://makebead.com/zh-Hans/perler-bead-pegboard/',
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
    description: '2.6mm 小豆入门方板，784 钉，钉位区约 7.3 × 7.3 cm；Perler Mini 入门装常见的小尺寸拼接板，适合小挂件、耳饰与试色。',
    sourceUrl: 'https://makebead.com/zh-Hans/perler-bead-pegboard/',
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
    description: 'Artkal 经典 2.6mm 小豆方板，2,500 钉，钉位区约 13.0 × 13.0 cm；与 MARD 52×52、Hama/Artkal 57×57 的钉数与卡扣不同，不能互拼。',
    sourceUrl: 'https://mypindou.com/zh-tw/guides/baseboard/',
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
    description: 'MARD 2.6mm 小豆最常用的 52×52 拼接方板（Beadles 同规格），2,704 钉，钉位区约 13.5 × 13.5 cm（52 × 2.6 mm = 135.2 mm）；与 Artkal 50 钉、Hama/Artkal 57 钉板不能互拼。',
    sourceUrl: 'https://mypindou.com/zh-tw/guides/baseboard/',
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
    description: '2.6mm 小豆 57×57 大方板，3,249 钉，钉位区约 14.8 × 14.8 cm；Hama 小豆（No.594）与 Artkal CB02 等常用规格，也常被 Perler Mini 玩家当作大板使用（Perler Mini 入门板实为 28×28）。与 MARD 52×52 不能互拼。',
    sourceUrl: 'https://mypindou.com/zh-tw/guides/baseboard/',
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
    description: 'MARD 2.6mm 小豆中板，6,084 钉，钉位区约 20.3 × 20.3 cm；78 格图可一块放下，适合精细人像与中型摆件。',
    sourceUrl: 'https://mypindou.com/zh-tw/guides/baseboard/',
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
    description: 'MARD 2.6mm 小豆大板，10,816 钉，钉位区约 27.0 × 27.0 cm；104 格图可一块放下，也常见于 104×104 LED 智能拼豆板生态。',
    sourceUrl: 'https://mypindou.com/zh-tw/guides/baseboard/',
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
    description: '10mm 大豆儿童方板（Hama Maxi / Perler Biggie 一类），144 钉，满板约 12.0 × 12.0 cm；专为低龄儿童抓握设计，通常不能与 5mm / 2.6mm 板互拼。',
    sourceUrl: 'https://makebead.com/zh-Hans/perler-bead-pegboard/',
  },
];
