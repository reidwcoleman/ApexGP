"""Assemble rendered shots into public/ironclad/cutscenes/<film>.mp4: frames + score/SFX bed (audio.py)
+ voiced dialogue (voice.py) with the music ducked under speech, a light grade, 2.39:1 letterbox and the
subtitle cue file the game shows alongside. python3 blender/ironclad/films.py [film ...]"""
import os, sys, json, subprocess, shutil, wave
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import voice

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PUB = os.path.join(ROOT, 'public', 'ironclad')
RENDER = os.path.expanduser('~/Ironclad/render')
FPS = 24

# Each film: [(shot, [(seconds into the shot, ['who', "line"]), ...]), ...]. 'title' / None lines are captions.
SCRIPT = {
    'prologue': [
        ('space', [(0.4, ['title', 'IRONCLAD|The Foundling Star'])]),
        ('descent', [(0.5, [None, 'The Outer Reach. Twelve years after the Dominion fell, its warlords still hold the edge of the map.'])]),
        ('landing', []),
        ('ramp', []),
        ('holo', [
            (0.5, ['holt', "Kael. The contract is Overseer Kreel, the last Dominion warlord out here. The Concord wants him in irons."]),
            (6.0, ['kael', 'What did he do?']),
            (7.6, ['holt', 'He built the Choir. The weapon that burned Teshra. Now he is buying anything with a psionic signature.']),
            (13.2, ['kael', 'Anything.']),
            (14.6, ['holt', 'Or anyone. Keep the little one close.']),
        ]),
        ('pip', [(0.5, ['pip', '*curious chirp*']), (2.0, ['kael', "Don't look at me like that. We get paid, we leave."])]),
        ('walkoff', [(1.2, ['kael', 'Smoke. Come on, Pip.'])]),
    ],
    'interlude': [
        ('gatewide', [(0.6, [None, 'Nightfall. The gate of the Foundry.'])]),
        ('kreelholo', [
            (3.0, ['kreel', 'Kael Varr. Ironclad. The foundling they pulled out of the ashes of Teshra.']),
            (8.2, ['kreel', 'Do you know who signed your contract? Your Concord. They sold me the Lumen for a seat at the peace table.']),
            (14.2, ['kreel', 'Ask your Marshal why she stopped answering.']),
        ]),
        ('kaelno', [(0.8, ['kael', "You're lying."])]),
        ('pulse', [(0.6, ['pip', '*fierce chirp*'])]),
        ('gateopen', [(2.0, ['kael', 'Stay close, Pip.'])]),
    ],
    'taken': [
        ('beam', [(1.6, ['kael', 'Pip!'])]),
        ('reach', [(0.8, ['kreel', 'The Choir thanks you for the delivery, Ironclad.'])]),
        ('sky', [(0.6, [None, 'Above Vashka, the battlecruiser Requiem waits.'])]),
        ('alone', [
            (1.2, ['holt', "Kael. It's true. The council traded the child for a treaty. I didn't know until tonight."]),
            (6.6, ['kael', 'You knew enough.']),
            (8.4, ['holt', "The Requiem breaks orbit within the hour. I'm bringing the Sentinel. Whatever it costs me."]),
            (13.6, ['kael', "Then don't be late."]),
        ]),
        ('launch', []),
    ],
    'finale': [
        ('chamber', [(0.6, [None, 'The heart of the Requiem. The Choir.'])]),
        ('kreel', [(0.6, ['kreel', 'Sing, little star. Wake the Choir, and no one in the Reach will ever dare make war again.'])]),
        ('enter', [(2.6, ['kreel', 'You are too late, Ironclad. It has already begun.'])]),
        ('token', [
            (0.8, ['kael', 'Pip. When they pulled me out of the ashes of Teshra, someone put this in my hand.']),
            (6.6, ['kael', "It means you belong to someone. You're not a weapon. You're family."]),
            (11.0, ['pip', '*soft trill*']),
        ]),
        ('turn', [(1.0, ['kreel', 'No. No! What are you doing?'])]),
        ('escape', []),
        ('breakup', [(5.6, [None, 'And where the Choir had been, a new star.'])]),
    ],
    'ending': [
        ('dawn', [(0.6, [None, 'Dusthaven. Morning.'])]),
        ('maro', [(0.8, ['maro', 'A new star. The old songs say the Lumen sing one when they find their way home.'])]),
        ('holt', [(0.6, ['holt', 'The council wants a statement, Kael.']), (3.4, ['kael', "Tell them the contract's closed."]), (6.0, ['holt', 'Take care of him.'])]),
        ('ring', [(3.4, ['pip', '*happy trill*'])]),
        ('depart', [(4.0, ['title', 'IRONCLAD|Thanks for playing'])]),
    ],
}

