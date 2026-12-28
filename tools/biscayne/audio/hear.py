"""What an engine sounds like, in numbers.  assets-src/biscayne/venv/bin/python tools/biscayne/audio/hear.py <dir with engine_*.wav from engine.mjs>
Levels per octave (dB against the loudest), brightness (centre of the spectrum), harsh = share above 4 kHz (a buzz saw has > 12 %), half orders = what lies between the firing tones
(an organ pipe has none, a real engine 10 to 50 %), change = how much one turn differs from the next, clipped samples."""
import sys, wave, numpy as np
for n in ['v12', 'v8tt', 'v8', 'mule']:
    w = wave.open(f'{sys.argv[1]}/engine_{n}.wav'); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, 2).mean(1) / 32768; cyl = 12 if n == 'v12' else 8
    print(n, 'clipped', int((np.abs(x) > .995).sum()), 'peak %.2f' % np.abs(x).max())
    for what, a, z, rpm in [('idle', .3, 1.4, 640 if n == 'mule' else 900), ('low', 1.6, 1.9, None), ('pull', 5.2, 6.0, None), ('red', 8.0, 8.45, None), ('lift', 8.7, 10.2, None), ('cruise', 11, 12.9, 2100 if n == 'mule' else 3000)]:
        s = x[int(a * sr):int(z * sr)] * np.hanning(int(z * sr) - int(a * sr)); F = np.abs(np.fft.rfft(s)) ** 2; f = np.fft.rfftfreq(len(s), 1 / sr); T = F.sum()
        o = [10 * np.log10(F[(f >= 40 * 2 ** k) & (f < 80 * 2 ** k)].sum() / T + 1e-9) for k in range(9)]; m = f'{what:7} 40Hz.. ' + ' '.join(f'{v:4.0f}' for v in o) + f' centre {int((f * F).sum() / T):5} Hz harsh {F[f > 4000].sum() / T * 100:4.1f}% rms {np.sqrt((x[int(a * sr):int(z * sr)] ** 2).mean()):.3f}'
        if rpm: base = rpm / 120; k = f / base; near = np.abs(k - np.round(k / (cyl)) * cyl) < .3; order = np.abs(k - np.round(k)) < .3; band = (f > 60) & (f < 3000); m += f' between the firing tones {F[band & order & ~near].sum() / F[band].sum() * 100:.0f}%, noise {F[band & ~order].sum() / F[band].sum() * 100:.0f}%'
        print('  ' + m)
