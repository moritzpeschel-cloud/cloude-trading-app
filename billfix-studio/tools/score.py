"""Billfix Studio – Musik und Soundeffekte, synthetisch erzeugt (keine Lizenzfragen).

music(total, style, bpm, root, seed, drop, hits, quiet) -> Stereo-Array
  style: groove | cinematic | lofi | pulse | piano | house
  drop:  Zeitpunkt, ab dem der volle Beat einsetzt (z. B. Marken-Enthüllung)
  hits:  Zeitpunkte für Impacts (Preis, Stempel)
  quiet: [(a, b)] Bereiche mit Musik-Pause (Spannungs-Stopp)
sfx(events) -> Stereo-Array; events = [(t, name, gain)]
"""
import numpy as np
import audiolib as L

MAJ = [(0, 4, 7, 12), (7, 11, 14, 19), (9, 12, 16, 21), (5, 9, 12, 17)]  # I V vi IV
MIN = [(0, 3, 7, 12), (8, 12, 15, 20), (3, 7, 10, 15), (10, 14, 17, 22)]  # i VI III VII
POP = [(5, 9, 12, 17), (0, 4, 7, 12), (7, 11, 14, 19), (9, 12, 16, 21)]  # IV I V vi


def _bars(total, bpm):
    bar = 4 * 60 / bpm
    return bar, int(np.ceil(total / bar)) + 1


