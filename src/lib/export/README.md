# 导出引擎与导出弹窗（`src/lib/export/` + `ExportModal`）

本目录实现「豆格 · 拼豆图纸转换器」的全部导出能力：打印 PDF、标注/纯色块/硬件底图 PNG、矢量 SVG、BOM/坐标 CSV、硬件 JSON、硬件 ZIP、BLE 帧数据，以及配套的 `ExportModal` 弹窗。

> 约定：共享类型 `src/types.ts`、`src/lib/layout.ts`、`src/lib/pattern.ts`、`src/lib/color.ts`、`src/lib/palette.ts` 只读引用；导出模块不强依赖 `src/data/*`（测试全部用 `tests/export-fixtures.ts` 的 mock 色卡/板型）。
> 依赖只使用项目已安装的 `jspdf@4.2.1`、`jszip@3.10.2`、`lucide-react`、`react`；未新增依赖。
> 除非特别说明，`export/index.ts` 统一重导出下列全部 API。
> **许可**：本目录原创代码为 MIT（© 2026 ttxl314）；**例外**：`ble.ts` 与 `tests/export-ble.test.ts` 及 BLE 输出沿用 pindouban 的“个人免费 + 商用授权”许可（`LicenseRef-Pindouban-1.3.0`，非开源，不适用 MIT）。逐文件说明见根目录 `LICENSING.md`，全文见 `licenses/`。

---

## 1. 文件一览

| 文件 | 作用 |
| --- | --- |
| `context.ts` | 重导出 `ExportContext`；`buildExportContext()` 构造/校验 |
| `common.ts` | 上下文校验、BOM 行数据、坐标→板映射、CSV 转义、格式化、FNV-1a 哈希 |
| `names.ts` | `exportSlug()`、`exportFileNames()`（所有下载文件名） |
| `text.ts` | 无 DOM 的文本宽度估算 / 截断 / 换行（PNG 排版预算用） |
| `canvas.ts` | 浏览器 Canvas 工具（创建画布、toBlob、字体、圆角、文本截断/换行） |
| `png-plan.ts` | PNG 选项归一化、标注图排版计划、尺寸预算（纯逻辑，node 可测） |
| `png.ts` | `renderPatternPng()`：annotated / blocks / hardware 绘制 |
| `svg.ts` | `renderPatternSvg()`：blocks / annotated 纯矢量 SVG |
| `data.ts` | `buildBomCsv()`、`buildCoordsCsv()`、`buildHardwareJson()`、`stringifyHardwareJson()` |
| `ble.ts` | `buildBlePackage()`、`checkBleFit()`、`parseBlePackets()`、`splitBleBin()`（pindouban V1.3.0 公开协议） |
| `hardware.ts` | `buildHardwareZip()`、`buildHardwareManifestText()`、`hardwareZipFileList()` |
| `pdf-plan.ts` | PDF 选项、版心几何、分页计划 `planPdf()`、页数预估 `estimatePdf()`（纯逻辑） |
| `pdf.ts` | `buildPdf()`：300 DPI 离屏 Canvas → jsPDF；封面 / 图纸 / BOM / 分色施工图 |
| `index.ts` | 统一出口 |
| `../../components/ExportModal.tsx` | 四标签导出弹窗（含 `initialTab`、BLE 许可 amber 提示、进度/错误、实时预估） |
| `../../components/export-modal.css` | 弹窗样式（`em-` 前缀 scoped，复用 tokens） |
| `tests/export-*.test.ts` | 103 项纯逻辑单测（mock ctx；node 环境；含 barrel 出口检查） |
| `tests/export-verify/` | 浏览器实测脚本与产物（见第 10 节） |

---

## 2. 导出文件名（`names.ts`）

`exportSlug(title)`：保留中文与字母数字，去掉文件系统非法字符（`\ / : * ? " < > |` 及控制字符），把 `· • ・` 与空白合并为 `-`，限制 48 字符；空标题回退 `douge`。
例：`落日山丘 · 2026 新年拼豆贺图` → `落日山丘-2026-新年拼豆贺图`。

`exportFileNames(ctx)` 返回：

| 用途 | 文件名 |
| --- | --- |
| 标注图纸 PNG | `<slug>-pattern.png` |
| 纯色块 PNG | `<slug>-blocks.png` |
| 硬件底图 PNG | `<slug>-hardware.png` |
| 标注矢量 SVG | `<slug>-pattern.svg` |
| 纯色块 SVG | `<slug>-blocks.svg` |
| 打印 PDF | `<slug>-print.pdf` |
| 硬件 ZIP | `<slug>-hardware.zip` |
| BOM CSV | `<slug>-bom.csv` |
| 坐标 CSV | `<slug>-coords.csv` |
| 硬件 JSON | `<slug>-hardware.json` |
| BLE 帧数据 | `<slug>-ble.bin` |
| BLE manifest | `<slug>-ble-manifest.json` |

---

## 3. PNG（`png.ts` / `png-plan.ts`）

### 3.1 API

```ts
export type PngKind = 'annotated' | 'blocks' | 'hardware';
export interface PngOptions {
  kind: PngKind;
  cellPx: number;
  showCodes: boolean;
  showCoordinates: boolean;
  showGrid: boolean;
  showBoardLines: boolean;
  showLegend: boolean;       // 仅 annotated
  showBom: boolean;          // 仅 annotated
  quietZoneCells: number;    // 仅 hardware，默认 2（0–12）
  fiducials: boolean;        // 仅 hardware，默认 true
  emptyCells: 'transparent' | 'white' | 'matte'; // hardware 空白格（blocks 也复用）；默认 transparent
}
export async function renderPatternPng(ctx: ExportContext, opts: PngOptions): Promise<Blob>;
export function planPngOutput(ctx: ExportContext, opts: PngOptions): PngPlan; // 纯逻辑，node 可测
```

默认值：`DEFAULT_PNG_OPTIONS`（annotated / 48px / 全开）、`DEFAULT_HARDWARE_PNG_OPTIONS`（hardware / 24px / 静区 2 / 定位标记 / 透明底）、`DEFAULT_BLOCKS_PNG_OPTIONS`。

### 3.2 三种类型

- **annotated（标注图纸）**：以 **pattern 本体 W×H** 绘制，不扩展整板空白；板界线只画图案内部的板边界（fit 居中的图案通常没有内部板线；free/multi 在板边界处画粗线）。含：
  - 页眉：眉题 + 标题（衬线）+ 副标题（格数/物理尺寸/颗数/色数/板型/「行/列从 1 起」）+ 生成日期；
  - 行列坐标：每 5 格 + 首尾边缘，pattern 局部 1 起；格内色号（`readableTextColor` 自动黑/白；过小自动缩字或省略）；
  - 空单元格：浅底 `#F5F0E7` + 细点；网格线、每 5 格强调线、板界线、外框；
  - 图例（色块 + 色号 + 名称，自动换行）；
  - 备料清单 BOM（自适应 1–3 列；列：色号 / 名称 / 颗数 / 占比 / 已有 / 还差；`ctx.owned` 有值时显示已有与还差）；
  - 暖纸底 `#FBF8F2`、墨色文字、渐变分隔线、页脚。
