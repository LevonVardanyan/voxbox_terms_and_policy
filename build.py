#!/usr/bin/env python3
"""Builds the VoxBox pages of zazavoxbox.com (shared header + footer).

    python3 build.py

Writes index.html, tools/, models/, faq/, support/, press/. Privacy policy,
terms, /get, app-ads.txt and the other apps' pages are separate and untouched.

Design = the app's own design system (new look): tokens in styles.css come from
lib/utils/app_theme.dart + lib/new_look/widgets/nl_tokens.dart; components copy
NlTopBar, the Ask field, NlHomeHero, NlEditorCard, NlPictureToolCard, NlToolRow.
Facts come from code: tool names/lines/groups/search words from
lib/new_look/nl_tool_catalog.dart + app_en.arb, icons = the app's own (SVGs in
/icons from assets/icons, Material Symbols for Material icons), models from the
server's lib/video_catalog.js. Keep them in sync.
"""
import os, html, json

ROOT = os.path.dirname(os.path.abspath(__file__))
import hashlib
# Old simple editors, replaced by the app ports (ve/, mx/, dp/). studio.py still names them, but the
# port pages drop their script tag; the check after the build makes sure no page links them.
RETIRED = {"mixer.js", "drum.js", "editor.js"}
def ver(name):
    """File URL with its content hash, so browsers and the CDN never pair new pages with an old cached copy."""
    full = os.path.join(ROOT, name)
    if name in RETIRED and not os.path.exists(full): return f"/{name}?v=retired"
    return f"/{name}?v=" + hashlib.md5(open(full, "rb").read()).hexdigest()[:8]
PLAY = "https://play.google.com/store/apps/details?id=com.zaza.beatbox"
IOS = "https://apps.apple.com/app/voxbox-ai-video-audio-editor/id6758082200"
MAIL = "development@zazavoxbox.com"

APPLE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.37 12.7c-.02-2.3 1.88-3.4 1.97-3.46-1.07-1.57-2.74-1.78-3.33-1.8-1.42-.14-2.77.83-3.49.83-.72 0-1.83-.81-3.01-.79-1.55.02-2.98.9-3.78 2.29-1.61 2.8-.41 6.94 1.16 9.21.77 1.11 1.68 2.36 2.88 2.31 1.16-.05 1.6-.75 3-.75s1.79.75 3.01.73c1.25-.02 2.04-1.13 2.8-2.25.88-1.29 1.24-2.54 1.26-2.6-.03-.01-2.42-.93-2.47-3.72zM14.07 5.94c.64-.78 1.07-1.85.95-2.92-.92.04-2.03.61-2.69 1.38-.59.68-1.11 1.78-.97 2.83 1.02.08 2.07-.52 2.71-1.29z"/></svg>'
PLAYICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#00d4ff" d="M3.6 1.8c-.3.3-.5.8-.5 1.4v17.6c0 .6.2 1.1.5 1.4l9.7-10.2z"/><path fill="#00f076" d="m16.6 15.4-3.3-3.4-9.7 10.2c.4.4 1 .4 1.7 0z"/><path fill="#ffc900" d="m20.6 10.4-4-2.3-3.3 3.9 3.3 3.4 4-2.3c1.1-.7 1.1-2 0-2.7z"/><path fill="#ff3a44" d="M5.3 1.8c-.7-.4-1.3-.4-1.7 0l9.7 10.2 3.3-3.9z"/></svg>'

# ── The app's tool catalog (NlTool): id, name, line, group, icon, cover, kind, search words ──
# icon: "svg:<file>" = the app's own SVG in /icons, otherwise a Material Symbols name
# (the app uses the matching Material icon). kind: ai = uses credits, pro = Pro to export.
TOOLS = [
    # Create with AI
    ("aiVideo", "AI video", "Write a prompt, add a photo if you want", "create", "movie", "photo_to_video", "ai", ["video", "photo to video", "text to video", "veo", "generate", "animate"]),
    ("talkingPhoto", "Talking photo", "A photo that says your words", "create", "face_retouching_natural", "talking_photo", "ai", ["lip sync", "face", "avatar", "speak", "talk"]),
    ("aiSong", "AI song", "A full song with singing, from a few words", "create", "queue_music", "song", "ai", ["song", "singing", "lyrics", "suno", "birthday"]),
    ("aiMusic", "AI music", "Background music in any style", "create", "music_note", "music", "ai", ["music", "background music", "beat", "soundtrack"]),
    ("textToSpeech", "Text to speech", "Type words, hear them in a real voice", "create", "record_voice_over", "voiceover", "ai", ["voiceover", "voice over", "tts", "read aloud", "narration"]),
    ("aiSoundEffect", "AI sound effect", "Any sound, from a short description", "create", "graphic_eq", "sound_effect", "ai", ["sound effect", "sfx", "foley"]),
    # Songs
    ("splitParts", "Audio separator", "Remove vocals or split a song into instruments", "songs", "call_split", "remove_vocals", "ai", ["vocal remover", "remove vocals", "instrumental", "karaoke", "acapella", "stems", "split", "drums", "bass", "separate", "instruments", "minus"]),
    ("karaoke", "Karaoke", "Music without the singer, plus the words", "songs", "lyrics", "karaoke", "ai", ["lyrics", "sing along", "karaoke"]),
    ("drumPad", "Drum pad", "Play beats on pads and record them", "songs", "svg:drum_pad_tool", None, "", ["drums", "beat maker", "pads"]),
    # Voice and speech
    ("record", "Voice recorder", "Record your voice or any sound", "voice", "svg:tool_recorder", "record", "", ["record", "microphone", "mic"]),
    ("speechToText", "Speech to text", "Turn what is said into text", "voice", "svg:speech_to_text", "speech_to_text", "ai", ["transcribe", "transcript", "subtitles", "text"]),
    ("cleanNoise", "Remove noise", "Remove hiss, hum and room noise", "voice", "auto_fix_high", "clean_noise", "ai", ["clean noise", "denoise", "noise reduction", "hiss", "hum"]),
    ("voiceOnly", "Isolate voice", "Keep the voice, drop music and background", "voice", "headset_mic", "voice_only", "ai", ["extract voice", "voice only", "isolate", "background"]),
    ("voiceEffects", "Voice effects", "Make a voice sound like a robot, a cave…", "voice", "svg:voice_changer", None, "pro", ["robot", "chipmunk", "funny voice", "pitch"]),
    ("changeVoice", "AI voice changer", "Your recording in another voice", "voice", "record_voice_over", "change_voice", "ai", ["change the voice", "voice changer", "another voice"]),
    # Video
    ("captions", "Auto captions", "Put the spoken words on a video", "video", "closed_caption", "captions", "ai", ["captions", "subtitles", "text on video"]),
    ("collage", "Video collage", "Put several videos and photos in one frame", "video", "auto_awesome_mosaic", "collage", "", ["collage", "grid", "split screen", "layout"]),
    ("dubVideo", "Translate video", "Your video in another language", "video", "translate", "dub_video", "ai", ["dub", "dubbing", "translate", "language"]),
    ("videoToMp3", "Video to MP3", "Save the sound of a video as an audio file", "video", "svg:tool_convert", None, "", ["extract audio", "mp3", "audio from video"]),
    # Edit audio
    ("cut", "Trim audio", "Keep one part of a file, or cut a part out", "edit", "svg:tool_cut", "cut", "", ["cut", "trim", "crop", "shorten"]),
    ("volume", "Change volume", "Make a file louder or quieter", "edit", "svg:tool_volume", "volume", "", ["volume", "louder", "quieter", "boost", "fade"]),
    ("speed", "Change speed", "Make a file faster or slower", "edit", "svg:tool_speed", None, "", ["speed", "tempo", "faster", "slower"]),
    ("reverse", "Reverse audio", "Play a file backwards", "edit", "svg:reverse", None, "", ["reverse", "backwards"]),
    ("converter", "Convert audio", "Save a file in another format", "edit", "svg:tool_convert", None, "", ["converter", "format", "mp3", "wav", "m4a"]),
    ("equalizer", "Equalizer", "Adjust bass, mids and treble", "edit", "svg:tool_equalizer", None, "pro", ["eq", "bass", "treble"]),
    ("effects", "Audio effects", "Add reverb, echo and other effects", "edit", "svg:tool_effects", None, "pro", ["effects", "reverb", "echo", "chorus"]),
]
GROUPS = [("create", "Create with AI"), ("songs", "Songs"), ("voice", "Voice and speech"), ("video", "Video"), ("edit", "Edit audio")]
T = {t[0]: t for t in TOOLS}
# NlTool.coverSubjectX: where the subject is in each 16:9 cover, so a tall card crops to it like the app.
SUBJECT_X = {"captions": .40, "change_voice": .55, "clean_noise": .72, "collage": .5, "cut": .5, "dub_video": .7, "karaoke": .6, "music": .55,
             "photo_to_video": .7, "record": .72, "remove_vocals": .55, "song": .68, "sound_effect": .85, "speech_to_text": .57, "talking_photo": .75,
             "video_sound": .75, "voice_only": .72, "voiceover": .78, "volume": .42, "split_parts": .5}
LOOPS = {"photo_to_video", "talking_photo", "song", "music", "voiceover", "sound_effect", "remove_vocals", "collage", "captions"}
def cover_pos(cover):
    """CSS object-position that reproduces NlTool.coverAlignment (subject centred in a 3:4 crop)."""
    f = SUBJECT_X.get(cover, .5); visible = 0.75 / (16 / 9)
    x = max(-1.0, min(1.0, 2 * (f - visible / 2) / (1 - visible) - 1))
    return f"{(x + 1) * 50:.0f}% 50%"
