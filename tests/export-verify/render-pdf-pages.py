# SPDX-License-Identifier: MIT
import pymupdf, os, sys
out = os.path.join(os.path.dirname(__file__), "out")
jobs = [
    ("01-fit29-default.pdf", [0, 1, 2]),
    ("02-fit29-colorsteps-fit.pdf", [0, 1, 3, 4]),
    ("03-multi2-boardpaging.pdf", [0, 1]),
    ("04-104-fallback-a4.pdf", [0, 1]),
    ("05-49x69-landscape.pdf", [0, 1]),
    ("06-80-a3-area.pdf", [0, 1]),
    ("07-free40-boardpaging.pdf", [0, 1]),
]
for name, pages in jobs:
    doc = pymupdf.open(os.path.join(out, name))
    tag = name.split("-")[0]
    for i in pages:
        doc[i].get_pixmap(dpi=105).save(os.path.join(out, f"pg-{tag}-{i+1}.png"))
    print(name, "pages=", doc.page_count)
