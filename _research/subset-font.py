# SPDX-License-Identifier: MIT
import glob, os
from fontTools.subset import main as subset_main
files = []
for pat in ['src/**/*.tsx','src/**/*.ts','src/**/*.css','index.html']:
    files += glob.glob(pat, recursive=True)
chars = set(''' !"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~''')
chars |= set('×·→←…—–“”‘’《》「」【】、。，；：？！（）％±≤≥⇄●○★☆✓✕')
for f in files:
    with open(f, encoding='utf-8') as fh:
        chars |= set(fh.read())
chars = {c for c in chars if ord(c) >= 32 and c not in '\ufeff'}
text = ''.join(sorted(chars))
os.makedirs('src/assets/fonts', exist_ok=True)
with open('_research/fonts/glyphs.txt', 'w', encoding='utf-8') as fh:
    fh.write(text)
print('unique chars:', len(chars))
subset_main([
    '_research/fonts/NotoSerifSC-700.ttf',
    '--text-file=_research/fonts/glyphs.txt',
    '--flavor=woff2',
    '--output-file=src/assets/fonts/noto-serif-sc-700.woff2',
    '--layout-features=*',
    '--no-hinting',
    '--desubroutinize',
])
print('woff2 size:', os.path.getsize('src/assets/fonts/noto-serif-sc-700.woff2'))
