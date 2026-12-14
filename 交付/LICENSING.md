# 开源许可与文件标注（Licensing Map）

> 豆格 · 拼豆图纸转换器（DOUGE）· 2026-12-15
> 本文是**文件级许可地图**：说明哪些内容由本项目以 MIT 开源，哪些内容沿用第三方原许可，哪些文件是例外。第三方许可全文在 [`licenses/`](licenses/)，摘要与合规提示在 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。
>
> 原则：**属于自己的原创代码/测试/脚本/文档 → MIT；使用到的第三方数据、字体、依赖、协议 → 原样继承其许可，不重新许可、不覆盖、不加额外限制；无法用 MIT 覆盖的 BLE 模块 → 单独例外并明确标注。**

---

## 1. 一眼看懂

| 内容 | 位置 | 许可 / 权利归属 | 你需要做什么 |
| --- | --- | --- | --- |
| 本项目原创源代码、测试、构建脚本、文档 | `src/`（除下文特别标注）、`tests/`、`scripts/`、`index.html`、`vite.config.ts`、`package.json`、根目录文档 | **MIT**，© 2026 ttxl314（见 [`LICENSE`](LICENSE)） | 保留版权与 MIT 许可文本；可自由使用、修改、分发、商用 |
| 三张原创示例图（橘猫头像、落日山海、像素郁金香） | `src/assets/samples/cat.png`、`sunset.jpg`、`tulip.png` | **CC0 1.0**（本项目原创） | 无需署名；欢迎保留来源 |
| NASA 蓝色弹珠 | `src/assets/samples/earth.jpg` | **公有领域**（NASA / Apollo 17 crew，1972） | 保留来源说明；不得暗示 NASA 认可 |
| Noto Serif SC 700 子集字体 | `src/assets/fonts/noto-serif-sc-700.woff2` | **SIL OFL 1.1**，Copyright 2012 Google Inc. | 保留版权与 OFL 全文；字体本身仍受 OFL 约束 |
| 国内色卡数据（MARD 221/291、COCO 291、漫漫 278、盼盼 289、咪小窝 290、Artkal C197/M221/418） | `src/data/palettes.ts`（部分）、`src/data/attribution.ts` | **MIT**，© 2026 HansBug（HansBug/pindou-color-data） | 保留版权与 MIT 全文 |
| Perler 103、Hama 92、Artkal S 199 色值/英文名；MARD 英文描述名 | `src/data/palettes.ts`（部分）、`src/data/attribution.ts` | **CC BY 4.0**，© MakeBead（craft-color-codes） | 保留署名、许可链接、注明修改（见第 4 节） |
| Perler/Hama/Artkal S 的原始采样值 | 同上（经 MakeBead 再分发） | **MIT**，© 2020 maxcleme（beadcolors） | 保留版权与 MIT 全文 |
| 拼豆板规格（钉数/钉距/物理尺寸） | `src/data/boards.ts` | 事实性规格；本项目整理与代码 **MIT**；参考站见 `attribution.ts` | 保留来源链接；规格以实物为准 |
| 拼豆板 BLE 帧模块 | `src/lib/export/ble.ts`、`tests/export-ble.test.ts` 及 BLE 输出/manifest | **例外：不适用 MIT**；Smart Pixel Board Open SDK License（个人免费 + 商用授权，**非开源**），© 酷猫拼豆团队 | 保留其许可与声明；**商用需取得 pindouban 授权**；不得声称官方兼容 |
| npm 运行时与直接开发依赖 | `node_modules/`（不随源码提交）；构建产物内联运行时依赖 | MIT / ISC / Apache-2.0 / 等（各包原许可） | 保留第三方声明；全文见 `licenses/npm/` |
| 原始调研资料、第三方仓库克隆、原始色卡 | `_research/` | 各自原许可（MIT、CC BY 4.0、OFL、pindouban 等） | 保留来源与许可；详见 `_research/LICENSES.md`；大文件默认不入库 |
| 构建产物（离线单文件、示例导出等） | `dist/`、`交付/` | 混合：MIT + 上述第三方/例外 | 分发时附带 `LICENSE`、`LICENSING.md`、`THIRD_PARTY_NOTICES.md`、`licenses/` |

> 这不是“整库单一 MIT”。准确表述是：**原创代码以 MIT 开源；第三方内容沿用其原许可；BLE 模块为非开源例外。**

---

## 2. 文件级 SPDX 标注约定

每个可标注的源码/测试/脚本文件顶部都有 SPDX 标识；二进制资源在相邻 README 中标注。

