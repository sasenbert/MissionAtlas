export const LAUNCH_UTC = Date.parse('2026-04-01T22:35:12Z');
export const met = (utc: string) => (Date.parse(utc) - LAUNCH_UTC) / 1000;

export const BOOSTER_SEP = 127;
export const TOWER_SEP = 193;
export const FAIRING_SEP = TOWER_SEP - 3;
export const PROX_DURATION = 70 * 60;
export const CORE_CUTOFF = 481;
export const CORE_SEP = 494;
export const ARRAY_DEPLOY = 1200;
export const PERIGEE_RAISE = 2990;
export const APOGEE_RAISE = 6477;
export const ICPS_SEP = 12090; // Estimated before the observed turnaround, not a measured release time.
export const TLI = met('2026-04-02T23:49:00Z');
// Geometric contacts sampled to the nearest replay second, not station logs.
export const OBSERVE = met('2026-04-06T18:10:00Z');
export const LOS = met('2026-04-06T22:41:44Z');
export const FLYBY = met('2026-04-06T23:00:46Z');
export const AOS = met('2026-04-06T23:21:36Z');
export const THERMAL = met('2026-04-06T23:35:00Z');
export const ECLIPSE = met('2026-04-07T00:33:36Z');
export const SUNRISE = met('2026-04-07T01:29:58Z');
export const SERVICE_SEP = met('2026-04-10T23:33:00Z');
export const ENTRY = met('2026-04-10T23:53:31Z');
export const PLASMA = ENTRY + 45;
export const CONTACT = PLASMA + 360;
export const DROGUES = met('2026-04-11T00:03:25Z');
export const COVER = DROGUES - 12; // Estimated lead times for extraction
export const MAINS = met('2026-04-11T00:04:46Z');
export const PILOTS = MAINS - 2.5;
export const SPLASHDOWN = met('2026-04-11T00:07:08.841Z');

