# SPDX-License-Identifier: MIT
from pathlib import Path
p=Path('调研报告.md'); s=p.read_text(encoding='utf-8')
reps=[
("> 说明：以下为对当前仓库代码走查的结果；PDF 渲染器/ExportModal 为发布前最后落盘项，能力以 `pdf-plan.ts` 及最终实测为准；如实现有变，以代码与测试为准。",
 "> 说明：以下为对当前仓库代码走查与浏览器实测的结果；PDF 渲染器与 ExportModal 已在发布前落盘，并完成真实导出、PDF 视觉复核与离线单文件 e2e（2026-12-14 晚）；如后续实现有变，以代码与测试为准。"),
("限色：Lab 加权 k-means（k-means++、2 次重启、30 迭代）→ 映射色卡 → CIEDE2000 归色；",
 "限色：Lab 加权 k-means（k-means++、2 次重启、30 迭代）→ 贪心映射到互异目标色号 → CIEDE2000 归色；"),
("空图/受色域限制警告", "空图/可用色号不足警告"),
("封面原图用 JPEG(q0.94)、其余页 PNG，多页大图文件体积需实测；**PDF 未写入色卡来源/版本/许可（P1）**",
 "封面原图用 JPEG(q0.94)、其余页 PNG；实测单份 1.1–3.8MB（猫默认 3 页 1.1MB、104 板 A4 回退 6 页 3.5MB）；**PDF 未写入色卡来源/版本/许可（P1）**"),
("`src/assets/fonts/` 仍未见 OFL 全文（`THIRD_PARTY_NOTICES` 有摘要/链接，建议附 `OFL.txt`）；帮助文案需与最终能力逐项核对；无隐私政策页面（本地工具可简版说明）",
 "主要第三方许可全文已随 `licenses/` 提供（`OFL-NotoSerifSC.txt`、`HansBug-pindou-color-data-LICENSE.txt`、`craft-color-codes-*.md`、`pindouban-LICENSE.md`）；帮助文案已与实际能力逐项核对（e2e 覆盖）；无隐私政策页面（本地工具可简版说明）"),
("**本地验证（截稿时）**：`npm test` 共 10 个测试文件、**216 项通过**（约 1 s）：color 41、generate 21、layout 17、data 37、export-svg 12、export-data 14、export-ble 17、export-png 18、export-pdf 30、export-hardware 9（Vitest 5.1.2）。覆盖：CIEDE2000 Sharma 参考向量、采样/限色/抖动/清理、板型物理换算/多板 tile、色卡数量与特殊/UNKNOWN 标记、MARD 221⊂291、COCO 与 MARD 隔离（不同编号/色集）、SVG 分组、CSV/JSON 坐标与校验和、BLE 分包/解析/设备适配/越界拒绝、PNG 排版预算/硬件底图尺寸、PDF 分页/1:1 超界回退/校准尺/页脚、ZIP 打包（含/不含 BLE、设备适配、manifest）等。**尚未纳入单测/需发布前验证**：浏览器内 Canvas/PDF 实际渲染与真实打印、ExportModal 交互、浏览器 e2e、真机 BLE、大图性能。详见 8.7。",
 "**本地验证（发布前）**：`npm test` 共 11 个测试文件、**219 项通过**（约 1 s）：color 41、generate 21、layout 17、data 37、export-svg 12、export-data 14、export-ble 17、export-png 18、export-pdf 30、export-hardware 9、export-index 3（Vitest 5.1.2）。覆盖：CIEDE2000 Sharma 参考向量、采样/限色/抖动/清理、板型物理换算/多板 tile、色卡数量与特殊/UNKNOWN 标记、MARD 221⊂291、COCO 与 MARD 隔离（不同编号/色集）、SVG 分组、CSV/JSON 坐标与校验和、BLE 分包/解析/设备适配/越界拒绝、PNG 排版预算/硬件底图尺寸、PDF 分页/1:1 超界回退/校准尺/页脚、ZIP 打包（含/不含 BLE、设备适配、manifest）等。\n\n**发布前浏览器验收**：① `npm run e2e`（离线单文件 `dist/index.html`，真实 Chrome，71/71 通过）：初始生成、填充/撤销/重做/吸管/画笔、全图替换、备料、自由/多板/留边/自定义板、COCO/选色/自定义色卡、JPG/WebP/BMP/GIF/SVG/透明 PNG/HEIC 提示、工程保存/恢复、PDF（默认 3 页 + 分色 5 页）、标注/色块/硬件 PNG、SVG、CSV/JSON、BLE、ZIP、快捷入口、Esc、无外部请求、无控制台错误。② `tests/export-verify/`：23 份导出产物 + 77 项弹窗交互 + 7 项真实 App 冒烟全部通过；pymupdf 复核 PDF 页面尺寸（A4 595.28×841.89pt / A3 841.89×1190.55pt）与 50mm 校准尺（110dpi 渲染实测 218px ≈ 216.5px）。③ 发布前修复了 3 个 PDF 显示 bug（色号被以 100px 绘制、封面板图 px/mm 混用、分色页 px/mm 混用）与 1 个区域分页空白页问题，均已由单测与视觉复核覆盖。**仍需线下验证**：真实打印机 1:1 缩放与纸张、真机 BLE、Firefox/Safari 全量走查、移动端触控手感、超大水印/复杂背景抠图。详见 8.7。"),
("| 测试 | Vitest（纯逻辑，10 文件/216 项）；Playwright 无头浏览器导出验证脚本（`tests/export-verify/`，用于真实生成 PDF/PNG/BLE/ZIP）；数据/颜色/生成/布局/导出单测 | 算法/几何/导出可自动回归；浏览器行为需真实浏览器验证 | Canvas/PDF/BLE 需浏览器或 mock；真机硬件仍无法自动验证 |",
 "| 测试 | Vitest（纯逻辑，11 文件/219 项）；Playwright 离线单文件 e2e（`tests/e2e/`，71 项）；浏览器导出验证（`tests/export-verify/`，23 产物/77 项弹窗交互）；数据/颜色/生成/布局/导出单测 | 算法/几何/导出可自动回归；UI/PDF/PNG/BLE 包/离线运行有真实浏览器验收 | 真机打印与蓝牙硬件仍无法自动验证 |"),
]
for a,b in reps:
    if a not in s:
        print('NOT FOUND:', a[:70])
    s=s.replace(a,b)
p.write_text(s,encoding='utf-8')
print('done')
