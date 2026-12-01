"""Far Afield: contact sheets of the candidate panoramas, to spot the bad ones (indoors, black,
blurred, a car bonnet filling the frame). Only the ones marked new by the last curate.mjs run (or --all). Downloads 500 px thumbs into a cache dir, then writes
sheets of 30 numbered tiles; the number is the index into candidates.json.
    python3 tools/farafield/review.py <cache_dir> <out_dir>
Also prints indices whose thumbs look dark or flat as a first cut."""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageStat

here = os.path.dirname(os.path.abspath(__file__))
cache, out = sys.argv[1], sys.argv[2]
os.makedirs(cache, exist_ok=True); os.makedirs(out, exist_ok=True)
cands = json.load(open(os.path.join(here, 'candidates.json')))

def get(i):
    c = cands[i]
    p = os.path.join(cache, f"{c['pageid']}.jpg")
    if not os.path.exists(p) or os.path.getsize(p) < 2000:
        u = c['url'].replace('/3840px-', '/500px-')
        subprocess.run(['curl', '-s', '-L', '-A', 'FarAfieldCurator/1.0', '-o', p, u])
    return p

# only the ones a rerun of curate.mjs added (marked new), unless --all
idx = [i for i in range(len(cands)) if '--all' in sys.argv or cands[i].get('new')] or list(range(len(cands)))
with ThreadPoolExecutor(4) as ex:
    paths = dict(zip(idx, ex.map(get, idx)))

flagged = []
W, H, COLS, PER = 500, 250, 5, 30
for s in range(0, len(idx), PER):
    page = idx[s:s + PER]
    sheet = Image.new('RGB', (W * COLS, H * ((len(page) + COLS - 1) // COLS)), (30, 30, 30))
    d = ImageDraw.Draw(sheet)
    for k, i in enumerate(page):
        x, y = (k % COLS) * W, (k // COLS) * H
        try:
            im = Image.open(paths[i]).convert('RGB').resize((W, H))
            st = ImageStat.Stat(im.convert('L'))
            if st.mean[0] < 45 or st.stddev[0] < 18: flagged.append(i)
            sheet.paste(im, (x, y))
        except Exception:
            flagged.append(i)
        d.rectangle([x, y, x + 64, y + 26], fill=(0, 0, 0))
        d.text((x + 6, y + 6), str(i), fill=(255, 255, 0))
        d.text((x + 70, y + 6), cands[i]['country'][:22], fill=(255, 255, 255))
    sheet.save(os.path.join(out, f'sheet_{s // PER:02d}.jpg'), quality=80)
print('reviewed', len(idx), 'sheets', (len(idx) + PER - 1) // PER, 'auto-flagged', flagged)
