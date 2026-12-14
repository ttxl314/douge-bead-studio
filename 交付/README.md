# 豆格 · 拼豆图纸转换器（DOUGE）

> 把喜欢的图，拼成一颗颗豆子。一个完全在本机浏览器运行的拼豆图纸工作台：适配拼豆板、真实品牌色号、逐格精修、可打印、可交给硬件。

![初始界面](screenshots/01-interface.png)

## 是什么

豆格把「图片 → 拼豆图纸 → 备料 → 打印 → 硬件」串成一条可复现链路：

- **多格式图片**：文件选择 / 拖拽 / 粘贴；PNG、JPG、WebP、GIF、BMP、SVG、AVIF；HEIC/TIFF 给出转换提示。
- **真实板型**：10 种常见拼豆板 + 自定义板型；单板适配（留边 0–3 格）、多板拼接（≤8 块 / 单边 ≤208 格）、自由尺寸（1–160 格，可锁比例、对齐整板）。
- **真实色号**：12 套带来源色卡（MARD 221/291、COCO 291、漫漫 278、盼盼 289、咪小窝 290、Artkal C197/M221/418/S199、Perler 103、Hama 92），共 2890 色，其中 2464 色默认可自动配色；支持自定义 CSV/JSON 色卡与「只选我有的色号」。
- **感知配色**：sRGB → Lab → CIEDE2000；用色上限 8–64/不限（Lab 加权 k-means + 互异色号贪心选择）；Floyd–Steinberg / Bayer 4×4 抖动；平均/主导色/最近邻三种采样；边缘洪水背景去除；亮度/对比度/饱和度；极少量色合并与孤立单颗清理。
- **逐格精修**：画笔、橡皮、填充、吸管、右键取色、40 步撤销/重做、全图换色、按色号聚焦、成品圆豆模拟。
- **备料与工程**：逐色 BOM、已有颗数→缺口；`.douge.json` 保存/打开（含原图、设置、手动改图、自定义色卡、备料记录）。
- **手机 / 平板适配**：≤1120px 自动切为应用式布局——底部导航（图片/板型/色号/清单/导出）+ 底部设置面板 + 顶栏「更多」菜单；触屏画笔/填充/吸管、浏览模式单指平移、缩放；竖屏为主，横屏可滚动；桌面三栏保持不变。详见 [`使用说明.md`](使用说明.md) 2.1。
- **导出**：
  - 打印 PDF：A4/A3、1:1 实际尺寸 / 1.5× / 2× / 适应页面、按板分页、封面、BOM（含已有/还差）、分色施工图、300 DPI、50 mm 校准尺。
  - 图片：标注 PNG、纯色块 PNG、硬件识别 PNG（按整板对齐、静区、四角定位标记、透明/白/哑光空底）。
  - 矢量与数据：按色分组 SVG、BOM CSV、坐标 CSV、硬件 JSON、工程 JSON。
  - 硬件包：ZIP（硬件底图 + JSON + 坐标/BOM CSV + manifest，可选 BLE 帧）。
  - BLE 数据帧：基于公开的 pindouban 协议文档 V1.3.0 示例（0x01/0x02/0x03，≤180 B/包，88 点/包，52/78/104/自定义设备居中），**未经实机验证**，商用需注意原协议授权（见 `THIRD_PARTY_NOTICES.md`）。

## 立即使用

