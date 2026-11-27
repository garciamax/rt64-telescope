import { type Equ, moon, planet, sun } from './astro';

export type Kind = 'spacecraft' | 'planet' | 'radio' | 'calibration';

export interface Target {
  id: string;
  name: string;
  kind: Kind;
  band: string;
  /** downlink bit-rate (bps) for spacecraft, Jy for radio sources */
  rate: number;
  info: string;
  equ: (jd: number) => Equ;
  // runtime
  az: number;
  el: number;
  dist?: number;
}

const fixed = (raH: number, dec: number, distAU?: number) => () => ({ ra: raH * 15, dec, distAU });

function t(p: Omit<Target, 'az' | 'el'>): Target {
  return { ...p, az: 0, el: 0 };
}

// Spacecraft positions are approximate for late 2026.
export const TARGETS: Target[] = [
  t({ id: 'vgr1', name: 'Voyager 1', kind: 'spacecraft', band: 'X 8.4 GHz', rate: 160, info: 'Interstellar space, ~170 AU. Only the 70 m dishes can still close the link.', equ: fixed(17.24, 12.0, 170) }),
  t({ id: 'vgr2', name: 'Voyager 2', kind: 'spacecraft', band: 'X 8.4 GHz', rate: 160, info: 'Far southern sky (Dec −60°). Never rises at Goldstone — tracked by Canberra’s DSS-43.', equ: fixed(20.15, -59.6, 143) }),
  t({ id: 'nh', name: 'New Horizons', kind: 'spacecraft', band: 'X 8.4 GHz', rate: 2000, info: 'Kuiper Belt, ~63 AU, outbound through Sagittarius.', equ: fixed(19.93, -20.1, 63) }),
  t({ id: 'jwst', name: 'JWST (L2)', kind: 'spacecraft', band: 'Ka 25.9 GHz', rate: 28e6, info: 'Halo orbit at Sun–Earth L2, roughly opposite the Sun.', equ: (jd) => { const s = sun(jd); return { ra: (s.ra + 180) % 360, dec: -s.dec, distAU: 0.01 }; } }),
  t({ id: 'mro', name: 'MRO @ Mars', kind: 'spacecraft', band: 'X 8.4 GHz', rate: 2.2e6, info: 'Mars Reconnaissance Orbiter — DSS-14 is the “Mars” antenna.', equ: (jd) => planet('mars', jd) }),
  t({ id: 'juno', name: 'Juno @ Jupiter', kind: 'spacecraft', band: 'X 8.4 GHz', rate: 40000, info: 'Polar orbiter of Jupiter.', equ: (jd) => planet('jupiter', jd) }),
  t({ id: 'moon', name: 'Moon', kind: 'planet', band: '—', rate: 0, info: 'Lunar radar / calibration. Fills ~17 beamwidths at X-band.', equ: (jd) => moon(jd) }),
  t({ id: 'venus', name: 'Venus', kind: 'planet', band: 'X radar', rate: 0, info: 'Goldstone Solar System Radar target.', equ: (jd) => planet('venus', jd) }),
  t({ id: 'saturn', name: 'Saturn', kind: 'planet', band: '—', rate: 0, info: 'Thermal emission from the disk and rings.', equ: (jd) => planet('saturn', jd) }),
  t({ id: 'casa', name: 'Cassiopeia A', kind: 'radio', band: 'L–X', rate: 2700, info: 'Supernova remnant, brightest radio source beyond the Solar System.', equ: fixed(23.3911, 58.8) }),
  t({ id: 'cyga', name: 'Cygnus A', kind: 'radio', band: 'L–X', rate: 1600, info: 'Radio galaxy, 230 Mpc away.', equ: fixed(19.9912, 40.73) }),
  t({ id: 'taua', name: 'Taurus A (Crab)', kind: 'calibration', band: 'L–X', rate: 900, info: 'Crab Nebula pulsar wind nebula — classic pointing calibrator.', equ: fixed(5.5756, 22.01) }),
  t({ id: 'sgra', name: 'Sagittarius A*', kind: 'radio', band: 'X–Ka', rate: 300, info: 'Galactic Centre. Stays low over Goldstone.', equ: fixed(17.7611, -29.01) }),
];
