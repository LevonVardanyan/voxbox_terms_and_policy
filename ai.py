"""AI tools on the web (/ai/): the paid tools of the app, run on our server (ai.js + ai.css).
Each run costs credits from the visitor's VoxBox account. No free runs, no web payment."""
import html
import ui

# slug, key (ai.js data-tool), id in build.py TOOLS, name, one line, icon, kind, accept, the three steps, button, related app tools
# Names and lines are the app's own (build.py TOOLS) — keep them the same when that list changes.
TOOLS = [
    ("remove-vocals", "split", "splitParts", "Audio separator", "Remove vocals or split a song into instruments", "call_split", "file", "audio/*,video/*",
     ("Choose a song", "Pick the parts", "Listen and save"), "Split the song", ["karaoke", "cleanNoise", "cut"]),
    ("remove-noise", "denoise", "cleanNoise", "Remove noise", "Remove hiss, hum and room noise", "auto_fix_high", "file", "audio/*,video/*",
     ("Choose a recording", "Check the price", "Listen and save"), "Remove the noise", ["voiceOnly", "record", "speechToText"]),
    ("text-to-speech", "tts", "textToSpeech", "Text to speech", "Type words, hear them in a real voice", "record_voice_over", "text", None,
     ("Type your text", "Pick a voice", "Listen and save"), "Make the voice", ["changeVoice", "captions", "aiMusic"]),
    ("speech-to-text", "stt", "speechToText", "Speech to text", "Turn what is said into text", "svg:speech_to_text", "file", "audio/*,video/*",
     ("Choose a recording", "Check the price", "Copy the text"), "Get the text", ["captions", "cleanNoise", "record"]),
    ("music", "music", "aiMusic", "AI music", "Background music in any style", "music_note", "text", None,
     ("Describe the music", "Set the length", "Listen and save"), "Make the music", ["aiSong", "aiSoundEffect", "cut"]),
    ("sound-effect", "sfx", "aiSoundEffect", "AI sound effect", "Any sound, from a short description", "graphic_eq", "text", None,
     ("Describe the sound", "Set the length", "Listen and save"), "Make the sound", ["aiMusic", "effects", "cut"]),
    ("song", "song", "aiSong", "AI song", "A full song with singing, from a few words", "queue_music", "text", None,
     ("Describe the song", "Pick the options", "Listen and save"), "Make the song", ["aiMusic", "karaoke", "splitParts"]),
    ("voice-changer", "voice", "changeVoice", "AI voice changer", "Your recording in another voice", "record_voice_over", "file", "audio/*,video/*",
     ("Choose a recording", "Pick a voice", "Listen and save"), "Change the voice", ["voiceEffects", "textToSpeech", "cleanNoise"]),
    ("karaoke", "karaoke", "karaoke", "Karaoke", "Music without the singer, plus the words", "lyrics", "file", "audio/*,video/*",
     ("Choose a song", "Check the price", "Listen and save"), "Make karaoke", ["splitParts", "aiSong", "captions"]),
]
# build.py TOOLS id -> /ai/ slug, for "Try online" links from the tool lists
WEB_AI = {tid: slug for slug, key, tid, *_ in TOOLS}

GEM = '<img src="/icons/credit.svg" alt="">'
LANGS = [("", "Find the language for me"), ("en", "English"), ("es", "Spanish"), ("fr", "French"), ("de", "German"), ("it", "Italian"), ("pt", "Portuguese"),
         ("ru", "Russian"), ("uk", "Ukrainian"), ("pl", "Polish"), ("nl", "Dutch"), ("tr", "Turkish"), ("ar", "Arabic"), ("fa", "Persian"), ("hi", "Hindi"),
         ("id", "Indonesian"), ("vi", "Vietnamese"), ("th", "Thai"), ("ja", "Japanese"), ("ko", "Korean"), ("zh", "Chinese"), ("hy", "Armenian")]


