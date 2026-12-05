#!/usr/bin/env python3
"""Builds the VoxBox pages of zazavoxbox.com (shared header + footer).

    python3 build.py

Writes index.html, tools/, models/, faq/, support/, press/. Privacy policy,
terms, /get, app-ads.txt and the other apps' pages are separate and untouched.
Facts on these pages come from the app and server code (tool names and lines
from app_en.arb, models from the server's video catalog) — keep them in sync.
"""
import os, html

ROOT = os.path.dirname(os.path.abspath(__file__))
PLAY = "https://play.google.com/store/apps/details?id=com.zaza.beatbox"
IOS = "https://apps.apple.com/app/voxbox-ai-video-audio-editor/id6758082200"
MAIL = "development@zazavoxbox.com"

APPLE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.37 12.7c-.02-2.3 1.88-3.4 1.97-3.46-1.07-1.57-2.74-1.78-3.33-1.8-1.42-.14-2.77.83-3.49.83-.72 0-1.83-.81-3.01-.79-1.55.02-2.98.9-3.78 2.29-1.61 2.8-.41 6.94 1.16 9.21.77 1.11 1.68 2.36 2.88 2.31 1.16-.05 1.6-.75 3-.75s1.79.75 3.01.73c1.25-.02 2.04-1.13 2.8-2.25.88-1.29 1.24-2.54 1.26-2.6-.03-.01-2.42-.93-2.47-3.72zM14.07 5.94c.64-.78 1.07-1.85.95-2.92-.92.04-2.03.61-2.69 1.38-.59.68-1.11 1.78-.97 2.83 1.02.08 2.07-.52 2.71-1.29z"/></svg>'
PLAYICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#00d4ff" d="M3.6 1.8c-.3.3-.5.8-.5 1.4v17.6c0 .6.2 1.1.5 1.4l9.7-10.2z"/><path fill="#00f076" d="m16.6 15.4-3.3-3.4-9.7 10.2c.4.4 1 .4 1.7 0z"/><path fill="#ffc900" d="m20.6 10.4-4-2.3-3.3 3.9 3.3 3.4 4-2.3c1.1-.7 1.1-2 0-2.7z"/><path fill="#ff3a44" d="M5.3 1.8c-.7-.4-1.3-.4-1.7 0l9.7 10.2 3.3-3.9z"/></svg>'

def stores(dark=False):
    c = " dark" if dark else ""
    return (f'<div class="stores">'
            f'<a class="store{c}" data-store="play" href="{PLAY}">{PLAYICON}<span><small>GET IT ON</small>Google Play</span></a>'
            f'<a class="store{c}" data-store="ios" href="{IOS}">{APPLE}<span><small>Download on the</small>App Store</span></a>'
            f'</div>')

NAV = [("/tools/", "Tools"), ("/models/", "AI models"), ("/#pricing", "Pricing"), ("/faq/", "FAQ"), ("/support/", "Support")]

def head(title, desc, path, current=None):
    links = "".join(f'<a href="{h}"{" aria-current=\"page\"" if h == current else ""}>{t}</a>' for h, t in NAV)
    url = "https://zazavoxbox.com" + path
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#0b0b10">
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
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<header class="site-head">
  <div class="wrap head-row">
    <a class="brand" href="/"><img src="/media/icon-256.png" alt="" width="34" height="34">VoxBox</a>
    <nav class="nav" aria-label="Main">{links}</nav>
    <a class="btn btn-primary btn-sm head-cta" data-get href="/#download">Get the app</a>
    <button class="menu-btn" aria-label="Menu" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
  </div>
</header>
<main>
'''

FOOT = f'''</main>
<footer class="site-foot">
  <div class="wrap">
    <div class="foot-grid">
      <div>
        <a class="brand" href="/"><img src="/media/icon-256.png" alt="" width="34" height="34">VoxBox</a>
        <p>AI video and audio editor for iPhone, iPad and Android, by Zaza Media Apps.</p>
      </div>
      <div><h4>App</h4><a href="/tools/">All tools</a><a href="/models/">AI video models</a><a href="/#pricing">Pro and credits</a><a href="/get">Download</a></div>
      <div><h4>Help</h4><a href="/faq/">FAQ</a><a href="/support/">Support</a><a href="/press/">Press</a></div>
      <div><h4>Legal</h4><a href="/privacy-policy">Privacy policy</a><a href="/terms-of-use">Terms of use</a><a href="/app-ads.txt">app-ads.txt</a></div>
    </div>
    <div class="foot-bottom"><span>© <span id="year">2026</span> Zaza Media Apps</span><span>{MAIL}</span></div>
  </div>
