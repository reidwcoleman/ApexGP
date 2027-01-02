"""Last step before shipping: packs the finished map files once more with zopfli (same format, about 5% smaller).  Slow, so only for the end."""
from base import *
import glob, gzip, zopfli.gzip as zg, multiprocessing as mp
def one(f):
    a = os.path.getsize(f); d = gzip.decompress(open(f, 'rb').read()); b = zg.compress(d, numiterations=6)
    if len(b) < a: open(f + '.tmp', 'wb').write(b); os.replace(f + '.tmp', f)
    return a, min(a, len(b))
if __name__ == '__main__':
    with mp.Pool(4) as p: r = np.array(p.map(one, glob.glob(OUT + '*.binz')))
    print('MB', (r.sum(0) / 1e6).round(2)); print('all but the aerial photograph: %.2f MB' % (sum(os.path.getsize(f) for f in glob.glob(OUT + '*') if 'aer' not in os.path.basename(f)) / 1e6))
