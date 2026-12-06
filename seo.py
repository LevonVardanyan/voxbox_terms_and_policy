"""Search metadata for the public pages: title, description, the <h1> wording, the share picture and
structured data (JSON-LD). build.py runs every generated page through finish() before writing it.

- META: per path, the <title> (<= 60 chars, the search phrase first, "| VoxBox" last) and the meta
  description (140-160 chars, plain facts from the page). Pages not listed keep what their generator set.
- H1: per path, the page's one <h1> when it has to carry the search phrase (cards and links elsewhere keep
  the generator's wording).
- Pictures: an online tool's tile picture (media/web), an AI or app tool's cover (media/tools), else media/og.jpg.
- JSON-LD: BreadcrumbList on every page below Home; WebApplication on each tool page (free tools offer price 0;
  Pro tools say saving needs Pro; AI tools say they use credits and carry no price); FAQPage wherever the page
  shows questions and answers (<details><summary>); the app page describes the phone app.
Phrases come from the ASO research (Projects Meta Data/VoxBox/ASO 2026-11/keywords.csv)."""
import html, json, os, re

SITE = "https://zazavoxbox.com"
ROOT = os.path.dirname(os.path.abspath(__file__))
SUFFIX = " | VoxBox"

META = {
    "/": ("Online Video & Audio Editor with AI Tools | VoxBox",
          "Edit video and audio in your browser: a video editor, an audio mixer, a drum pad and quick tools, plus AI tools that remove vocals and make voices and songs."),
    "/online/": ("Free Online Audio & Video Tools, No Sign-Up | VoxBox",
                 "Free tools that run in your browser: video editor, audio mixer, drum pad, audio trimmer, MP3 converter, video to MP3, voice recorder and more. No upload."),
    "/online/video-editor/": ("Online Video Editor: Cut, Add Text & Music, Free | VoxBox",
                              "Free online video editor: put clips in a row, cut them, add text and music, and save one video. It runs in your browser and your files stay on your device."),
    "/online/mixer/": ("Audio Mixer Online: Mix Songs & Voice, Free | VoxBox",
                       "Free online audio mixer: put songs, sounds and your voice on separate tracks, move, cut and fade them, then save one mix. Runs in your browser, no upload."),
    "/online/drum-pad/": ("Drum Pad Online: Play & Record Beats, Free | VoxBox",
                          "Free online drum pad: play drum sounds with your mouse, fingers or keyboard, build a beat on the step grid, record it and save it as MP3 or WAV. No install."),
    "/online/video-trimmer/": ("Video Trimmer Online: Cut a Video, Free | VoxBox",
                               "Free online video trimmer: keep the part of a video you need and save it, with an exact or a fast cut. It works in your browser and the video is not uploaded."),
    "/online/mute-video/": ("Mute Video Online: Remove Sound From Video | VoxBox",
                            "Remove the sound from a video for free, right in your browser. Choose a video, take the sound off and save it silent. The picture stays the same, no upload."),
    "/online/add-music-to-video/": ("Add Music to Video Online, Free | VoxBox",
                                    "Add music to a video for free in your browser: put a song under your clip, replace its sound or keep both, set the music volume and save. Nothing is uploaded."),
    "/online/video-to-gif/": ("Video to GIF Converter Online, Free | VoxBox",
                              "Turn a few seconds of a video into a GIF for free. Pick the start and the length, choose a small or medium size and save. Works in your browser, no upload."),
    "/online/video-collage/": ("Video Collage Maker Online, Free | VoxBox",
                               "Free online video collage maker: put two to four videos or photos in one frame, side by side or in a grid, pick a square, tall or wide shape and save it."),
    "/online/audio-trimmer/": ("Audio Trimmer & MP3 Cutter Online, Free | VoxBox",
                               "Free online audio trimmer and MP3 cutter: drag Start and End, listen, and save the part you need as MP3 or WAV. It runs in your browser, nothing is uploaded."),
    "/online/audio-converter/": ("Audio Converter Online: to MP3 or WAV, Free | VoxBox",
                                 "Free online audio converter: open a sound or a video and save its audio as MP3 or WAV. An MP3 converter that runs in your browser, so the file is not uploaded."),
    "/online/video-to-mp3/": ("Video to MP3 Converter Online, Free | VoxBox",
                              "Convert video to MP3 for free: pick a video, listen to its sound and save it as an MP3 file. The converter runs in your browser and the video stays with you."),
    "/online/volume-changer/": ("Change Audio Volume Online: Louder or Quieter | VoxBox",
                                "Make audio louder or quieter for free, up to three times the volume, and add a fade in or fade out. Save as MP3 or WAV. Runs in your browser, no upload."),
    "/online/speed-changer/": ("Change Audio Speed Online: Faster or Slower | VoxBox",
                               "Free audio speed changer: make a song or recording faster or slower, from half to double speed, listen, and save it as MP3 or WAV. No upload, in your browser."),
    "/online/reverse-audio/": ("Reverse Audio Online: Play a Sound Backwards | VoxBox",
                               "Reverse audio for free: open a song, a voice or any sound and hear it played backwards, then save it as MP3 or WAV. It runs in your browser with no upload."),
    "/online/voice-recorder/": ("Voice Recorder Online: Record & Save as MP3 | VoxBox",
                                "Free online voice recorder: record your voice with your microphone, listen back and save it as MP3 or WAV. No sign-up, and the recording stays on your device."),
    "/online/metronome/": ("Online Metronome with Tap Tempo, Free | VoxBox",
                           "A free online metronome: a steady click from 40 to 240 BPM to play along with. Set the tempo, tap it in, and choose the beats per bar. Runs in your browser."),
    "/online/equalizer/": ("Audio Equalizer Online: Bass, Mids, Treble | VoxBox",
                           "Online audio equalizer: add bass, clear up the middle or brighten the top of a song or recording, and listen in your browser. Saving needs VoxBox Pro."),
    "/online/reverb-and-echo/": ("Add Reverb & Echo to Audio Online | VoxBox",
                                 "Add reverb or echo to audio online: put a voice or a song in a big room or give it an echo, set the amount and listen in your browser. Saving needs VoxBox Pro."),
    "/online/voice-changer/": ("Voice Changer Online: Robot, Chipmunk, Deep | VoxBox",
                               "Online voice changer: make a voice sound like a robot, a chipmunk, a giant, a cave or a phone call, and listen in your browser. Saving needs VoxBox Pro."),
    "/online/ringtone-maker/": ("Ringtone Maker Online: Song to Ringtone, Free | VoxBox",
                                "Free online ringtone maker: pick the best part of a song, add a soft start and ending, and save it as MP3 or WAV for your phone. Runs in your browser."),
    "/online/audio-joiner/": ("Audio Joiner Online: Merge Audio Files, Free | VoxBox",
                              "Free online audio joiner: put several songs or recordings one after another, change the order and merge them into one MP3 or WAV file. Runs in your browser."),
    "/ai/": ("AI Audio Tools Online: Vocal Remover, TTS, Music | VoxBox",
             "AI tools in your browser: remove vocals or noise, text to speech, speech to text, AI music, songs, sound effects, voice changer, karaoke. Uses credits."),
    "/ai/remove-vocals/": ("Remove Vocals Online: AI Vocal Remover | VoxBox",
                           "Remove vocals from a song online: get the music without the singer and the voice alone, or split the song into 4 or 6 parts, like drums and bass. Uses credits."),
    "/ai/remove-noise/": ("Remove Background Noise Online: AI Denoise | VoxBox",
                          "Remove background noise from a recording online: take out hiss, hum and room noise behind a voice, listen and save. Runs on our server with your VoxBox credits."),
    "/ai/text-to-speech/": ("Text to Speech Online: AI Voice Generator | VoxBox",
                            "Text to speech online: type or paste your words, pick a voice, hear a sample and get a natural voiceover to save. Each run uses VoxBox credits."),
    "/ai/speech-to-text/": ("Speech to Text Online: Transcribe Audio | VoxBox",
                            "Speech to text online: turn a recording or the sound of a video into text you can copy. The language is found for you, or pick one. Uses VoxBox credits."),
    "/ai/music/": ("AI Music Generator Online: Background Music | VoxBox",
                   "AI music generator: describe the style and mood, set a length from 10 seconds to 3 minutes, and get music without singing. Each run uses VoxBox credits."),
    "/ai/sound-effect/": ("AI Sound Effect Generator Online | VoxBox",
                          "AI sound effect generator: describe any sound, like a door closing in a big hall, set a length up to 22 seconds and get it as audio. Uses VoxBox credits."),
    "/ai/song/": ("AI Song Generator Online: Songs With Singing | VoxBox",
                  "AI song generator: describe a song in a sentence, add your own words or let AI write them, and get a full song with singing. Each run uses credits from VoxBox."),
    "/ai/voice-changer/": ("AI Voice Changer Online: Change Your Voice | VoxBox",
                           "AI voice changer online: upload a recording, pick a new voice and get the same words said in that voice, with noise removal if you want. Uses credits."),
    "/ai/karaoke/": ("Karaoke Maker Online: Music Without the Singer | VoxBox",
                     "Karaoke maker online: choose a song and get the music without the singer plus the words. Paste the lyrics, or they are written down for you. Uses credits."),
    "/app/": ("AI Video & Audio Editor App for iPhone, Android | VoxBox",
              "VoxBox is a free app for iPhone, iPad and Android: AI video, songs and voiceovers, remove vocals and noise, auto captions, an audio mixer and a video editor."),
    "/tools/": ("App Tools: AI Video, Vocal Remover, Captions | VoxBox",
                "All 26 tools of the VoxBox app in five groups: AI video, songs and voices, vocal remover, noise removal, auto captions, voice effects, trim, convert and more."),
    "/tutorials/": ("How-To Tutorials: Audio Mixer, Video Editor | VoxBox",
                    "Short step-by-step guides for the VoxBox Audio Mixer, Video Editor, Drum Pad and AI tools. Each step shows the real app screen with a ring on the button to tap."),
}