</footer>
<script src="/site.js" defer></script>
</body>
</html>
'''

def tool_card(name, line, cover, video=True, tag=None, big=False):
    v = f'<video muted loop playsinline preload="none" data-src="/media/tools/{cover}.mp4" aria-hidden="true"></video>' if video else ""
    t = f'<span class="tag">{tag}</span>' if tag else ""
    return (f'<div class="tool rv{" big" if big else ""}"><div class="media">{t}'
            f'<img src="/media/tools/{cover}.jpg" alt="" loading="lazy">{v}</div>'
            f'<div class="body"><h3>{name}</h3><p>{line}</p></div></div>')

def phone(src, alt, cls=""):
    return f'<div class="phone {cls}"><img src="/media/screens/{src}.webp" alt="{html.escape(alt)}" loading="lazy" width="750" height="1624"></div>'

def ic(path):
    return f'<div class="icon-dot"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{path}</svg></div>'

LANGS = ["English", "Español", "Français", "Deutsch", "Italiano", "Português", "Русский", "Українська", "Polski", "Nederlands",
         "Türkçe", "العربية", "فارسی", "हिन्दी", "Bahasa Indonesia", "Tiếng Việt", "ไทย", "日本語", "한국어", "简体中文", "繁體中文"]

# ─────────────────────────────── Home ───────────────────────────────
CAP_WORDS = __import__("json").load(open(os.path.join(ROOT, "media/demo/captions_words.json")))
PLAY_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>'

def demo_audio(id_, tracks, modes, title, lead, input_html="", note=""):
    """A real-result audio player. tracks: {key: src}; modes: [(label, [keys on])]."""
    aud = "".join(f'<audio preload="none" data-k="{k}" src="/media/demo/{s}"></audio>' for k, s in tracks.items())
    btns = "".join(f'<button class="mode{" on" if i == 0 else ""}" data-on="{",".join(on)}">{lbl}</button>' for i, (lbl, on) in enumerate(modes))
    return (f'<div class="demo rv" id="{id_}" data-player>{aud}'
            f'<div class="demo-top"><h3>{title}</h3><p>{lead}</p>{input_html}</div>'
            f'<div class="player"><button class="play" aria-label="Play">{PLAY_ICON}</button>'
            f'<div class="track"><div class="bar"><i></i></div>{f'<div class="modes">{btns}</div>' if len(modes) > 1 else ''}</div></div>'
            f'{f"<p class=small>{note}</p>" if note else ""}</div>')

home = head("VoxBox — AI Video & Audio Editor for iPhone and Android",
            "VoxBox is one app to make videos, songs and voiceovers with AI, remove vocals and noise, add captions, and edit audio and video. Free for iPhone, iPad and Android.",
            "/")
home += f'''
<section class="hero">
  <div class="wrap hero-grid">
    <div>
      <span class="eyebrow">AI video &amp; audio editor</span>
      <h1>Make videos, songs and voices <span class="grad-text">with AI.</span></h1>
      <p class="lead">VoxBox is one app for everything you hear and see: create with AI, fix your recordings, and finish your clip in a real audio and video editor.</p>
      <div class="hero-chips">
        <span>AI video</span><span>AI songs</span><span>Text to speech</span><span>Remove vocals</span><span>Auto captions</span><span>Remove noise</span><span>Video editor</span><span>Audio mixer</span>
      </div>
      {stores()}
      <div class="proof">
        <div><b>1M+</b><span>downloads on Google Play</span></div>
        <div><b>30+</b><span>tools in one app</span></div>
        <div><b>21</b><span>languages</span></div>
      </div>
    </div>
    <div class="hero-phones" aria-hidden="true">
      {phone("home", "VoxBox Home screen", "p1")}
      {phone("create_video", "Create with AI screen", "p2")}
    </div>
  </div>
</section>

<section class="band" id="what">
  <div class="wrap">
    <div class="sec-head center rv">
      <span class="eyebrow">What is VoxBox?</span>
      <h2>Three apps in one</h2>
      <p class="lead">Most people need a video app, an AI app and a sound app. VoxBox is all three, and they work together.</p>
    </div>
    <div class="pillars">
      <div class="pillar rv"><img src="/media/tools/photo_to_video.jpg" alt="" loading="lazy"><div><span class="num">1</span><h3>Create with AI</h3><p>Type an idea and get a video, a song with singing, background music, a voiceover or a sound effect. Make a photo talk or move.</p></div></div>
      <div class="pillar rv"><img src="/media/tools/remove_vocals.jpg" alt="" loading="lazy"><div><span class="num">2</span><h3>Fix and transform</h3><p>Remove vocals from any song, clean noise from your voice, put captions on a video, change a voice, dub a video into another language.</p></div></div>
      <div class="pillar rv"><img src="/media/tools/cut.jpg" alt="" loading="lazy"><div><span class="num">3</span><h3>Edit it yourself</h3><p>A multitrack Audio Mixer and a full Video Editor. Every AI result opens there, ready to cut, mix, add text and export.</p></div></div>
    </div>
  </div>
</section>