def cover_media(cover, cls="cv", lazy=True, crop=True):
    pos = f' style="object-position:{cover_pos(cover)}"' if crop else ""
    img = f'<img class="{cls}" src="/media/tools/{cover}.webp" alt=""{" loading=lazy" if lazy else ""}{pos}>'
    vid = f'<video class="{cls} loop" muted loop playsinline preload="none" data-src="/media/tools/{cover}.mp4" aria-hidden="true"{pos}></video>' if cover in LOOPS else ""
    return img + vid
SLUGS = {"splitParts": "remove-vocals", "aiVideo": "ai-video-generator", "captions": "auto-captions", "aiSong": "ai-song-generator", "textToSpeech": "text-to-speech", "cleanNoise": "noise-remover", "talkingPhoto": "talking-photo"}

ICON_NAMES = sorted({t[4] for t in TOOLS if not t[4].startswith("svg:")} |
                    {"search", "arrow_forward", "school", "check_circle", "menu", "auto_awesome", "block", "tune", "4k", "library_music", "cloud_sync", "play_arrow", "language", "devices", "download", "video_call", "upload_file", "lock", "qr_code_2", "pause", "stop", "undo", "redo", "zoom_in", "zoom_out", "content_cut", "delete", "content_copy", "mic", "add", "volume_up", "skip_previous", "person", "logout", "close", "volume_off", "image", "videocam", "movie", "music_note", "volume_off", "content_cut", "headphones", "first_page", "last_page", "ios_share", "tune", "trending_up", "trending_down", "title", "aspect_ratio", "fit_screen", "arrow_back", "photo_library", "graphic_eq", "add_photo_alternate", "grid_on", "circle", "stop_circle"} |
                    # the video editor port (ve.py)
                    {"ac_unit", "add", "add_photo_alternate", "animation", "arrow_back", "aspect_ratio", "audiotrack", "auto_awesome", "block", "blur_linear", "blur_on", "border_color", "brightness_high", "brightness_low", "change_history", "chevron_left", "chevron_right", "close", "colorize", "content_copy", "content_cut", "content_paste", "contrast", "crop", "delete", "device_thermostat", "download", "edit", "exposure", "filter_none", "find_replace", "fit_screen", "flip", "format_align_center", "format_align_left", "format_align_right", "format_color_fill", "fullscreen", "fullscreen_exit", "gradient", "grid_on", "grid_view", "image", "layers", "link_off", "mic", "movie", "music_note", "opacity", "open_in_full", "palette", "phone_android", "photo_camera", "play_circle", "redo", "remove", "restart_alt", "rotate_90_degrees_cw", "shuffle", "speed", "stacks", "swap_horiz", "sync_alt", "text_fields", "title", "tonality", "transform", "tune", "undo", "vignette", "volume_off", "volume_up", "wallpaper", "water_drop", "wb_sunny", "arrow_upward", "arrow_downward", "rotate_right", "rotate_left", "unfold_more", "unfold_less", "touch_app"} |
                    # site header, home, support, account
                    {"expand_more", "account_circle", "toll", "workspace_premium", "save", "public", "storage", "error"})
FONTS = ("https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&display=swap",
         "https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0&icon_names=" + ",".join(ICON_NAMES) + "&display=swap")

def icon(spec, cls=""):
    if spec.startswith("svg:"):
        v = "?v=2" if spec[4:] in ("mixer_tool", "drum_pad_tool") else ""   # these two were black (currentColor); cached copies must refresh
        return f'<img src="/icons/{spec[4:]}.svg{v}" alt="" width="24" height="24">'
    return f'<span class="ms {cls}" aria-hidden="true">{spec}</span>'

def tag(kind):
    if kind == "ai":
        return '<span class="gem"><img src="/icons/credit.svg" alt="">Credits</span>'
    if kind == "pro":
        return '<span class="star"><img src="/icons/star.svg" alt="">Pro</span>'
    return ""

# tools that also work on this site, in the browser (/online/<slug>/)
WEB = {"drumPad": "drum-pad", "record": "voice-recorder", "voiceEffects": "voice-changer", "collage": "video-collage", "videoToMp3": "video-to-mp3", "cut": "audio-trimmer",
       "volume": "volume-changer", "speed": "speed-changer", "reverse": "reverse-audio", "converter": "audio-converter", "equalizer": "equalizer", "effects": "reverb-and-echo"}
def tool_row(tid, href=None):
    _, name, line, _, ic, _, kind, _ = T[tid]
    web = '<span class="need web">Try online</span>' if tid in WEB else ""
    href = f"/{SLUGS[tid]}/" if tid in SLUGS else f"/online/{WEB[tid]}/" if tid in WEB else (href or f"/tools/#{tid}")
    return (f'<a class="row" href="{href}" id="{tid}"><span class="sq">{icon(ic)}</span>'
            f'<span class="t"><b>{name}</b><span>{line}</span></span>{web}{tag(kind)}</a>')

import ui
ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
def tool_card(tid, href="/#download"):
    # picture card for the Tools page: the app's cover (with its loop) or, for tools without one, the icon
    _, name, line, _, ic, cover, kind, _ = T[tid]
    href = f"/{SLUGS[tid]}/" if tid in SLUGS else f"/online/{WEB[tid]}/" if tid in WEB else href
    _w = "drum-pad-photo" if tid == "drumPad" else WEB.get(tid)
    media = cover_media(cover) if cover else (f'<img class="cv" src="/media/web/{_w}.webp" alt="" loading="lazy">' if _w and os.path.exists(os.path.join(ROOT_DIR, "media", "web", _w + ".webp")) else ui.icon_media(icon(ic)))
    tags = tag(kind) + ('<span class="need web">Try online</span>' if tid in WEB else "")
    return ui.card(href, name, line, media, tags, cid=tid)

def pic_card(tid, href="/tools/"):
    _, name, line, _, _, cover, kind, _ = T[tid]
    href = f"/{SLUGS[tid]}/" if tid in SLUGS else href
    gem = '<img class="gemc" src="/icons/credit.svg" alt="Uses credits">' if kind == "ai" else ""
    return (f'<a class="pic rv" href="{href}">{cover_media(cover)}{gem}'
            f'<span class="pt"><b>{name}</b><span>{line}</span></span></a>')

def stores():
    return (f'<div class="stores">'
            f'<a class="store" data-store="play" href="{PLAY}">{PLAYICON}<span><small>GET IT ON</small>Google Play</span></a>'
            f'<a class="store" data-store="ios" href="{IOS}">{APPLE}<span><small>Download on the</small>App Store</span></a>'
            f'</div>')

def phone(src, alt):
    return f'<div class="phone"><img src="/media/screens/{src}.webp" alt="{html.escape(alt)}" loading="lazy" width="750" height="1624"></div>'

import tutorials as _tut0
TUT_INDEX = [[t['title'], f"/tutorials/{a['slug']}/{t['slug']}/", a['name']] for a in _tut0.load() for t in a['tutorials']]
import legal as _legal0, online as _on0, studio as _st0, ai as _ai0
# The header: one "Tools" menu (three columns: free in the browser / AI tools with credits / in the
# phone app), then Tutorials, The app, Pricing, Support. Names and lines come from the tool lists
# (studio.py / online.py, ai.py, TOOLS above); the online lines are shortened for the menu.
_ONLINE_ALL = {a[0]: (a[2].replace(" online", ""), a[4]) for a in _st0.APPS + _st0.VIDEO}
_ONLINE_ALL.update({t[0]: (t[3].replace(" online", ""), t[5]) for t in _on0.TOOLS})
MENU_ONLINE = [("video-editor", "Clips, text and music in one video"), ("mixer", "Songs and your voice on tracks"), ("drum-pad", "Play and record beats"),
               ("audio-trimmer", "Cut the part you need"), ("video-to-mp3", "Save the sound of a video")]
MENU_AI = ["remove-vocals", "remove-noise", "text-to-speech", "song", "music"]
MENU_APP = [("/ai-video-generator/", "aiVideo"), ("/talking-photo/", "talkingPhoto"), ("/auto-captions/", "captions"), ("/tools/#dubVideo", "dubVideo")]
ONLINE_N = len(_on0.TOOLS) + len(_st0.APPS) + len(_st0.VIDEO)
PRICING_HREF = "/pricing/" if _legal0.WEB_PAY_LIVE else "/app/#pricing"
TOOL_PATHS = ("/online/", "/ai/", "/tools/", "/models/")
NAV = [("/tutorials/", "Tutorials"), ("/app/", "The app"), (PRICING_HREF, "Pricing", "/pricing/"), ("/support/", "Support")]
WORD = '<a class="word" href="/" aria-label="VoxBox home"><b>VoxBox</b><small>AI Media Editor</small></a>'

def _mi(href, ic, name, line):
    return f'<a class="mi" href="{href}"><span class="mi-ic">{icon(ic)}</span><span class="mi-t"><b>{html.escape(name)}</b><span>{html.escape(line)}</span></span></a>'

