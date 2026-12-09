#!/usr/bin/env python3
"""Busca y baja efectos de sonido de Openverse a la biblioteca que usa Real SFX, con su licencia registrada.

Solo usa la biblioteca estándar de Python. La API pública de Openverse no pide cuenta.

  buscar     python3 openverse.py buscar "soft pop" [--licencia cc0|by|comercial] [--max-seg 3] [-n 10]
  bajar      python3 openverse.py bajar ID --tipo pop [--cue C03]
  creditos   python3 openverse.py creditos [--salida carpeta]      # CREDITOS.md + creditos.csv de lo usado

La biblioteca vive en ~/Documents/Sonidos SFX/openverse (cámbiala con SFX_BIBLIOTECA). Cada sonido se guarda en
<tipo>/ov-<id>-<titulo>.<ext>; catalog.json le dice a Real SFX de qué tipo es y creditos.json guarda título, autor,
página de origen, licencia y URL de la licencia.
"""
import argparse
import csv
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://api.openverse.org/v1/audio/"
AGENTE = "efectos-de-sonido-skill/1.0 (Claude Code)"
BIBLIOTECA = Path(os.environ.get("SFX_BIBLIOTECA", Path.home() / "Documents" / "Sonidos SFX" / "openverse"))
# Tipos que entiende el catálogo de Real SFX (PACK_TYPE_ROLES en real-sfx/scripts/common.py).
TIPOS = ("whoosh", "impact", "riser", "pop", "chime", "ui", "click", "typing", "error", "camera", "paper", "glass",
         "cartoon", "foley", "water", "ambience", "glitch", "scifi", "other")
# Licencias que permiten uso comercial sin cláusula NC. "by" y "by-sa" piden atribución.
SIN_ATRIBUCION = {"cc0", "pdm"}
COMERCIALES = {"cc0", "pdm", "by", "by-sa"}
NO_EFECTOS = {"pronunciation", "music", "podcast", "audiobook", "news"}


def pedir(url, intentos=3):
    for i in range(intentos):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": AGENTE})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 429 and i + 1 < intentos:      # límite de peticiones anónimas: espera y reintenta
                time.sleep(15 * (i + 1))
                continue
            sys.exit(f"Openverse respondió {e.code} para {url}")
        except urllib.error.URLError as e:
            if i + 1 < intentos:
                time.sleep(3)
                continue
            sys.exit(f"No pude conectar con Openverse: {e.reason}")


def slug(texto, n=40):
    t = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")[:n] or "sonido"


def leer_json(p, vacio):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else vacio


