// SPDX-License-Identifier: MIT AND CC-BY-4.0
/**
 * 豆格 · 拼豆图纸转换器 — 数据来源、许可与署名
 *
 * 本文件由 `scripts/build-data.mjs` 自动生成，请勿手工编辑。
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

export const ATTRIBUTIONS: Attribution[] = [
  {
    name: 'HansBug/pindou-color-data',
    url: 'https://github.com/HansBug/pindou-color-data',
    license: 'MIT License（Copyright © 2026 HansBug）',
    note: '国内色卡主来源：MARD 221/291、COCO 291（A01…Z 18 组版本）、漫漫 278、盼盼 289、咪小窝 290、Artkal C197/M221/418 的色号、HEX/RGB、分组、特殊/透明/未识别标记。MARD 221 采用 mard-221-github、MARD 291 采用 mard-291-github（同一 lineage，221 ⊂ 291）；mard-221-alfonse-doudou 仅作对照。',
  },
  {
    name: 'MakeBead craft-color-codes',
    url: 'https://github.com/makebead/craft-color-codes',
    license: '数据 CC BY 4.0（© MakeBead，https://makebead.com）；Perler/Hama/Artkal S 数值源自 maxcleme/beadcolors（MIT）',
    note: 'Perler 103、Hama 92、Artkal S 199 的色值、英文名与 Perler SKU；MARD 221/291 的英文描述性名称；MARD 291 特殊系列（P 珠光 / Q 温变 / R 果冻 / T 透明 / Y 夜光 / ZG 光变）口径核对。CC BY 4.0 署名文本：Color data: craft-color-codes by MakeBead (https://makebead.com)。',
  },
  {
    name: 'maxcleme/beadcolors',
    url: 'https://github.com/maxcleme/beadcolors',
    license: 'MIT License（Copyright © 2020 maxcleme）',
    note: 'Perler、Hama、Artkal S 色值的原始实物采样来源（经 MakeBead craft-color-codes 再分发）。',
  },
  {
    name: 'Bitbead 比特拼豆',
    url: 'https://bitbead.pomodiary.com/zh/colors',
    license: 'CC BY 4.0',
    note: '跨品牌色卡对照、材质口径与主流度分析参考。其 COCO 色卡是另一套不同的公开数据（编号与 HEX 与 HansBug/pindou-color-data 的 COCO 不同），本应用锁定 HansBug 版 COCO，不采用 Bitbead 的 COCO 数据；本应用未直接复制其页面数据。',
  },
  {
    name: 'pixel-beads MARD 拼豆色号大全',
    url: 'https://www.pixel-beads.com/zh/mard-bead-color-chart',
    license: '参考站（仅作口径核对，不复制数据）',
    note: '核对 MARD 291 扩展系列的材质语义与命名：P 珠光、Q 温变、R 果冻半透明、T 透明、Y 夜光、ZG 光变。',
  },
  {
    name: 'MakeBead 拼豆板尺寸计算器',
    url: 'https://makebead.com/zh-Hans/perler-bead-pegboard/',
    license: '参考站（仅作规格核对）',
    note: '5mm 14×14 / 29×29 / Perler 49×69、2.6mm 28×28 / 52×52 / 57×57、10mm 12×12 的钉数与物理尺寸核对。',
  },
  {
    name: 'mypindou 拼豆底板指南',
    url: 'https://mypindou.com/zh-tw/guides/baseboard/',
    license: '参考站（仅作规格核对）',
    note: '2.6mm 50×50（Artkal）、52×52（MARD）、57×57（Hama/Artkal CB02）、78×78、104×104 的钉数与尺寸核对。',
  },
  {
    name: 'PindouAI 拼豆尺寸与模板换算指南',
    url: 'https://pindouai.app/blog/pegboard-size-and-bead-count-guide',
    license: '参考站（仅作规格核对）',
    note: '5mm / 2.6mm 成品边长换算（格数 × 0.5 cm / × 0.26 cm）与 29×29 标准板分板估算核对。',
  },
];

/** 供「数据来源」弹窗展示的完整中文署名说明（含许可、口径与已知差异） */
export const DATA_SOURCES_TEXT = `豆格 · 拼豆图纸转换器 — 数据来源与许可

一、色卡数据
• 国内色卡：MARD 221/291、COCO 291、漫漫 278、盼盼 289、咪小窝 290、Artkal C197/M221/418
  来源：HansBug/pindou-color-data（https://github.com/HansBug/pindou-color-data），MIT License，Copyright © 2026 HansBug。
  MARD 221 采用 mard-221-github、MARD 291 采用 mard-291-github，二者同一 lineage（MARD 221 的 code 与 HEX 完全包含于 MARD 291 前 221 色）；mard-221-alfonse-doudou 为对照版，两版有 77/221 个 HEX 不同，未混用。
  COCO 锁定该仓库的 A01…Z 18 组版本（与 MARD 等国内色卡同源整理，但编号体系独立）；Bitbead 的另一套 COCO 公开数据未采用。
• MARD 英文名称、Perler 103 / Hama 92 / Artkal S 199 的色值与英文名
  来源：MakeBead craft-color-codes（https://github.com/makebead/craft-color-codes），数据许可 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）。
  署名（CC BY 4.0 要求）：Color data: craft-color-codes by MakeBead (https://makebead.com)。
  修改说明：从原数据提取 Perler 103 / Hama 92 / Artkal S 199 / MARD 英文名等子集，统一字段与 HEX 大小写，与 HansBug/pindou-color-data、maxcleme/beadcolors 合并，并推断部分特殊/透明标记。
  其中 Perler、Hama、Artkal S 与 Nabbi 的数值源自 maxcleme/beadcolors（https://github.com/maxcleme/beadcolors），MIT License，Copyright © 2020 maxcleme。
• 跨品牌分析参考：Bitbead 比特拼豆（https://bitbead.pomodiary.com/zh/colors），CC BY 4.0；仅作色号、材质口径与主流度对照，未直接复制其页面数据。
• MARD 291 扩展系列材质语义核对：pixel-beads MARD 拼豆色号大全（https://www.pixel-beads.com/zh/mard-bead-color-chart）：P 珠光、Q 温变、R 果冻半透明、T 透明、Y 夜光、ZG 光变。

二、拼豆板规格
• MakeBead 拼豆板尺寸计算器：https://makebead.com/zh-Hans/perler-bead-pegboard/
• mypindou 拼豆底板指南：https://mypindou.com/zh-tw/guides/baseboard/
• PindouAI 拼豆尺寸与模板换算指南：https://pindouai.app/blog/pegboard-size-and-bead-count-guide
板型尺寸按“钉数 × 钉距”换算（5mm 板 5.0 mm/钉、2.6mm 板 2.6 mm/钉、10mm 板 10 mm/钉），不含外框；实物外框通常比钉位区大 1–2 cm。

三、默认配色口径
• 自动配色只使用可配色（matchable）色号：排除 special（特殊材质/效果色）、transparent（透明/半透明）、unidentified（无法确认色号）后剩余的颜色；特殊色与透明色可在选色面板中手动启用。
• MARD 291 的 P/Q/R/T/Y/ZG 共 70 色标为 special（P 珠光 23、Q 温变 5、R 果冻 28、T 透明 1、Y 夜光 5、ZG 光变 8），其中 T1 同时标 transparent；MARD 221 与 MARD 291 的前 221 色完全一致，221 色全部可配色。
• 国内色卡的特殊色按“与 MARD 291 扩展 70 色（P/Q/R/T/Y/ZG）HEX 精确重合”推断：漫漫 57 色（P/S/T/Y/N/L）、盼盼 64 色、咪小窝 65 色（含 ZG1–8）、COCO 60 色。漫漫/盼盼/咪小窝的色值集合与 MARD 高度重合（基本可视为 MARD 色集）；COCO 是明显不同的色集，仅 60/291 色与 MARD 291 特殊系列 HEX 重合，属“部分识别（60/291）”，其余 231 色（229 色与 MARD 291 无 HEX 重合 + A01/L14 两个 #FFFFFF 重合色）无法判断材质、按常规色处理。该推断非品牌官方材质声明，只表示颜色/效果接近，不代表色号体系相同或可平移；可在选色面板手动启用。
• 因此可配色数：COCO 231、漫漫 221、盼盼 221、咪小窝 221；盼盼/咪小窝各有 4 个 UNKNOWN-01~04（上游色号为“-”）标 unidentified，不参与配色。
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
