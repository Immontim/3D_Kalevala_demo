"""Taistelun johdetut äänet: leikkaa, virittää ja kerrostaa pelin omia ElevenLabs-äänitteitä.

Käyttö: python tools/combat-sounds.py <ffmpeg.exe>
Vaatii numpyn ja scipyn. Kirjoittaa tiedostot kansioon assets/audio/. Tulos on toistettava (kiinteä siemen).
Jos jokin ääni korvataan myöhemmin omalla äänitteellä, poista sen rivi EFFECTS-taulukosta.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt

RATE = 44100
AUDIO = Path(__file__).resolve().parent.parent / "assets" / "audio"
rng = np.random.default_rng(12)


def load(name):
    raw = subprocess.run(
        [FFMPEG, "-v", "error", "-i", str(AUDIO / f"{name}.mp3"), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
        check=True, capture_output=True,
    ).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def cut(name, start, length, rate=1.0):
    """Pätkä äänitteestä; rate muuttaa sävelkorkeutta ja kestoa kuten pelin playbackRate. Pituus on lähteen sekunteja."""
    source = CLIPS.setdefault(name, None)
    if source is None:
        source = CLIPS[name] = load(name)
    at = (start + np.arange(int(length / rate * RATE)) / RATE * rate) * RATE
    return np.interp(at, np.arange(len(source)), source, right=0.0)


def band(x, low=None, high=None, order=2):
    if low:
        x = sosfilt(butter(order, low, "highpass", fs=RATE, output="sos"), x)
    if high:
        x = sosfilt(butter(order, high, "lowpass", fs=RATE, output="sos"), x)
    return x


def decay(x, tau, attack=0.001):
    t = np.arange(len(x)) / RATE
    return x * np.minimum(1, t / attack) * np.exp(-t / tau)


def noise(length):
    return rng.standard_normal(int(length * RATE))


def swell(x, peak, power=2.0):
    """Ohi viuhahtava verho: nousee kohtaan peak (0..1) ja laskee."""
    t = np.linspace(0, 1, len(x))
    return x * np.where(t < peak, t / peak, (1 - t) / (1 - peak)) ** power


def knock(modes, length=0.22):
    """Puun kopahdus: nopeasti sammuvia, keskenään epäharmonisia ominaisvärähtelyjä."""
    t = np.arange(int(length * RATE)) / RATE
    return sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / tau) for f, a, tau in modes)


def mix(*layers):
    """Kerrokset muodossa (signaali, voimakkuus[, viive s]); jokainen normalisoidaan ensin."""
    size = max(len(x) + int((rest[0] if rest else 0) * RATE) for x, _, *rest in layers)
    out = np.zeros(size)
    for x, gain, *rest in layers:
        i = int((rest[0] if rest else 0) * RATE)
        out[i:i + len(x)] += x / np.abs(x).max() * gain
    return out


def wood_block(pitch):
    return mix(
        (decay(band(cut("shield-hit", 0.045, 0.3, 1.55 * pitch), 220), 0.05), 1.0),
        (knock([(410 * pitch, 1, 0.03), (1010 * pitch, 0.6, 0.018), (1830 * pitch, 0.3, 0.01)]), 0.45),
        (decay(band(cut("arrow-impact-1", 0.125, 0.12, 1.2), 900), 0.015), 0.35),
    )


def flesh(pitch, wet, thump, edge=0.15):
    """Isku vartaloon: matala tömähdys, vaatteen ja lihan pehmeä kohina ja lyhyt terän viilto."""
    return mix(
        (decay(band(cut("shield-hit", 0.045, 0.3, 0.62 * pitch), 45, 420), 0.07), thump),
        (decay(band(noise(0.16), 250, 1500 * pitch), 0.032, 0.004), wet, 0.004),
        (decay(band(noise(0.09), 2200, 6500), 0.022, 0.003), edge),
    )


def whoosh(length, low, high, pitch, blade):
    return mix(
        (swell(band(noise(length), low, high), 0.55), 1.0),
        (swell(band(cut("sword-swing", 0.3, length * pitch, pitch), None, 3200), 0.55), blade),
    )


def growl(pitch, length, flutter):
    """Karhu: hirven äännähdys hidastettuna, kurkun värinä ja henkäys."""
    voice = cut("moose-hit", 0.05, min(length * pitch, 0.8), pitch)
    n = len(voice)
    t = np.arange(n) / RATE
    wobble = band(rng.standard_normal(n), None, flutter, 1)
    rough = 0.6 + 0.4 * np.sin(2 * np.pi * flutter * t + 3 * wobble / np.abs(wobble).max())
    shape = np.minimum(1, t / 0.07) * np.minimum(1, (t[-1] - t) / (0.35 * length))
    return mix(
        (band(voice, 60, 900) * rough * shape, 1.0),
        (band(rng.standard_normal(n), 120, 700) * rough * shape, 0.3),
    )


def grunt():
    """Villisika: possun röhkäisy hidastettuna ja tummennettuna."""
    voice = band(cut("pig-oink", 0.57, 0.27, 0.62), 70, 1500)
    return mix((swell(voice, 0.35, 0.6), 1.0), (decay(band(noise(0.35), 100, 500), 0.12, 0.03), 0.25))


# Tiedosto: (signaali, huipputaso)
EFFECTS = {
    "wood-block-1": lambda: (wood_block(1.0), 0.85),
    "wood-block-2": lambda: (wood_block(1.13), 0.85),
    "wood-block-3": lambda: (wood_block(0.9), 0.85),
    "helmet-hit": lambda: (mix(
        (decay(band(cut("weapon-block", 0.09, 0.3, 0.5), 500, 3000), 0.055), 0.8),
        (decay(band(cut("shield-hit", 0.045, 0.3, 0.9), 90, 900), 0.06), 1.0),
    ), 0.85),
    "flesh-cut-1": lambda: (flesh(1.0, 0.75, 0.7, 0.7), 0.85),
    "flesh-cut-2": lambda: (flesh(1.12, 0.85, 0.65, 0.8), 0.85),
    "flesh-stab-1": lambda: (flesh(0.85, 0.45, 1.0), 0.85),
    "flesh-stab-2": lambda: (flesh(0.95, 0.5, 1.0), 0.85),
    "body-thud-1": lambda: (flesh(0.7, 0.18, 1.0), 0.85),
    "body-thud-2": lambda: (flesh(0.78, 0.2, 1.0), 0.85),
    "wood-chop": lambda: (mix(
        (decay(band(cut("shield-crack-2", 0.13, 0.25, 1.05), 90), 0.06), 1.0),
        (knock([(260, 1, 0.03), (690, 0.5, 0.018)]), 0.4),
    ), 0.85),
    "stone-strike": lambda: (mix(
        (decay(band(cut("weapon-block", 0.095, 0.2, 0.8), 900, 6000), 0.022), 0.9),
        (decay(band(noise(0.12), 700, 4500), 0.016), 0.5),
        (decay(band(cut("shield-hit", 0.045, 0.2, 1.2), 150, 900), 0.03), 0.6),
    ), 0.85),
    "spear-thrust-1": lambda: (whoosh(0.24, 450, 1900, 0.75, 0.25), 0.7),
    "spear-thrust-2": lambda: (whoosh(0.22, 520, 2200, 0.8, 0.25), 0.7),
    "axe-swing-1": lambda: (whoosh(0.32, 220, 1100, 0.55, 0.35), 0.7),
    "axe-swing-2": lambda: (whoosh(0.3, 260, 1300, 0.6, 0.35), 0.7),
    "boar-grunt": lambda: (grunt(), 0.85),
    "bear-growl-1": lambda: (growl(0.4, 1.4, 21), 0.85),
    "bear-growl-2": lambda: (growl(0.46, 1.3, 25), 0.85),
}

if __name__ == "__main__":
    FFMPEG = sys.argv[1]
    CLIPS = {}
    for name, make in EFFECTS.items():
        signal, peak = make()
        fade = int(0.012 * RATE)
        signal[-fade:] *= np.linspace(1, 0, fade)
        signal = np.concatenate([np.zeros(int(0.005 * RATE)), signal / np.abs(signal).max() * peak, np.zeros(int(0.03 * RATE))])
        subprocess.run(
            [FFMPEG, "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
             "-c:a", "libmp3lame", "-b:a", "128k", str(AUDIO / f"{name}.mp3")],
            input=signal.astype(np.float32).tobytes(), check=True,
        )
        print(f"{name}.mp3 {len(signal) / RATE:.2f} s")
