"""Bigger things that run in the browser: Drum pad, Mixer, video tools (/online/…).
Listed on /online/ above the small tools. Each has its own script."""
import html

# slug, title, h1, lead, icon, script, related app tools, tutorial url
APPS = [
    ("mixer", "Online audio mixer — mix songs and voice on tracks, free", "Audio mixer online",
     "Put songs, sounds and your voice on separate tracks. Move, cut and fade them, then save one mix.", "svg:mixer_tool", "mixer.js",
     ["record", "splitParts", "effects"], "/tutorials/audio-mixer/"),
    ("drum-pad", "Online drum pad — play and record beats, free", "Drum pad online",
     "Play twelve drum sounds with your fingers or your keyboard. Record a beat and save it.", "svg:drum_pad_tool", "drum.js",
     ["drumPad", "aiMusic", "record"], "/tutorials/drum-pad/"),
]
WIDE = {"mixer"}

PLAY = ('<svg viewBox="0 0 24 24" fill="currentColor" class="i-play"><path d="M8 5v14l11-7z"/></svg>'
        '<svg viewBox="0 0 24 24" fill="currentColor" class="i-stop"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>')

def ib(attr, ic, label):
    return f'<button class="ib" {attr} aria-label="{label}" title="{label}"><i class="ms">{ic}</i></button>'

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

def mixer_body():
    return ('<div id="mixer" class="mx" data-state="empty">'
            '<div class="mx-empty"><div class="drop" data-add><span class="ms">upload_file</span><b>Add your sounds</b><span class="small">Choose files or drop them here. They stay on your device.</span></div>'
            '<div class="lab-actions" style="margin-top:14px;flex-wrap:wrap"><button class="btn btn-white" data-rec><i class="dot"></i>Record</button><button class="btn btn-grad" data-demo>Try a demo song</button></div></div>'
            '<div class="mx-main">'
            '<div class="mx-top">' + ib("data-home", "skip_previous", "Back to start") + f'<button class="play" data-play aria-label="Play">{PLAY}</button>'
            '<div class="mx-time"><b data-time>0:00.0</b><span>of <span data-len>0:00.0</span></span></div><span class="grow"></span>'
            + ib("data-undo", "undo", "Undo") + ib("data-redo", "redo", "Redo") + ib('data-zoom="out"', "zoom_out", "Zoom out") + ib('data-zoom="in"', "zoom_in", "Zoom in") + '</div>'
            '<div class="mx-body"><div class="mx-heads"></div><div class="mx-scroll"><div class="mx-inner"><div class="mx-ruler"></div><div class="mx-lanes"></div><div class="mx-playhead"></div></div></div></div>'
            '<div class="mx-add"><button class="chip" data-add><i class="ms">add</i>Add sound</button><button class="chip recchip" data-rec><i class="dot"></i><span>Record</span></button><button class="chip" data-newtrack><i class="ms">add</i>Empty track</button></div>'
            '<div class="mx-panel"></div>'
            '<div class="mx-save"><b>Save your mix</b><div class="lab-actions"><button class="btn btn-white" data-save="mp3">MP3</button><button class="btn btn-white" data-save="wav">WAV</button></div></div>'
            '</div><p class="small mx-status" data-status></p><a class="dl" data-dl href="#" hidden></a>'
            '<input type="file" accept="audio/*,video/*" multiple hidden></div>')

BODIES = {"drum-pad": drum_body, "mixer": mixer_body}

def rows(icon):
    return "".join(f'<a class="row" href="/online/{slug}/"><span class="sq">{icon(ic)}</span><span class="t"><b>{html.escape(h1)}</b><span>{html.escape(lead)}</span></span><span class="need">Free</span></a>'
                   for slug, title, h1, lead, ic, js, rel, tut in APPS)

def pages(head, FOOT, stores, tool_row, icon, ver):
    out = {}
    for slug, title, h1, lead, ic, js, rel, tut in APPS:
        pg = head(title, lead + " Free, in your browser.", f"/online/{slug}/", "/online/")
        tl = f'<p style="margin-top:14px"><a href="{tut}">How to do this in the app, step by step →</a></p>' if tut else ""
        wrap = "wrap" if slug in WIDE else "wrap narrow"
        pg += (f'<div class="page-head"><div class="wrap narrow"><a class="kicker" href="/online/">Free online tools /</a><h1 class="page-title">{html.escape(h1)}</h1><p class="lead">{html.escape(lead)}</p></div></div>'
               f'<section style="padding-top:6px"><div class="{wrap}">{BODIES[slug]()}</div><div class="wrap narrow">'
               f'<div class="group-head" style="margin-top:32px">Do more in the VoxBox app</div><div class="rows">{"".join(tool_row(r) for r in rel)}</div>{tl}'
               f'<div class="cta rv" style="margin-top:28px"><img class="app-icon" src="/media/icon-256.png" alt=""><h2 class="sec-title">Get VoxBox</h2><p class="lead">Free on the App Store and Google Play.</p>{stores()}</div>'
               f'</div></section><script src="{ver("lab.js")}" defer></script><script src="{ver(js)}" defer></script>')
        out[f"online/{slug}/index.html"] = pg + FOOT
    return out
