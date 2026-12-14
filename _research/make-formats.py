# SPDX-License-Identifier: MIT
from PIL import Image, ImageDraw
import os
out='_research/formats'; os.makedirs(out, exist_ok=True)
base=Image.new('RGB',(240,160),(245,235,220)); d=ImageDraw.Draw(base); d.rectangle((60,30,180,130), fill=(220,90,60)); d.ellipse((100,50,140,90), fill=(47,122,104))
base.save(f'{out}/test.jpg', quality=90)
base.save(f'{out}/test.webp', quality=90)
base.save(f'{out}/test.bmp')
base.save(f'{out}/test.gif')
rgba=base.convert('RGBA'); rgba.putpixel((0,0),(0,0,0,0)); rgba.save(f'{out}/test-alpha.png')
open(f'{out}/test.svg','w',encoding='utf-8').write('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><rect width="240" height="160" fill="#f5ebdc"/><circle cx="120" cy="80" r="55" fill="#dc5a3c"/><rect x="95" y="60" width="50" height="40" fill="#2f7a68"/></svg>')
open(f'{out}/fake.heic','wb').write(b'not-a-real-heic')
print(os.listdir(out))