| SPDX 标识 | 含义 | 适用文件 |
| --- | --- | --- |
| `SPDX-License-Identifier: MIT` | 本项目原创内容，MIT | `src/**`（除下表）、`tests/**`（除 `export-ble.test.ts`）、`scripts/**`、`index.html`、`vite.config.ts`、`tests/e2e/**`、`tests/export-verify/**` |
| `SPDX-License-Identifier: MIT AND CC-BY-4.0` | 原创编排/代码 MIT + 其中 MakeBead 数据 CC BY 4.0 | `src/data/palettes.ts`、`src/data/attribution.ts`（由 `scripts/build-data.mjs` 生成） |
| `SPDX-License-Identifier: LicenseRef-Pindouban-1.3.0` | 非开源例外；个人免费 + 商用授权 | `src/lib/export/ble.ts`、`tests/export-ble.test.ts` |
| 无 SPDX 头 | 二进制资源，许可见 README | `src/assets/samples/*`、`src/assets/fonts/*`、`licenses/**`、`_research/**` |

> `LicenseRef-Pindouban-1.3.0` 指 [`licenses/LicenseRef-Pindouban-1.3.0.txt`](licenses/LicenseRef-Pindouban-1.3.0.txt)（与 `licenses/pindouban-LICENSE.md` 同一文本）。
> `MIT AND CC-BY-4.0` 表示该文件同时包含两种许可的内容：本项目原创部分按 MIT，MakeBead 数据部分按 CC BY 4.0；不是把 CC BY 数据改成 MIT。

`src/data/boards.ts`、`src/data/samples.ts` 为 MIT；`src/data/samples.ts` 引用的示例图片许可见第 4 节。

---

## 3. BLE 模块：唯一的非开源例外

**文件**

- `src/lib/export/ble.ts` — pindouban V1.3.0 的 0x01/0x02/0x03 帧生成、设备预设、manifest、`BLE_LICENSE_NOTE` 等。
- `tests/export-ble.test.ts` — 上述实现的测试（同样按例外处理，避免把协议实现/测试单独套上 MIT）。
- 由上述模块生成或附带的内容：`ble.bin`、`ble-manifest.json`、硬件 ZIP 中的 BLE 文件、`manifest.txt` 中的 BLE 来源/许可说明。

**许可**：Smart Pixel Board Open SDK License（“个人免费 + 商用授权”，**不是开源许可**），版权所有 © 酷猫拼豆团队。全文见 [`licenses/LicenseRef-Pindouban-1.3.0.txt`](licenses/LicenseRef-Pindouban-1.3.0.txt)。

**允许**：个人学习、研究、实验、非商业作品、个人二次开发与功能扩展；非商业场景分发修改后的代码/文档。
**商用需事先授权**：销售/出租/捆绑硬件、集成到收费产品或服务、企业内部商业系统、SaaS、品牌定制、OEM/ODM 量产等。
**禁止**：删除/篡改版权、商标、许可声明；冒充官方兼容/认证；绕过鉴权；违法用途。

**与本仓库其他部分的关系**

- `src/lib/export/hardware.ts`、`src/lib/export/index.ts`、`src/components/ExportModal.tsx`、`src/components/InfoModal.tsx` 中涉及 BLE 的调用/提示文本是原创代码（MIT），但**只要使用 BLE 功能/输出，就必须同时遵守 pindouban 许可**；不能因为调用方是 MIT 就认为 BLE 输出可商用。
- 本项目**不包含** 0x04 / 0x10 / 0x11 / 0xA1 / 0xA2 / 0xA3 等扩展指令，也不包含 Web Bluetooth 连接器；未在真机验证。
- 商用替代方案：取得 pindouban 授权，或替换为其他许可兼容的协议（如 Apache-2.0 的 pixdot-protocol）并重新适配。也可以只使用不依赖 BLE 的纯色底图/坐标/JSON 导出。
- **即使作为本项目作者**，若将 BLE 模块用于商用，也需按 pindouban 许可取得授权。

---

## 4. 数据许可、署名与修改说明

### 4.1 HansBug/pindou-color-data（MIT）

- 内容：MARD 221、MARD 291、COCO 291（A01…Z 18 组）、漫漫 278、盼盼 289、咪小窝 290、Artkal C197/M221/418 的色号、HEX/RGB、分组与 special/transparent/unidentified 标记。
- 版权：Copyright © 2026 HansBug；许可全文：[`licenses/HansBug-pindou-color-data-LICENSE.txt`](licenses/HansBug-pindou-color-data-LICENSE.txt)。
- 修改：从原仓库选取指定色卡版本、统一字段名/HEX 大写、与 MakeBead/maxcleme 数据合并、推断部分特殊/透明标记（仅表示颜色效果接近，不代表官方材质声明）。

### 4.2 MakeBead craft-color-codes（CC BY 4.0）

