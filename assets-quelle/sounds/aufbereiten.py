#!/usr/bin/env python3
"""
Zombie-Geräusche aufbereiten (Paket 1.6, Design 08.12.2026).

Quelle: Timos Sound-Pakete (alle CC0, siehe public/assets/LIZENZEN.md), entpackt in einen Ordner:
  python3 aufbereiten.py <quellordner> <repo>
Erwartet darin: zombies/zombies/*.wav, monster_sfx_pack/monster_sfx_pack/*.wav,
80-CC0-creature-SFX/*.ogg, 80-CC0-creature-sfx-2/*.ogg, darsycho__zombie-moans.ogg

Je Zombie-Art eine Klangfamilie (Stöhnen/Idle, Angriff, Schmerz, Tod) mit eigener Bearbeitung
(Tonhöhe, Filter, Hall, Verzerrung), Stille abgeschnitten, Lautheit angeglichen, Mono-OGG.
Schreibt public/assets/sounds/zombies/*.ogg und src/logic/zombie-sound-list.ts.
"""
import json, os, subprocess, sys

if len(sys.argv) < 3:
    sys.exit('Nutzung: python3 aufbereiten.py <quellordner> <repo>')
SRC, REPO = sys.argv[1], sys.argv[2]
OUT = os.path.join(REPO, 'public/assets/sounds/zombies')
os.makedirs(OUT, exist_ok=True)

Z = lambda n: f'zombies/zombies/zombie-{n}.wav'
M = lambda n: f'monster_sfx_pack/monster_sfx_pack/monster-{n}.wav'
C1 = lambda n: f'80-CC0-creature-SFX/{n}.ogg'
C2 = lambda n: f'80-CC0-creature-sfx-2/{n}.ogg'
MOANS = 'darsycho__zombie-moans.ogg'

# Bearbeitung je Art (ffmpeg-Filter, nach dem Schneiden): Tonhöhe über asetrate, dann Klangfarbe.
def pitch(f: float) -> str:
    return f'asetrate=44100*{f},aresample=44100'

FX = {
    'normal': pitch(0.95) + ',lowpass=f=5000',
    'kreischer': pitch(1.18) + ',highpass=f=300,acrusher=bits=10:mix=0.25',
    'brocken': pitch(0.72) + ',lowpass=f=2200,bass=g=6',
    'kriecher': pitch(0.9) + ',bandpass=f=900:w=1400,aecho=0.6:0.5:35:0.25',
    'gepanzert': pitch(0.88) + ',lowpass=f=3000,aecho=0.8:0.7:17|29|41:0.45|0.35|0.25',
    'lava': pitch(1.05) + ',highpass=f=500,acrusher=bits=8:mix=0.35',
    'hund': pitch(1.1) + ',highpass=f=200',
    'boss': pitch(0.62) + ',lowpass=f=1800,bass=g=8,aecho=0.8:0.6:60|110:0.35|0.2',
}

# Klangfamilien: je Art und Anlass mindestens 3 Varianten. ('moan', i) = i-tes Stück aus den Stöhn-Aufnahmen.
MAP = {
    'normal': {
        'idle': [('moan', 0), ('moan', 1), ('moan', 2), ('moan', 3), Z(16), Z(17), Z(18), Z(21)],
        'angriff': [Z(1), Z(2), Z(4), Z(8), Z(9), Z(12)],
        'schmerz': [Z(3), Z(5), Z(6), Z(7), Z(11), Z(13)],
        'tod': [Z(15), Z(19), Z(20), Z(23)],
    },
    'kreischer': {
        'idle': [C1('scream_01'), C1('scream_02'), C1('alien_01'), C1('alien_02')],
        'angriff': [C2('monster_12'), C2('attack_02'), C2('attack_03')],
        'schmerz': [C1('hurt_01'), C1('hurt_02'), C1('hurt_03')],
        'tod': [C2('die_01'), C1('alien_03'), C1('alien_04')],
    },
    'brocken': {
        'idle': [C1('burp_01'), C1('burp_02'), C1('cough_01'), C1('troll_01')],
        'angriff': [C1('troll_02'), C1('troll_03'), C1('grunt_01')],
        'schmerz': [C1('cough_02'), C1('cough_03'), C1('grunt_02')],
        'tod': [C1('roar_01'), C2('die_02'), C1('burble_01')],
    },
    'kriecher': {
        'idle': [C1('breath'), C2('breath_02'), C1('snore'), C2('slime_01'), C1('eat_01')],
        'angriff': [C1('eat_02'), C1('eat_03'), C2('slime_02')],
        'schmerz': [C1('hurt_04'), C2('slime_03'), C1('weird_01')],
        'tod': [C2('die_03'), C2('slime_04'), C1('burble_02')],
    },
    'gepanzert': {
        'idle': [C1('grunt_03'), C1('grunt_04'), C1('grunt_05'), Z(10)],
        'angriff': [C2('grunt_06'), C2('grunt_07'), C2('grunt_08'), M(1)],
        'schmerz': [M(2), M(3), M(5)],
        'tod': [M(6), M(8), C2('die_04')],
    },
    'lava': {
        'idle': [C1('weird_02'), C1('weird_03'), C1('weird_04'), C1('weird_05')],
        'angriff': [C1('spit_01'), C1('spit_02'), C1('spit_03')],
        'schmerz': [C2('weird_06'), C2('weird_07'), C2('weird_08')],
        'tod': [C1('alien_06'), C2('misc_10'), C2('misc_11')],
    },
    'hund': {
        'idle': [C1('barking_01'), C2('monster_10'), C2('roar_04')],
        'angriff': [C1('barking_02'), C2('attack_04'), C2('monster_11')],
        'schmerz': [C1('hurt_05'), C1('cute_01'), C2('misc_12')],
        'tod': [C1('howl'), C2('misc_13'), C1('nose')],
    },
    'boss': {
        'idle': [C1('roar_02'), C1('roar_03'), C1('monster_01')],
        'angriff': [C2('roar_05'), C2('roar_06'), C1('monster_02')],
        'schmerz': [C1('monster_03'), C1('monster_04'), C1('monster_05')],
        'tod': [C1('monster_06'), C1('monster_07'), C2('stomp_01')],
    },
}