def _area(k, label, hint, rows, maxlen, optional=False):
    opt = ' <i>optional</i>' if optional else ''
    return (f'<label class="ai-field"><span class="ai-lab"><b>{label}{opt}</b><span data-count="{k}"></span></span>'
            f'<textarea data-k="{k}" rows="{rows}" maxlength="{maxlen}" placeholder="{html.escape(hint)}"></textarea></label>')


def _slider(k, label, lo, hi, val, step=1):
    return (f'<div class="ctl"><div class="ctl-h"><b>{label}</b><span data-v="{k}"></span></div>'
            f'<input type="range" min="{lo}" max="{hi}" value="{val}" step="{step}" data-k="{k}" aria-label="{label}"></div>')


def _picks(k, items):
    return ('<div class="chips wrapc">' + "".join(f'<button type="button" class="chip{" on" if i == 0 else ""}" data-pick="{k}" data-v="{v}">{t}</button>'
                                                    for i, (v, t) in enumerate(items)) + '</div>')


def _voices(label):
    return (f'<div class="ctl"><div class="ctl-h"><b>{label}</b><button type="button" class="chip ai-sample" data-sample hidden>Hear it</button></div>'
            '<select data-k="voice" aria-label="Voice" disabled><option value="">Sign in to see the voices</option></select></div>')


def left(key):
    """The left column of a text tool: what the visitor writes."""
    if key == "tts":
        return _area("text", "Your text", "Type or paste the words to say", 9, 10000)
    if key == "music":
        return _area("text", "Describe the music", "For example: calm piano with soft rain, slow and warm", 6, 2000)
    if key == "sfx":
        return _area("text", "Describe the sound", "For example: a heavy wooden door closing in a big hall", 5, 2000)
    if key == "song":
        return (_area("text", "Describe the song", "For example: a happy birthday song for Anna, pop, upbeat", 4, 2000)
                + _area("lyrics", "Your own words", "Leave empty and the words are written for you", 6, 3000, True))
    return ""


def options(key):
    """The settings on the right, above the price."""
    if key == "split":
        return ('<div class="ctl-h ai-oh"><b>What to get</b></div>'
                + _picks("stems", [("2", "Voice and music"), ("4", "Voice, drums, bass, other"), ("6", "6 parts, with guitar and piano")]))
    if key == "stt":
        return ('<div class="ctl"><div class="ctl-h"><b>Language</b></div><select data-k="language" aria-label="Language">'
                + "".join(f'<option value="{v}">{t}</option>' for v, t in LANGS) + '</select></div>')
    if key == "tts":
        return _voices("Voice")
    if key == "music":
        return _slider("seconds", "Length", 10, 180, 30, 5)
    if key == "sfx":
        return _slider("seconds", "Length", 1, 22, 5)
    if key == "song":
        return ('<div class="ctl-h ai-oh"><b>Length</b></div>' + _picks("length", [("0", "Any"), ("60", "1 minute"), ("120", "2 minutes"), ("180", "3 minutes")])
                + '<div class="chips"><button type="button" class="chip" data-toggle="instrumental">Music only, no singing</button></div>')
    if key == "voice":
        return _voices("New voice") + '<div class="chips"><button type="button" class="chip" data-toggle="removeNoise">Also remove noise</button></div>'
    if key == "karaoke":
        return _area("lyrics", "The words of the song", "Paste them here if you have them. If not, we listen and write them down.", 5, 10000, True)
    return ""