- **blocks（纯色块）**：以 pattern 本体 W×H 绘制；**无任何文字**；可带网格 / 板线；空单元格透明 / 白 / 哑光暖灰（`#E8E2D6`）；画布尺寸恰为 `W*cellPx × H*cellPx`。
- **hardware（硬件底图）**：按 `workspaceWidth × workspaceHeight`（拼豆板对齐）绘制，图案按 `placement.offsetX/Y` 落位；无文字、无网格、无抗锯齿（整数格 `fillRect` + 纯 palette HEX）；四周静区 `quietZoneCells`；四角定位标记为「白底 + 黑方块」（白底边长 ≈ `min(静区带宽×0.78, 1.8×cellPx)`，黑块 ≈ 白底 52%），位于静区四角中央；空白格按 `emptyCells`（`matte` = `#E8E2D6`）。`quietZoneCells = 0` 时不绘制定位标记并产生警告。输出尺寸 = `(workspace + 2×quiet) × cellPx`。默认 29 板：`(29+4)×24 = 792×792`；104 板：`108×24 = 2592×2592`。

### 3.3 尺寸预算

- 单边 ≤ `PNG_MAX_SIDE = 16000px`，总像素 ≤ `PNG_MAX_PIXELS = 48,000,000`（≈48MP，避免浏览器画布内存爆炸）；
- annotated 超限时按比例降低 `cellPx` 后**重新排版**（每次迭代重算图例/BOM），最低 6px/格；blocks/hardware 直接取整降档（最小 1px/格）；
- 自动缩放 / 静区为 0 / annotated 色号过小（`cellPx < 12`）都会出现在 `plan.warnings` 中，弹窗实时展示；
- 单测覆盖：160×160 @64 的 blocks 自动降为 43px/格（47.3MP）、hardware 160×160 free on 104（工作区 208）@64 降为 32px/格（6784²）等。

`planPngOutput` 返回 `{ kind, requestedCellPx, cellPx, width, height, scaled, warnings, options, annotated?, hardware? }`；弹窗用它显示输出像素与缩放提示。`estimatePngSize()` 为轻量别名。

---

## 4. SVG（`svg.ts`）

```ts
export type SvgKind = 'blocks' | 'annotated';
export interface SvgOptions { kind; showCodes; showCoordinates; showGrid; showBoardLines; }
export function renderPatternSvg(ctx: ExportContext, opts: SvgOptions): string;
export function describeSvg(ctx, opts): { kind; cols; rows; pitchMm; widthMm; heightMm; groups; beads };
```

- 纯矢量、无 DOM；**单位 mm**（`viewBox` 与 `width/height` 均以 mm 标注，1 单位 = 1mm），便于 Illustrator / Inkscape / 激光 / CNC；
- 按色号分组：`<g id="color-A5" data-code="A5" data-name="…" data-hex="#…" data-count="12" fill="#…">`，每组内每格一个 `<rect>`；
- 组 id 做 XML 安全化（非 `[A-Za-z0-9_-]` 替换为 `_`）并在冲突时追加 `-2`、`-3`；`data-code` 保留原始色号；
- 所有标题 / 色号 / 名称 / 属性做 XML 转义；`<title>` 为项目标题；
- **blocks**：无文字、无背景、空单元格不绘制；`showGrid`（每 5 格加粗）、`showBoardLines`（板边界，含与图案边缘重合时）可选；`showCodes/showCoordinates` 对 blocks 不生效（保持纯色块）；
- **annotated**：含暖纸底、标题、副标题、浅底空格（`id="empty-cells"`）、色号文字（`id="cell-codes"`，按底色黑/白）、行列坐标（`id="coordinates"`，每 5 格 + 边缘）、网格/板线、外框；`viewBox` 额外包含标题与坐标带；
- 根节点带 `data-kind / data-units="mm" / data-pitch-mm / data-cols / data-rows / data-beads / data-colors / data-palette-id / data-title / data-generated-at`。

---

## 5. 数据导出（`data.ts`）

### 5.1 BOM CSV — `buildBomCsv(ctx)`

- 带 UTF-8 BOM（`\uFEFF`），CRLF 换行，末尾带换行；按用量降序（同量按色号自然序，与 `getPatternStats` 一致）；
- 表头：`色号,名称,HEX,颗数,占比`；**仅当 `ctx.owned` 存在且至少有一个键**时追加 `,已有,还差`；
- 占比为百分数字符串（如 `42.5%`，<1% 保留 2 位小数）；
- 备料语义：`已有 = min(ctx.owned[code] ?? 0, 颗数)`（超过本图需求按需求封顶）；`还差 = 颗数 - 已有`；未记录色号视为已有 0；
- 名称含逗号/引号/换行时按 RFC 4180 加引号并双写引号。

### 5.2 坐标 CSV — `buildCoordsCsv(ctx)`

- 带 UTF-8 BOM，CRLF；**行优先**（先 pattern 行，再列），**空单元格不输出**；
- 列：`序号,行,列,板号,板内行,板内列,X_mm,Y_mm,色号,名称,HEX,R,G,B`；
- `序号` 从 1 起；`行/列` 为 pattern 内 1 起；`板号` = `A1`/`B1`…（列字母 + 行号，板列 A、B… 从左到右，板行 1、2… 从上到下）；`板内行/列` 为板内 1 起；
- `X_mm / Y_mm`：**豆子中心**相对 pattern 左上角的物理坐标，固定 2 位小数（`(col-0.5?)` 即 `(col0+0.5)×pitch`）；不输出空格。

### 5.3 硬件 JSON — `buildHardwareJson(ctx)` / `stringifyHardwareJson(ctx)`

`HardwareJson` 字段：

```
schema: 'douge-hardware'   version: 1
generator: { app: 'douge', name, version, generator }
title, generatedAt (ISO)
source: { name, hasImage, imageEmbedded: false }
pattern: { width, height, paletteId, hash }          // hash = patternHash(pattern)
placement: { mode, offsetX, offsetY, patternWidth, patternHeight, workspaceWidth, workspaceHeight,
             boardsAcross, boardsDown, boardCount, margin, patternWidthMm, patternHeightMm,
             workspaceWidthMm, workspaceHeightMm, boardWidthMm, boardHeightMm }
board: { id, name, shortName, category, pitchMm, beadDiameterMm, cols, rows, widthMm, heightMm, sourceUrl }
workspace: { width, height, widthMm, heightMm, offsetX, offsetY, boardsAcross, boardsDown, boardCount,
             boardCols, boardRows, patternColFrom, patternColTo, patternRowFrom, patternRowTo }
palette: { id, brand, name, shortName, count, beadSize, beadSizeNote }
colors: [{ code, name, hex, rgb, count, share, owned, remaining }]
bom: { totalBeads, emptyCells, colorCount, hasOwned, ownedTotal, remainingTotal, missingColorCount }
coordinateSystem: { origin, xAxis, yAxis, rowCol, workspaceXY, boardRowCol, mm, notes[] }
coords: [{
  index, row, col, board, boardRow, boardCol, workspaceRow, workspaceCol, workspaceX, workspaceY,
  xMm, yMm, workspaceXMm, workspaceYMm, boardXMm, boardYMm, code, name, hex, rgb
}]
checksum: { algorithm: 'FNV-1a-32', pattern, coords }
```

