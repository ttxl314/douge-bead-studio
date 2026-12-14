# SPDX-License-Identifier: MIT
from pathlib import Path
p=Path('调研报告.md'); s=p.read_text(encoding='utf-8')
old_row = "| 信息/隐私/许可 | “调研笔记 / 数据来源与许可 / 使用指南与快捷键”三页信息弹窗；"
new_row = "| 手机 / 平板 | ≤1120px 自动切为应用式布局：顶栏精简为品牌 + 更多菜单 + 导出；底部导航「图片/板型/色号/清单/导出」；前四项以底部面板复用桌面面板，改动实时重算；画布单行工具条；浏览模式单指平移、绘制模式单指编辑；−/适应/+ 缩放；`viewport-fit=cover` 与安全区；360/430/320 小屏、768 平板、844×390 横屏与 390×844 触屏均纳入 e2e | 无原生 App / PWA 安装；无系统分享 / 相册直连；无双指捏合缩放；横屏需上下滚动；iOS Safari 与安卓真机未全量走查；无自动保存 |\n| 信息/隐私/许可 | “调研笔记 / 数据来源与许可 / 使用指南与快捷键”三页信息弹窗；"
assert old_row in s
s = s.replace(old_row, new_row, 1)
s = s.replace("① `npm run e2e`（离线单文件 `dist/index.html`，真实 Chrome，71/71 通过）：初始生成、填充/撤销/重做/吸管/画笔、全图替换、备料、自由/多板/留边/自定义板、COCO/选色/自定义色卡、JPG/WebP/BMP/GIF/SVG/透明 PNG/HEIC 提示、工程保存/恢复、PDF（默认 3 页 + 分色 5 页）、标注/色块/硬件 PNG、SVG、CSV/JSON、BLE、ZIP、快捷入口、Esc、无外部请求、无控制台错误。",
 "① `npm run e2e`（离线单文件 `dist/index.html`，真实 Chrome）：**桌面 71/71**（初始生成、填充/撤销/重做/吸管/画笔、全图替换、备料、自由/多板/留边/自定义板、COCO/选色/自定义色卡、JPG/WebP/BMP/GIF/SVG/透明 PNG/HEIC 提示、工程保存/恢复、PDF 默认 3 页 + 分色 5 页、标注/色块/硬件 PNG、SVG、CSV/JSON、BLE、ZIP、快捷入口、Esc、无外部请求、无控制台错误）与 **手机/平板 50/50**（390×844 触屏：底部导航与四面板、触屏填充/撤销、浏览模式 CDP 单指拖动平移、取色弹窗层级、清单内备料与导出、顶栏菜单保存/打开工程、PDF 下载；360/430/320/768/844×390 溢出与布局检查）。")
s = s.replace("| 测试 | Vitest（纯逻辑，11 文件/219 项）；Playwright 离线单文件 e2e（`tests/e2e/`，71 项）；浏览器导出验证（`tests/export-verify/`，23 产物/77 项弹窗交互）；数据/颜色/生成/布局/导出单测 | 算法/几何/导出可自动回归；UI/PDF/PNG/BLE 包/离线运行均有真实浏览器验收 | 真机打印与蓝牙硬件仍无法自动验证；Firefox/Safari 全量走查与移动端触控需线下补充 |",
 "| 测试 | Vitest（纯逻辑，11 文件/219 项）；Playwright 离线单文件 e2e（`tests/e2e/`：桌面 71 项 + 手机/平板 50 项）；浏览器导出验证（`tests/export-verify/`，23 产物/77 项弹窗交互）；数据/颜色/生成/布局/导出单测 | 算法/几何/导出可自动回归；UI/PDF/PNG/BLE 包/离线运行与手机布局/触屏均有真实浏览器验收 | 真机打印与蓝牙硬件仍无法自动验证；iOS/安卓真机全量走查与 Firefox/Safari 触控需线下补充 |")
p.write_text(s,encoding='utf-8')
print('report updated')