H1 = {
    "/online/audio-trimmer/": "Audio trimmer online", "/online/audio-converter/": "Audio converter online", "/online/video-to-mp3/": "Video to MP3 online",
    "/online/volume-changer/": "Change audio volume online", "/online/metronome/": "Online metronome", "/online/equalizer/": "Audio equalizer online",
    "/online/ringtone-maker/": "Ringtone maker online", "/online/audio-joiner/": "Audio joiner online", "/online/video-to-gif/": "Video to GIF online",
    "/online/add-music-to-video/": "Add music to a video online", "/online/video-collage/": "Video collage maker online",
    "/online/": "Free online audio and video tools",
    "/ai/": "AI audio tools online", "/ai/remove-vocals/": "Remove vocals online", "/ai/remove-noise/": "Remove background noise online",
    "/ai/text-to-speech/": "Text to speech online", "/ai/speech-to-text/": "Speech to text online", "/ai/music/": "AI music generator online",
    "/ai/sound-effect/": "AI sound effect generator", "/ai/song/": "AI song generator online", "/ai/voice-changer/": "AI voice changer online",
    "/ai/karaoke/": "Karaoke maker online",
    "/tools/": "All app tools", "/tutorials/": "How-to tutorials",
}

SECTIONS = {"online": "Online tools", "ai": "AI tools", "tutorials": "Tutorials", "app": "The app", "tools": "App tools", "models": "AI models",
            "faq": "FAQ", "support": "Support", "press": "Press", "account": "Account"}