**设计要点（供 App/e2e 断言参考）**：
- `coords` 条目是**扁平字段**：`board`、`boardRow`、`boardCol` 直接在坐标对象上（**没有** `coord.board.label` 之类的嵌套）；
- `bom` 是**平铺 summary**（`bom.totalBeads`、`bom.hasOwned`…），**没有** `bom.summary` 这一层；
- `index` 0 起（行优先）；CSV 的「序号」= `index + 1`；
- 毫米坐标均为**豆子中心**：`xMm/yMm` 相对 pattern 左上角；`workspaceXMm/workspaceYMm` 相对工作区左上角；`boardXMm/boardYMm` 相对所在板左上角；均保留 2 位小数；
- `checksum.pattern` = `patternHash(pattern)`（与 `pattern.hash` 相同）；`checksum.coords` = 对 `row,col,code` 行以 `\n` 连接后做 FNV-1a-32（UTF-8），可用 `coordsChecksum(coords)` / `fnv1aHex(text)` 复算；
- 色号未知时回退 `#CCCCCC`、名称=色号、RGB `[204,204,204]`；
- 输出 JSON 2 空格缩进 + 末尾换行（`stringifyHardwareJson`）。

---

## 6. BLE 帧数据（`ble.ts`）

> **许可见例外**：`ble.ts`、`tests/export-ble.test.ts` 与 BLE 输出不适用 MIT，沿用 pindouban 许可；商用需授权。详见根目录 `LICENSING.md` 第 3 节与 `licenses/LicenseRef-Pindouban-1.3.0.txt`。

### 6.1 协议与合规（重要）

- 协议来源：**tumao7/pindouban 智能拼豆板 BLE 开放协议 V1 公开文档 V1.3.0**
  - 仓库：<https://github.com/tumao7/pindouban>
  - 文档：`docs/02-BLE开放协议V1.md`
- **许可**：该协议文档采用「**个人免费 + 商用需授权**」的许可，**并非开源许可**（Apache-2.0 是另一个 pixdot-protocol 项目）。**商用 / 收费产品集成前请阅读原项目 LICENSE 并取得授权**。
- **未实机验证**：本实现仅按公开文档的 V1 指令集生成帧数据，未在真实硬件上验证；发送前请核对设备分辨率与坐标原点（左上）。
- 统一文案常量：
  - `BLE_WARNING`：`基于公开的 pindouban 协议文档 V1.3.0 生成，未经实机验证；个人使用免费，商用/收费产品集成前请阅读并遵守原项目许可（商用需授权）。`
  - `BLE_LICENSE_NOTE`：`tumao7/pindouban 协议文档采用“个人免费 + 商用需授权”的许可（并非开源许可）；商用/收费产品集成前请阅读原项目 LICENSE 并取得授权。`
  - 弹窗硬件标签页顶部有 amber 提示；`ble-manifest.json`、ZIP 的 `manifest.txt`、本 README 均带上述来源/版本/许可提醒。**所有 UI/文档不得写“开源协议”**。
- 只输出帧数据：不包含蓝牙连接、UUID 服务发现、握手 `0x10/0x11`、亮度 `0x04`、临时色号提示 `0xA2/0xA3` 等帧；协议里的 Service/Characteristic UUID 仅写入 manifest 供接入参考。

### 6.2 帧格式（V1.3.0 公开文档）

| 指令 | 字节 |
| --- | --- |
| 清屏 | `[0x01]` |
| 绘制 | `[0x02, R, G, B, X1, Y1, X2, Y2, ...]`（同包同色） |
| 提交显示 | `[0x03]` |

- 单包 ≤ **180 字节** → 每包最多 **88 个点**（`4 + 2×88 = 180`）；
- 发送顺序：`清屏` → 按色号分组批量 `绘制`（同色拆成多包）→ `提交显示`；
- 颜色顺序：**按用量降序**（同量按色号自然序，与 BOM 一致）；同色内点按工作区行优先顺序；空单元格不发；
- 坐标：`设备坐标 = 工作区坐标 + 居中偏移`（默认居中：`floor((device - workspace)/2)`；`center=false` 时为 `(0,0)`）；原点左上、x 向右、y 向下，范围 0–255；
- 工作区超出设备分辨率或设备宽高非法（需 1–256 整数）时：`checkBleFit()` 返回 `{ ok:false, reason }`；`buildBlePackage()` 抛中文 `Error`。

### 6.3 API

```ts
export interface BleOptions { deviceWidth: number; deviceHeight: number; center: boolean; }
export const DEFAULT_BLE_OPTIONS = { deviceWidth: 104, deviceHeight: 104, center: true };
export function checkBleFit(ctx, deviceWidth, deviceHeight, center = true): BleFitResult;
export function buildBlePackage(ctx, opts = DEFAULT_BLE_OPTIONS): BlePackage;
export function parseBlePackets(input: Uint8Array | Uint8Array[], packetLengths?: number[]): ParsedBleFrame[];
export function splitBleBin(bin: Uint8Array, packetLengths: number[]): Uint8Array[];
```

- `BlePackage = { bin, frames, manifest }`：
  - `frames: { cmd, label, bytes, points?, color?, packetIndex?, packetTotal? }[]`；**每个 frame 对应一次 BLE 写入**；`bin` 为所有帧顺序拼接（无长度前缀），重放请用 `frames` 或 `manifest.packetLengths` 拆包；
  - `manifest`：`schema:'douge-ble-manifest'`、`version:1`、`protocol { name, version:'1.3.0', source, doc, serviceUuid, characteristicUuid, deviceNamePatterns }`、`title/generatedAt`、`device {width,height}`、`workspace {width,height}`、`offset {x,y,center}`、`points`、`colorCount`、`colors[{code,name,hex,rgb,count,packets}]`、`frames/packets`、`bytes`、`packetLengths[]`、`maxPacketBytes:180`、`maxPointsPerPacket:88`、`checksum {algorithm:'FNV-1a-32', value}`（对 `bin` 字节）、`warning`、`licenseNote`、`notes[]`；
- `parseBlePackets` 校验：包长 ≤180、clear/show 为 1 字节、draw 为 `4+2n` 且 n≤88、未知指令/空包/亮度帧格式错误抛中文 Error；支持 `Uint8Array`（单包或配合 `packetLengths` 拆包）与 `Uint8Array[]`；
- 实测（fit29 25×19 → 104 设备居中）：475 点 / 11 色 / 16 帧（清屏 + 14 绘制包 + 显示）/ 1008 字节 / 最大包 180B / 偏移 (37,37)。

---

