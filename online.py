"""Free online tools (/online/): small real tools that run in the visitor's browser (lab.js).
No upload, no server, no cost. Each page ends with the matching VoxBox tool."""
import html
import ui

# slug, tool key, title, h1, lead, icon, accept, related app tools, tutorial url, button label
TOOLS = [
    ("audio-trimmer", "trim", "Online audio trimmer — cut MP3 and other audio free", "Trim audio online",
     "Cut a song or recording to the part you need. Drag Start and End, listen, and save.", "svg:tool_cut", "audio/*,video/*",
     ["cut", "splitParts", "cleanNoise"], "/tutorials/tools/quick-edits-trim-volume-speed/"),
    ("audio-converter", "convert", "Online audio converter — to MP3 or WAV, free", "Convert audio to MP3 or WAV",
     "Open a sound or a video and save its audio as MP3 or WAV.", "svg:tool_convert", "audio/*,video/*",
     ["converter", "videoToMp3", "cut"], "/tutorials/tools/convert-audio/"),
    ("video-to-mp3", "extract", "Video to MP3 online — save the sound of a video, free", "Video to MP3",
     "Pick a video and save its sound as an MP3 file.", "svg:tool_convert", "video/*,audio/*",
     ["videoToMp3", "captions", "splitParts"], None),
    ("volume-changer", "volume", "Make audio louder online — change volume, fade in and out", "Change volume online",
     "Make a file louder or quieter, and add a soft start or ending.", "svg:tool_volume", "audio/*,video/*",
     ["volume", "equalizer", "effects"], "/tutorials/tools/change-volume/"),
    ("speed-changer", "speed", "Change audio speed online — faster or slower, free", "Change audio speed online",
     "Make a sound faster or slower. Like a tape: faster also sounds higher.", "svg:tool_speed", "audio/*,video/*",
     ["speed", "cut", "voiceEffects"], "/tutorials/tools/change-speed/"),
    ("reverse-audio", "reverse", "Reverse audio online — play a sound backwards, free", "Reverse audio online",
     "Turn a sound around and hear it backwards.", "svg:reverse", "audio/*,video/*",
     ["reverse", "voiceEffects", "effects"], "/tutorials/tools/reverse-audio/"),
    ("voice-recorder", "record", "Online voice recorder — record and save as MP3, free", "Voice recorder online",
     "Record your voice with your microphone and save it as MP3 or WAV.", "svg:tool_recorder", None,
     ["record", "cleanNoise", "speechToText"], "/tutorials/tools/record-your-voice/"),
    ("metronome", "metronome", "Online metronome with tap tempo — free", "Metronome",
     "A steady click to play along with. Set the tempo or tap it.", "graphic_eq", None,
     ["drumPad", "record", "aiMusic"], "/tutorials/audio-mixer/metronome/"),
    ("equalizer", "equalizer", "Online audio equalizer — bass, mids and treble", "Equalizer online",
     "Add bass, clear up the middle, or brighten the top of a sound.", "svg:tool_equalizer", "audio/*,video/*",
     ["equalizer", "effects", "volume"], None),
    ("reverb-and-echo", "effects", "Add reverb or echo to audio online", "Reverb and echo online",
     "Put a sound in a big room, or give it an echo.", "svg:tool_effects", "audio/*,video/*",
     ["effects", "voiceEffects", "equalizer"], None),
    ("voice-changer", "voice", "Online voice changer — robot, chipmunk, deep voice", "Voice changer online",
     "Make a voice sound like a robot, a chipmunk, a giant, a cave or a phone call.", "svg:voice_changer", "audio/*,video/*",
     ["voiceEffects", "changeVoice", "record"], "/tutorials/tools/voice-effects/"),
    ("ringtone-maker", "ringtone", "Ringtone maker online — cut a song into a ringtone, free", "Ringtone maker",
     "Pick the best part of a song and save it with a soft start and ending.", "svg:tool_cut", "audio/*,video/*",
     ["cut", "volume", "converter"], None),
    ("audio-joiner", "join", "Audio joiner online — merge songs into one file, free", "Join audio files",
     "Put several sounds one after another and save them as one file.", "svg:mixer_tool", "audio/*,video/*",
     ["cut", "converter", "record"], None),
]

# these need Pro in the app, so on the web they play the result but saving needs Pro too
PRO = {"equalizer", "effects", "voice"}

# the saving step: a progress bar with the percent, and Cancel (lab.js, video.js and collage.js drive it)
SAVING = ('<div class="s-saving"><p class="vb-pmsg"><span data-smsg data-msg>{msg}</span></p><div class="vb-bar"><i></i></div>'
          '<b class="vb-pc" data-prog></b>{note}<button class="btn btn-white vb-cancel" data-cancel>Cancel</button></div>')
