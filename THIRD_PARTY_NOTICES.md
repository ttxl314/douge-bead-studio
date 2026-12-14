# 第三方数据、组件与许可声明

豆格 · 拼豆图纸转换器（下称“本项目”）包含或依赖以下第三方数据、字体与开源组件。
本文件不构成法律意见；如用于商业发布，请按各项许可要求完成署名、授权与合规复核。

> **本项目自身的开源范围**：原创源代码、测试、构建脚本与文档以 **MIT License** 开源（Copyright © 2026 ttxl314，全文见 `LICENSE`）。第三方数据、字体、协议与依赖**不改变其原许可**；其中 BLE 模块（`src/lib/export/ble.ts`、`tests/export-ble.test.ts` 及 BLE 输出）是**非开源例外**，沿用 pindouban 的“个人免费 + 商用授权”许可。逐文件地图见 `LICENSING.md`，许可全文见 `licenses/`。

## 1. 色卡与板型数据

### 1.1 HansBug/pindou-color-data

- 来源：https://github.com/HansBug/pindou-color-data
- 许可：MIT License，Copyright © 2026 HansBug
- 使用内容：MARD 221、MARD 291、COCO 291（A01…Z 18 组版本）、漫漫 278、盼盼 289、咪小窝 290、Artkal C197/M221/418 的色号、HEX/RGB、分组与特殊/透明/未识别标记；板型/色号口径参考。
- 说明：MARD 221 采用 `mard-221-github`，MARD 291 采用 `mard-291-github`，保证 221 ⊂ 291；`mard-221-alfonse-doudou` 仅作对照，不参与应用数据。
- 修改说明：选取指定版本、统一字段与 HEX 大写、与其它来源合并、推断部分特殊/透明标记（仅颜色效果参考，不代表官方材质）。
- 需保留：上述版权与许可声明；全文见 `licenses/HansBug-pindou-color-data-LICENSE.txt`。

### 1.2 MakeBead / craft-color-codes

