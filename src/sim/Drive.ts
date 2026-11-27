import { AZ_MAX, AZ_MIN, EL_MAX, EL_MIN } from '../model/dims';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** One servo axis: trapezoidal velocity profile with position loop. */
export class Axis {
  vel = 0;
  cmd: number;
  ff = 0;
  jogging = false;
  constructor(public pos: number, public min: number, public max: number, public maxRate: number, public maxAcc: number) {
    this.cmd = pos;
  }
  update(dt: number) {
    this.cmd = clamp(this.cmd, this.min, this.max);
    const e = this.cmd - this.pos;
    const brake = Math.sqrt(2 * this.maxAcc * Math.abs(e) * 0.85);
    let vd = Math.sign(e) * Math.min(this.maxRate, brake, 1.6 * Math.abs(e)) + this.ff;
    vd = clamp(vd, -this.maxRate, this.maxRate);
    this.vel += clamp(vd - this.vel, -this.maxAcc * dt, this.maxAcc * dt);
    this.pos += this.vel * dt;
    if (this.pos < this.min || this.pos > this.max) {
      this.pos = clamp(this.pos, this.min, this.max);
      this.vel = 0;
    }
  }
}

export const RATES = {
  fast: { az: [3, 1.5], el: [2, 1.2] },
  real: { az: [0.25, 0.2], el: [0.25, 0.2] },
} as const;

export class Drive {
  az = new Axis(180, AZ_MIN, AZ_MAX, 3, 1.5);
  el = new Axis(90, EL_MIN, EL_MAX, 2, 1.2);
  setRates(mode: keyof typeof RATES) {
    const r = RATES[mode];
    [this.az.maxRate, this.az.maxAcc] = r.az;
    [this.el.maxRate, this.el.maxAcc] = r.el;
  }
  update(dt: number) {
    this.az.update(dt);
    this.el.update(dt);
  }
  /** Choose the wrap-equivalent of a 0–360 azimuth closest to the current position, inside the cable wrap. */
  static unwrap(az360: number, current: number) {
    let best = az360;
    let bestD = Infinity;
    for (const k of [-360, 0, 360]) {
      const a = az360 + k;
      if (a < AZ_MIN || a > AZ_MAX) continue;
      const d = Math.abs(a - current);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    return best;
  }
}
