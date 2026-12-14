# SPDX-License-Identifier: MIT
from pathlib import Path
p=Path('src/lib/export/README.md'); s=p.read_text(encoding='utf-8')
s=s.replace('全项目 `npx vitest run` 为 10 文件 / 219 项通过', '全项目 `npx vitest run` 为 11 文件 / 219 项通过')
s=s.replace('`ExportModalStub.tsx` 仍保留，由 Lead 切换 import', '`ExportModalStub.tsx` 已由 Lead 删除，App 已使用真实 `ExportModal`')
s=s.replace('`ExportModalStub.tsx` 可保留或删除', '`ExportModalStub.tsx` 已删除')
s=s.replace('- [ ] 需要复跑验证：`npx vitest run export-`（103 项）；`node tests/export-verify/app-smoke.mjs`（7 项）；`node tests/export-verify/modal-run.mjs`（77 项）；`node tests/export-verify/run.mjs`（23 输出，约', '- [x] 已复跑验证：`npx vitest run export-`（103 项）；`node tests/export-verify/app-smoke.mjs`（7 项）；`node tests/export-verify/modal-run.mjs`（77 项）；`node tests/export-verify/run.mjs`（23 输出，约')
p.write_text(s,encoding='utf-8')
print('done')
