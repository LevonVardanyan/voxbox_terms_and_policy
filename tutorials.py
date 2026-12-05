"""Tutorial pages for build.py: /tutorials/ and one page per area.

Data: tutorials/data/<area>.json — {"area", "intro", "tutorials": [{"slug", "title",
"summary", "steps": [{"screen", "title", "text", "markers": [{"n", "x", "y", "label"}]}]}]}.
`screen` is a file name of a REAL app screenshot from the app repo's
test/new_look/goldens/; `python3 tutorials.py sync` copies the ones in use into
media/tut/ as small WebP. Marker x/y are fractions of the screenshot.
"""
import os, json, html, sys
CROPS = {}

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, "tutorials", "data")
GOLDENS = os.path.expanduser("~/Programming/AndroidProjects/multitrack_audio_mixer/test/new_look/goldens")
AREAS = [("mixer", "audio-mixer", "Audio Mixer", "var(--mixer)", "svg:mixer_tool"),
         ("video", "video-editor", "Video Editor", "var(--video)", "video_call"),
         ("drum", "drum-pad", "Drum Pad", "var(--drum)", "svg:drum_pad_tool"),
         ("tools", "tools", "AI and quick tools", "var(--raised)", "auto_awesome")]

def load():
    out = []
    for key, slug, name, colour, ic in AREAS:
        p = os.path.join(DATA, key + ".json")
        if os.path.exists(p):
            d = json.load(open(p, encoding="utf-8"))
            out.append(dict(key=key, slug=slug, name=name, colour=colour, icon=ic, intro=d.get("intro", ""), tutorials=d["tutorials"]))
    return out

def crop_box(im):
    """Sheets and dialogs are rendered alone on an empty ground: cut the empty rows above/below them."""
    w, h = im.size; px = im.load()
    def empty(y):
        c = px[0, y]
        return all(max(abs(px[x, y][k] - c[k]) for k in range(3)) < 6 for x in range(0, w, 6))
    top = 0
    while top < h - 1 and empty(top): top += 1
    bot = h - 1
    while bot > top and empty(bot): bot -= 1
    top = max(0, top - 28); bot = min(h - 1, bot + 28)
    if (bot - top) > 0.78 * h: return (0, h)          # a full screen: keep all of it
    return (top, bot + 1)

def black_rect(im):
    """The video preview is empty (pure black) in test renders. Returns its box or None."""
    w, h = im.size; px = im.load()
    cx = w // 2
    ys = [y for y in range(0, h, 2) if px[cx, y] == (0, 0, 0) and px[cx - 60, y] == (0, 0, 0) and px[cx + 60, y] == (0, 0, 0)]
    if len(ys) * 2 < 0.2 * h: return None
    y0, y1 = ys[0], ys[-1]; ym = (y0 + y1) // 2
    xs = [x for x in range(w) if px[x, ym] == (0, 0, 0)]
    return (xs[0], y0, xs[-1] + 1, y1 + 1)

def sync():
    from PIL import Image
    dst = os.path.join(ROOT, "media", "tut"); os.makedirs(dst, exist_ok=True)
    min_y = {}
    for a in load():
        for t in a["tutorials"]:
            for s in t["steps"]:
                ys = [m["y"] for m in s.get("markers", [])] or [0]
                min_y[s["screen"]] = min(min_y.get(s["screen"], 1), min(ys))
    crops = {}
    for name, top_marker in min_y.items():
        src = os.path.join(GOLDENS, name); out = os.path.join(dst, name[:-4] + ".webp")
        if not os.path.exists(src): print("MISSING", name); continue
        im = Image.open(src).convert("RGB"); w, h = im.size
        y0, y1 = crop_box(im)
        if (y0, y1) == (0, h):
            r = black_rect(im)
            if r and name == "store_video_editor.png":      # its real frame is rendered separately by the app's test
                fr = Image.open(os.path.join(GOLDENS, "store_video_editor_frame.png")).convert("RGB").resize((r[2] - r[0], r[3] - r[1]))
                im.paste(fr, (r[0], r[1]))
            elif r and top_marker * h > r[3] + 4:             # nothing to point at above it: show the part below
                y0 = r[3] + 2
        crops[name] = [round(y0 / h, 4), round(y1 / h, 4), w, y1 - y0]
        im = im.crop((0, y0, w, y1)); im.thumbnail((520, 1400)); im.save(out, quality=78)
    json.dump(crops, open(os.path.join(DATA, "_crops.json"), "w"), indent=0)
    print("screens written:", len(crops))

