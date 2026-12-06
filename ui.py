"""Shared picture cards (.cards > .tc): an image or icon on top, then a name and one line.
Used by the Tools, Free tools and Tutorials pages so they read as a gallery, not a list."""
import html

def card(href, title, text, media, tags="", cid="", num="", below=False):
    """media: inner HTML of the picture area; tags: badges (on the picture, or under the text when
    below=True, for pictures that are app screens and should stay clear); num: small number chip."""
    n = f'<span class="tn">{num}</span>' if num != "" else ""
    i = f' id="{cid}"' if cid else ""
    on = "" if below or not tags else f'<span class="tags">{tags}</span>'
    under = f'<span class="tgs">{tags}</span>' if below and tags else ""
    return (f'<a class="tc"{i} href="{href}"><span class="im">{media}{n}{on}</span>'
            f'<span class="bd"><b>{html.escape(title)}</b><span class="tx">{html.escape(text)}</span>{under}</span></a>')

def icon_media(icon_html):
    return f'<span class="ic">{icon_html}</span>'

def shot_media(src, y=50, alt=""):
    return f'<img class="shot" src="{src}" alt="{html.escape(alt)}" loading="lazy" style="object-position:50% {y:.0f}%">'

def cards(items, cls=""):
    return f'<div class="tcards{(" " + cls) if cls else ""}">' + "".join(items) + '</div>'

def window_media(src, W, H, x, y, alt=""):
    """A 4:3 window onto a tall app screenshot, placed so the ring (x, y as fractions) is in view."""
    win = W * 0.75
    if H <= win: return shot_media(src, y * 100, alt)
    off = max(0, min(H - win, y * H - win / 2))
    return (f'<img class="winimg" src="{src}" alt="{html.escape(alt)}" loading="lazy" style="top:{-off / win * 100:.2f}%">'
            f'<span class="mk still" style="left:{x * 100:.1f}%;top:{(y * H - off) / win * 100:.1f}%"><i></i></span>')


def tool_media(slug, fallback):
    """Picture for an online tool's tile: its cover in media/web, else the icon."""
    import os
    here = os.path.dirname(os.path.abspath(__file__))
    for ext, pos in (("webp", "50% 50%"), ("jpg", "0 0")):
        if os.path.exists(os.path.join(here, "media", "web", f"{slug}.{ext}")):
            return f'<img class="shot" src="/media/web/{slug}.{ext}" alt="" loading="lazy" style="object-position:{pos}">'
    return icon_media(fallback)