def _mega():
    _ai_t = {t[0]: t for t in _ai0.TOOLS}
    col1 = "".join(_mi(f"/online/{s}/", _ONLINE_ALL[s][1], _ONLINE_ALL[s][0], line) for s, line in MENU_ONLINE)
    col2 = "".join(_mi(f"/ai/{s}/", _ai_t[s][5], _ai_t[s][3], _ai_t[s][4]) for s in MENU_AI)
    col3 = "".join(_mi(h, T[t][4], T[t][1], T[t][2]) for h, t in MENU_APP) + _mi("/models/", "movie", "AI video models", "Gemini Omni, Kling, Grok, Seedance")
    def col(head_, sub, items, all_href, all_text):
        return (f'<div class="mega-col"><p class="mega-h">{head_}</p><p class="mega-s">{sub}</p>{items}'
                f'<a class="mega-all" href="{all_href}">{all_text}<span class="ms" aria-hidden="true">arrow_forward</span></a></div>')
    return ('<div class="mega" id="tools-menu">'
            + col("Free online", "In your browser, no install", col1, "/online/", f"All {ONLINE_N} online tools")
            + col('AI tools <img src="/icons/credit.svg" alt="" width="14" height="14">', "In your browser, paid with credits", col2, "/ai/", "All AI tools")
            + col("In the app", "iPhone, iPad and Android", col3, "/tools/", f"All {len(TOOLS)} app tools")
            + '</div>')
MEGA = None

def head(title, desc, path, current=None):
    global MEGA
    if MEGA is None: MEGA = _mega()
    def link(n):
        h, t = n[0], n[1]
        on = current is not None and current in (h, n[2] if len(n) > 2 else h)
        return f'<a href="{h}"{" aria-current=\"page\"" if on else ""}>{t}</a>'
    links = "".join(link(n) for n in NAV)
    tools_on = " on" if current in TOOL_PATHS else ""
    url = "https://zazavoxbox.com" + path
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#0c0c0e">
<meta property="og:type" content="website">
<meta property="og:site_name" content="VoxBox">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="https://zazavoxbox.com/media/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="apple-itunes-app" content="app-id=6758082200">
<link rel="icon" type="image/png" href="/favicon.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{FONTS[0]}">
<link rel="stylesheet" href="{FONTS[1]}">
<link rel="stylesheet" href="{ver("styles.css")}">
<script>(function(d){{d.classList.add('js');var k=0,ok=function(){{if(!k){{k=1;d.classList.add('ms-ok')}}}};try{{document.fonts.load('24px "Material Symbols Outlined"').then(ok,ok)}}catch(e){{ok()}}setTimeout(ok,2500)}})(document.documentElement)</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="wrap top-row">
    {WORD}
    <nav class="nav" id="site-nav" aria-label="Main">
      <div class="nav-tools"><button class="nav-btn{tools_on}" type="button" aria-expanded="false" aria-controls="tools-menu">Tools<span class="ms" aria-hidden="true">expand_more</span></button>{MEGA}</div>
      {links}
    </nav>
    <a class="pill get" data-get href="/#download"><span class="ms" aria-hidden="true" style="font-size:20px">download</span>Get the app</a>
    <a class="hdr-cred" href="/account/" hidden><img src="/icons/credit.svg" alt=""><b></b></a>
    <a class="acct-btn" href="/account/" aria-label="Account" title="Account"><span class="ms" aria-hidden="true">person</span><b></b></a>
    <button class="menu" type="button" aria-label="Menu" aria-expanded="false" aria-controls="site-nav"><span class="ms" aria-hidden="true">menu</span></button>
  </div>
</header>
<main id="main">
'''

FOOT = f'''</main>
<footer class="foot">
  <div class="wrap">
    <div class="foot-grid">
      <div>{WORD}<p>AI video and audio editor for iPhone, iPad and Android, by Zaza Media Apps.</p></div>
      <div><h4>App</h4><a href="/tools/">All tools</a><a href="/online/">Free online tools</a><a href="/ai/">AI tools online</a><a href="/tutorials/">Tutorials</a><a href="/models/">AI video models</a><a href="/app/">About the app</a><a href="/app/#pricing">Pro and credits</a><a href="/get">Download</a></div>
      <div><h4>Help</h4><a href="/faq/">FAQ</a><a href="/support/">Support</a><a href="/press/">Press</a></div>
      <div><h4>Legal</h4><a href="/privacy-policy/">Privacy policy</a><a href="/terms-of-use/">Terms of use</a><a href="/refund-policy/">Refund policy</a><a href="/acceptable-use/">Acceptable use</a><a href="/app-ads.txt">app-ads.txt</a></div>
    </div>
    <div class="foot-bottom"><span>© <span id="year">2026</span> Zaza Media Apps</span><span>{MAIL}</span></div>
  </div>
</footer>
<a class="float-get" data-get href="/#download"><img src="/media/icon-256.png" alt=""><span>VoxBox<small>Free on iPhone and Android</small></span><span class="btn btn-grad">Get</span></a>
<script>window.TUTS = {json.dumps(TUT_INDEX)};window.TOOLS = {json.dumps([{"id": t[0], "n": t[1], "l": t[2], "i": t[4], "k": t[6], "w": t[7], "o": WEB.get(t[0], ""), "a": _ai0.WEB_AI.get(t[0], "")} for t in TOOLS])};</script>
<script src="{ver("site.js")}" defer></script>
</body>
</html>
'''

# The online tools for the searches on Home and /tools/ (site.js): name, line, icon and the words people
# type (titles + online.py EXTRA_WORDS + a few file types the tools take or save, from lab.js/video.js/ve).
SEARCH_EXTRA = {"video-editor": "mp4", "video-trimmer": "mp4", "mute-video": "mp4", "add-music-to-video": "mp4", "video-collage": "mp4",
                "video-to-mp3": "mp4 mov", "video-to-gif": "mp4", "audio-converter": "mp4 to mp3"}
def _online_search():
    out = []
    for a in _st0.APPS + _st0.VIDEO:
        out.append({"s": a[0], "n": a[2].replace(" online", ""), "l": a[3], "i": a[4], "w": " ".join([a[1], _on0.EXTRA_WORDS.get(a[0], ""), SEARCH_EXTRA.get(a[0], "")])})
    for t in _on0.TOOLS:
        out.append({"s": t[0], "n": t[3].replace(" online", ""), "l": t[4], "i": t[5], "w": " ".join([t[2], _on0.EXTRA_WORDS.get(t[0], ""), SEARCH_EXTRA.get(t[0], "")]), "p": int(t[1] in _on0.PRO)})
    return out
ONLINE_JS = f'<script>window.ONLINE = {json.dumps(_online_search())};</script>'

LANGS = ["English", "Español", "Français", "Deutsch", "Italiano", "Português", "Русский", "Українська", "Polski", "Nederlands",
         "Türkçe", "العربية", "فارسی", "हिन्दी", "Bahasa Indonesia", "Tiếng Việt", "ไทย", "日本語", "한국어", "简体中文", "繁體中文"]

# ─────────────────────────────── Home ───────────────────────────────
CAP_WORDS = json.load(open(os.path.join(ROOT, "media/demo/captions_words.json")))
PLAY_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>'

def demo_audio(id_, tid, tracks, modes, title, lead, quote="", wide=False):
    aud = "".join(f'<audio preload="none" data-k="{k}" src="/media/demo/{s}"></audio>' for k, s in tracks.items())
    btns = "".join(f'<button class="chip{" on" if i == 0 else ""} mode" data-on="{",".join(on)}">{lbl}</button>' for i, (lbl, on) in enumerate(modes))
    q = f"<blockquote>{quote}</blockquote>" if quote else ""
    return (f'<div class="demo rv{" wide" if wide else ""}" id="{id_}" data-player>{aud}'
            f'<div class="demo-top"><div class="lbl"><span class="sq">{icon(T[tid][4])}</span><h3>{title}</h3></div><p>{lead}</p>{q}</div>'
            f'<div class="player"><button class="play" aria-label="Play">{PLAY_SVG}</button>'
            f'<div class="track"><div class="bar"><i></i></div>{f"<div class=modes>{btns}</div>" if len(modes) > 1 else ""}</div></div></div>')

ASK_CHIPS = ["remove vocals", "make a song", "subtitles", "voiceover", "noise", "animate a photo"]

home = head("VoxBox — Online Video & Audio Editor with AI Tools",
            "Edit video and audio in your browser: a video editor, an audio mixer, a drum pad and quick tools, plus AI tools that remove vocals and make voices and songs.",
            "/")
import online as _on_early, studio as _st_early
ONLINE_COUNT = len(_on_early.TOOLS) + len(_st_early.APPS) + len(_st_early.VIDEO)
_all_online = {a[0]: (a[2], a[3], a[4]) for a in _st_early.APPS + _st_early.VIDEO}
_all_online.update({t[0]: (t[3], t[4], t[5]) for t in _on_early.TOOLS})
ONLINE_PICKS = [(s,) + _all_online[s] for s in ["video-editor", "mixer", "drum-pad", "add-music-to-video", "video-collage", "audio-trimmer", "voice-recorder", "ringtone-maker"]]
# Home is the hub of the online tools; everything that describes the phone app lives on /app/.
def _oc(slug, h1, lead, ic, pro=False):
    return ui.card(f"/online/{slug}/", h1.replace(" online", ""), lead, ui.tool_media(slug, icon(ic)), '<span class="need"><img src="/icons/star.svg" alt="">Pro</span>' if pro else "")
HOME_CHIPS = ["cut a video", "remove vocals", "video to mp3", "add music to video", "ringtone", "text to speech"]
def ask_box(placeholder, chips):
    return (f'<div class="ask" id="ask" role="search"><label class="ask-field"><span class="ms" aria-hidden="true">search</span>'
            f'<input type="search" placeholder="{placeholder}" aria-label="{placeholder}" autocomplete="off"></label>'
            f'<div class="ask-chips">{"".join(f"<button class=chip type=button>{c}</button>" for c in chips)}</div>'
            '<div class="ask-results" aria-live="polite"></div></div>')
# Home = the web product (online tools + AI tools in the browser); the phone app's pitch is /app/.
# The picture is a real screenshot of /online/video-editor/ with its demo clips (VE.demo()).
HOME_HERO = f'''
<section class="hero home-web">
  <div class="wrap hero-grid">
    <div>
      <h1 class="page-title">Edit video and audio online, with AI.</h1>
      <p class="lead">A video editor, an audio mixer, a drum pad and {ONLINE_COUNT - 3} quick tools that run in your browser, free and with no install. Plus AI tools that remove vocals and noise and make voices, songs and music, paid with credits.</p>
      <div class="hero-cta"><a class="btn btn-grad" href="/online/video-editor/"><span class="ms" aria-hidden="true">videocam</span>Open the video editor</a><a class="btn btn-soft" href="/online/">All online tools</a></div>
      {ask_box("What do you want to do?", HOME_CHIPS)}
      <div class="facts">
        <span class="fact"><span class="ms" aria-hidden="true">lock</span>Free tools keep your files on your device</span>
        <a class="fact" href="/ai/"><img src="/icons/credit.svg" alt="" width="16" height="16">AI tools with credits</a>
        <a class="fact" href="/app/"><span class="ms" aria-hidden="true">devices</span>Also an app for iPhone and Android</a>
      </div>
    </div>
    <div class="hero-shot rv"><div class="browser"><div class="browser-bar" aria-hidden="true"><i></i><i></i><i></i><span>zazavoxbox.com/online/video-editor/</span></div>
      <a href="/online/video-editor/"><img src="/media/web/hero-video-editor.webp" width="1216" height="678" alt="The VoxBox online video editor with demo clips on its timeline" fetchpriority="high"></a></div></div>
  </div>
