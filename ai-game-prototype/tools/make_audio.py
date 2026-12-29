"""Procedural sound effects and a looping background track (numpy only).

Writes WAV files to assets/sfx and assets/music. Deterministic (seeded).
"""
import os
import numpy as np
import soundfile as sf

SR = 44100
ROOT = os.path.join(os.path.dirname(__file__), "..", "assets")
rng = np.random.default_rng(42)


def env(n, attack=0.005, decay=None):
    t = np.arange(n) / SR
    a = np.minimum(t / attack, 1.0) if attack else np.ones(n)
    d = np.exp(-t / decay) if decay else np.ones(n)
    return a * d


def sweep(f0, f1, dur, wave="square", decay=None):
    n = int(SR * dur)
    f = np.linspace(f0, f1, n)
    phase = 2 * np.pi * np.cumsum(f) / SR
    if wave == "square":
        s = np.sign(np.sin(phase))
    elif wave == "triangle":
        s = 2 / np.pi * np.arcsin(np.sin(phase))
    else:
        s = np.sin(phase)
    return s * env(n, 0.003, decay)


def noise(dur, decay):
    n = int(SR * dur)
    return rng.uniform(-1, 1, n) * env(n, 0.001, decay)


def note(freq, dur, wave="square", vol=1.0):
    n = int(SR * dur)
    t = np.arange(n) / SR
    if wave == "square":
        s = np.sign(np.sin(2 * np.pi * freq * t))
    elif wave == "triangle":
        s = 2 / np.pi * np.arcsin(np.sin(2 * np.pi * freq * t))
    else:
        s = np.sin(2 * np.pi * freq * t)
    return vol * s * env(n, 0.01, dur * 0.6)


def save(path, data):
    data = data / max(1e-9, np.max(np.abs(data))) * 0.8
    sf.write(path, data.astype(np.float32), SR, subtype="PCM_16")
    print("wrote", os.path.relpath(path), f"{len(data)/SR:.2f}s")


def make_sfx():
    d = os.path.join(ROOT, "sfx")
    os.makedirs(d, exist_ok=True)
    save(os.path.join(d, "jump.wav"), sweep(220, 660, 0.18))
    save(os.path.join(d, "coin.wav"), np.concatenate([note(988, 0.07), note(1319, 0.2)]))
    save(os.path.join(d, "hit.wav"), noise(0.25, 0.08) + sweep(180, 60, 0.25, "triangle", 0.1))
    save(os.path.join(d, "step.wav"), noise(0.06, 0.02) * 0.4)
    save(os.path.join(d, "click.wav"), sweep(900, 500, 0.04, "sine", 0.01))
    save(os.path.join(d, "win.wav"), np.concatenate([note(f, 0.14) for f in (523, 659, 784, 1047)]))
    save(os.path.join(d, "gameover.wav"), np.concatenate([note(f, 0.22, "triangle") for f in (392, 349, 330, 262)]))


# ---- music: 8-bar loop in A minor, 120 BPM, bass + lead + drums ----
BPM = 120
BEAT = 60 / BPM
CHORDS = [  # root freqs of progression Am - F - C - G (two bars each)
    (220.00, [220.00, 261.63, 329.63]),
    (174.61, [174.61, 220.00, 261.63]),
    (261.63, [261.63, 329.63, 392.00]),
    (196.00, [196.00, 246.94, 293.66]),
]
LEAD = [  # melody: (semitone offset from A4=440 -> freq), duration in beats
    (659.25, 1), (783.99, 1), (880.00, 2), (783.99, 1), (659.25, 1), (587.33, 2),
    (523.25, 1), (587.33, 1), (659.25, 2), (523.25, 1), (493.88, 1), (440.00, 2),
    (349.23, 1), (440.00, 1), (523.25, 2), (440.00, 1), (349.23, 1), (329.63, 2),
    (392.00, 1), (493.88, 1), (587.33, 2), (493.88, 1), (392.00, 1), (440.00, 2),
]


def kick():
    n = int(SR * 0.15)
    t = np.arange(n) / SR
    f = 120 * np.exp(-t * 25) + 40
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 18)


def hat():
    n = int(SR * 0.04)
    t = np.arange(n) / SR
    return rng.uniform(-1, 1, n) * np.exp(-t * 90) * 0.35


def make_music():
    d = os.path.join(ROOT, "music")
    os.makedirs(d, exist_ok=True)
    total = int(SR * BEAT * 32)  # 8 bars of 4 beats
    track = np.zeros(total)

    def place(sig, t_beat, gain=1.0):
        i = int(t_beat * BEAT * SR)
        j = min(total, i + len(sig))
        track[i:j] += gain * sig[: j - i]

    # chords: each chord lasts 2 bars (8 beats) -> 4 chords over 32 beats
    for ci, (root, tones) in enumerate(CHORDS):
        base = ci * 8
        for b in range(0, 8, 2):  # bass octave pumping
            place(note(root / 2, BEAT * 1.8, "triangle", 0.55), base + b)
        for tone in tones:  # pad chord, once per chord, soft
            place(note(tone, BEAT * 7.5, "sine", 0.12), base)
    # lead melody: 24 phrases over 2 repeats of the 4-chord loop
    t = 0.0
    for freq, beats in LEAD * 1:
        place(note(freq, beats * BEAT * 0.9, "square", 0.16), t)
        t += beats
    # drums: kick on 1 and 3, hat on offbeats
    for beat in range(32):
        if beat % 2 == 0:
            place(kick(), beat, 0.9)
        place(hat(), beat + 0.5, 0.6)
    save(os.path.join(d, "theme.wav"), track)


if __name__ == "__main__":
    make_sfx()
    make_music()
