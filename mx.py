"""The VoxBox Audio Mixer for the web: the app's mixer screen, ported (see mx/*.js).
studio.py plugs this module in: body() is the page's tool markup, SCRIPTS load in order, CSS is its stylesheet."""

SCRIPTS = ["mx/core.js", "mx/timeline.js", "mx/ui.js", "mx/store.js"]
CSS = "mx/mx.css"


def sv(name):
    return f'<i class="sv" style="--i:url(/mx/icons/{name}.svg)"></i>'


def rb(a, icon, label):
    return f'<button class="mx-rb" data-a="{a}" aria-label="{label}" title="{label}">{sv(icon)}</button>'


def body():
    top = ('<div class="mx-top">' + rb("home", "ic_home", "Home") + rb("undo", "ic_undo", "Undo") + rb("redo", "ic_redo", "Redo")
           + '<span class="grow g1"></span>' + rb("metro", "ic_metronome", "Metronome") + rb("settings", "ic_settings", "Settings")
           + f'<button class="mx-exp" data-a="export">{sv("ic_export")}Export</button>'
           + '<span class="brk"></span><span class="grow g2"></span>'
           + '<button class="mx-add" data-a="add"><i class="mi">add</i>Audio</button></div>')
    stage = ('<div class="mx-stage"><canvas class="mx-cv" aria-label="Timeline"></canvas>'
             '<div class="mx-quick"></div>'
             '<div class="mx-zoom"><button data-a="zout" aria-label="Zoom out" title="Zoom out"><i class="mi">remove</i></button><button data-a="zin" aria-label="Zoom in" title="Zoom in"><i class="mi">add</i></button><button data-a="zfit" title="Fit the whole mix">Fit</button></div>'
             '<div class="mx-demo"><div class="dh"><i class="mi">queue_music</i>New here? Try an example<button data-a="demo-x" aria-label="Close"><i class="mi">close</i></button></div>'
             '<p>A ready-made song with vocals, drums, bass and the other instruments on separate tracks. Play it, move parts, mute tracks.</p>'
             '<button class="mx-prim" data-a="demo" data-demo>Open example project</button></div>'
             '<div class="mx-fabs"><b class="mx-time">00:00 / 00:00</b><div class="mx-pill"><i></i>Recording <span data-rectime></span></div>'
             '<button class="mx-fab rec" data-a="rec" aria-label="Record" title="Record"><i class="mi">mic</i></button>'
             '<button class="mx-fab play" data-a="play" aria-label="Play" title="Play"><i class="mi">play_arrow</i></button></div></div>')
    return ('<div id="mixer" class="mx empty fresh">' + top + stage +
            '<div class="mx-tools"><div class="row"></div><button class="chev" data-a="chev" aria-label="More tools"><i class="mi">chevron_right</i></button></div>'
            '<div class="mx-sheet"></div><div class="mx-shade"></div><div class="mx-set"></div><div class="mx-export"></div>'
            '<div class="mx-dlgs"></div><div class="mx-busy"><div><i></i><span></span></div></div><div class="mx-toast"><i class="mi">warning</i><span></span></div>'
            '<input type="file" accept="audio/*,video/*" multiple hidden></div>')