</section>
'''
_olinks = [(a[0], a[2], a[4]) for a in _st_early.VIDEO] + [(t[0], t[3], t[5]) for t in _on_early.TOOLS]
HOME_ONLINE = f'''
<section id="online" style="padding-top:20px">
  <div class="wrap">
    <div class="sec-head"><h2 class="sec-title">Edit right here in your browser</h2><p class="lead">Three full editors and {ONLINE_COUNT - 3} quick tools. No install, and your files stay on your device.</p></div>
    {ui.cards([ui.card(f"/online/{a[0]}/", a[2].replace(" online", ""), a[3], ui.tool_media(a[0], icon(a[4])), '<span class="need web">Open</span>') for a in _st_early.APPS], "tiles three")}
    <div class="olinks">{"".join(f'<a href="/online/{s}/">{icon(ic)}<span>{h.replace(" online", "")}</span></a>' for s, h, ic in _olinks)}<a class="all" href="/online/">All online tools<span class="ms" aria-hidden="true">arrow_forward</span></a></div>
    <div class="sec-head" style="margin-top:44px"><h2 class="sec-title">AI tools, in your browser too</h2><p class="lead">They run on our server and use credits from your VoxBox account, the same credits as in the app. Each tool shows its price before it runs.</p></div>
    <div class="olinks">{"".join(f'<a href="/ai/{t[0]}/">{icon(t[5])}<span>{t[3]}</span></a>' for t in _ai0.TOOLS)}<a class="all" href="/ai/">All AI tools<span class="ms" aria-hidden="true">arrow_forward</span></a></div>
  </div>
</section>
'''
PROMO = f'''<section style="padding-top:20px">
  <div class="wrap">
    <div class="banner rv">
      <div class="slides">
        <a class="slide" href="/ai-video-generator/">{cover_media("photo_to_video", cls="sv", lazy=False)}<span class="cap"><b>AI video</b><span>Write a prompt, add a photo if you want</span></span><span class="go"><span class="ms">arrow_forward</span></span></a>
        <a class="slide" href="/remove-vocals/">{cover_media("remove_vocals", cls="sv", lazy=True)}<span class="cap"><b>Remove vocals</b><span>Music without the singer — or split a song into instruments</span></span><span class="go"><span class="ms">arrow_forward</span></span></a>
        <a class="slide" href="/tools/#collage">{cover_media("collage", cls="sv", lazy=True)}<span class="badge-new">New</span><span class="cap"><b>Video collage</b><span>Put several videos and photos in one frame</span></span><span class="go"><span class="ms">arrow_forward</span></span></a>
        <a class="slide" href="/auto-captions/">{cover_media("captions", cls="sv", lazy=True)}<span class="cap"><b>Auto captions</b><span>Put the spoken words on a video</span></span><span class="go"><span class="ms">arrow_forward</span></span></a>
      </div>
    </div>
    <div class="dots"></div>
    <div class="editors">
      <a class="ed mixer rv" href="#editors"><span class="top2"><span class="sqc"><img src="/icons/mixer_tool.svg?v=2" alt=""></span><span class="ms">arrow_forward</span></span><b>Audio Mixer</b><span class="l">Mix tracks</span></a>
      <a class="ed video rv" href="#editors"><span class="top2"><span class="sqc"><span class="ms">video_call</span></span><span class="ms">arrow_forward</span></span><b>Video Editor</b><span class="l">Make your clip</span></a>
      <a class="ed drum rv" href="/tools/#drumPad"><span class="top2"><span class="sqc"><img src="/icons/drum_pad_tool.svg?v=2" alt=""></span><span class="ms">arrow_forward</span></span><b>Drum Pad</b><span class="l">Play beats on pads</span></a>
    </div>
  </div>
</section>

<section style="padding-top:28px">
  <div class="wrap">
    <div class="sec-head"><h2 class="sec-title">Create with AI</h2><p class="lead">Type what you want — get a video, a song or a voice. Each tool shows its price in credits before it runs.</p></div>
    <div class="pics">{"".join(pic_card(t) for t in ["aiVideo", "talkingPhoto", "aiSong", "aiMusic", "textToSpeech", "aiSoundEffect"])}</div>
  </div>
</section>

<section id="demos">
  <div class="wrap">
    <div class="sec-head"><span class="kicker">Real results</span><h2 class="sec-title">Press play. This is what the tools make.</h2><p class="lead">Unedited output of VoxBox’s own tools.</p></div>
    <div class="demo-grid">
      {demo_audio("d-vocals", "splitParts", {"v": "rv_vocals.m4a", "m": "rv_music.m4a"}, [("Full song", ["v", "m"]), ("Without vocals", ["m"]), ("Vocals only", ["v"])],
                  "Remove vocals", "One song in, two files out: the music without the singer, and the voice alone. Switch while it plays.", wide=True)}
      {demo_audio("d-split", "splitParts", {"v": "sp_vocals.m4a", "d": "sp_drums.m4a", "b": "sp_bass.m4a", "o": "sp_other.m4a"}, [("All", ["v", "d", "b", "o"]), ("Vocals", ["v"]), ("Drums", ["d"]), ("Bass", ["b"]), ("Other", ["o"])],
                  "Split into instruments", "The same song in 4 parts. Practise with the drums alone, or learn the bass line.")}
      {demo_audio("d-noise", "cleanNoise", {"a": "noise_before.m4a", "b": "noise_after.m4a"}, [("Before", ["a"]), ("After", ["b"])],
                  "Remove noise", "A voice with hiss and electrical hum, then after one tap.")}
      {demo_audio("d-song", "aiSong", {"s": "song.m4a"}, [("Play", ["s"])], "AI song", "Written, sung and produced from one sentence:",
                  "Warm acoustic folk-pop song about a lighthouse keeper watching the sunset over the sea, gentle guitar, soft drums, hopeful female vocal")}
      {demo_audio("d-tts", "textToSpeech", {"t": "voiceover.m4a"}, [("Play", ["t"])], "Text to speech", "You type it, a natural voice says it:",
                  "Hi! I’m a photo, and now I can talk. Type any words and I’ll say them.")}
    </div>
    <div class="vdemo-grid">
      <div class="vdemo rv"><div class="vd-media"><video controls playsinline preload="none" poster="/media/demo/talking_photo_poster.jpg" src="/media/demo/talking_photo.mp4"></video></div>
        <div class="vd-body"><div class="lbl"><span class="sq">{icon("face_retouching_natural")}</span><h3>Talking photo</h3></div><p>One photo + the voice above = a person who speaks your words.</p><div class="io"><img src="/media/demo/presenter_in.jpg" alt="Input photo" loading="lazy"><span>Input: one photo</span></div></div></div>
      <div class="vdemo rv"><div class="vd-media"><video controls playsinline preload="none" poster="/media/demo/photo_to_video_poster.jpg" src="/media/demo/photo_to_video.mp4"></video></div>
        <div class="vd-body"><div class="lbl"><span class="sq">{icon("movie")}</span><h3>Photo to video</h3></div><p>A still picture becomes a moving shot: waves break, the lamp sweeps.</p><div class="io"><img src="/media/demo/lighthouse_in.jpg" alt="Input picture" loading="lazy"><span>Input: a still picture</span></div></div></div>
      <div class="vdemo rv" id="d-captions"><div class="vd-media"><video id="capvid" controls playsinline preload="none" poster="/media/demo/captions_poster.jpg" src="/media/demo/captions.mp4"></video><div class="cap-line" id="cap" hidden></div></div>
        <div class="vd-body"><div class="lbl"><span class="sq">{icon("closed_caption")}</span><h3>Auto captions</h3></div><p>Every word is written down and timed. Press play and watch the captions follow the voice.</p></div></div>
    </div>
    <p class="small" style="margin-top:16px">The input photo, picture and cooking video were made for this demo and show no real people.</p>
  </div>
