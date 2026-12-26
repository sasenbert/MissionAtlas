# MissionAtlas

Follow Artemis II aboard Orion from launch to splashdown in a WebGL 2 browser.

```sh
bun install
bun run dev
```

Open [localhost:5173](http://localhost:5173). Run `bun run build` for a static copy in `dist/`.

- **Mission** jumps to a flight phase. Drag to orbit and scroll to zoom.
- **Cabin** opens the 3D crew module. Drag to look, use **WASD** to move and **Q/E** to float down or up. Press **1**, **2** or **3** to change the corresponding display. Click a bottom tab to select a page or the screen to cycle pages. **V** switches between windows 3 and 2. **C** resets your position.
- **Flight data** shows plots, navigation, simulated systems and burns. Choose **Ground** to hold the last sample during radio blackouts. **Onboard** continues through both gaps.
- **Free camera** flies where you look. Use **WASD**, **Q/E** for down and up, **Shift** to boost and the wheel to set speed. **Shift + wheel** changes the field of view. Double-click to capture the mouse and press **Esc** to release it.
- **Earth** streams terrain and imagery. Pick a location and use **WASD** to walk.

The replay uses NASA and JPL flight data. NASA SPICE drives Orion and its solar wings where coverage exists. Flight data marks gaps. Ascent, deployment and cabin geometry are estimates. Entry follows a NASA prediction.

[Sources and licenses](mission/artemis/2/SOURCES.md) cover NASA and USGS material, Mapzen terrain, EOX Sentinel-2 cloudless (CC BY 4.0), Solar System Scope (CC BY 4.0), Poly Haven and ambientCG (CC0), Three.js (MIT), Draco and Basis Universal (Apache 2.0).

## Missions

Each mission lives in `mission/<program>/<flight>/`. Keep the story in `index.html`, the simulator in `simulator/index.html` and write the chapters in `story.json`. The menu discovers `mission.json` files automatically. Keep the entry page, source, public assets and credits together. Run local preparation scripts from the mission directory.

## Publish

Push to `main`, then run `bun run deploy` with the GitHub CLI signed in. Only a manual dispatch builds the [live simulator](https://sasenbert.github.io/MissionAtlas/). Check progress in [Actions](https://github.com/sasenbert/MissionAtlas/actions/workflows/pages.yml).

Smooth scrolling uses [Lenis](https://github.com/darkroomengineering/lenis) (MIT).

## Solar System

Open `/solar-system/` for the Sun, eight planets and Moon. Live follows the device clock in UTC. [Astronomy Engine](https://github.com/cosinekitty/astronomy) ([MIT](public/solar/astronomy-license.txt)) calculates positions and rotation locally. The clock supports 1900–2100. Orbit lines sample one revolution around the selected date. Dots and labels stay visible when the real disks are too small. The lighting is illustrative.

[Planetary data](https://ssd.jpl.nasa.gov/planets/phys_par.html) from JPL. Planet, Moon, Sun and ring textures by [Solar System Scope](https://www.solarsystemscope.com/textures/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The renderer layers clouds and night lights over Earth. [Solar-Wanderer](https://github.com/hyqzz/Solar-Wanderer) by hyqzz (MIT) served as a design reference.

A check against [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) at JD 2461131.5 TDB (April 1, 2026) found angular differences of 0.50″ for Earth and up to 15.07″ for Neptune across the eight heliocentric planet directions. This single check does not bound errors at other dates. Horizons settings were Sun center, geometric vectors, J2000 ecliptic, AU and days.

[Bricolage Grotesque and Familjen Grotesk](public/fonts/OFL.txt) are bundled under the SIL Open Font License 1.1.

Interface icons by [Lucide](https://lucide.dev/) ([license](public/lucide-license.txt)).
