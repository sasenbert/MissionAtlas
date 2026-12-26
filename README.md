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

Each mission lives in `mission/<program>/<flight>/`. Add a story page in `story/index.html` and write the chapters in `story.json`. The menu discovers `mission.json` files automatically. Keep the entry page, source, public assets and credits together. Run local preparation scripts from the mission directory.

## Publish

Push to `main`, then run `bun run deploy` with the GitHub CLI signed in. Only a manual dispatch builds the [live simulator](https://sasenbert.github.io/MissionAtlas/). Check progress in [Actions](https://github.com/sasenbert/MissionAtlas/actions/workflows/pages.yml).

Smooth scrolling uses [Lenis](https://github.com/darkroomengineering/lenis) (MIT).