HINT = ('<p class="small vb-keys"><span>Drag the white handles on the wave to set the start and end.</span>'
        '<span class="kb"> Space plays and pauses. <kbd>I</kbd> and <kbd>O</kbd> set the start and end at the playhead.</span></p>')

def related(tool_row, rel, slug):
    """The "Do more in the VoxBox app" row, without the tool of this page; the grid gets as many columns as rows."""
    items = [r for r in (tool_row(x) for x in rel) if f'href="/online/{slug}/"' not in r]
    return f'<div class="rows cols n{len(items)}">{"".join(items)}</div>'

PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" class="i-play"><path d="M8 5v14l11-7z"/></svg><svg viewBox="0 0 24 24" fill="currentColor" class="i-stop"><path d="M7 7h10v10H7z"/></svg>'

def controls(key):
    def sl(k, label, lo, hi, val, out, step=1):
        return f'<div class="ctl"><div class="ctl-h"><b>{label}</b><span {out}></span></div><input type="range" min="{lo}" max="{hi}" value="{val}" step="{step}" data-k="{k}" aria-label="{label}"></div>'
    def picks(k, items):
        return '<div class="chips wrapc">' + "".join(f'<button class="chip{" on" if i == 0 else ""}" data-pick="{k}" data-v="{v}">{t}</button>' for i, (v, t) in enumerate(items)) + '</div>'
    if key == "equalizer":
        return sl("bass", "Bass", -12, 12, 0, "data-v-bass") + sl("mid", "Middle", -12, 12, 0, "data-v-mid") + sl("treble", "Treble", -12, 12, 0, "data-v-treble")
    if key == "effects":
        return picks("fx", [("reverb", "Reverb"), ("echo", "Echo")]) + sl("amount", "Amount", 0, 100, 50, "data-amount")
    if key == "voice":
        return picks("voice", [("robot", "Robot"), ("chipmunk", "Chipmunk"), ("deep", "Giant"), ("cave", "Cave"), ("phone", "Phone call")])
    if key == "join":
        return '<label class="chip" style="margin-top:10px">Add more files<input type="file" accept="audio/*,video/*" multiple hidden data-more></label><p class="err" data-err></p>'
    if key in ("trim", "ringtone"):
        fades = '<div class="chips"><button class="chip on" data-toggle="fadeIn">Fade in</button><button class="chip on" data-toggle="fadeOut">Fade out</button></div>' if key == "ringtone" else ""
        def tf(k, label):
            return (f'<div class="ctl"><div class="ctl-h"><b>{label}</b><input class="tfield" data-t="{k}" value="0:00.0" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="{label} time (minutes:seconds)" title="Type a time, like 1:05.5"></div>'
                    f'<input type="range" min="0" max="1000" value="{0 if k == "start" else 1000}" data-k="{k}" aria-label="{label}"></div>')
        return tf("start", "Start") + tf("end", "End") + fades
    if key == "volume":
        return ('<div class="ctl"><div class="ctl-h"><b>Volume</b><span data-gain>100%</span></div><input type="range" min="0" max="300" value="100" data-k="gain" aria-label="Volume"></div>'
                '<div class="chips"><button class="chip" data-toggle="fadeIn">Fade in</button><button class="chip" data-toggle="fadeOut">Fade out</button></div>')
    if key == "speed":
        return '<div class="ctl"><div class="ctl-h"><b>Speed</b><span data-rate>1×</span></div><input type="range" min="50" max="200" value="100" step="5" data-k="rate" aria-label="Speed"></div>'
    if key == "reverse":
        return '<p class="small">The sound is turned around. Press play to hear it backwards.</p>'
    return ""