</section>

<section id="editors">
  <div class="wrap">
    <div class="split">
      <div class="split-media rv">{phone("mixer", "VoxBox Audio Mixer with vocals, drums, bass and voiceover tracks")}</div>
      <div class="rv">
        <span class="kicker" style="color:var(--mixer)">Audio Mixer</span>
        <h2 class="sec-title">A multitrack studio in your pocket.</h2>
        <ul class="checks">
          <li><span class="ms">check_circle</span><span><b>Tracks on a timeline</b> — cut, split, move, fade and adjust each one.</span></li>
          <li><span class="ms">check_circle</span><span><b>Effects and equalizer</b> — reverb, echo, voice effects, speed.</span></li>
          <li><span class="ms">check_circle</span><span><b>Record in place</b> — sing or talk over your mix.</span></li>
          <li><span class="ms">check_circle</span><span><b>Sound library and drum pad</b> — beats ready to drop in.</span></li>
        </ul>
      </div>
    </div>
    <div class="split rev">
      <div class="split-media rv">{phone("video_editor", "VoxBox Video Editor with clips, music, text and captions")}</div>
      <div class="rv">
        <span class="kicker" style="color:var(--video)">Video Editor</span>
        <h2 class="sec-title">Cut, caption and score your clips.</h2>
        <ul class="checks">
          <li><span class="ms">check_circle</span><span><b>Clips, overlays and stickers</b> with keyframes and animations.</span></li>
          <li><span class="ms">check_circle</span><span><b>Text and auto captions</b> in your own style.</span></li>
          <li><span class="ms">check_circle</span><span><b>Music and voiceover</b> straight from the AI tools.</span></li>
          <li><span class="ms">check_circle</span><span><b>Export up to 4K</b> for Reels, TikTok and Shorts.</span></li>
        </ul>
      </div>
    </div>
  </div>
</section>

<section id="all">
  <div class="wrap">
    <div class="sec-head"><h2 class="sec-title">All tools</h2><p class="lead">{len(TOOLS)} tools, the same names and groups as in the app.</p></div>
    <div class="groups">
      {"".join(f'<div class="rv"><div class="group-head">{gname}</div><div class="rows">' + "".join(tool_row(t[0]) for t in TOOLS if t[3] == g) + '</div></div>' for g, gname in GROUPS[1:])}
    </div>
  </div>
</section>

<section id="models">
  <div class="wrap">
    <div class="sec-head"><h2 class="sec-title">Four AI video models, one credit balance</h2><p class="lead">Start from text or your own photo. Every model makes sound with the video.</p></div>
    <div class="models">
      <div class="model rv"><span class="maker">Google</span><h3>Gemini Omni</h3><p>Fast, with native audio.</p><div class="tags"><span class="tg">up to 10 s</span><span class="tg">1080p</span></div></div>
      <div class="model rv"><span class="maker">Kuaishou</span><h3>Kling 4.0</h3><p>The most realistic motion.</p><div class="tags"><span class="tg">5–10 s</span><span class="tg">1080p</span></div></div>
      <div class="model rv"><span class="maker">xAI</span><h3>Grok Imagine</h3><p>Native audio and long clips.</p><div class="tags"><span class="tg">up to 15 s</span><span class="tg">720p</span></div></div>
      <div class="model rv"><span class="maker">ByteDance</span><h3>Seedance 2.0</h3><p>Cinematic motion and physics.</p><div class="tags"><span class="tg">up to 15 s</span><span class="tg">720p</span></div></div>
    </div>
    <p style="margin-top:16px"><a href="/models/">Compare the models →</a></p>
  </div>
</section>

<section id="pricing">
  <div class="wrap">
    <div class="sec-head c"><h2 class="sec-title">Free to start</h2><p class="lead">The editors and everyday tools are free. Pro removes ads and limits. AI tools use credits, with or without Pro.</p></div>
    <div class="plans">
      <div class="plan rv"><div class="ph">Free</div><div class="price">$0</div>
        <ul class="checks"><li><span class="ms">check_circle</span><span>Audio Mixer, Video Editor, Drum Pad</span></li><li><span class="ms">check_circle</span><span>Trim, volume, speed, convert and more</span></li><li><span class="ms">check_circle</span><span>Try every Pro tool before you export</span></li><li><span class="ms">check_circle</span><span>With ads</span></li></ul></div>
      <div class="plan pro rv"><div class="ph"><img src="/icons/star.svg" alt="">Pro</div><div class="price">7 days free <small>on yearly</small></div>
        <div class="benefits">
          <span class="benefit"><span class="ms">block</span>No ads</span><span class="benefit"><span class="ms">tune</span>All audio effects</span>
          <span class="benefit"><span class="ms">queue_music</span>Unlimited tracks</span><span class="benefit"><span class="ms">4k</span>4K video export</span>
          <span class="benefit"><span class="ms">library_music</span>Sound library</span><span class="benefit"><span class="ms">cloud_sync</span>Projects backup</span>
        </div>
        <p class="small note">Weekly, monthly, yearly or lifetime. Prices in your currency in the app. Cancel any time in your store account.</p></div>
      <div class="plan rv"><div class="ph"><img src="/icons/credit.svg" alt="">Credits</div><div class="price">Packs <small>in the app</small></div>
        <ul class="checks"><li><span class="ms">check_circle</span><span>For AI video, songs, voices and AI tools</span></li><li><span class="ms">check_circle</span><span>The price shows before a tool runs</span></li><li><span class="ms">check_circle</span><span>Failed generations are refunded</span></li><li><span class="ms">check_circle</span><span>Works with or without Pro</span></li></ul></div>
    </div>
  </div>
</section>

<section>
  <div class="wrap">
    <div class="sec-head c"><h2 class="sec-title">In 21 languages</h2></div>
    <div class="langs rv">{"".join(f"<span>{l}</span>" for l in LANGS)}</div>
  </div>
</section>

<section id="faq">
  <div class="wrap">
    <div class="sec-head c"><h2 class="sec-title">Questions</h2></div>
    <div class="faq">
      <details><summary>Is VoxBox free?</summary><p>Yes. Download it free and use the Audio Mixer, Video Editor, Drum Pad and the everyday tools. Pro removes ads and limits; AI tools use credits.</p></details>
      <details><summary>Can I use my own songs and videos?</summary><p>Yes. Open any song, recording or video from your phone in any tool or editor. Results are saved in your Library.</p></details>
      <details><summary>How do I cancel Pro?</summary><p>iPhone: Settings → your name → Subscriptions. Android: Google Play → profile → Payments &amp; subscriptions → Subscriptions. You keep Pro until the paid period ends.</p></details>
      <details><summary>Was I charged for a generation that failed?</summary><p>No. If a generation fails, its credits go back to your balance automatically.</p></details>
    </div>
    <p style="text-align:center;margin-top:20px"><a href="/faq/">All questions →</a></p>
  </div>
</section>

'''
DOWNLOAD = f'''<section id="download">
  <div class="wrap">
    <div class="cta rv"><img class="app-icon" src="/media/icon-256.png" alt="VoxBox app icon"><h2 class="sec-title">Get VoxBox</h2><p class="lead">Free on the App Store and Google Play.</p>{stores()}<div class="qr"><img src="/media/qr-get.svg" alt="QR code to download VoxBox" width="132" height="132" loading="lazy"><span>On a computer? Point your phone camera at this code to get the app.</span></div></div>
  </div>
</section>
'''
DEMO_SCRIPTS = f'''<script>window.CAP_WORDS = {json.dumps(CAP_WORDS)};</script>
<script src="{ver("demo.js")}" defer></script>
'''
import re as _re
_home_promo = _re.sub(r'<div class="editors">.*?</div>\n', '', PROMO[:PROMO.index('<section id="editors">')], count=1, flags=_re.S)
_home_promo = _home_promo.replace('<div class="banner rv">', '<div class="sec-head"><h2 class="sec-title">Even more in the VoxBox app</h2><p class="lead">AI video, talking photos, auto captions and the full editors, on iPhone, iPad and Android. <a href="/app/">About the app →</a></p></div><div class="banner rv">', 1)
home += HOME_HERO + HOME_ONLINE + _home_promo + DOWNLOAD + DEMO_SCRIPTS + ONLINE_JS
app_page = head("The VoxBox app — AI video and audio editor for iPhone and Android",
                "VoxBox is one app to make videos, songs and voiceovers with AI, remove vocals and noise, add captions, and edit audio and video. Free for iPhone, iPad and Android.",
                "/app/", "/app/")
app_page += f'''
<section class="hero">
  <div class="wrap hero-grid">
    <div>
      <h1 class="page-title">AI video and audio editor for iPhone and Android.</h1>
      <p class="lead">Make videos, songs and voices with AI. VoxBox is one app for everything you hear and see: create with AI, fix your recordings, and finish your clip in a real audio and video editor.</p>
      {stores()}
      <div class="facts">
        <span class="fact"><span class="ms" style="font-size:18px">download</span><b>1M+</b> downloads on Google Play</span>
        <span class="fact"><span class="ms" style="font-size:18px">devices</span>iPhone, iPad, Android</span>
        <span class="fact"><span class="ms" style="font-size:18px">language</span><b>21</b> languages</span>
      </div>
    </div>
    <div class="hero-phone rv">{phone("home", "VoxBox Home screen")}</div>
  </div>
