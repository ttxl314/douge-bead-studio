# SPDX-License-Identifier: MIT
from PIL import Image
import numpy as np
im = np.array(Image.open('_research/e2e-out/cat-default-p1.png').convert('RGB')).astype(int)
g = im.mean(axis=2)
for y in range(1180, 1275):
    nz = np.where(g[y] < 200)[0]
    if len(nz) > 100:
        # find longest contiguous-ish run
        print(y, 'count', len(nz), 'min', nz.min(), 'max', nz.max(), 'span', nz.max()-nz.min()+1)
