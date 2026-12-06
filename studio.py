"""Bigger things that run in the browser: Drum pad, Mixer, video tools (/online/…).
Listed on /online/ above the small tools. Each has its own script."""
import html
import ui

# slug, title, h1, lead, icon, script, related app tools, tutorial url
APPS = [
    ("video-editor", "Online video editor — cut, join, add text and music, free", "Video editor online",
     "Put your clips in a row, cut them, add text and music, and save one video.", "videocam", "editor.js",
     ["collage", "captions", "aiVideo"], "/tutorials/video-editor/"),
    ("mixer", "Online audio mixer — mix songs and voice on tracks, free", "Audio mixer online",
     "Put songs, sounds and your voice on separate tracks. Move, cut and fade them, then save one mix.", "svg:mixer_tool", "mixer.js",
     ["record", "splitParts", "effects"], "/tutorials/audio-mixer/"),
    ("drum-pad", "Online drum pad — play and record beats, free", "Drum pad online",
     "Play twelve drum sounds with your fingers or your keyboard. Record a beat and save it.", "svg:drum_pad_tool", "drum.js",
     ["drumPad", "aiMusic", "record"], "/tutorials/drum-pad/"),
]
VIDEO = [
    ("video-trimmer", "Online video trimmer — cut a video, free", "Trim video online",
     "Keep the part of a video you need and save it. The picture quality stays the same.", "content_cut", "video.js",
     ["captions", "collage", "videoToMp3"], "/tutorials/video-editor/"),
    ("mute-video", "Mute video online — remove the sound from a video, free", "Mute video online",
     "Take the sound off a video and save it silent.", "volume_off", "video.js",
     ["captions", "dubVideo", "videoToMp3"], "/tutorials/video-editor/"),
    ("add-music-to-video", "Add music to a video online — free", "Add music to a video",
     "Put a song under your video. Replace its sound, or keep both.", "music_note", "video.js",
     ["aiMusic", "captions", "collage"], "/tutorials/video-editor/add-music-and-sound/"),
    ("video-to-gif", "Video to GIF online — free", "Video to GIF",
     "Turn a few seconds of a video into a GIF you can share.", "image", "video.js",
     ["collage", "captions", "aiVideo"], "/tutorials/video-editor/"),
    ("video-collage", "Video collage maker online — free", "Video collage online",
     "Put two to four videos or photos in one frame, side by side or in a grid.", "auto_awesome_mosaic", "collage.js",
     ["collage", "captions", "aiVideo"], "/tutorials/video-editor/make-a-video-collage/"),
]
VKEY = {"video-trimmer": "vtrim", "mute-video": "vmute", "add-music-to-video": "vmusic", "video-to-gif": "vgif"}
WIDE = {"mixer", "video-editor"}

PLAY = ('<svg viewBox="0 0 24 24" fill="currentColor" class="i-play"><path d="M8 5v14l11-7z"/></svg>'
        '<svg viewBox="0 0 24 24" fill="currentColor" class="i-stop"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>')

PLAY_STOP = ('<svg viewBox="0 0 24 24" fill="currentColor" class="i-play"><path d="M8 5v14l11-7z"/></svg>'
             '<svg viewBox="0 0 24 24" fill="currentColor" class="i-stop"><path d="M7 7h10v10H7z"/></svg>')

def ib(attr, ic, label):
    return f'<button class="ib" {attr} aria-label="{label}" title="{label}"><i class="ms">{ic}</i></button>'

def tb(attr, ic, label):
    """One tool of the bottom tool row, as in the app: a round icon with its name under it."""
    return f'<button class="tl" {attr}><span class="ti"><i class="ms">{ic}</i></span><span>{label}</span></button>'

