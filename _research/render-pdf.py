# SPDX-License-Identifier: MIT
import fitz, os
for name in ['cat-default','cat-steps']:
    doc = fitz.open(f'_research/e2e-out/{name}.pdf')
    print(name, 'pages', doc.page_count, 'size', doc[0].rect, 'meta', doc.metadata.get('title'))
    for i, page in enumerate(doc):
        pix = page.get_pixmap(dpi=110)
        pix.save(f'_research/e2e-out/{name}-p{i+1}.png')
    doc.close()
