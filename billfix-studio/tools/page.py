"""Billfix Studio – erzeugt die Abholseite (index.html) für ein fertiges Video.
  python3 tools/page.py stories/<id>.json  →  out/page/<id>/index.html + video.mp4
Die Seite wird mit publish_files als privates claude.ai-Artifact veröffentlicht.
"""
import html, json, os, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def esc(s):
    return html.escape(str(s or ""))


def page(story_path):
    st = json.load(open(story_path))
    sid = st["id"]
    meta = json.load(open(os.path.join(ROOT, "out", f"{sid}.json")))
    d = os.path.join(ROOT, "out", "page", sid)
    os.makedirs(d, exist_ok=True)
    shutil.copy(os.path.join(ROOT, "out", f"{sid}.mp4"), os.path.join(d, "video.mp4"))
    cap = st.get("captions", {})
    blocks = []
    for key, name in (("tiktok", "TikTok"), ("instagram", "Instagram Reels"), ("youtube", "YouTube Shorts")):
        c = cap.get(key)
        if not c:
            continue
        text = c if isinstance(c, str) else (c.get("title", "") + "\n\n" + c.get("text", "")).strip()
        blocks.append(f'<section class="cap"><div class="row"><h2>{name}</h2><button data-t="{esc(text)}">Kopieren</button></div><pre>{esc(text)}</pre></section>')
    posted = "".join(f'<li><a href="{esc(u)}">{esc(k)}</a></li>' for k, u in st.get("posted", {}).items() if u)
    doc = f"""<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(st.get('title'))} – Billfix</title>
<meta name="claude:search" content="Abholseite für ein Billfix-Werbevideo im Hochformat. Man sieht das Video, kann es abspielen und die fertigen Beschreibungstexte für TikTok, Instagram und YouTube kopieren.">
<style>
/* VOICE ruhig, werkstattartig | IDEA Abholschein im Studio | PICTURE das Video selbst | COLOUR Navy, Weiß, Orange | TYPE Inter */
:root{{color-scheme:light dark;--bg:light-dark(#f4f6f9,#0a1424);--card:light-dark(#fff,#111d31);--ink:light-dark(#0a1b33,#eef2f7);--mut:light-dark(#5b6b82,#93a3ba);--or:#ff8a1e}}
:root[data-theme=light]{{color-scheme:light}}:root[data-theme=dark]{{color-scheme:dark}}
*{{box-sizing:border-box;min-width:0}}
body{{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,sans-serif}}
main{{max-width:1100px;margin:0 auto;padding:clamp(18px,4vw,48px);display:grid;grid-template-columns:minmax(0,380px) minmax(0,1fr);gap:clamp(20px,4vw,48px)}}
video{{width:100%;aspect-ratio:9/16;border-radius:22px;background:#000;box-shadow:0 20px 50px rgba(0,0,0,.25)}}
h1{{font-size:clamp(28px,4vw,42px);line-height:1.05;margin:0 0 8px;text-wrap:balance}}
.meta{{color:var(--mut);margin:0 0 20px}}
.cap{{background:var(--card);border-radius:16px;padding:16px 18px;margin:0 0 14px}}
.row{{display:flex;align-items:center;justify-content:space-between;gap:12px}}
h2{{font-size:17px;margin:0}}
pre{{white-space:pre-wrap;font:15px/1.5 Inter,system-ui,sans-serif;margin:10px 0 0}}
button{{min-height:44px;padding:0 18px;border:0;border-radius:22px;background:var(--or);color:#fff;font:600 15px Inter,system-ui,sans-serif;cursor:pointer}}
a{{color:var(--or)}}
@media(max-width:700px){{main{{grid-template-columns:minmax(0,1fr)}}video{{max-width:420px;margin:0 auto;display:block}}}}
</style></head><body><main>
<div><video src="video.mp4" controls playsinline preload="metadata"></video></div>
<div><h1>{esc(st.get('title'))}</h1>
<p class="meta">{esc(st.get('slot',''))} · {esc(meta.get('duration'))} s · 1080×1920 · {esc(st.get('logline',''))}</p>
{('<section class="cap"><h2>Veröffentlicht</h2><ul>' + posted + '</ul></section>') if posted else ''}
{''.join(blocks)}
</div></main>
<script>{{for(const b of document.querySelectorAll('button[data-t]'))b.addEventListener('click',async()=>{{try{{await navigator.clipboard.writeText(b.dataset.t);b.textContent='Kopiert';}}catch(e){{b.textContent='Bitte markieren';}}setTimeout(()=>b.textContent='Kopieren',1800)}})}}</script>
</body></html>"""
    open(os.path.join(d, "index.html"), "w").write(doc)
    print(d)


if __name__ == "__main__":
    page(sys.argv[1])
