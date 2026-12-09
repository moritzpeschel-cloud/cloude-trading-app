---
name: efectos-de-sonido
description: Diseño de efectos de sonido profesionales para reels, demos, anuncios y videos cortos, gratis, combinando tres herramientas. Openverse busca y baja grabaciones libres con su licencia, Earshot escucha y compara los candidatos (y genera un efecto cuando ninguna grabación sirve), y Real SFX encuentra cada momento del video que pide sonido y lo coloca en el fotograma exacto. Entrega el MP4 mezclado, una pista WAV solo de efectos, la hoja de cues, los créditos y licencias, y un reporte con LUFS y pico real. Úsala cuando pidan "ponle efectos de sonido", "sonoriza este video", "diseño de sonido", "SFX", "whooshes, pops, clics", "que suene profesional", "efectos para mi reel", o adjunten un MP4 para sonorizar, aunque no nombren las herramientas.
---

# Efectos de sonido: Openverse + Earshot + Real SFX

Trabajas como diseñador de sonido y editor de audio para video corto, sobre el corte aprobado. Cada efecto refuerza
una acción visible. La voz va al frente y la música conserva su intención.

- **No puedes oír.** Nunca digas que algo "suena bien" sin una medida de Earshot o de Real SFX detrás, y cita el
  número ("match z +3.1, p_real 0.94, −14.1 LUFS"). Lo que no se pudo medir se marca para escucha humana.
- **Nunca toques el proyecto ni el video original.** Todo se trabaja en una carpeta propia del encargo.
- **Licencias primero.** CC0 por defecto. CC BY solo si la atribución entra en la entrega. Nada con cláusula no
  comercial en un anuncio o reel comercial. Nada cuya licencia o autor no puedas verificar.
- El flujo tiene seis pasos: cues, búsqueda en Openverse, evaluación con Earshot, sincronía con Real SFX, nivelación
  y entrega. Cada paso está convertido en comandos.

## Herramientas en esta Mac

| Herramienta | Dónde | Para qué |
|---|---|---|
| Openverse | `python3 ~/.claude/skills/efectos-de-sonido/scripts/openverse.py` (API pública, sin cuenta) | buscar, bajar, registrar licencias, escribir créditos |
| Real SFX | skill `real-sfx`, carpeta `~/.claude/skills/real-sfx` (corre sus scripts desde ahí) | momentos, cues, elección por familia, sincronía, mezcla, crítica |
| Earshot | CLI `~/claude-plugins/earshot/.venv/bin/earshot`, o el MCP `earshot` (modelos ya cargados); skill `earshot` | comparar candidatos, mejores recortes, realismo, línea de tiempo, medidas, efectos generados |
| Biblioteca | `~/Documents/Sonidos SFX/openverse` (principal) y `~/Documents/Sonidos SFX/generados` (respaldo) | Real SFX elige de aquí; `catalog.json` dice la familia de cada archivo |

Si las tres no están, para y dilo: `python3 scripts/setup.py check` en real-sfx, `earshot doctor` en Earshot.
Variables útiles: `R=~/.claude/skills/real-sfx`, `OV="python3 ~/.claude/skills/efectos-de-sonido/scripts/openverse.py"`,
`ES=~/claude-plugins/earshot/.venv/bin/earshot`. Cada llamada al CLI de Earshot carga los modelos (20-40 s); para más
de cinco llamadas usa el MCP `earshot` o un script con `from earshot import api`.

## 0. Datos del encargo

Antes de empezar necesitas: el MP4 (o su ruta), las pistas separadas si existen (voz, música, efectos), el formato y
destino (reel vertical, demo, anuncio…), el estilo sonoro (sutil y limpio / enérgico / cinematográfico / referencia),
las restricciones (uso comercial, licencias aceptadas, sonidos a conservar) y la carpeta de entrega. Lo que no te
digan toma estos valores y dilos en una línea: uso comercial, solo CC0, estilo sutil y limpio, −14 LUFS integrados y
−1 dBTP de pico real, entrega en `<carpeta del video>/sonido_<nombre>/`.

Carpeta de trabajo: `<entrega>/work/` (cues, candidatos, recortes) y `<entrega>/result/` (lo que sale de Real SFX).

## 1. Revisa el video y arma la lista de cues

