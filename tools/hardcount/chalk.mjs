// A play from above: node tools/hardcount/chalk.mjs out.png play call [seed] [step seconds]   (dots: offence red, defence blue, bars are speed, green ring: being blocked, black ring: down)
import fs from 'node:fs'; import zlib from 'node:zlib'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const D = new URL('../../', import.meta.url).pathname, R = createRequire(D + 'package.json')('@dimforge/rapier3d-compat'); await R.init();
const { Motion, Anim } = await import(D + 'src/hardcount/motion.ts'), { moves } = await import(D + 'src/hardcount/moves.ts'), { Sim } = await import(D + 'src/hardcount/sim.ts'), { Match } = await import(D + 'src/hardcount/match.ts'), { CLUBS } = await import(D + 'src/hardcount/teams.ts'), { PLAYS, CALLS } = await import(D + 'src/hardcount/plays.ts'); Anim.every = 0.3;
const b = zlib.gunzipSync(fs.readFileSync(D + 'public/hardcount/motion.binz')), mo = moves(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), true), [, , out, play, call, seed = 1, gap = 0.6] = process.argv;
const m = new Match(new Sim(R, mo), [CLUBS[1], CLUBS[4]], { user: -1, qlen: 9999, skill: 0.6, seed: +seed }); m.kind = 'scrimmage'; m.poss = 0; m.los = -20 * m.d; m.bx = 0; m.line = m.los + 9.144 * m.d; m.phase = 'huddle'; m.ready(PLAYS.find((p) => p.id === play), CALLS.find((c) => c.id === call), 1);
const F = []; let next = 0; while (m.phase !== 'dead' && m.lt < 12) { m.step(1 / 60); if (m.phase === 'live' && m.lt >= next && F.length < 10) { F.push({ t: m.lt, b: [...m.sim.ball.p], a: m.sim.ath.map((a) => [a.x * m.d, a.z * m.d, a.vx * m.d, a.vz * m.d, a.team, m.P(a).pos, a.blk ? 1 : 0, a.mode, a === m.by ? 1 : 0]) }); next += +gap; } }
fs.writeFileSync('/tmp/chalk.json', JSON.stringify({ los: m.los * m.d, F, r: `${play} v ${call}: ${m.result.s} ${m.result.yd}` }));
execFileSync('python3', ['-c', `
import json;from PIL import Image,ImageDraw;d=json.load(open('/tmp/chalk.json'));S=9.5;W=480;H=430;n=len(d['F']);C=5;im=Image.new('RGB',(W*C//1,H*((n+C-1)//C)),(236,240,232));D=ImageDraw.Draw(im)
for k,f in enumerate(d['F']):
    ox=(k%C)*W;oy=(k//C)*H;cz=max([a[1] for a in f['a'] if a[8]] or [f['b'][2]]);cz=max(cz,d['los']);X=lambda x:ox+W/2-x*S;Y=lambda z:oy+H*0.62-(z-cz)*S
    for i in range(-8,30):
        y=Y(d['los']+i*4.572)
        if oy<y<oy+H: D.line([(ox,y),(ox+W-4,y)],fill=(120,120,220) if i==0 else (205,212,200))
    for a in f['a']:
        x,y=X(a[0]),Y(a[1])
        if not(ox<x<ox+W-8 and oy<y<oy+H-8): continue
        c=(200,50,40) if a[4]==0 else (40,70,200);D.line([(x,y),(x-a[2]*4,y-a[3]*4)],fill=c,width=2);D.ellipse([x-6,y-6,x+6,y+6],fill=c,outline=(20,160,60) if a[6] else (0,0,0) if a[7]!='up' else c,width=3)
        if a[8]: D.ellipse([x-10,y-10,x+10,y+10],outline=(230,150,0),width=3)
        D.text((x+7,y-5),a[5],fill=(60,60,60))
    D.text((ox+6,oy+4),f"{f['t']:.1f}s",fill=0)
D.text((60,4),d['r'],fill=(180,0,0));im.save('${out}')`]); console.log(m.result, m.lt.toFixed(1)); process.exit(0);
