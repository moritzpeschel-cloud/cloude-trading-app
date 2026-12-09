---
name: reel-sfx
description: Add real, well-timed sound effects to a finished vertical Reel/TikTok — whooshes, clicks, pops, hits — from a free CC0 library, placed on the exact frame and mixed under the voice, so the edit stops sounding flat or AI-made. Use whenever the user asks for sound effects, SFX, sound design, or says a video "sounds empty" or "sounds generic".
---

# Reel SFX

Turn a silent-sounding edit into one that sounds produced. The work is three tools and a set of taste rules. You cannot hear, so you measure, explain what you checked, and tell the user exactly where to listen.

## The 3 tools (all free)

| Tool | Job | Install |
|---|---|---|
| **Openverse** (openverse.org) | Free library of recorded sound effects with clear licences. Source every sound here, **CC0 only**, so the user never owes a credit in a caption | Nothing to install: use its public API, `api.openverse.org/v1/audio/` |
| **Real SFX** (by Clipwing, open source) | Finds the moments, places real sounds on the exact frame, keeps voice and music, and scores the mix for sync, balance, loudness and doubling | `git clone https://github.com/Clipwing/skills`, then copy `skills/real-sfx` to `~/.claude/skills/real-sfx` |
| **FFmpeg** | Mixes, ducks under the voice, sets loudness, renders | macOS: `brew install ffmpeg-full` (Real SFX's pitch shifts need it). Linux: `apt install ffmpeg` |

Real SFX also needs Python 3.9+. After installing, from `~/.claude/skills/real-sfx`:
`python3 scripts/setup.py init --library main="<sfx-library folder>" --uisfx --index` then `python3 scripts/setup.py check`.

## Taste rules (follow every time)

1. **Less is more.** One sound per beat that matters: a card appearing, a number landing, a topic change. Never one per caption.
2. **Three sounds do most of the work:** a soft click when a graphic appears, one pop on the single biggest reveal, one whoosh at a topic change. Anything else needs a reason.
3. **Never on top of a key word.** Shift the sound into the gap before or after, or drop it.
4. **Under the voice.** Effects duck under speech and sit well below it. If a viewer notices the sound before the point, it's too loud.
5. **Real recordings only.** No synthesized beeps (Real SFX's bundled UI clicks are the one exception, and only for on-screen interface moments).
6. **No doubling.** Always work from a version with no sound effects in it. Two whooshes on one cut sounds cheap.
7. **CC0 only.** Skip CC BY (needs a credit) and anything marked NC (non-commercial).

## Workflow

1. **Build the library (once, then top up).** Query the Openverse API with `license=cc0` and `category=sound_effect`, keep results under 3 seconds, and download about 8 of each type into one subfolder per type: `whoosh`, `swoosh`, `pop`, `click`, `hit`, `riser`, `ding`, `camera-shutter`, `typing`, `cash-register`, `notification`. Name files `<type>_<openverse-id>`. Log every file in `sfx-library/LICENSES.csv` (file, title, creator, licence, source URL). Uploaders set licence tags themselves, so open two or three source pages and confirm CC0. Then rebuild the index: `python3 ~/.claude/skills/real-sfx/scripts/build_index.py`.
2. **Get a clean export** of the edit: voice and music only, no effects.
3. **List the moments.** If the edit was made by Claude, take them from the graphic and caption timings you already have. Otherwise use Real SFX's `find_moments.py`. Show the user a short list (timestamp, what happens, which sound) and **wait for their OK**. Cut anything that lands on a key spoken line.
4. **Mix** with Real SFX's `mix.py` and `--voice-safe` (add `--duck` if there's music). Keep the loudness of the original.
5. **Check by numbers.** Run Real SFX's `critique.py` and `levels.py`. Fix anything flagged for sync, doubling or a sound louder than the voice.
6. **Deliver** the new MP4 and the separate SFX WAV, plus **the five moments the user should check by ear**, on phone speakers and on headphones. Be clear that you measured the mix and did not hear it.
7. **Take notes in one line** ("0:07 whoosh too loud", "never use pop_123 again") and apply them. Keep banned sounds banned on future edits.
