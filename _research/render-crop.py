# SPDX-License-Identifier: MIT
import fitz
doc=fitz.open('_research/e2e-out/cat-default.pdf')
page=doc[1]
pix=page.get_pixmap(dpi=300, clip=fitz.Rect(40,60,360,420))
pix.save('_research/e2e-out/p2-crop.png')
print(pix.width,pix.height)
