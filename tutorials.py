"""Tutorial pages for build.py: /tutorials/ and one page per area.

Data: tutorials/data/<area>.json — {"area", "intro", "tutorials": [{"slug", "title",
"summary", "steps": [{"screen", "title", "text", "markers": [{"n", "x", "y", "label"}]}]}]}.
`screen` is a file name of a REAL app screenshot from the app repo's
test/new_look/goldens/; `python3 tutorials.py sync` copies the ones in use into
media/tut/ as small WebP. Marker x/y are fractions of the screenshot.
"""
import ui
import os, json, html, sys
CROPS = {}

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, "tutorials", "data")
GOLDENS = os.path.expanduser("~/Programming/AndroidProjects/multitrack_audio_mixer/test/new_look/goldens")
# Real screenshots from the test phone (names start with R_), kept with the marketing material.
REAL = os.path.expanduser("~/Programming/Projects Meta Data/VoxBox/Website tutorials/screens")
def src_of(name):
    return os.path.join(REAL if name.startswith("R_") else GOLDENS, name)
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
        src = src_of(name); out = os.path.join(dst, name[:-4] + ".webp")
        if not os.path.exists(src): print("MISSING", name); continue
        im = Image.open(src).convert("RGB"); w, h = im.size
        y0, y1 = (0, h) if name.startswith("R_") else crop_box(im)
        if (y0, y1) == (0, h):
            r = None if name.startswith("R_") else black_rect(im)
            if r and name == "store_video_editor.png":      # its real frame is rendered separately by the app's test
                fr = Image.open(os.path.join(GOLDENS, "store_video_editor_frame.png")).convert("RGB").resize((r[2] - r[0], r[3] - r[1]))
                im.paste(fr, (r[0], r[1]))
            elif r and top_marker * h > r[3] + 4:             # nothing to point at above it: show the part below
                y0 = r[3] + 2
        crops[name] = [round(y0 / h, 4), round(y1 / h, 4), w, y1 - y0]
        im = im.crop((0, y0, w, y1)); im.thumbnail((520, 1400)); im.save(out, quality=78)
    json.dump(crops, open(os.path.join(DATA, "_crops.json"), "w"), indent=0)
    print("screens written:", len(crops))

NEEDS = {"free": ("Free", ""), "pro": ("Pro", "star"), "credits": ("Uses credits", "credit")}

def needs_badge(t):
    k = t.get("needs", "free"); label, ic = NEEDS.get(k, NEEDS["free"])
    img = f'<img src="/icons/{ic}.svg" alt="">' if ic else ""
    return f'<span class="need need-{k}">{img}{label}</span>'

def step_html(s, i, n):
    c = CROPS.get(s["screen"], [0, 1, 750, 1624]); span = c[1] - c[0]; W, H = c[2], c[3]
    ms = [dict(m, y=(m["y"] - c[0]) / span) for m in s.get("markers", []) if c[0] <= m["y"] <= c[1]]
    win = H if H <= W * 1.3 else round(W * 1.0)         # a sheet is shown whole; a full screen is cut to a square around the marker
    cy = (sum(m["y"] for m in ms) / len(ms)) * H if ms else H / 2
    off = max(0, min(H - win, cy - win / 2))
    marks = "".join(f'<span class="mk" style="left:{m["x"] * 100:.1f}%;top:{(m["y"] * H - off) / win * 100:.1f}%"><i>{m["n"] if len(ms) > 1 else ""}</i></span>' for m in ms)
    labels = ""
    if len(ms) > 1:
        labels = "<ul class=mkl>" + "".join(f'<li><span class="mkn">{m["n"]}</span>{html.escape(m.get("label", ""))}</li>' for m in ms if m.get("label")) + "</ul>"
    name = s["screen"][:-4]
    return (f'<li class="step rv"><div class="st"><span class="stepn">{i}</span><div><span class="of">Step {i} of {n}</span><h3>{html.escape(s["title"])}</h3><p>{html.escape(s["text"])}</p>{labels}</div></div>'
            f'<a class="win" href="/media/tut/{name}.webp" target="_blank" rel="noopener" style="aspect-ratio:{W}/{win}" title="Open the whole screen">'
            f'<img src="/media/tut/{name}.webp" alt="{html.escape(s["title"])}" loading="lazy" style="top:{-off / win * 100:.2f}%">{marks}</a></li>')