// Durations and delta-v from JPL Horizons -1024, with NASA's post-burn
// duration for TLI. Times published to the minute are nominal.
export const burns = [
  { start:TLI, name:'Translunar injection', seconds:350, dv:388 },
  { start:met('2026-04-06T03:03:17Z'), name:'OTC-3', seconds:18, dv:3 },
  { start:met('2026-04-08T00:03:00Z'), name:'RTC-1', seconds:15, dv:.49 },
  { start:met('2026-04-10T02:53:00Z'), name:'RTC-2', seconds:9, dv:1.62 },
  { start:met('2026-04-10T18:53:00Z'), name:'RTC-3', seconds:8, dv:1.28 },
  { start:met('2026-04-10T23:36:00Z'), name:'Crew module raise', seconds:19, dv:3 },
];
export const events = [
  { time: 0, name: 'Liftoff from Florida', detail: 'SLS Block 1 leaves Launch Complex 39B.', chapter: 'Launch' },
  { time: 72, name: 'Max Q', detail: 'The rocket reaches peak aerodynamic pressure.' },
  { time: BOOSTER_SEP, name: 'Booster separation', detail: 'Both solid rocket boosters separate from the core.' },
  { time: FAIRING_SEP, name: 'Fairing release', detail: 'Three panels peel away from the service module.' },
  { time: TOWER_SEP, name: 'Abort tower jettison', detail: 'The launch abort system leaves the spacecraft.' },
  { time: CORE_CUTOFF, name: 'Core engine cutoff', detail: 'The four RS-25 engines shut down before the core stage is released.' },
  { time: CORE_SEP, name: 'Core stage separation', detail: 'Orion and the ICPS continue into their first Earth orbit.' },
  { time: ARRAY_DEPLOY, name: 'Solar array deployment', detail: 'Orion unfolds its four solar wings.', chapter: 'Earth orbit' },
  { time: PERIGEE_RAISE, name: 'First perigee raise', detail: 'The upper stage raises the orbit’s lowest point.' },
  { time: APOGEE_RAISE, name: 'High Earth orbit', detail: 'The ICPS raises the orbit’s highest point.' },
  { time: ICPS_SEP, name: 'Orion separates from ICPS', detail: 'The upper stage drifts clear before Orion turns to face it. Separation time estimated.', chapter: 'Proximity operations' },
  { time: ICPS_SEP+45, name:'Turnaround', detail:'Orion turns its nose toward the spent rocket stage.' },
  { time: ICPS_SEP+270, name:'Station keeping', detail:'The crew checks the hand controls before moving closer.' },
  { time: ICPS_SEP+480, name:'First approach', detail:'The pilots steer toward a target on the top of the stage.' },
  { time: ICPS_SEP+1350, name:'First hold', detail:'Orion holds its distance. There is no docking on this flight.' },
  { time: ICPS_SEP+1580, name:'Backing away', detail:'Orion makes room for the upper stage to turn sideways.' },
  { time: ICPS_SEP+2140, name:'Target rotation', detail:'The stage turns to present its side to the crew.' },
  { time: ICPS_SEP+2490, name:'Second approach', detail:'The pilots close in again, this time facing the side of the stage.' },
  { time: ICPS_SEP+3340, name:'Second hold', detail:'The crew checks whether they can maintain the gap.' },
  { time: ICPS_SEP+3600, name:'Final retreat', detail:'Orion moves away for the last time.' },
  { time: ICPS_SEP + PROX_DURATION, name: 'Departure', detail: 'Orion backs away from the upper stage.' },
  { time: met('2026-04-02T11:30:00Z'), name: 'Second perigee raise', detail: 'Orion refines its high Earth orbit.' },
  { time: TLI, name: 'Translunar injection', detail: 'The service module sends Orion toward the Moon.', chapter: 'Lunar transfer' },
  { time: met('2026-04-03T00:10:00Z'), name:'Earth shadow', detail:'Earth passes between Orion and the Sun.' },
  { time: met('2026-04-03T01:17:00Z'), name:'Earth shadow exit', detail:'Sunlight reaches the solar arrays again.' },
  { time: burns[1].start, name: 'Outbound correction', detail: 'OTC-3 changes velocity by about 3 m/s over 18 seconds.' },
  { time: met('2026-04-06T05:38:44Z'), name:'Lunar approach', detail:'Orion crosses the 62,800 km lunar distance marker.' },
  { time: OBSERVE, name: 'Lunar observations', detail: 'The crew observes the Moon through the forward windows.', chapter: 'Lunar science' },
  { time: LOS, name: 'Loss of signal', detail: 'The Moon blocks Earth. Onboard instruments continue recording.', chapter: 'Lunar blackout' },
  { time: FLYBY, name: 'Closest approach', detail: 'Orion passes behind the Moon about 6,545 km above the surface.', chapter: 'Lunar flyby' },
  { time: met('2026-04-06T23:04:45Z'), name: 'Maximum distance from Earth', detail: 'The crew sets a new human distance record.' },
  { time: AOS, name: 'Signal restored', detail: 'The direct path to Earth clears the lunar limb.', chapter: 'Earthrise' },
  { time: THERMAL, name: 'Thermal recovery', detail: 'Orion turns its tail toward the Sun.' },
  { time: ECLIPSE, name: 'Solar eclipse', detail: 'The Moon passes in front of the Sun as seen from Orion.', chapter: 'Solar eclipse' },
  { time: SUNRISE, name: 'Sunrise', detail: 'Sunlight returns to the solar wings.' },
  { time: met('2026-04-07T16:23:00Z'), name: 'Return to Earth', detail: 'Orion leaves the Moon’s vicinity on its free-return trajectory.', chapter: 'Earth return' },
  ...burns.slice(2,5).map(b=>({time:b.start,name:'Return correction '+b.name,detail:b.seconds+' seconds of thrust · Δv '+b.dv+' m/s.',chapter:undefined})),
  { time: SERVICE_SEP, name: 'Service module separation', detail: 'The crew module continues with its heat shield exposed.' },
  { time: burns[5].start, name:'Crew module raise', detail:'The capsule adjusts its path ahead of atmospheric entry.' },
  { time: ENTRY, name: 'Atmospheric entry', detail: 'Orion reaches the upper atmosphere.', chapter: 'Reentry' },
  { time: PLASMA, name: 'Entry blackout', detail: 'Ionized gas disrupts the radio link. Timing estimated.', chapter: 'Entry blackout' },
  { time: CONTACT, name: 'Entry contact restored', detail: 'The simulated link resumes after six minutes.' },
  { time: COVER, name: 'Forward bay cover', detail: 'Three parachutes pull the cover away. Timing estimated.' },
  { time: DROGUES, name: 'Drogue parachutes', detail: 'Two small parachutes stabilize and slow Orion.' },
  { time: PILOTS, name: 'Pilot parachutes', detail: 'Three pilot chutes extract the mains. Timing estimated.' },
  { time: MAINS, name: 'Main parachutes', detail: 'Three main parachutes carry Orion toward the Pacific.' },
  { time: SPLASHDOWN, name: 'Pacific splashdown', detail: 'Integrity touches down in the Pacific off California.', chapter: 'Splashdown' },
];