<section id="demos">
  <div class="wrap">
    <div class="sec-head rv">
      <span class="eyebrow">Don’t take our word for it</span>
      <h2>Hear it. Watch it. These are real results.</h2>
      <p class="lead">Everything below came out of VoxBox’s own tools, unedited. Press play.</p>
    </div>

    <div class="demo-grid">
      {demo_audio("d-vocals", {"v": "rv_vocals.m4a", "m": "rv_music.m4a"},
                  [("Full song", ["v", "m"]), ("Without vocals", ["m"]), ("Vocals only", ["v"])],
                  "Remove vocals", "One song in, two files out: the music without the singer, and the voice alone. Switch while it plays.")}
      {demo_audio("d-split", {"v": "sp_vocals.m4a", "d": "sp_drums.m4a", "b": "sp_bass.m4a", "o": "sp_other.m4a"},
                  [("All", ["v", "d", "b", "o"]), ("Vocals", ["v"]), ("Drums", ["d"]), ("Bass", ["b"]), ("Other", ["o"])],
                  "Split a song into instruments", "The same song split into 4 parts. Play just the drums for practice, or the bass to learn the line.")}
      {demo_audio("d-noise", {"a": "noise_before.m4a", "b": "noise_after.m4a"},
                  [("Before", ["a"]), ("After", ["b"])],
                  "Remove noise", "A voice recording with hiss and electrical hum, then the same recording after one tap.")}
      {demo_audio("d-song", {"s": "song.m4a"}, [("Play", ["s"])],
                  "AI song", "Written, sung and produced by AI from one sentence:",
                  '<blockquote>“Warm acoustic folk-pop song about a lighthouse keeper watching the sunset over the sea, gentle guitar, soft drums, hopeful female vocal”</blockquote>')}
      {demo_audio("d-tts", {"t": "voiceover.m4a"}, [("Play", ["t"])],
                  "Text to speech", "You type it, a natural voice says it:",
                  '<blockquote>“Hi! I’m a photo, and now I can talk. Type any words and I’ll say them.”</blockquote>')}
    </div>

    <div class="vdemo-grid">
      <div class="vdemo rv">
        <div class="vd-media"><video controls playsinline preload="none" poster="/media/demo/talking_photo_poster.jpg" src="/media/demo/talking_photo.mp4"></video></div>
        <div class="vd-body"><h3>Talking photo</h3><p>One photo + the voice above = a person who speaks your words, lips and all.</p>
          <div class="io"><img src="/media/demo/presenter_in.jpg" alt="The input photo" loading="lazy"><span>Input: a single photo</span></div></div>
      </div>
      <div class="vdemo rv">
        <div class="vd-media"><video controls playsinline preload="none" poster="/media/demo/photo_to_video_poster.jpg" src="/media/demo/photo_to_video.mp4"></video></div>
        <div class="vd-body"><h3>Photo to video</h3><p>A still picture becomes a moving shot: waves break, the lamp sweeps, gulls glide.</p>
          <div class="io"><img src="/media/demo/lighthouse_in.jpg" alt="The input picture" loading="lazy"><span>Input: a still picture</span></div></div>
      </div>
      <div class="vdemo rv">
        <div class="vd-media cap-wrap"><video id="capvid" controls playsinline preload="none" poster="/media/demo/captions_poster.jpg" src="/media/demo/captions.mp4"></video><div class="cap" id="cap" hidden></div></div>
        <div class="vd-body"><h3>Auto captions</h3><p>VoxBox writes down what is said and times every word. Press play and watch the captions follow the voice.</p>
          <div class="io"><span>Every word placed automatically — then style it in the Video Editor.</span></div></div>
      </div>
    </div>
    <p class="small" style="margin-top:22px">The input photo, picture and cooking video were made for this demo and show no real people. The results are exactly what the tools returned.</p>
  </div>
</section>

<section class="band" id="who">
  <div class="wrap">
    <div class="sec-head rv">
      <span class="eyebrow">Who uses VoxBox</span>
      <h2>Made for anyone who makes things</h2>
    </div>
    <div class="who">
      <div class="who-card rv"><h3>Creators</h3><p>Reels, TikToks and Shorts with captions, music and AI shots — edited on your phone.</p><div class="chips"><span class="chip">AI video</span><span class="chip">Auto captions</span><span class="chip">AI music</span><span class="chip">Video collage</span></div></div>
      <div class="who-card rv"><h3>Singers &amp; musicians</h3><p>Make a karaoke track, practise with the drums alone, record your cover over the music.</p><div class="chips"><span class="chip">Remove vocals</span><span class="chip">Karaoke</span><span class="chip">Audio Mixer</span><span class="chip">Drum pad</span></div></div>
      <div class="who-card rv"><h3>Podcasters &amp; voice</h3><p>Record clean voice, take out the noise, turn speech into text, or let AI read your script.</p><div class="chips"><span class="chip">Voice recorder</span><span class="chip">Remove noise</span><span class="chip">Speech to text</span><span class="chip">Text to speech</span></div></div>
      <div class="who-card rv"><h3>Everyone else</h3><p>A song for a birthday, a talking photo for a friend, a funny voice, a video in another language.</p><div class="chips"><span class="chip">AI song</span><span class="chip">Talking photo</span><span class="chip">Voice change</span><span class="chip">Dub a video</span></div></div>
    </div>
  </div>
</section>

<section id="create">
  <div class="wrap">
    <div class="sec-head rv">
      <span class="eyebrow">Create with AI</span>
      <h2>Type what you want. Get a video, a song or a voice.</h2>
      <p class="lead">Every AI tool shows its price in credits before it runs, and the result lands in your Library, ready to edit.</p>
    </div>
    <div class="tools-grid">
      {tool_card("AI video", "Write a prompt, add a photo if you want. Pick from four top video models.", "photo_to_video", big=True)}
      {tool_card("Talking photo", "A photo that says your words.", "talking_photo")}
      {tool_card("AI song", "A full song with singing, from a few words.", "song")}
      {tool_card("AI music", "Background music in any style.", "music")}
      {tool_card("Text to speech", "Type words, hear them in a real voice.", "voiceover")}
      {tool_card("AI sound effect", "Any sound, from a short description.", "sound_effect")}
    </div>
  </div>
