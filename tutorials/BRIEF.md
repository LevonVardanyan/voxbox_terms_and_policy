# Tutorial quality pass — brief for one area

You are improving the tutorials of the VoxBox website for ONE area (named in your task). Goal: a person who has never
used the app can follow every tutorial without thinking. Edit ONLY your area's JSON file in `tutorials/data/`. Do not
touch other files, git, or the app. Do not run the app.

## Sources
- Your JSON: `~/Programming/WebProjects/voxbox_terms_and_policy/tutorials/data/<area>.json` (existing tutorials, mostly accurate).
- Real app screenshots: `~/Programming/AndroidProjects/multitrack_audio_mixer/test/new_look/goldens/*.png` (750x1624). `ls` it.
  Skip size-test variants (`_ts13`, `_ts130`, `_small`, `landscape`, `small280/320`).
- Plain-language guide: `~/Programming/AndroidProjects/multitrack_audio_mixer/docs/USER_GUIDE.md` (the "new look" sections win over older ones).

## What "high quality" means here
1. **One action per step.** A step = one thing the user does (tap, type, drag, choose). If a step explains three
   controls, split it or cut it. Reference/tour steps ("this is the top bar") are allowed only in a tutorial whose
   purpose is a tour, max one such tutorial per area.
2. **A clear flow.** Step 1 says where to start (e.g. "On Home, tap Audio Mixer"). Each next step starts from the
   screen the previous step ended on. The last step ends with the result in the user's hands (saved, exported, in Library).
   No jumps: if a screen in between has no screenshot, say it in the text of the neighbouring step.
3. **Simple words.** Title: an instruction, 2–5 words, starts with a verb ("Tap + Audio", "Choose 4 parts").
   Text: 1–2 short sentences, max 160 characters, says what to do and what happens. Use the exact names written on
   the screen. No jargon without a 3-word explanation. No marketing words.
4. **Markers.** Usually ONE marker per step, on the thing to tap (max 2, only when the step is "choose A or B").
   `x`,`y` are the centre of the control as fractions of the screenshot (0..1). `label` = the name on the button.
5. **Only good screenshots.** Do not use a screenshot that shows an error, an empty list ("No results", "No media
   found", "Couldn't load"), placeholder blocks instead of text, or plain colour blocks instead of pictures. A black
   empty video preview is acceptable only if the step's marker is below it.
6. **True.** Every statement must be visible on the screenshot or stated in the guide. Never quote a credit price or
   balance (the numbers on screenshots are test values); say "the price in credits shows on the button".
7. **Order.** Put tutorials in the order a beginner should learn them (first use first).
8. **Coverage.** Keep every existing tutorial that can meet these rules; fix or drop the ones that cannot. Add a
   tutorial for an uncovered tool only if good screenshots exist for a full flow.

## JSON shape (add the new fields)
```json
{"area": "...", "intro": "1–2 sentences",
 "tutorials": [{
   "slug": "add-audio", "title": "Add audio to a mix",
   "summary": "one sentence, what this is for",
   "goal": "You will … (what the user ends up with)",
   "needs": "free" | "pro" | "credits",
   "needs_note": "optional: e.g. 'Free to try. Pro is needed to export.'",
   "result": "one sentence: what you have when you finish and where to find it",
   "steps": [{"screen": "file.png", "title": "Tap + Audio", "text": "…", "markers": [{"n": 1, "x": 0.557, "y": 0.143, "label": "+ Audio"}]}]
 }]}
```
Keep existing `slug`s where the tutorial stays (links exist). 3–7 steps per tutorial.

## You MUST check your markers on rendered sheets
From the website repo run:
`cd ~/Programming/WebProjects/voxbox_terms_and_policy && python3 /private/tmp/claude-501/-Users-lyovon/96319d63-62f5-46ad-b35a-045b238ccff2/scratchpad/sheet.py <area>`
It prints PNG paths (8 steps per sheet, markers drawn). **Read every sheet** and fix any marker that is not exactly on
its control, then render again until all are right. Also validate the JSON parses.

## Final message
Only: number of tutorials and steps, what you dropped or added and why, and anything still unsure.
