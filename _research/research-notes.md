# 调研来源与核对笔记（research-notes）

> 用途：记录《调研报告.md》中每一条关键事实的来源、原文要点与本地核对结果，便于复核。
> 调研/核对日期：2026-12-14（Asia/Singapore）。除特别说明外，来源均为公开网页、公开仓库或本地数据文件。
> 说明：所有 App 功能与价格均来自公开页面/商店描述，**未逐一实机验证**；“—”表示公开描述未提及，不代表没有该功能。

## 0. 本地核对脚本与数据

- 本地数据：`_research/craft-color-codes/package/data/json/*.json`（craft-color-codes 1.1.0 包，含 MARD 185/221/291、Perler 103、Hama 92、Artkal S 199 等）。
- 远程数据（通过 jsDelivr 读取，2026-12-14）：
  - `https://cdn.jsdelivr.net/gh/HansBug/pindou-color-data@main/<series>/colors.json`
  - `https://cdn.jsdelivr.net/gh/pomodiary/bitbead.app@main/data/palettes.json`
- 核对方法：按 `code` 对齐，比较 HEX（大写）、统计共有/独有编号与 RGB 欧氏距离；仅用于说明“多源差异”，不做“谁是真官方”的判定。

### 0.1 多源色值差异实测（关键数字）

| 对比 | 共同色号 | 同号不同 HEX | 最大 RGB 距离 | 备注 |
| --- | ---: | ---: | ---: | --- |
| HansBug MARD221（alfonse）vs MARD221（github） | 221 | 77 | 46.1 | 仓库 README 亦写 77 个不同 |
| HansBug MARD221 vs MakeBead MARD221 | 221 | 219 | 34.0 | 两套公开数据几乎全不同 |
| Bitbead MARD221 vs MakeBead MARD221 | 221 | 0 | 0 | 两者完全一致（可能同源） |
| HansBug MARD291 vs MakeBead MARD291 | 291 | 274 | 49.2 | — |
| Bitbead MARD291 vs MakeBead MARD291 | 291 | 14 | 48.1 | 3 个距离 >20 |
| Bitbead MARD291 vs HansBug MARD291 | 291 | 274 | 50.3 | — |
| MakeBead Perler103 vs Bitbead Perler117 | 42 | 42 | — | 编号体系与数量均不同 |
| MakeBead Hama92 vs Bitbead Hama89 | 89 | 45 | — | 数量 92 vs 89 |
| MakeBead Artkal S199 vs Bitbead Artkal176 | 165 | 165 | — | 数量 199 vs 176 |
| HansBug COCO291 vs Bitbead COCO291 | 269 | 261（仅 8 同 HEX） | 152.1 | 另有 22 个各自独有编号；编号体系不同 |
| HansBug COCO291 vs HansBug MARD291 | 56（文本完全相同的编号） | 0 | — | 同号全不同色；COCO 中仅 62 个 HEX 出现在 MARD291 |
| Bitbead COCO291 vs Bitbead MARD291 | 48（文本相同） | 48 | — | 290/291 个 HEX 同；即“同色异码” |
| HansBug MARD221 ⊂ MARD291 | 221 全含 | 跨 alfonse/github lineage 77 个不同 | — | 同 lineage 下 221 为 291 真子集 |
| MakeBead MARD291 内部重复 HEX | — | `#FFEBFA` ×2 | — | Bitbead MARD291 同为 290 唯一 HEX |
| Bitbead Artkal176 内部重复 HEX | — | 174 唯一 HEX | — | 同 HEX 不同色号（材质/批次差异未建模） |

COCO 两套数据的具体差异：
- HansBug/mypindou/拼豆开工：COCO 291 为 `A01…Z` 18 组，如 `A01 #FFFFFF`、`A10 #F4F9FF`；来源标注 `get-colors-from-beans`。
- Bitbead：COCO 291 为 `E02 #FAF4C8`、`E01 #FFFFD5`…；与 MARD 291 的 `A1 #FAF4C8`、`A2 #FFFFD5` 等形成“同色异码”；其 README 明确说明“290/291 hex 相同、48 个共有色号全指不同颜色”。
- 两套 COCO 的共同编号 269 个中仅 8 个 HEX 相同；结论：**不能把 COCO 当成 MARD 291 的别名，也不能跨源使用 COCO 色号**。

### 0.1b 国内四家与 MARD 291 的 HEX 重合（最终核对，2026-12-14）

脚本按 HEX 前 6 位、逐条颜色计数（数据：HansBug `mard-291-github` 与 `coco-291`/`manman-278`/`panpan-289`/`mixiaowo-290`）：

| 国内色卡 | 条目 | 唯一 HEX | 与 MARD291 全部重合 | 与 MARD291 特殊 70 色重合 | 与 MARD221 重合 |
| --- | ---: | ---: | ---: | ---: | ---: |
| COCO 291 | 291 | 289 | 62 色（61 唯一 HEX） | 60 色（60 唯一 HEX） | 2 色（#FFFFFF） |
| 漫漫 278 | 278 | 277 | 269 色 | 57 色（56 唯一 HEX） | 212 色 |
| 盼盼 289 | 289 | 289 | 265 色 | 64 色 | 201 色 |
| 咪小窝 290 | 290 | 290 | 267 色 | 65 色 | 202 色 |