def lab(key, accept):
    if key == "metronome":
        return ('<div id="lab" class="lab" data-tool="metronome" data-state="ready"><div class="metro">'
                '<div class="bpm"><button class="rb" data-m="minus" aria-label="Slower">−</button><div><b data-bpm>120</b><span>BPM</span></div><button class="rb" data-m="plus" aria-label="Faster">+</button></div>'
                '<input type="range" min="40" max="240" value="120" data-m="bpm" aria-label="Tempo">'
                '<div class="beats"></div>'
                '<div class="ctl-h" style="justify-content:center;gap:14px"><b>Beats per bar</b><button class="rb sm" data-m="b-">−</button><span data-beats>4</span><button class="rb sm" data-m="b+">+</button></div>'
                '<div class="lab-actions"><button class="btn btn-white" data-m="tap">Tap tempo</button><button class="btn btn-grad" data-m="go"><span>Start</span></button></div>'
                '</div></div>')
    if key == "record":
        empty = ('<div class="rec"><b class="timer" data-timer>0:00.0</b><button class="recbtn" data-rec aria-label="Record"><i></i></button>'
                 '<p class="small rec-hint">Tap the red button to record. Tap it again to stop.</p><p class="err" data-err></p></div>')
    else:
        empty = (f'<label class="drop"><input type="file" accept="{accept}"{" multiple" if key == "join" else ""} hidden><span class="ms">upload_file</span><b>{"Choose files" if key == "join" else "Choose a file"}</b>'
                 f'<span class="small">or drop {"them" if key == "join" else "it"} here. {"They stay" if key == "join" else "It stays"} on your device.</span></label><p class="err" data-err></p>')
    fmts = '<div class="chips fmt"><button class="chip on" data-fmt="mp3">MP3</button><button class="chip" data-fmt="wav">WAV</button></div>'
    locked = ('<div class="s-locked"><img class="lockstar" src="/icons/star.svg" alt=""><b>Saving needs VoxBox Pro</b>'
              '<p data-pay-off>You can listen to the result here. To save it, get Pro in the VoxBox app.</p>'
              '<p data-pay-on hidden>You can listen to the result here. To save it, get Pro for your account.</p>'
              '<div class="lab-actions"><button class="btn btn-white" data-back>Back</button><a class="btn btn-grad" data-pay-off data-get href="/#download">Get the app</a>'
              '<a class="btn btn-grad" data-pay-on hidden href="/account/#buy">Get Pro</a></div></div>') if key in PRO else ""
    return (f'<div id="lab" class="lab" data-tool="{key}" data-state="empty"{" data-pro" if key in PRO else ""}>'
            f'<div class="s-empty">{empty}</div>'
            '<div class="s-loading"><span class="spin"></span><p data-msg>Opening…</p></div>'
            '<div class="s-ready"><div class="col-a">' + ('<div data-list class="jlist"></div>' + controls(key) if key == "join" else '<div class="filecard"><span class="sq"><img src="/icons/mixer_tool.svg?v=2" alt=""></span><span class="t"><b data-name></b><span data-dur></span></span><button class="chip" data-again>Change</button></div>') +
            ('<canvas class="trimwave"></canvas>' if key in ("trim", "ringtone") else '<canvas></canvas>') + f'{HINT if key in ("trim", "ringtone") else ""}</div><div class="col-b">{"" if key == "join" else controls(key)}'
            '<div class="ctl-h out"><b>Result</b><span data-len></span></div>'
            f'<div class="lab-row">{fmts}<div class="lab-actions"><button class="play" data-play aria-label="Play">{PLAY}</button><button class="btn btn-grad" data-save>Save</button></div></div>'
            + ('' if key == "join" else '<p class="err" data-err></p>') + '</div></div>'
            + SAVING.format(msg="Saving…", note="") +
            '<div class="s-done"><span class="ms ok">check_circle</span><b>Saved</b><a class="dl" data-dl href="#"><span></span></a>'
            '<div class="lab-actions"><button class="btn btn-white" data-again>Do another</button></div></div>'
            + locked + '</div>')

def steps(a, b, c="Save"):
    # the three things to do, lit one after another as the tool moves on (CSS reads the tool's state)
    return f'<ol class="steps"><li><i>1</i>{a}</li><li><i>2</i>{b}</li><li><i>3</i>{c}</li></ol>'

STEPS = {"record": ("Record", "Listen"), "join": ("Choose files", "Put them in order"), "convert": ("Choose a file", "Pick the format"), "extract": ("Choose a video", "Listen"),
         "trim": ("Choose a file", "Set start and end"), "ringtone": ("Choose a song", "Set start and end")}

# Extra words people type for each online tool (the search on /online/ also reads titles and lines).
EXTRA_WORDS = {
    "audio-trimmer": "crop shorten clip song part split", "audio-converter": "change format m4a ogg flac wav mp3 file type",
    "video-to-mp3": "extract audio sound from video music from video", "volume-changer": "loud quiet boost increase decrease gain normalize",
    "speed-changer": "tempo fast slow slowed sped up nightcore", "reverse-audio": "backwards rewind", "voice-recorder": "mic microphone record voice memo sing",
    "metronome": "bpm beat tempo click rhythm", "equalizer": "eq bass boost treble mids tone", "reverb-and-echo": "effect hall room delay space",
    "voice-changer": "effect robot chipmunk deep funny pitch", "ringtone-maker": "ringtone iphone android phone alarm notification",
    "audio-joiner": "join merge combine concat glue songs together", "video-editor": "edit video cut join text music captions montage reels tiktok youtube",
    "mixer": "mix multitrack tracks layers mashup voice over music record", "drum-pad": "drums beat maker pads music make beats",
    "video-trimmer": "cut crop shorten clip video", "mute-video": "silent no audio without sound take sound off", "add-music-to-video": "song soundtrack background music audio to video",
    "video-to-gif": "gif animation meme", "video-collage": "grid split screen side by side photos videos together",
}

