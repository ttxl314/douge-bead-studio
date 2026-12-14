# SPDX-License-Identifier: MIT
import fitz
for name in ['sunset-52','earth-104','cat-multi2x2']:
    doc=fitz.open(f'_research/e2e-out/{name}.pdf')
    print(name, 'pages', doc.page_count)
    for i,page in enumerate(doc):
        pix=page.get_pixmap(dpi=100)
        pix.save(f'_research/e2e-out/{name}-p{i+1}.png')
    doc.close()