def music(total, style="groove", bpm=100, root=57, seed=1, drop=None, hits=(), quiet=(), end=None):
    L.init(total + 0.5, seed)
    N = L.N
    HM, DR, BS, SEND = L.Z(), L.Z(), L.Z(), L.Z()
    bar, nb = _bars(total, bpm)
    beat = bar / 4
    drop = drop if drop is not None else total * 0.3
    end = end if end is not None else total - 3.0
    minor = style in ("cinematic", "pulse")
    prog = MIN if minor else (POP if style in ("house", "groove") else MAJ)
    r0 = root - 12 if root > 60 else root
    for b in range(nb):
        t0 = b * bar
        if t0 >= total:
            break
        ch = [r0 + 12 + c for c in prog[b % 4]]
        full = t0 >= drop - 1e-3
        k = min(1.0, t0 / max(1, drop))  # Aufbau vor dem Drop
        outro = t0 >= end
        if style in ("groove", "house"):
            L.add(HM, t0, L.pad(ch, bar + 0.05, 1200 + 2200 * full, 0.25), 0.8 + 0.4 * full)
            L.add(SEND, t0, L.pad([ch[0] + 12, ch[2] + 12], bar + 0.05, 3000, 0.3), 0.25)
            for e in range(8):
                m = [ch[1] + 12, ch[2] + 12, ch[3] + 12, ch[2] + 12][e % 4]
                L.add(HM, t0 + e * beat / 2, L.piano(m, 0.9, 0.7 + 0.3 * (e % 2 == 0)), 0.55 + 0.35 * full, (-0.25 if e % 2 else 0.25))
                L.add(SEND, t0 + e * beat / 2, L.piano(m, 0.9), 0.2)
            if full and not outro:
                for q in range(4):
                    L.add(DR, t0 + q * beat, L.kick(), 0.85)
                    L.add(DR, t0 + q * beat + beat / 2, L.hat(), 0.5, 0.3)
                    if style == "house":
                        L.add(DR, t0 + q * beat + beat / 2, L.hat(True), 0.25, -0.3)
                    if q % 2:
                        L.add(DR, t0 + q * beat, L.clap(), 0.6)
                for e in range(8):
                    L.add(BS, t0 + e * beat / 2, L.bass(ch[0] - 12, beat / 2 * 0.9), 0.7 if e % 2 == 0 else 0.45)
            elif not outro:
                for q in range(4):
                    L.add(DR, t0 + q * beat + beat / 2, L.shaker(), 0.4 + 0.5 * k, 0.3)
                if k > 0.5:
                    L.add(DR, t0, L.kick(), 0.35 * k)
        elif style == "lofi":
            L.add(HM, t0, L.lp(L.pad(ch, bar + 0.05, 900, 0.4), 1400), 1.0)
            for q in range(4):
                sw = 0.06 * (q % 2)
                L.add(HM, t0 + q * beat + sw, L.lp(L.piano(ch[(q + 1) % 4] + 12, 1.1, 0.8), 2400), 0.8)
                if full and not outro:
                    L.add(DR, t0 + q * beat + (0 if q % 2 == 0 else beat * 0.55), L.kick(), 0.55 if q % 2 == 0 else 0.3)
                    if q % 2:
                        L.add(DR, t0 + q * beat, L.lp(L.snare(), 4000), 0.5)
                    L.add(DR, t0 + q * beat + beat / 2 + 0.03, L.hat(), 0.3, 0.3)
            if full and not outro:
                L.add(BS, t0, L.bass(ch[0] - 12, bar * 0.45), 0.6)
                L.add(BS, t0 + bar / 2, L.bass(ch[2] - 12, bar * 0.45), 0.45)
        elif style == "cinematic":
            L.add(HM, t0, L.pad(ch, bar + 0.05, 700 + 1600 * full, 0.6), 1.2)
            L.add(SEND, t0, L.pad([ch[0] + 24, ch[2] + 24], bar + 0.05, 2500, 0.8), 0.3)
            for e in range(16):
                m = [ch[0], ch[2], ch[1], ch[2]][e % 4]
                L.add(HM, t0 + e * beat / 4, L.strings(m), (0.25 + 0.55 * k) * (1.3 if full else 1), (-0.3 if e % 2 else 0.3))
            if full and not outro:
                L.add(DR, t0, L.tom(70), 0.7)
                L.add(DR, t0 + beat * 1.5, L.tom(90), 0.45)
                L.add(DR, t0 + beat * 2, L.kick(True), 0.6)
                L.add(BS, t0, L.bass(ch[0] - 12, bar * 0.9), 0.5)
                for q in range(8):
                    L.add(DR, t0 + q * beat / 2 + beat / 4, L.hat(), 0.18, 0.4)
        elif style == "pulse":
            L.add(HM, t0, L.pad(ch[:3], bar + 0.05, 900 + 1400 * full, 0.3), 0.8)
            for e in range(16):
                L.add(BS, t0 + e * beat / 4, L.bass(ch[0] - 12, beat / 4 * 0.8), (0.25 + 0.4 * k) * (1 if e % 4 else 1.4))
                if e % 2 == 0:
                    L.add(HM, t0 + e * beat / 4, L.strings(ch[(e // 2) % 4] + 12, 0.09), 0.3 + 0.3 * full, (-0.4 if e % 4 else 0.4))
            if full and not outro:
                for q in range(4):
                    L.add(DR, t0 + q * beat, L.kick(), 0.8)
                    if q % 2:
                        L.add(DR, t0 + q * beat, L.snare(), 0.4)
                for e in range(16):
                    L.add(DR, t0 + e * beat / 4, L.hat(), 0.12 + 0.1 * (e % 2 == 0), 0.3)
        elif style == "piano":
            L.add(HM, t0, L.pad(ch, bar + 0.05, 1100, 0.8), 0.7)
            for e in range(8):
                m = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[3] + 12, ch[2] + 24, ch[3] + 12, ch[2] + 12, ch[1] + 12][e]
                L.add(HM, t0 + e * beat / 2, L.piano(m, 1.6, 0.9), 0.9, (-0.2 if e % 2 else 0.2))
                L.add(SEND, t0 + e * beat / 2, L.piano(m, 1.6), 0.35)
            L.add(HM, t0, L.piano(ch[0], 2.5, 1.0), 0.8)
            if full and not outro:
                for q in range(4):
                    L.add(DR, t0 + q * beat, L.kick(), 0.45)
                    if q % 2:
                        L.add(DR, t0 + q * beat, L.clap(), 0.35)
                L.add(BS, t0, L.bass(ch[0] - 12, bar * 0.9), 0.4)
    # Outro-Akkord
    L.add(HM, end, L.pad([r0 + 12, r0 + 19, r0 + 24, r0 + 28], total - end + 0.4, 1800, 0.3), 1.0)
    L.add(SEND, end, L.shimmer(3.0), 1.0)
    # Aufbau vor dem Drop
    if 2.0 < drop < total - 2:
        L.add(SEND, drop - 0.6, L.revswell(0.6), 1.0)
        L.add(DR, drop - 1.8, L.riser(1.8, 8000), 0.5)
    # Pausen (harter Stopp)
    def cut(B, a, b, fade=0.012):
        i, j, f = int(a * L.SR), int(b * L.SR), int(fade * L.SR)
        g = np.ones(N)
        g[i:i + f] = np.linspace(1, 0, len(g[i:i + f]))
        g[i + f:j] = 0
        g[j:j + f] = np.linspace(0, 1, len(g[j:j + f]))
        return B * g[:, None]
    for a, b in quiet:
        HM, DR, BS, SEND = (cut(x, a, b) for x in (HM, DR, BS, SEND))
    wet = L.verb(SEND + HM * 0.25, L.IR_L)
    mix = HM + DR * 0.9 + BS * 0.8 + wet * 0.5
    # Pumpen auf dem Kick
    if style in ("groove", "house", "pulse"):
        g = np.ones(N)
        for b in range(nb * 4):
            t = b * beat
            if t < drop or t > end:
                continue
            i = int(t * L.SR); n = int(0.2 * L.SR)
            seg = g[i:i + n]
            seg *= 1 - 0.35 * np.exp(-np.arange(len(seg)) / L.SR / 0.08)
        mix = HM * g[:, None] + DR * 0.9 + BS * 0.8 * g[:, None] + wet * 0.5 * g[:, None]
    for h in hits:
        L.add(mix, h, L.impact(2.2, 0.9), 0.6)
    return mix / (np.abs(mix).max() + 1e-9) * 0.7


SFX = {
    "whoosh": lambda: L.whoosh(0.6),
    "whoosh_low": lambda: L.whoosh(0.9),
    "impact": lambda: L.impact(2.0, 1.0),
    "braam": lambda: L.braam(33, 2.4),
    "click": L.uiclick,
    "pop": L.pop,
    "key": L.key,
    "confirm": L.confirm,
    "notif": L.notif,
    "bonk": L.bonk,
    "chime": L.chime,
    "shimmer": lambda: L.shimmer(2.5),
    "ding": L.softding,
    "tick": L.tick,
    "printer": lambda: L.printer(2.5, 0.8),
    "rustle": lambda: L.rustle(0.6),
    "stop": L.stopclick,
    "poweroff": L.poweroff,
    "clock": L.clock,
    "vib": lambda: L.vib(0.4),
    "riser": lambda: L.riser(1.5, 8000),
}


def sfx(total, events, seed=5):
    L.init(total + 0.5, seed)
    B = L.Z()
    for t, name, g in events:
        if name in SFX and 0 <= t < total:
            L.add(B, t, SFX[name](), g, float(np.sin(t * 3.1)) * 0.3)
    wet = L.verb(B, L.IR_S)
    return B + wet * 0.25