</section>

<section class="band" id="fix">
  <div class="wrap">
    <div class="sec-head rv">
      <span class="eyebrow">Fix and transform</span>
      <h2>The jobs people download five apps for — in one.</h2>
    </div>
    <div class="tools-grid">
      {tool_card("Remove vocals", "Take the singer out of a song, or split it into drums, bass, guitar, piano and more.", "remove_vocals")}
      {tool_card("Auto captions", "Put the spoken words on a video as captions.", "captions")}
      {tool_card("Remove noise", "Remove hiss, hum and room noise from a voice recording.", "clean_noise")}
      {tool_card("Video collage", "Put several videos and photos in one frame.", "collage", tag="New")}
      {tool_card("Sound for a video", "Sounds made from what is seen in your clip.", "video_sound")}
      {tool_card("Voice recorder", "Record your voice or any sound, then edit it right away.", "record")}
    </div>
    <p class="small" style="margin-top:22px">Plus trim, volume, speed, reverse, equalizer, effects, voice effects, speech to text, karaoke, voice change, video dubbing, video to MP3 and more. <a href="/tools/">See all tools →</a></p>
  </div>
</section>

<section id="editors">
  <div class="wrap">
    <div class="split">
      <div class="split-media rv">{phone("mixer", "VoxBox Audio Mixer with vocals, drums, bass and voiceover tracks")}</div>
      <div class="rv">
        <span class="eyebrow">Audio Mixer</span>
        <h2>A multitrack studio that fits in your pocket.</h2>
        <p class="lead">Layer vocals, beats and voiceovers on a real timeline. Split a song into stems and remix it, record over it, and export when it sounds right.</p>
        <ul class="checks">
          <li><span><b>Tracks on a timeline</b> — cut, split, move, fade and adjust each one.</span></li>
          <li><span><b>Effects and equalizer</b> — reverb, echo, voice effects, speed and pitch.</span></li>
          <li><span><b>Record in place</b> — sing or talk over your mix.</span></li>
          <li><span><b>Sound library and drum pad</b> — beats and sounds ready to drop in.</span></li>
        </ul>
      </div>
    </div>
    <div class="split rev">
      <div class="split-media rv">{phone("video_editor", "VoxBox Video Editor with clips, music, text and captions")}</div>
      <div class="rv">
        <span class="eyebrow">Video Editor</span>
        <h2>Cut, caption and score your clips.</h2>
        <p class="lead">Put your clips, AI videos, music and text on one timeline. Add captions automatically, layer photos and stickers, and export up to 4K.</p>
        <ul class="checks">
          <li><span><b>Clips, overlays and stickers</b> with keyframes and animations.</span></li>
          <li><span><b>Text and auto captions</b> in your own style.</span></li>
          <li><span><b>Music and voiceover</b> straight from the AI tools.</span></li>
          <li><span><b>Export up to 4K</b>, ready for Reels, TikTok and Shorts.</span></li>
        </ul>
      </div>
    </div>
  </div>
</section>

<section class="band">
  <div class="wrap">
    <div class="sec-head center rv">
      <span class="eyebrow">How it works</span>
      <h2>From idea to finished clip</h2>
    </div>
    <div class="steps">
      <div class="step rv"><h3>Say what you want</h3><p>Type it in “What do you want to do?” or pick a tool on Home. VoxBox opens the right one.</p></div>
      <div class="step rv"><h3>Let AI do the heavy part</h3><p>Generate a video, a song or a voice — or remove vocals, noise and silence from your own file.</p></div>
      <div class="step rv"><h3>Finish it in the editor</h3><p>Open the result in the Audio Mixer or Video Editor, adjust it, and export or share.</p></div>
    </div>
  </div>
</section>

<section id="replace">
  <div class="wrap">
    <div class="sec-head center rv">
      <span class="eyebrow">One app instead of many</span>
      <h2>Delete the other apps</h2>
      <p class="lead">Each of these is usually a separate app with its own subscription. In VoxBox they share one place, one Library and one credit balance.</p>
    </div>
    <div class="replace rv">
      <div><b>Vocal remover</b><span>Remove vocals, split instruments, karaoke</span></div>
      <div><b>AI video generator</b><span>Four top models, photo to video, talking photo</span></div>
      <div><b>AI music &amp; song maker</b><span>Songs with singing, background music, sound effects</span></div>
      <div><b>Voice tools</b><span>Text to speech, voice change, voice effects, speech to text</span></div>
      <div><b>Video editor</b><span>Timeline, text, stickers, captions, collage, 4K export</span></div>
      <div><b>Audio editor &amp; recorder</b><span>Multitrack mixer, recorder, noise removal, converter</span></div>
    </div>
  </div>
</section>

