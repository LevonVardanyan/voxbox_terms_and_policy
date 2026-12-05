"""Bigger things that run in the browser: Drum pad, Mixer, video tools (/online/…).
Listed on /online/ above the small tools. Each has its own script."""
import html

# slug, title, h1, lead, icon, script, related app tools, tutorial url
APPS = [
    ("drum-pad", "Online drum pad — play and record beats, free", "Drum pad online",
     "Play twelve drum sounds with your fingers or your keyboard. Record a beat and save it.", "svg:drum_pad_tool", "drum.js",
     ["drumPad", "aiMusic", "record"], "/tutorials/drum-pad/"),
]

def drum_body():
    return ('<div id="drum" class="lab drum"><div>'
            '<div class="pads"></div>'
            '<p class="small drum-info" data-info></p>'
            '<div class="drum-bar"><button class="btn btn-grad recb" data-rec><i></i><span>Record</span></button>'
            '<button class="btn btn-white hasonly" data-playtake><span>Play</span></button>'
            '<button class="chip hasonly" data-clear>Clear</button>'
            '<button class="chip" data-edit>Change sounds</button></div>'
            '<p class="small edit-hint">Tap a pad to put your own sound on it.</p>'
            '<div class="drum-save hasonly"><b>Save your beat</b><div class="lab-actions"><button class="btn btn-white" data-save="mp3">MP3</button><button class="btn btn-white" data-save="wav">WAV</button></div>'
            '<p class="small" data-status></p><a class="dl" data-dl href="#" hidden></a></div>'
            '<input type="file" accept="audio/*" hidden>'
            '</div></div>')

BODIES = {"drum-pad": drum_body}

def rows(icon):
    return "".join(f'<a class="row" href="/online/{slug}/"><span class="sq">{icon(ic)}</span><span class="t"><b>{html.escape(h1)}</b><span>{html.escape(lead)}</span></span><span class="need">Free</span></a>'
                   for slug, title, h1, lead, ic, js, rel, tut in APPS)

def pages(head, FOOT, stores, tool_row, icon, ver):
    out = {}
    for slug, title, h1, lead, ic, js, rel, tut in APPS:
        pg = head(title, lead + " Free, in your browser.", f"/online/{slug}/", "/online/")
        tl = f'<p style="margin-top:14px"><a href="{tut}">How to do this in the app, step by step →</a></p>' if tut else ""
        pg += (f'<div class="page-head"><div class="wrap narrow"><a class="kicker" href="/online/">Free online tools /</a><h1 class="page-title">{html.escape(h1)}</h1><p class="lead">{html.escape(lead)}</p></div></div>'
               f'<section style="padding-top:6px"><div class="wrap narrow">{BODIES[slug]()}'
               f'<div class="group-head" style="margin-top:32px">Do more in the VoxBox app</div><div class="rows">{"".join(tool_row(r) for r in rel)}</div>{tl}'
               f'<div class="cta rv" style="margin-top:28px"><img class="app-icon" src="/media/icon-256.png" alt=""><h2 class="sec-title">Get VoxBox</h2><p class="lead">Free on the App Store and Google Play.</p>{stores()}</div>'
               f'</div></section><script src="{ver("lab.js")}" defer></script><script src="{ver(js)}" defer></script>')
        out[f"online/{slug}/index.html"] = pg + FOOT
    return out