def drum_body():
    # The app's Drum Pad screen, adapted to the web: round tools on top, coloured pads, the beat grid.
    return ('<div id="drum" class="ws drum">'
            '<div class="dp-tools">' + tb('data-t="grid"', "grid_on", "Beat grid") + tb('data-t="rec"', "circle", "Record") + tb('data-t="edit"', "library_music", "Change sounds") + tb('data-t="stop"', "stop_circle", "Stop All") + '</div>'
            '<p class="dp-info" data-info></p>'
            '<div class="dp-body">'
            '<div class="dp-seq"><div class="sq-h"><span class="sq-dot"></span><b data-pname></b><span class="grow"></span><button class="chip" data-clearsteps>Clear steps</button>'
            f'<button class="sq-play" data-seq aria-label="Play the beat grid">{PLAY_STOP}</button></div>'
            '<div class="sq-bpm"></div><div class="sq-steps"></div></div>'
            '<div class="pads"></div></div>'
            '<div class="dp-save"><div><b>Save your beat</b><span class="small" data-what></span></div>'
            '<div class="sh-row"><button class="chip" data-playtake><span>Play recording</span></button><button class="chip" data-clear>Clear</button>'
            '<button class="btn btn-white" data-save="mp3">MP3</button><button class="btn btn-white" data-save="wav">WAV</button><span class="small" data-status></span><a class="dl" data-dl href="#" hidden></a></div></div>'
            '<input type="file" accept="audio/*" hidden></div>')

def mixer_body():
    # The app's Audio Mixer screen, adapted to the web: same places for everything.
    return ('<div id="mixer" class="ws mx blank">'
            '<div class="ws-top">' + ib("data-undo", "undo", "Undo") + ib("data-redo", "redo", "Redo") + '<span class="grow"></span>'
            '<button class="pillw" data-add><i class="ms">add</i>Audio</button>'
            '<button class="pillg" data-export><i class="ms">ios_share</i>Export</button></div>'
            '<div class="mx-body">'
            '<div class="mx-left"><div class="mx-corner"><b data-time>00:00 / 00:00</b></div><div class="mx-heads"></div></div>'
            '<div class="mx-scroll"><div class="mx-inner"><div class="mx-ruler"></div><div class="mx-lanes"></div><div class="mx-playhead"></div></div></div>'
            '<div class="mx-blankmsg"><b>Start your mix</b><span>Tap <b>+ Audio</b> to add a song or a sound, or the microphone to record your voice.</span><button class="chip" data-demo>Try a demo song</button></div>'
            f'<div class="mx-fabs"><button class="fab rec" data-rec aria-label="Record" title="Record"><i class="ms">mic</i></button><button class="fab play" data-play aria-label="Play" title="Play">{PLAY}</button></div>'
            '</div>'
            '<div class="mx-under">' + ib("data-home", "first_page", "Back to the start") + ib("data-toend", "last_page", "Go to the end") +
            '<button class="chip" data-newtrack><i class="ms">add</i>Add track</button><span class="small" data-hint></span></div>'
            '<p class="small mx-status" data-status></p>'
            '<div class="mx-sheet" hidden></div>'
            '<div class="ws-tools">' + tb('data-tool="split"', "content_cut", "Split") + tb('data-tool="dup"', "content_copy", "Copy") + tb('data-tool="del"', "delete", "Delete")
            + tb('data-tool="vol"', "volume_up", "Volume") + tb('data-tool="fi"', "trending_up", "Fade in") + tb('data-tool="fo"', "trending_down", "Fade out")
            + '<span class="grow"></span>' + tb('data-tool="zout"', "zoom_out", "Zoom out") + tb('data-tool="zin"', "zoom_in", "Zoom in") + '</div>'
            '<input type="file" accept="audio/*,video/*" multiple hidden></div>')