<section class="band" id="models">
  <div class="wrap">
    <div class="sec-head rv">
      <span class="eyebrow">AI video models</span>
      <h2>Four of the best video models, one credit balance.</h2>
      <p class="lead">Start from text or from your own photo. Use the model that fits the idea — no extra accounts or subscriptions.</p>
    </div>
    <div class="models">
      <div class="model rv"><span class="maker">Google</span><h3>Gemini Omni</h3><p>Fast, with native audio.</p><div class="chips"><span class="chip on">Sound</span><span class="chip">up to 10 s</span><span class="chip">1080p</span></div></div>
      <div class="model rv"><span class="maker">Kuaishou</span><h3>Kling 4.0</h3><p>The most realistic motion, with native audio.</p><div class="chips"><span class="chip on">Sound</span><span class="chip">5–10 s</span><span class="chip">1080p</span></div></div>
      <div class="model rv"><span class="maker">xAI</span><h3>Grok Imagine</h3><p>Native audio and long clips.</p><div class="chips"><span class="chip on">Sound</span><span class="chip">up to 15 s</span><span class="chip">720p</span></div></div>
      <div class="model rv"><span class="maker">ByteDance</span><h3>Seedance 2.0</h3><p>Cinematic motion and native audio.</p><div class="chips"><span class="chip on">Sound</span><span class="chip">up to 15 s</span><span class="chip">720p</span></div></div>
    </div>
    <p style="margin-top:24px"><a href="/models/">Compare the models →</a></p>
  </div>
</section>

<section id="pricing">
  <div class="wrap">
    <div class="sec-head center rv">
      <span class="eyebrow">Pro and credits</span>
      <h2>Free to start. Pay only for what you use.</h2>
      <p class="lead">The editors and everyday tools are free. Pro removes ads and limits. AI tools run on credits, with or without Pro.</p>
    </div>
    <div class="plans">
      <div class="plan rv"><h3>Free</h3><div class="price">$0</div><p class="muted">Everything you need to try VoxBox.</p>
        <ul class="checks"><li><span>Audio Mixer, Video Editor and Drum Pad</span></li><li><span>Trim, volume, speed, convert and more</span></li><li><span>Try every Pro tool before you export</span></li><li><span>With ads</span></li></ul></div>
      <div class="plan feature rv"><h3>Pro</h3><div class="price">7 days free <small>on yearly</small></div><p class="muted">Weekly, monthly, yearly or lifetime.</p>
        <ul class="checks"><li><span>No ads</span></li><li><span>Unlimited tracks</span></li><li><span>All audio effects</span></li><li><span>4K video export</span></li><li><span>Sound library</span></li><li><span>Project backup to Google Drive</span></li></ul>
        <p class="small note">Prices are shown in the app in your currency. Cancel any time in your App Store or Google Play account.</p></div>
      <div class="plan rv"><h3>Credits</h3><div class="price">Packs <small>bought in the app</small></div><p class="muted">For AI video, songs, voices and the AI tools.</p>
        <ul class="checks"><li><span>Each tool shows its price before it runs</span></li><li><span>Failed generations are refunded</span></li><li><span>One balance for every AI model</span></li><li><span>Works with or without Pro</span></li></ul></div>
    </div>
  </div>
</section>

<section class="band">
  <div class="wrap">
    <div class="sec-head center rv"><span class="eyebrow">Made for everyone</span><h2>VoxBox speaks your language</h2></div>
    <div class="langs rv">{"".join(f"<span>{l}</span>" for l in LANGS)}</div>
  </div>
</section>

<section id="faq">
  <div class="wrap">
    <div class="sec-head center rv"><span class="eyebrow">Questions</span><h2>Good to know</h2></div>
    <div class="faq">
      <details><summary>Is VoxBox free?</summary><p>Yes. Download it free and use the Audio Mixer, Video Editor, Drum Pad and the everyday tools. Pro removes ads and limits; AI tools use credits.</p></details>
      <details><summary>Which devices does it run on?</summary><p>iPhone and iPad from the App Store, and Android phones and tablets from Google Play.</p></details>
      <details><summary>Can I use my own songs and videos?</summary><p>Yes. Open any song, recording or video from your phone in any tool or editor — the results are saved in your Library.</p></details>
      <details><summary>How do I cancel Pro?</summary><p>On iPhone: Settings → your name → Subscriptions. On Android: Google Play → profile → Payments &amp; subscriptions → Subscriptions. You keep Pro until the paid period ends.</p></details>
      <details><summary>Was I charged for a generation that failed?</summary><p>No. If a generation fails, its credits are returned to your balance automatically.</p></details>
    </div>
    <p style="text-align:center;margin-top:26px"><a href="/faq/">All questions →</a></p>
  </div>
</section>

<section id="download">
  <div class="wrap">
    <div class="cta rv">
      <h2>Your next video starts here</h2>
      <p class="lead">Free on the App Store and Google Play. Over a million downloads.</p>
      {stores()}
    </div>
  </div>