## 7. 硬件数据包 ZIP（`hardware.ts`）

```ts
buildHardwareZip(ctx, pngOpts, bleOpts?, deps?): Promise<Blob>;
```

ZIP 内文件名固定（不随标题变化）：

| 文件 | 内容 |
| --- | --- |
| `pattern-hardware.png` | 硬件识别底图：默认 24px/格、静区 2、四角黑白定位标记、空白透明（实际采用传入的 `pngOpts`，`kind` 强制 `hardware`；未传字段回退默认） |
| `pattern.json` | `buildHardwareJson()`（2 空格缩进） |
| `coords.csv` | `buildCoordsCsv()` |
| `bom.csv` | `buildBomCsv()`（`ctx.owned` 有值时含已有/还差） |
| `manifest.txt` | 人读说明：标题/板型/工作区/色卡、文件清单、硬件底图规范、FNV 校验（pattern/coords/ble）、BLE 协议来源/版本/许可提醒、注意事项与坐标约定 |
| `ble.bin` | 可选：仅当传入 `bleOpts`；`buildBlePackage()` 帧拼接 |
| `ble-manifest.json` | 可选：BLE manifest |

- 传入 `bleOpts` 且工作区超出设备时**先抛错**（不渲染 PNG）；弹窗在超设备时不传 `bleOpts`，ZIP 自动只含 5 个文件并提示不含 BLE；
- `deps.renderPng` 可注入假渲染器（node 单测用）；默认走 `renderPatternPng`；
- ZIP 用 JSZip `DEFLATE` 打包，返回 `Blob`（type `application/zip`）；
- 实测：fit29 + BLE 104 → 7 个文件，约 34KB（硬件 PNG 平涂色块仅 ~16KB，JSON ~243KB 压缩后很小）；104 板硬件 PNG（2592²）约 240KB。

---

## 8. PDF 打印包（`pdf.ts` / `pdf-plan.ts`）

### 8.1 API

```ts
export type Paper = 'a4' | 'a3';
export type PdfOrientation = 'auto' | 'portrait' | 'landscape';
export type PdfScaleMode = 'actual' | 'fit';
export interface PdfOptions { /* 见下 */ }
export interface PdfEstimate { pages; coverPages; bomPages; patternPages; colorStepPages; paper; orientation; warnings; }
export function estimatePdf(ctx, opts): PdfEstimate;           // 纯逻辑，无 DOM，可在 node 调用
export function planPdf(ctx, opts?): PdfPlan;                  // 与 buildPdf 共用的分页计划
export async function buildPdf(ctx, opts, onProgress?): Promise<Blob>;
```

`PdfOptions`：`paper`（a4/a3）、`orientation`（auto/portrait/landscape）、`scaleMode`（actual/fit）、`enlarge`（1/1.5/2）、`boardPaging`、`showCodes`、`showCoordinates`、`includeCover`、`includeBom`、`includeColorSteps`、`colorStepGroupSize`（默认 6，1–24）、`includeSource`。
默认值：`A4 / auto / actual(1:1) / enlarge 1 / boardPaging true / showCodes true / showCoordinates true / includeCover true / includeBom true / includeColorSteps false / colorStepGroupSize 6 / includeSource true`。

### 8.2 版心与精度

- 300 DPI：`mm → px = mm / 25.4 × 300`；页面尺寸以 mm 写入 jsPDF，`addImage` 整页嵌入（A4 2480×3508px、A3 3508×4961px）；PDF 页面实测精确为 210.0×297.0 / 297.0×420.0 mm；
- 版心：左右 12mm、上 24mm（页眉 12–21）、页脚 14mm（底部 12mm、与版心间 2mm）；网格可用区再扣坐标带（上 6.5mm、左 8mm、右/下 1.5mm）；
  - A4 竖：版心 186×245，网格 176.5×237；A4 横：273×158 / 263.5×150；A3 竖：273×368 / 263.5×360；A3 横：396×245 / 386.5×237；
- 1:1 每格 = `pitchMm × enlarge`；实际页每格像素 = 300DPI 换算，格线用累计取整避免缝隙；**50mm 校准尺按 300DPI 精确绘制**（页脚右下 + 封面上）；`enlarge` 仅 `actual` 生效；
- 图片编码：**除「封面且含原图」用 JPEG(q=0.94) 外，其余页面用 PNG**（平面色块/文字无损、体积可控）；jsPDF `addImage(..., 'FAST')`；
- 单次上限 `PDF_MAX_PAGES = 200`：超过时 `estimatePdf` 给出警告，`buildPdf` 直接抛中文错误（无需 Canvas，node 可测）；**>30 页**给出降规模/换 A3 提示，弹窗同步显示。
- 实测（本机 Chrome，300DPI，包含 PNG 编码 + jsPDF 嵌入）：3 页 A4 约 1.0–1.1MB/1.8s；6 页 A4 约 2.0–3.3MB/3.4–3.6s；6 页 A3 约 3.8MB/6.8s；104 板 A4 回退 4 页图案页整体 3.3MB；详情见第 10 节。

### 8.3 分页规则（`planPdf`）

| 条件 | 行为 |
| --- | --- |
| `scaleMode='fit'` + `boardPaging=true` | 一页一块板（`getBoardTiles`），每页各自等比缩放到版心 |
| `scaleMode='fit'` + `boardPaging=false` | 整幅工作区缩放到一页（`layout='fit'`），含板内留边/空板位 |
| `scaleMode='actual'` + `boardPaging=true` + 所有板 1:1 能放下 | 一页一块板（`layout='board'`），`cellMm=pitch×enlarge` |
| `scaleMode='actual'` + `boardPaging=true` + 任一板 1:1 放不下 | **自动回退**为按可打印区域分页（`layout='area'`）并加警告（说明板尺寸、超出量、总页数、可换 A3 或「适应页面」） |
| `scaleMode='actual'` + `boardPaging=false` | 按可打印区域分页：`colsPerPage=floor(网格宽/cellMm)`、`rowsPerPage=floor(网格高/cellMm)`；能放下则 1 页（徽标「整图」） |
| 每格超过可打印区（极端放大） | 自动缩小到可打印尺寸并警告（避免 0 格/页） |

- 分页顺序**行优先**（左→右、上→下）；每页记录 `tile{x,y,width,height}`、`rowFrom/rowTo/colFrom/colTo`（工作区 1 起）、`boardLabels`、`patternCoverage`（图案几何范围）、`neighbors{left,right,up,down}`（相邻页的 PDF 页码）、`hasCutEdge`、`emptyBoard`；
- **auto 方向**：分别试排竖/横，取图案页数更少者；平手时取版心宽高比更贴近内容者（按板分页时用板宽高比，否则工作区宽高比；仍平手取竖版）。例：49×69 竖长板 A4 1:1 回退后横版 3 页 < 竖版 4 页 → 横版；A3 竖版一页一块板（1 页）→ 竖版；3×1 长条按区域分页 → 横版 2 页；
- 空图纸：仍输出 1 张空白板位页（`patternCoverage` 为图案几何范围或 null；`emptyBoard` 仅表示图案范围不与该切片相交），BOM/分色不生成并警告；
- 多板中小于工作区的图案：未覆盖的板页仍输出（保持拼板对齐），`emptyBoard=true` 并给出提示；
- 分页计划顺序：**封面 → 图纸页 → BOM 页 → 分色施工图页**；页脚页码连续 1..N（`estimatePdf` 与 `planPdf` 完全一致，单测验证）。