def frames(film, shot):
    d = os.path.join(RENDER, 'films', film, shot)
    return sorted(f for f in os.listdir(d) if f.endswith('.jpg'))

def read_wav(p):
    with wave.open(p) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        if w.getnchannels() == 2:
            x = x.reshape(-1, 2).mean(axis=1)
    return x

def assemble(film):
    seq = os.path.join(RENDER, 'seq', film)
    shutil.rmtree(seq, ignore_errors=True)
    os.makedirs(seq)
    starts, i = {}, 0
    for shot, _ in SCRIPT[film]:
        starts[shot] = i / FPS
        for f in frames(film, shot):
            i += 1
            os.symlink(os.path.join(RENDER, 'films', film, shot, f), os.path.join(seq, f'{i:05d}.jpg'))
    total = i / FPS
    evp = os.path.join(RENDER, 'post', f'{film}_events.json')
    os.makedirs(os.path.dirname(evp), exist_ok=True)
    json.dump(starts, open(evp, 'w'))
    subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'audio.py'), film, str(total), evp], check=True)
    bed = read_wav(os.path.join(RENDER, 'post', f'{film}.wav'))
    stereo = bed.reshape(-1, 2) if False else None
    with wave.open(os.path.join(RENDER, 'post', f'{film}.wav')) as w:
        raw = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32).reshape(-1, 2) / 32768
    SR = 44100
    duck = np.ones(len(raw))
    vo = np.zeros(len(raw))
    cues = []
    prev_end = 0.0
    shots = [sh for sh, _ in SCRIPT[film]]
    for si, (shot, lines) in enumerate(SCRIPT[film]):
        shot_end = starts[shots[si + 1]] if si + 1 < len(shots) else total
        for at, (who, text) in lines:
            t0 = starts[shot] + at
            if who in voice.VOICES or who == 'pip':
                t0 = max(t0, prev_end + 0.25)
            if who in voice.VOICES:
                k = voice.synth(who, text)
                x = read_wav(os.path.join(voice.WAV, k + '.wav'))
                a = int(t0 * SR); b = min(len(vo), a + len(x))
                vo[a:b] += x[:b - a] * 1.1
                d0, d1 = max(0, a - int(0.25 * SR)), min(len(duck), b + int(0.35 * SR))
                duck[d0:d1] = np.minimum(duck[d0:d1], 0.42)
                end = t0 + len(x) / SR + 0.25
            else:
                end = t0 + (5.0 if who == 'title' else max(2.4, 1.0 + len(text) * 0.055))
            if who in voice.VOICES:
                prev_end = end
                if end > shot_end + 0.6:
                    print(f'  WARN {film}/{shot}: line runs {end - shot_end:.1f}s past the cut: {text[:40]}', flush=True)
            cues.append([round(t0, 2), round(end, 2), who, text])
    # smooth the ducking envelope
    k = int(0.12 * SR)
    duck = np.convolve(duck, np.ones(k) / k, mode='same')
    mix = raw * duck[:, None] + vo[:, None]
    mix = mix / max(1e-6, np.max(np.abs(mix))) * 0.9
    out_wav = os.path.join(RENDER, 'post', f'{film}_mix.wav')
    with wave.open(out_wav, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(mix, -1, 1) * 32767).astype(np.int16).tobytes())
    out = os.path.join(PUB, 'cutscenes', f'{film}.mp4')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    vf = ('eq=contrast=1.07:saturation=1.1:gamma=0.98,'
          'vignette=angle=PI/5,noise=alls=5:allf=t,'
          'crop=iw:iw/2.39,pad=iw:iw*9/16:0:(oh-ih)/2:black,'
          f'fade=t=in:st=0:d=0.8,fade=t=out:st={total - 1.0:.2f}:d=1.0')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', str(FPS), '-i', os.path.join(seq, '%05d.jpg'),
                    '-i', out_wav, '-vf', vf, '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p',
                    '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '160k', '-shortest', out], check=True)
    json.dump(cues, open(os.path.join(PUB, 'cutscenes', f'{film}.json'), 'w'), indent=1)
    print(film, f'{total:.1f}s', os.path.getsize(out) // 1024, 'KB', flush=True)

if __name__ == '__main__':
    for film in (sys.argv[1:] or list(SCRIPT)):
        assemble(film)
