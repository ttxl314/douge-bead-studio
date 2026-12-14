# SPDX-License-Identifier: MIT
from pathlib import Path
p=Path('调研报告.md'); s=p.read_text(encoding='utf-8')
reps = [
("| 信息/隐私/许可 | “调研笔记 / 数据来源与许可 / 使用指南与快捷键”三页信息弹窗；来源/许可/署名/已知差异；示例图来源；数据来源可点击；隐私声明“全部处理在本机浏览器完成”；无账号/无遥测/无外部请求；单文件离线构建；内置 Noto Serif SC 700 子集（OFL 1.1）用于中文渲染；仓库已有 `README.md`、`使用说明.md` 与 `THIRD_PARTY_NOTICES.md`（逐项来源/许可/字体/协议/示例图/依赖） | 软件自身未声明开源许可（`THIRD_PARTY_NOTICES` 写明“默认保留所有权利”，需补 LICENSE/使用条款）；主要第三方许可全文已随 `licenses/` 提供（`OFL-NotoSerifSC.txt`、`HansBug-pindou-color-data-LICENSE.txt`、`craft-color-codes-*.md`、`pindouban-LICENSE.md`）；帮助文案已与实际能力逐项核对（e2e 覆盖）；无隐私政策页面（本地工具可简版说明） |",
 "| 信息/隐私/许可 | “调研笔记 / 数据来源与许可 / 使用指南与快捷键”三页信息弹窗；来源/许可/署名/已知差异；示例图来源；数据来源可点击；隐私声明“全部处理在本机浏览器完成”；无账号/无遥测/无外部请求；单文件离线构建；内置 Noto Serif SC 700 子集（OFL 1.1）用于中文渲染；仓库已有 `README.md`、`使用说明.md`、`THIRD_PARTY_NOTICES.md`、`LICENSING.md` 与 `LICENSE`（原创代码 MIT，© 2026 ttxl314）；`licenses/` 附 HansBug/maxcleme MIT、craft CC BY 4.0、OFL、pindouban、`LicenseRef-Pindouban-1.3.0` 与 `licenses/npm/` 依赖全文；生成数据带 `MIT AND CC-BY-4.0`、源码带 SPDX、BLE 文件带 `LicenseRef-Pindouban-1.3.0` | BLE 模块是唯一非开源例外（`ble.ts`、`export-ble.test.ts` 及输出沿用 pindouban 个人免费 + 商用授权，不适用 MIT）；项目并非“整库单一 MIT”；帮助文案已与实际能力逐项核对（e2e 覆盖）；无隐私政策页面（本地工具可简版说明） |"),
("Noto Serif SC\nCopyright: Google LLC / Adobe (see font metadata and THIRD_PARTY_NOTICES.md;\nGoogle Fonts metadata lists \"(c) 2017-2024 Adobe\", THIRD_PARTY_NOTICES.md lists\n\"© 2012 Google LLC / Adobe\" — verify the exact copyright string in the bundled font).\nLicensed under the SIL Open Font License, Version 1.1.\nLicense: https://openfontlicense.org / https://scripts.sil.org/OFL\nThis Font Software is licensed under the SIL Open Font License, Version 1.1.",
 "Noto Serif SC\nCopyright 2012 Google Inc. All Rights Reserved.\n(取自官方 OFL 文本 licenses/OFL-NotoSerifSC.txt；源文件为 Noto Serif SC 700 子集)\nLicensed under the SIL Open Font License, Version 1.1.\nLicense: https://openfontlicense.org / https://scripts.sil.org/OFL\nThis Font Software is licensed under the SIL Open Font License, Version 1.1."),
("- 软件自身的许可：`THIRD_PARTY_NOTICES.md` 已明确“本项目自身的源代码与文档未声明开源许可，默认保留所有权利”；`README.md` 已存在。建议交付前补 `LICENSE`/使用条款，明确代码、文档与数据的授权范围；当前“数据来源与许可”弹窗与 `THIRD_PARTY_NOTICES.md` 已覆盖主要数据来源，但许可原文（MIT/CC BY/OFL 全文）应随仓库/发布包提供。",
 "- 软件自身的许可：发布前已补齐 `LICENSE`（MIT，© 2026 ttxl314，含范围/例外）、`LICENSING.md`（逐文件地图）、`THIRD_PARTY_NOTICES.md` 与 `licenses/`；原创代码/测试/脚本/文档 MIT，第三方数据/字体/依赖沿用原许可，`ble.ts`/`export-ble.test.ts` 及 BLE 输出沿用 pindouban 非开源许可（不适用 MIT）。未使用非商业限制覆盖第三方许可；再分发 `dist/`/`交付/` 需附带上述许可文件。"),
("1. `THIRD_PARTY_NOTICES.md` 已建立（MIT/CC BY/pindouban/字体/示例图/依赖/合规提示）；建议补齐/核对：MIT 与 OFL 全文（或稳定链接）、版权字符串（尤其 Noto 字体年份）、`LICENSE`（软件自身）、以及发布包内的许可文本；AGPL/Apache 仅作参考未复制代码的说明已有。\n2. 在“数据来源与许可”弹窗中提供可展开的完整许可文本（当前 `attribution.ts` 已有摘要与署名，建议补全文/链接）。",
 "1. 许可文件已补齐：`LICENSE`、`LICENSING.md`、`THIRD_PARTY_NOTICES.md`、`licenses/`（HansBug MIT、maxcleme MIT、craft CC BY 4.0、CC-BY-4.0、OFL、pindouban/`LicenseRef-Pindouban-1.3.0`、`licenses/npm/`）；Noto 版权行已按官方 OFL 统一为 Copyright 2012 Google Inc.；AGPL/Apache 仅作参考未复制代码的说明保留。\n2. 应用内“数据来源与许可”弹窗已含数据署名、示例图许可、BLE 提示与项目许可摘要；完整文本随仓库/交付包附 `licenses/`（应用内量级不适合塞入全部依赖全文）。"),
("6. **字体合规**：`THIRD_PARTY_NOTICES.md` 已声明 Noto Serif SC 的来源/许可/子集；建议随仓库与发布包附 OFL 1.1 全文与准确版权行（当前 `src/assets/fonts/` 只有 woff2；THIRD_PARTY 记 © 2012 Google LLC / Adobe，Google Fonts 元数据记 © 2017–2024 Adobe，需以字体元数据/官方为准）；子集化需确认 OFL 对修改版/保留字体名的要求。",
 "6. **字体合规**：`THIRD_PARTY_NOTICES.md`、`src/assets/fonts/README.md` 与 `licenses/OFL-NotoSerifSC.txt` 已声明 Noto Serif SC 的来源/许可/子集与版权行（Copyright 2012 Google Inc.）；官方 OFL 未列出保留字体名，子集化按 OFL 1.1 保留版权与许可文本。"),
("- [ ] `THIRD_PARTY_NOTICES.md`、软件 `LICENSE`/使用条款、MIT/CC BY/OFL 许可原文齐备；版权字符串（Noto 年份）核对；示例图/依赖来源注明；商标声明；无“官方/精准测色”表述。",
 "- [x] `LICENSE`、`LICENSING.md`、`THIRD_PARTY_NOTICES.md` 与 `licenses/`（MIT/CC BY/OFL/pindouban/npm 依赖）齐备；版权字符串（Noto 年份）已核对；示例图/依赖来源注明；商标声明；无“官方/精准测色”表述；BLE 例外已单列（`LicenseRef-Pindouban-1.3.0`，不适用 MIT）。"),
]
for a,b in reps:
    if a not in s:
        print('NOT FOUND:', a[:90].replace('\n',' / '))
    s=s.replace(a,b)
p.write_text(s,encoding='utf-8')
print('done')