### 8.4 页面内容

- **页眉**（所有内容页）：左侧眉题（豆格 · 拼豆图纸 / 板型 / 图案格数与 mm）+ 标题（衬线 9.2pt）；右侧徽标（`板 A1` / `整图` / `区域 1 / 4` / `第 1 / 3 页` / `本页 5 色 · 67 颗`）+ 元信息（行列范围与邻页提示，如 `列 1–67 · 行 1–91 · 右接 P3 · 下接 P4`）；底部细分隔线；
- **图纸页**：白色底；网格按页内工作区格绘制（空格浅底 + 细点；色号按底色黑/白自动；每 5 格强调线按**工作区全局坐标**对齐坐标标签）；板界线墨色；外框：板边墨色、**裁切线珊瑚橙**（`hasCutEdge` 时不与板边对齐的边）；行/列坐标（每 5 格 + 边缘，工作区 1 起）；页脚含板号 / 覆盖行列 / 图案覆盖范围 / 比例（`1:1 实际大小（每格 5.00 mm）` 或 `缩放至 6.09 mm/格（122%）` 或 `放大 1.5×`）与 50mm 校准尺；
- **封面**：白底暖纸 `#FBF8F2` + 顶部珊瑚条；品牌行、衬线大标题（最多 2 行）、副标题（纸型/方向/板型/格数/颗数/色数/总页数）、强调线；三卡行：图案预览 / 原图缩略图（`includeSource && sourceDataUrl` 可加载时）/ 图纸数据（颗数、色数、成品尺寸、拼豆板、工作区、打印方式）；下方：**板图 / 页码示意**（工作区板格 + A1… 板标签 + 各页 coral 区域与 `P#` 胶囊 + 图案范围虚线 + 图例说明）、**打印包目录**（封面/图纸/BOM/分色页码范围，点线引导）、**打印校准**（50mm 标尺 + 打印提示 + 尺寸核对）；页脚；
- **BOM 页**：概览条（色号数/总颗数/已有合计/还差合计，或无备料时的色卡/排序说明）+ 多列自动分页（列数 `clamp(floor(版心宽/92), 1, 4)`，行数按版心高；A4 竖 2×33、A4 横 2×20、A3 竖 2×52、A3 横 4×33）；每列：色块/色号/名称/颗数/占比/已有/还差（有备料时）；斑马纹 + 细分隔；页底备料说明（说明封顶/未记录=0/建议多备 5%）；页脚；
- **分色施工图页**：按用量降序把色号分组（每组 ≤ `colorStepGroupSize`，默认 6）；每页同一张 **fit-to-page** 工作区图（含留边/板线/坐标），本页目标色全彩 + 色号，其余色 **60% 白化**且不显示色号；页首 chips 列出本页色号、名称、颗数；页眉徽标「本页 N 色 · M 颗」；页脚列出本页色号与缩放比例；
- **页脚**（所有页，含封面）：第一行：品牌 + `/ 标题`（左）与 `打印请选 100% 实际大小`（珊瑚橙）+ `第 X / N 页`（右）；第二行：板号/行列/图案范围/比例或清单信息（左）+ **50mm 校准尺**（右，0/25/50mm 标注、每 5mm 小刻度、每 10mm 大刻度）。校准尺长度按 300DPI 精确绘制，可实测核对 50.0mm。

> 说明：PDF 页面是 300DPI 栅格图整页嵌入（不是矢量文字层），因此 PDF 内文字不可选中/搜索，但中文字体使用系统字体栈（`Noto Serif SC / Songti SC / SimSun` 与 `Noto Sans SC / PingFang SC / Microsoft YaHei`），PDF 无需嵌字体、跨设备外观取决于打印端；可选中文字/编辑请用 SVG。

### 8.5 集成与进度

```ts
await buildPdf(ctx, opts, (done, total, label) => { /* 0..total；如 "正在渲染 图纸 板 A1" */ });
```

- 每页渲染前 `await setTimeout(0)` 让出主线程；`onProgress` 在每页开始/结束回调；弹窗以进度条 + `done/total` + 当前页标签显示；
- 生成前会先校验 `planPdf`（>200 页直接抛错）；`buildPdf` 需要浏览器 Canvas；`estimatePdf` / `planPdf` 无需 DOM，可在 node 中调用；
- 封面原图通过 `ctx.sourceDataUrl` 加载（`loadImage` 失败时静默跳过原图卡，不影响其他页）；`includeSource` 但无 `sourceDataUrl` 时 `estimatePdf` 给出警告；
- 弹窗在生成期间允许关闭（关闭后不再下载、不再更新状态；本次生成在后台自然结束）；关闭后再次打开会同步 `initialTab` 并复位进度/错误。

### 8.6 已修复的单位/字体问题（记录）

浏览器实测过程中定位并修复了 3 个 PDF 渲染 bug（由 Lead 直接提交在 `pdf.ts`，本模块保留并复验）：

1. **图纸页/分色页色号巨大**：`drawWorkspaceGrid` 为算字体比例临时 `setFont(c, 100, …)`，cache miss 后若 `entry.fontPx === lastFont` 未重设字体，后续文字以 100px 绘制。修复：cache miss 时 `lastFont = -1`，强制重设。复验：图纸页与分色页色号恢复正常小字号。
2. **封面板图 P 标签过小**：`drawBoardMap` 把 px/cell 当 mm 用，`P#` 胶囊缩成数 px 小点、板标签阈值错误。修复：统一以 300DPI 像素推导字号/胶囊/阈值（`tileWpx/fontPx/pillH/cellWpx`）。复验：`P2` 胶囊与板标签清晰可见（A4 竖 29 板、A4 横 49×69、A3 80×80、104 板四页均正确）。
3. **分色施工图被放大几十倍**：`gridArea` 为 px，却把 `min(gridArea.width/wsW, …)` 当 mm 再 `mmPx()`，导致每格被放大 11.8 倍、整页只剩几个大色块。修复：`cellPx = min(gridArea.width/wsW, …)`、`cellMm = cellPx / mmPx(1)`、`cellPx` 直接传入 `drawWorkspaceGrid`。复验：分色页按 fit-to-page 正常渲染，本页目标色全彩 + 其余色淡化 60%，chips 与页脚信息正确。

本模块在复验期间还做了这些打磨：BOM 列分隔线只画到本页实际行数、BOM 页底加备料说明；封面校准卡按可用高度垂直居中并补「尺寸核对」；封面提示文案区分暖纸底/白底；硬件底图定位标记放大（白底 ≈1.8 格、黑块 ≈0.94 格）；`exportSlug` 将 `·` 等分隔符转为 `-`；移动端页脚高度修正（`flex: 0 0 auto`）。

