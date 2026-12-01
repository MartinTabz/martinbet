#!/usr/bin/env python3
"""
Synthesises the dice sounds into apps/web/public/sounds/*.mp3 (needs ffmpeg).

  diceroll – a short rattle of dice in a cup when the bet is placed
  dicewin  – a bright rising two-note chime on a win (the page raises its pitch on a streak)
  dicelose – a soft low thud on a loss

Run: python3 scripts/gen-dice-sounds.py
"""
import math
import os
import random
import struct
import subprocess
import tempfile
import wave

RATE = 44_100
OUT = os.path.join(os.path.dirname(__file__), '..', 'apps', 'web', 'public', 'sounds')
random.seed(7)


def silence(sec: float) -> list[float]:
    return [0.0] * int(sec * RATE)


def add(buf: list[float], at: float, samples: list[float], gain: float = 1.0) -> None:
    start = int(at * RATE)
    for i, s in enumerate(samples):
        if start + i < len(buf):
            buf[start + i] += s * gain


def clack(freqs: tuple[float, float], sec: float = 0.06) -> list[float]:
    """One die hitting the cup: a filtered noise transient plus two damped resonances."""
    n = int(sec * RATE)
    out, prev_in, prev_out = [], 0.0, 0.0
    for i in range(n):
        t = i / RATE
        x = random.uniform(-1, 1)
        hp = 0.92 * (prev_out + x - prev_in)  # one-pole high-pass: keeps the click crisp
        prev_in, prev_out = x, hp
        noise = hp * math.exp(-t * 160)
        body = 0.55 * math.sin(2 * math.pi * freqs[0] * t) * math.exp(-t * 70) + 0.35 * math.sin(2 * math.pi * freqs[1] * t) * math.exp(-t * 95)
        out.append(0.6 * noise + body)
    return out


def bell(freq: float, sec: float, decay: float) -> list[float]:
    """A soft bell: fundamental, octave and an inharmonic partial, 4 ms attack."""
    out = []
    for i in range(int(sec * RATE)):
        t = i / RATE
        env = min(1.0, t / 0.004) * math.exp(-t * decay)
        s = math.sin(2 * math.pi * freq * t) + 0.32 * math.sin(2 * math.pi * 2 * freq * t) * math.exp(-t * 6) + 0.12 * math.sin(2 * math.pi * 2.76 * freq * t) * math.exp(-t * 12)
        out.append(s * env)
    return out


def thud(sec: float = 0.28) -> list[float]:
    out, phase = [], 0.0
    for i in range(int(sec * RATE)):
        t = i / RATE
        f = 90 + 110 * math.exp(-t * 22)  # 200 Hz falling to 90 Hz
        phase += 2 * math.pi * f / RATE
        env = min(1.0, t / 0.003) * math.exp(-t * 16)
        click = random.uniform(-1, 1) * math.exp(-t * 400) * 0.25
        out.append(math.sin(phase) * env + click)
    return out


def normalise(buf: list[float], peak: float) -> list[float]:
    m = max(abs(s) for s in buf) or 1
    # gentle fade-out over the last 10 ms so nothing clicks
    fade = int(0.01 * RATE)
    return [s / m * peak * (min(1.0, (len(buf) - i) / fade)) for i, s in enumerate(buf)]


def write(name: str, buf: list[float]) -> None:
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f:
        path = f.name
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, s)) * 32767)) for s in buf))
    out = os.path.join(OUT, f'{name}.mp3')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-codec:a', 'libmp3lame', '-b:a', '128k', out], check=True)
    os.unlink(path)
    print(f'{out}  {len(buf) / RATE:.2f} s')


def diceroll() -> list[float]:
    buf = silence(0.34)
    hits = [(0.0, 1.0), (0.042, 0.75), (0.078, 0.9), (0.125, 0.6), (0.175, 0.5), (0.24, 0.32)]
    for at, g in hits:
        add(buf, at + random.uniform(-0.004, 0.004), clack((random.uniform(1900, 2600), random.uniform(3300, 4300))), g)
    return normalise(buf, 0.85)


def dicewin() -> list[float]:
    buf = silence(0.7)
    add(buf, 0.0, bell(1318.5, 0.7, 9), 0.8)  # E6
    add(buf, 0.065, bell(1975.5, 0.63, 7), 1.0)  # B6
    return normalise(buf, 0.8)


write('diceroll', diceroll())
write('dicewin', dicewin())
write('dicelose', normalise(thud(), 0.75))
