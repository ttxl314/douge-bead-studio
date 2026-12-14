# 开源发布与脱敏清单（Publishing & Sanitization）

> 目标：把仓库推到公开 GitHub 前，不泄露真实姓名、个人邮箱、机器名、本机路径、密钥或系统垃圾文件；版权人统一使用 GitHub 账号 **ttxl314**。

---

## 1. 发布前必做

```bash
# 1) 本地脱敏词表（已 gitignore，不会被提交）
#    每行一个词；把你不想公开的真实姓名、私人邮箱、电脑名等写进去
#    （也可以临时用环境变量 PUBLISH_DENYLIST="词A,词B"）
notepad .publish-denylist

# 2) 跑脱敏检查
npm run check:publish

# 3) 跑功能回归
npm test
npm run e2e

# 4) 生成最新交付与 zip（本地文件，交付.zip 已 gitignore）
node _research/make-delivery.mjs
```

检查脚本会扫描可发布文件，发现以下问题会失败（退出码 1）：

- 版权人与 GitHub handle 不一致（`LICENSE` / `package.json author` 应为 `ttxl314`）；
- 个人用户目录路径（Windows / macOS / Linux 用户配置目录、应用数据目录）、以 `DESKTOP-` 或 `LAPTOP-` 开头的机器名、非 `Program Files` 的 Windows 绝对路径；
- 邮箱地址（第三方许可与原始数据除外）、常见令牌/私钥特征；
- `Thumbs.db`、`desktop.ini`、`.DS_Store`、`.env*`、`.npmrc`、`*.pem`、`*.key`、`*.log` 等系统/敏感文件；
- 本地脱敏词（`.publish-denylist` 或 `PUBLISH_DENYLIST`）命中；
- `.gitignore` 缺少关键排除项（只给提示，不失败）。

> 脚本不扫描 `node_modules/`、`dist/`、测试输出、`_research` 的原始克隆/截图/导出产物与 `licenses/npm/`（后者含上游作者邮箱，属正常署名）。

---

## 2. Git 身份与提交脱敏

本机全局 git 配置可能包含真实邮箱。**不要把它带进提交历史**；请在仓库内单独设置 GitHub noreply 身份：

```bash
git init
git config user.name "ttxl314"
git config user.email "ttxl314@users.noreply.github.com"
git add .
git status            # 逐项检查，确认没有 .env/本机配置/输出目录/大文件
git commit -m "Initial public release"
```

- `git log -1 --format='%an <%ae>'` 应只显示 `ttxl314 <ttxl314@users.noreply.github.com>`。
- **不要提交**本机 git 凭据、SSH 私钥、代理配置、`.npmrc`、浏览器配置、任何 token。
- 如果之前已有提交含真实邮箱，需要改写历史（如 `git filter-repo`）后再推送。

---

## 3. 仓库里应当有什么 / 不应当有什么

**应当保留**

- 源码：`src/`、`tests/`、`scripts/`、`index.html`、`vite.config.ts`、`package.json`、`package-lock.json`；
- 许可与说明：`LICENSE`、`LICENSING.md`、`THIRD_PARTY_NOTICES.md`、`README.md`、`PUBLISHING.md`、`使用说明.md`、`调研报告.md`、`licenses/`；
- 构建数据：`src/data/`（生成数据保留上游许可与 SPDX）；
- 示例图/字体/截图：`src/assets/`、`screenshots/`（截图均为无头浏览器生成，不含浏览器界面、书签、本机路径）；
- `交付/`（可复现的交付物）；如希望仓库更轻，可改为 GitHub Releases 发布，但 README 链接需同步。

**不应入库（`.gitignore` 已覆盖大部分）**

- `node_modules/`、`dist/`、`tsconfig.tsbuildinfo`、`交付.zip`；
- `tests/e2e/out/`、`tests/export-verify/out/`、`_research/e2e-out/`、`_research/shots/`、`_research/mobile-shots/`、`_research/formats/`；
- `_research/craft-color-codes/`（上游克隆）、`_research/fonts/*.ttf`、`_research/*.tgz`；
- `.publish-denylist`、`.env*`、`.npmrc`、`.vscode/`、`.idea/`、`__pycache__/`、`*.log`、`*.pem`、`*.key`；
- Windows `Thumbs.db` / `desktop.ini`、macOS `.DS_Store`、Office `~$*`。

---

## 4. 本仓库的具体脱敏点

- **版权人**：`ttxl314`（2026）；出现在 `LICENSE`、`LICENSING.md`、生成数据头、应用内“数据来源与许可”等。没有写入真实姓名、私人邮箱或机器名。
- **应用与截图**：无头浏览器截图；PDF/PNG 为程序生成，没有作者、路径或本机相关元数据；`交付/手机访问说明` 只使用示例 IP `192.168.1.23`（不是本机 IP）。
- **测试脚本中的浏览器路径**：`tests/**` 与 `_research/make-delivery.mjs` 含 `C:/Program Files/...` 的 Chrome/Edge 默认路径（通用安装路径，不含用户名）；脱敏检查允许 `Program Files`。非 Windows 环境可改脚本或用 `CHROME_PATH` 覆盖。
- **调研资料**：`_research/` 是过程资料；原始第三方克隆/截图已 gitignore。`_research/LICENSES.md` 说明许可；如果要把 `_research` 一起公开，先确认没有本机路径、cookie、浏览记录或其他私人内容。
- **交付 zip**：`交付.zip` 由最新 `交付/` 生成；已 gitignore，建议走 GitHub Releases 而不是提交二进制。
- **.publish-denylist**：只放本机；不要把真实姓名/邮箱写进仓库文件或提交信息。

---

## 5. 发布后建议

- 公开仓库的 README 已指向 `LICENSING.md` 与 `THIRD_PARTY_NOTICES.md`；Release 附件中包含 `交付` 的 zip 时，请同时附带 `LICENSE`、`LICENSING.md`、`THIRD_PARTY_NOTICES.md`、`licenses/`。
- 不要把整包描述为“全部 MIT”或“全部开源”：原创代码 MIT；第三方保留原许可；BLE 为非开源例外（pindouban 个人免费 + 商用授权）。
- 任何时候修改依赖，运行 `npm run licenses:collect` 更新 `licenses/npm/`；任何时候改数据/版权行，运行 `npm run data:build` 并确认 SPDX 仍在。
- 如果未来拿到了 pindouban 授权或替换了协议，再同步改 `LICENSE`、`LICENSING.md`、`THIRD_PARTY_NOTICES.md`、`ble.ts` 的 SPDX 头与 BLE 文案。

---

*本清单是工程脱敏与发布流程建议，不构成法律意见；商用/大规模发行前请做专业合规复核。*