---

## 9. `ExportModal`（`src/components/ExportModal.tsx` + `export-modal.css`）

```tsx
import { ExportModal } from './components/ExportModal';

<ExportModal
  open={exportOpen}
  onClose={() => setExportOpen(false)}
  ctx={exportCtx}
  onNotify={notify}
  initialTab={exportTab} // 'pdf' | 'png' | 'vector' | 'hardware'，默认 'pdf'
/>
```

- Props：`open`、`onClose`、`ctx: ExportContext`、`onNotify?`、`initialTab?`（可选；默认 `'pdf'`；**`open` 由 false → true 时同步到该标签**；组件已挂载时再次打开也会同步）；
- 四个标签：`打印 PDF` / `高清 PNG` / `矢量与数据` / `硬件与设备`；标签栏实时显示摘要（页数 / 像素尺寸 / SVG·CSV·JSON / 设备与可容纳状态）；支持左右方向键、Home/End 切换；
- 每个标签 = 左侧选项卡片 + 右侧预览卡（打印小纸页、PNG 像素、SVG 结构、设备映射图、BLE 摘要、ZIP 内容等）+ 固定页脚（文件摘要 + 主按钮 + 进度/错误区）；
- **下载映射**（Blob + `<a download>`；失败在弹窗内显示 error alert 并通过 `onNotify(msg,'error')` 提示）：

| 触发位置 | 调用 | 文件名 |
| --- | --- | --- |
| PDF 页脚主按钮 | `buildPdf(ctx, pdfOpts, onProgress)` | `<slug>-print.pdf` |
| PNG 页脚主按钮 | `renderPatternPng(ctx, pngOpts)`（按当前 kind：annotated/blocks/hardware） | `<slug>-pattern.png` / `<slug>-blocks.png` / `<slug>-hardware.png` |
| 矢量页脚主按钮 | `renderPatternSvg(ctx, svgOpts)` | `<slug>-pattern.svg` / `<slug>-blocks.svg` |
| 矢量数据行 ×3 | `buildBomCsv` / `buildCoordsCsv` / `stringifyHardwareJson` | `<slug>-bom.csv` / `<slug>-coords.csv` / `<slug>-hardware.json` |
| 硬件页 BLE 区 | `buildBlePackage`（或复用已计算包） | `<slug>-ble.bin`、`<slug>-ble-manifest.json` |
| 硬件页底图区 | `renderPatternPng(ctx, hwPngOpts)` | `<slug>-hardware.png` |
| 硬件页页脚主按钮 | `buildHardwareZip(ctx, hwPngOpts, bleFit.ok ? bleOpts : undefined)` | `<slug>-hardware.zip` |
| 硬件页页脚次按钮 | 同 BLE 区 | `<slug>-ble.bin` |

- 默认值（与需求一致）：PDF A4 / auto / actual(1:1) / boardPaging true / showCodes true / showCoordinates true / includeCover true / includeBom true / includeColorSteps false / includeSource true；PNG annotated / 48px / 色号·坐标·网格·板线·图例·BOM 全开；硬件底图 24px / 静区 2 / 定位标记 / 透明底；BLE 104×104 居中；
- 实时预估：`estimatePdf` 页数/构成/方向/警告（>30 页 amber 提示；>200 页红色提示并禁用 PDF 按钮）；`planPngOutput` 输出像素与自动缩放提示；硬件底图尺寸；BLE 点数/颜色/帧包数/字节/最大包/偏移；SVG viewBox/色组/文件大小；ZIP 内容清单（超设备时自动显示 5 个文件且不含 BLE）；
- **BLE 合规**：硬件标签页顶部固定 amber 提示（含完整「基于公开的 pindouban 协议文档 V1.3.0 生成，未经实机验证；个人使用免费，商用/收费产品集成前请阅读并遵守原项目许可（商用需授权）」+「并非开源许可」+ 来源链接）；超设备时禁用 BLE 按钮并给出中文原因，ZIP 仍可下载但不含 BLE；BLE manifest 与 ZIP manifest 同样带许可/未验证/校验信息；
- 硬件页设备映射图：设备框 + 工作区框（按居中/左上偏移定位）+ 图案落位缩略图；超设备时红框并显示原因；提供 104×104 / 78×78 / 52×52 / 自定义（1–256 数字输入）与居中开关；
- 交互与可达性：`role="dialog"` + `aria-modal` + `aria-labelledby/describedby`；打开时聚焦对话框、**Tab 焦点陷阱**、Esc 关闭、点击遮罩关闭、关闭后焦点还原触发元素；`role="tablist/tab/tabpanel"`、`aria-selected`、方向键切换；进度条 `role="progressbar"` + `aria-valuenow`；错误 `role="alert"`；原生 radio / checkbox / select / number input 全部有 label/aria-label；`prefers-reduced-motion` 降级；
- 视觉：暖纸色渐变 + 珊瑚橙主按钮 + 衬线标题；卡片圆角 18px、弹窗 26px；桌面 `min(880px, 100%)`，≤900px 单列、≤720px 全屏（100dvh、无圆角、页脚贴底+safe-area）；`em-` 前缀样式；仅 `import './export-modal.css'`，不依赖外部 CSS 框架；
- 状态：切换标签/重新打开会清空错误；下载期间禁用所有下载按钮并显示 loading/进度；生成中关闭后不再下载/更新；`onNotify` 用于成功/失败 Toast（App 已有 Toast）。

---

## 10. 测试与浏览器实测

### 10.1 单元测试（node，无 DOM）

```bash
npx vitest run export-
# 或 npx vitest run tests/export-ble.test.ts tests/export-data.test.ts tests/export-svg.test.ts \
#   tests/export-png.test.ts tests/export-pdf.test.ts tests/export-hardware.test.ts
```

结果：**7 个文件 / 103 项全部通过**（`ble 17`、`data 14`、`svg 12`、`png 18`、`pdf 30`、`hardware 9`、`index 3`；全项目 `npx vitest run` 为 11 文件 / 219 项通过）。覆盖：

- 文件名/slug；BOM CSV（BOM/CRLF/转义/已有封顶/空图纸）；坐标 CSV（行优先/空格省略/多板映射/free 溢出/52 板毫米值）；硬件 JSON（结构、校验和独立复算、flat `board/boardRow/boardCol`、`bom` 平铺、空图纸、错误回退）；BLE（居中/不居中、104/78/52 设备、超设备抛错、非法分辨率、分包 ≤180/≤88、同包同色、颜色顺序、清屏/绘制/显示帧、104 板 10816 点、空图纸、解析校验、拆包、协议措辞）；SVG（viewBox/单位、分组、每格 rect、多板板线、空格、坐标/色号、XML 转义、组 id 冲突、blocks 无文字）；PNG（尺寸预算、160×160 自动降档、48MP/16000px 上限、annotated 排版与区块不重叠、板界线、BOM owned、静区/定位标记、超设备/空图纸、无 DOM 报错）；PDF（版心几何、estimate 与 plan 一致、页码连续、A4/A3 竖横、auto 方向、按板/区域/回退分页、图案覆盖范围、空板、BOM 多列分页、分色分组、>30 页与 >200 页、空图纸、node 调用 estimatePdf/无 Canvas 报错）；ZIP（7 文件/5 文件、PNG 选项、manifest 协议许可与校验、BLE 文件一致、超设备先抛错、注入渲染器）。

