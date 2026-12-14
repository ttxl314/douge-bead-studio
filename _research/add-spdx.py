# SPDX-License-Identifier: MIT
from pathlib import Path
root=Path('.')
skip = {
 'src/data/palettes.ts','src/data/boards.ts','src/data/attribution.ts',
 'src/lib/export/ble.ts','tests/export-ble.test.ts',
 'scripts/build-data.mjs','scripts/collect-licenses.mjs',
}
ble_files = {'src/lib/export/ble.ts','tests/export-ble.test.ts'}
paths=[]
for base in ['src','tests','scripts']:
    for p in (root/base).rglob('*'):
        if not p.is_file(): continue
        rel=p.as_posix()
        if '/out/' in rel or rel.startswith('tests/export-verify/out/'): continue
        if p.suffix in {'.ts','.tsx','.css','.mjs','.cjs','.py'}:
            paths.append(p)
# top-level research scripts (own code only)
for p in (root/'_research').iterdir():
    if p.is_file() and p.suffix in {'.mjs','.cjs','.py'}:
        paths.append(p)
paths.append(root/'vite.config.ts')
paths.append(root/'index.html')
done=0; skipped=[]
for p in sorted(set(paths), key=lambda x: x.as_posix()):
    rel=p.relative_to(root).as_posix()
    if rel in skip:
        skipped.append(rel); continue
    text=p.read_text(encoding='utf-8')
    if 'SPDX-License-Identifier' in text[:300]:
        skipped.append(rel); continue
    suffix=p.suffix
    if suffix=='.css':
        prefix='/* SPDX-License-Identifier: MIT */\n'
    elif suffix=='.html':
        if '<!doctype html>' in text.lower():
            idx=text.lower().index('<!doctype html>')+len('<!doctype html>')
            text=text[:idx]+'\n<!-- SPDX-License-Identifier: MIT -->'+text[idx:]
        else:
            text='<!-- SPDX-License-Identifier: MIT -->\n'+text
        p.write_text(text,encoding='utf-8'); done+=1; continue
    elif suffix=='.py':
        lines=text.splitlines(keepends=True)
        if lines and lines[0].startswith('#!'):
            text=lines[0]+'# SPDX-License-Identifier: MIT\n'+''.join(lines[1:])
        else:
            text='# SPDX-License-Identifier: MIT\n'+text
    elif suffix in {'.mjs','.cjs'}:
        lines=text.splitlines(keepends=True)
        if lines and lines[0].startswith('#!'):
            text=lines[0]+'// SPDX-License-Identifier: MIT\n'+''.join(lines[1:])
        else:
            text='// SPDX-License-Identifier: MIT\n'+text
    else:
        text='// SPDX-License-Identifier: MIT\n'+text
    p.write_text(text,encoding='utf-8'); done+=1
# BLE exceptions: prepend and enrich header
for rel in ['src/lib/export/ble.ts','tests/export-ble.test.ts']:
    p=root/rel
    text=p.read_text(encoding='utf-8')
    if 'SPDX-License-Identifier' not in text[:400]:
        if rel.startswith('src/'):
            text = '// SPDX-License-Identifier: LicenseRef-Pindouban-1.3.0\n' + text
        else:
            text = '// SPDX-License-Identifier: LicenseRef-Pindouban-1.3.0\n' + text
        p.write_text(text,encoding='utf-8'); done+=1
print('added', done, 'skipped', len(skipped))
print('skipped:', ', '.join(skipped[:20]))