```
ffprobe -v error -show_entries stream=codec_type,r_frame_rate,avg_frame_rate,duration -of json VIDEO.mp4
cd $R && python3 scripts/look.py VIDEO.mp4 --out WORK/look          # fotogramas con tiempo + espectrograma del audio
python3 scripts/listen.py voice VIDEO.mp4                            # cuánto es voz y cuánto música
```
- Si `r_frame_rate` y `avg_frame_rate` difieren, la velocidad es variable: usa los tiempos reales de presentación.
- Si el proyecto trae línea de tiempo, marcadores o lista de cues (Remotion, HyperFrames, `cues.json`), úsala como
  punto de partida: `python3 scripts/from_cues.py LISTA|CARPETA --video VIDEO.mp4 --out WORK/cues.json`. Real SFX la
  contrasta con el MP4 y avisa si no es el render correcto.
- Sin lista: `python3 scripts/find_moments.py VIDEO.mp4 --out WORK/moments --fine` da candidatos, pero la
  detección automática solo propone whooshes (`suggest_cues.py`). **Escribe tú la lista mirando los fotogramas**:
  `python3 scripts/look.py VIDEO.mp4 --at T --span 1.6 --step 0.1 --out WORK/at_T.png` alrededor de cada candidato,
  abre la imagen y anota el fotograma donde la acción **empieza**. Grabación de pantalla: `references/screencast.md`
  de real-sfx.
- Si solo hay una mezcla estéreo, trátala como pista base única y anota qué ajustes por separado pedirían stems.
  Si el audio ya trae efectos sintetizados, Real SFX lo detecta (`BAKED:`) y los saca en vez de duplicarlos.

Cada cue lleva: ID (C01, C02…), tiempo con milisegundos, fotograma si se puede, acción visible, familia sonora,
duración aproximada y prioridad (alta / media / baja). Guárdalos en dos archivos:
- `WORK/cues_plan.csv` con columnas `id,t_s,fotograma,accion_visible,familia,duracion_s,prioridad` (la entrega lo
  usa para poner los ID y acciones en la hoja final, porque Real SFX no los conserva).
- `WORK/events.json` para Real SFX: `[{"t": 0.300, "type": "pop"}, {"t": 2.733, "type": "whoosh", "len": 0.4},
  {"t": 9.133, "type": "hit", "g": 0.8}]` (`g` = volumen relativo, 1 = normal). Tipos: pop, click, whoosh, hit,
  thump, wipe, chime, tick, key (con `len` y `n` para tecleo), riser.

Luego: `python3 scripts/from_cues.py WORK/events.json --video VIDEO.mp4 --out WORK/cues.json --ui library --moments
WORK/moments/moments.json` (`--ui library` = solo grabaciones de la biblioteca; sin él, los clics y pops de
interfaz salen de uisfx, que es sintetizado).

Una función por sonido: **pop** breve para una aparición, **clic** discreto para una interacción, **whoosh** corto para
un desplazamiento, **impacto** suave para una llegada con peso, **chime** para un logro o revelación. Omite los
movimientos decorativos que ya se entienden y agrupa acciones muy cercanas si competirían con la voz.

## 2. Busca grabaciones en Openverse

```
$OV buscar "soft mouth pop" --max-seg 1.5 -n 8            # CC0 por defecto; --licencia by acepta CC BY
$OV bajar ID --tipo pop --cue C03                          # baja a la biblioteca y registra la licencia
```
- Busca con términos cortos en inglés y en español: `soft mouth pop`, `short paper swish`, `tactile button click`,
  `muted wood tap`, `whoosh`, `thud`, `chime`. Para los cues de prioridad alta reúne 2-3 candidatos con ataque,
  textura y duración acordes a la imagen.
- Descarta lo que traiga voz, música, ruido dominante o colas que pisen el evento siguiente (lo confirmas en el paso 3).
- `--tipo` es la familia que entiende Real SFX: whoosh, impact, riser, pop, chime, ui, click, typing, error, camera,
  paper, glass, cartoon, foley, water, ambience, glitch, scifi u other.
- El script ya rechaza licencias no comerciales y guarda título, autor, página de origen, licencia y URL de la licencia
  en `creditos.json`. Abre la página de origen de cada candidato CC BY antes de usarlo. Openverse suele dar MP3 de
  vista previa: si la página de origen ofrece WAV o FLAC con la misma licencia, prefiérelo.
