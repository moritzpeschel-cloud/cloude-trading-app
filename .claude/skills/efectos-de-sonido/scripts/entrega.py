#!/usr/bin/env python3
"""Paso 6 del flujo: mide el MP4 final, revisa la pista de efectos y arma la carpeta de entrega.

  python3 entrega.py VIDEO_ORIGINAL.mp4 RESULT/video_sfx.mp4 --salida CARPETA [--objetivo -14] [--techo -1]

Lee los archivos que deja Real SFX junto al MP4 (<stem>_sfx_track.wav, <stem>_resolved_cues.json,
<stem>_cue_report.md), corre su crítica para la lista de escucha y escribe en CARPETA: el MP4, el WAV de efectos,
cues.csv, cues.json, CREDITOS.md, creditos.csv, mediciones.json y REPORTE.md. Solo biblioteca estándar + ffmpeg.
"""
import argparse
import csv
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

REAL_SFX = Path.home() / ".claude" / "skills" / "real-sfx"
SONIDOS = Path(os.environ.get("SFX_RAIZ", Path.home() / "Documents" / "Sonidos SFX"))


def ffprobe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                        "format=duration:stream=codec_type,width,height,r_frame_rate,avg_frame_rate,duration,start_time",
                        "-of", "json", str(path)], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"ffprobe no pudo leer {path}: {r.stderr.strip()[-300:]}")
    d = json.loads(r.stdout)
    v = next((s for s in d.get("streams", []) if s.get("codec_type") == "video"), {})
    a = next((s for s in d.get("streams", []) if s.get("codec_type") == "audio"), {})
    return {"duracion": float(d.get("format", {}).get("duration") or 0), "ancho": v.get("width"),
            "alto": v.get("height"), "fps": v.get("r_frame_rate"), "fps_medio": v.get("avg_frame_rate"),
            "audio_inicio": float(a.get("start_time") or 0) if a else None}


def sonoridad(path, mono=False):
    """LUFS integrados y pico real (dBTP) con el filtro ebur128 de ffmpeg."""
    # la suma en mono va a los dos canales: así se compara con el mismo número de canales y solo pesa lo que se cancela
    af = ("pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1," if mono else "") + "ebur128=peak=true"
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-vn", "-af", af, "-f", "null", "-"],
                       capture_output=True, text=True)
    resumen = r.stderr[r.stderr.rfind("Summary:"):] if "Summary:" in r.stderr else ""
    i = re.search(r"I:\s+(-?[\d.]+|-inf) LUFS", resumen)
    tp = re.search(r"True peak:\s+Peak:\s+(-?[\d.]+|-inf) dBFS", resumen)
    num = lambda m: None if not m or m.group(1) == "-inf" else float(m.group(1))
    return {"lufs": num(i), "dbtp": num(tp)}


