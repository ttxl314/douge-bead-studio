# `_research/` 资料许可说明

本目录是调研与构建过程资料，**不是运行时依赖**。公开仓库默认不提交大文件与第三方仓库副本（见 `.gitignore`）；如保留或再分发，请按下表保留原许可与署名。

| 路径 | 内容 | 许可 / 来源 | 备注 |
| --- | --- | --- | --- |
| `palettes/` | 原始色卡数据与 `README.md` | HansBug/pindou-color-data **MIT**；MakeBead craft-color-codes **CC BY 4.0**；maxcleme/beadcolors **MIT**；其它见其 README | 保留各自 LICENSE 与署名；应用数据由 `scripts/build-data.mjs` 生成 |
| `craft-color-codes/` | MakeBead 仓库副本 | 代码 **MIT**；`data/` **CC BY 4.0**；Perler/Hama/Artkal S/Nabbi 数值 **MIT**（maxcleme） | 保留其 `LICENSE`、`LICENSE-DATA.md`、`SOURCES.md` |
| `craft-color-codes-1.1.0.tgz` | 上游打包 | 同上 | 原始归档；默认不入库 |
| `fonts/` | Noto Serif SC 原始 TTF | **OFL 1.1**，Copyright 2012 Google Inc. | 大文件默认不入库；保留 OFL 全文 |
| `pindouban-LICENSE.md`、`pindouban-*`、`pindou-LICENSE`、`pindou-manifest.json` | pindouban 协议资料/清单 | **Smart Pixel Board Open SDK License**（个人免费 + 商用授权，**非开源**） | 不得按 MIT 再许可；商用需授权；保留声明 |
| `research-notes.md`、`bitbead-build-crosswalk.mjs`、`*.mjs` 脚本 | 本项目调研笔记/分析/脚本 | **MIT**（© 2026 ttxl314），引用的第三方文字/数据归原作者 | 引用保留来源链接；不复制竞品代码 |
| `shots/`、`mobile-shots/`、`e2e-out/`、`formats/` | 本项目截图、测试图、导出产物 | 本项目 **MIT**；含色卡/字体的按上游许可 | 大文件默认不入库；导出产物含第三方数据 |
| `test-upload.png`、`test-project.douge.json`、`test-palette.csv` 等 | 本项目测试夹具 | **MIT** | 测试产物；默认不入库 |

说明：

- `调研报告.md` 是本项目原创整理（MIT），其中引用的第三方页面/数据归原作者，已尽量给出来源链接；pindouban 相关描述与引用按其原许可使用，不改变其许可。
- `_research/` 中没有任何竞品商店截图/Logo 作为再分发素材；竞品信息为公开页面的事实性整理与链接引用。
- 若把 `_research/` 的原始数据/克隆纳入公开仓库，请保留对应的 `LICENSE` 文件与署名；不确定可否再分发的资料请保持不公开。