- `estimatePdf` 在 node 中可直接调用（`pdf.ts` 的 jsPDF 导入在 node 下可用；`buildPdf` 在无 Canvas 时抛中文环境错误，>200 页时先抛页数上限错误）。
- 测试 mock 位于 `tests/export-fixtures.ts`；不依赖 `src/data/*`。

### 10.2 浏览器实测（真实 Canvas / jsPDF / JSZip / Chrome）

前置：本机 Chrome（或 Edge）；`playwright-core` 已安装；若走 5173 需先 `npm run dev`。

```bash
# 1) 弹窗实测（默认走已运行的 Vite dev server 5173；可用 VERIFY_BASE 覆盖）
node tests/export-verify/modal-run.mjs
#    → 77 项检查全部通过；截图 modal-*.png、下载文件 dl-*、结果 modal-result.json

# 1b) 真实 App 集成冒烟（需 App dev server 5173 正在运行）：打开导出中心 / 快捷入口直达 / Esc 关闭
node tests/export-verify/app-smoke.mjs
#    → 7 项全部通过；截图 app-export-modal.png、app-export-hardware.png

# 2) 导出引擎实测：自启 no-HMR Vite（5199，--bypass-lock 与 App dev server 并存）+ 本地上传服务（5198）
node tests/export-verify/run.mjs
#    → 23 个输出、7 份 PDF、8 张 PNG、2 份 SVG、CSV/JSON/BLE/真实 ZIP；约 26s；结果 verify-result.json
#    （也可设 VERIFY_USE_RUNNING=1 复用 5173；并发编辑时建议用自启实例）

# 3) 把 PDF 各页渲染成 PNG 供视觉走查（需 Python pymupdf；本机已装）
python tests/export-verify/render-pdf-pages.py

# 4) 验证「ExportModal + jsPDF + JSZip + lucide」在生产构建下可打包（输出到 out-modal-build/，可删）
npx vite build --config tests/export-verify/vite.build-modal.config.mjs
```

> 说明：App 的 `npm run build`（tsc -b + vite-plugin-singlefile）在接入 `ExportModal` 后会把 jsPDF / JSZip / 弹窗代码内联进单文件；本模块交付时已实测 **`npm run build` 成功**（App 已 import `./components/ExportModal`）：`dist/index.html` 2.65MB（gzip 1.13MB），产物内已包含弹窗（含「生成并下载 PDF」）。上面的独立构建另确认了弹窗及其依赖（jsPDF、jszip、lucide-react）在生产模式下可独立打包（modal 入口约 878KB + jsPDF 可选依赖 html2canvas/dompurify 动态块；应用 singlefile 配置会内联）。最终集成构建仍以 Lead 的 e2e 为准。

**最终实测结果（2026-12-14，本机 Chrome headless 158 / Node 24）**

- 真实 App 冒烟（`app-smoke.mjs`）：**7/7 项通过**，控制台 0 错误；App 主按钮打开默认 PDF 标签、右侧「硬件识别包」直达硬件与设备（amber 提示存在）、「矢量与数据」直达对应标签、Esc 关闭正常；截图 `out/app-export-modal.png`、`out/app-export-hardware.png`（App 内标题「橘猫头像」29×29 / 538 颗 / 12 色 → PDF 3 页、PNG 1543×2094px）。
- 弹窗实测：**77/77 项通过**，桌面/移动端控制台 0 错误；覆盖 `initialTab` 同步（open false→true）、Esc/遮罩/焦点还原/Tab 陷阱、PDF 3 页预估、勾选分色施工图实时 5 页、104 板回退警告 6 页、PNG 三种类型与像素尺寸（1351×1576 / 1200×912 / 792×792）、SVG 结构、三份数据 (BOM 12 行 / 坐标 476 行 / JSON 475 坐标)、BLE .bin 1008B（首帧 0x01、末帧 0x03）、manifest 偏移 (37,37)/16 包、硬件底图与 ZIP（7 文件 / 34KB / manifest 文案与校验 / ZIP 内 PNG 792² 与 JSON/BLE 一致）、52 设备超限禁用 BLE 且 ZIP 自动 5 文件不含 BLE、切回 104 恢复、移动端 390×844 全屏（页脚 106px、内容区 520px）。截图：`out/modal-pdf.png`、`modal-png.png`、`modal-vector.png`、`modal-hardware.png`、`modal-hardware-overflow.png`、`modal-pdf-colorsteps.png`、`modal-pdf-104.png`、`modal-pdf-progress.png`、`modal-mobile-hardware.png`、`modal-mobile-pdf.png` 等。
- 导出引擎实测（23 个输出，总耗时 26.2s）：

| 输出 | 页数 | 尺寸 | 大小 | 耗时 |
| --- | --- | --- | --- | --- |
| `01-fit29-default.pdf`（A4 竖 1:1 按板 + 原图 + 长标题 + 备料） | 3 | 210×297mm | 1.05MB | 1.8s |
| `02-fit29-colorsteps-fit.pdf`（fit 整图 + 分色 5 色/组 → 3 页） | 6 | 210×297mm | 1.96MB | 3.5s |
| `03-multi2-boardpaging.pdf`（2×2 按板） | 6 | 210×297mm | 2.49MB | 3.4s |
| `04-104-fallback-a4.pdf`（104 板 1:1 回退区域分页 4 页 + 警告） | 6 | 210×297mm | 3.28MB | 3.5s |
| `05-49x69-landscape.pdf`（自动横版 3 页 + 警告） | 5 | 297×210mm | 1.95MB | 3.0s |
| `06-80-a3-area.pdf`（A3 按区域分页 4 页） | 6 | 297×420mm | 3.78MB | 6.8s |
| `07-free40-boardpaging.pdf`（40×40 溢出 29 板按板分页） | 6 | 210×297mm | 1.99MB | 3.4s |
| `annotated-fit29.png` / `annotated-104.png` / `annotated-49x69.png` | — | 1351×1576 / 5143×5621 / 2503×3906 | 220KB / 1.7MB / 720KB | 58 / 237 / 60ms |
| `blocks-fit29.png` | — | 1200×912 | 30KB | 6ms |
| `hardware-fit29.png` / `hardware-multi2.png` / `hardware-104.png`(32px) / `hardware-free40-matte.png` | — | 792² / 1488² / 3456² / 1488² | 16KB / 60KB / 240KB / 49KB | 7–52ms |
| `pattern-annotated.svg` / `blocks-multi2.svg` | — | viewBox 131.1×108.52mm / 290×290mm | 65KB / 149KB | <1ms |
| `owned-hardware.zip`（真实硬件 PNG + JSON + CSV + manifest + BLE） | — | — | 34KB | 35ms |

