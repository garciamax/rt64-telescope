// Low-precision ephemerides — good to a few arc-minutes for planets, ~0.3° for the Moon.
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const norm360 = (x: number) => ((x % 360) + 360) % 360;

export const SITE = { name: 'Goldstone DSCC, California', lat: 35.4259, lon: -116.889 };

export const julian = (ms: number) => ms / 86400000 + 2440587.5;

export function lst(jd: number, lonDeg = SITE.lon) {
  return norm360(280.46061837 + 360.98564736629 * (jd - 2451545) + lonDeg);
}

export interface Equ {
  ra: number; // deg
  dec: number; // deg
  distAU?: number;
}

export function horizontal(e: Equ, lstDeg: number, latDeg = SITE.lat) {
  const H = (lstDeg - e.ra) * D2R;
  const d = e.dec * D2R;
  const p = latDeg * D2R;
  const sinAlt = Math.sin(d) * Math.sin(p) + Math.cos(d) * Math.cos(p) * Math.cos(H);
  const el = Math.asin(sinAlt) * R2D;
  const y = -Math.cos(d) * Math.sin(H);
  const x = Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.sin(p) * Math.cos(H);
  return { az: norm360(Math.atan2(y, x) * R2D), el };
}

const obliquity = (jd: number) => 23.439291 - 0.0130042 * ((jd - 2451545) / 36525);

function eclToEqu(lam: number, beta: number, jd: number): Equ {
  const e = obliquity(jd) * D2R;
  const l = lam * D2R;
  const b = beta * D2R;
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l)) * R2D;
  const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l)) * R2D;
  return { ra: norm360(ra), dec };
}

export function sun(jd: number): Equ {
  const n = jd - 2451545;
  const L = 280.46 + 0.9856474 * n;
  const g = (357.528 + 0.9856003 * n) * D2R;
  const lam = L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g);
  return { ...eclToEqu(norm360(lam), 0, jd), distAU: 1.00014 - 0.01671 * Math.cos(g) };
}

export function moon(jd: number): Equ {
  const d = jd - 2451545;
  const L = 218.316 + 13.176396 * d;
  const Mm = (134.963 + 13.064993 * d) * D2R;
  const Ms = (357.529 + 0.98560028 * d) * D2R;
  const F = (93.272 + 13.22935 * d) * D2R;
  const D = (297.85 + 12.190749 * d) * D2R;
  const lam = L + 6.289 * Math.sin(Mm) + 1.274 * Math.sin(2 * D - Mm) + 0.658 * Math.sin(2 * D) + 0.214 * Math.sin(2 * Mm) - 0.186 * Math.sin(Ms) - 0.114 * Math.sin(2 * F);
  const beta = 5.128 * Math.sin(F) + 0.281 * Math.sin(Mm + F) + 0.278 * Math.sin(Mm - F);
  return { ...eclToEqu(norm360(lam), beta, jd), distAU: 0.00257 };
}

// JPL approximate Keplerian elements (1800–2050): a, e, I, L, ϖ, Ω and per-century rates.
const EL: Record<string, number[][]> = {
  earth: [
    [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
    [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  ],
  venus: [
    [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  ],
  mars: [
    [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  ],
  jupiter: [
    [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  ],
  saturn: [
    [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  ],
};

function helio(name: string, jd: number) {
  const T = (jd - 2451545) / 36525;
  const [e0, r] = EL[name];
  const [a, e, I, L, w, O] = e0.map((v, i) => v + r[i] * T);
  const M = norm360(L - w) * D2R;
  const om = (w - O) * D2R;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cO = Math.cos(O * D2R);
  const sO = Math.sin(O * D2R);
  const cI = Math.cos(I * D2R);
  const sI = Math.sin(I * D2R);
  const co = Math.cos(om);
  const so = Math.sin(om);
  return [
    (co * cO - so * sO * cI) * xp + (-so * cO - co * sO * cI) * yp,
    (co * sO + so * cO * cI) * xp + (-so * sO + co * cO * cI) * yp,
    so * sI * xp + co * sI * yp,
  ];
}

export function planet(name: string, jd: number): Equ {
  const p = helio(name, jd);
  const ea = helio('earth', jd);
  const x = p[0] - ea[0];
  const y = p[1] - ea[1];
  const z = p[2] - ea[2];
  const dist = Math.hypot(x, y, z);
  const lam = Math.atan2(y, x) * R2D;
  const beta = Math.atan2(z, Math.hypot(x, y)) * R2D;
  return { ...eclToEqu(norm360(lam), beta, jd), distAU: dist };
}

/** Rotation from equatorial (x→RA 0h, z→north pole) to scene coords (x=east, y=up, z=south). */
export function equatorialToWorld(lstDeg: number, latDeg = SITE.lat) {
  const L = lstDeg * D2R;
  const p = latDeg * D2R;
  const cL = Math.cos(L);
  const sL = Math.sin(L);
  const cp = Math.cos(p);
  const sp = Math.sin(p);
  // h = Rz(-L)·e ; world = A·h  with A rows: east=hy, up=cp·hx+sp·hz, z=-north=sp·hx-cp·hz
  // Rz(-L): hx = cL·ex + sL·ey ; hy = -sL·ex + cL·ey ; hz = ez
  return [
    [-sL, cL, 0],
    [cp * cL, cp * sL, sp],
    [sp * cL, sp * sL, -cp],
  ];
}

export const AU_LIGHT_SECONDS = 499.004784;