</section>
''' + PROMO + DOWNLOAD + DEMO_SCRIPTS + FOOT
home += FOOT

# ─────────────────────────────── Tools ───────────────────────────────
tools = head("All tools — VoxBox", "Every tool in VoxBox: AI video, songs, voices, remove vocals, captions, noise removal, voice effects, trim, convert and more.", "/tools/", "/tools/")
tools += f'''<div class="page-head"><div class="wrap"><h1 class="page-title">All tools</h1>
<p class="lead">{len(TOOLS)} tools in five groups, as in the app. <span class="gem" style="vertical-align:2px"><img src="/icons/credit.svg" alt="">Credits</span> tools run on our servers and show their price first. <span class="star" style="vertical-align:2px"><img src="/icons/star.svg" alt="">Pro</span> tools are free to try and need Pro to export.</p>
<div class="ask" id="ask" role="search"><label class="ask-field"><span class="ms" aria-hidden="true">search</span><input type="search" placeholder="Search tools" aria-label="Search tools" autocomplete="off" data-filter></label></div></div></div>
<section style="padding-top:10px"><div class="wrap"><div class="tg-online" id="online-hits" hidden><div class="group-head big">Free online tools</div><p class="small" style="margin:-6px 0 10px">These work right here in your browser.</p><div class="rows cols"></div></div><div id="tool-groups">'''
for g, gname in GROUPS:
    tools += f'<div class="rv tg-group"><div class="group-head big">{gname}</div>' + ui.cards([tool_card(t[0]) for t in TOOLS if t[3] == g]) + '</div>'
tools += f'''</div><p class="ask-none" id="no-tools" hidden>No tool matches. Try “vocals”, “video” or “voice”.</p></div></section>
<section><div class="wrap"><div class="cta rv"><img class="app-icon" src="/media/icon-256.png" alt=""><h2 class="sec-title">Try them all for free</h2><p class="lead">Every tool is one tap away on Home.</p>{stores()}</div></div></section>
''' + ONLINE_JS
tools += FOOT

# ─────────────────────────────── Models ───────────────────────────────
MODELS = [
    ("Gemini Omni", "Google", "Fast, with native audio. A great first pick for most ideas.", ["Sound always on", "4, 6, 8 or 10 s", "720p or 1080p", "Landscape or portrait", "Start and end image"]),
    ("Kling 4.0", "Kuaishou", "The most realistic motion and expressions, with native audio.", ["Sound always on", "5 or 10 s", "720p or 1080p", "Landscape, portrait or square", "Start and end image"]),
    ("Grok Imagine", "xAI", "Native audio and the longest clips.", ["Sound always on", "5, 10 or 15 s", "480p or 720p", "5 shapes incl. 4:3 and 3:4", "Start image"]),
    ("Seedance 2.0", "ByteDance", "Cinematic motion and realistic physics, with native audio.", ["Sound always on", "5, 10 or 15 s", "480p or 720p", "5 shapes incl. 4:3 and 3:4", "Start and end image"]),
]
models = head("AI video models — VoxBox", "Make AI videos with Gemini Omni, Kling 4.0, Grok Imagine and Seedance 2.0 in one app, with one credit balance.", "/models/", "/models/")
models += '''<div class="page-head"><div class="wrap"><h1 class="page-title">AI video models</h1>
<p class="lead">Four leading AI video models in one app. Start from a prompt or your own photo, and see the credit price before you generate.</p></div></div>
<section style="padding-top:10px"><div class="wrap"><div class="models">'''
for name, maker, line, chips in MODELS:
    models += f'<div class="model rv"><span class="maker">{maker}</span><h3>{name}</h3><p>{line}</p><div class="tags">' + "".join(f'<span class="tg">{c}</span>' for c in chips) + '</div></div>'
models += f'''</div></div></section>
<section><div class="wrap">
  <div class="split">
    <div class="split-media rv">{phone("create_video", "Create with AI screen: prompt, start image and model picker")}</div>
    <div class="rv"><h2 class="sec-title">More than a prompt box</h2>
      <ul class="checks">
        <li><span class="ms">check_circle</span><span><b>Start from a photo</b> — the video begins from your image. Add an end image to steer where it goes.</span></li>
        <li><span class="ms">check_circle</span><span><b>Characters</b> — save a person once, then mention them with @name to keep them the same in every video.</span></li>
        <li><span class="ms">check_circle</span><span><b>Brainstorm</b> — let AI help you write a better prompt.</span></li>
        <li><span class="ms">check_circle</span><span><b>Add sound</b> — AI music or a voiceover on any clip, then finish it in the Video Editor.</span></li>
        <li><span class="ms">check_circle</span><span><b>Kept forever</b> — every generation stays on your device until you delete it.</span></li>
      </ul></div>
  </div>
</div></section>
<section><div class="wrap"><div class="cta rv"><img class="app-icon" src="/media/icon-256.png" alt=""><h2 class="sec-title">Make your first AI video</h2><p class="lead">Free download. Credits only when you generate.</p>{stores()}</div></div></section>
'''
models += FOOT

# ─────────────────────────────── FAQ ───────────────────────────────
FAQ = [
    ("Getting started", [
        ("What is VoxBox?", "<p>An AI video and audio editor: AI tools that make videos, songs, music, voices and sound effects; smart tools that remove vocals, noise or background; and two full editors — an Audio Mixer and a Video Editor — to finish your work.</p>"),
        ("Is VoxBox free?", "<p>Yes. The editors, the Drum Pad and the everyday tools are free to use, with ads. Pro removes ads and limits. The AI tools use credits.</p>"),
        ("Which devices are supported?", "<p>iPhone and iPad (App Store) and Android phones and tablets (Google Play).</p>"),
        ("Which languages does the app support?", f"<p>{len(LANGS)} languages: {', '.join(LANGS)}.</p>"),
    ]),
    ("Pro and subscriptions", [
        ("What does Pro include?", "<ul><li>No ads</li><li>Unlimited tracks in the Audio Mixer</li><li>All audio effects</li><li>4K video export</li><li>The sound library</li><li>Project backup to Google Drive</li></ul>"),
        ("Is there a free trial?", "<p>The yearly plan starts with a 7-day free trial in most countries. The app shows the exact terms and price before you start. Cancel before the trial ends and you are not charged.</p>"),
        ("How do I cancel?", "<ul><li>iPhone / iPad: Settings → your name → Subscriptions → VoxBox.</li><li>Android: Google Play → profile picture → Payments &amp; subscriptions → Subscriptions → VoxBox.</li></ul><p>You keep Pro until the end of the period you paid for.</p>"),
        ("How do I restore my purchase on a new phone?", "<p>Sign in with the same Apple ID or Google account, open the Pro screen in VoxBox and tap Restore.</p>"),
        ("How do I get a refund?", "<p>Payments go through Apple or Google, so refunds follow their rules. On iPhone use <a href=\"https://reportaproblem.apple.com\">reportaproblem.apple.com</a>. On Google Play, open your order history and request a refund, or email us and we will help.</p>"),
    ]),
    ("Credits and AI", [
        ("How do credits work?", "<p>AI tools run on our servers and use credits, with or without Pro. Each tool shows its credit price before it runs. Credit packs are sold in the app.</p>"),
        ("A generation failed — was I charged?", "<p>No. If a generation fails, its credits go back to your balance automatically. If something still looks wrong, email us and we will check.</p>"),
        ("Why does my AI video have no sound?", "<p>All four current models make sound with the video. Videos made with older models may be silent — add AI music or a voiceover from the result screen.</p>"),
        ("Where are my results saved?", "<p>In the Library inside VoxBox, on your device. AI videos are kept until you delete them.</p>"),
    ]),
    ("Projects and files", [
        ("Where are my projects stored?", "<p>On your device. With Pro you can back them up to Google Drive and restore them on another phone.</p>"),
        ("How do I delete my data?", f"<p>Projects live on your device — deleting the app removes them. For data on our servers linked to your device, email <b>{MAIL}</b> and we will erase it.</p>"),
    ]),
]
faq = head("FAQ — VoxBox", "Answers about VoxBox: free use, Pro, the free trial, cancelling, refunds, credits and AI generations.", "/faq/", "/faq/")
faq += '<div class="page-head"><div class="wrap" style="text-align:center"><h1 class="page-title">Questions</h1><p class="lead" style="margin:0 auto">Can’t find your answer? <a href="/support/">Contact support</a>.</p></div></div><section style="padding-top:0"><div class="wrap">'
for g, qs in FAQ:
    faq += f'<div class="faq-group">{g}</div><div class="faq">' + "".join(f"<details><summary>{q}</summary>{a}</details>" for q, a in qs) + '</div>'
faq += '</div></section>' + FOOT

# ─────────────────────────────── Support ───────────────────────────────
support = head("Support — VoxBox", "Get help with VoxBox: contact the team, manage your subscription, restore purchases and fix common problems.", "/support/", "/support/")
support += f'''<div class="page-head"><div class="wrap"><h1 class="page-title">Support</h1><p class="lead">A real person reads every message. We usually reply within a day.</p></div></div>
<section style="padding-top:10px"><div class="wrap">
  <div class="cards">
    <div class="card rv"><h3>Email us</h3><p>Tell us what happened and which phone you use. A screenshot or screen recording helps.</p>
      <div class="mail"><code>{MAIL}</code><button class="chip" data-copy="{MAIL}">Copy</button></div></div>
    <div class="card rv"><h3>From inside the app</h3><p>VoxBox → Settings → Contact us, or “Problem? Contact us” in the editor. Your message reaches us with what we need to help.</p></div>
  </div>
  <div class="faq-group" style="max-width:none;margin-left:0">Quick answers</div>
  <div class="cards">
    <div class="card rv"><h3>Cancel a subscription</h3><p>iPhone: Settings → your name → Subscriptions. Android: Google Play → Payments &amp; subscriptions → Subscriptions.</p></div>
    <div class="card rv"><h3>Restore Pro</h3><p>Use the same Apple ID or Google account, open the Pro screen and tap Restore.</p></div>
    <div class="card rv"><h3>Credits missing</h3><p>Failed generations are refunded automatically. If your balance still looks wrong, email us.</p></div>
    <div class="card rv"><h3>Export problems in the app</h3><p>Make sure there is free space on your phone and keep VoxBox open until the export finishes.</p></div>
  </div>
  <div class="faq-group" style="max-width:none;margin-left:0">On the website</div>
  <div class="cards">
    <div class="card rv"><h3>Export fails in the browser</h3><p>Videos are made inside your browser, so keep the tab open until the export finishes. The first export downloads the video engine: if it could not be loaded, check your connection and try again. Long videos need a lot of memory; on a phone, export a shorter part or use a computer.</p></div>
    <div class="card rv"><h3>Where are my browser projects?</h3><p>The video editor, the audio mixer and the drum pad keep your projects in this browser, on this device. They are not uploaded and do not move to another browser or device. Clearing the site’s data, or closing a private window, removes them, so save the finished video or mix as a file.</p></div>
    <div class="card rv"><h3>Which browsers work?</h3><p>Recent Chrome, Edge, Safari and Firefox, on computers and phones. The tools use the browser’s Web Audio for sound, its recorder for the microphone, and a WebAssembly build of FFmpeg to make video files. A computer is faster for long videos.</p></div>
    <div class="card rv"><h3>AI tools on the website</h3><p>They run on our server and use the credits of your VoxBox account, the same balance as in the app. The price shows before a run starts, and a failed run gives its credits back.</p></div>
  </div>
  <p style="margin-top:24px"><a href="/faq/">More answers in the FAQ →</a></p>
