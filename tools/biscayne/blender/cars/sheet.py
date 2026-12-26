"""contact sheet: sheet.py out.jpg cols dir name1 name2 ... (each name = dir/name_0..3.jpg in one row)"""
import sys
from PIL import Image, ImageDraw
out, cols, d, names = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4:]; W, H = 400, 250; import os
S = Image.new('RGB', (W * 4 * cols, H * ((len(names) + cols - 1) // cols)))
for i, n in enumerate(names):
    for j in range(4):
        f = f'{d}/{n}_{j}.jpg'
        if os.path.exists(f): S.paste(Image.open(f).resize((W, H)), ((i % cols * 4 + j) * W, i // cols * H))
    ImageDraw.Draw(S).text((i % cols * 4 * W + 6, i // cols * H + 6), n, fill=(255, 0, 0))
S.save(out, quality=85)