- 内容：Perler 103、Hama 92、Artkal S 199 的色值/英文名/Perler SKU；MARD 221/291 的英文描述名；MARD 291 特殊系列口径核对。
- 版权：© MakeBead（https://makebead.com）；许可全文：[`licenses/craft-color-codes-LICENSE-DATA.md`](licenses/craft-color-codes-LICENSE-DATA.md)、[`licenses/CC-BY-4.0.txt`](licenses/CC-BY-4.0.txt)。
- **CC BY 4.0 必需署名**：

  > Color data: craft-color-codes by MakeBead (https://makebead.com)
  > License: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)
  > Changes: extracted subsets (Perler 103, Hama 92, Artkal S 199, MARD 221/291 English names), normalized fields/HEX casing, merged with HansBug/pindou-color-data and maxcleme/beadcolors, and inferred some special/transparent flags.

- 署名出现在：`README.md`、`THIRD_PARTY_NOTICES.md`、`src/data/attribution.ts`（生成数据）、应用内“数据来源与许可”弹窗、本文件。对外再分发时请保留。
- 例外：Perler/Hama/Artkal S/Nabbi 的数值来自 maxcleme/beadcolors（MIT），由 MakeBead 整理；这部分同时保留 maxcleme 的版权与 MIT 全文。

### 4.3 maxcleme/beadcolors（MIT）

- 版权：Copyright © 2020 maxcleme；许可全文：[`licenses/maxcleme-beadcolors-LICENSE.txt`](licenses/maxcleme-beadcolors-LICENSE.txt)。
- 说明：本项目通过 MakeBead craft-color-codes 的再分发获取；未直接复制其仓库代码。

### 4.4 其他参考（未直接复制数据）

- Bitbead（CC BY 4.0）、pixel-beads、MakeBead 板型页、mypindou、PindouAI、拼豆开工：仅作交叉核对/分析参考；应用数据未采用 Bitbead 的 COCO 数据。引用与来源见 `_research/research-notes.md` 与 `调研报告.md`。
- 品牌名称与色号归各自权利人；本项目与 MARD、COCO、漫漫、盼盼、咪小窝、Artkal、Perler、Hama 等无隶属或官方合作。`LICENSE` 与 `THIRD_PARTY_NOTICES.md` 中的非官方声明继续有效。

---

## 5. 字体、示例图与 npm 依赖

### 5.1 字体

- `src/assets/fonts/noto-serif-sc-700.woff2`：Noto Serif SC 700 子集（界面标题用；约 180 KB），Copyright 2012 Google Inc.，**SIL OFL 1.1**；全文 [`licenses/OFL-NotoSerifSC.txt`](licenses/OFL-NotoSerifSC.txt)。
- 修改说明：用 fonttools 子集化以减小体积；字形与版权声明未改；字体本身继续受 OFL 约束，可随软件分发/嵌入，不得单独出售字体。
- 用户输入中的缺字回退到系统字体；不随包分发其他字体。

### 5.2 示例图

- `cat.png`、`sunset.jpg`、`tulip.png`：本项目原创（`scripts/make-samples.py`），**CC0 1.0**。
- `earth.jpg`：NASA Apollo 17 “The Blue Marble”（1972），美国联邦政府作品，**公有领域**；来源 <https://commons.wikimedia.org/wiki/File:The_Earth_seen_from_Apollo_17.jpg>；不暗示 NASA 认可。详见 [`src/assets/samples/README.md`](src/assets/samples/README.md)。

### 5.3 npm 依赖

- 项目直接依赖：`react`、`react-dom`、`jspdf`、`jszip`、`lucide-react`（运行时）；`vite`、`@vitejs/plugin-react`、`vite-plugin-singlefile`、`typescript`、`playwright-core`、`vitest`（开发）。
- 许可：React/React DOM MIT；jsPDF MIT；JSZip **MIT / GPL-3.0-or-later 双许可，本项目按 MIT 使用**；lucide-react ISC；Vite/插件 MIT；TypeScript/playwright-core Apache-2.0；Vitest MIT。
- 完整文本：[`licenses/npm/`](licenses/npm/README.md)（由 `npm run licenses:collect` 从当前 `node_modules` 自动收集；共 49 个包 = 运行时依赖树 + 直接开发依赖）。**重新生成时请运行 `npm run licenses:collect` 并提交更新。**
- 构建后单文件内联了 React、jsPDF、JSZip、lucide-react 及其运行时代码；再分发 `dist/` 或 `交付/` 时请附带 `licenses/npm/` 与 `THIRD_PARTY_NOTICES.md`。

---

## 6. 构建产物与交付包