分系列特殊重合：P（23）四家全中；Q（5）COCO 4；R（28）COCO 28/漫漫 27/盼盼 27/咪小窝 28；T（1）漫漫/盼盼/咪小窝各 1；Y（5）四家全中；ZG（8）盼盼/咪小窝各 8。
结论：**与特殊系列重合应为 COCO 60、漫漫 57、盼盼 64、咪小窝 65；COCO 的 62 是“与 MARD291 全部”的重合数**。COCO 特殊色只能部分识别（60/291），其余 231 色按常规色处理；漫漫/盼盼/咪小窝基本可视为 MARD 色集+自有编号（但编号不可平移）。
`mard-221-github` vs `mard-291-github`：221 全含、同号 HEX 0 差异；`mard-221-alfonse-doudou` vs `mard-291-github`：77 个同号 HEX 不同。

### 0.2 特殊色与清洗（来自数据文件/README）

- HansBug `mard-291-github` 分组：A26/B32/C29/D26/E24/F25/G21/H23/M15 = 221；P23/Q5/R28/T1/Y5/ZG8 = 70。
  - pixel-beads 说明：P 珠光、Q 温变、R 果冻、T 透明（T1 半透明白）、Y 夜光、ZG 光变（UV）。`https://www.pixel-beads.com/zh/mard-bead-color-chart`
  - 拼豆开工文章：MARD 291 的 70 个扩展色为特殊色；编号组本身不能单独证明材质，需按来源/实物确认。`https://beadpatternapp.com/zh-hans/articles/mard-221-vs-291/`
- HansBug `artkal-c-197-official`：C157、CE17、CG7、CP7、CT9。
  - CG/CP/CT 的 RGB 为官方色卡图取样（`src4`），非官方 RGB PDF；CT01–CT09 透明，HEX 为 `#RRGGBB80`（alpha 128），带 `transparency: transparent`。
  - C35（Silver）官方 RGB PDF 无数值，用色卡图取样；C152 的 B 通道在 PDF 文本提取为 273，改用色卡图值。
  - 拼豆开工口径：C197 自动匹配 173 色、M221 自动匹配 220 色；C197/M221 为 2.6mm 系列。`https://beadpatternapp.com/zh-hans/articles/artkal-c197-m221/`
- HansBug `artkal-m-221-official`：MH1 = `#FFFFFF00`（透明占位），`source=src2`，`transparency=transparent`。
- 盼盼：上游 289 条，4 个色号为 `-` → `UNKNOWN-*`、`unidentified: true`；拼豆开工只用 285 个可识别编号。
- 咪小窝：上游 290 条，4 个不可辨认 → 286 个可识别编号。
- 漫漫：上游 HTML 有 5 组重复色号，仓库通过多源交叉验证修正色号，保留原 HEX/RGB。
- MARD 221 两个来源：221 个色号集合一致，77 个 HEX 不同，144 个一致；仓库两者都保留，建议人类对照优先 alfonse 版。
- 黄豆豆、小舞家与 `mard-291-github` 的 291 个色号/HEX 完全一致，仓库不再单列。
- 优肯 MARD 同款 221 与优肯 M221 规范化后完全重复（A1↔MA1、H1[透明]↔MH1），仓库不再单列 `youken-mard-221-public`。
- Artkal 官方另有 S 系列 5mm 225 色、C+M Mini 437 色；本报告采用的快照是 C197、M221、S199、C+M=418，不等于官网全部色数。来源：拼豆开工文章 + Artkal 官网入口。

### 0.3 跨品牌匹配统计（Bitbead README/掘金）

- 数据：1,406 色、7 套色卡、8,436 组跨品牌最近色；方法 sRGB→CIELAB(D65,2°)→CIEDE2000(kL=kC=kH=1)→最近邻；34 组 Sharma 参考向量自检。
- 质量分布：identical(<1) 18.7%；excellent(1–2) 5.1%；good(2–5) 36.7%；fair(5–10) 35.2%；poor(≥10) 4.3%。
- 目标色卡可替代性（中位 ΔE / 落在 ΔE<5 的比例）：COCO 1.62/82.8%；MARD291 1.62/82.8%；MARD221 2.80/75.9%；Artkal Mini 4.22/64.8%；Artkal 4.81/53.6%；Perler 5.83/38.6%；Hama 6.68/32.6%。
- 最差：高饱和青 `#28DDDE` 最近 Hama 色 ΔE 17.8。
- 注意：这是 Bitbead 自己的数据版本（Perler117/Hama89/Artkal176/COCO E02 版），换数据源数字会变；只作方法/量级参考。

## 1. 板型与物理换算来源

