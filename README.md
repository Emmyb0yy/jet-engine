# Jet engine

A CFM56-7B turbofan, the engine on every Boeing 737 NG, drawn and run entirely from code. It opens on the wing at full power, slows down until you can follow the blades, then cuts the engine open: suck, squeeze, bang, blow. Take it apart, put it back, spool it up and down yourself.

No 3D models, no textures, no image files, no sound files. The shapes, the motion, the drawing and the sound come from the code in this folder, with three.js vendored for WebGL.

**Live:** https://emmyb0yy.github.io/jet-engine/

Demo videos: [landscape](media/jet-x-landscape-1920x1080.mp4) and [portrait](media/jet-ig-portrait-1080x1920.mp4).

## Run it

```
python3 serve.py
```

Then open http://localhost:8000. Any static server works; the page only needs http because it uses ES modules. Nothing to install.

## What you can do

- **Film** (F) plays the tour from the wing and back. Touch anything and the tour hands the controls to you.
- **Chapters** (arrow keys): Wing, 01 Suck, 02 Squeeze, 03 Bang, 04 Blow, Thrust.
- **Speed**: real speed, 1/20, 1/200 or 1/2000. The engine keeps its real spool speeds; only the picture slows.
- **Throttle**: drag from idle to takeoff and watch both spools follow with their real lag.
- **Cutaway** (C), **Take apart** (A), **Labels** (L), **Sound**. Space pauses. Drag to orbit, scroll to zoom.

The sound is made live from the spool speeds: the fan's blade-pass tone (24 blades times the fan's turns per second), the buzz-saw tones that appear once the fan tips pass the speed of sound, the core's whine and the roar. It plays at real speed even when the picture is slowed.

## Published facts and modelled values

**Published** (CFM56-7B; Wikipedia's CFM56 article, which cites CFM International and the EASA type certificate data sheet):

| Quantity | Value |
| --- | --- |
| Fan | 61 in (1.55 m), 24 wide-chord blades |
| Stages | fan + 3 booster stages, 9 high-pressure compressor stages, single annular combustor, 1 high-pressure turbine stage, 4 low-pressure turbine stages |
| N1 (fan, low-pressure spool) at 100% | 5,175 rpm |
| N2 (core, high-pressure spool) at 100% | 14,460 rpm |
| Bypass ratio | 5.1 to 5.5 |
| Overall pressure ratio | up to 32.8 |
| Thrust | 19,500 to 27,300 lbf, by rating |
| CFM56 engines delivered | 32,645 by June 2018 |
| Aircraft | Boeing 737-600/-700/-800/-900 (737 NG), two engines |

The fan tip speed on the Suck chapter (420 m/s) is worked out from the published diameter and N1: pi x 1.55 m x 5,175 / 60.

**Modelled** (shaped to behave like a real engine, not taken from a data sheet): idle speeds (21% N1, 59% N2), spool lag, exhaust gas temperature, the thrust curve between idle and full power, how fast the air dots move, and the drawing counts of compressor, stator and turbine blades. Readouts that come from a model carry a star on the page.

## Files

- `js/sim.js` engine numbers: spool speeds, lag, slow motion, modelled readouts
- `js/engine.js` the engine's parts, cutaway, gas dots and exploded view
- `js/plane.js` the 737-sized aircraft for the opening and closing shots
- `js/director.js` chapters, camera moves and the film
- `js/overlay.js` the drawing sheet: speed chip, rpm, chapter card, balloons, controls, title block
- `js/audio.js` the engine sound, live in the page and offline for the videos
- `test/sim-check.mjs` checks the numbers: `node test/sim-check.mjs`
- `tools/render-video.mjs` renders the demo videos frame by frame (needs ffmpeg, xvfb and the dev packages in package.json)

## Credits

The look follows **Inkworks** by exploraX (github.com/Moh4696/inkworks-skill), an open-source kit for ink-outlined 3D explainers, MIT licensed; its licence is in `INKWORKS-LICENSE`. three.js is MIT licensed (`vendor/three-LICENSE`). Fonts are Instrument Serif and IBM Plex, under the SIL Open Font License (`fonts/`).
