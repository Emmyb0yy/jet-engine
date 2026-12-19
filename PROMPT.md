# Build prompt: how a jet engine works

Build an interactive 3D web page that explains **a real jet engine, the CFM56-7B turbofan on the Boeing 737 NG**, as an engineering drawing that moves. It opens on the aircraft's wing at real speed, slows down until the blades can be followed, flies into the engine, cuts it open and walks through suck, squeeze, bang and blow, then takes the engine apart and pulls back out to the whole aircraft. The reader can take over at any moment.

## Hard rules

- **Everything procedural.** No 3D models, no Blender, no textures, no image files, no audio files. Geometry, materials, drawings and sound are all generated in code.
- **three.js (WebGL)**, vendored locally, ES modules, no build step. It must run from a plain static server, fonts included (bundle OFL font files, load nothing from outside).
- **60 fps** on a recent laptop at 1440x900.
- One page that fits the window: landscape on desktop, a portrait arrangement on phones.
- **No em dashes** anywhere in the copy. Plain words, written for a curious 14 year old.

## The engine: facts

Use only these published CFM56-7B figures, exactly:

- fan 61 in (1.55 m) across, 24 wide-chord blades
- fan + 3 booster stages, 9 high-pressure compressor stages, a single annular combustor, 1 high-pressure turbine stage, 4 low-pressure turbine stages
- two shafts: the low-pressure turbine drives the fan and booster (N1, 5,175 rpm at 100%); the high-pressure turbine drives the compressor (N2, 14,460 rpm at 100%)
- bypass ratio 5.1 to 5.5; overall pressure ratio up to 32.8; thrust 19,500 to 27,300 lbf by rating
- two engines on every 737 NG; 32,645 CFM56 engines delivered by June 2018

Work out the fan tip speed from the diameter and N1 (about 420 m/s, faster than sound) and say so. Everything else (idle speeds, spool lag, EGT, the thrust curve) is a model: label those readouts "modelled".

## The look (Inkworks)

Follow exploraX's open-source Inkworks style (credit it, MIT):

- white drafting paper `#f8f9fb` with a faint blue grid every 20 px and a stronger line every 100 px, an ink border with zone numbers
- parts are three.js `MeshToonMaterial` in light greys (steel `#c3ccd8`, alloy `#eef1f5`, valve `#dde3ec`, ceramic `#ffffff`, copper `#d39a63`), a 3-step toon ramp, ink feature edges (30 degree threshold) and a constant-pixel inverted-hull silhouette. No shadows, no environment maps, no post effects. Nothing darker than `#8f98a7`.
- four phase hues with one meaning each everywhere: blue `#2f7de1` suck (cold air), ochre `#d98e04` squeeze (compressed air), red `#e5482f` bang (burning), grey `#7b8494` blow (exhaust). Heat is shown by tinting a part's colour toward red, never by glow.
- type: Instrument Serif for headlines (one red italic phrase), IBM Plex Mono for every number and caption, IBM Plex Sans Condensed for labels and controls
- numbered drafting balloons with leader lines, laid out every frame in two columns either side of the model

## The model

Axis along X, air flowing from -X to +X, 1 unit = 1 m. Build each part with lathes and lofted blades:

- nacelle with a rounded inlet lip, fan case, bypass duct with outlet guide vanes, core cowl and a splitter lip between bypass and core
- spinner with a painted red spiral; 24 twisted wide-chord fan blades
- booster (3 rotor rows + stators) on the fan's drum, a gooseneck duct down into the 9-row HP compressor on its drum, stator rows between
- annular combustor liner with fuel nozzles coming through the case, a translucent flame and flame dots
- 1 HP turbine row behind nozzle guide vanes, 4 LP turbine rows, core nozzle and exhaust plug
- the LP shaft running inside the copper HP shaft, both with red timing marks
- a gas path table (inner and outer radius against x) that the parts and the gas dots both use