| 事实 | 来源 |
| --- | --- |
| 5mm 29×29=841；14×14=196；Perler 49×69=3381；2.6mm 57×57=3249（14.8cm）；52×52=2704（13.5cm）；28×28=784（7.3cm）；10mm 12×12=144（12cm）；大圆 29Ø=669；六边形 31×27=721；心形 27×24=470；星形 27×25=285 | MakeBead 拼豆板尺寸计算器 `https://makebead.com/zh-Hans/perler-bead-pegboard/` |
| 5mm 跨品牌可插豆；板边卡扣各自独立，Perler/Hama/Artkal/MARD 不可互拼；Hama 小豆 2.5mm 插 2.6mm 板偏紧；Artkal 软豆 R/A 熔点较低；MARD 与宜家 Pyssla 板不可拼接 | 同上 |
| 2.6mm：50×50（Artkal，约13cm）、52×52（MARD，约13.5cm）、57×57（Hama/Perler mini，约15cm）、78×78（MARD 中板，约20cm）、104×104（MARD 大板，约27cm）；1.2mm 微型豆有 52/104 钉；50/52/57 钉距不同、不能互拼；40×40 是图纸档位不是板型；外框比钉位大（29×29 钉位 14.5cm、外框 16–17cm；52×52 钉位 13.5cm、外框 14–14.5cm）；建议留 2–3 格余量 | mypindou 底板指南 `https://mypindou.com/zh-tw/guides/baseboard/` |
| 40×40 需 4 块 29×29（58×58）；60×60 需 9 块；80×80 需 9 块；成品厘米 ≈ 格数×0.5（5mm）；装框前实测 | 拼豆开工板尺寸 `https://beadpatternapp.com/zh-hans/board-size/` |
| 5mm 成品 ≈ 格数×0.5cm；2.6mm ≈ 格数×0.26cm；熨烫后膨胀 1%–3%；背景透明时实际豆数约满格 65%–80%；备豆留 10%–15%；装框留 3–5mm 安全缩边 | PindouAI `https://pindouai.app/blog/pegboard-size-and-bead-count-guide` |
| 52×52 2.6mm 实际 135.2×135.2mm，可单张纵向放 A4；1:1 PDF 须 100% 打印并量 50mm 校验尺；反烫水平镜像 | ToolKnit `https://toolknit.com/zh/blog/perler-bead-pattern-maker.html` |
| 打印须 100% 缩放；PDF 按板分页；首页总览+材料表、中间每板一页、末页图例；备豆多 10%–20%；黑白打印用符号/色号 | MakeBead 打印指南 `https://makebead.com/zh-Hans/how-to-print-a-bead-pattern/` |
| MARD 通常为 5mm Midi（185/221/291 三套）；Beadles 2.6mm 沿用 MARD 221 色号 | MakeBead MARD 页 `https://makebead.com/zh-Hans/mard-bead-pattern-maker` |
| MARD 为 2.6mm 小豆默认参考；52/78/104 板 | mypindou `https://mypindou.com/colors/mard/`、`https://mypindou.com/zh-tw/guides/baseboard/` |
| MARD 数据未限定豆径；不能由 221/291 反推豆径；默认可按 5mm，可改 2.5/2.6/5mm | 拼豆开工 `https://beadpatternapp.com/zh-hans/articles/mard-221-vs-291/` |
| 熨烫后膨胀约 1%–3%（PindouAI）/ 2%–4%（MakeBead）；以实测为准 | 见上 |

换算说明：本报告表格的“计算值”= 钉数 × 豆距（2.6/5/10mm），与来源页面四舍五入标称（13.5、14.8、20、27cm 等）可能有 0.02–0.2cm 尾差。

## 2. 硬件/协议来源

### 2.1 tumao7/pindouban（酷猫拼豆开放协议）

- 仓库：`https://github.com/tumao7/pindouban`；README 称协议基于微信小程序及“酷猫拼豆”双端 App。
- 协议 V1.3.0（`docs/02-BLE开放协议V1.md`，通过 jsDelivr 读取）：
  - Service UUID `4fafc201-1fb5-459e-8fcc-c5c9c331914b`；Characteristic `beb5483e-36e1-4688-b7f5-ea07361b26a8`；属性 WRITE + WRITE_NO_RESPONSE + NOTIFY/INDICATE。
  - 设备名 `kmpd-XXXX` / `pindou-XXXX`。
  - 指令：`0x01` 清屏；`0x02, R,G,B, X1,Y1, X2,Y2…` 绘点；`0x03` 提交显示；`0x04, Value` 亮度 0–100；`0x05/0x06` 实体按键上/下色；`0x10/0x11` 握手；`0x13` 心跳；`0xA1` 查询（固定请求帧 `A1 00 A1 00 BF`，返回 `[0xA1, Enabled, Width, Height, Major, Minor, Build]`，0x68=104）；`0xA2` 临时色号提示（X,Y,DurationLo,Hi,TextLen,ASCII，1–3 字符，5×7 字库）；`0xA3` 取消提示；`0xA0` 执行结果。
  - 错误码 E1–E8；单包建议 ≤180 字节；每批结束调用 0x03；大图分片顺序可重组。
  - 亮度全局状态不被清屏/绘图重置。