</div></section>
'''
support += FOOT

# ─────────────────────────────── Press ───────────────────────────────
press = head("Press — VoxBox", "Press kit for VoxBox, the AI video and audio editor by Zaza Media Apps: facts, logo and screenshots.", "/press/", None)
press += f'''<div class="page-head"><div class="wrap"><h1 class="page-title">Press kit</h1><p class="lead">For interviews or questions, email {MAIL}.</p></div></div>
<section style="padding-top:10px"><div class="wrap">
  <div class="cards">
    <div class="card rv"><h3>The app</h3><p>VoxBox: AI Video &amp; Audio Editor — AI video, songs, voices and sound effects, smart audio tools and two full editors in one app.</p></div>
    <div class="card rv"><h3>Numbers</h3><p>1M+ downloads on Google Play. iPhone, iPad and Android. {len(LANGS)} languages.</p></div>
    <div class="card rv"><h3>Company</h3><p>Zaza Media Apps, Yerevan, Armenia<br>{MAIL}</p></div>
    <div class="card rv"><h3>Links</h3><p><a href="{PLAY}">Google Play</a> · <a href="{IOS}">App Store</a><br><a href="/media/icon-256.png">App icon (PNG)</a> · <a href="/app-ads.txt">app-ads.txt</a></p></div>
  </div>
  <div class="faq-group" style="max-width:none;margin-left:0">Screenshots — real app screens</div>
  <div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr))">
    {"".join(f'<a class="rv" href="/media/screens/{s}.webp">{phone(s, a)}</a>' for s, a in [("home","Home"),("create_video","Create with AI"),("mixer","Audio Mixer"),("video_editor","Video Editor"),("remove_vocals","Audio separator"),("captions","Auto captions")])}
  </div>
</div></section>
'''
press += FOOT


# ─────────────────────────────── Pages for the main tools ───────────────────────────────
# One light page per tool people search for. slug, tool id, title, h1, lead, demo html, steps, faq.
def steps_html(steps):
    return '<div class="cards">' + "".join(f'<div class="card rv"><span class="stepn">{i}</span><h3>{t}</h3><p>{d}</p></div>' for i, (t, d) in enumerate(steps, 1)) + '</div>'

VID = lambda poster, src, extra="": f'<div class="vdemo rv" style="max-width:640px"><div class="vd-media"><video {extra} controls playsinline preload="none" poster="/media/demo/{poster}" src="/media/demo/{src}"></video>' 

TOOL_PAGES = [
    ("remove-vocals", "splitParts", "Remove vocals from a song — VoxBox vocal remover",
     "Remove vocals from any song", "Get the music without the singer, the voice alone, or the song split into drums, bass, guitar and piano. All on your phone.",
     lambda: '<div class="demo-grid">' + demo_audio("d-vocals", "splitParts", {"v": "rv_vocals.m4a", "m": "rv_music.m4a"}, [("Full song", ["v", "m"]), ("Without vocals", ["m"]), ("Vocals only", ["v"])], "Hear it", "A real result. Switch while it plays.", wide=True)
             + demo_audio("d-split", "splitParts", {"v": "sp_vocals.m4a", "d": "sp_drums.m4a", "b": "sp_bass.m4a", "o": "sp_other.m4a"}, [("All", ["v", "d", "b", "o"]), ("Vocals", ["v"]), ("Drums", ["d"]), ("Bass", ["b"]), ("Other", ["o"])], "Split into 4 parts", "The same song as separate instruments.", wide=True) + '</div>',
     [("Pick a song", "Open Audio separator and choose any song or recording on your phone, up to 15 minutes long."),
      ("Choose what you get", "Vocals + music, 4 parts (vocals, drums, bass, other) or 6 parts (plus guitar and piano)."),
      ("Use the parts", "You get one file for each part in your Library. Play them, share them, or open them in the Audio Mixer to remix.")],
     [("What can I do with it?", "Make a karaoke or instrumental track, pull an acapella for a remix, practise with the drums or bass alone, or lower the music under a voice."),
      ("Does it cost anything?", "It runs on our servers and uses credits. The price depends on the length and is shown before you start."),
      ("Which files work?", "Songs and recordings from your phone, up to 15 minutes. You can also take the sound of a video with Video to MP3 first.")],
     ["karaoke", "voiceOnly", "cleanNoise"]),
    ("ai-video-generator", "aiVideo", "AI video generator — text and photo to video | VoxBox",
     "AI video generator", "Write what you want to see, or start from your own photo. Four top video models in one app, all with sound.",
     lambda: VID("photo_to_video_poster.jpg", "photo_to_video.mp4") + '</div><div class="vd-body"><h3>Photo to video</h3><p>A real result: one still picture turned into a moving shot.</p><div class="io"><img src="/media/demo/lighthouse_in.jpg" alt="Input picture" loading="lazy"><span>Input: a still picture</span></div></div></div>',
     [("Describe it", "Type a prompt. Add a photo if you want the video to start from it, and an end image to steer where it goes."),
      ("Pick a model", "Gemini Omni, Kling 4.0, Grok Imagine or Seedance 2.0. Choose the length and shape; the credit price shows on the button."),
      ("Finish it", "The video is saved on your device. Add AI music or a voiceover, or open it in the Video Editor.")],
     [("Do the videos have sound?", "Yes. All four current models make sound together with the video."),
      ("How long can a video be?", "From 4 to 15 seconds, depending on the model."),
      ("Can I keep the same person in every video?", "Yes. Save a character once from a photo or a description, then mention them with @name in your prompts.")],
     ["talkingPhoto", "collage", "captions"]),
    ("auto-captions", "captions", "Auto captions for video — add subtitles automatically | VoxBox",
     "Auto captions for your videos", "VoxBox writes down what is said and puts it on your video, word by word. Then style it and export.",
     lambda: VID("captions_poster.jpg", "captions.mp4", 'id="capvid"') + '<div class="cap-line" id="cap" hidden></div></div><div class="vd-body"><h3>Press play</h3><p>The captions are the tool’s real output, timed to each word.</p></div></div>',
     [("Pick a video", "Open Auto captions and choose a video with speech."),
      ("Let it listen", "The words are written down and timed automatically."),
      ("Style and export", "The video opens in the Video Editor with its captions. Change the look, fix a word, and export.")],
     [("Which languages work?", "Many spoken languages are recognised automatically."),
      ("Can I edit the text?", "Yes. Captions are normal text in the Video Editor: change words, font, colour and position."),
      ("Does it cost anything?", "It uses credits. The price is shown before it runs.")],
     ["speechToText", "dubVideo", "collage"]),
    ("ai-song-generator", "aiSong", "AI song generator — a full song from a few words | VoxBox",
     "AI song generator", "Describe a song in a sentence. VoxBox writes the lyrics, sings it and produces it.",
     lambda: '<div class="demo-grid">' + demo_audio("d-song", "aiSong", {"s": "song.m4a"}, [("Play", ["s"])], "Hear one", "A real song, made from this one sentence:", "Warm acoustic folk-pop song about a lighthouse keeper watching the sunset over the sea, gentle guitar, soft drums, hopeful female vocal", wide=True) + '</div>',
     [("Describe your song", "The style, the mood, who sings, what it is about. Write your own words or let AI write them, and pick their language."),
      ("Generate", "The credit price shows on the button. A full song with singing comes back."),
      ("Make it yours", "Find it in your Library. Open it in the Audio Mixer, remove the vocals to sing it yourself, or put it under a video.")],
     [("What is it good for?", "Birthday and greeting songs, a soundtrack for a video, song ideas, or just for fun."),
      ("Can I get music without singing?", "Yes: use AI music for tracks without singing."),
      ("Can I edit the song?", "Yes. Open it in the Audio Mixer, or split it into vocals, drums and bass with the Audio separator.")],
     ["aiMusic", "splitParts", "karaoke"]),
    ("text-to-speech", "textToSpeech", "Text to speech — AI voiceover from your text | VoxBox",
     "Text to speech", "Type your words and hear them in a natural voice. A voiceover for your video in seconds.",
     lambda: '<div class="demo-grid">' + demo_audio("d-tts", "textToSpeech", {"t": "voiceover.m4a"}, [("Play", ["t"])], "Hear it", "A real result, from this text:", "Hi! I’m a photo, and now I can talk. Type any words and I’ll say them.", wide=True) + '</div>',
     [("Type your words", "Open Text to speech and write or paste what should be said."),
      ("Choose a voice", "Pick a voice and generate. The credit price shows first."),
      ("Use it", "The audio is saved in your Library. Add it to a video, a mix, or a talking photo.")],
     [("What can I use it for?", "Voiceovers for Reels, TikToks and Shorts, narration, announcements, or a voice for a talking photo."),
      ("Can I put it on a video?", "Yes. Open the Video Editor and add it as audio, or generate it right from an AI video’s result screen.")],
     ["talkingPhoto", "changeVoice", "aiSoundEffect"]),
    ("noise-remover", "cleanNoise", "Remove background noise from audio | VoxBox",
     "Remove noise from a recording", "Take hiss, hum and room noise out of a voice recording with one tap.",
     lambda: '<div class="demo-grid">' + demo_audio("d-noise", "cleanNoise", {"a": "noise_before.m4a", "b": "noise_after.m4a"}, [("Before", ["a"]), ("After", ["b"])], "Hear the difference", "A real result: a voice with hiss and electrical hum, and after.", wide=True) + '</div>',
     [("Pick a recording", "Open Remove noise and choose a voice recording, or record one in VoxBox."),
      ("One tap", "The noise is removed on our servers. The credit price shows first."),
      ("Get the clean file", "The same recording, cleaner, in your Library.")],
     [("What kind of noise does it remove?", "Hiss, electrical hum, room noise and similar steady background sound under a voice."),
      ("What if there is music behind the voice?", "Use Isolate voice: it keeps the voice and takes out music and background.")],
     ["voiceOnly", "record", "speechToText"]),
    ("talking-photo", "talkingPhoto", "Talking photo — make a photo speak your words | VoxBox",
     "Make a photo talk", "One photo and your words. VoxBox makes the person speak them, lips and all.",
     lambda: VID("talking_photo_poster.jpg", "talking_photo.mp4") + '</div><div class="vd-body"><h3>A real result</h3><p>Made from one picture and a text-to-speech voice.</p><div class="io"><img src="/media/demo/presenter_in.jpg" alt="Input photo" loading="lazy"><span>Input: one photo</span></div></div></div>',
     [("Pick a photo", "Open Talking photo and choose a clear photo of a face."),
      ("Add the words", "Add what it should say and pick a voice. The credit price shows before you generate."),
      ("Share it", "The video is saved in your Library. Add captions or music in the Video Editor.")],
     [("What is it good for?", "Greetings, funny messages, presenters for a video, bringing an old photo to life."),
      ("Whose photos can I use?", "Use your own photos or ones you have the right to use, and only with the person’s agreement.")],
     ["aiVideo", "textToSpeech", "captions"]),
]
SLUG = {tid: slug for slug, tid, *_ in TOOL_PAGES}
TOOL_HTML = {}
for slug, tid, title, h1, lead, demo, steps, qa, related in TOOL_PAGES:
    pg = head(title, lead, f"/{slug}/", None)
    pg += f'''<div class="page-head"><div class="wrap"><a class="kicker" href="/tools/">All tools /</a><h1 class="page-title">{h1}</h1><p class="lead">{lead}</p><div style="margin-top:22px">{stores()}</div></div></div>