Gas dots move along that path coloured by phase: blue at the fan, shading to ochre through the compressor (slow them there so they bunch up: the squeeze), red in the combustor, red to grey through the turbines and out of the nozzle. Bypass dots stay blue and flow around the core. Show dots only inside the cutaway wedge, and place them from one flow counter so pause and slow motion stay exact.

**Cutaway:** two world clip planes with `clipIntersection` remove the quadrant facing the camera from the casings only; animate the planes in so the cut opens. Fill the two cut faces with a light red section tint and hatch lines. Rotors stay whole.

**Take apart:** six modules (fan and booster, HP compressor, combustor, HP turbine, LP turbine, exhaust) slide apart along the axis with the casings off, then slide back.

**At real speed** the rotors turn hundreds of degrees per frame: fade the blades as the shown speed climbs so the strobing never reads as backward motion.

**The aircraft:** a simple 737-800-sized airliner (39.5 m long, 3.76 m fuselage, 25 degree swept low wing with dihedral and winglets, tailplane, fin, a second engine) built from lathes and extruded shapes. It fades out as the camera closes in on the engine.

## One driver

The engine sim holds throttle, N1 and N2 (real spool speeds with lag), two spool angles and the flow counter. Slow motion divides only the picture: the spools keep their real speeds and the readouts stay true. Everything on screen comes from that state, so pause, slow motion and the film are exact.

## Chapters and the film

Each chapter sets the camera (target, azimuth, elevation, distance), the slow-motion factor, the cut, which balloons show, and the words. The card at top left types its headline in, with a mono caps line under it and phase chips (Suck, Squeeze, Bang, Blow) when it is one of the four.

1. **Wing** (real speed): "How does a *jet engine* work?" The throttle goes from idle to takeoff and the rpm climbs.
2. **Too fast to *see***: the picture slows to 1/200 while the camera dives into the inlet.
3. **01 Suck**: "24 blades, *61 inches* across"; tips at 420 m/s, faster than sound. Balloons: spinner, fan blade, fan case, bypass duct.
4. **02 Squeeze**: "Twelve rows of *squeeze*"; 3 booster + 9 high pressure stages, up to 32.8 times the pressure.
5. **03 Bang**: "Fuel meets *fire*"; one ring of flame, burning the whole flight.
6. **04 Blow**: "Two shafts, *two speeds*"; the drums go see-through so both shafts show.
7. **Thrust**: "Most of the air goes *around*"; 5.1 to 5.5 parts bypass for every 1 through the core.
8. **Apart**: "Six modules, *two shafts*".
9. **Out to the aircraft** at real speed: "*32,645* built by 2018".

The film plays on load and hands over the moment the reader touches anything.

## Around the model

- top left: a speed chip, "REAL SPEED" with a red dot or "SHOWN AT 1/200 SPEED" with a blue one
- top right: the fan rpm as shown, big, over a segmented bar that turns red at the top; under it N1, N2, EGT and thrust, with modelled values starred
- bottom strip: play and pause, Film, the chapter buttons, speed buttons (Real, 1/20, 1/200, 1/2000), a throttle slider from idle to takeoff, and toggles for Cutaway, Take apart, Labels and Sound
- a title block along the bottom: FIG, TITLE, DRAG to orbit, SCALE, DWG NO
- drag to orbit, scroll to zoom; Space pauses, arrow keys move between chapters

Draw the whole overlay on a 2D canvas with one painter that returns its hit boxes, so a frame-by-frame video renderer in Node (headless-gl plus a 2D canvas) can draw the exact same page with a scripted pointer.

## Sound

Synthesise it from the spool speeds with Web Audio, at real speed even when the picture is slowed: the fan's blade-pass tone (24 x N1 per second), buzz-saw tones at shaft orders once the tips pass 340 m/s, the compressor's high whine from N2, and low-passed noise for the roar that grows with thrust. Off until the reader turns it on.