- `docs/03`：BLE 4.2+；MTU 协商；重连最多 3 次、500/1000/1500ms；WRITE_NO_RESPONSE 10–30ms 节流；UI 状态/loading/错误提示；设备能力位（clear/draw/show/brightness/heartbeat/auth）。
- LICENSE：`LICENSE.md` 为“个人免费 + 商用授权”自定义许可；商用（销售/收费产品集成/SaaS/OEM 等）须事先授权；版权“酷猫拼豆团队”。
- 相关 issue：`https://github.com/Zippland/perler-beads/issues/26`（2026-07-27 提出；提到拼个豆豆 App、oxyroid/pixdot-protocol 实测可用）。

### 2.2 oxyroid/pixdot-protocol（另一套板协议）

- 仓库 `https://github.com/oxyroid/pixdot-protocol`，Apache-2.0；支持像素糖果 HPD-3232/5252/7878/104104；设备名含 `PDD_`。
- 板尺寸：0=32×32（12KiB PNG）、1=52×52（12KiB PNG）、2=78×78（8KiB RGB888）、3=104×104（4KiB RGB888）；图像帧含 u32 total_size、u32 CRC32、action save/preview；控制帧亮度/切屏/清屏/旋转/查询；像素绘制帧 `u16 frame_size, cmd, subtype, option, R,G,B, (x,y)…`；通知 next/complete。
- 与 pindouban 的 UUID、命令、包格式均不同；说明智能拼豆板协议碎片化。

### 2.3 拼豆家 LED 像素屏

- App Store 描述（`https://apps.apple.com/cn/app/拼豆家/id6778637608`）：“蓝牙连接 LED 像素屏，设计实时预览”“云端存档”等。
- 小红书用户晒 1.3.0 配置页（`https://www.xiaohongshu.com/discovery/item/6a1952940000000035021b8d`）：显示“LED像素屏配置 / 蓝牙连接 PINDOUJIA-F2A0 / 52x52 78x78 104x104 / 已连接LED矩阵屏 / 显示亮度 90% / 图像方向 0° 90° 180° 270°”。**UGC 二手信息，未在官方渠道核实。**
- PIXDOU 板 52/78/104（Alibaba/iledshow 商品页；`https://www.iledshow.com/product/5252-smart-led-perler-bead-board-app-controlled-pegboard-with-52x52-78x78-104x104-bluetooth-connection-board-for-hama-fuse-beads/`）；Yaya 博客介绍 104×104 智能板 + PIXDOU App（`https://yayascreativestudio.com/zh/blogs/拼豆教程/plaque-a-picots-intelligente-perles-a-repasser`）。
- 拼个豆吧 104×104 智能板（小红书笔记 `https://www.xiaohongshu.com/discovery/item/69d108b1000000001f003b9d`，UGC）。

### 2.4 自动拼豆机/机器人

- X-Pixel（西交利物浦大学创新工场学生项目）：图片→拼豆图案，三轴机械臂自动多色排布；网页平台负责图像处理、颜色匹配、坐标生成；树莓派+ESP32 控制；三轴机械臂、自动供料、光电传感器；预期完成原型。`https://www.xjtlu.edu.cn/zh/study/departments/entrepreneurship-and-enterprise-hub/innovation-factory/student-project/innovation-factory-projects/x-pixel`
- UniSteer（Microsoft，arXiv:2605.10821，MIT）：VLA 机械臂研究；展示用机械臂逐颗放置 5mm 拼豆组成 Microsoft logo（16 颗）；非消费品。`https://github.com/microsoft/UniSteer`
- 自制自动拼豆机：抖音视频称单色可自动拼 100 颗、代码+结构已开源，但未找到可核实仓库（未核实）。`https://www.douyin.com/shipin/7605776315932985387`
- 拼豆播种器（Creality Cloud，一次排 8 颗的手持工具）属辅助工具，不是自动机。
- 智能拼豆板脱离官方 App：Labelray 称用 Claude 反编译 APK 并在树莓派写 MCP，已能点亮；无代码/演示/设备信息，标注“待验证”。`https://github.com/songshikang0111/awesome-REA-cases/blob/main/cases/smart-bead-board-claude-raspberry-pi-mcp-control-report.md`

### 2.5 拍照/网格识别生态

- 拼豆家：AI 识图（拍照自动识别颜色编码）、九宫格对齐（智能检测网格线，一键生成图纸）、链接导入。App Store 描述。
- 橙豆：导入拼豆图纸照片，识别网格、色号与用量；视觉模型辅助，可复核修正；照片转图纸（原图/卡通保真）；豆仓；云同步。`https://apps.apple.com/cn/app/橙豆/id6783428649`
- 拼豆图纸星球：照片、图纸图片/截图/拍摄图纸/PDF 单页校准转为可编辑作品；1365 张官方原创图纸；离线。`https://apps.apple.com/cn/app/拼豆图纸星球/id6795374278`
- pindouban README：全自动识别算法、准确率可达 100%（厂商自述，未独立验证）；模糊/大面积水印除外。
- Bitbead：图纸“复刻”把图纸图片/像素画读回可编辑图纸；网格检测、格子取色、白底/透明底、线稿内部填充。`https://juejin.cn/post/7670373575253786666`
- Zippland issue #26：社区希望开源工具支持智能拼豆板，说明需求真实存在。