</section>
<div class="sticky-get"><a class="btn btn-primary" data-get href="/#download">Get VoxBox — it’s free</a></div>
<script>window.CAP_WORDS = {__import__("json").dumps(CAP_WORDS)};</script>
<script src="/demo.js" defer></script>
'''
home += FOOT

# ─────────────────────────────── Tools ───────────────────────────────
GROUPS = [
    ("Create with AI", "Made from your words or a photo", [
        ("AI video", "Write a prompt, add a photo if you want", "ai", "film"),
        ("Talking photo", "A photo that says your words", "ai", "face"),
        ("AI song", "A full song with singing, from a few words", "ai", "music"),
        ("AI music", "Background music in any style", "ai", "music"),
        ("Text to speech", "Type words, hear them in a real voice", "ai", "voice"),
        ("AI sound effect", "Any sound, from a short description", "ai", "wave"),
    ]),
    ("Songs", "Take songs apart and play along", [
        ("Audio separator", "Remove vocals or split a song into instruments", "ai", "split"),
        ("Karaoke", "Music without the singer, plus the words", "ai", "mic"),
        ("Drum pad", "Play beats on pads and record them", "", "grid"),
    ]),
    ("Voice and speech", "Record, clean and change voices", [
        ("Voice recorder", "Record your voice or any sound", "", "mic"),
        ("Speech to text", "Turn what is said into text", "ai", "text"),
        ("Remove noise", "Remove hiss, hum and room noise", "ai", "wave"),
        ("Isolate voice", "Keep the voice, drop music and background", "ai", "voice"),
        ("Voice effects", "Make a voice sound like a robot, a cave…", "", "fx"),
        ("Voice change", "Your recording in another voice", "ai", "voice"),
    ]),
    ("Video", "Captions, collages and sound for your clips", [
        ("Auto captions", "Put the spoken words on a video", "ai", "cc"),
        ("Video collage", "Put several videos and photos in one frame", "", "grid"),
        ("Dub a video", "Your video in another language", "ai", "globe"),
        ("Video to MP3", "Save the sound of a video as an audio file", "", "film"),
        ("Sound for a video", "Sounds made from what is seen", "ai", "wave"),
    ]),
    ("Edit audio", "Quick fixes for any audio file", [
        ("Trim audio", "Keep one part of a file, or cut a part out", "", "cut"),
        ("Change volume", "Make a file louder or quieter", "", "vol"),
        ("Change speed", "Make a file faster or slower", "", "speed"),
        ("Reverse audio", "Play a file backwards", "", "rev"),
        ("Convert audio", "Save a file in another format", "", "conv"),
        ("Equalizer", "Adjust bass, mids and treble", "pro", "eq"),
        ("Audio effects", "Add reverb, echo and other effects", "pro", "fx"),
    ]),
]
ICONS = {
    "film": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    "face": '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
    "music": '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    "voice": '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3"/>',
    "mic": '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    "wave": '<path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0"/>',
    "split": '<path d="M12 3v6M12 9 6 15v6M12 9l6 6v6"/>',
    "grid": '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    "text": '<path d="M4 6h16M4 12h10M4 18h13"/>',
    "fx": '<path d="m12 3 2 5 5 .5-4 3.5 1.5 5L12 14l-4.5 3 1.5-5-4-3.5L10 8z"/>',
    "cc": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 10.5a2 2 0 1 0 0 3M17 10.5a2 2 0 1 0 0 3"/>',
    "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    "cut": '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
    "vol": '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
    "speed": '<path d="M12 13 16 9"/><path d="M4 18a9 9 0 1 1 16 0"/>',
    "rev": '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    "conv": '<path d="M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3"/>',
    "eq": '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
}
tools = head("All tools — VoxBox", "Every tool in VoxBox: AI video, songs, voices, remove vocals, captions, noise removal, voice effects, trim, convert and more.", "/tools/", "/tools/")
tools += '''<div class="page-head"><div class="wrap"><span class="eyebrow">All tools</span><h1>Everything VoxBox can do</h1>
<p class="lead">Tools marked <span class="badge ai">AI</span> run on our servers and use credits — each shows its price before it runs. <span class="badge pro">PRO</span> tools are free to try and need Pro to export.</p></div></div>
<section style="padding-top:0"><div class="wrap">'''
for title, sub, items in GROUPS:
    tools += f'<div class="group-title rv"><h2>{title}</h2><span>{sub}</span></div><div class="cards">'
    for name, line, kind, icon in items:
        b = ' <span class="badge ai">AI</span>' if kind == "ai" else ' <span class="badge pro">PRO</span>' if kind == "pro" else ""
        tools += f'<div class="mini rv">{ic(ICONS[icon])}<div><h3>{name}{b}</h3><p>{line}</p></div></div>'
    tools += '</div>'
tools += f'''
<div class="group-title rv"><h2>Two full editors</h2><span>Where every result can be finished</span></div>
<div class="cards">
  <div class="card rv">{ic(ICONS["wave"])}<h3>Audio Mixer</h3><p>Multitrack timeline with effects, equalizer, recording, the sound library and the drum pad.</p></div>
  <div class="card rv">{ic(ICONS["film"])}<h3>Video Editor</h3><p>Clips, overlays, text, stickers, auto captions, keyframes and export up to 4K.</p></div>
