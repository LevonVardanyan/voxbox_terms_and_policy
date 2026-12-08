"""The VoxBox video editor on the web (/online/video-editor/): a port of the app's editor screen.
studio.py plugs this in: body() is the page part, SCRIPTS are loaded in order after lab.js and video.js."""
import sys

CSS = "ve/ve.css"
SCRIPTS = ["ve/core.js", "ve/media.js", "ve/fx.js", "ve/timeline.js", "ve/preview.js", "ve/ui.js", "ve/panels.js", "ve/audio.js", "ve/stt_langs.js", "xfer.js", "ve/ai.js", "ve/captions.js", "ve/aitools.js", "ve/export.js", "ve/store.js"]

# Material Symbols the editor uses (build.py's ICON_NAMES carries them too; here they are loaded with the FILL axis,
# because the app draws its toolbar icons filled).
ICONS = {"close", "tune", "fullscreen", "fullscreen_exit", "photo_camera", "grid_on", "undo", "redo", "grid_view", "content_cut", "music_note", "title", "aspect_ratio",
         "layers", "wallpaper", "stacks", "swap_horiz", "arrow_back", "speed", "volume_up", "volume_off", "delete", "auto_awesome", "sync_alt", "link_off", "crop", "transform",
         "animation", "opacity", "gradient", "find_replace", "content_copy", "ac_unit", "shuffle", "blur_linear", "edit", "add", "flip", "rotate_90_degrees_cw", "restart_alt",
         "fit_screen", "block", "palette", "blur_on", "audiotrack", "phone_android", "mic", "remove", "content_paste", "image", "movie", "play_circle", "chevron_left",
         "chevron_right", "text_fields", "border_color", "filter_none", "format_color_fill", "format_align_left", "format_align_center", "format_align_right", "download",
         "exposure", "contrast", "water_drop", "device_thermostat", "change_history", "vignette", "wb_sunny", "tonality", "colorize", "brightness_high", "brightness_low",
         "add_photo_alternate", "open_in_full",
         "settings", "color_lens", "filter_center_focus", "cloud_off", "grain", "bookmarks", "shapes", "rectangle", "diamond", "pentagon", "hexagon", "star", "favorite", "chat_bubble", "horizontal_rule", "arrow_upward", "arrow_downward", "arrow_forward", "zoom_in", "zoom_out", "rotate_right", "rotate_left", "unfold_more", "unfold_less", "circle", "touch_app",
         "hearing", "equalizer", "record_voice_over", "graphic_eq", "check_circle", "play_arrow", "pause", "add_circle", "speaker", "waves", "timer", "vibration", "track_changes", "surround_sound",
         "apartment", "bathtub", "church", "meeting_room", "park", "garage", "chair", "wc", "person", "cruelty_free", "smart_toy", "child_care", "landscape", "phone_callback", "radio", "stadium", "local_bar", "face",
         "nights_stay", "dangerous", "air", "settings_remote", "bubble_chart", "pest_control", "rocket_launch", "link", "dashboard_customize", "check", "file_download", "more_horiz", "swap_vert", "rounded_corner",
         "closed_caption", "stop_circle", "search", "noise_aware", "voice_over_off", "call_split", "keyboard_arrow_down", "volume_up", "auto_fix_high", "library_music", "mic_off", "hourglass_top", "info",
         "language", "expand_more", "cloud_download", "cloud_sync", "flip_to_front", "flip_to_back", "visibility", "visibility_off", "lock", "lock_open", "close_fullscreen", "keyboard"}


def _site_icons():
    for n in ("__main__", "build"):
        m = sys.modules.get(n)
        if m is not None and hasattr(m, "ICON_NAMES"):
            return set(m.ICON_NAMES)
    return set()


def _ci(attr, icon, label, svg=None):
    inner = svg or f'<i class="ms">{icon}</i>'
    return f'<button class="ve-ci" data-a="{attr}" aria-label="{label}" title="{label}">{inner}</button>'


RESIZE = ('<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'
          '<path d="M4 9.5h14M4 12.5h14M8 6l3-3 3 3M8 16l3 3 3-3"/></svg>')
CURVE = ('<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 18C9 18 11 4 19 4"/>'
         '<circle cx="3" cy="18" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="4" r="1.6" fill="currentColor" stroke="none"/></svg>')
DIAMOND = ('<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path class="d" d="M11 3l6.4 8-6.4 8-6.4-8z"/></svg>')
PLAY = ('<svg class="p1" viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>'
        '<svg class="p2" viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>')


