"""Billfix Studio – baut aus einer Story-Datei (stories/<id>.json) ein fertiges MP4.

  python3 tools/build.py stories/2026-12-10-morgen.json [--draft]

Ablauf: Sprecher → Szenen-Timing aus der Sprechdauer → Untertitel → UI-Aufnahmen →
Musik + Soundeffekte → Mischung (−14 LUFS) → Remotion-Render → Prüfbilder.
Ergebnis: out/<id>.mp4, out/<id>_check.jpg (Kontaktabzug), out/<id>.json (Metadaten).
"""
import json, os, re, shutil, subprocess, sys
import numpy as np, scipy.io.wavfile as W

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
RM = os.path.join(ROOT, "remotion")
RUN = os.path.join(RM, "public", "run")
OUT = os.path.join(ROOT, "out")
sys.path.insert(0, HERE)
import voice as V, score as S, audiolib as L  # noqa: E402

FPS = 24
SR = 48000
CHROME = "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell"

# Abschnitte in assets/ui.html (Sekunden auf der UI-Zeitachse)
UISEG = {
    "open": (0.0, 2.9), "overview": (2.7, 5.2), "invoice": (5.3, 7.7), "qr": (7.2, 8.6),
    "zugferd": (8.55, 10.4), "dunning": (11.2, 14.2), "customers": (14.35, 17.3), "taxoffice": (17.5, 21.0),
}

# Wann innerhalb einer Szene etwas erscheint (spiegelt scenes.tsx → spread())
def spread(i, k, dur, a, b):
    return a * dur if k <= 1 else (a + (b - a) * i / (k - 1)) * dur


def chunks(text, maxw=5, maxc=30):
    """Untertitel in kurze Stücke teilen, Satzzeichen bevorzugt."""
    words = text.split()
    out, cur = [], []
    for w in words:
        cur.append(w)
        s = " ".join(cur)
        if len(cur) >= maxw or len(s) >= maxc or re.search(r"[.!?:;,–]$", w.replace("*", "")):
            out.append(s); cur = []
    if cur:
        out.append(" ".join(cur))
    # Ein-Wort-Reste an das vorige Stück hängen
    res = []
    for c in out:
        if res and len(c.split()) == 1 and len(res[-1]) + len(c) < 34 and not re.search(r"[.!?]$", res[-1].replace("*", "")):
            res[-1] += " " + c
        else:
            res.append(c)
    # offene *Markierungen* pro Stück schließen
    fixed = []
    for c in res:
        if c.count("*") % 2:
            c = c + "*" if c.rfind("*") > c.find(" ") else c
            if c.count("*") % 2:
                c = c.replace("*", "")
        fixed.append(c)
    return fixed


def sh(cmd, **kw):
    print("+", " ".join(cmd) if isinstance(cmd, list) else cmd, flush=True)
    subprocess.run(cmd, check=True, **kw)