def editor_body():
    # The app's Video Editor screen, adapted to the web: preview on top, play row, timeline, tools at the bottom.
    return ('<div id="ved" class="ws ved" data-state="empty">'
            '<div class="ved-empty"><label class="drop"><span class="ms">add_photo_alternate</span><b>Add videos or photos</b><span class="small">Choose files or drop them here. They stay on your device.</span><input type="file" accept="video/*,image/*" multiple hidden data-files></label>'
            '<div class="lab-actions" style="margin-top:14px"><button class="chip" data-demo>Try with demo clips</button></div></div>'
            '<div class="ved-main">'
            '<div class="ws-top"><div class="chips vshape"><button class="chip" data-pick="shape" data-v="wide">Wide</button><button class="chip" data-pick="shape" data-v="tall">Tall</button><button class="chip" data-pick="shape" data-v="square">Square</button></div>'
            '<div class="chips vshape"><button class="chip" data-pick="fit" data-v="fill">Fill</button><button class="chip" data-pick="fit" data-v="fit">Fit</button></div><span class="grow"></span>'
            '<button class="pillg" data-export>Export</button></div>'
            '<div class="ved-stagewrap"><div class="ved-stage"><video playsinline preload="auto"></video><img alt="" hidden><div class="ved-texts"></div></div></div>'
            f'<div class="ved-ctl"><b class="vtime"><span data-time>0:00.0</span> / <span data-len>0:00.0</span></b><button class="vplay" data-play aria-label="Play">{PLAY}</button><span class="vtime r"></span></div>'
            '<div class="ved-scroll"><div class="ved-inner"><div class="ved-ruler mx-ruler"></div><div class="ved-clips"></div><div class="ved-trow" hidden></div><div class="ved-mrow" hidden></div><div class="ved-head"></div></div></div>'
            '<p class="small" data-toolong hidden style="margin-top:8px;color:#ff6489">This video is longer than 5 minutes. Shorten it to export here, or use the VoxBox app.</p>'
            '<p class="small mx-status" data-status></p>'
            '<div class="ved-panel mx-sheet"></div>'
            '<div class="ws-tools">' + tb("data-add", "add_photo_alternate", "Media") + tb("data-addmusic", "music_note", "Audio") + tb("data-addtext", "title", "Text") + '</div>'
            '<input type="file" accept="audio/*" hidden data-music></div>'
            '<div class="s-saving"><span class="spin"></span><p><span data-msg>Working…</span> <b data-prog></b></p><p class="small" style="margin-top:8px">Keep this page open. A long video can take a few minutes.</p></div>'
            '<div class="s-done"><span class="ms ok">check_circle</span><b>Saved</b><div class="pv"></div><a class="dl" data-dl href="#"><span></span></a>'
            '<div class="lab-actions"><button class="btn btn-white" data-keep>Keep editing</button></div></div>'
            '</div>')

def vsl(k, label, lo, hi, val, out):
    return f'<div class="ctl"><div class="ctl-h"><b>{label}</b><span {out}></span></div><input type="range" min="{lo}" max="{hi}" value="{val}" data-k="{k}" aria-label="{label}"></div>'