</div>
</div></section>
<section><div class="wrap"><div class="cta rv"><h2>Try them all for free</h2><p class="lead">Download VoxBox and open any tool from Home.</p>{stores()}</div></div></section>
'''
tools += FOOT

# ─────────────────────────────── Models ───────────────────────────────
MODELS = [
    ("Gemini Omni", "Google", "Fast, with native audio. A great first pick for most ideas.", ["Sound always on", "4, 6, 8 or 10 s", "720p or 1080p", "Landscape or portrait", "Start and end image"]),
    ("Kling 4.0", "Kuaishou", "The most realistic motion and expressions, with native audio.", ["Sound always on", "5 or 10 s", "720p or 1080p", "Landscape, portrait or square", "Start and end image"]),
    ("Grok Imagine", "xAI", "Native audio and the longest clips.", ["Sound always on", "5, 10 or 15 s", "480p or 720p", "5 shapes incl. 4:3 and 3:4", "Start image"]),
    ("Seedance 2.0", "ByteDance", "Cinematic motion and realistic physics, with native audio.", ["Sound always on", "5, 10 or 15 s", "480p or 720p", "5 shapes incl. 4:3 and 3:4", "Start and end image"]),
]
models = head("AI video models — VoxBox", "Make AI videos with Gemini Omni, Kling 4.0, Grok Imagine and Seedance 2.0 in one app, with one credit balance.", "/models/", "/models/")
models += f'''<div class="page-head"><div class="wrap"><span class="eyebrow">AI video</span><h1>Pick the model that fits the idea</h1>
<p class="lead">VoxBox gives you four leading AI video models in one place. Start from a prompt or your own photo, and see the credit price before you generate.</p></div></div>
<section style="padding-top:20px"><div class="wrap"><div class="models">'''
for name, maker, line, chips in MODELS:
    models += f'<div class="model rv"><span class="maker">{maker}</span><h3>{name}</h3><p>{line}</p><div class="chips">' + "".join(f'<span class="chip{" on" if i == 0 else ""}">{c}</span>' for i, c in enumerate(chips)) + '</div></div>'
models += f'''</div></div></section>
<section class="band"><div class="wrap">
  <div class="split">
    <div class="split-media rv">{phone("create_video", "Create with AI screen: prompt, start image and model picker")}</div>
    <div class="rv"><span class="eyebrow">In the app</span><h2>More than a prompt box</h2>
      <ul class="checks">
        <li><span><b>Start from a photo</b> — the video begins from your image and keeps its look. Add an end image to steer where it goes.</span></li>
        <li><span><b>Characters</b> — save a person once from a photo or a description, then mention them with @name to keep them the same in every video.</span></li>
        <li><span><b>Brainstorm</b> — let AI help you write a better prompt.</span></li>
        <li><span><b>Add sound</b> — put AI music or a voiceover on any clip, then finish it in the Video Editor.</span></li>
        <li><span><b>Kept forever</b> — every generation is saved on your device until you delete it.</span></li>
      </ul></div>
  </div>