# pages whose tool runs fully in the browser for free / needs Pro to save (online.py PRO keys, by slug)
PRO_ONLINE = {"equalizer", "reverb-and-echo", "voice-changer"}
AI_COVERS = {"remove-vocals": "split_parts", "remove-noise": "clean_noise", "text-to-speech": "voiceover", "speech-to-text": "speech_to_text", "music": "music",
             "sound-effect": "sound_effect", "song": "song", "voice-changer": "change_voice", "karaoke": "karaoke"}
APP_COVERS = {"remove-vocals": "remove_vocals", "ai-video-generator": "photo_to_video", "auto-captions": "captions", "ai-song-generator": "song",
              "text-to-speech": "voiceover", "noise-remover": "clean_noise", "talking-photo": "talking_photo"}


def _exists(rel):
    return os.path.exists(os.path.join(ROOT, rel.lstrip("/")))


def image(path):
    parts = [p for p in path.strip("/").split("/") if p]
    if len(parts) == 2 and parts[0] == "online":
        for ext in ("webp", "jpg"):
            if _exists(f"/media/web/{parts[1]}.{ext}"): return f"/media/web/{parts[1]}.{ext}"
    if len(parts) == 2 and parts[0] == "ai" and parts[1] in AI_COVERS and _exists(f"/media/tools/{AI_COVERS[parts[1]]}.webp"):
        return f"/media/tools/{AI_COVERS[parts[1]]}.webp"
    if len(parts) == 1 and parts[0] in APP_COVERS and _exists(f"/media/tools/{APP_COVERS[parts[0]]}.webp"):
        return f"/media/tools/{APP_COVERS[parts[0]]}.webp"
    return "/media/og.jpg"


def _text(s):
    return html.unescape(re.sub(r"<[^>]+>", " ", s)).replace(" ", " ").strip()


def _h1(page):
    m = re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S)
    return re.sub(r"\s+", " ", _text(m.group(1))) if m else ""


def _faq(page):
    out = []
    for q, a in re.findall(r"<details><summary>(.*?)</summary>(.*?)</details>", page, re.S):
        out.append({"@type": "Question", "name": re.sub(r"\s+", " ", _text(q)),
                    "acceptedAnswer": {"@type": "Answer", "text": re.sub(r"\s+", " ", _text(a))}})
    return out


def _crumbs(path, names):
    parts = [p for p in path.strip("/").split("/") if p]
    if not parts: return None
    items, url = [{"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"}], ""
    for i, p in enumerate(parts):
        url += "/" + p
        name = (SECTIONS.get(p) if i == 0 else None) or names.get(url + "/") or p.replace("-", " ").capitalize()
        items.append({"@type": "ListItem", "position": i + 2, "name": name, "item": SITE + url + "/"})
    return {"@type": "BreadcrumbList", "itemListElement": items}