## 3. 软件功能来源（用于矩阵）

- 爱拼豆：`https://apps.apple.com/cn/app/爱拼豆/id6756688364`，¥8.00；8×8–128×128；20+ 品牌（Artkal S/C/A/R、Perler 标准/Mini/Caps、Hama、Nabbi、Yant、Diamond Dotz、DMC、MARD 24–295、可可、卡卡、慢慢、盼盼）；画笔/橡皮/填充/取色/无限撤销；颜色简化；参考图；自动保存项目；导出带色号 PNG；教程；翻转/旋转。
- 像素工坊：`https://apps.apple.com/cn/app/像素工坊-拼豆图纸设计/id6755681228`；免费+内购（Pro 终身 ¥28、年 ¥22、月 ¥8，商店内购列表）；离线优先；Hama/Perler/Artkal/Nabbi 官方色卡；照片转可编辑；按颜色批次指导；整板拼装；材料“需要/你有/还差”；贴板尺寸 PDF；Pro 解锁大尺寸分板与 PDF；无账号。
- 小鸡拼豆：`https://apps.apple.com/cn/app/小鸡拼豆-照片转图纸-像素画板生成器/id6783182186`；免费+内购（年 ¥38、永久 ¥68）；MARD/Artkal M/Perler/Hama；自定义色板；智能主体抠图；BOM 精确颗数；坐标网格；逐格编辑/撤销；高清图纸；本机处理；Pro iCloud 同步。
- 爱拼豆会赢：`https://apps.apple.com/cn/app/爱拼豆会赢-图纸生成器/id6818497093`；免费+内购（月 ¥8、永久 ¥68）；六品牌 MARD/Artkal/COCO/漫漫/盼盼/咪小窝；三档策略与用色上限；孤立豆/小色簇/难度；逐格改色/相近色合并/可拼性优化；12×12 分区 A1–D4、按行/按色、进度；材料清单（袋数/余量/分区）；PNG+PDF 分页；.ibeads 备份；全程本地；无账号。
- Beadify：`https://apps.apple.com/cn/app/beadify-拼豆图纸diy/id6762236416`；免费+终身买断（价格未核实）；72/291 色体系；3D 试拼工作台；BOM；PDF/长图；iCloud；多板无缝拼接。
- 拼豆家：`https://apps.apple.com/cn/app/拼豆家/id6778637608`；免费；AI 识图、九宫格、链接导入、蓝牙 LED 屏；14 品牌 23 套色板 1800+ 色；手绘/像素编辑/无限撤销；豆仓库存（颗数与克重、多仓、扣减）；社区/接单/商城；云端同步；七语言。
- 酷猫拼豆：`https://shouyou.3dmgame.com/android/561073.html`；免费+VIP/积分（价格未核实）；AI 转图/手绘；镜像、减色、3D 预览；多品牌色卡；蓝牙智能拼豆板“哪里亮拼哪里”；豆仓；社区；离线核心可用；云同步；高清导出打印。
- 拼豆图纸星球：`https://apps.apple.com/cn/app/拼豆图纸星球/id6795374278`；免费+永久 ¥39；离线、无账号、无广告；照片/截图/图纸/PDF 校准转图；1365 张官方图纸；midi 色号参考；我的颜色/我的豆子；编辑/对称；用量/采购清单/分板布局；只读 Pattern guide（分板、同色聚焦、符号、屏幕常亮）；进度；A4/Letter 1:1 打印；本地自动保存/备份；空白格/白豆/透明特殊豆语义分开。
- 橙豆：`https://apps.apple.com/cn/app/橙豆/id6783428649`；免费+橙点（单价未核实）；图纸照片识别（视觉模型辅助，可复核）；照片转图纸（原图/卡通保真）；逐格编辑；豆仓；多图拼板/按板拆图；同账号云同步；无订阅。
- PindouAI：`https://pindouai.app/generator`、`https://pindouai.app/pricing`；免费带水印；Pro ¥29.9/30 天、¥199/365 天；2.6/5mm；MARD/COCO/Perler/Hama 建议；精简用色/点击替换；坐标施工图+BOM；AI 优化（剥离背景、黑线轮廓、纯色风格）；300 DPI A4/Letter PDF；Logo/防盗水印；云保存；Pro 去水印。
- 拼豆开工（beadpatternapp.com）：`https://beadpatternapp.com/zh-hans/`、`/faq/`；免费（2500px PNG、编辑、批量换色、用量统计）；Pro US$3.99/30 天、9.99/90 天、19.99/365 天、39.99 终身；10 套来源快照（MARD221/291、COCO、漫漫、盼盼、咪小窝、Artkal C197/M221、Perler103、Hama92）；浏览器本地生成；CSV 仅 Pro；高清试用 3 次；不提供已校准 1:1 PDF。
- BeadPattern（beadpattern.net）：`https://beadpattern.net/zh`、`/zh/about`、`/zh/pricing`；照片转图免费（带水印）；AI 生成按积分/订阅（US$5.99–19.99/月，年付 59.99–199.99；旧 Pro/终身停售）；10×10–300×300；MARD/COCO/漫漫/盼盼/Artkal/Perler/Hama；主导色算法、背景洪水填充、画笔/橡皮/填充/吸管/撤销重做、专注制作模式；PDF+采购清单；A4；AI 转图纸。
- MakeBead：`https://makebead.com/zh-Hans/`、`/how-to-print-a-bead-pattern/`、`/how-to-turn-a-photo-into-a-bead-pattern/`、`/how-to-use-bead-pattern-designer/`；免费无需注册；图片浏览器本地处理；颜色/My Colors/All my colors；PNG/PDF、材料清单、标尺、符号/色号、分板分页；设计器画笔/填充/取色/橡皮/镜像/50 步撤销；云端保存需账号；无机器格式；11 语言。
- PerlerBeadAI：`https://chromewebstore.google.com/detail/perlerbeadai-.../dhijhfdbdldfmhdgfopinogjehejlako`、`https://perlerbeadai.com/pricing/`、`https://extwise.com/extension/perlerbeadai-perler-bead-pattern-maker/`；Chrome 扩展+网页；免费编辑器（无需账号、无水印、PNG/PDF）；AI 转图每天 1 次免费；4 品牌（Perler/Hama/Artkal-S/Artkal-C）；3 板宽 29/52/78；CIEDE2000；CSV；右键图片→侧边栏；隐私（只发 API key+图片 URL，不留历史/cookie）；免费 ≤50×50，Pro/Project Pass 至 120×120；Pro US$4.99/月起（官网标题），Project Pass US$1.99/单项目；ExtWise 显示 0 活跃用户（2026-12，新上架，仅作参考）。
- Zippland/perler-beads：`https://github.com/Zippland/perler-beads`；AGPL-3.0；免费；移动端+桌面端；主导色采样；BFS 区域合并；边界洪水背景移除；颜色排除/重映射；手动精修；PNG+采购清单；5 大国内品牌；Roadmap：CIEDE2000、Floyd–Steinberg、Web Workers、自定义色板、小程序。
- perler-beads-ai：`https://github.com/liangdabiao/perler-beads-ai`；Apache-2.0；基于 Zippland 加 AI；17 项功能（自定义色板、放大镜、裁剪、CSV、导出设置、专注模式等）；AI 优化调用火山引擎即梦（服务端 API，需 key）；MARD/COCO/漫漫/盼盼/咪小窝。