</div></section>
<section><div class="wrap"><div class="cta rv"><h2>Make your first AI video</h2><p class="lead">Free download. Credits only when you generate.</p>{stores()}</div></div></section>
'''
models += FOOT

# ─────────────────────────────── FAQ ───────────────────────────────
FAQ = [
    ("Getting started", [
        ("What is VoxBox?", "<p>An AI video and audio editor. It has AI tools that make videos, songs, music, voices and sound effects, smart tools that remove vocals, noise or background, and two full editors — an Audio Mixer and a Video Editor — to finish your work.</p>"),
        ("Is VoxBox free?", "<p>Yes. VoxBox is free to download. The editors, the Drum Pad and the everyday tools are free to use, with ads. Pro removes ads and limits. The AI tools use credits.</p>"),
        ("Which devices are supported?", "<p>iPhone and iPad (App Store) and Android phones and tablets (Google Play).</p>"),
        ("Which languages does the app support?", f"<p>{len(LANGS)} languages: {', '.join(LANGS)}.</p>"),
    ]),
    ("Pro and subscriptions", [
        ("What does Pro include?", "<ul><li>No ads</li><li>Unlimited tracks in the Audio Mixer</li><li>All audio effects</li><li>4K video export</li><li>The sound library</li><li>Project backup to Google Drive</li></ul>"),
        ("Is there a free trial?", "<p>The yearly plan starts with a 7-day free trial in most countries. The app shows the exact terms and price before you start. Cancel before the trial ends and you are not charged.</p>"),
        ("How do I cancel?", "<p>Subscriptions are managed by your app store.</p><ul><li>iPhone / iPad: Settings → your name → Subscriptions → VoxBox.</li><li>Android: Google Play → profile picture → Payments &amp; subscriptions → Subscriptions → VoxBox.</li></ul><p>You keep Pro until the end of the period you paid for.</p>"),
        ("How do I restore my purchase on a new phone?", "<p>Sign in with the same Apple ID or Google account, open the Pro screen in VoxBox and tap Restore.</p>"),
        ("How do I get a refund?", "<p>Payments go through Apple or Google, so refunds follow their rules. On iPhone use <a href=\"https://reportaproblem.apple.com\">reportaproblem.apple.com</a>. On Google Play, open your order history and request a refund, or email us and we will help.</p>"),
    ]),
    ("Credits and AI", [
        ("How do credits work?", "<p>AI tools run on our servers and use credits, with or without Pro. Each tool shows its credit price before it runs. Credit packs are sold in the app.</p>"),
        ("A generation failed — was I charged?", "<p>No. If a generation fails, its credits go back to your balance automatically. If something still looks wrong, email us and we will check.</p>"),
        ("Why does my AI video have no sound?", "<p>All four current models (Gemini Omni, Kling 4.0, Grok Imagine, Seedance 2.0) make sound with the video. Videos made with older models may be silent — add AI music or a voiceover from the result screen.</p>"),
        ("Where are my results saved?", "<p>In the Library inside VoxBox, on your device. AI videos are kept until you delete them.</p>"),
    ]),
    ("Projects and files", [
        ("Where are my projects stored?", "<p>On your device. With Pro you can back them up to Google Drive and restore them on another phone.</p>"),
        ("How do I delete my data?", f"<p>Projects live on your device — deleting the app removes them. For data on our servers linked to your device, email <b>{MAIL}</b> and we will erase it.</p>"),
    ]),
]
faq = head("FAQ — VoxBox", "Answers about VoxBox: free use, Pro, the free trial, cancelling, refunds, credits and AI generations.", "/faq/", "/faq/")
faq += f'<div class="page-head"><div class="wrap" style="text-align:center"><span class="eyebrow">Help</span><h1>Frequently asked questions</h1><p class="lead" style="margin:0 auto">Can’t find your answer? <a href="/support/">Contact support</a>.</p></div></div><section style="padding-top:0"><div class="wrap">'
for g, qs in FAQ:
    faq += f'<h2 class="faq-group">{g}</h2><div class="faq">' + "".join(f"<details><summary>{q}</summary>{a}</details>" for q, a in qs) + '</div>'
faq += '</div></section>' + FOOT

# ─────────────────────────────── Support ───────────────────────────────
support = head("Support — VoxBox", "Get help with VoxBox: contact the team, manage your subscription, restore purchases and fix common problems.", "/support/", "/support/")
support += f'''<div class="page-head"><div class="wrap"><span class="eyebrow">Support</span><h1>How can we help?</h1><p class="lead">A real person reads every message. We usually reply within a day.</p></div></div>
<section style="padding-top:10px"><div class="wrap">
  <div class="contact">
    <div class="card rv">{ic(ICONS["text"])}<h3>Email us</h3><p>Tell us what happened and what phone you use. A screenshot or screen recording helps a lot.</p>
      <div class="mail"><code>{MAIL}</code><button class="btn btn-ghost btn-sm" data-copy="{MAIL}">Copy</button></div></div>
    <div class="card rv">{ic(ICONS["voice"])}<h3>From inside the app</h3><p>Open VoxBox → Settings → Contact us, or tap “Problem? Contact us” in the editor. Your message reaches us with the details we need to help.</p></div>
  </div>
  <div class="group-title rv"><h2>Quick answers</h2></div>
  <div class="cards">
    <div class="card rv"><h3>Cancel a subscription</h3><p>iPhone: Settings → your name → Subscriptions. Android: Google Play → Payments &amp; subscriptions → Subscriptions.</p></div>
    <div class="card rv"><h3>Restore Pro</h3><p>Use the same Apple ID or Google account, open the Pro screen and tap Restore.</p></div>
    <div class="card rv"><h3>Credits missing</h3><p>Failed generations are refunded automatically. If your balance still looks wrong, email us.</p></div>
    <div class="card rv"><h3>Export problems</h3><p>Make sure there is free space on your phone and keep VoxBox open until the export finishes.</p></div>
  </div>
  <p style="margin-top:30px"><a href="/faq/">More answers in the FAQ →</a></p>
</div></section>
'''
support += FOOT

# ─────────────────────────────── Press ───────────────────────────────
press = head("Press — VoxBox", "Press kit for VoxBox, the AI video and audio editor by Zaza Media Apps: facts, logo and screenshots.", "/press/", None)
press += f'''<div class="page-head"><div class="wrap"><span class="eyebrow">Press</span><h1>Press kit</h1><p class="lead">Everything you need to write about VoxBox. For interviews or questions, email {MAIL}.</p></div></div>
<section style="padding-top:10px"><div class="wrap">
  <div class="cards">
    <div class="card rv"><h3>The app</h3><p>VoxBox: AI Video &amp; Audio Editor — AI video, songs, voices and sound effects, smart audio tools (remove vocals, noise, captions) and two full editors in one app.</p></div>
    <div class="card rv"><h3>Platforms</h3><p>iPhone and iPad (App Store), Android (Google Play). {len(LANGS)} languages.</p></div>
    <div class="card rv"><h3>Company</h3><p>Zaza Media Apps<br>Yerevan, Armenia<br>{MAIL}</p></div>
    <div class="card rv"><h3>Links</h3><p><a href="{PLAY}">Google Play</a><br><a href="{IOS}">App Store</a><br><a href="/media/icon-256.png">App icon (PNG)</a><br><a href="/app-ads.txt">app-ads.txt</a></p></div>
  </div>
  <div class="group-title rv"><h2>Screenshots</h2><span>Real app screens</span></div>
  <div class="tools-grid" style="grid-template-columns:repeat(auto-fill,minmax(180px,1fr))">
    {"".join(f'<a class="rv" href="/media/screens/{s}.webp">{phone(s, a)}</a>' for s, a in [("home","Home"),("create_video","Create with AI"),("mixer","Audio Mixer"),("video_editor","Video Editor"),("remove_vocals","Audio separator"),("captions","Auto captions")])}
  </div>
</div></section>
'''
press += FOOT

PAGES = {"index.html": home, "tools/index.html": tools, "models/index.html": models, "faq/index.html": faq, "support/index.html": support, "press/index.html": press}
for p, s in PAGES.items():
    full = os.path.join(ROOT, p)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as f:
        f.write(s)
    print("wrote", p, len(s))
