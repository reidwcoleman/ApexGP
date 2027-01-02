"""Joins the 16 room renders into public/biscayne/facade/rooms.webp (4 x 4, 512 each; read left to right, top to bottom)"""
from PIL import Image
s = Image.new('RGB', (2048, 2048))
for i in range(16): s.paste(Image.open(f'assets-src/biscayne/buildings/rooms/r{i}.png').convert('RGB').resize((512, 512), Image.LANCZOS), (i % 4 * 512, i // 4 * 512))
s.save('public/biscayne/facade/rooms.webp', quality=92, method=6)
s.resize((1400, 1400)).save('/private/tmp/claude-501/s/943250492077/scratchpad/rooms.jpg')