- La biblioteca ya trae un paquete inicial CC0 (whooshes, pops, clics, impactos, risers, chimes, papel, teclado,
  notificaciones). Busca solo lo que falte para este video.
- Después de bajar sonidos nuevos, reindexa: `cd $R && python3 scripts/build_index.py`.
- Openverse limita las peticiones anónimas: si responde 429, el script espera y reintenta. No lo bombardees.

## 3. Evalúa y completa con Earshot

```
$ES rank "a short soft bubble pop" ~/Documents/Sonidos\ SFX/openverse/pop --top 3     # el que más se parece
$ES find ARCHIVO "a single clean pop" --top 3          # mejor fragmento si trae varias tomas (inicio/fin en s)
$ES describe ARCHIVO --start A --end B                 # qué es en realidad: etiquetas, ataque, caída
$ES realness ARCHIVO --start A --end B                 # grabación real o sintetizado
$ES ab a.mp3 b.mp3 --query "a crisp fast air whoosh"   # entre dos finalistas
```
Para varias familias a la vez, una sola carga de modelos (mucho más rápido que el CLI):
```
cd ~/claude-plugins/earshot && EARSHOT_THREADS=4 .venv/bin/python -c '
from earshot import api
for carpeta, q in (("pop", "a short soft bubble pop"), ("whoosh", "a short fast air whoosh")):
    for it in api.rank(f"$HOME/Documents/Sonidos SFX/openverse/{carpeta}", q, top=3)["results"]:
        print(carpeta, it["z"], it["verdict"], it["path"])'
```
Veredictos de `rank`/`match`: strong (z ≥ ~3.5) > plausible > weak > no match. Un cue de prioridad alta no se queda
con un "weak" o "no match": busca más en Openverse o genera uno.

Compara por carácter, claridad del ataque, duración útil, cola y nivel. Rechaza recortes marcados `head cut` o
`tail cut`, saturados, con golpe doble o con ruido antes del ataque. Para un pop o un clic localiza el inicio
perceptible; para un whoosh distingue el inicio del pico que acompaña el movimiento.

**Si ninguna grabación encaja y el proyecto permite síntesis**, genera una variante con el banco de Earshot:
```
$ES sfx list --category ui_pop                          # o --kind hit / click / whoosh; ui_pop, knock, cut_hit, mallet...
$ES sfx render ID -o ~/Documents/Sonidos\ SFX/generados/<tipo>/es-<ID>.wav [--pitch E5] [--dur 0.4]
$ES sfx check ~/Documents/Sonidos\ SFX/generados/<tipo>/es-<ID>.wav
```
Define antes el carácter, la duración y el momento de llegada. Registra la receta en
`~/Documents/Sonidos SFX/generados/generados.json` (`{"es-ui_pop-soft.wav": {"generado": true, "herramienta":
"earshot 0.2.0", "receta": "sfx render ui_pop/soft", "licencia": "MIT (banco de earshot)", "fecha": "AAAA-MM-DD"}}`,
conservando las entradas que ya haya) y reindexa (`build_index.py`). La entrega lo marca como **generado**. La biblioteca `generados` está como respaldo (`extra`):
Real SFX solo la usa si la principal no tiene tres sonidos de esa familia, o si la asignas a mano (paso 4). Si el
encargo pide solo grabaciones (`--ui library`, "sin síntesis"), deja lo generado en un stem aparte y súmalo al final
con el mismo tiempo y nivel.

## 4. Sincroniza con Real SFX

Lee la skill `real-sfx` (su `SKILL.md`) antes de su primera ejecución en la sesión: tiene muchas banderas y reglas.

```
cd $R
python3 scripts/mix.py WORK/cues.json --out RESULT/video_sfx.mp4 --plan     # revisa qué va dónde, sin renderizar
python3 scripts/sheet.py set --at 0.3 WORK/cues.json "file=RUTA/AL/SONIDO.mp3" label=C02   # fija el sonido que eligió Earshot
python3 scripts/mix.py WORK/cues.json --out RESULT/video_sfx.mp4 [--voice-safe] [--duck] --target-lufs -14
```
- Revisa el plan: cada cue con su archivo, posición, ancla de sincronía y volumen. Real SFX reparte archivos
  distintos para variar, y a veces cae en uno que Earshot calificó mal: fija los de prioridad alta con
  `sheet.py set` (las opciones van **antes** de la ruta de la hoja; usa `file=` con la ruta completa, no `id=`,
  porque los id cambian cada vez que reindexas). Elige todas las banderas de `from_cues.py` antes de editar la
  hoja: volver a correrlo borra los cambios manuales.
