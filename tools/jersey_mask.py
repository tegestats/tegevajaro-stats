"""シャツのイラストの「形」（中を塗るための型）を作る。スタメン予想でシャツをポジションの色で塗るのに使う。
背番号入りのイラスト（public/chars/numbers/1.png）の線の外側を塗りつぶして、残りをシャツの形とする（切り抜き・余白は背番号入りと同じ）
使い方：python3 tools/jersey_mask.py  → public/chars/jersey-mask.png・jersey-mask-s.png（白いシャツの形・まわりは透明）
"""
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def mask(src_path, out_path):
    src = Image.open(src_path).convert('RGBA')
    a = src.getchannel('A').point(lambda v: 255 if v > 60 else 0)       # 線
    im = a.convert('L')
    ImageDraw.floodfill(im, (0, 0), 128)                                # 線の外側
    m = im.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.GaussianBlur(0.6))
    out = Image.new('RGBA', im.size, (255, 255, 255, 0)); out.putalpha(m)
    out.save(out_path, optimize=True)

# 大きい絵（画像用）と小さい絵（ページの表示用 numbers-s）の2つ
mask(os.path.join(ROOT, 'public/chars/numbers/1.png'), os.path.join(ROOT, 'public/chars/jersey-mask.png'))
mask(os.path.join(ROOT, 'public/chars/numbers-s/1.png'), os.path.join(ROOT, 'public/chars/jersey-mask-s.png'))
print('ok')
