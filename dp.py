"""The VoxBox Drum Pad for the web: the app's Drum Pad screen (new look), ported (see dp/dp.js).
studio.py plugs this module in: body() is the page's tool markup, SCRIPTS load in order, CSS is its stylesheet."""

SCRIPTS = ["dp/dp.js"]
CSS = "dp/dp.css"


def mi(name, cls=""):
    return f'<i class="mi {cls}" aria-hidden="true">{name}</i>'


def ctl(key, icon, label, cls=""):
    return (f'<button class="dp-c" data-c="{key}"><span class="dp-cc">{mi(icon, cls)}'
            f'<img class="dp-star" src="/dp/icons/ic_star.svg" alt="" hidden></span><span class="dp-cl">{label}</span></button>')


def body():
    top = ('<div class="dp-top"><button class="dp-home" data-a="home" aria-label="Home" title="Home"><img src="/dp/icons/ic_home.svg" alt=""><span>Home</span></button>'
           '<b>Drum Pad</b><span class="dp-saved" aria-live="polite"></span><span class="grow"></span>'
           '<button class="dp-quiet" data-a="take" hidden>Last recording</button>'
           '<button class="dp-quiet" data-a="example">Open example</button></div>')
    ctls = ('<div class="dp-ctl">' + ctl("grid", "grid_on", "Beat grid", "o") + ctl("rec", "fiber_manual_record", "Record")
            + ctl("add", "add", "Add pad") + ctl("remove", "remove", "Remove pad") + ctl("stop", "stop_circle", "Stop All", "o") + '</div>')
    beat = ('<div class="dp-beat" hidden><div class="dp-card">'
            '<div class="dp-bh"><i class="dp-dot"></i><b data-ptitle></b>'
            '<button class="dp-clear" data-a="clear">Clear steps</button>'
            '<button class="dp-round g" data-a="seq" aria-label="Play">' + mi("play_arrow") + '</button></div>'
            '<div class="dp-bpm"><span>BPM</span><div class="dp-bpms" role="listbox" aria-label="BPM"></div></div>'
            '<div class="dp-gridw"><div class="dp-grid" aria-label="Steps"></div></div></div></div>')
    # desktop only: what the inspector column shows while nothing is open in it
    idle = ('<div class="dp-idle"><b>Drum Pad</b>'
            '<p>' + mi("touch_app", "o") + '<span>Click a pad to play it. Right-click a pad, or hold it, to change its sound and color.</span></p>'
            '<p>' + mi("keyboard", "o") + '<span>Keys 1 to 0 and Q to P play the pads. Space plays and stops the beat grid. Press ? for all shortcuts.</span></p>'
            '<p>' + mi("add_circle", "o") + '<span>Drop an audio file on a pad to put it on that pad.</span></p>'
            '<p>' + mi("fiber_manual_record") + '<span>Record keeps what you play, to save as one sound file.</span></p></div>')
    # phone: the beat grid sits in the column, the panel and the chooser lie over the screen; desktop: all dock in this column
    side = '<div class="dp-side">' + beat + idle + '<div class="dp-panel" hidden></div><div class="dp-ch" hidden></div></div>'
    main = ('<div class="dp-main"><div class="dp-right"><p class="dp-hint">' + mi("add_circle", "o") + '<span>Tap a pad to add a sound</span></p>'
            '<div class="dp-pads"></div></div></div>')
    tail = ('<p class="dp-note" hidden><img src="/dp/icons/ic_star.svg" alt=""><span></span></p>'
            '<div class="dp-rec" hidden><i class="dp-reddot"></i><b data-rectime>00:00</b>'
            '<button class="dp-stopb" data-a="recstop">' + mi("stop") + 'Stop</button></div>')
    over = ('<div class="dp-dlgs"></div>'
            '<div class="dp-busy" hidden><div class="dp-bcard"><svg viewBox="0 0 36 36"><circle class="t" cx="18" cy="18" r="15"/><circle class="p" cx="18" cy="18" r="15"/></svg><span></span></div></div>'
            '<div class="dp-toast" hidden>' + mi("info") + '<span></span></div>'
            '<input type="file" accept="audio/*" hidden>')
    # the start screen: the projects kept in this browser (rows as in the app's Projects tab) above New project
    start = ('<div class="dp-start" hidden><div class="dp-sin"><b class="dp-st" data-yours>Your projects</b><div class="dp-plist"></div>'
             '<b class="dp-st">New project</b>'
             '<button class="dp-new" data-a="new"><span class="dp-newi">' + mi("add") + '</span><span class="dp-pinfo"><b>New drum kit</b><em>Empty pads to fill with your sounds</em></span></button>'
             '<p class="dp-keep">Projects are saved automatically and kept in this browser on this device.</p><p class="dp-snote" data-note></p></div></div>')
    return '<div id="drum" class="dpx">' + top + ctls + side + main + tail + start + over + '</div>'