def escribir_json(p, datos):
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(datos, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(p)


def ficha(r):
    lic = (r.get("license") or "").lower()
    return {
        "id": r["id"],
        "titulo": r.get("title") or "",
        "autor": r.get("creator") or "",
        "licencia": lic,
        "version": r.get("license_version") or "",
        "url_licencia": r.get("license_url") or "",
        "origen": r.get("foreign_landing_url") or "",
        "fuente": r.get("source") or "",
        "archivo_url": r.get("url") or "",
        "formato": r.get("filetype") or "",
        "duracion_s": round((r.get("duration") or 0) / 1000, 2) if r.get("duration") else None,
        "atribucion": r.get("attribution") or "",
        "comercial": lic in COMERCIALES,
        "pide_atribucion": lic not in SIN_ATRIBUCION,
    }


def cmd_buscar(a):
    q = {"q": a.consulta, "page_size": max(1, min(a.n * 3, 50))}
    if a.licencia == "cc0":
        q["license"] = "cc0,pdm"
    elif a.licencia == "by":
        q["license"] = "cc0,pdm,by"
    else:                                    # comercial: todo lo que permite uso comercial y modificación
        q["license_type"] = "commercial,modification"
    datos = json.loads(pedir(API + "?" + urllib.parse.urlencode(q)))
    fichas = []
    for r in datos.get("results", []):
        f = ficha(r)
        if a.max_seg and f["duracion_s"] and f["duracion_s"] > a.max_seg:
            continue
        if not f["comercial"] or not f["archivo_url"]:
            continue
        if r.get("category") in NO_EFECTOS:     # grabaciones de pronunciación, música, podcasts
            continue
        fichas.append(f)
        if len(fichas) == a.n:
            break
    if a.json:
        print(json.dumps(fichas, ensure_ascii=False, indent=2))
        return
    print(f'"{a.consulta}": {datos.get("result_count", 0)} resultados en Openverse, {len(fichas)} útiles '
          f"(licencia {a.licencia}{f', ≤ {a.max_seg} s' if a.max_seg else ''})")
    for f in fichas:
        dur = f"{f['duracion_s']:.2f} s" if f["duracion_s"] else "? s"
        atr = "  [pide crédito]" if f["pide_atribucion"] else ""
        print(f"  {f['id']}  {dur:>8}  {f['licencia']} {f['version']:<4} {f['formato']:<4} "
              f"{f['titulo'][:50]} · {f['autor'][:24]}{atr}")


def cmd_bajar(a):
    if a.tipo not in TIPOS:
        sys.exit(f"tipo desconocido: {a.tipo}. Usa uno de: {', '.join(TIPOS)}")
    r = json.loads(pedir(API + urllib.parse.quote(a.id) + "/"))
    f = ficha(r)
    if not f["comercial"] and not a.permitir_nc:
        sys.exit(f"{a.id} tiene licencia {f['licencia']}: no permite uso comercial. No se bajó.")
    ext = (f["formato"] or Path(urllib.parse.urlparse(f["archivo_url"]).path).suffix.lstrip(".") or "mp3").lower()
    rel = Path(a.tipo) / f"ov-{a.id[:8]}-{slug(f['titulo'])}.{ext}"
    destino = BIBLIOTECA / rel
    if not destino.exists():
        datos = pedir(f["archivo_url"])
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_bytes(datos)
    # catálogo para Real SFX: el tipo decide el rol del sonido mejor que el nombre del archivo
    cat_p = BIBLIOTECA / "catalog.json"
    cat = [row for row in leer_json(cat_p, []) if row.get("file") != rel.as_posix()]
    cat.append({"file": rel.as_posix(), "type": a.tipo, "source": f["titulo"], "hit": 1, "hits_in_source": 1})
    escribir_json(cat_p, sorted(cat, key=lambda x: x["file"]))
    # registro de licencias
    cred_p = BIBLIOTECA / "creditos.json"
    cred = leer_json(cred_p, {})
    entrada = cred.get(rel.as_posix(), {})
    entrada.update(f)
    entrada.update({"archivo": rel.as_posix(), "tipo": a.tipo, "bajado": time.strftime("%Y-%m-%d")})
    if a.cue:
        entrada["cues"] = sorted(set(entrada.get("cues", [])) | {a.cue})
    cred[rel.as_posix()] = entrada
    escribir_json(cred_p, cred)
    print(json.dumps({"archivo": str(destino), "tipo": a.tipo, "licencia": f["licencia"], "version": f["version"],
                      "pide_atribucion": f["pide_atribucion"], "titulo": f["titulo"], "autor": f["autor"],
                      "origen": f["origen"]}, ensure_ascii=False))


def cmd_creditos(a):
    cred = leer_json(BIBLIOTECA / "creditos.json", {})
    usados = {k: v for k, v in cred.items() if not a.solo or k in set(a.solo.split(","))}
    salida = Path(a.salida) if a.salida else Path.cwd()
    salida.mkdir(parents=True, exist_ok=True)
    campos = ["archivo", "tipo", "titulo", "autor", "licencia", "version", "url_licencia", "origen", "pide_atribucion",
              "cues"]
    with open(salida / "creditos.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=campos, extrasaction="ignore")
        w.writeheader()
        for v in usados.values():
            w.writerow({**v, "cues": " ".join(v.get("cues", []))})
    lineas = ["# Créditos y licencias de los efectos de sonido", ""]
    atr = [v for v in usados.values() if v.get("pide_atribucion")]
    if atr:
        lineas += ["## Créditos obligatorios (pégalos en la descripción)", ""]
        lineas += [f"- \"{v['titulo']}\" de {v['autor']} ({v['origen']}), licencia CC {v['licencia'].upper()} "
                   f"{v['version']} ({v['url_licencia']})" for v in atr] + [""]
    lineas += ["## Todos los sonidos usados", ""]
    lineas += [f"- `{k}`: \"{v['titulo']}\" · {v['autor']} · {v['licencia']} {v['version']} · {v['origen']}"
               for k, v in usados.items()]
    (salida / "CREDITOS.md").write_text("\n".join(lineas) + "\n", encoding="utf-8")
    print(f"{len(usados)} sonidos, {len(atr)} piden crédito → {salida / 'CREDITOS.md'}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("buscar", help="busca sonidos y muestra candidatos con su licencia")
    b.add_argument("consulta")
    b.add_argument("--licencia", choices=["cc0", "by", "comercial"], default="cc0",
                   help="cc0 (por defecto, sin crédito), by (acepta CC BY) o comercial (todo lo que permite uso comercial)")
    b.add_argument("--max-seg", type=float, help="descarta sonidos más largos que esto")
    b.add_argument("-n", type=int, default=8)
    b.add_argument("--json", action="store_true")
    d = sub.add_parser("bajar", help="baja un sonido a la biblioteca y registra su licencia")
    d.add_argument("id")
    d.add_argument("--tipo", required=True, help="familia para Real SFX: " + ", ".join(TIPOS))
    d.add_argument("--cue", help="ID del cue al que se asigna")
    d.add_argument("--permitir-nc", action="store_true", help="acepta licencias no comerciales (solo uso personal)")
    c = sub.add_parser("creditos", help="escribe CREDITOS.md y creditos.csv")
    c.add_argument("--salida", help="carpeta de entrega")
    c.add_argument("--solo", help="lista de archivos (separados por coma) para limitar los créditos a lo usado")
    a = p.parse_args()
    {"buscar": cmd_buscar, "bajar": cmd_bajar, "creditos": cmd_creditos}[a.cmd](a)


if __name__ == "__main__":
    main()
