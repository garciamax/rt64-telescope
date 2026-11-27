# RT-64 · DSS-14 Deep Space Antenna

A real-time 3D model of Goldstone's 70 m "Mars" antenna, DSS-14. It was built in 1966 as the 64 m RT-64 and enlarged to 70 m in 1988. You drive the alt-azimuth mount, slew across the sky and lock onto spacecraft and radio sources.

```
npm install
npm run dev
```

## The model (1 unit = 1 m)
- **Reflector:** a 70 m paraboloid (f = 21.6 m) built from ~900 separately gapped panels in 17 rings.
- **Backup structure:** 48 radial ribs (24 primary, 24 secondary) with hoop trusses, cross-bracing, a perimeter girder and the central hub.
- **Elevation drive:** wedge, trunnions and two toothed bull-gear sectors with counterweights. The pinions on the alidade turn as the dish moves.
- **Quadripod and feeds:** lattice quadripod legs, the apex cage, a hyperboloidal subreflector and the three-cone (tricone) feed with service deck.
- **Alidade:** A-frame towers, elevation bearings, base girders, hydrostatic pads, four azimuth drives, the equipment room and cable wrap. It also has an elevator shaft with a moving cab, a switchback stair tower, platforms and railings.
- **Pedestal:** board-formed concrete with lit windows, the bearing runner ring, a 300-tooth azimuth bull gear, the entrance annex and floodlights.
- **Site:** Mojave terrain with mountains, Joshua trees, creosote, rocks, a fence, roads, the operations buildings and cars.
- **Sky:** a physical sky with the real Sun position for Goldstone, stars that rotate with sidereal time, the Moon with its correct phase, and aircraft warning lights.

## Controls
| | |
|---|---|
| WASD / arrows / on-screen pad | jog azimuth & elevation (Shift = fine) |
| Space / TRACK | autotrack the selected target |
| double-click sky | slew there |
| 1–5 | cameras: orbit, ground, rim, apex, boresight |
| B | show beam |

The drive limits match the real antenna: elevation 6–90° and a ±265° azimuth cable wrap. Drive rates are optional: a fast game mode, or the real 0.25°/s.

## Targets and positions
Target positions come from low-precision ephemerides for the Sun, Moon and planets. Spacecraft (Voyager 1/2, New Horizons, JWST, MRO, Juno) and radio sources (Cas A, Cyg A, Tau A, Sgr A\*) use approximate positions for 2026. The beam is a Gaussian of 0.8° by default; you can switch to the real X-band width of 0.032°.

URL params for sharing a view: `?time=2026-11-28T07:00Z&az=110&el=62&cam=apex&track=taua`.