### 3.1 邻近工具（非矩阵主行，作为趋势）

- ToolKnit 本地生成器：10 套 MIT/HansBug 色卡 2,251 色；主色聚类采样；CIEDE2000；<3 颗杂色清理；1:1 毫米级 PDF + 50mm 校验尺；反烫水平镜像；单色聚光灯；本地浏览器。`https://toolknit.com/zh/blog/perler-bead-pattern-maker.html`
- GarrusHuang/pindou-format-tool：Claude Code Skill；CIEDE2000、多品牌、FS/Bayer 抖动、多板、透明背景、智能抠图、立体拆件、PNG/PDF。`https://github.com/garrushuang/pindou-format-tool`
- nanhaiya/dsh-pindou-pattern：DSH 插件；MARD；Floyd–Steinberg 蛇形；纯色背景去除；PNG+CSV。`https://github.com/nanhaiya/dsh-pindou-pattern`
- beadloom-mcp：MCP 服务；自适应取色/主题色板、去背景、渐变抖动、杂点清理、29×29 规划。`https://mcp.opclaw.me/mcp/servers/OceanZhengYang/beadloom-mcp`
- `@javascribe/pindoupic`：CLI/库；图片→带色号格子、坐标、材料清单 PNG/PDF；52 宽；MARD/291；`native` 等模板。`https://www.npmjs.com/package/@javascribe/pindoupic/v/0.8.0`

## 4. 本软件代码走查（截至 2026-12-14 22:10）

- `src/types.ts`：PaletteColor（code/name/hex/rgb/group/special/transparent/unidentified/originalCode/sku）；BoardPreset（pitchMm/beadDiameterMm/cols/rows）；LayoutMode fit/multi/free；FitMode contain/cover/stretch；ImageSettings（brightness/contrast/saturation/rotation/flip/bgMode/bgColor/bgTolerance/sampling）；GenerateSettings（paletteId/maxColors/dithering/ditherStrength/rareMergePct/despeckle/enabledCodes）；ProjectFile（app douge, version 1, source, board, image, generate, paletteId, customPalette, pattern, owned）。
- `src/lib/color.ts`：sRGB↔Lab(D65,2°)；CIEDE2000；readableTextColor 等。
- `src/lib/palette.ts`：默认排除 special/transparent/unidentified；Lab 欧氏距离粗筛 topK=10 后 CIEDE2000；自定义色卡 CSV/JSON（最多 1000 色）；自定义色卡暂不支持 alpha。
- `src/lib/layout.ts`：MAX_DIM=160；MAX_MULTI=8；MAX_MULTI_DIM=208；fit 留边 0–6；free 落位左上；multi 板数上限；workspace 与 tile；物理尺寸=格数×pitch。
- `src/lib/generate.ts`：源图最长边 1400；旋转/翻转；边界洪水去背景（auto/white/black/custom；容差→Lab 距离 1–36；透明底 auto 跳过）；亮度/对比度/饱和度；8× 超采样（64 采样/格）；average（alpha 加权，覆盖≥42%）/dominant（5-bit 直方图，≥35%）/nearest；Lab 加权 k-means（k-means++、2 次重启、30 迭代）；CIEDE2000 归色；FS 误差扩散（Lab，强度 0–100，误差 ±40/±30/±30）+ Bayer 4×4；<pct 少色合并；孤立单颗清理；空图警告。
- `src/lib/project.ts`：`.douge.json` 校验/清洗；版本 1；source dataURL；customPalette 内嵌；owned 已有颗数；单图最长边 1600 存储。
- `src/lib/source.ts`：PNG/JPG/WebP/GIF/BMP/SVG/AVIF；HEIC/TIFF 给中文提示；剪贴板粘贴；有 alpha 存 PNG，无 alpha 存 JPEG q0.9。
- `src/data/samples.ts`：cat/tulip/sunset 原创 CC0；earth = NASA Apollo 17 Blue Marble 公有领域；示例图授权提示。
- 待补：`src/data/palettes.ts`、`src/data/boards.ts`、`src/lib/export/`、App UI/导出弹窗（由 data-curator/exporter/lead 完成，报告定稿前复核）。