- PDF 页面用 pymupdf 复核：页面尺寸精确为 210.0×297.0 / 297.0×420.0 mm；页数与 `estimatePdf` 一致；`pg-*.png` 为各 PDF 关键页渲染，已人工走查封面（A4 竖/横、A3）、图纸页（板 A1 / 区域页 / fit 整图 / 多板 B1）、BOM 页、分色页；修复后色号、P 页码胶囊、分色网格均正常。
- 时间/内存观察：104 板 A4 回退 6 页约 3.5s；A3 6 页约 6.8s；单页 300DPI 画布约 35MB（A4）/70MB（A3）RGBA，逐页复用同一 Canvas，未出现内存问题；输出体积 1–4MB/包（含封面原图时封面用 JPEG）。极端 200 页场景未做整包实测（受保护上限拦截）。

**已知环境注意**

- Vite 8 有 command lock：同项目只允许一个 dev server；`run.mjs` 自启实例已带 `--bypass-lock`；若与同事同时在跑，建议用自启实例（不要复用 5173 做长任务，源码一改会触发 HMR 重载页面）。
- `tests/export-verify/modal-run.mjs` 默认走 5173；若 5173 未启动，先 `npm run dev`。它依赖 Playwright 下载事件与真实 Chrome。
- `tests/export-verify/out/` 约 30MB（7 份 PDF、截图、下载文件与预览 PNG）；如不需要可整体删除后重跑生成。

---

## 11. 已知限制与注意事项

1. **BLE 未实机验证**：帧格式按公开文档 V1.3.0 实现；真机固件对包间隔/顺序/坐标原点/颜色亮度可能有额外要求；商用/收费集成前请阅读原项目许可并取得授权（个人免费、商用需授权，非开源许可）。
2. **PDF 为 300DPI 栅格整页**：中文清晰、体积可控（1–4MB/包），但不可选中文字/搜索；如需可编辑矢量请用 SVG。打印缩放必须选「实际大小 / 100%」，并用页脚 50mm 标尺核对。
3. **1:1 空间限制**：A4 可放 29×29 5mm（145mm）、52×52 2.6mm（135.2mm）；104×104 2.6mm（270.4mm）在 A4 与 A3（扣除边距/坐标带后宽 263.5mm）下 1:1 都放不下，会回退区域分页（A4 4 页、A3 2 页）并提示；需要一页一块板请用「适应页面」或更大纸张/自定义缩放。A3 竖版 80×80 5mm 按区域分页 4 页；A4 6 页。
4. **极小格色号**：2.6mm 1:1 每格 30.7px（约 3pt 色号），可读但很小；可关闭色号或改用「适应页面 / 放大」。`cellPx < 12` 的 PNG 会自动省略过小色号并给出提示。
5. **像素预算**：PNG 单边 ≤16000px、≤48MP；超大图自动降 `cellPx` 并提示，不会崩溃；如需更大请用 SVG/PDF。
6. **硬件底图/坐标**：RGB 为色卡屏幕参考值，非分光测色；硬件底图为 RGB 平涂、无抗锯齿；相机识别效果需结合实际光照/静区/定位标记自行验证；`matte` 空白格固定 `#E8E2D6`；`quiet=0` 时不绘制定位标记。
7. **`ctx.owned` 语义**：已有超过本图需求时按需求封顶（BOM/JSON/PDF 一致）；未记录色号视为已有 0；只传 `{}` 视为无备料记录（不输出已有/还差列）。BOM 的 `占比` 为百分数字符串，JSON 的 `share` 为 0–1 小数（保留 4 位）。
8. **坐标约定**：CSV 行/列 1 起；`X_mm/Y_mm` 为 pattern 坐标下的豆子中心；JSON 同时给 pattern / workspace / board 三套中心坐标与 0 起 `workspaceX/Y`；板号 A1 为左上板，列字母向右、行号向下。
9. **封面原图**：仅当 `includeSource && includeCover && ctx.sourceDataUrl` 可加载时显示；不内嵌原图进 JSON/ZIP（`source.hasImage` 仅布尔）；数据 URL 过大时封面加载会稍慢。
10. **`exportSlug`** 保留中文与 `×`、`！` 等合法字符；只替换非法字符与 `·` 分隔符；极端长标题截断到 48 字符。
11. **ZIP 内 `pattern-hardware.png` 使用传入 `pngOpts`**（kind 强制 hardware；缺省回退 24px/静区 2/定位标记/透明）；弹窗默认即 24px/2/true，因此默认包符合「24px、静区 2、定位标记」；自定义硬件参数时 ZIP 与单独下载的硬件 PNG 一致。
12. **不修改共享文件**：除 Lead 在 `pdf.ts` 内直接修复的 3 处外，本模块未修改 `types.ts/layout.ts/pattern.ts/color.ts/palette.ts/package.json/tsconfig/vite.config`；`ExportModalStub.tsx` 已由 Lead 删除，App 已使用真实 `ExportModal` 到 `./components/ExportModal`（两处均导出命名 `ExportModal`）。

---

## 12. 给 App 集成的检查清单

- [x] `App.tsx` 已切换为 `import { ExportModal } from './components/ExportModal';`（Lead 已完成；Props 完全一致：`open/onClose/ctx/onNotify/initialTab`；`ExportModalStub.tsx` 已删除）；`app-smoke.mjs` 已实测通过。
- [ ] 无需在 `app.css`/`main.tsx` 额外 import 弹窗样式（`ExportModal.tsx` 已 `import './export-modal.css'`；样式使用 tokens 变量并带 fallback，依赖 `tokens.css` 已加载；离线单文件构建会把 CSS 内联）。
- [ ] 右侧快捷入口 `onOpenExport('pdf'|'png'|'vector'|'hardware')` → `initialTab` 已对接；`open` 变 true 时自动同步。
- [ ] `ctx` 建议通过 `buildExportContext()` 归一化（`generatedAt` 固定、空标题回退、校验 cells 长度）；`ctx.owned` 直接传当前备料记录；`ctx.sourceDataUrl` 传原图 dataURL 可让封面含原图缩略图。
- [ ] 弹窗内下载全部走 Blob + `<a download>`，与 `onNotify` 的 Toast 协同；无需 App 侧再处理。
- [ ] e2e 断言请按本 README 第 5 节：硬件 JSON `coords[i].board / boardRow / boardCol` 为扁平字段、`bom` 为平铺 summary（无 `bom.summary`）；BOM CSV 有 `ctx.owned` 时 7 列；`download` 事件文件名见第 2 节（`·` 已转为 `-`）。
- [x] 已复跑验证：`npx vitest run export-`（103 项）；`node tests/export-verify/app-smoke.mjs`（7 项）；`node tests/export-verify/modal-run.mjs`（77 项）；`node tests/export-verify/run.mjs`（23 输出，约 26s）。