def body():
    names = ",".join(sorted(ICONS | _site_icons()))
    font = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0'
            f'&icon_names={names}&display=swap">')
    return (font + '<div id="ved" class="vex" data-state="picker">'
            '<div class="ve-picker"><label class="ve-drop"><i class="ms">add_photo_alternate</i><b>Add videos or photos</b>'
            '<span class="s">Choose files or drop them here. They stay on your device.</span>'
            '<input type="file" accept="video/*,image/*" multiple hidden data-files></label>'
            '<button class="ve-demo" data-p="demo"><i class="ms">play_circle</i><span><b>Try with demo clips</b><em>Three sample clips, nothing to upload</em></span></button><span data-note></span></div>'
            '<div class="ve-ed">'
            '<div class="ve-top"><button class="ve-x" data-a="close" aria-label="Close"><i class="ms">close</i></button>'
            + _ci("undo", "undo", "Undo").replace('class="ve-ci"', 'class="ve-ci desk-only"') + _ci("redo", "redo", "Redo").replace('class="ve-ci"', 'class="ve-ci desk-only"')
            + '<span class="grow"></span>'
            + _ci("keys", "keyboard", "Keyboard shortcuts").replace('class="ve-ci"', 'class="ve-ci desk-only"')
            + _ci("focus", "open_in_full", "Focus mode").replace('class="ve-ci"', 'class="ve-ci desk-only"')
            + '<button class="ve-set desk-only" data-a="ratio" aria-label="Ratio"><i class="ms">aspect_ratio</i><b data-ratio>Original</b></button>'
            '<a class="ve-cred" href="/account/" title="Your credits" aria-label="Your credits" hidden><img src="/icons/credit.svg" alt=""><b>0</b></a>'
            '<button class="ve-set" data-a="settings" aria-label="Export settings"><i class="ms">tune</i><b data-res>720P</b></button>'
            '<button class="ve-export" data-a="export">Export</button></div>'
            '<div class="ve-prev"><canvas></canvas><div class="ve-giz"><div class="ve-gbox" hidden>'
            '<button data-g="del" aria-label="Delete"><i class="ms">close</i></button><button data-g="edit" aria-label="Edit"><i class="ms">edit</i></button>'
            '<button data-g="dup" aria-label="Duplicate"><i class="ms">content_copy</i></button><button data-g="scale" aria-label="Resize"><i class="ms">open_in_full</i></button>'
            '<button data-g="size" class="c1" aria-label="Resize"></button><button data-g="size" class="c2" aria-label="Resize"></button><button data-g="size" class="c3" aria-label="Resize"></button>'
            '<button data-g="rot" aria-label="Rotate"><i class="ms">rotate_right</i></button>'
            '</div><div class="ve-clipframe" hidden></div><div class="ve-guides"></div></div></div>'
            '<div class="ve-ctl">' + _ci("full", "fullscreen", "Fullscreen") + _ci("resize", "", "Resize", RESIZE) + _ci("frame", "photo_camera", "Save frame")
            + _ci("guides", "grid_on", "Guidelines") + '<span class="grow"></span>'
            f'<button class="ve-play" data-a="play" aria-label="Play">{PLAY}</button>'
            + _ci("interp", "", "Interpolation", CURVE) + _ci("kf", "", "Keyframe", DIAMOND) + _ci("undo", "undo", "Undo") + _ci("redo", "redo", "Redo") + '</div>'
            '<div class="ve-div desk-only" role="separator" aria-orientation="horizontal" aria-label="Drag to resize the timeline" title="Drag to resize · double-click to reset"></div>'
            '<div class="ve-tl"><canvas></canvas><b class="ve-time">00:00 / 00:00</b><div class="ve-zoom desk-only"><button data-a="zout" aria-label="Zoom out" title="Zoom out"><i class="ms">remove</i></button><button data-a="zin" aria-label="Zoom in" title="Zoom in"><i class="ms">add</i></button><button data-a="zfit" aria-label="Fit" title="Fit"><i class="ms">fit_screen</i></button></div></div>'
            '<div class="ve-insp desk-only"></div>'
            '<div class="ve-idiv desk-only" role="separator" aria-orientation="vertical" aria-label="Drag to resize the side panel"></div>'
            '<div class="ve-bar"></div>'
            '<div class="ve-panel" hidden></div><div class="ve-quick" hidden></div><div class="ve-sheetwrap" hidden></div>'
            '<div class="ve-toast" role="status"></div></div>'
            '<div class="ve-screen" hidden></div><div class="ve-dialog" hidden></div>'
            '</div>')