def biblioteca_de(archivo):
    """(biblioteca, ruta relativa) si el archivo vive en Sonidos SFX."""
    p = Path(archivo)
    for lib in ("openverse", "generados"):
        raiz = SONIDOS / lib
        try:
            return lib, p.resolve().relative_to(raiz.resolve()).as_posix()
        except ValueError:
            continue
    return None, None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("original")
    ap.add_argument("final")
    ap.add_argument("--salida", required=True)
    ap.add_argument("--objetivo", type=float, default=-14.0, help="LUFS integrados objetivo (−14 para reel)")
    ap.add_argument("--techo", type=float, default=-1.0, help="pico real máximo en dBTP")
    ap.add_argument("--plan", help="cues_plan.csv del paso 1 (columnas id, t_s, accion_visible, prioridad): pone "
                                   "sus ID y acciones en la hoja, porque Real SFX no los conserva")
    a = ap.parse_args()
    plan = []
    if a.plan:
        with open(a.plan, encoding="utf-8") as fh:
            plan = [r for r in csv.DictReader(fh) if r.get("t_s")]

    final = Path(a.final)
    stem = final.with_suffix("")
    sfx_wav = Path(f"{stem}_sfx_track.wav")
    resueltos = Path(f"{stem}_resolved_cues.json")
    for f in (final, sfx_wav, resueltos):
        if not f.exists():
            sys.exit(f"falta {f}: corre antes mix.py de Real SFX con --out {final}")
    salida = Path(a.salida)
    salida.mkdir(parents=True, exist_ok=True)

    # 1. el master conserva duración, encuadre y velocidad
    o, m, w = ffprobe(a.original), ffprobe(final), ffprobe(sfx_wav)
    frame = 1.0 / eval(o["fps"].replace("/", "/1.0/")) if o.get("fps") and o["fps"] != "0/0" else 1 / 30
    revisiones = {
        "duracion_igual": abs(o["duracion"] - m["duracion"]) <= frame,
        "encuadre_igual": (o["ancho"], o["alto"]) == (m["ancho"], m["alto"]),
        "fps_igual": o["fps"] == m["fps"],
        "fps_variable": o["fps"] != o["fps_medio"],
        "sfx_empieza_en_0": (w["audio_inicio"] or 0) == 0,
        "sfx_dura_lo_mismo": abs(w["duracion"] - o["duracion"]) <= frame,
    }

    # 2. sonoridad del MP4 codificado, en estéreo y en mono
    est, mon = sonoridad(final), sonoridad(final, mono=True)
    perdida_mono = None if est["lufs"] is None or mon["lufs"] is None else round(est["lufs"] - mon["lufs"], 1)
    medidas = {"lufs_integrados": est["lufs"], "pico_real_dbtp": est["dbtp"], "lufs_mono": mon["lufs"],
               "perdida_en_mono_db": perdida_mono, "objetivo_lufs": a.objetivo, "techo_dbtp": a.techo,
               "original": o, "final": m, "pista_sfx": w, "revisiones": revisiones}

    # 3. hoja de cues con fuentes y licencias
    datos = json.loads(resueltos.read_text(encoding="utf-8"))
    cred = {}
    cp = SONIDOS / "openverse" / "creditos.json"
    if cp.exists():
        cred = json.loads(cp.read_text(encoding="utf-8"))
    gen = {}
    gp = SONIDOS / "generados" / "generados.json"
    if gp.exists():
        gen = json.loads(gp.read_text(encoding="utf-8"))
    fps = eval(o["fps"].replace("/", "/1.0/")) if o.get("fps") and o["fps"] != "0/0" else None
    filas, usados_ov, generados = [], {}, []
    for c in sorted(datos.get("cues", []), key=lambda x: x.get("t", 0)):
        lib, rel = biblioteca_de(c.get("source_file") or c.get("file") or "")
        info = cred.get(rel, {}) if lib == "openverse" else {}
        es_gen = lib == "generados"
        del_plan = min(plan, key=lambda r: abs(float(r["t_s"]) - c.get("t", 0)), default=None)
        if del_plan and abs(float(del_plan["t_s"]) - c.get("t", 0)) > 0.05:
            del_plan = None
        fila = {
            "cue": del_plan["id"] if del_plan else c.get("label", ""),
            "accion": del_plan.get("accion_visible", "") if del_plan else "",
            "prioridad": del_plan.get("prioridad", "") if del_plan else "",
            "t_s": round(c.get("t", 0), 3),
            "fotograma": round(c["t"] * fps) if fps and c.get("t") is not None else "",
            "familia": c.get("role", ""), "ancla": c.get("anchor", ""),
            "inicio_archivo_s": round(c.get("start", 0) or 0, 3),
            "ganancia_db": c.get("gain_applied_db", ""), "tono_st": c.get("pitch", 0),
            "archivo": Path(c.get("source_file") or c.get("file") or c.get("uisfx") or "").name,
            "biblioteca": lib or c.get("source", ""),
            "generado": "sí" if es_gen or c.get("source") == "uisfx" else "no",
            "titulo": info.get("titulo", ""), "autor": info.get("autor", ""),
            "licencia": (f"{info.get('licencia', '')} {info.get('version', '')}".strip() if info else
                         (gen.get(Path(rel or "").name, {}).get("licencia", "") if es_gen else
                          ("CC0 (uisfx)" if c.get("source") == "uisfx" else ""))),
            "origen": info.get("origen", ""),
        }
        if es_gen:
            receta = gen.get(Path(rel).name, {}).get("receta", "")
            fila["titulo"] = receta
            generados.append(fila)
        if info:
            usados_ov[rel] = info
        filas.append(fila)
    with open(salida / "cues.csv", "w", newline="", encoding="utf-8") as fh:
        wr = csv.DictWriter(fh, fieldnames=list(filas[0]) if filas else ["cue"])
        wr.writeheader()
        wr.writerows(filas)
    (salida / "cues.json").write_text(json.dumps(filas, ensure_ascii=False, indent=2), encoding="utf-8")

    # 4. créditos solo de lo usado
    atr = [v for v in usados_ov.values() if v.get("pide_atribucion")]
    lin = ["# Créditos y licencias de los efectos de sonido", ""]
    if atr:
        lin += ["## Créditos obligatorios (pégalos en la descripción)", ""]
        lin += [f"- \"{v['titulo']}\" de {v['autor']} ({v['origen']}), licencia CC {v['licencia'].upper()} "
                f"{v['version']} ({v['url_licencia']})" for v in atr] + [""]
    else:
        lin += ["Ningún sonido usado pide crédito (todos CC0, dominio público o generados).", ""]
    lin += ["## Sonidos de Openverse", ""]
    lin += [f"- `{k}`: \"{v['titulo']}\" · {v['autor']} · {v['licencia']} {v['version']} · {v['origen']} · "
            f"{v['url_licencia']}" for k, v in usados_ov.items()] or ["- ninguno"]
    if generados:
        lin += ["", "## Generados con Earshot (banco MIT, sin crédito obligatorio)", ""]
        lin += [f"- {g['cue']} a {g['t_s']} s: `{g['archivo']}` ({g['titulo']})" for g in generados]
    (salida / "CREDITOS.md").write_text("\n".join(lin) + "\n", encoding="utf-8")
    with open(salida / "creditos.csv", "w", newline="", encoding="utf-8") as fh:
        wr = csv.writer(fh)
        wr.writerow(["archivo", "titulo", "autor", "licencia", "version", "url_licencia", "origen", "pide_atribucion"])
        for k, v in usados_ov.items():
            wr.writerow([k, v["titulo"], v["autor"], v["licencia"], v["version"], v["url_licencia"], v["origen"],
                         v["pide_atribucion"]])

    # 5. lista de escucha de la crítica de Real SFX
    escucha = []
    r = subprocess.run([sys.executable, str(REAL_SFX / "scripts" / "critique.py"), str(resueltos), str(sfx_wav),
                        "--json"], capture_output=True, text=True, cwd=str(REAL_SFX))
    try:
        crit = json.loads(r.stdout.strip().splitlines()[-1])
        escucha = crit.get("listen", [])
        medidas["critica"] = {"ejes": crit.get("axes"), "veredicto": crit.get("verdict")}
    except (IndexError, json.JSONDecodeError):
        medidas["critica"] = {"error": (r.stderr or r.stdout)[-300:]}

    # 6. copia de entregables y reporte
    for f in (final, sfx_wav):
        shutil.copy2(f, salida / f.name)
    informe = Path(f"{stem}_cue_report.md")
    if informe.exists():
        shutil.copy2(informe, salida / informe.name)
    (salida / "mediciones.json").write_text(json.dumps(medidas, ensure_ascii=False, indent=2), encoding="utf-8")

    def ok(b):
        return "✓" if b else "✗"
    l_ok = est["lufs"] is not None and abs(est["lufs"] - a.objetivo) <= 1.0
    tp_ok = est["dbtp"] is not None and est["dbtp"] <= a.techo
    rep = [f"# Reporte de sonido: {final.name}", "",
           "## Mediciones del MP4 codificado", "",
           f"- Sonoridad integrada: **{est['lufs']} LUFS** (objetivo {a.objetivo}) {ok(l_ok)}",
           f"- Pico real: **{est['dbtp']} dBTP** (techo {a.techo}) {ok(tp_ok)}",
           f"- En mono: {mon['lufs']} LUFS, pierde {perdida_mono} dB "
           f"{'(bien: menos de 3 dB)' if perdida_mono is not None and perdida_mono < 3 else '(revisar: algo se cancela)'}",
           f"- Duración {m['duracion']:.3f} s contra {o['duracion']:.3f} s del original {ok(revisiones['duracion_igual'])}; "
           f"encuadre {m['ancho']}x{m['alto']} {ok(revisiones['encuadre_igual'])}; fps {m['fps']} {ok(revisiones['fps_igual'])}",
           f"- Pista de efectos: empieza en 0 {ok(revisiones['sfx_empieza_en_0'])}, dura {w['duracion']:.3f} s "
           f"{ok(revisiones['sfx_dura_lo_mismo'])}", ""]
    if not l_ok and est["lufs"] is not None and est["lufs"] < a.objetivo:
        rep += [f"La mezcla queda {a.objetivo - est['lufs']:.1f} dB por debajo del objetivo. Si el video solo tiene "
                "efectos, es normal: subirla más exigiría limitar fuerte los golpes. Con voz o música se alcanza.", ""]
    rep += [f"## Cues ({len(filas)}, {len(generados)} generados)", ""]
    rep += [f"- {f['cue']} · {f['t_s']} s · {f['accion'] or f['familia']} · {f['familia']} · `{f['archivo']}`"
            f"{' · **generado**' if f['generado'] == 'sí' else ''}" for f in filas] + [""]
    rep += ["## Momentos para escuchar (auriculares y altavoz de teléfono)", ""]
    rep += [f"- {e['t']:.2f} s · {e['label']}: {e['why']}. Escucha: {e['ask']}" for e in escucha] or \
        ["- La crítica no marcó momentos."]
    rep += ["", "Nadie ha escuchado esta mezcla: las medidas son de Real SFX, Earshot y ffmpeg."]
    (salida / "REPORTE.md").write_text("\n".join(rep) + "\n", encoding="utf-8")

    print(json.dumps({"salida": str(salida), "lufs": est["lufs"], "dbtp": est["dbtp"], "perdida_mono_db": perdida_mono,
                      "cues": len(filas), "generados": len(generados), "piden_credito": len(atr),
                      "revisiones": revisiones}, ensure_ascii=False))


if __name__ == "__main__":
    main()
