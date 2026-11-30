"""Voice every spoken line in IRONCLAD with free neural TTS (edge-tts) and per-character processing
(Kael through a helmet, Holt and Kreel over comms). Lines are found in src/ironclad/levels.js and
blender/ironclad/films.py; files are named by a hash of 'who|text' so the game can find them.
python3 blender/ironclad/voice.py"""
import os, re, json, subprocess, hashlib, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'trench', 'voice')
WAV = os.path.expanduser('~/Ironclad/render/voice_trench')
EDGE = os.path.expanduser('~/.claude/skills/explainer-video/.venv/bin/edge-tts')
VOICES = {
    'lead': ('en-US-ChristopherNeural', '-4%', '-6Hz', 'highpass=f=200,lowpass=f=4200,aecho=0.8:0.4:7:0.2,acompressor=threshold=-18dB:ratio=3'),
    'vex': ('en-GB-RyanNeural', '+4%', '+0Hz', 'highpass=f=300,lowpass=f=3400,acrusher=bits=10:mix=0.12,acompressor=threshold=-20dB:ratio=4'),
    'ilse': ('en-US-AriaNeural', '+2%', '+0Hz', 'highpass=f=300,lowpass=f=3400,acrusher=bits=10:mix=0.12,acompressor=threshold=-20dB:ratio=4'),
    'dax': ('en-US-GuyNeural', '+0%', '-2Hz', 'highpass=f=300,lowpass=f=3400,acrusher=bits=10:mix=0.12,acompressor=threshold=-20dB:ratio=4'),
    'command': ('en-GB-SoniaNeural', '-2%', '-2Hz', 'highpass=f=300,lowpass=f=3400,acrusher=bits=10:mix=0.12,acompressor=threshold=-20dB:ratio=4'),
    'sentinel': ('en-IE-ConnorNeural', '-4%', '-4Hz', 'highpass=f=300,lowpass=f=3400,acrusher=bits=10:mix=0.12,acompressor=threshold=-20dB:ratio=4'),
    'kessik': ('en-GB-ThomasNeural', '-10%', '-14Hz', 'asetrate=44100*0.9,aresample=44100,atempo=1.1111,lowpass=f=5000,aecho=0.8:0.6:45:0.25,acompressor=threshold=-18dB:ratio=3'),
}
LINE = re.compile(r"""\[\s*'(lead|vex|ilse|dax|command|sentinel|kessik)'\s*,\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")""")

def key(who, text):
    # djb2, same as src/ironclad/hud.js voiceKey
    h = 5381
    for ch in f'{who}|{text}':
        h = ((h * 33) ^ ord(ch)) & 0xFFFFFFFF
    return f'{h:08x}'

def lines():
    found = []
    for p in (os.path.join(ROOT, 'src', 'trench', 'space.js'), os.path.join(ROOT, 'src', 'trench', 'run.js')):
        s = open(p).read()
        for m in LINE.finditer(s):
            text = (m.group(2) if m.group(2) is not None else m.group(3)).replace("\\'", "'").replace('\\"', '"')
            found.append((m.group(1), text))
    seen, out = set(), []
    for l in found:
        if l not in seen:
            seen.add(l); out.append(l)
    return out

def synth(who, text):
    k = key(who, text)
    os.makedirs(OUT, exist_ok=True); os.makedirs(WAV, exist_ok=True)
    mp3 = os.path.join(OUT, k + '.mp3'); wav = os.path.join(WAV, k + '.wav')
    if os.path.exists(mp3) and os.path.exists(wav):
        return k
    voice, rate, pitch, af = VOICES[who]
    raw = os.path.join(WAV, k + '_raw.mp3')
    spoken = re.sub(r'\*[^*]*\*', '', text).replace('—', ', ').replace('...', ', ').strip()
    subprocess.run([EDGE, '--voice', voice, f'--rate={rate}', f'--pitch={pitch}', '--text', spoken, '--write-media', raw], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', raw, '-af', af + ',apad=pad_dur=0.15', '-ar', '44100', '-ac', '1', wav], check=True)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-b:a', '64k', mp3], check=True)
    os.remove(raw)
    return k

def duration(k):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', os.path.join(WAV, k + '.wav')], capture_output=True, text=True)
    return float(r.stdout.strip() or 0)

if __name__ == '__main__':
    L = lines()
    durs = {}
    for who, text in L:
        k = synth(who, text)
        durs[k] = round(duration(k), 2)
        print(k, who, durs[k], text[:60], flush=True)
    json.dump(durs, open(os.path.join(OUT, 'index.json'), 'w'))
    print(len(L), 'lines')
