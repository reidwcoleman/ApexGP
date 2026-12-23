"""How loud, how bright, does it clip, can each sound be heard over the crowd, and a picture of it: python3 tools/hardcount/listen.py rec.wav [out.png]"""
import sys,wave,json,numpy as np; f=sys.argv[1]; w=wave.open(f); r=w.getframerate(); x=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2)/32768; m=x.mean(1); E=json.load(open(f+'.json')); db=lambda v:20*np.log10(max(v,1e-6)); rms=lambda a:float(np.sqrt((a**2).mean())) if len(a) else 0
n=r//10; L=[db(rms(m[i:i+n])) for i in range(0,len(m)-n,n)]; print(f'{len(m)/r:.0f} s, peak {db(abs(x).max()):.1f} dB, clipped samples {int((abs(x)>.999).sum())}, loudness: quiet {np.percentile(L,10):.1f}, usual {np.percentile(L,50):.1f}, loud {np.percentile(L,97):.1f} dB')
S=np.abs(np.fft.rfft(m[:len(m)//4096*4096].reshape(-1,4096)*np.hanning(4096)))**2; fr=np.fft.rfftfreq(4096,1/r); t=S.mean(0); print('share of the sound by pitch: '+', '.join(f'{a}-{b} Hz {100*t[(fr>=a)&(fr<b)].sum()/t.sum():.0f}%' for a,b in((0,120),(120,400),(400,1200),(1200,4000),(4000,20000))))
K={}
for e in E:
    i=int(e[0]*r); a=m[max(0,i-int(.3*r)):max(0,i-int(.05*r))]; b=m[i:i+int(.18*r)]; pk=lambda v:rms(np.sort(np.abs(v))[-r//100:])
    if len(a)>999 and len(b)>999: K.setdefault(e[1] if e[1]!='hit' else ('big ' if e[2]>5 else 'light ')+str(e[3] if len(e)>3 else ''),[]).append(db(pk(b))-db(pk(a)))
for k,v in K.items(): print(f'  {k:12} {len(v):3} times, stands {np.median(v):+.1f} dB over what was playing')
if len(sys.argv)>2:
    from PIL import Image; q=10*np.log10(S[:, :700].T[::-1]+1e-7); q=np.clip((q-q.max()+75)/75,0,1); im=Image.fromarray((q*255).astype('uint8')).resize((1600,500)); im.save(sys.argv[2])
