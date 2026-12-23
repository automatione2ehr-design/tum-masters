# [Games](https://www.arpitkarwasara.in/)

### Play counts

`plays.js` counts plays with the free [Abacus](https://abacus.jasoncameron.dev)
service and sorts the home page by them. Each game page loads it. Shadow Boxer
is counted from its home page card, because its camera page may only contact
this site. Counts only change on the live domain.

## [Mumbai Majnu](https://www.arpitkarwasara.in/mumbaimajnu/)

PC-only WebGL 2 free roam with one Ultra profile, up to a 4K drawing buffer, 4096px shadows and 1280px reflections. Use WASD, F to enter or leave a car, M for the map and Esc for controls. Gamepads are supported.

Serve the repository root with `python3 -m http.server 8000` and open http://localhost:8000/mumbaimajnu/. Babylon.js, its glTF loader and Havok load from CDNs. Models, sound and textures are in `mumbaimajnu/babylon/`. See CREDITS.txt there for sources.

## [Apex Rush](https://www.arpitkarwasara.in/racecar/)

Endless PC checkpoint racer. Serve the repository root and open /racecar/.
Requires WebGL 2 and WebAssembly. Babylon.js, Havok, Draco and the car models
are served locally. The track shares Poly Haven maps with Mumbai Majnu.
See racecar/credits.txt for asset attribution and vendor licences.

Use W / S to accelerate or brake, A / D to steer, Shift for nitro and C
to switch cameras. Arrow keys also work. Esc pauses, F toggles fullscreen
and M toggles sound. Draft within 25 metres of a rival to recharge nitro.
Clean passes add 0.65 seconds. Every kilometre adds time, with smaller
bonuses at later gates. The personal best is stored in the browser.

### Everest reel

`/everestclimb/render/` renders a 30 second vertical reel from the game on
your own GPU and saves it as a 1080 × 1920 MP4. Use Chrome or Edge on Windows
or Mac. Add `?frames=6` for a quick check of all ten scenes.

### Avalanche reel

`/everestclimb/avalanche/` renders a 40 second reel, 1440 × 2560, that
reconstructs the survival of the Nepali guide Hillary Dawa Sherpa in May and
June 2026. `shots.js` holds the twelve shots, each a function of time alone,
`actor.js` poses the climber and `snow.js` draws the powder. Add `?at=1.9,31`
to draw single moments, or `?scale=.3&skip=3&scenes=0,8` for a quick check.

### Hike reel

`/everestclimb/hike/` is a 30 second joke in the same engine: "me before a
hike" and "me after a hike". `hike/shots.js` holds the dance and the carry.

### Everest climber

`everestclimb/climber.bin` is built by `everestclimb/tools/climber.py` from the
CC0 MakeHuman base mesh (needs numpy, scipy, trimesh and embreex, plus the
`data/mpfb2` folder of the `anny` Python package). `body.js` poses it and
`tests/body.cjs` checks planted boots, ice axe placements and limb reach.
`tests/roam.cjs` walks out to both edges of every stage.

## [Everest Ski](https://www.arpitkarwasara.in/everestski/)

Endless skiing from the summit. Serve the repository root and open /everestski/.
A / D carve and spin, W / S tuck, brake and flip, Space jumps, J K L I grab, C
changes the camera. Gamepads and touch work too.

/everestski/render/ renders a 1440 × 2560 reel frame by frame on your own GPU, so
it never drops frames. Use Chrome or Edge on Windows or Mac. A voice reads the hook:
`render/voice.js` runs Kokoro in the page, or you can record your own. Sound is always
saved as AAC by `render/sound.js`.

Open /everestski/?reel&hook=YOUR+TEXT to play in a 9:16 frame and save a
1080 × 1920 clip with sound. R starts and stops a recording, H hides the text
and the autopilot can ride for you.

`course.js` generates the mountain from a seed and `ride.js` holds the physics.
`node everestski/tests/ride.mjs` rides 30 seeds on autopilot. `?offline` exposes
`window.ski` for stepping frame by frame.

## [Shadow Boxer](https://www.arpitkarwasara.in/shadowboxer/)

Webcam boxing. Serve the repository root and open /shadowboxer/. The camera
needs https or localhost. Stand back until your head, shoulders and fists are
in frame, then hold your guard to move through the menus without a mouse.

Straights, hooks and uppercuts are read from your arms. Lean to slip, bend your
knees to duck and keep both fists at your chin to block. Slip a punch and hit
back for extra damage. Without a camera, use F / J, D / K and R / U to punch,
the arrow keys to slip or duck and Space to block.

Body tracking runs on the player's device in `pose-worker.js`. The page's
content security policy only allows files from this site, so it has no
analytics tag. Punch rules and their thresholds are in `punch.js`.