<section style="padding-top:16px"><div class="wrap">{demo()}</div></section>
<section style="padding-top:0"><div class="wrap"><div class="sec-head"><h2 class="sec-title">How it works</h2></div>{steps_html(steps)}</div></section>
<section style="padding-top:0"><div class="wrap"><div class="sec-head"><h2 class="sec-title">Questions</h2></div><div class="faq" style="margin:0">{"".join(f"<details><summary>{q}</summary><p>{a}</p></details>" for q, a in qa)}</div></div></section>
<section style="padding-top:0"><div class="wrap"><div class="group-head">Goes well with</div><div class="rows" style="max-width:640px">{"".join(tool_row(r) for r in related)}</div></div></section>
<section style="padding-top:0"><div class="wrap"><div class="cta rv"><img class="app-icon" src="/media/icon-256.png" alt=""><h2 class="sec-title">Try it in VoxBox</h2><p class="lead">Free on the App Store and Google Play.</p>{stores()}</div></div></section>
{"<script>window.CAP_WORDS = " + json.dumps(CAP_WORDS) + ";</script>" if tid == "captions" else ""}<script src="{ver("demo.js")}" defer></script>
'''
    TOOL_HTML[f"{slug}/index.html"] = pg + FOOT

PAGES = {"index.html": home, "app/index.html": app_page, "tools/index.html": tools, "models/index.html": models, "faq/index.html": faq, "support/index.html": support, "press/index.html": press, **TOOL_HTML}
import tutorials as _tut
PAGES.update(_tut.pages(head, FOOT, stores, icon))
import online as _online, studio as _studio
PAGES.update(_online.pages(head, FOOT, stores, tool_row, icon, ver, _studio.rows(icon)))
PAGES.update(_studio.pages(head, FOOT, stores, tool_row, icon, ver))
import account as _account
PAGES.update(_account.pages(head, FOOT, ver))
# /account/: a side panel next to the sign-in card on wide screens — what an account gives (facts from
# account.js: Pro from the app is shown and counts here; ai.py: credits are shared with the app; online.py: no sign-up).
ACCT_SIDE = ('<aside class="acct-side" aria-labelledby="acct-side-h"><h2 id="acct-side-h">With a VoxBox account</h2><ul>'
             '<li><span class="as-ic"><img src="/icons/credit.svg" alt="" width="20" height="20"></span><span><b>One credit balance</b>The same credits on this website and in the VoxBox app. Sign in to the app with the same account.</span></li>'
             '<li><span class="as-ic"><span class="ms" aria-hidden="true">auto_awesome</span></span><span><b>AI tools on the web</b>Remove vocals or noise, text to speech, speech to text, AI music and songs, in your browser. A failed run gives its credits back.</span></li>'
             '<li><span class="as-ic"><img src="/icons/star.svg" alt="" width="20" height="20"></span><span><b>Pro</b>Pro from the app counts here too. It lets you save from the Pro tools (Equalizer, Reverb and echo, Voice changer) and export videos that use Pro features in the online editor.</span></li>'
             '</ul><p class="small">The free online tools work without an account.</p></aside>')
_ak = "account/index.html"
if _ak in PAGES and '<div class="wrap narrow"><div id="acct"' in PAGES[_ak]:
    PAGES[_ak] = PAGES[_ak].replace('<div class="wrap narrow"><div id="acct"', '<div class="wrap narrow acct-wrap">' + ACCT_SIDE + '<div id="acct"', 1)
else:
    print("NOTE: /account/ markup changed; the side panel was not added")
import ai as _ai
PAGES.update(_ai.pages(head, FOOT, stores, tool_row, icon, ver))
import legal as _legal
PAGES.update(_legal.pages(head, FOOT))
# stale tutorial pages (a tutorial was renamed or dropped): remove their folders
import shutil
for _d, _sub, _f in os.walk(os.path.join(ROOT, "tutorials"), topdown=False):
    _rel = os.path.relpath(_d, ROOT)
    if _rel.startswith(os.path.join("tutorials", "data")) or _rel == "tutorials": continue
    if "index.html" in _f and os.path.join(_rel, "index.html") not in PAGES: shutil.rmtree(_d)
import seo as _seo   # titles, descriptions, share pictures and structured data (seo.py)
_seo.prepare(PAGES)
PAGES = {p: _seo.finish(p, s) for p, s in PAGES.items()}
for p, s in PAGES.items():
    full = os.path.join(ROOT, p)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as f:
        f.write(s)
    print("wrote", p, len(s))
    for _r in RETIRED: assert f'/{_r}?' not in s, f"{p} links the retired {_r}"
# sitemap: every generated page, plus the hand-kept pages already listed
import re as _re
_sm = os.path.join(ROOT, "sitemap.xml")
_old = _re.findall(r"<loc>https://zazavoxbox\.com(/[^<]*)</loc>", open(_sm).read()) if os.path.exists(_sm) else []
_gen = ["/" + p[:-len("index.html")] for p in PAGES if p.endswith("index.html") and (_legal.WEB_PAY_LIVE or p != "pricing/index.html")]
_keep = [u for u in _old if u in _gen or not u.startswith(("/tutorials/", "/online/"))]
_urls = _keep + [u for u in _gen if u not in _keep]
open(_sm, "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"  <url><loc>https://zazavoxbox.com{u}</loc></url>\n" for u in _urls) + "</urlset>\n")
