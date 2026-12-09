"""Billfix Studio – Sprecher. Erzeugt pro Zeile drei Piper-Takes, wählt den lebendigsten
(größter Tonhöhenumfang ohne Sprünge), schneidet Stille ab und gibt 48-kHz-WAVs zurück.

voice(lines, outdir, speaker="pavoque", tempo=1.05) -> [(pfad, dauer_s), ...]
"""
import os, subprocess, sys, tarfile, urllib.request, json
import numpy as np, scipy.io.wavfile as W

CACHE = os.path.expanduser("~/.cache/billfix-voices")
VOICES = {
    # Name: (Archiv bei sherpa-onnx, Modell-Datei, length_scale)
    "pavoque": ("vits-piper-de_DE-pavoque-low", "de_DE-pavoque-low.onnx", 0.9),
    "karlsson": ("vits-piper-de_DE-karlsson-low", "de_DE-karlsson-low.onnx", 0.92),
    "thorsten": ("vits-piper-de_DE-thorsten-high", "de_DE-thorsten-high.onnx", 0.95),
}
URL = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/{}.tar.bz2"


def model(speaker):
    arc, onnx, ls = VOICES[speaker]
    p = os.path.join(CACHE, arc, onnx)
    if not os.path.exists(p):
        os.makedirs(CACHE, exist_ok=True)
        tb = os.path.join(CACHE, arc + ".tar.bz2")
        print("lade Stimme", speaker, file=sys.stderr)
        urllib.request.urlretrieve(URL.format(arc), tb)
        with tarfile.open(tb) as t:
            t.extractall(CACHE, filter="data")
        os.remove(tb)
    return p, ls


def f0(x, sr):
    fr = int(0.04 * sr); hop = int(0.01 * sr); out = []
    for i in range(0, len(x) - fr, hop):
        s = x[i:i + fr] * np.hanning(fr)
        if np.sqrt((s ** 2).mean()) < 0.02:
            continue
        ac = np.correlate(s, s, "full")[fr - 1:]
        lo, hi = int(sr / 300), int(sr / 70)
        k = lo + np.argmax(ac[lo:hi])
        if ac[k] / ac[0] > 0.45:
            out.append(sr / k)
    return np.array(out)


def score(path):
    sr, x = W.read(path)
    x = x.astype(float) / 32768
    p = f0(x[::2], sr // 2)
    if len(p) < 5:
        return -9
    st = 12 * np.log2(p / np.median(p))
    jit = (np.abs(np.diff(st)) > 4).mean()
    return np.percentile(st, 95) - np.percentile(st, 5) - 25 * jit


def tts(text, out, speaker, ls, noise, nw):
    m, _ = model(speaker)
    subprocess.run(
        [sys.executable, "-m", "piper", "-m", m, "--length-scale", str(ls), "--noise-scale", str(noise), "--noise-w-scale", str(nw), "-f", out],
        input=text.encode(), check=True, capture_output=True,
    )


def clean(text):
    return text.replace("*", "").replace("€", " Euro").replace("%", " Prozent").replace("&", " und ")


def voice(lines, outdir, speaker="pavoque", tempo=1.05):
    os.makedirs(outdir, exist_ok=True)
    _, ls = model(speaker)
    res = []
    for i, line in enumerate(lines):
        takes = []
        for j, (nz, nw) in enumerate(((0.75, 0.9), (0.85, 1.0), (0.667, 0.8))):
            p = os.path.join(outdir, f"l{i:02d}{'abc'[j]}.wav")
            tts(clean(line), p, speaker, ls, nz, nw)
            takes.append((score(p), p))
        best = max(takes)[1]
        out = os.path.join(outdir, f"v{i:02d}.wav")
        af = f"silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,atempo={tempo},aresample=48000"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", best, "-af", af, "-ac", "1", out], check=True)
        sr, x = W.read(out)
        res.append((out, len(x) / sr))
    return res


if __name__ == "__main__":
    r = voice(sys.argv[2:], sys.argv[1])
    print(json.dumps(r, indent=1))
