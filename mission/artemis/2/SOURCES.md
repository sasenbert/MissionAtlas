## Flight data and fidelity

| Portion | Data used |
| --- | --- |
| Liftoff through early Earth orbit | Launch time and stage events follow JPL's mission record and NASA’s launch-day updates. Position is a reconstruction from the published ascent milestones, the LC-39B coordinates and the transition to the first Horizons state. The early orbit uses approximate two-body propagation and published orbit constraints. |
| April 2 01:58 UTC through April 10 23:53:13 UTC | JPL Horizons target −1024, sourced from concatenated NASA/JSC navigation solutions. Positions and velocities are Earth-centered ICRF, sampled every two minutes and at one-second spacing at the end. Three.js uses a right-handed, Y-up coordinate conversion, Hermite interpolation and a floating origin. |
| Entry to splashdown | NASA/JSC’s April 10 post-RTC3 entry prediction. The archive labels the native states M50 and gives distances in feet, velocities in feet per second, and seconds since the start of 2026. The importer converts them to J2000 and SI units in the renderer. The brief seam after the final Horizons sample is interpolated. Chute markers are aligned to the recorded NASA deployment heights in that prediction. |
| Moon and Sun | Earth-centered JPL Horizons DE441 ephemerides. The globe uses a WGS84 ellipsoid and Earth rotation with an approximate precession correction. Lunar pole and prime meridian follow the time-dependent RotationAxis model from [Astronomy Engine](https://github.com/cosinekitty/astronomy) (MIT). The lunar shader approximates surface scattering and Earthshine separately from the eclipse state of Orion. |

The replay represents the mission sequence and trajectory at real spatial scale. Rocket and capsule STL meshes come from NASA and were converted into meter-scaled GLBs with project materials. The boosters, three fairing panels and abort tower follow short ballistic paths. The core, upper stage and service module use estimated relative motion after separation. Atmospheric effects, deployment motion and the walkable cabin are approximations. The detailed service module and launcher use NASA meshes. The 3D cabin uses estimated window and seat positions. Its three display units show replay telemetry on custom pages. The landing site shown is the NASA prediction. NASA reports that the actual splashdown was 2.9 miles from the target.

### Primary sources

- [NASA Artemis II mission](https://www.nasa.gov/mission/artemis-ii/) and [mission reference guide](https://www.nasa.gov/wp-content/uploads/2026/01/a2-reference-guide-012825.pdf)
- [NASA launch day updates](https://www.nasa.gov/blogs/missions/2026/04/01/live-artemis-ii-launch-day-updates/), [TLI report](https://www.nasa.gov/blogs/missions/2026/04/02/artemis-ii-flight-day-2-orion-completes-tli-burn-crew-begins-journey-to-the-moon/) and [reentry updates](https://www.nasa.gov/blogs/missions/2026/04/10/artemis-ii-flight-day-10-re-entry-live-updates/)
- [NASA flight ephemeris archive](https://www.nasa.gov/missions/artemis/artemis-2/track-nasas-artemis-ii-mission-in-real-time/), [NASA SVS trajectory visualization](https://science.nasa.gov/svs/artemis-ii-mission-trajectory/), [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/)
- [NASA SLS Block 1 model](https://science.nasa.gov/3d-resources/space-launch-system-sls-block-1/) and [NASA Orion capsule model](https://science.nasa.gov/3d-resources/orion-capsule/)
- [NASA Orion crew systems](https://www.nasa.gov/reference/crew-systems/), [Mobile Launcher 1](https://www.nasa.gov/humans-in-space/exploration-ground-systems/mobile-launcher/) and [postflight assessment](https://www.nasa.gov/missions/nasa-on-track-for-future-missions-with-initial-artemis-ii-assessments/)
- [NASA Blue Marble April composite](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography/), [NASA LRO CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/) and [USGS National Map aerial imagery](https://www.usgs.gov/faqs/what-are-base-map-services-or-urls-used-national-map). The Kennedy and Florida imagery bounds are in `src/scene/earthGlobe.ts`.
- [Sentinel-2 cloudless 2016 by EOX IT Services GmbH](https://cloudless.eox.at/) contains modified Copernicus Sentinel data (2016), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) provide elevation for streamed terrain. The explorer uses satellite imagery and height fields. Modeled launch structures are specific to LC-39B.

## Project layout

- `src/mission/` holds mission time, coordinate frames, source provenance and ephemeris interpolation.
- `src/scene/` holds WebGL rendering, camera controls, launch terrain, flight hardware and cabin.
- `src/ui/` holds the playback controls, telemetry and chapter navigation.
- `public/` holds browser-ready mission states, meshes and textures.
- `scripts/fetch-source.ps1` downloads the NASA/JPL data and model sources into a temporary directory, then runs the Bun importers to regenerate the bundled ephemeris and GLBs. Existing runtime assets work without running this script.


## Assets and licenses

- [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) cover NASA imagery and models. Most NASA material is public domain in the US. Marks and third-party material have separate restrictions. This is an independent replay.
- [NASA Eyes](https://eyes.nasa.gov/) supplied the detailed Artemis II Orion exterior. [NASA Mobile Launcher](https://science.nasa.gov/3d-resources/mobile-launcher/) supplied the launch structure. The renderer adjusts placement and animates parts. NASA/JSC [jsc2022e044971](https://images.nasa.gov/details/jsc2022e044971) shows the medium-fidelity Orion mockup at Johnson Space Center in 2016. This image served as a visual reference only. See also the [NASA reference guide, p. 89](https://www.nasa.gov/wp-content/uploads/2026/01/a2-reference-guide-012825.pdf#page=89) for the display arrangement.
- Earth uses the April composite above, [Blue Marble clouds](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) by Reto Stöckli, NASA GSFC, and [Black Marble](https://blackmarble.gsfc.nasa.gov/) VIIRS nighttime imagery. The high-resolution Earth cloud map comes from [Solar System Scope](https://www.solarsystemscope.com/textures/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The shader uses it for opacity and shadows. Cloud motion is illustrative. The Moon uses NASA/GSFC/Arizona State University LROC color and LOLA heights, including derived normals. The sky uses [NASA/Goddard Scientific Visualization Studio, Deep Star Maps](https://svs.gsfc.nasa.gov/3895/). Maps were resampled or converted to WebP.
- [Poly Haven Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02) and [Grass Path 2](https://polyhaven.com/a/grass_path_2) supply launch site surface maps under [CC0](https://polyhaven.com/license).
- [USGS](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits) public-domain imagery and [Mapzen elevation source credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) apply where used. Terrain sources vary by location. EOX attribution and CC BY 4.0 link appear above.
- Runtime code uses [Three.js and addons, MIT](public/decoders/three-LICENSE.txt), [Google Draco, Apache 2.0](public/decoders/draco/LICENSE) and [Basis Universal, Apache 2.0](public/decoders/basis/LICENSE). Development tools include [Vite, MIT](https://github.com/vitejs/vite/blob/main/LICENSE), [TypeScript, Apache 2.0](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt), and [Three.js types, MIT](https://github.com/DefinitelyTyped/DefinitelyTyped/blob/master/LICENSE).

### Hardware and cabin materials

The local files in `public/textures/materials/` include 1K color, OpenGL normal and roughness maps from [ambientCG, CC0 1.0](https://docs.ambientcg.com/license/). The renderer uses color variation over the paint and projects the patterns onto unwrapped surfaces. Material choices approximate the appearance of the hardware.

| Source | Use |
| --- | --- |
| [Metal009](https://ambientcg.com/view?id=Metal009) | Brushed alloy, launcher, rocket and spacecraft fittings |
| [MetalPlates006](https://ambientcg.com/view?id=MetalPlates006) | Cabin deck |
| [Fabric030](https://ambientcg.com/view?id=Fabric030) | Seats, lining and parachutes |
| [Fabric004](https://ambientcg.com/view?id=Fabric004) | Harnesses and woven window surrounds |
| [Rubber004](https://ambientcg.com/view?id=Rubber004) | Hoses, seals and grips |
| [Plastic001](https://ambientcg.com/view?id=Plastic001) | Console housing and switches |
| [Foam001](https://ambientcg.com/view?id=Foam001) | Tank insulation |

### Staging and pointing

NASA’s [postflight paper](https://ntrs.nasa.gov/citations/20260004347) places booster separation at 2:07 and core engine cutoff at 8:01. The [launch log](https://www.nasa.gov/blogs/missions/2026/04/01/live-artemis-ii-launch-day-updates/) supplies the abort tower (3:13) and core separation (8:14) times. The fairing lead of three seconds, separation speeds and spin rates are estimates. The GLB is divided at the adapter and protective cover rings. Each wing folds in [three sections](https://www.esa.int/ga/articles/about-us/directorates/human-and-robotic-exploration/moon/artemis/european-service-module-power). Hinge locations and timing are approximate.

[NASA confirmed a roughly 70-minute proximity exercise](https://www.nasa.gov/blogs/missions/2026/04/01/artemis-ii-flight-update-proximity-operations-complete-perigee-raise-burn-up-next/). The backflip, retreat and two approaches use [NASA's planned demonstration](https://www.nasa.gov/humans-in-space/key-test-drive-of-orion-on-nasas-artemis-ii-to-aid-future-missions/) as a guide. Distances in the renderer are centre-to-centre. The stage motions are estimates. Orion follows reconstructed NASA pointing when available.

### Windows, communications and instruments

- The [NASA preliminary lunar science report](https://assets.science.nasa.gov/content/dam/science/missions/artemis/artemis-ii-prelimsci-report-/Artemis%20II_Preliminary%20Science%20Report.pdf) describes the two observing periods, cabin camera 2 through window 3, imaging through window 2, and thermal recovery. The simulation interpolates the pointing schedule in section 3.2. It estimates the eye positions and cabin lighting.
- The [NASA/JPL trajectory](https://ssd.jpl.nasa.gov/horizons/) for target −1024 and lunar ephemeris give a minimum altitude of about 6,545 km at 23:00:46 UTC on April 6. The line from Orion to Earth's centre intersects the lunar sphere from 22:41:44 to 23:21:36 UTC at one-second sampling. These geometric contacts can differ from individual radio stations and visual Earthset. Solar eclipse markers use the solar centre. The visible fraction uses apparent disc overlap.
- [NASA's entry updates](https://www.nasa.gov/blogs/missions/2026/04/10/artemis-ii-flight-day-10-re-entry-live-updates/) describe about six minutes without contact. The model starts the interruption 45 seconds after entry. Ground holds the last sample and shows gaps. It does not simulate DSN scheduling, network routing or packet latency. Light time is the distance to Earth's centre divided by the speed of light.
- The three configurable units follow the commander's left, shared middle and pilot's right positions in the [Orion reference guide](https://www.nasa.gov/wp-content/uploads/2026/01/a2-reference-guide-012825.pdf#page=89). Page designs, LEDs and power source logic are illustrative. No cabin pressure, temperature or battery logs are bundled. Displayed values are replay samples and derived quantities. Entry load approximates specific force from a one-second velocity difference minus Earth gravity, divided by standard gravity.
- Burn labels, durations and velocity changes follow the JPL Horizons −1024 mission notes. NASA's [post-burn TLI update](https://www.nasa.gov/blogs/missions/2026/04/02/artemis-ii-flight-day-2-orion-completes-tli-burn-crew-begins-journey-to-the-moon/) supplies the 350-second duration. The trajectory already incorporates maneuvers. The replay does not add their impulse a second time.

## Reconstructed orientation

Credit NASA/JPL NAIF, [Artemis II SPICE archive](https://naif.jpl.nasa.gov/pub/naif/pds/pds4/artemis2/artemis2_spice/spice_kernels/). The five binary tracks are derived numerical data. No NASA software or original kernels are bundled. [NASA usage guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) apply to NASA media.

Run `uv run --with spiceypy python scripts/flight_frames.py <directory>` with the six files named in the script from the archive's ck, fk, sclk and lsk folders. SpiceyPy (MIT) and NumPy (BSD-3-Clause) are offline build tools. The spacecraft track samples the reconstructed BET v0 kernel every three seconds, the four wing frames every ten seconds. Redundant samples are removed. Scene quaternions use XYZW order. Shortest-arc interpolation cannot recover turns during missing coverage. Sixty-second transitions connect the track ends to estimated pointing. Window offsets measure the angle between the Moon's center and the two frame normals, not visibility through the estimated cabin. The PFD uses a local vertical reference. Its layout, procedures, alerts and controls are illustrative.

The [Artemis II press kit](https://www.nasa.gov/artemis-ii-press-kit/) describes the parachute sequence. The [flight day 10 report](https://www.nasa.gov/blogs/missions/2026/04/10/artemis-ii-flight-day-10-re-entry-live-updates/) gives 23,400 and 5,400 feet for drogue and main deployment. Cover and pilot lead times are visual estimates.

## Mission story

The NASA photographs are served locally at 1,440 pixels wide. Credits and original captions are linked below each photo. See [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/).

- [Launch exposure](https://www.nasa.gov/image-detail/artemis-ii-launch-15/) by NASA/Keegan Barber.
- [Earthset](https://www.nasa.gov/image-detail/art002e009288/) by NASA, photographed through Orion’s window.
- [Christina Koch aboard USS John P. Murtha](https://www.nasa.gov/image-detail/artemis-ii-recovery-61/) by NASA/Bill Ingalls. [Recovery timeline](https://www.nasa.gov/gallery/artemis-ii-splashdown-and-recovery/).
- The orbit and cover images are simulator screenshots. Run `bun range.mjs` here after updating the Horizons vectors. The chart samples geocentric distance every 30 minutes from the first available state to atmospheric entry. The marker selects the highest sampled value, not the exact record time.

The upper stage path and its release time are estimates. The first spacecraft CK sample already shows a pitch maneuver. The replay starts separation at T+03:21:30 to allow clearance before the reconstructed turn and joins the CK track at T+03:23:10. Range is center to center. The pre-Horizons orbit interpolates across the modeled apogee burn to avoid an instantaneous velocity change.

- [Launch rehearsal, September 2023](https://www.nasa.gov/es/la-nasa-anuncia-la-cobertura-de-la-mision-lunar-artemis-ii/) by NASA/Kim Shiflett. [Crew biographies](https://www.nasa.gov/artemis-ii-press-kit/).
- [Glover and Wiseman at the controls](https://www.nasa.gov/blogs/missions/2026/04/01/artemis-ii-flight-update-proximity-operations-complete-perigee-raise-burn-up-next/), NASA, converted to WebP.
- The menu uses a 2560 × 1280 WebP derived from the NASA/Goddard star map credited above.

The interactive menu preview uses a smaller copy of the NASA Orion Artemis II model with WebP textures and the existing LRO Moon map. The original model is used for the detailed replay.