def video_body(key):
    c = ""
    if key == "vtrim":
        c = vsl("start", "Start", 0, 1000, 0, "data-start") + vsl("end", "End", 0, 1000, 1000, "data-end") + '<div class="ctl-h out"><b>Result</b><span data-len></span></div><div class="chips" style="margin-top:10px"><button class="chip on" data-pick="cut" data-v="exact">Exact cut</button><button class="chip" data-pick="cut" data-v="fast">Fast cut</button></div><p class="small" style="margin-top:8px">Exact cuts where you set it and takes longer. Fast keeps the original quality, but can start a moment earlier.</p>'
    elif key == "vmute":
        c = '<p class="small" style="margin-top:12px">The sound will be removed. The picture stays the same.</p>'
    elif key == "vmusic":
        c = ('<label class="filecard pickm"><span class="sq"><i class="ms">music_note</i></span><span class="t"><b>Choose music</b><span data-mname></span></span><input type="file" accept="audio/*" hidden data-music></label>'
             '<div class="chips" style="margin-top:10px"><button class="chip on" data-pick="mode" data-v="replace">Replace the sound</button><button class="chip" data-pick="mode" data-v="mix">Keep both</button></div>'
             + vsl("vol", "Music volume", 0, 200, 100, "data-vol"))
    elif key == "vgif":
        c = (vsl("gstart", "Start", 0, 100, 0, "data-gstart") + vsl("glen", "Length", 1, 10, 4, "data-glen")
             + '<div class="chips" style="margin-top:10px"><button class="chip" data-pick="gw" data-v="320">Small</button><button class="chip on" data-pick="gw" data-v="480">Medium</button></div>')
    return (f'<div id="vlab" class="lab" data-tool="{key}" data-state="empty">'
            '<div class="s-empty"><label class="drop"><input type="file" accept="video/*" hidden data-video><span class="ms">upload_file</span><b>Choose a video</b>'
            '<span class="small">or drop it here. It stays on your device.</span></label><p class="err" data-err></p></div>'
            '<div class="s-loading"><span class="spin"></span><p data-msg>Opening…</p></div>'
            '<div class="s-ready"><div class="col-a"><div class="filecard"><span class="sq"><i class="ms">movie</i></span><span class="t"><b data-name></b><span data-dur></span></span><button class="chip" data-again>Change</button></div>'
            f'<video class="vprev" controls playsinline preload="metadata"></video></div><div class="col-b">{c}<p class="err" data-err></p>'
            '<div class="lab-actions" style="margin-top:14px"><button class="btn btn-grad" data-save>Save</button></div></div></div>'
            '<div class="s-saving"><span class="spin"></span><p><span data-msg>Working…</span> <b data-prog></b></p><p class="small" style="margin-top:8px">Keep this page open.</p></div>'
            '<div class="s-done"><span class="ms ok">check_circle</span><b>Saved</b><div class="pv"></div><a class="dl" data-dl href="#"><span></span></a>'
            '<div class="lab-actions"><button class="btn btn-white" data-again>Do another</button></div></div>'
            '</div><p class="small" style="margin-top:12px;display:flex;gap:8px;align-items:center"><span class="ms" style="font-size:18px">lock</span>Works in your browser. Your video is not uploaded anywhere.</p>')

def collage_body():
    return ('<div id="clab" class="lab" data-state="empty">'
            '<div class="s-empty"><label class="drop"><input type="file" accept="video/*,image/*" multiple hidden><span class="ms">upload_file</span><b>Choose videos or photos</b>'
            '<span class="small">Two to four. They stay on your device.</span></label><p class="err" data-err></p></div>'
            '<div class="s-loading"><span class="spin"></span></div>'
            '<div class="s-ready"><div class="col-a"><div class="cprev"></div></div><div class="col-b">'
            '<div class="group-head" style="margin:0 0 8px">Layout</div><div class="chips wrapc" data-layouts></div>'
            '<div class="group-head" style="margin:14px 0 8px">Shape</div><div class="chips wrapc"><button class="chip on" data-pick="shape" data-v="square">Square</button><button class="chip" data-pick="shape" data-v="portrait">Tall</button><button class="chip" data-pick="shape" data-v="wide">Wide</button></div>'
            '<div data-list class="jlist" style="margin-top:14px"></div>'
            '<label class="chip cmore" style="margin-top:10px">Add more<input type="file" accept="video/*,image/*" multiple hidden></label>'
            '<p class="small" style="margin-top:10px" data-hint></p><p class="err" data-err></p>'
            '<div class="lab-actions" style="margin-top:14px"><button class="btn btn-grad" data-save>Save</button></div></div></div>'
            '<div class="s-saving"><span class="spin"></span><p><span data-msg>Working…</span> <b data-prog></b></p><p class="small" style="margin-top:8px">Keep this page open. This can take a minute.</p></div>'
            '<div class="s-done"><span class="ms ok">check_circle</span><b>Saved</b><div class="pv"></div><a class="dl" data-dl href="#"><span></span></a>'
            '<div class="lab-actions"><button class="btn btn-white" data-again>Make another</button></div></div>'
            '</div><p class="small" style="margin-top:12px;display:flex;gap:8px;align-items:center"><span class="ms" style="font-size:18px">lock</span>Works in your browser. Your files are not uploaded anywhere.</p>')

BODIES = {"drum-pad": drum_body, "mixer": mixer_body, "video-collage": collage_body, "video-editor": editor_body}

