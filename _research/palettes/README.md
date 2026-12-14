# 拼豆色卡与板型数据（_research/palettes）

本目录是「豆格 · 拼豆图纸转换器」色卡库与拼豆板数据的**原始数据与处理说明**。应用运行时直接 import 的产物在 `src/data/`：

| 产物 | 内容 |
| --- | --- |
| `src/data/palettes.ts` | 12 套色卡（`PALETTES`、`DEFAULT_PALETTE_ID = 'mard-221'`） |
| `src/data/boards.ts` | 10 种拼豆板预设（`BOARDS`、`DEFAULT_BOARD_ID = '5mm-29'`） |
| `src/data/attribution.ts` | 数据来源 / 许可 / 署名（`ATTRIBUTIONS`、`DATA_SOURCES_TEXT`） |
| `_research/palettes/normalized.json` | 规范化色卡 + 板型 + 署名 + 校验报告（含原始文件 SHA-256，供审计与二次开发） |

> `src/data/*.ts` 与 `normalized.json` 均由 `scripts/build-data.mjs` 生成；**不要手工编辑生成物**。本 README 由数据管理员手写维护。

---

## 1. 数据来源与许可

| 来源 | 版本 / 用途 | 许可 | 本地原始文件 |
| --- | --- | --- | --- |
| [HansBug/pindou-color-data](https://github.com/HansBug/pindou-color-data) | MARD 221/291、COCO 291、漫漫 278、盼盼 289、咪小窝 290、Artkal C197/M221/418 的色号、HEX/RGB、分组与特殊/透明/未识别标记 | **MIT**（Copyright © 2026 HansBug） | `_research/palettes/<id>/colors.json`（`pindou-LICENSE`、`pindou-manifest.json` 为随附副本） |
| [MakeBead craft-color-codes](https://github.com/makebead/craft-color-codes) | Perler 103、Hama 92、Artkal S 199 的色值、英文名、Perler SKU；MARD 221/291 的英文描述名；MARD 291 特殊系列与板型规格核对 | **数据 CC BY 4.0**；其中 Perler/Hama/Artkal S/Nabbi 数值源自 maxcleme/beadcolors（**MIT**） | `_research/craft-color-codes/package/data/json/{perler-midi,hama-midi,artkal-s,mard-221,mard-291}.json`（解压自 `_research/craft-color-codes-1.1.0.tgz`） |
| [maxcleme/beadcolors](https://github.com/maxcleme/beadcolors) | Perler / Hama / Artkal S 的原始实物采样来源（经 craft-color-codes 再分发） | **MIT**（Copyright © 2020 maxcleme） | 同上（craft 数据内） |
| [Bitbead 比特拼豆](https://bitbead.pomodiary.com/zh/colors) | 跨品牌色卡对照、材质口径与主流度分析**参考**（未直接复制页面数据） | **CC BY 4.0** | — |
| [pixel-beads MARD 拼豆色号大全](https://www.pixel-beads.com/zh/mard-bead-color-chart) | 核对 MARD 291 扩展系列材质语义（P 珠光 / Q 温变 / R 果冻 / T 透明 / Y 夜光 / ZG 光变） | 参考站（仅口径核对） | — |
| [MakeBead 拼豆板尺寸计算器](https://makebead.com/zh-Hans/perler-bead-pegboard/) | 5mm 14×14 / 29×29 / Perler 49×69、2.6mm 28×28 / 52×52 / 57×57、10mm 12×12 钉数与尺寸 | 参考站（仅规格核对） | — |
| [mypindou 拼豆底板指南](https://mypindou.com/zh-tw/guides/baseboard/) | 2.6mm 50×50 / 52×52 / 57×57 / 78×78 / 104×104 钉数与尺寸 | 参考站（仅规格核对） | — |
| [PindouAI 拼豆尺寸与模板换算指南](https://pindouai.app/blog/pegboard-size-and-bead-count-guide) | 5mm / 2.6mm 成品边长换算（格数 × 0.5 cm / × 0.26 cm）核对 | 参考站（仅规格核对） | — |

### CC BY 4.0 署名

`craft-color-codes` 的数据以 CC BY 4.0 发布，应用内（`src/data/attribution.ts` 的 `ATTRIBUTIONS` 与 `DATA_SOURCES_TEXT`）保留以下署名：

```
Color data: craft-color-codes by MakeBead (https://makebead.com)
```

并保留 `maxcleme/beadcolors` 的 MIT 版权声明：`Copyright (c) 2020 maxcleme`。

### 关于 Bitbead 的 COCO 数据（未采用）

Bitbead 收录的 COCO 色卡是**另一套不同的公开数据**（编号与 HEX 与 HansBug/pindou-color-data 的 COCO 不同）。本应用**锁定 HansBug 版 COCO 291（A01…Z 18 组）**，以保证与其余国内色卡同源整理；Bitbead 仅用于跨品牌分析、材质口径与主流度参考，其 COCO 数据不采用。`ATTRIBUTIONS` 与 `DATA_SOURCES_TEXT` 已写明这一点。

### 原始文件清单

```
_research/palettes/
├── README.md                       ← 本文件
├── normalized.json                 ← 脚本生成的规范化数据 + 校验报告
├── pindou-LICENSE                  ← HansBug/pindou-color-data 的 MIT 许可副本
├── pindou-manifest.json            ← 上游系列清单副本
├── mard-221-github/colors.json            ← MARD 221 主来源（与 MARD 291 同 lineage）
├── mard-221-alfonse-doudou/colors.json    ← MARD 221 对照版（含上游 README）
├── mard-291-github/colors.json
├── coco-291/colors.json
├── manman-278/colors.json
├── panpan-289/colors.json
├── mixiaowo-290/colors.json
├── artkal-c-197-official/colors.json
├── artkal-m-221-official/colors.json
└── artkal-c197-m221-418-official/colors.json
```

> `_research/` 根目录下的 `mard-221-alfonse-doudou-colors.json`、`manman-278-colors.json`、`pindou-manifest.json`、`pindou-LICENSE` 等文件是调研员的工作副本，未改动；本目录内是数据管理员使用的统一副本。

---

## 2. 构建与复现

```bash
# 读取本地原始数据（缺 pindou 原始文件会自动从 jsDelivr 下载）→ 生成 3 个 TS 文件 + normalized.json
npm run data:build

# 只校验现有生成物是否与原始数据/脚本逻辑一致（不写文件）
node scripts/build-data.mjs --check

# 缺原始文件时不联网，直接报错
node scripts/build-data.mjs --no-download

# 关闭“按 MARD 291 特殊系列 HEX 等价”推断（默认开启；仅影响 COCO/漫漫/盼盼/咪小窝）
node scripts/build-data.mjs --no-mark-mard-specials
```

脚本特点：

- 只用 Node 内置模块（Node 24 原生 `fetch`），**零新增依赖**；pindou 原始数据走 jsDelivr（`https://cdn.jsdelivr.net/gh/HansBug/pindou-color-data@main/<id>/colors.json`，GitHub raw 直连常超时）。
- 输出**无时间戳、无随机性**，重复运行逐字节一致；`--check` 即基于此做幂等校验。
- 写入前先跑完整校验（计数、唯一码、HEX/RGB、特殊/透明/未识别标记、MARD 221 ⊂ MARD 291、COCO 与 MARD 291 重合、Artkal 418 合并、重复 HEX、板型、署名），任一项不过直接退出、不写文件。
- `normalized.json` 记录每个原始文件的 SHA-256、逐套统计、MARD 221 两版差异、COCO 与 MARD 291 重合明细、重复 HEX 清单与特殊色推断明细。

> `--no-mark-mard-specials` 关闭后：COCO 291 / 漫漫 278 / 盼盼 285（另有 4 UNKNOWN）/ 咪小窝 286（另有 4 UNKNOWN）全部可配色，special 仅保留 MARD 291 与 Artkal/Perler/Hama 的显式判定；`attribution.ts` 的说明文本与色卡描述会同步切换。**默认构建为开启状态**，本 README 的计数均为默认口径。

---

## 3. 最终计数（默认口径，与 `tests/data.test.ts` 基线一致）

| id | 名称 | total | matchable | special | transparent | unidentified | 唯一 HEX | 备注 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `mard-221` | MARD 221 | 221 | **221** | 0 | 0 | 0 | 221 | 全部可配色 |
| `mard-291` | MARD 291 | 291 | **221** | 70 | 1 | 0 | 291 | P/Q/R/T/Y/ZG special；T1 同时 transparent |
| `coco-291` | COCO 291 | 291 | **231** | 60 | 0 | 0 | 289 | 特殊色**部分识别 60/291**；2 组重复 HEX |
| `manman-278` | 漫漫家 278 | 278 | **221** | 57 | 0 | 0 | 277 | 1 组重复 HEX |
| `panpan-289` | 盼盼家 289 | 289 | **221** | 64 | 0 | 4 | 289 | UNKNOWN-01~04 |
| `mixiaowo-290` | 咪小窝 290 | 290 | **221** | 65 | 0 | 4 | 290 | UNKNOWN-01~04；含 ZG1–8 |
| `artkal-c-197` | Artkal C 197 | 197 | **174** | 14 | 9 | 0 | 197 | CG/CP special；CT transparent |
| `artkal-m-221` | Artkal M 221 | 221 | **220** | 0 | 1 | 0 | 220 | MH1 transparent；MH1/MH2 同为 #FFFFFF |
| `artkal-418` | Artkal 418 | 418 | **394** | 14 | 10 | 0 | 415 | C197 ∪ M221；含重复白/黑 |
| `artkal-s-199` | Artkal S 199 | 199 | **173** | 20 | 6 | 0 | 199 | SG/SL/SN/SP + S63；ST transparent |
| `perler` | Perler 103 | 103 | **102** | 1 | 0 | 0 | 103 | N01 Neon Blue special |
| `hama` | Hama 92 | 92 | **65** | 17 | 10 | 0 | 92 | 10 transparent + 17 special |
| — | **合计** | **2890** | **2464** | **382** | **37** | **8** | — | T1 同时计入 special 与 transparent（重叠 1 色），非常规色共 426 色 |

`matchableCount = colors.filter(!special && !transparent && !unidentified).length`，与 `src/lib/palette.ts` 的 `getDefaultEnabledCodes` 完全一致。

---

## 4. 清洗与处理规则

### 4.1 字段与格式

- **code**：上游色号（trim）；每套内唯一。
- **name**：MARD 取 MakeBead 同 code 的英文描述名（缺失回退 code）；Perler/Hama/Artkal S 用上游英文名（缺失回退 code）；其余国内色卡（COCO/漫漫/盼盼/咪小窝）与 Artkal C/M/418 无英文名，`name = code`。
- **hex**：统一大写 `#RRGGBB`。上游 Artkal 透明色使用 `#RRGGBBAA`（如 `#C6C6D280`、`#FFFFFF00`），本应用**截断 alpha**，改由 `transparent: true` 表达；`rgb` 同步取前三通道。
- **rgb**：`[r,g,b]` 0–255 整数，逐通道与 `hex` 校验一致（上游 RGB 与 HEX 全部核对，无冲突）。
- **group**：优先用来源 `group`；Perler/Hama/Artkal S 无 group 字段，按色号字母前缀取（`P01→P`、`SE1→SE`、`ST6→ST` 等）。
- **special / transparent / unidentified**：所有条目均显式写 `true/false`，便于抽查与过滤。
- **originalCode**：仅 `unidentified` 条目保留（盼盼/咪小窝的 UNKNOWN-01~04 为 `'-'`）。
- **sku**：仅 Perler（`80-xxxxx` 零售编号，103/103 条齐全）。

### 4.2 排序

- 一般按「分组顺序 + 色号自然排序（字母前缀 → 数字 → 后缀）」；每组的分组顺序在 `scripts/build-data.mjs` 的 `PALETTES` 定义里显式列出：
  - MARD 221：A–H、M；MARD 291：A–H、M、P、Q、R、T、Y、ZG。
  - COCO：A、B、C、D、E、F、G、GB、H、J、K、L、M、N、S、W、Y、Z。
  - 漫漫：A、B、C、D、DH、E、F、G、IC、L、N、P、Q、R、S、T、Y、YX。
  - Artkal C：C、CE、CG、CP、CT；M：MA…MM；418：C…CT、MA…MM；S：S、SE、SG、SL、SN、SP、ST。
  - Perler：P、C、N；Hama：H。
- 盼盼/咪小窝：数字色号升序在前；咪小窝再接 `ZG1–ZG8`；`UNKNOWN-01~04` 排最后。

### 4.3 特殊色 / 透明色 / 未识别色判定

| 色卡 | special | transparent | unidentified |
| --- | --- | --- | --- |
| `mard-221` | 无 | 无 | 无 |
| `mard-291` | 分组 `P`(23)、`Q`(5)、`R`(28)、`T`(1)、`Y`(5)、`ZG`(8)，共 70 色 | `T1`（同时 special） | 无 |
| `coco-291` | 与 MARD 291 特殊系列 **HEX 精确重合**的 60 色（L 13、M 23、N 5、S 15、W 4） | 无 | 无 |
| `manman-278` | 与 MARD 291 特殊系列 HEX 精确重合的 57 色（P 23、S 15、T 7、Y 5、N 4、L 3） | 无 | 无 |
| `panpan-289` | 与 MARD 291 特殊系列 HEX 精确重合的 64 色 | 无 | `UNKNOWN-01~04`（`originalCode='-'`） |
| `mixiaowo-290` | 与 MARD 291 特殊系列 HEX 精确重合的 65 色（含 `ZG1–ZG8`） | 无 | `UNKNOWN-01~04`（`originalCode='-'`） |
| `artkal-c-197` | 分组 `CG`(7)、`CP`(7)，共 14 色 | 分组 `CT`(9)（+ 原始 alpha） | 无 |
| `artkal-m-221` | 无 | `MH1`（+ 原始 alpha=0） | 无 |
| `artkal-418` | `CG`/`CP` 共 14 色 | `CT01–CT09` + `MH1`，共 10 色 | 无 |
| `artkal-s-199` | 分组 `SG`(3)、`SL`(4)、`SN`(4)、`SP`(8) + 名称含 Metallic 的 `S63`，共 20 色 | 分组 `ST`(6) | 无 |
| `perler` | 名称含 Neon 的 `N01`，共 1 色 | 无 | 无 |
| `hama` | 名称含 Neon(6)/Fluorescent(4)/Glow(3)/Pearl(1) + 显式金属色 `H61–H63`(3)，共 17 色 | `Transparent`(4) + `Clear`(1) + `Translucent`(5)，共 10 色 | 无 |

补充说明：

- **MARD 291 扩展系列语义**（据 [pixel-beads MARD 色号大全](https://www.pixel-beads.com/zh/mard-bead-color-chart) 与上游说明）：`P` 珠光 23、`Q` 温变 5、`R` 果冻（半透明）28、`T` 透明 1、`Y` 夜光 5、`ZG` 光变 8。按项目口径：**P/Q/R/T/Y/ZG 全标 special，仅 T1 同时标 transparent**；果冻 R 不额外标 transparent。
- **国内 HEX 等价推断（默认开启，`--mark-mard-specials`）**：国内 278–291 色色卡与 MARD 291 的扩展特殊系列存在相同 HEX。按 lead 拍板，只按 **HEX 精确重合**推断 special：
  - 漫漫 57 / 盼盼 64 / 咪小窝 65 / **COCO 60**；
  - 该推断**非品牌官方材质声明**，只说明颜色/效果接近，**不代表色号体系相同或可平移**；用户可在选色面板手动启用特殊色；
  - **COCO 特殊色识别是“部分识别（60/291）”**：仅 60 色与 MARD 291 特殊系列 HEX 精确重合，剩余 231 色无法判断材质，按常规色处理（`L14`、`W1` 在 L/M/N/S/W 组内但 HEX 未重合，保持可配色）。UI/说明文案不应声称 COCO 已完成完整材质判定。
- **关键词规则**（仅 Perler / Hama / Artkal S）：
  - transparent：`Transparent` / `Translucent` / `Clear` / `See-through`；
  - special：`Glow` / `Glitter` / `Pearl` / `Pearlescent` / `Metallic` / `Striped` / `Neon` / `Fluorescent` / `Thermo` / `Photochromic` / `Iridescent` / `Holographic` / `Jelly` / `UV`；
  - **不误伤普通色**：`Pastel`、`Cloudy`、`Matt`、`Frosted`、`Copper`、`Silver` 等不判为特殊；Artkal S 的 `S41 Copper`、`S42 Silver` 保持可配色；Hama 的 `H43–H48 Pastel`、`H77 Cloudy White`、`H26 Matt Rose` 保持可配色。
  - Hama 的 `H61 Gold` / `H62 Silver` / `H63 Bronze` 名称不含 Metallic，按 Hama 官方金属色系列**显式色号**标 special（`H64 Pearl` 由关键词命中）。
  - Neon / Fluorescent 的判定：公开资料（[mypindou Artkal 色卡](https://mypindou.com/colors/artkal/)）把 `SN` 单列为霓虹效果组；[photopatternmaker](https://photopatternmaker.com/perler-bead-color-chart/) 把 Perler `N01 Neon Blue` 算作 neon 效果色；Hama 的 Neon 系列在官方渠道常以半透明霓虹色出售（“Neon transparent”）。综合按 special 处理，属于“可调口径”。若后续希望把 Neon/Fluorescent 当普通亮色，可在 `scripts/build-data.mjs` 的 `KEYWORD_SPECIAL` / `specialGroups` 中移除（会影响 Hama 65→75、Perler 102→103、Artkal S 173→177）。
- **UNKNOWN 色号**：盼盼 289 与咪小窝 290 上游各有 4 个色号为 `-` 的颜色，保留原始 HEX/RGB 与稳定占位 ID `UNKNOWN-01~04`，标 `unidentified: true`、`originalCode: '-'`、`name = code`，默认不参与配色。

---

## 5. 已知差异与数据质量注意点

### 5.1 MARD 221 两版公开 HEX 差异（77/221）

- 两版色号集合完全相同（221 色），逐色号对比：**144 个一致、77 个 HEX/RGB 不同**。差异分布：A 9、B 8、C 12、D 10、E 9、F 10、G 6、H 8、M 5。
- **主来源**：`mard-221-github`（与 `mard-291-github` 同 lineage；MARD 291 前 221 色与它 **0 差异**），因此 **MARD 221 ⊂ MARD 291（code 与 HEX 完全一致）**，且 221 全部可配色。
- **对照版**：`mard-221-alfonse-doudou`（上游 README 亦列为“人类对照优先版本”），仅用于差异统计，不进入 `PALETTES`。
- 典型差异（github / alfonse）：

| code | github（采用） | alfonse-doudou（对照） |
| --- | --- | --- |
| A5 | `#FFE44B` | `#F0D83A` |
| A8 | `#F9E045` | `#FBDA4D` |
| A25 | `#FFD785` | `#FDF785` |
| H1 | `#FBFBFB` | `#FFFFFF` |
| H2 | `#FFFFFF` | `#FBFBFB` |
| A9 | `#F99C5F` | `#F79D5F` |
| B1 | `#DFF139` | `#DFF13B` |

> 多数差异很小（1–2 个色阶），少数（A5、A8、A25、H1/H2 等）观感更明显。MARD 221 的英文名取 MakeBead 同 code 描述名；MakeBead 的 MARD 色值属于**第三条谱系**（221 中 217/221、291 中 274/291 与 github 版 HEX 不同），因此个别英文名描述的是 MakeBead 色卡中同 code 的颜色，与本应用主来源 HEX 的观感可能有偏差（如 H1/H2 近白命名为 “Pale Violet”/“Pale Teal”）；英文名仅作识别参考，对色以 HEX 与实物为准。MakeBead 把 ZG 命名为 “Thermo *”，而公开资料多把 ZG 归为光变（UV 变色）系列，本应用按“光变”描述、保留原名仅作颜色标识。

### 5.2 COCO 291 与 MARD：两套不同编号体系与不同色集

- **COCO 锁定 HansBug 的 A01…Z 18 组版本**（`coco-291`），与 MARD 等国内色卡同源整理，但**编号体系独立**、色集明显不同。
- **COCO 与 MARD 221 仅 2 色 HEX 重合**：`COCO A01`、`COCO L14`（均 `#FFFFFF` ↔ `MARD H2`）；同编号不同色（如 `COCO A01` 为 `#FFFFFF`，`MARD A1` 为 `#FAF5CD`）。
- **COCO 与 MARD 291 共 61 个唯一 HEX（62 对色号）重合**：
  - 其中 **60 对**落在 MARD 291 的 P/Q/R/T/Y/ZG 特殊系列（COCO 的 60 个特殊色：L 13、M 23、N 5、S 15、W 4）；
  - 另 **2 对**为 `#FFFFFF`（`COCO A01 / L14` ↔ `MARD H2`，常规白）；
  - 重合色对的 **code 全部不同（0 对同码）**，两套色号**不可平移、不可互换**。
- **特殊色识别为部分识别（60/291）**：只按 HEX 精确重合标 60 色 special，其余 231 色可配色（= 229 个与 MARD 291 无任何 HEX 重合的色 + A01/L14 两个 `#FFFFFF` 重合色；`W1` 虽在 W 组、`L14` 虽在 L 组，但 HEX 未与 MARD 特殊系列精确重合，均保持可配色）。不声称 COCO 已完整判定材质。
- **重复 HEX（保留条目，仅色号唯一）**：`#FFFFFF`（A01/L14）、`#FFFDF7`（A03/A11）；唯一 HEX 数 289。
- 不采用 Bitbead 的 COCO 数据（另一套公开数据）。

### 5.3 漫漫 278 / 盼盼 289 / 咪小窝 290：色集基本可视为 MARD 色集，编号独立

| 色卡 | total | special（与 MARD 291 特殊系列 HEX 完全一致） | regular | 其中与 MARD 221 HEX 一致 | unidentified | 备注 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 漫漫 278 | 278 | 57（P 23、S 15、T 7、Y 5、N 4、L 3） | 221 | 212 | 0 | 1 组重复 HEX `#D093BC`（S8/S9）；上游修正 5 处错标色号（A8/A9/A20/G1/Q1） |
| 盼盼 289 | 289 | 64 | 221 | 201 | 4 | 数字色号 1–291（缺 107–111、155 等，共 285 个数字色号）+ UNKNOWN-01~04；254–261 为 ZG 等价色 |
| 咪小窝 290 | 290 | 65（含 ZG1–ZG8） | 221 | 202 | 4 | 数字 1–278 + ZG1–8 + UNKNOWN-01~04 |

- 三套的 special 均**全部**与 MARD 291 特殊系列 HEX 精确重合、无“分组补色”；221 个常规色全部可配色。
- 上游未标注材质，special 为 **按 HEX 等价推断**（非品牌官方声明，可在选色面板手动启用）；只表示颜色/效果接近，不表示色号体系相同或可平移。
- 盼盼/咪小窝 UNKNOWN 保留原始 HEX/RGB，`unidentified: true`、`originalCode: '-'`、`name = code`，不参与配色；4 个 UNKNOWN 的 HEX（`#F7D4E8`、`#F1FA7D`、`#5EE88C`、`#F8F5FE`）在两套中相同。
- 漫漫上游 5 处错标已按上游仓库多路交叉验证结果修正：`A20`（原误标 A10）、`A8`（原 E8）、`A9`（原 E9）、`G1`（原 G12）、`Q1`（原 Q13）；HEX/RGB 沿用原始采样值。

### 5.4 Artkal：特殊材质、透明色与合并关系

- **C 197**：C 157 + CE 17 常规；**CG 7 + CP 7 特殊材质（special）**，官方 RGB PDF 未发布其数值，采用官方色卡图可见色块采样参考值；**CT 9 透明（transparent）**，原始 HEX 为 `#RRGGBBAA`（alpha=128），本应用截断为 6 位 HEX、RGB 取三通道并置 `transparent: true`；`transparent` 的 alpha 不是官方物理透光率。
- **M 221**：色号结构对应 MARD 221（`MA1↔A1` … `MH↔H`、`MM1↔M1`），但 HEX 为 Artkal 官方 M 系列色值，**与 MARD 221 仅 1 色同 HEX**（`H2↔MH2 #FFFFFF`）；跨品牌请按颜色而非色号换算。**MH1 透明**：官方仅标 Transparent、无 RGB 数值，显示值取 `#FFFFFF`（原始 `#FFFFFF00`）；`MH1` 与 `MH2` 的 `#FFFFFF` 重复 HEX（保留条目、色号唯一）。
- **418 = C197 ∪ M221**（C/M 色号不相交、并集完整、同码 HEX 与各自来源一致）：14 special + 10 transparent，394 色可配色。合并后 `#FFFFFF` 出现在 `C01/MH1/MH2`、`#000000` 出现在 `C02/MH7`，唯一 HEX 415。
- **S 199**（5mm 中豆，社区实测值）：S 159 + SE 15 常规；**SG 夜光 3、SL 闪光 4、SN 霓虹 4、SP 珠光 8** + `S63 Metallic Gold`（名称含 Metallic）共 20 special；**ST 透明 6**；173 色可配色。`S41 Copper`、`S42 Silver` 为普通色，保持可配色。上游 225 色版本还含 `SUV`/`SD` 组，本数据（199 色）未含。

### 5.5 Perler / Hama

- **Perler 103**：`P01–P98`、`C01–C77`、`N01`；仅 `N01 Neon Blue` 标 special（102 可配色）；本套无透明/夜光/亮片/珠光/金属款；保留英文名与 `80-xxxxx` SKU。社区实测值（Perler 未发布官方 RGB）。
- **Hama 92**：`H01–H119` 共 92 色（中间有跳号）；`Transparent`（H13/H14/H15/H16）、`Clear`（H19）、`Translucent`（H24/H25/H72/H73/H74）共 10 transparent；`Neon`（H32/H34–H38，6）、`Fluorescent`（H39–H42，4）、`Glow in the Dark`（H55–H57，3）、金属 `H61–H63`（Gold/Silver/Bronze，3）、`Pearl`（H64，1）共 17 special；其余 65 色可配色。社区实测值（Hama 未发布官方 RGB）。

### 5.6 重复 HEX 汇总（保留条目，仅要求色号唯一）

| 色卡 | 重复 HEX | 涉及色号 |
| --- | --- | --- |
| `coco-291` | `#FFFFFF`、`#FFFDF7` | A01/L14；A03/A11 |
| `manman-278` | `#D093BC` | S8/S9 |
| `artkal-m-221` | `#FFFFFF` | MH1/MH2（MH1 为透明占位色） |
| `artkal-418` | `#FFFFFF`、`#000000` | C01/MH1/MH2；C02/MH7 |

其余 8 套无重复 HEX。**测试只断有色号唯一，不要求 HEX 唯一**；重复 HEX 影响同色去重/跨品牌换算逻辑，UI 如做“按颜色去重”需留意。

### 5.7 豆径与物理尺寸

- **MARD**：2.6mm 小豆常用，同时有 5mm 口径；同色号均有销售，**以实际商品豆径为准**。`beadSize = "2.6mm / 5mm"`，`beadSizeNote` 含两种口径，因此 `recommendedBoardForPalette()` 返回 `null`（不强行推荐板型）。
- **COCO / 漫漫 / 盼盼 / 咪小窝**：2.6mm 小豆常用；如实际购买到 5mm 版本，以商品豆径为准并改用 5mm 板型（描述中已注明）。
- **Artkal C/M**：2.6mm；**Artkal S**：5mm；**Perler / Hama**：5mm。

### 5.8 其他限制

- HEX/RGB 是**屏幕参考值**，不是分光测色结果；同一色号在不同屏幕、批次、光线与熨烫状态下观感不同。特殊材质（珠光/温变/光变/夜光/果冻/透明/金属/亮片/霓虹/荧光）尤其无法用单一 HEX 表示。
- 品牌名称与色号归各品牌所有；本应用与 MARD、COCO、漫漫、盼盼、咪小窝、Artkal、Perler、Hama 等品牌无关联，也未获其官方认证。
- 上游数据可能更新：`normalized.json` 记录了本次构建所用原始文件的 SHA-256，便于比对。

---

## 6. 拼豆板规格

`BOARDS` 共 10 项：`5mm-14`、`5mm-29`、`5mm-49x69`、`2.6-28`、`2.6-50`、`2.6-52`、`2.6-57`、`2.6-78`、`2.6-104`、`10mm-12`；`DEFAULT_BOARD_ID = '5mm-29'`；`popular` 为 `5mm-29` 与 `2.6-52`。

| id | 名称 | 排钉 | 钉距（mm） | 钉位区（mm） | 总钉数 | 说明 |
| --- | --- | --- | ---: | --- | ---: | --- |
| `5mm-14` | 5mm 小方板 14×14 | 14×14 | 5 | 70 × 70 | 196 | 入门小板，约 7.0 cm；多数无拼接卡扣 |
| `5mm-29` | 5mm 标准方板 29×29（popular） | 29×29 | 5 | 145 × 145 | 841 | 5mm 通用标准拼接板，约 14.5 cm |
| `5mm-49x69` | Perler 超大板 49×69 | 49×69 | 5 | 245 × 345 | 3,381 | 按来源记 `cols=49, rows=69`，横放即 69×49；约 24.5 × 34.5 cm；不可拼接 |
| `2.6-28` | 2.6mm 小豆小板 28×28 | 28×28 | 2.6 | 72.8 × 72.8 | 784 | Perler Mini 入门装常见小板，约 7.3 cm |
| `2.6-50` | 2.6mm 小豆方板 50×50（Artkal） | 50×50 | 2.6 | 130 × 130 | 2,500 | Artkal 经典小豆板，约 13.0 cm；与 52/57 不能互拼 |
| `2.6-52` | 2.6mm MARD 常见板 52×52（popular） | 52×52 | 2.6 | 135.2 × 135.2 | 2,704 | MARD 2.6mm 主力板（Beadles 同规格），约 13.5 cm |
| `2.6-57` | 2.6mm 大板 57×57（Hama / Artkal CB02 等） | 57×57 | 2.6 | 148.2 × 148.2 | 3,249 | Hama 小豆 No.594 / Artkal CB02 等；**Perler Mini 入门板实为 28×28**，57×57 常被当作 Perler Mini 大板 |
| `2.6-78` | 2.6mm MARD 中板 78×78 | 78×78 | 2.6 | 202.8 × 202.8 | 6,084 | 78 格图一块放下，约 20.3 cm |
| `2.6-104` | 2.6mm MARD 大板 104×104 | 104×104 | 2.6 | 270.4 × 270.4 | 10,816 | 104 格图一块放下，约 27.0 cm；亦常见于 104×104 LED 智能板生态 |
| `10mm-12` | 10mm 儿童大豆板 12×12 | 12×12 | 10 | 120 × 120 | 144 | Hama Maxi / Perler Biggie 一类，约 12.0 cm |

换算与 `src/lib/layout.ts` 一致：

- `boardWidthMm = cols × pitchMm`、`boardHeightMm = rows × pitchMm`；`5mm-29` → **145 mm**，`2.6-52` → **135.2 mm**，`2.6-57` → **148.2 mm**，`2.6-78` → **202.8 mm**，`2.6-104` → **270.4 mm**，`5mm-49x69` → **245 × 345 mm**，`10mm-12` → **120 mm**。
- 尺寸是**钉位区**（不含外框）；实物外框通常比钉位区大 1–2 cm。熨烫后成品可能膨胀 1–3%。
- `category` 由钉距决定：`pitchMm >= 8 → 10mm`、`>= 4 → 5mm`、否则 `2.6mm`（与 `resolveBoard` 的自定义板口径一致）；板 id 前缀分别为 `5mm-`、`2.6-`、`10mm-`。
- 兼容性：5mm 标准板跨品牌豆可混摆，但 Perler / Hama / Artkal 的多板卡扣互不兼容；2.6mm 的 50 / 52 / 57 钉板钉数与卡扣不同，**不能互拼**；Hama 小豆实物约 2.5mm，插 2.6mm 板会偏紧。

---

## 7. 测试与校验

```bash
npx vitest run tests/data.test.ts   # 37 项数据测试
node scripts/build-data.mjs --check # 幂等 / 生成物一致性校验
```

`tests/data.test.ts` 覆盖：

1. **整体结构**：12 套色卡顺序与默认色卡；逐套 total / matchable / special / transparent / unidentified 基线；全库合计（2890 / 2464 / 382 / 37 / 8）；元数据完整性；`recommendedBoardForPalette` 行为（MARD 双口径 → null）。
2. **颜色条目**：色号唯一、HEX 合法大写、RGB 与 HEX 逐通道一致、flag 为 boolean、UNKNOWN 字段、名称规则、Perler SKU、按唯一 HEX 核对的重复组（不要求 HEX 唯一）、排序。
3. **MARD**：221 ⊂ 291（code/HEX 逐色一致）；221 全部可配色；291 的 P/Q/R/T/Y/ZG 70 色 special、仅 T1 同时 transparent；221 采用 github 版（不混用 alfonse 版 HEX）。
4. **国内 HEX 等价推断**：MARD 291 特殊系列 70 个唯一 HEX 作基准；漫漫 57 / 盼盼 64 / 咪小窝 65 / COCO 60 的 special 与 HEX 重合双向一致；各套 221 常规色全部可配色；UNKNOWN-01~04；COCO 部分识别（60/291）与 231 可配色；`L14`/`W1`/`A01`/`GB1` 保持常规。
5. **COCO 与 MARD 的关系**：两套不同编号体系与不同色集；COCO 与 MARD 221 仅 2 色重合（A01/L14 `#FFFFFF` ↔ H2）；与 MARD 291 共 61 个 HEX / 62 对色号，其中 60 对落特殊系列、2 对为 `#FFFFFF`；0 对同码；**不做“同色异码”断言、不假设色号平移**。
6. **Artkal**：C197 的 CG/CP/CT 与计数；M221 的 MH1 与色号结构映射（`M` + MARD 码，仅 1 色同 HEX）；418 并集与 special/transparent 集合；S199 的 20 special / 6 transparent 精确集合与不误伤普通色。
7. **Perler / Hama**：special / transparent 精确集合；`N01`；Hama 金属色显式 H61–H63；Pastel/Cloudy/Matt 保持可配色；Perler SKU。
8. **拼豆板**：10 项 id / 钉数 / 钉距 / category / 前缀约定；`5mm-49x69` 的 `cols=49, rows=69`；`2.6-57` 命名与 Perler Mini 28×28 说明；`2.6-52` 为 MARD 常见板；逐板 `computePlacement` 物理尺寸（29×29@5mm=145、52×52@2.6mm=135.2 等）；与 `layout.ts` 的 `resolveBoard` / `getGenerationTarget` / 多板 / 自由尺寸协同。
9. **署名与许可**：`ATTRIBUTIONS` 覆盖 HansBug（MIT）、craft-color-codes（CC BY 4.0 + 署名文本 + maxcleme MIT）、Bitbead（CC BY 4.0，注明 COCO 数据未采用）、板型参考站；`DATA_SOURCES_TEXT` 含完整中文署名、口径与已知差异，且不含“同色异码”表述；每套 `sourceLabel` / `sourceUrl` / `license` 指向正确来源；描述中有“按 HEX 等价推断 / 非官方材质声明 / 可手动启用”说明。

`--check` 幂等校验同时覆盖 `palettes.ts`、`boards.ts`、`attribution.ts`、`normalized.json` 四个产物。

---

## 8. 修改指引

1. 改数据：编辑 `scripts/build-data.mjs` 中的 `PALETTES` / `BOARDS` / `ATTRIBUTIONS` 定义（元数据、规则、期望计数、说明文本），或更新 `_research/palettes/<id>/colors.json` 原始数据。
2. 运行 `npm run data:build`（会自动校验；期望计数不匹配会失败并列出原因）。
3. 同步更新 `tests/data.test.ts` 的 `EXPECTED` 基线与相关抽查、以及本 README 的计数表。
4. 运行 `node scripts/build-data.mjs --check` 与 `npx vitest run tests/data.test.ts`。
5. 若仅需临时关闭国内 HEX 等价推断：`node scripts/build-data.mjs --no-mark-mard-specials`（记得之后重建默认口径并更新测试/README）。

后续可考虑：

- UI 在 COCO 色卡旁明确提示“特殊色为部分识别（60/291），其余 231 色未判定材质”；
- 若拿到 COCO 官方材质清单，可把 60/291 的推断升级为有依据的标记并提高覆盖率；
- Hama Neon/Fluorescent、Perler Neon 是否继续排除可按实际用户反馈调整（见 §4.3 的影响说明）；
- MARD 221 若后续需要与 alfonse 版切换，可在 `PALETTES` 中换 `rawId`（但会破坏 221 ⊂ 291 的 HEX 一致性，需同步评估）。