## 5. 许可清单原始信息

- HansBug/pindou-color-data：MIT，Copyright (c) 2026 HansBug；许可证原文见 `_research/pindou-LICENSE`。仓库 README：数据为社区整理；RGB 为屏幕参考值，不等于实物；上游公开源交叉验证。
- makebead/craft-color-codes：代码 MIT；数据 CC BY 4.0（except Perler/Hama/Artkal/Nabbi 来自 maxcleme/beadcolors，MIT，Copyright (c) 2020 maxcleme）。建议署名：`Color data: craft-color-codes by MakeBead (https://makebead.com)`；网页上 MakeBead 需链接到 https://makebead.com/。MARD 185/221/291 数据为 CC BY 4.0，来源 peiseka/pixel-beads 等（MARD 291 另含 Zippland 与 HansBug  lineage 交叉）。
- pomodiary/bitbead.app/data：CC BY 4.0；建议署名 Bitbead（链接即可）；README 说明 HEX 来自产品图/商家色卡、非分光测色；COCO/MARD 无官方色名；finish 不建模；最近邻不对称。
- maxcleme/beadcolors：MIT（Copyright 2020 maxcleme）；Perler/Hama/Artkal/Nabbi 数值上游。
- Zippland/perler-beads：AGPL-3.0；README 要求衍生作品保留版权并以相同协议开源；不要照抄代码。
- liangdabiao/perler-beads-ai：Apache-2.0；Zippland 的 AI 改版；不是数据源。
- tumao7/pindouban：自定义“个人免费+商用授权”；版权酷猫拼豆团队；商用集成需授权；不是开源许可。
- oxyroid/pixdot-protocol：Apache-2.0。
- microsoft/UniSteer：MIT。
- 示例图：原创 CC0；NASA Blue Marble 公有领域；Wikimedia Commons 文件页 `https://commons.wikimedia.org/wiki/File:The_Earth_seen_from_Apollo_17.jpg`。
- 商标：Perler、Hama、Artkal、MARD、COCO、漫漫、盼盼、咪小窝、Nabbi、Beadles、酷猫、拼豆家等均为各自权利人商标；本项目不隶属/未获背书（craft-color-codes README 亦有此声明）。

## 6. 未核实/仅来自单一来源的事项

- 拼豆家 LED 屏 52/78/104：仅来自小红书用户晒图，未在拼豆家官方渠道核实。
- 拼豆家是否含内购/会员价格：App Store 页面显示免费，未见内购列表；未核实。
- 酷猫 VIP/积分价格：未核实。
- Beadify 终身买断价格：未核实（仅知“免费+终身买断”）。
- 橙豆“橙点”单价：未核实。
- PerlerBeadAI Pro 具体月费：官网标题 $4.99/月起，搜索摘要 $5.99/月；以官网结账页为准。
- PindouAI 是否有逐格编辑/工程保存/离线：公开页面未明确；仅确认生成、限色、替换、AI 优化、导出、Pro 云保存。
- 拼豆家/酷猫 PDF 导出细节：公开描述未明确格式与 1:1 校准。
- 2.6mm 50/52/57“钉距不同”的精确数值：mypindou 称钉距不同、不能互拼；makebead 归因于品牌卡扣/结构；**未实测**，本报告按“不能互拼”处理，具体钉距以实物测量为准。
- MARD 豆径：MakeBead/Bitbead 标 5mm midi，mypindou/拼豆开工/ToolKnit 按 2.6mm 小豆；两种口径并存，不能由色号数反推。
- COCO 哪套数据是“正确”的：两套公开数据冲突，未找到官方色卡；本报告只陈述冲突并建议锁定版本，不判定真伪。
- 自动拼豆机开源仓库：抖音所称 GitHub 未找到；X-Pixel 为在研学生项目；UniSteer 为研究演示。
- 拼豆家/酷猫/爱拼豆等 App 的“AI”是否为大模型/本地模型：公开描述未说明实现；仅按页面表述记录。
- 智能拼豆板“识别准确率 100%”：pindouban 自述，未独立验证。