def pages(head, FOOT, stores, tool_row, icon, ver, top_rows=""):
    out = {}
    rows = "".join(ui.card(f"/online/{slug}/", h1, lead, ui.tool_media(slug, icon(ic)), '<span class="need"><img src="/icons/star.svg" alt="">Pro</span>' if key in PRO else '<span class="need">Free</span>')
                   for slug, key, title, h1, lead, ic, acc, rel, tut in TOOLS)
    idx = head("Free online audio tools — VoxBox", "Free tools that work in your browser: trim audio, convert to MP3, video to MP3, change volume and speed, reverse, record, metronome.", "/online/", "/online/")
    import json, studio
    words = {t[0]: t[2] + " " + t[3] + " " + t[4] for t in TOOLS}
    words.update({t[0]: t[1] + " " + t[2] + " " + t[3] for t in studio.APPS + studio.VIDEO})
    for k, v in EXTRA_WORDS.items(): words[k] = words.get(k, "") + " " + v
    SEARCH = f'<script>window.OKW = {json.dumps(words)};</script>'
    idx += (f'<style>:root{{--max:1640px}}</style><div class="page-head tool-head"><div class="wrap"><h1 class="page-title">Free online tools</h1><p class="lead">Quick jobs you can do right here, in your browser. No sign-up. Your files never leave your device.</p>'
            '<div class="ask" id="oask"><label class="ask-field"><span class="ms">search</span><input type="search" placeholder="What do you want to do?" aria-label="What do you want to do?" autocomplete="off"></label></div></div></div>'
            + SEARCH + f'<section style="padding-top:6px"><div class="wrap" id="otools">' + top_rows + f'<div class="tcards tiles">{rows}</div>'
            '<p class="ask-none" id="no-otools" hidden>No online tool for that. Try “cut”, “mp3”, “music” or “voice”.</p>'
            f'<div class="cta rv" style="margin-top:28px"><img class="app-icon" src="/media/icon-256.png" alt=""><h2 class="sec-title">Need more?</h2><p class="lead">Remove vocals, AI songs and video, multitrack mixing and a full video editor are in the app.</p>{stores()}</div></div></section>')
    out["online/index.html"] = idx + FOOT
    for slug, key, title, h1, lead, ic, acc, rel, tut in TOOLS:
        pg = head(title, lead + (" In your browser, nothing is uploaded." if key in PRO else " Free, in your browser, nothing is uploaded."), f"/online/{slug}/", "/online/")
        tl = f'<p style="margin-top:14px"><a href="{tut}">How to do this in the app, step by step →</a></p>' if tut else ""
        others = "".join(f'<a class="chip" href="/online/{s}/">{html.escape(h)}</a>' for s, k, t, h, *_ in TOOLS if s != slug)
        st = "" if key == "metronome" else steps(*STEPS.get(key, ("Choose a file", "Listen and adjust")))
        pg += (f'<style>:root{{--max:1640px}}</style><div class="page-head tool-head"><div class="wrap"><a class="kicker" href="/online/">Free online tools /</a><h1 class="page-title">{html.escape(h1)}</h1><p class="lead">{html.escape(lead)}</p></div></div>'
               f'<section style="padding-top:6px"><div class="wrap"><div class="toolbox{" slim" if key == "metronome" else ""}">{st}{lab(key, acc)}</div>'
               '<p class="small" style="margin-top:12px;display:flex;gap:8px;align-items:center"><span class="ms" style="font-size:18px">lock</span>Works in your browser. Your file is not uploaded anywhere.</p>'
               f'<div class="group-head" style="margin-top:32px">Do more in the VoxBox app</div>{related(tool_row, rel, slug)}{tl}'
               f'<div class="cta rv" style="margin-top:28px"><img class="app-icon" src="/media/icon-256.png" alt=""><h2 class="sec-title">Get VoxBox</h2><p class="lead">Free on the App Store and Google Play.</p>{stores()}</div>'
               f'<div class="group-head" style="margin-top:28px">More free tools</div><div class="ask-chips toc">{others}</div></div></section>'
               f'<script src="{ver("lab.js")}" defer></script>' + (f'<script src="{ver("pay.js")}" defer></script>' if key in PRO else ""))
        out[f"online/{slug}/index.html"] = pg + FOOT
    return out
