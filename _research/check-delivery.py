# SPDX-License-Identifier: MIT
import fitz, zipfile, json, os
base='交付/示例导出'
for f in ['橘猫头像-打印包.pdf','橘猫头像-分色施工图-打印包.pdf','落日山海-打印包.pdf']:
    d=fitz.open(os.path.join(base,f)); print(f, 'pages', d.page_count, 'size', [round(x,1) for x in d[0].rect[2:]], 'MB', round(os.path.getsize(os.path.join(base,f))/1048576,2))
    d.close()
for f in ['橘猫头像-硬件包.zip','蓝色弹珠-104板-硬件包.zip']:
    z=zipfile.ZipFile(os.path.join(base,f)); print(f, 'files', z.namelist()); print(' manifest head:', z.read('manifest.txt').decode('utf-8').splitlines()[:3])
    hw=json.loads(z.read('pattern.json')); print(' json:', hw['schema'], 'pattern', hw['pattern']['width'], 'x', hw['pattern']['height'], 'coords', len(hw['coords']))
    z.close()