def pay(button):
    """Price, balance, the reason the button is off (if any), and the button."""
    return ('<div class="ai-pay">'
            f'<div class="ai-line"><span>Price</span><b>{GEM}<span data-price>…</span></b></div>'
            '<p class="ai-pnote" data-pnote></p>'
            f'<div class="ai-line g-bal"><span>You have</span><b>{GEM}<span data-bal>…</span></b></div>'
            '</div>'
            '<div class="ai-gate g-checking"><span class="spin sm"></span><span>Checking your account…</span></div>'
            '<div class="ai-gate g-signin"><b>Sign in to use this tool</b><p>It uses credits from your VoxBox account.</p><a class="btn btn-white wide" href="/account/">Sign in</a></div>'
            '<div class="ai-gate g-need"><b>You need <span data-need></span>.</b><p data-pay-off>Credits are bought in the VoxBox app: sign in there with the same account.</p>'
            '<a class="btn btn-white wide" data-pay-off data-get href="/#download">Get the app</a>'
            '<a class="btn btn-white wide" data-pay-on hidden href="/account/#buy">Buy credits</a></div>'
            '<div class="ai-gate g-offline"><b>We could not reach the server</b><p data-offwhy>Check your internet connection.</p><button type="button" class="btn btn-white wide" data-retry>Try again</button></div>'
            '<div class="ai-gate g-off"><b>This tool is not available right now</b><p>Try again later, or use it in the VoxBox app.</p></div>'
            '<p class="ai-msg" data-msg role="alert"></p>'
            f'<button type="button" class="btn btn-grad wide" data-run disabled>{button}</button>')


def lab(key, kind, accept, button):
    file_tool = kind == "file"
    empty = ('<div class="s-empty"><div class="ai-gate g-signin ai-row"><span><b>Sign in to use this tool</b>It uses credits from your VoxBox account.</span>'
             '<a class="btn btn-white" href="/account/">Sign in</a></div>'
             f'<label class="drop" tabindex="0" role="button"><input type="file" accept="{accept}" hidden><span class="ms" aria-hidden="true">upload_file</span><b>Choose a file</b>'
             '<span class="small">or drop it here. It is sent to our server when you press the button.</span></label><p class="err" data-err></p></div>') if file_tool else ""
    col_a = ('<div class="filecard"><span class="sq"><img src="/icons/mixer_tool.svg?v=2" alt=""></span><span class="t"><b data-name></b><span data-dur></span></span>'
             '<button type="button" class="chip" data-change>Change</button></div><div data-orig></div>') if file_tool else left(key)
    return (f'<div id="ai" class="lab ai" data-tool="{key}" data-kind="{kind}" data-state="{"empty" if file_tool else "ready"}" data-gate="checking">'
            + empty +
            '<div class="s-loading"><span class="spin"></span><p data-lmsg>Opening…</p></div>'
            f'<div class="s-ready"><div class="col-a">{col_a}</div><div class="col-b">{options(key)}{pay(button)}</div></div>'
            '<div class="s-saving"><p class="ai-wmsg" data-wmsg>Working…</p><div class="ai-bar"><i data-bar></i></div><b class="ai-pct" data-pct></b>'
            '<p class="small" data-wsub></p><button type="button" class="chip" data-cancel hidden>Cancel</button></div>'
            '<div class="s-done"><span class="ms ok">check_circle</span><b data-dtitle>Done</b><div class="ai-out" data-out></div>'
            f'<p class="small ai-left">You have {GEM}<span data-bal>…</span> left.</p>'
            '<div class="lab-actions"><button type="button" class="btn btn-white" data-again>Do another</button></div></div>'
            '</div>')


COVERS = {"splitParts": "split_parts", "cleanNoise": "clean_noise", "textToSpeech": "voiceover", "speechToText": "speech_to_text", "aiMusic": "music",
          "aiSoundEffect": "sound_effect", "aiSong": "song", "changeVoice": "change_voice", "karaoke": "karaoke"}
def _cover(tid, fallback):
    import os
    c = COVERS.get(tid)
    if c and os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), "media", "tools", c + ".webp")):
        return f'<img class="shot" src="/media/tools/{c}.webp" alt="" loading="lazy">'
    return ui.icon_media(fallback)

def cards(icon, only=None):
    """Picture cards for the tools (the /ai/ index; build.py can also place them on other pages)."""
    return "".join(ui.card(f"/ai/{slug}/", name, line, _cover(tid, icon(ic)), f'<span class="need">{GEM}Credits</span>')
                   for slug, key, tid, name, line, ic, *_ in TOOLS if only is None or tid in only)


