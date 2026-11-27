// All dimensions in metres. 1 scene unit = 1 m.
// Geometry follows the DSS-14 "Mars" antenna at Goldstone (built as the 64 m RT-64,
// enlarged to 70 m in 1988): alt-azimuth mount, Cassegrain optics, quadripod,
// tricone feed, hydrostatic azimuth bearing on a concrete pedestal.

export const DEG = Math.PI / 180;

export const R_DISH = 35; // 70 m aperture
export const F = 21.6; // focal length (f/D ≈ 0.31)
export const V0 = 9; // reflector vertex offset from elevation axis, along boresight
export const AXIS_H = 38; // elevation axis height above ground
export const R_HUB = 4.5;

// Reflector backup structure (proportions taken from a reference photo of the dish):
// an open lattice cone at ~45° from the rim down to a large ring drum that carries the
// elevation trunnions. The alidade towers stand outside the drum so it can swing freely.
export const DRUM_R = 14;
export const DRUM_H = 4.4;
export const TOWER_X = 15.2; // alidade tower centreline at deck level
export const BRG_X = 16.0; // elevation bearing centre
export const TRUNNION_X = 14.9;

export const PED_TOP = 12; // concrete pedestal height
export const DECK_Y = 14.6; // alidade deck level

/** Height of reflector surface (dish frame, boresight = +Y) at radius r. */
export const surfY = (r: number) => V0 + (r * r) / (4 * F);

export const EL_MIN = 6;
export const EL_MAX = 90;
// Cable wrap: ±265° around south (unwrapped azimuth range)
export const AZ_MIN = -85;
export const AZ_MAX = 445;

// Elevation bull gear (sector), in the dish frame's Y–Z plane.
export const GEAR_X = 7.2;
export const GEAR_RI = 11.6;
export const GEAR_RR = 13.0;
export const GEAR_RT = 13.4;
export const PINION_R = 0.85;
export const PINION_ANGLE = -160 * DEG; // atan2(z, y) of the mesh point in the alidade frame