def step_html(s, i):
    c = CROPS.get(s["screen"], [0, 1, 750, 1624]); span = c[1] - c[0]
    ms = [dict(m, y=(m["y"] - c[0]) / span) for m in s.get("markers", []) if c[0] <= m["y"] <= c[1]]
    marks = "".join(f'<span class="mk" style="left:{m["x"] * 100:.1f}%;top:{m["y"] * 100:.1f}%"><i>{m["n"]}</i></span>' for m in ms)
    labels = "".join(f'<li><span class="mkn">{m["n"]}</span>{html.escape(m.get("label", ""))}</li>' for m in ms if m.get("label"))
    name = s["screen"][:-4]
    return (f'<li class="step"><div class="shot"><img src="/media/tut/{name}.webp" alt="{html.escape(s["title"])}" loading="lazy" style="aspect-ratio:{c[2]}/{c[3]}">{marks}</div>'
            f'<div class="st"><span class="stepn">{i}</span><h3>{html.escape(s["title"])}</h3><p>{html.escape(s["text"])}</p>'
            f'{f"<ul class=mkl>{labels}</ul>" if labels else ""}</div></li>')

def pages(head, FOOT, stores, icon):
    """Returns {path: html}."""
    global CROPS
    cp = os.path.join(DATA, "_crops.json"); CROPS = json.load(open(cp)) if os.path.exists(cp) else {}
    areas = load(); out = {}
    if not areas: return out
    total = sum(len(a["tutorials"]) for a in areas)
    idx = head("Tutorials — how to use VoxBox", "Step-by-step guides for the VoxBox Audio Mixer, Video Editor, Drum Pad and AI tools, with real app screens.", "/tutorials/", "/tutorials/")
    idx += f'<div class="page-head"><div class="wrap"><h1 class="page-title">Tutorials</h1><p class="lead">{total} short guides with real app screens. The numbered dots show where to tap.</p></div></div><section style="padding-top:10px"><div class="wrap">'
    for a in areas:
        idx += (f'<div class="tut-area rv"><a class="tut-ah" href="/tutorials/{a["slug"]}/"><span class="sqc" style="background:{a["colour"]}">{icon(a["icon"])}</span>'
                f'<span><b>{a["name"]}</b><span class="l">{html.escape(a["intro"])}</span></span></a><div class="rows">'
                + "".join(f'<a class="row" href="/tutorials/{a["slug"]}/#{t["slug"]}"><span class="t"><b>{html.escape(t["title"])}</b><span>{html.escape(t["summary"])}</span></span><span class="cnt">{len(t["steps"])} steps</span></a>' for t in a["tutorials"])
                + '</div></div>')
    idx += '</div></section>' + FOOT
    out["tutorials/index.html"] = idx
    for a in areas:
        pg = head(f'{a["name"]} tutorials — VoxBox', f'How to use the VoxBox {a["name"]}: ' + ", ".join(t["title"].lower() for t in a["tutorials"][:6]) + ".", f'/tutorials/{a["slug"]}/', "/tutorials/")
        pg += (f'<div class="page-head"><div class="wrap"><a class="kicker" href="/tutorials/">Tutorials /</a><h1 class="page-title">{a["name"]}</h1><p class="lead">{html.escape(a["intro"])}</p>'
               f'<div class="ask-chips toc">' + "".join(f'<a class="chip" href="#{t["slug"]}">{html.escape(t["title"])}</a>' for t in a["tutorials"]) + '</div></div></div>')
        for t in a["tutorials"]:
            pg += (f'<section class="tut" id="{t["slug"]}"><div class="wrap"><div class="sec-head"><h2 class="sec-title">{html.escape(t["title"])}</h2><p class="lead">{html.escape(t["summary"])}</p></div>'
                   f'<ol class="steps">' + "".join(step_html(s, i) for i, s in enumerate(t["steps"], 1)) + '</ol></div></section>')
        others = "".join(f'<a class="chip" href="/tutorials/{o["slug"]}/">{o["name"]}</a>' for o in areas if o is not a)
        pg += f'<section><div class="wrap"><div class="group-head">More tutorials</div><div class="ask-chips">{others}</div><div class="cta rv" style="margin-top:28px"><img class="app-icon" src="/media/icon-256.png" alt=""><h2 class="sec-title">Try it yourself</h2><p class="lead">Free on the App Store and Google Play.</p>{stores()}</div></div></section>'
        out[f'tutorials/{a["slug"]}/index.html'] = pg + FOOT
    return out

if __name__ == "__main__" and sys.argv[1:] == ["sync"]:
    sync()
