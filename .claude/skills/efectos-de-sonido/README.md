# efectos-de-sonido

Skill para [Claude Code](https://claude.com/claude-code) que pone efectos de sonido profesionales a reels, demos,
anuncios y videos cortos, gratis, combinando tres herramientas abiertas:

- **[Openverse](https://openverse.org/)**: busca grabaciones libres (CC0 por defecto) y registra su licencia.
- **[Earshot](https://github.com/Leonxlnx/earshot)**: "escucha" y compara los candidatos, mide sonoridad y genera un
  efecto cuando ninguna grabación sirve.
- **[Real SFX](https://clipwing.pro/skills/real-sfx)**: encuentra los momentos del video que piden sonido, coloca cada
  efecto en el fotograma exacto y mezcla.

Entrega el MP4 mezclado, una pista WAV solo de efectos, la hoja de cues (CSV y JSON), los créditos y licencias, y un
reporte con LUFS integrados, pico real (dBTP) y prueba en mono.

## Qué incluye

| Archivo | Qué hace |
|---|---|
| `SKILL.md` | El flujo en seis pasos que sigue Claude |
| `scripts/openverse.py` | Busca y baja sonidos de la API pública de Openverse, filtra licencias no comerciales y escribe `catalog.json` (para Real SFX) y `creditos.json`. Solo biblioteca estándar de Python |
| `scripts/entrega.py` | Verifica el render final (duración, encuadre, fps, LUFS, dBTP, mono), arma `cues.csv`/`cues.json`, `CREDITOS.md` y `REPORTE.md` |

## Requisitos

- Python 3.10+ y FFmpeg (`ffmpeg`, `ffprobe`).
- La skill **Real SFX** instalada en `~/.claude/skills/real-sfx`.
- **Earshot** instalado (por ejemplo en `~/claude-plugins/earshot/.venv`), idealmente también como servidor MCP.
- Una carpeta de sonidos en `~/Documents/Sonidos SFX/openverse` (se crea sola al bajar el primer sonido; cámbiala con
  la variable `SFX_BIBLIOTECA`).

Si tus rutas son otras, ajústalas en la tabla "Herramientas en esta Mac" de `SKILL.md`.

## Instalación

```bash
git clone https://github.com/santiagobarrient-sketch/efectos-de-sonido ~/.claude/skills/efectos-de-sonido
```

Luego, en cualquier sesión de Claude Code: "ponle efectos de sonido a este video" y adjunta el MP4.

## Uso directo de los scripts

```bash
python3 scripts/openverse.py buscar "soft mouth pop" --max-seg 1.5 -n 8
python3 scripts/openverse.py bajar ID --tipo pop --cue C03
python3 scripts/openverse.py creditos --salida ./entrega
python3 scripts/entrega.py ORIGINAL.mp4 FINAL.mp4 --salida ./entrega --plan cues_plan.csv
```

## Licencias

El código de este repositorio es MIT. Cada sonido descargado conserva su propia licencia, registrada en
`creditos.json`: revisa `CREDITOS.md` antes de publicar un video, sobre todo si usaste sonidos CC BY.