- `dist/index.html`、`交付/豆格-拼豆图纸转换器.html`、`交付/示例导出/*` 为构建/示例产物，**不是单一许可**：
  - 原创代码 MIT；
  - 色卡数据按 HansBug MIT + MakeBead CC BY 4.0 + maxcleme MIT；
  - Noto 子集按 OFL 1.1；
  - 内置示例图 CC0 / NASA 公有领域；
  - 运行时代码按各 npm 许可；
  - **BLE `.bin` / manifest / 硬件 ZIP 中的 BLE 文件为 pindouban 例外，不可按 MIT 商用**。
- 对外分发 `交付/` 时，请保持 `LICENSE`、`LICENSING.md`、`THIRD_PARTY_NOTICES.md`、`licenses/` 与交付物同包；不要把 `pindouban` 写成“开源协议”或“官方兼容”。
- 应用内「数据来源与许可」弹窗会显示数据署名、示例图许可与 BLE 提示；`src/data/attribution.ts` 为生成文件。

---

## 7. 调研资料（`_research/`）

`_research/` 是过程资料，不是运行时依赖；公开仓库默认不提交大文件/第三方克隆（见 `.gitignore`）。交付包内附一份说明副本：`licenses/RESEARCH-LICENSES.md`。如保留或另行分发：

- `_research/palettes/`：原始色卡数据，保留 HansBug MIT / MakeBead CC BY 4.0 / maxcleme MIT 等来源与许可；详见 `_research/palettes/README.md` 与 `_research/LICENSES.md`。
- `_research/craft-color-codes/`：MakeBead 仓库副本，含 MIT / CC BY 4.0 许可文件；保留其 `LICENSE`、`LICENSE-DATA.md`、`SOURCES.md`。
- `_research/fonts/`：Noto Serif SC 原始 TTF（OFL 1.1）；大文件默认不入库。
- `_research/pindouban-LICENSE.md`、`_research/pindouban-*`：pindouban 协议资料，沿用其“个人免费 + 商用授权”；相关笔记/报告段落仅作研究引用，不改变其许可。
- `_research/research-notes.md`、`调研报告.md`：本项目原创整理（MIT），其中引用的第三方文字/数据归原作者；引用已尽量给出来源链接。
- `_research/shots/`、`_research/e2e-out/`、`_research/mobile-shots/`、`_research/formats/`：本项目截图/测试/导出产物；含色卡数据与字体的按上游许可处理；大文件默认不入库。
- `_research/craft-color-codes-1.1.0.tgz`：上游打包文件；保留其原许可。

---

## 8. 新贡献 / 新依赖怎么标

1. 自己新写的代码/测试/脚本：文件顶部加 `SPDX-License-Identifier: MIT`；文档在 README/NOTICE 中说明。
2. 新增第三方数据/字体/图片/代码：在 `THIRD_PARTY_NOTICES.md` 加条目（来源、版权、许可、用途、修改）；把许可全文放 `licenses/`；必要时加文件头或相邻 README；更新本文件。
3. 新增 npm 依赖：`npm install` 后运行 `npm run licenses:collect` 更新 `licenses/npm/`；在 `THIRD_PARTY_NOTICES.md` 的组件表补充直接依赖。
4. 不要给 MIT/CC BY/OFL/Apache 的第三方内容附加“非商用”或其他额外限制；不能把 pindouban 内容改标为 MIT/Apache。
5. 持续集成/发布前可运行：`npm test`、`npm run e2e`、`npm run licenses:collect`、`npm run check:publish`，并检查 `licenses/` 与 `LICENSING.md` 是否同步。脱敏/发布步骤见 [`PUBLISHING.md`](PUBLISHING.md)。

---

## 9. 常见问题

**Q：整个仓库是 MIT 吗？**
A：不是“单一 MIT”。原创代码是 MIT；第三方数据/字体/依赖保留原许可；`ble.ts` 与 BLE 测试是非开源例外。准确表述见本文开头与 `LICENSE`。

**Q：别人可以把整个项目拿去商用吗？**
A：可以商用 MIT 部分（需保留署名/许可）；不能未经授权商用 BLE 部分；MakeBead 的 CC BY 数据可商用但必须署名并注明修改；MARD/Perler 等品牌与色号需自行确认商标/采购合规。

**Q：为什么 BLE 不跟着 MIT 开源？**
A：它基于 pindouban 公开文档实现，而该文档是“个人免费 + 商用授权”的非开源许可；MIT 会允许下游商用，与上游条款冲突。要让 BLE 也 MIT，需取得 pindouban 作者书面授权或替换协议实现。

**Q：只用非商业许可能覆盖库的权限吗？**
A：不能。非商用只约束你自己的部分；MIT/CC BY/OFL 上游权利不能被“覆盖”，且 pindouban 仍需其许可/授权。详见第 3、4 节。

---

*本文件与 `THIRD_PARTY_NOTICES.md` 是工程合规梳理，不构成法律意见；大规模商用/发行前建议由专业律师复核。*