- 来源：https://github.com/makebead/craft-color-codes
- 数据许可：CC BY 4.0（https://creativecommons.org/licenses/by/4.0/），© MakeBead（https://makebead.com）
- 使用内容：Perler 103、Hama 92、Artkal S 199 的色值、英文名称与 Perler SKU；MARD 221/291 的英文描述性名称。
- 必需署名（CC BY 4.0）：
  > Color data: craft-color-codes by MakeBead (https://makebead.com)
- 许可链接：https://creativecommons.org/licenses/by/4.0/ ；全文见 `licenses/CC-BY-4.0.txt` 与 `licenses/craft-color-codes-LICENSE-DATA.md`。
- 修改说明：从原数据提取 Perler 103 / Hama 92 / Artkal S 199 / MARD 英文名等子集，统一字段与 HEX 大小写，与 HansBug/pindou-color-data 和 maxcleme/beadcolors 合并，并推断部分特殊/透明标记。
- 其中 Perler、Hama、Artkal S 与 Nabbi 数值源自 maxcleme/beadcolors（https://github.com/maxcleme/beadcolors），MIT License，Copyright © 2020 maxcleme。
- 全文见 `licenses/maxcleme-beadcolors-LICENSE.txt`。

### 1.3 其他参考（未直接复制页面数据）

- Bitbead 比特拼豆：https://bitbead.pomodiary.com/zh/colors ；数据仓库 https://github.com/pomodiary/bitbead.app/tree/main/data ，CC BY 4.0。仅作跨品牌色差、材质口径与主流度参考；其 COCO 数据为另一套公开数据，本项目未采用。
- pixel-beads MARD 色号表：https://www.pixel-beads.com/zh/mard-bead-color-chart （MARD 291 特殊系列材质语义核对）。
- 板型参考：MakeBead（https://makebead.com/zh-Hans/perler-bead-pegboard/）、mypindou（https://mypindou.com/zh-tw/guides/baseboard/）、PindouAI（https://pindouai.app/blog/pegboard-size-and-bead-count-guide）、拼豆开工（https://beadpatternapp.com/zh-hans/board-size/）。
- 功能调研参考：App Store 公开页面（爱拼豆、像素工坊、小鸡拼豆、爱拼豆会赢、Beadify、拼豆家等）、酷猫拼豆公开介绍、PindouAI、拼豆开工、MakeBead、Zippland/perler-beads、perler-beads-ai、PerlerBeadAI 等；详见《调研报告.md》。

### 1.4 色卡数据的重要限制

- 所有 HEX/RGB 均为屏幕参考值，来自色卡图、实物采样或公开工具数据，不是分光测色；不同屏幕、批次、光线、材质与熨烫状态都会影响观感。
- 色号体系与品牌名称归各自权利人所有；本项目与 MARD、COCO、漫漫、盼盼、咪小窝、Artkal、Perler、Hama 等品牌无隶属或官方合作关系。
- 特殊材质色（珠光、夜光、温变、光变、亮片、透明等）无法用单一 HEX 表达；默认不参与自动配色，可在选色面板手动启用，但不代表官方材质声明。
- 具体口径与已知差异（MARD 221 两版 77 色不同、COCO 与 MARD 291 属不同色集、COCO 特殊色为部分识别 60/291 等）见应用内「数据来源与许可」及 `_research/palettes/README.md`。

## 2. 字体

- **Noto Serif SC**（子集化 WOFF2，仅含界面用字）
  - 版权：Copyright 2012 Google Inc. All Rights Reserved.；Noto 为 Google LLC 商标。
  - 许可：SIL Open Font License 1.1（https://openfontlicense.org/）。
  - 来源：Google Fonts（https://fonts.google.com/noto/specimen/Noto+Serif+SC）。
  - 修改说明：本项目使用 fonttools 对字形做子集化，仅用于界面标题与品牌显示；用户输入的缺字会回退到系统字体。字体本身继续受 OFL 1.1 约束。
  - 许可全文：`licenses/OFL-NotoSerifSC.txt`。

## 3. 硬件协议与相关许可

### 3.1 pindouban 智能拼豆板协议文档

- 来源：https://github.com/tumao7/pindouban
- 许可：**Smart Pixel Board Open SDK License**（“个人免费 + 商用授权”，非开源许可）。
  - 个人学习、研究、实验、非商业作品、个人二次开发与分发允许。
  - 销售/出租/捆绑硬件、集成到收费产品或服务、企业内部商业系统/SaaS/品牌定制、OEM/ODM 量产等商用行为，必须事先取得授权。
  - 详阅：https://github.com/tumao7/pindouban/blob/main/LICENSE.md
- 本项目使用方式：仅依据其公开文档 V1.3.0 的示例帧格式（0x01 清屏、0x02 绘点、0x03 提交）实现可选的 `.bin` 数据帧与 manifest 导出；**不包含** 0x04/0x10/0x11/0xA1/0xA2/0xA3 等扩展指令，也不包含 Web Bluetooth 直连。
- **文件级例外**：`src/lib/export/ble.ts`、`tests/export-ble.test.ts` 以及 BLE `.bin`/manifest 输出**不适用 MIT**，继续沿用本许可（SPDX：`LicenseRef-Pindouban-1.3.0`；全文见 `licenses/LicenseRef-Pindouban-1.3.0.txt`）。调用/展示 BLE 的其他文件（`hardware.ts`、`index.ts`、`ExportModal.tsx` 等）本身为 MIT，但使用 BLE 功能/输出仍须遵守本许可。
- **未在真实硬件上验证**；不同固件可能需要握手/鉴权/额外时序。若用于商业产品，请先取得原协议授权，或替换为 Apache-2.0 的 pixdot-protocol（https://github.com/oxyroid/pixdot-protocol）等方案。

### 3.2 其他硬件与自动机

- X-Pixel 自动拼豆系统（西交利物浦大学创新工场）：https://www.xjtlu.edu.cn/zh/study/departments/entrepreneurship-and-enterprise-hub/innovation-factory/student-project/innovation-factory-projects/x-pixel
- 拼豆家 / 酷猫拼豆等商业 App 的硬件能力仅作调研参考；本项目不包含其私有协议实现。

## 4. 示例图片

- 橘猫头像、落日山海、像素郁金香：本项目原创绘制（脚本 `scripts/make-samples.py`），以 CC0 公有领域方式提供。
- 蓝色弹珠（The Blue Marble）：NASA / Apollo 17 crew，1972；美国联邦政府作品，公有领域（NASA）。来源：https://commons.wikimedia.org/wiki/File:The_Earth_seen_from_Apollo_17.jpg 。仅作示例，不代表 NASA 对本项目的认可。

## 5. 开源软件组件

| 组件 | 用途 | 许可 | 版权/链接 |
| --- | --- | --- | --- |
| React / React DOM | UI 框架 | MIT | © Meta Platforms, Inc. https://react.dev |
| Vite / @vitejs/plugin-react | 构建与开发服务器 | MIT | © VoidZero Inc. / Evan You https://vite.dev |
| vite-plugin-singlefile | 离线单文件构建 | MIT | https://github.com/richardtallent/vite-plugin-singlefile |
| TypeScript | 类型系统 | Apache-2.0 | © Microsoft https://www.typescriptlang.org |
| lucide-react | 图标 | ISC | © Lucide Contributors https://lucide.dev |
| jsPDF | PDF 生成 | MIT | © James Hall & contributors https://github.com/parallax/jsPDF |
| JSZip | ZIP 打包 | MIT / GPL-3.0 双许可（本项目按 MIT 使用） | © Stuart Knightley https://github.com/Stuk/jszip |
| Vitest | 单元测试 | MIT | © VoidZero Inc. https://vitest.dev |
| playwright-core | 端到端测试（仅开发） | Apache-2.0 | © Microsoft https://playwright.dev |

各组件完整许可文本已自动收集到 `licenses/npm/`（由 `npm run licenses:collect` 生成，含运行时依赖与直接开发依赖；索引见 `licenses/npm/README.md`）。构建产物中已内联上述运行时组件的必要代码；分发时请保留本声明及相应版权信息。JSZip 按 MIT 使用（其包为 MIT / GPL-3.0-or-later 双许可）。

随交付包附带的主要许可全文位于 `licenses/`：`HansBug-pindou-color-data-LICENSE.txt`（MIT）、`maxcleme-beadcolors-LICENSE.txt`（MIT）、`craft-color-codes-LICENSE.txt` 与 `craft-color-codes-LICENSE-DATA.md`（MIT / CC BY 4.0）、`CC-BY-4.0.txt`、`OFL-NotoSerifSC.txt`（SIL OFL 1.1）、`LicenseRef-Pindouban-1.3.0.txt` / `pindouban-LICENSE.md`（个人免费 + 商用授权）、`npm/`（各 npm 依赖）；原始调研资料的许可见源码仓库 `_research/LICENSES.md`（交付包副本：`licenses/RESEARCH-LICENSES.md`）。

## 6. 合规提示

1. 对他人照片、插画、动漫角色、商标形象等进行“照片转图纸”并公开/商用前，请确认素材授权；不要用本工具制作侵权或违法内容。
2. 使用品牌色号进行采购与商业生产前，请核对品牌官方色卡与实物；本工具不保证色号/颜色与官方完全一致。
3. 若将 BLE 导出或硬件包用于商业产品，请先解决 pindouban 协议授权与实机兼容性；本项目不构成任何官方兼容或认证声明。
4. 数据许可（CC BY 4.0、MIT、OFL）要求署名；发布衍生作品时请保留本文件与《调研报告.md》中的来源清单。
5. **本项目自身**：原创代码与文档按 `LICENSE`（MIT，© 2026 ttxl314）开源；第三方部分按各自原许可；BLE 模块为 pindouban 例外，不适用 MIT。完整文件级映射见 `LICENSING.md`。
6. 若再分发 `dist/`、`交付/` 或打包后的 HTML，请把 `LICENSE`、`LICENSING.md`、本文件、`licenses/` 一并附带；不要把整包描述为“全部 MIT”或“全部开源”。