def _app(path, name, desc):
    parts = [p for p in path.strip("/").split("/") if p]
    d = {"@type": "WebApplication", "name": name, "url": SITE + path, "description": desc, "applicationCategory": "MultimediaApplication",
         "operatingSystem": "Any (web browser)", "browserRequirements": "Requires a modern web browser with JavaScript",
         "publisher": {"@type": "Organization", "name": "Zaza Media Apps"}}
    if parts[0] == "online" and parts[1] not in PRO_ONLINE:
        d["isAccessibleForFree"] = True
        d["offers"] = {"@type": "Offer", "price": "0", "priceCurrency": "USD"}
    return d


def finish(rel, page):
    """rel: the file path written (e.g. online/mixer/index.html). Returns the page with its search metadata."""
    if not rel.endswith("index.html"): return page
    path = "/" + rel[:-len("index.html")]
    if path in META:
        title, desc = META[path]
        page = re.sub(r"<title>.*?</title>", lambda m: f"<title>{html.escape(title)}</title>", page, count=1, flags=re.S)
        page = re.sub(r'<meta name="description" content="[^"]*">', lambda m: f'<meta name="description" content="{html.escape(desc)}">', page, count=1)
        page = re.sub(r'<meta property="og:title" content="[^"]*">', lambda m: f'<meta property="og:title" content="{html.escape(title)}">', page, count=1)
        page = re.sub(r'<meta property="og:description" content="[^"]*">', lambda m: f'<meta property="og:description" content="{html.escape(desc)}">', page, count=1)
    if path in H1:
        page = re.sub(r'(<h1 class="page-title">).*?(</h1>)', lambda m: m.group(1) + html.escape(H1[path]) + m.group(2), page, count=1, flags=re.S)
    title = html.unescape(re.search(r"<title>(.*?)</title>", page, re.S).group(1))
    desc = html.unescape(re.search(r'<meta name="description" content="([^"]*)">', page).group(1))
    img = image(path)
    page = page.replace('<meta property="og:image" content="https://zazavoxbox.com/media/og.jpg">',
                        f'<meta property="og:image" content="{SITE}{img}">\n<meta property="og:image:alt" content="{html.escape(_h1(page) or title)}">', 1)
    page = page.replace('<meta name="twitter:card" content="summary_large_image">',
                        '<meta name="twitter:card" content="summary_large_image">\n'
                        f'<meta name="twitter:title" content="{html.escape(title)}">\n<meta name="twitter:description" content="{html.escape(desc)}">\n'
                        f'<meta name="twitter:image" content="{SITE}{img}">', 1)
    # structured data
    graph = []
    h1 = _h1(page)
    parts = [p for p in path.strip("/").split("/") if p]
    names = finish.names
    c = _crumbs(path, names)
    if c: graph.append(c)
    if path == "/":
        graph.append({"@type": "WebSite", "name": "VoxBox", "url": SITE + "/", "description": desc,
                      "publisher": {"@type": "Organization", "name": "Zaza Media Apps", "email": "development@zazavoxbox.com", "logo": SITE + "/media/icon-256.png"}})
    elif path == "/app/":
        graph.append({"@type": "MobileApplication", "name": "VoxBox: AI Video & Audio Editor", "url": SITE + "/app/", "description": desc,
                      "applicationCategory": "MultimediaApplication", "operatingSystem": "iOS, iPadOS, Android",
                      "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
                      "installUrl": ["https://apps.apple.com/app/voxbox-ai-video-audio-editor/id6758082200", "https://play.google.com/store/apps/details?id=com.zaza.beatbox"],
                      "publisher": {"@type": "Organization", "name": "Zaza Media Apps"}})
    elif len(parts) == 2 and parts[0] == "online":
        graph.append(_app(path, h1, desc))
    elif len(parts) == 2 and parts[0] == "ai":
        graph.append(_app(path, h1, desc + " Paid per run with credits from a VoxBox account; a failed run gives its credits back."))
    faq = _faq(page)
    if faq: graph.append({"@type": "FAQPage", "mainEntity": faq})
    if graph:
        ld = json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False).replace("</", "<\\/")
        page = page.replace("</head>", f'<script type="application/ld+json">{ld}</script>\n</head>', 1)
    return page


finish.names = {}


def prepare(pages):
    """Collects every page's (final) h1, used as the names in breadcrumbs."""
    for rel, page in pages.items():
        if rel.endswith("index.html"):
            path = "/" + rel[:-len("index.html")]
            finish.names[path] = H1.get(path) or _h1(page)
    finish.names["/"] = "Home"