## 7. 本软件最终落盘核对（2026-12-14 22:27）

- 数据（`src/data/palettes.ts`、`attribution.ts`）：12 套色卡可匹配数 = MARD221 221、MARD291 221、COCO 231、漫漫 221、盼盼 221、咪小窝 221、Artkal C197 174、M221 220、418 394、S199 173、Perler 102、Hama 65。特殊/透明：MARD291 70 special（T1 透明）；COCO 60 special（部分识别）；漫漫 57；盼盼 64（+4 UNKNOWN）；咪小窝 65（+4 UNKNOWN）；C197 CG/CP 14 special + CT 9 transparent；M221 MH1 transparent；S199 20 special + 6 transparent；Perler N01 1 special；Hama 17 special + 10 transparent。总记录 2,890；唯一色号条目 2,251（扣除 MARD221⊂291、418=C197+M221）。
- 板型（`boards.ts`）：10 种 + 自定义；5mm 14/29/49×69；2.6mm 28/50/52/57/78/104；10mm 12。物理尺寸=钉数×钉距；`sourceUrl` 齐全。
- 生成/编辑（`App.tsx`、`Stage.tsx`、`PatternCanvas.tsx`、`generate.ts`）：画笔/橡皮/填充（四邻连通同色或空白）/吸管/右键取色；全图替换（行内“替换”）；撤销/重做 40 步；V/B/E/F/I、Ctrl+Z/Shift+Z/Y、Ctrl+S、←/→ 聚焦、Esc；预览 图纸/色块/成品；左侧设置变更自动重算并清空手改/历史（无确认）；无自动保存。
- 导出（`src/lib/export/`，已落盘）：png/plan/render、svg、data（BOM CSV、coords CSV、hardware JSON）、ble（pindouban V1.3.0 仅 0x01/0x02/0x03；≤180B/88 点；52/78/104/自定义；居中/左上；超界拒绝；manifest+checksum+warning+license）、hardware（ZIP：`pattern-hardware.png`/`pattern.json`/`coords.csv`/`bom.csv`/`manifest.txt` + 可选 `ble.bin`/`ble-manifest.json`）、pdf（pdf-plan + pdf：A4/A3、1:1/1.5×/2×/fit、按板/区域分页、封面+50mm 校准卡+100% 提示、BOM、分色页、300dpi、页脚 50mm 尺、200 页上限/30 页预警、1:1 超界回退）。
- 测试：截稿前一次运行 `npm test` = 10 文件 / 216 项通过（color 41、generate 21、layout 17、data 37、export-png 18、export-svg 12、export-data 14、export-ble 17、export-pdf 30、export-hardware 9）；最终数量以发布前为准。`ExportModal.tsx` 于 22:31 落盘（4 标签页：PDF/PNG/矢量与数据/硬件与设备；实时预览、进度、错误、BLE 警告、键盘可达）；`ExportModalStub.tsx` 仍在仓库中但应不再被引用（App 引用 `./components/ExportModal`）。
- 文档/许可：`README.md`、`使用说明.md`、`THIRD_PARTY_NOTICES.md` 已由 lead 落盘；`THIRD_PARTY_NOTICES` 写明软件自身未声明开源许可（保留所有权利）、字体 Noto Serif SC 子集（OFL 1.1，版权行记 © 2012 Google LLC / Adobe；Google Fonts 元数据为 © 2017–2024 Adobe，需核对）、pindouban 非开源/商用授权、示例图/依赖；`src/assets/fonts/` 仍只有 woff2，无 OFL 全文。
- 与报告相关的待补/风险：PDF/CSV 未写入色卡来源/版本/许可；BOM 未单列 special/transparent；特殊色启用无聚合警告；无自动保存/离开提醒；手动改图后改设置无确认；BLE 未实机；PDF 为 300dpi 光栅（CJK 优先 Noto Serif SC 子集 + 回退）；软件自身 LICENSE 待补；`tests/e2e`、`交付/` 单文件、浏览器 verify 实际运行结果待发布前确认；`npm run e2e` 在 README 中已声明但截稿时 tests/e2e 尚未落盘。
- 1:1 版心核对（从 `pdf-plan.ts`/`pdf.ts` 计算）：网格可用区 A4 ≈ 176.5×237mm、A3 纵向 ≈ 263.5×360mm（扣除 margin 12、页眉/页脚与坐标带 8/6.5/1.5）。因此 78×78（202.8）A4 不可、A3 可；**104×104（270.4）A4 与 A3 均不可**，都会自动回退为区域分页；49×69（245×345）A3 可；58×58（4×29）按板分页 4 页 A4。使用说明“78/104 建议 A3”对 104 建议改为“按区域分页/适应页面”。
- 最终报告：`调研报告.md` 约 2.5 万汉字（含表格）、8 节；`_research/research-notes.md` 约 4.5 千汉字，含来源摘录、核对脚本结果与未核实清单。