# The app-exact editors live in their own modules (ve.py = Video Editor, mx.py = Audio Mixer), each
# with body() -> html, SCRIPTS (js paths, loaded in order after lab.js and video.js) and CSS (one path).
# When a module is present it replaces the simple version above.
PORTS = {}
for _slug, _mod in (("video-editor", "ve"), ("mixer", "mx"), ("drum-pad", "dp")):
    try:
        _m = __import__(_mod)
        import os as _os
        _here = _os.path.dirname(_os.path.abspath(__file__))
        if all(_os.path.exists(_os.path.join(_here, f)) for f in list(_m.SCRIPTS) + [_m.CSS]):   # a port still being written is not plugged in
            PORTS[_slug] = _m
            BODIES[_slug] = _m.body
    except ImportError:
        pass
for _s, _k in VKEY.items(): BODIES[_s] = (lambda k: (lambda: video_body(k)))(_k)

def rows(icon):
    def grp(name, items, top=0):
        return (f'<div class="group-head big" style="margin-top:{top}px">{name}</div><div class="tcards tiles">' +
                "".join(ui.card(f"/online/{slug}/", h1, lead, ui.tool_media(slug, icon(ic)), '<span class="need">Free</span>')
                        for slug, title, h1, lead, ic, js, rel, tut in items) + '</div>')
    return grp("Play and create", APPS) + grp("Video tools", VIDEO, 28) + '<div class="group-head big" style="margin-top:28px">Audio tools</div>' 

def pages(head, FOOT, stores, tool_row, icon, ver):
    out = {}
    for slug, title, h1, lead, ic, js, rel, tut in APPS + VIDEO:
        pg = head(title, lead + " Free, in your browser.", f"/online/{slug}/", "/online/")
        tl = f'<p style="margin-top:14px"><a href="{tut}">How to do this in the app, step by step →</a></p>' if tut else ""
        st = ('<ol class="steps"><li><i>1</i>' + ("Choose videos or photos" if slug == "video-collage" else "Choose a video") + '</li><li><i>2</i>' + ("Pick a layout" if slug == "video-collage" else "Set it up") + '</li><li><i>3</i>Save</li></ol>') if slug in BODIES and slug not in ("mixer", "drum-pad", "video-editor") else ""
        pg += (f'<style>:root{{--max:1640px}}</style><div class="page-head tool-head"><div class="wrap"><a class="kicker" href="/online/">Free online tools /</a><h1 class="page-title">{html.escape(h1)}</h1><p class="lead">{html.escape(lead)}</p></div></div>'
               f'<section style="padding-top:6px"><div class="wrap"><div class="toolbox">{st}{BODIES[slug]()}</div></div><div class="wrap">'
               f'<div class="group-head" style="margin-top:32px">Do more in the VoxBox app</div><div class="rows cols">{"".join(tool_row(r) for r in rel)}</div>{tl}'
               f'<div class="cta rv" style="margin-top:28px"><img class="app-icon" src="/media/icon-256.png" alt=""><h2 class="sec-title">Get VoxBox</h2><p class="lead">Free on the App Store and Google Play.</p>{stores()}</div>'
               f'</div></section><script src="{ver("lab.js")}" defer></script>' + (f'<script src="{ver("video.js")}" defer></script>' if js in ("collage.js", "editor.js") else "") + f'<script src="{ver(js)}" defer></script>')
        if slug in PORTS:   # app-exact editor: its own stylesheet and scripts
            p = PORTS[slug]
            pg = pg[:pg.rindex(f'<script src="{ver(js)}" defer></script>')] + f'<script src="{ver("video.js")}" defer></script>' * (js != "editor.js") + f'<script src="{ver("pay.js")}" defer></script>' + "".join(f'<script src="{ver(x)}" defer></script>' for x in p.SCRIPTS)
            pg = pg.replace('<div class="page-head tool-head">', f'<link rel="stylesheet" href="{ver(p.CSS)}"><div class="page-head tool-head port-head">', 1)
        out[f"online/{slug}/index.html"] = pg + FOOT
    return out