# Lava: Zischen/Knistern unterlegen (gefiltertes Rauschen), damit die Art sofort erkennbar ist.
LAVA_HISS = 'anoisesrc=color=pink:amplitude=0.25:d={d},highpass=f=2500,tremolo=f=11:d=0.6'

TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
NORM = 'loudnorm=I=-18:TP=-2:LRA=11'


def moan_parts():
    """Die lange Stöhn-Aufnahme an Stillen in einzelne Stücke teilen."""
    p = os.path.join(SRC, MOANS)
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', p, '-af', 'silencedetect=n=-40dB:d=0.35', '-f', 'null', '-'], capture_output=True, text=True)
    starts, ends = [0.0], []
    for line in r.stderr.splitlines():
        try:
            if 'silence_start: ' in line: ends.append(float(line.split('silence_start: ')[1].split()[0]))
            elif 'silence_end: ' in line: starts.append(float(line.split('silence_end: ')[1].split()[0]))
        except (IndexError, ValueError):
            pass  # unerwartete ffmpeg-Zeile überspringen
    parts = [(s, e) for s, e in zip(starts, ends + [9e9]) if e - s > 0.6]
    return parts


def dur(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], capture_output=True, text=True)
    return float(r.stdout.strip())


def main():
    parts = moan_parts()
    listing = {}
    for kind, cats in MAP.items():
        listing[kind] = {}
        for cat, srcs in cats.items():
            names = []
            for i, src in enumerate(srcs):
                name = f'{kind}_{cat}_{i + 1}'
                out = os.path.join(OUT, name + '.ogg')
                cut = []
                if isinstance(src, tuple):
                    if src[1] >= len(parts): continue
                    s, e = parts[src[1]]
                    cut = ['-ss', f'{s:.3f}', '-to', f'{min(e, s + 3.5):.3f}']
                    path = os.path.join(SRC, MOANS)
                else:
                    path = os.path.join(SRC, src)
                fx = f'{TRIM},{FX[kind]},atrim=end=3.5,afade=t=out:st=3.2:d=0.3'
                if kind == 'lava':
                    d = min(3.5, dur(path) + 0.4)
                    graph = f'[0:a]{fx},aresample=44100[a];{LAVA_HISS.format(d=d)}[n];[a][n]amix=inputs=2:duration=longest:weights=1 0.5,{NORM}[o]'
                    cmd = ['ffmpeg', '-y', '-v', 'error', *cut, '-i', path, '-filter_complex', graph, '-map', '[o]']
                else:
                    cmd = ['ffmpeg', '-y', '-v', 'error', *cut, '-i', path, '-af', f'{fx},{NORM}']
                cmd += ['-ac', '1', '-ar', '32000', '-c:a', 'libvorbis', '-q:a', '3', out]
                subprocess.run(cmd, check=True)
                names.append(name)
            listing[kind][cat] = names
    ts = ('// Automatisch erzeugt von assets-quelle/sounds/aufbereiten.py – nicht von Hand ändern.\n'
          '/** Zombie-Geräusche je Art und Anlass (Dateien in public/assets/sounds/zombies/<name>.ogg). */\n'
          f'export const ZOMBIE_SOUND_FILES = {json.dumps(listing, indent=2, ensure_ascii=False)} as const;\n')
    with open(os.path.join(REPO, 'src/logic/zombie-sound-list.ts'), 'w', encoding='utf-8') as f:
        f.write(ts)
    total = sum(len(v) for c in listing.values() for v in c.values())
    print(f'{total} Dateien, {len(parts)} Stöhn-Stücke')


main()