def build(story_path, draft=False):
    st = json.load(open(story_path))
    sid = st["id"]
    work = os.path.join(OUT, "work", sid)
    shutil.rmtree(work, ignore_errors=True)
    os.makedirs(work, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    scenes = st["scenes"]

    # 1) Sprecher
    vo_idx = [i for i, s in enumerate(scenes) if s.get("vo")]
    tempo = st.get("tempo", 1.05)
    for attempt in range(3):
        vres = V.voice([scenes[i]["vo"] for i in vo_idx], os.path.join(work, "vo"), st.get("voice", "pavoque"), tempo)
        vdur = {i: d for i, (p, d) in zip(vo_idx, vres)}
        vpath = {i: p for i, (p, d) in zip(vo_idx, vres)}
        # 2) Szenendauer
        t = 0.0
        timeline = []
        for i, s in enumerate(scenes):
            lead = s.get("lead", 0.12)
            d = max(s.get("min", 1.6), vdur.get(i, 0) + lead + s.get("hold", 0.25)) if i in vdur else s.get("dur", 2.5)
            if "dur" in s and i in vdur:
                d = max(d, s["dur"])
            timeline.append((t, d, lead))
            t += d
        total = t
        if total > 50 and tempo < 1.16:
            tempo = min(1.16, tempo * total / 49.5)
            print(f"zu lang ({total:.1f}s) → tempo {tempo:.3f}")
            continue
        break
    if total < 30:
        # zu kurz: Halte-Zeiten gleichmäßig strecken
        extra = (30.5 - total) / len(scenes)
        t = 0.0
        tl2 = []
        for (a, d, lead) in timeline:
            tl2.append((t, d + extra, lead)); t += d + extra
        timeline, total = tl2, t
    total = round(total, 3)
    print(f"Gesamtlänge {total:.2f}s, tempo {tempo:.3f}")

    # 3) Sprachspur + Untertitel
    vo = np.zeros(int((total + 0.5) * SR))
    caps = []
    for i in vo_idx:
        a, d, lead = timeline[i]
        sr, x = W.read(vpath[i])
        x = x.astype(float) / 32768
        j = int((a + lead) * SR)
        vo[j:j + len(x)] += x[: len(vo) - j]
        parts = chunks(scenes[i]["vo"])
        L_ = sum(len(p) for p in parts)
        c0 = a + lead
        for p in parts:
            c1 = c0 + vdur[i] * len(p) / L_
            caps.append([round(c0, 3), round(c1 + 0.08, 3), p])
            c0 = c1
    W.write(os.path.join(work, "vo.wav"), SR, (vo * 32767).astype(np.int16))

    # 4) UI-Aufnahmen
    shutil.rmtree(RUN, ignore_errors=True)
    os.makedirs(RUN, exist_ok=True)
    jobs = []
    for i, s in enumerate(scenes):
        if s["type"] == "ui":
            seg = s["props"]["seg"]
            a, b = UISEG[seg]
            n = max(2, int(round(timeline[i][1] * FPS)))
            key = f"{seg}_{i}"
            s["props"]["seg_dir"] = key
            jobs.append({"seg": seg, "t0": a, "t1": b, "n": n, "out": os.path.join(RUN, "ui", key)})
    if jobs:
        jf = os.path.join(work, "ui_jobs.json")
        json.dump(jobs, open(jf, "w"))
        env = dict(os.environ, NODE_PATH=subprocess.run(["npm", "root", "-g"], capture_output=True, text=True).stdout.strip().strip(","))
        sh(["node", os.path.join(HERE, "ui_capture.js"), jf], env=env)

    # 5) Soundeffekte aus Szenentyp und Übergang
    ev = []
    for i, s in enumerate(scenes):
        a, d, lead = timeline[i]
        tr = s.get("tr", "cut")
        p = s.get("props", {})
        if i > 0:
            ev.append((a - 0.05, {"whip": "whoosh", "zoom": "whoosh_low", "slide": "whoosh", "blur": "whoosh_low", "flash": "impact", "cut": "click"}[tr], 0.5 if tr != "flash" else 0.8))
        ty = s["type"]
        if ty == "chat":
            for k in range(len(p.get("msgs", []))):
                ev.append((a + spread(k, len(p["msgs"]), d, 0.12, 0.78), "pop", 0.7))
        elif ty == "notifs":
            for k in range(len(p.get("items", []))):
                ev.append((a + spread(k, len(p["items"]), d, 0.15, 0.75), "notif", 0.9))
        elif ty == "bank":
            for k in range(len(p.get("rows", []))):
                ev.append((a + spread(k, len(p["rows"]), d, 0.1, 0.6), "click", 0.6))
        elif ty == "calendar":
            M = len(p.get("months", [])) or 12
            for k in range(M):
                ev.append((a + 0.15 + k / M * d * 0.7, "bonk", 0.5))
        elif ty == "checklist":
            for k in range(len(p.get("items", []))):
                ev.append((a + spread(k, len(p["items"]), d, 0.12, 0.72), "pop", 0.6))
        elif ty == "counter":
            e = min(d - 0.25, 2.2)
            for k in range(int((e - 0.35) * 14)):
                ev.append((a + 0.35 + k / 14, "tick", 0.5))
            ev.append((a + e, "impact", 0.5))
        elif ty == "price":
            ev.append((a, "impact", 0.9)); ev.append((a, "braam", 0.5))
        elif ty == "stamp":
            ev.append((a + 0.25, "bonk", 1.0)); ev.append((a + 0.25, "impact", 0.5))
        elif ty == "typewriter":
            n = len(p.get("text", ""))
            for k in range(0, n, 2):
                ev.append((a + 0.1 + k / max(1, n) * d * 0.6, "key", 0.6))
        elif ty == "receipt":
            ev.append((a, "printer", 0.9))
        elif ty in ("brand", "endcard"):
            ev.append((a + 0.05, "chime", 1.0)); ev.append((a, "shimmer", 0.7))
        elif ty == "ui":
            for k in range(3):
                ev.append((a + d * (0.3 + 0.25 * k), "click", 0.5))
        elif ty == "weather":
            ev.append((a + 0.1, "whoosh_low", 0.5))
            for k in range(len(p.get("items", []))):
                ev.append((a + spread(k, len(p["items"]), d, 0.2, 0.7), "pop", 0.6))
        elif ty == "question":
            ev.append((a + 0.62 * d, "confirm", 0.8))
        for e in s.get("sfx", []):
            ev.append((a + e.get("at", 0), e["name"], e.get("gain", 0.8)))

    # 6) Musik
    m = st.get("music", {})
    starts = {s["type"]: timeline[i][0] for i, s in reversed(list(enumerate(scenes)))}
    drop = m.get("drop_at")
    if drop is None:
        for key in ("brand", "ui", "checklist", "price"):
            if key in starts:
                drop = starts[key]; break
    hits = [timeline[i][0] for i, s in enumerate(scenes) if s["type"] in ("price",)]
    quiet = [tuple(q) for q in m.get("quiet", [])]
    endt = starts.get("endcard", total - 3)
    mus = S.music(total, m.get("style", "groove"), m.get("bpm", 100), m.get("root", 57), m.get("seed", 1), drop, hits, quiet, endt)
    fx = S.sfx(total, ev, m.get("seed", 1) + 7)
    W.write(os.path.join(work, "music.wav"), SR, (mus * 32767).astype(np.int16))
    W.write(os.path.join(work, "sfx.wav"), SR, (np.clip(fx, -1, 1) * 32767).astype(np.int16))

    # 7) Mischung
    mix = os.path.join(RUN, "mix.wav")
    fc = (
        "[0:a]aformat=channel_layouts=stereo,highpass=f=80,equalizer=f=3000:t=q:w=1:g=3,"
        "acompressor=threshold=-20dB:ratio=3:attack=5:release=80:makeup=4,volume=1.6,asplit=2[vo][sc];"
        "[1:a]volume=0.55[mu];[mu][sc]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=300[duck];"
        "[2:a]volume=0.9[fx];[vo][duck][fx]amix=inputs=3:normalize=0:duration=longest,"
        f"atrim=0:{total},alimiter=limit=0.9,loudnorm=I=-14:TP=-1.5:LRA=11[out]"
    )
    sh(["ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(work, "vo.wav"), "-i", os.path.join(work, "music.wav"), "-i", os.path.join(work, "sfx.wav"),
        "-filter_complex", fc, "-map", "[out]", "-ar", "48000", mix])

    # 8) Props für Remotion
    specs = []
    for i, s in enumerate(scenes):
        a, d, lead = timeline[i]
        pr = dict(s.get("props", {}))
        if s["type"] == "ui":
            pr["seg"] = pr["seg"]
            pr["frames"] = max(2, int(round(d * FPS)))
            pr["dir"] = pr.pop("seg_dir")
        bg = s.get("bg", "grad")
        specs.append({"type": s["type"], "from": round(a, 3), "dur": round(d, 3), "props": pr, "bg": bg, "tr": s.get("tr", "cut"), "dim": s.get("dim", 0.35)})
    for bgf in {s.get("bg", "")[6:] for s in scenes if s.get("bg", "").startswith("plate:")}:
        src = os.path.join(ROOT, "assets", bgf)
        dst = os.path.join(RM, "public", bgf)
        if os.path.exists(src) and not os.path.exists(dst):
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy(src, dst)
    props = {"total": total, "palette": st.get("palette", "night"), "scenes": specs, "caps": caps, "audio": "run/mix.wav", "grain": 0.09}
    pj = os.path.join(work, "props.json")
    json.dump(props, open(pj, "w"), ensure_ascii=False, indent=1)

    # 9) Render
    mp4 = os.path.join(OUT, f"{sid}.mp4")
    cmd = ["npx", "remotion", "render", "Spot", mp4, f"--props={pj}", "--crf=" + ("28" if draft else "18"), "--audio-codec=aac", "--audio-bitrate=192k", "--concurrency=4", "--log=warn"]
    if os.path.exists(CHROME):
        cmd.append(f"--browser-executable={CHROME}")
    sh(cmd, cwd=RM)

    # 10) Prüfung
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4], capture_output=True, text=True).stdout)
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", mp4], capture_output=True, text=True).stdout.strip().strip(",")
    times = [min(total - 0.2, timeline[i][0] + timeline[i][1] * 0.75) for i in range(len(scenes))]
    tiles = os.path.join(work, "tiles")
    os.makedirs(tiles, exist_ok=True)
    for k, tt in enumerate(times):
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{tt:.2f}", "-i", mp4, "-frames:v", "1", "-vf", "scale=270:480", os.path.join(tiles, f"{k:02d}.jpg")])
    cols = min(6, len(times))
    rows = (len(times) + cols - 1) // cols
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(tiles, "%02d.jpg"), "-vf", f"tile={cols}x{rows}", "-frames:v", "1", os.path.join(OUT, f"{sid}_check.jpg")])
    meta = {"id": sid, "duration": round(dur, 2), "size": probe, "scenes": len(scenes), "mp4": mp4, "tempo": tempo,
            "vo_text": " ".join(s["vo"].replace("*", "") for s in scenes if s.get("vo"))}
    json.dump(meta, open(os.path.join(OUT, f"{sid}.json"), "w"), ensure_ascii=False, indent=1)
    ok = 29.5 <= dur <= 50.5 and probe == "1080,1920"
    print(json.dumps(meta, ensure_ascii=False))
    print("PRÜFUNG", "OK" if ok else "FEHLER")
    return ok


if __name__ == "__main__":
    sys.exit(0 if build(sys.argv[1], "--draft" in sys.argv) else 1)