- GitHub 仓库：[ttxl314/douge-bead-studio](https://github.com/ttxl314/douge-bead-studio)
- 交付版（离线单文件）：打开 [`交付/豆格-拼豆图纸转换器.html`](交付/豆格-拼豆图纸转换器.html)，或双击同目录 `打开豆格.bat`。推荐 Chrome / Edge；无需安装、无需联网、图片不上传。
- 用户手册：[`使用说明.md`](使用说明.md)
- 调研报告：[`调研报告.md`](调研报告.md)（板型、色库、竞品、硬件格式、功能取舍、许可与验收）
- 开源许可与文件标注：[`LICENSING.md`](LICENSING.md)（原创代码 MIT；第三方沿用原许可；BLE 为例外）
- 开源发布与脱敏清单：[`PUBLISHING.md`](PUBLISHING.md)（本机路径/邮箱/机器名/系统文件/git 身份检查）
- 本项目许可：[`LICENSE`](LICENSE)（MIT，© 2026 ttxl314，含范围与例外说明）
- 第三方声明：[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)
- 截图：[`screenshots/`](screenshots/)（界面、导出中心、PDF 封面/图纸/分色页、调研笔记、移动端、应用内许可说明）

## 开发

环境：Node.js 24+、npm 11+。Windows / macOS / Linux 均可；本项目在 Windows + Chrome/Edge 验证。

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # vitest：219 项（11 个测试文件）
npm run e2e        # 先构建离线单文件，再用 Playwright + 系统 Chrome 跑桌面 71 项 + 手机/平板 50 项
npm run build      # tsc -b + vite build → dist/index.html（离线单文件）
npm run data:build # 重建 src/data/*（读取 _research/palettes 与 craft-color-codes）
npm run licenses:collect  # 重新收集 npm 依赖许可文本 → licenses/npm/
npm run check:publish     # 开源发布前脱敏检查（个人路径/邮箱/机器名/密钥/系统文件）
python scripts/make-samples.py  # 重新生成 3 张原创示例图（蓝弹珠为 NASA 公有领域）
```

构建说明：

- `vite-plugin-singlefile` 将 JS/CSS/字体/示例图/色卡数据全部内联进 `dist/index.html`，可 `file://` 双击运行。
- 色卡是构建期数据（`src/data/palettes.ts` 428 KB），运行时不请求网络。
- PDF 由 `jsPDF` 在浏览器生成，每页 300 DPI 离屏 Canvas 栅格化后整页嵌入；中文字体先用系统字体栈（含内嵌 Noto Serif SC 700 子集）渲染，再栅格化。
- 数据由 `scripts/build-data.mjs` 从公开来源生成；`--check` 可校验产物一致；`--no-download` 离线重建；`--no-mark-mard-specials` 可关闭特殊色 HEX 推断。

## 目录结构

```
├─ 交付/                      # 最终交付：离线单文件、启动脚本、文档、示例导出
├─ 调研报告.md / 使用说明.md / THIRD_PARTY_NOTICES.md / README.md
├─ index.html
├─ src/
│  ├─ App.tsx                 # 状态、生成调度、编辑、工程、快捷键、弹窗接线
│  ├─ types.ts                # 共享数据契约（色卡/板型/图纸/工程/导出）
│  ├─ components/             # TopBar、ImagePanel、BoardPanel、PalettePanel、Stage、PatternCanvas、
│  │                          # RightPanel、ColorPickerModal、InfoModal、ExportModal、MobileDock、MobileSheet、Toast
│  ├─ hooks/                  # useMediaQuery（手机/平板布局切换）
│  ├─ lib/
│  │  ├─ color.ts             # sRGB↔Lab、CIEDE2000（Sharma 34 组校验）
│  │  ├─ layout.ts            # pattern/workspace/placement/tile 几何
│  │  ├─ generate.ts          # 预处理、8× 超采样、k-means、抖动、清理
│  │  ├─ palette.ts           # 选色、最近色、自定义色卡解析
│  │  ├─ pattern.ts           # 统计、BOM、哈希、工作区展开
│  │  ├─ source.ts            # 图片加载与规范化
│  │  ├─ project.ts           # .douge.json 读写/校验
│  │  └─ export/              # PNG/PDF/SVG/CSV/JSON/BLE/ZIP 导出引擎
│  ├─ data/                   # palettes.ts、boards.ts、attribution.ts、samples.ts
│  ├─ assets/                 # 示例图、字体子集
│  └─ styles/                 # tokens.css、app.css
├─ scripts/build-data.mjs     # 色卡/板型数据构建
├─ scripts/make-samples.py    # 示例图生成
├─ tests/                     # 219 项 Vitest + tests/e2e（桌面 71 项 + 手机/平板 50 项离线 e2e）
├─ _research/                 # 原始调研资料、原始色卡、Playwright 截图（非运行时依赖）
└─ dist/                      # 构建产物
```

## 验收结果（2026-12-14）

| 验收 | 结果 |
| --- | --- |
| 单元测试 `npm test` | **11 文件 / 219 项全部通过**（颜色 41、生成 21、布局 17、数据 37、导出 103） |
| 离线单文件 e2e `npm run e2e` | 桌面 **71/71** + 手机/平板 **50/50** 通过（`file://` 加载、无外部请求、无控制台错误；多格式导入、编辑、备料、板型、色卡、工程、全部导出；手机端底部面板、触屏编辑、单指平移、顶栏菜单、工程保存/打开、PDF 下载；360/430/320 小屏、768 平板、844×390 横屏） |
| 导出浏览器实测 `tests/export-verify/` | 23 份导出产物、77 项弹窗交互、7 项 App 冒烟通过；PDF 经 pymupdf 复核 A4/A3 尺寸与 50 mm 校准尺；PNG/JSON/CSV/BLE/ZIP 逐项校验 |
| 视觉复核 | 封面、板图/页码示意、图纸页、BOM、分色施工图、多板分页、104 板回退、硬件底图、弹窗桌面/移动端 |
| 开源许可标注 | 73 个源码/测试/脚本文件全部带 SPDX（MIT 66、MIT AND CC-BY-4.0 2、CSS 3、`LicenseRef-Pindouban-1.3.0` 2）；`licenses/npm/` 收集 49 个依赖；数据/字体/协议/示例图/调研资料均逐项标注（`LICENSE`、`LICENSING.md`、`THIRD_PARTY_NOTICES.md`、`_research/LICENSES.md`） |

发布前修复：PDF 图纸/分色页色号字号（测量字体后未重设导致 100px 巨字）、封面/分色页 px↔mm 混用、区域分页把板内空白边距印成空白页；另修正 2.6mm 默认格内色号、104×104 的 A3 提示与弹窗 mm 浮点格式。

## 交付内容

- `交付/LICENSE`、`交付/LICENSING.md`、`交付/THIRD_PARTY_NOTICES.md`：本项目与第三方的许可/文件级标注
- `交付/豆格-拼豆图纸转换器.html`：离线单文件（约 2.6 MB），双击即用
- `交付/打开豆格.bat`：Windows 启动脚本
- `交付/手机访问.bat` / `交付/手机访问说明.txt`：同一 Wi-Fi 下用手机访问（自动起本地静态服务），或直接传文件到手机打开
- `交付/使用说明.md`、`交付/调研报告.md`、`交付/THIRD_PARTY_NOTICES.md`、`交付/README.md`
- `交付/示例导出/`：橘猫头像打印包 / 分色施工图打印包 / 标注图纸 PNG / 硬件包 ZIP + 落日山海打印包
- `交付/screenshots/`：桌面界面、导出中心、PDF 产物与手机/平板界面截图
- `交付/licenses/`：OFL、MIT（HansBug / maxcleme / npm 依赖）、CC BY 4.0、pindouban 协议、`LicenseRef-Pindouban-1.3.0` 全文

## 手机 / 平板适配

窄屏不再把三栏长表单堆在图纸下方，而是切成应用式布局：

- **底部导航**：图片 / 板型 / 色号 / 清单 / 导出；前四项从下方弹出设置面板（复用桌面同一套面板），改完点「完成，返回图纸」，改动实时重算。
- **顶栏**：品牌 + ☰「更多」（打开/保存工程、调研笔记、使用指南、数据来源）+ 导出图纸。
- **画布**：底部单行浮动工具条；浏览模式可用单指拖动平移放大后的画布，画笔/橡皮/填充/吸管下单指编辑；− / 适应 / + 缩放。
- **安全区与触控**：`viewport-fit=cover` + `env(safe-area-inset-*)`；面板输入框/按钮/底部导航放大到 36–44px 触控高度；横屏页面可滚动、图纸区保持 470px。
- **桌面不变**：>1120px 仍是三栏工作台；手机端工程文件、导出格式与本地处理逻辑与桌面完全一致。

手机端 e2e 覆盖：390×844 触屏填充/撤销、浏览模式 CDP 单指拖动平移（实测 scrollLeft 85）、取色弹窗层级（Esc 只关上层）、清单内备料与导出入口、顶栏菜单保存/打开工程、PDF 下载；以及 360/430/320/768/844×390 的溢出与布局检查。

![手机首屏](screenshots/09-mobile-home.png)

![手机清单面板](screenshots/10-mobile-bom-sheet.png)

## 关键设计决定

1. **几何分层**：`pattern`（图纸 W×H）→ `workspace`（对齐整板，含板内偏移/空钉位）→ `placement`（板数/物理尺寸）→ `tile`（每板切片）。UI、PDF、硬件 PNG、坐标 JSON、BLE 都从同一套几何推导，避免“图纸/板型/成品”混在一起。
2. **人看 / 机器看分离**：标注图纸（色号、坐标、图例、BOM）与机器底图（纯色块、无字、无抗锯齿、静区/定位标记）分开导出；硬件 JSON 同时给 pattern 坐标、board 坐标、workspace 坐标与 mm 值。
3. **颜色**：所有色卡用 CIEDE2000；限色不是简单截断，而是在 Lab 中聚类后映射到互异真实色号再归色；抖动在 Lab 空间做误差扩散。
4. **数据可溯源**：色卡来源/许可/特殊色/差异随数据生成；MARD 221 与 291 同 lineage；COCO 锁定 HansBug A01 版并注明特殊色只部分识别（60/291）；不跨品牌平移色号。
5. **诚实边界**：不宣称官方/测色；BLE 未实机验证且协议非开源；PDF 是 300 DPI 光栅而非矢量；不做 AI 生图、拍照识图、Web Bluetooth 直连、云端库存（详见路线图）。
6. **测试**：219 项 Vitest 覆盖颜色/生成/布局/数据/导出纯逻辑；`npm run e2e` 用真实 Chrome 对**离线单文件**做桌面 71 项 + 手机/平板 50 项验收（多格式导入、编辑、备料、工程、导出 PDF/PNG/SVG/CSV/JSON/BLE/ZIP、底部面板、触屏绘制与单指平移、无网络请求、无控制台错误）。另附 `tests/export-verify/` 浏览器实测（23 份导出产物、77 项弹窗交互）与 `交付/示例导出/` 供人工复核。

## 已知限制与路线图

- 见 `调研报告.md` 第 6.3 / 6.4 / 8 节与 `使用说明.md`「已知限制」。
- 手机 / 平板已做应用式布局与触屏 e2e（390×844 等），但未做 iOS Safari / 安卓真机全量走查；无双指捏合缩放、PWA 安装、系统分享/相册直连；横屏需上下滚动。
- 近期优先（P1）：反烫镜像专用导出、制作/跟拼模式（按色/按板/进度）、自动保存/草稿、余量/建议袋数、PDF 写入色卡来源/版本、手动改图后改设置的保护、Web Worker 性能。
- 中期（P1/P2）：拍照/截图识别已有图纸、Web Bluetooth 真机验证（先 52/78/104）、异形板、跨品牌参考色、AI 风格化（可选远程）、自动拼豆机坐标/G-code、CLI/MCP。

## 许可

> 准确说法：**原创代码/文档以 MIT 开源；使用的第三方内容继承其原许可；BLE 模块是非开源例外。** 不是“整库单一 MIT”。

- **本项目原创部分**：源代码、测试、构建脚本与文档以 **MIT License** 开源，Copyright © 2026 ttxl314；全文见 [`LICENSE`](LICENSE)。
- **第三方内容（保留原许可，不重新许可）**：
  - 色卡数据：HansBug/pindou-color-data（MIT，© 2026 HansBug）；MakeBead craft-color-codes（CC BY 4.0，© MakeBead；必须署名并注明修改）；maxcleme/beadcolors（MIT，© 2020 maxcleme）。
  - 字体：Noto Serif SC 子集（SIL OFL 1.1，Copyright 2012 Google Inc.）。
  - 示例图：三张原创（CC0 1.0）；NASA 蓝色弹珠（公有领域）。
  - npm 依赖：React / jsPDF / JSZip / Vite 等（MIT）、lucide-react（ISC）、TypeScript / playwright-core（Apache-2.0）等；JSZip 按 MIT 使用；全文见 [`licenses/npm/`](licenses/npm/README.md)。
- **例外（不适用 MIT）**：`src/lib/export/ble.ts`、`tests/export-ble.test.ts` 及 BLE `.bin`/manifest 输出沿用 **pindouban** 的 Smart Pixel Board Open SDK License（“个人免费 + 商用授权”，**非开源**）；商用 BLE 需取得授权。调用 BLE 的其他文件本身为 MIT，但使用 BLE 功能仍受该许可约束。
- **逐文件映射**：[`LICENSING.md`](LICENSING.md)；第三方摘要与合规提示：[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)；全文：[`licenses/`](licenses/)。`交付/`、`dist/` 为混合许可构建产物，再分发时请连同上述文件一并附带，不要描述为“全部 MIT/全部开源”。
- 品牌名称与色号归各自权利人；本项目与 MARD/COCO/漫漫/盼盼/咪小窝/Artkal/Perler/Hama/酷猫拼豆等无隶属或官方合作。

应用内「数据来源与许可」也会显示项目许可、第三方署名与 BLE 例外：

![应用内许可说明](screenshots/15-license-modal.png)
