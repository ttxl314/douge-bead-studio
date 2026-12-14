# SPDX-License-Identifier: MIT
from pathlib import Path
p=Path('src/lib/export/pdf-plan.ts')
s=p.read_text(encoding='utf-8')
old="""  const xStart = Math.max(0, Math.min(pl.offsetX, wsW - pl.patternWidth));
  const yStart = Math.max(0, Math.min(pl.offsetY, wsH - pl.patternHeight));
  const spanW = Math.min(pl.patternWidth, wsW - Math.max(0, xStart));
  const spanH = Math.min(pl.patternHeight, wsH - Math.max(0, yStart));
  const nCols = Math.max(1, Math.ceil(spanW / colsPerPage));
  const nRows = Math.max(1, Math.ceil(spanH / rowsPerPage));
"""
new="""  let xStart = Math.max(0, Math.min(pl.offsetX, wsW - pl.patternWidth));
  let yStart = Math.max(0, Math.min(pl.offsetY, wsH - pl.patternHeight));
  let spanW = Math.min(pl.patternWidth, wsW - xStart);
  let spanH = Math.min(pl.patternHeight, wsH - yStart);
  // 若整块工作区（含板内留边/空钉位）本身能放进一页，则保留整板上下文（不产生裁切边）；
  // 否则只覆盖图案实际范围，避免把空白边距印成整页空白。
  const workspaceFitsOnePage =
    wsW <= colsPerPage && wsH <= rowsPerPage && spanW <= colsPerPage && spanH <= rowsPerPage;
  if (workspaceFitsOnePage) {
    xStart = 0;
    yStart = 0;
    spanW = wsW;
    spanH = wsH;
  }
  const nCols = Math.max(1, Math.ceil(spanW / colsPerPage));
  const nRows = Math.max(1, Math.ceil(spanH / rowsPerPage));
"""
assert old in s
s=s.replace(old,new)
old2="  const single = pages.length === 1 && spanW <= colsPerPage && spanH <= rowsPerPage;"
new2="  const single = pages.length === 1 && workspaceFitsOnePage;"
assert old2 in s
s=s.replace(old2,new2)
p.write_text(s,encoding='utf-8')
print('patched')