def pages(head, FOOT, stores, tool_row, icon, ver):
    out = {}
    css = f'<link rel="stylesheet" href="{ver("ai.css")}">'
    js = f'<script src="{ver("xfer.js")}" defer></script><script src="{ver("ai.js")}" defer></script><script src="{ver("pay.js")}" defer></script>'
    idx = head("AI tools online — VoxBox", "Remove vocals, remove noise, text to speech, speech to text, AI music and songs, in your browser with your VoxBox credits.", "/ai/", "/ai/")
    idx += (f'{css}<style>:root{{--max:1640px}}</style><div class="page-head tool-head"><div class="wrap"><h1 class="page-title">AI tools</h1>'
            '<p class="lead">The AI tools of the VoxBox app, here in your browser. They run on our server and use credits from your VoxBox account.</p></div></div>'
            '<section style="padding-top:6px"><div class="wrap">'
            '<div class="ai-acct" data-ai-index data-gate="checking">'
            '<span class="g-checking"><span class="spin sm"></span>Checking your account…</span>'
            f'<span class="g-in">You have <b>{GEM}<span data-bal>…</span></b></span>'
            '<span class="g-signin">Sign in to use these tools.<a class="chip on" href="/account/">Sign in</a></span>'
            '<span class="g-offline">We could not reach the server.<button type="button" class="chip" data-retry>Try again</button></span>'
            '</div>'
            f'<div class="tcards tiles">{cards(icon)}</div>'
            '<p class="small" style="margin-top:14px">Every run uses credits. If a run fails, the credits come back. '
            '<span data-pay-off>Credits are bought in the VoxBox app: sign in there with the same account.</span>'
            '<span data-pay-on hidden><a href="/account/#buy">Buy credits</a> on your account page.</span></p>'
            f'<div class="cta rv" style="margin-top:28px"><img class="app-icon" src="/media/icon-256.png" alt=""><h2 class="sec-title">Get VoxBox</h2>'
            f'<p class="lead">Buy credits and use every tool on your phone.</p>{stores()}</div></div></section>{js}')
    out["ai/index.html"] = idx + FOOT
    for slug, key, tid, name, line, ic, kind, accept, steps, button, rel in TOOLS:
        pg = head(f"{name} online — VoxBox", f"{line}. In your browser, with credits from your VoxBox account.", f"/ai/{slug}/", "/ai/")
        st = '<ol class="steps">' + "".join(f'<li><i>{i + 1}</i>{s}</li>' for i, s in enumerate(steps)) + '</ol>'
        sent = "Your file is sent to our server to be processed." if kind == "file" else "Your text is sent to our server to be processed."
        others = "".join(f'<a class="chip" href="/ai/{s}/">{html.escape(n)}</a>' for s, k, t, n, *_ in TOOLS if s != slug)
        pg += (f'{css}<style>:root{{--max:1640px}}</style><div class="page-head tool-head"><div class="wrap"><a class="kicker" href="/ai/">AI tools /</a>'
               f'<h1 class="page-title">{html.escape(name)}</h1><p class="lead">{html.escape(line)}</p></div></div>'
               f'<section style="padding-top:6px"><div class="wrap"><div class="aibox" data-step="1">{st}{lab(key, kind, accept, button)}</div>'
               f'<p class="small ai-sent"><span class="ms" style="font-size:18px" aria-hidden="true">upload_file</span>{sent} Each run uses credits. If a run fails, the credits come back.</p>'
               f'<div class="group-head" style="margin-top:32px">Do more in the VoxBox app</div><div class="rows cols">{"".join(tool_row(r) for r in rel)}</div>'
               f'<div class="cta rv" style="margin-top:28px"><img class="app-icon" src="/media/icon-256.png" alt=""><h2 class="sec-title">Get VoxBox</h2><p class="lead">Free on the App Store and Google Play.</p>{stores()}</div>'
               f'<div class="group-head" style="margin-top:28px">More AI tools</div><div class="ask-chips toc">{others}</div></div></section>{js}')
        out[f"ai/{slug}/index.html"] = pg + FOOT
    return out