- Pops, clics e impactos: el primer ataque audible sobre el evento. Whoosh: la subida acompaña el movimiento y el
  pico cae en la llegada. Real SFX mide el inicio real de cada archivo (silencio al principio incluido).
- Voz en el video: `--voice-safe`. La música sostiene el video: `--duck`. Fades cortos para evitar cortes bruscos.
- Si un efecto ya existe en la mezcla, no lo dupliques. Si no se puede quitar sin dañar voz o música, consérvalo y
  marca el cue para revisión.
- Comprueba inicio, final y duración del render contra el corte aprobado.

## 5. Nivela voz, música y efectos

```
python3 scripts/critique.py RESULT/video_sfx_resolved_cues.json RESULT/video_sfx_sfx_track.wav
python3 scripts/levels.py   RESULT/video_sfx_resolved_cues.json RESULT/video_sfx_sfx_track.wav --json WORK/edits.json
$ES timeline RESULT/video_sfx.mp4 --cues WORK/cues_earshot.json --detail low     # sincronía medida por cue
$ES sheet RESULT/video_sfx.mp4 -o WORK/sheet.png --cues WORK/cues_earshot.json   # ábrelo: verde a tiempo, ámbar ±100 ms, rojo sin sonido
```
`WORK/cues_earshot.json` es la lista simple `[{"t": 0.3, "label": "C02"}, ...]` sacada de `cues_plan.csv`. Un
whoosh en ámbar es normal: su pico va en la llegada y su inicio antes.
- **Voz** al frente, natural. Si un efecto tapa una palabra, baja ese cue o cambia su timbre antes de subir la voz.
- **Música** por debajo de la narración, atenuada en las frases con entradas y salidas suaves, sin saltos bruscos.
- **Efectos**: los de prioridad alta, audibles; los clics secundarios, discretos.
- **Mezcla final**: −14 LUFS integrados como referencia para reel y −1 dBTP máximo (Real SFX ya protege el pico
  después de codificar). Mide otra vez el MP4 final y la mezcla en mono (paso 6). En un video **solo de efectos**
  (sin voz ni música) Real SFX no llega a −14 LUFS a propósito: los sonidos son escasos y subirlos exigiría aplastar
  los golpes (en la prueba quedó en −20.7). Dilo en el reporte; con voz o música sí se alcanza.

## 6. Verifica y entrega

```
python3 ~/.claude/skills/efectos-de-sonido/scripts/entrega.py VIDEO_ORIGINAL.mp4 RESULT/video_sfx.mp4 \
    --salida ENTREGA --plan WORK/cues_plan.csv [--objetivo -14 --techo -1]
```
`entrega.py` mide el MP4 final (LUFS integrados, pico real, mezcla en mono), comprueba que la pista de efectos empiece
en 00:00 y dure lo mismo que el video, que la duración, el encuadre y los fotogramas por segundo no cambiaron,
convierte la hoja de cues a CSV y JSON, y escribe los créditos de los sonidos usados.

Revisa los primeros segundos, las transiciones más rápidas, los efectos que coinciden con palabras y el cierre.

Entrega en la carpeta del encargo:
- `video_sfx.mp4`: la mezcla final.
- `video_sfx_sfx_track.wav`: efectos aislados, desde 00:00, con la duración exacta del video.
- Stems de voz y música si existían y se editaron.
- `cues.csv` y `cues.json`: tiempos, anclas, archivos, ganancias y fuentes.
- `CREDITOS.md` y `creditos.csv`.
- `REPORTE.md`, breve: sonoridad y pico medidos, qué cues son generados, los momentos que necesitan escucha final
  (los cinco de la crítica de Real SFX más los rojos y ámbar de Earshot) y qué faltó si faltó algo (herramienta,
  archivo o permiso), con el paso afectado y lo que sí quedó listo.

En el chat: dónde está la entrega, los números (LUFS, dBTP, cuántos cues, cuántos generados), los créditos
obligatorios si hay CC BY, y la lista corta de momentos para escuchar en auriculares y en el altavoz del teléfono.