USES = {}   # screen name -> how many steps (of all tutorials) show it
def thumb(t):
    """The picture for a tutorial's card: its most telling step — the screen fewest other
    tutorials show (real phone screenshots first, later steps win ties) — centred on the ring."""
    best = None
    for i, s in enumerate(t["steps"]):
        key = (USES.get(s["screen"], 1), 0 if s["screen"].startswith("R_") else 1, -i)
        if best is None or key < best[0]: best = (key, s)
    s = best[1]; c = CROPS.get(s["screen"], [0, 1, 750, 1624]); span = (c[1] - c[0]) or 1
    ms = [m for m in s.get("markers", []) if c[0] <= m["y"] <= c[1]]
    x, y = (ms[0]["x"], (ms[0]["y"] - c[0]) / span) if ms else (0.5, 0.3)
    return ui.window_media(f'/media/tut/{s["screen"][:-4]}.webp', c[2], c[3], x, y, t["title"])

def pages(head, FOOT, stores, icon):
    """Returns {path: html}: /tutorials/, one page per area, one page per tutorial."""
    global CROPS
    cp = os.path.join(DATA, "_crops.json"); CROPS = json.load(open(cp)) if os.path.exists(cp) else {}
    areas = load(); out = {}
    if not areas: return out
    USES.clear()
    for a in areas:
        for t in a["tutorials"]:
            for s in t["steps"]: USES[s["screen"]] = USES.get(s["screen"], 0) + 1
    total = sum(len(a["tutorials"]) for a in areas)
    def tcard(a, t, k):
        return ui.card(f'/tutorials/{a["slug"]}/{t["slug"]}/', t["title"], t["summary"], thumb(t),
                       needs_badge(t) + f'<span class="need">{len(t["steps"])} steps</span>', cid=t["slug"], num=k, below=True)
    def row(a, t, k):
        return (f'<a class="row" id="{t["slug"]}" href="/tutorials/{a["slug"]}/{t["slug"]}/"><span class="sq num">{k}</span>'
                f'<span class="t"><b>{html.escape(t["title"])}</b><span>{html.escape(t["summary"])}</span></span>{needs_badge(t)}</a>')
    idx = head("Tutorials — how to use VoxBox", "Step-by-step guides for the VoxBox Audio Mixer, Video Editor, Drum Pad and AI tools, with real app screens.", "/tutorials/", "/tutorials/")
    idx += (f'<div class="page-head"><div class="wrap"><h1 class="page-title">Tutorials</h1><p class="lead">{total} short step-by-step guides. Every step shows the real app screen with a ring on the button to tap.</p>'
            '</div></div><section style="padding-top:6px"><div class="wrap"><div class="areas">'
            + "".join(f'<a class="area" href="/tutorials/{a["slug"]}/" style="--ac:{a["colour"]}"><span class="sqc" style="background:{a["colour"]}">{icon(a["icon"])}</span>'
                      f'<b>{a["name"]}</b><span class="l">{html.escape(a["intro"])}</span><span class="go">{len(a["tutorials"])} guides →</span></a>' for a in areas) + '</div>')
    for a in areas:
        ts = a["tutorials"]
        idx += (f'<div class="tut-area rv" id="{a["slug"]}"><div class="tut-top"><a class="tut-ah" href="/tutorials/{a["slug"]}/"><span class="sqc" style="background:{a["colour"]}">{icon(a["icon"])}</span>'
                f'<span><b>{a["name"]}</b><span class="l">Start here</span></span></a><a class="chip" href="/tutorials/{a["slug"]}/">All {len(ts)} guides →</a></div>'
                + ui.cards([tcard(a, t, k) for k, t in enumerate(ts[:4], 1)], "four") + '</div>')
    idx += '</div></section>' + FOOT
    out["tutorials/index.html"] = idx
    for a in areas:
        ts = a["tutorials"]
        pg = head(f'{a["name"]} tutorials — VoxBox', f'How to use the VoxBox {a["name"]}: ' + ", ".join(t["title"].lower() for t in ts[:6]) + ".", f'/tutorials/{a["slug"]}/', "/tutorials/")
        pg += (f'<div class="page-head"><div class="wrap"><a class="kicker" href="/tutorials/">Tutorials /</a><h1 class="page-title">{a["name"]}</h1><p class="lead">{html.escape(a["intro"])}</p>'
               f'<p class="small" style="margin-top:10px">New here? Start with number 1.</p></div></div>'
               f'<section style="padding-top:6px"><div class="wrap">' + ui.cards([tcard(a, t, k) for k, t in enumerate(ts, 1)]) +
               f'<div class="group-head" style="margin-top:28px">More tutorials</div><div class="ask-chips">' + "".join(f'<a class="chip" href="/tutorials/{o["slug"]}/">{o["name"]}</a>' for o in areas if o is not a) + '</div></div></section>')
        out[f'tutorials/{a["slug"]}/index.html'] = pg + FOOT
        for k, t in enumerate(ts):
            n = len(t["steps"]); prev = ts[k - 1] if k else None; nxt = ts[k + 1] if k + 1 < len(ts) else None
            url = f'/tutorials/{a["slug"]}/{t["slug"]}/'
            tp = head(f'{t["title"]} — VoxBox {a["name"]}', t.get("goal") or t["summary"], url, "/tutorials/")
            note = f'<span class="small">{html.escape(t["needs_note"])}</span>' if t.get("needs_note") else ""
            tp += (f'<div class="page-head tut-head"><div class="wrap narrow"><a class="kicker" href="/tutorials/{a["slug"]}/">Tutorials / {a["name"]} /</a>'
                   f'<h1 class="page-title">{html.escape(t["title"])}</h1><p class="lead">{html.escape(t.get("goal") or t["summary"])}</p>'
                   f'<div class="meta">{needs_badge(t)}<span class="need">{n} steps</span>{note}</div></div></div>'
                   f'<section class="tut"><div class="wrap narrow"><ol class="flow">' + "".join(step_html(s, i, n) for i, s in enumerate(t["steps"], 1)) + '</ol>'
                   f'<div class="done rv"><span class="ms">check_circle</span><div><b>Done</b><p>{html.escape(t.get("result") or t["summary"])}</p></div></div>'
                   '<div class="pn">'
                   + (f'<a class="pnl" href="/tutorials/{a["slug"]}/{prev["slug"]}/"><span>Previous</span><b>{html.escape(prev["title"])}</b></a>' if prev else '<span></span>')
                   + (f'<a class="pnl next" href="/tutorials/{a["slug"]}/{nxt["slug"]}/"><span>Next</span><b>{html.escape(nxt["title"])}</b></a>' if nxt else f'<a class="pnl next" href="/tutorials/"><span>Next</span><b>All tutorials</b></a>')
                   + f'</div><div class="cta rv" style="margin-top:28px"><img class="app-icon" src="/media/icon-256.png" alt=""><h2 class="sec-title">Try it yourself</h2><p class="lead">Free on the App Store and Google Play.</p>{stores()}</div></div></section>')
            out[f'tutorials/{a["slug"]}/{t["slug"]}/index.html'] = tp + FOOT
    return out

if __name__ == "__main__" and sys.argv[1:] == ["sync"]:
    sync()
