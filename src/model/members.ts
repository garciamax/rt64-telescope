import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();

const BOX = new THREE.BoxGeometry(1, 1, 1);
const TUBE = new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1, false);

/**
 * Accumulates thousands of structural members (box girders and round tubes)
 * and emits them as two InstancedMeshes — one draw call each.
 */
export class Members {
  private boxes: THREE.Matrix4[] = [];
  private tubes: THREE.Matrix4[] = [];
  constructor(private material: THREE.Material) {}

  get count() {
    return this.boxes.length + this.tubes.length;
  }

  beam(a: THREE.Vector3, b: THREE.Vector3, w: number, h = w) {
    this.push(this.boxes, a, b, w, h);
  }

  tube(a: THREE.Vector3, b: THREE.Vector3, d: number) {
    this.push(this.tubes, a, b, d, d);
  }

  private push(list: THREE.Matrix4[], a: THREE.Vector3, b: THREE.Vector3, w: number, h: number) {
    _d.subVectors(b, a);
    const len = _d.length();
    if (len < 1e-4) return;
    _q.setFromUnitVectors(UP, _d.multiplyScalar(1 / len));
    _p.addVectors(a, b).multiplyScalar(0.5);
    _s.set(w, len, h);
    list.push(new THREE.Matrix4().compose(_p, _q, _s));
  }

  /** Triangular lattice truss between a and b (e.g. quadripod legs). */
  truss(a: THREE.Vector3, b: THREE.Vector3, wa: number, wb: number, chord: number, lace: number, bay = 1.6, hint = new THREE.Vector3(0, 1, 0)) {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    d.normalize();
    let u = new THREE.Vector3().crossVectors(d, hint);
    if (u.lengthSq() < 1e-6) u = new THREE.Vector3().crossVectors(d, new THREE.Vector3(1, 0, 0));
    u.normalize();
    const v = new THREE.Vector3().crossVectors(d, u).normalize();
    const n = Math.max(1, Math.round(len / bay));
    const pts: THREE.Vector3[][] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const c = new THREE.Vector3().lerpVectors(a, b, t);
      const r = (wa + (wb - wa) * t) / Math.sqrt(3);
      const row: THREE.Vector3[] = [];
      for (let k = 0; k < 3; k++) {
        const ang = (k * 2 * Math.PI) / 3 + Math.PI / 2;
        row.push(c.clone().addScaledVector(u, Math.cos(ang) * r).addScaledVector(v, Math.sin(ang) * r));
      }
      pts.push(row);
    }
    for (let i = 0; i <= n; i++) {
      for (let k = 0; k < 3; k++) {
        const k2 = (k + 1) % 3;
        if (i < n) {
          this.tube(pts[i][k], pts[i + 1][k], chord);
          this.tube(i % 2 ? pts[i][k] : pts[i][k2], i % 2 ? pts[i + 1][k2] : pts[i + 1][k], lace);
        }
        this.tube(pts[i][k], pts[i][k2], lace);
      }
    }
  }

  /** Square lattice tower (4 chords) from base centre a to top centre b. */
  tower(a: THREE.Vector3, b: THREE.Vector3, w: number, chord: number, lace: number, bay = 2.2) {
    const half = w / 2;
    const offs = [
      [-half, -half],
      [half, -half],
      [half, half],
      [-half, half],
    ];
    const len = a.distanceTo(b);
    const n = Math.max(1, Math.round(len / bay));
    const at = (i: number, k: number) =>
      new THREE.Vector3().lerpVectors(a, b, i / n).add(new THREE.Vector3(offs[k][0], 0, offs[k][1]));
    for (let i = 0; i <= n; i++) {
      for (let k = 0; k < 4; k++) {
        const k2 = (k + 1) % 4;
        this.tube(at(i, k), at(i, k2), lace);
        if (i < n) {
          this.tube(at(i, k), at(i + 1, k), chord);
          this.tube(i % 2 ? at(i, k) : at(i, k2), i % 2 ? at(i + 1, k2) : at(i + 1, k), lace);
        }
      }
    }
  }

  /** Safety railing along a polyline (posts, top rail, knee rail). */
  railing(pts: THREE.Vector3[], h = 1.1, closed = false) {
    const list = closed ? [...pts, pts[0]] : pts;
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i];
      const b = list[i + 1];
      const len = a.distanceTo(b);
      const n = Math.max(1, Math.ceil(len / 1.6));
      for (let j = 0; j <= n; j++) {
        if (j === n && i < list.length - 2) continue;
        const p = new THREE.Vector3().lerpVectors(a, b, j / n);
        this.tube(p, p.clone().setY(p.y + h), 0.05);
      }
      const up = new THREE.Vector3(0, h, 0);
      const mid = new THREE.Vector3(0, h * 0.5, 0);
      this.tube(a.clone().add(up), b.clone().add(up), 0.055);
      this.tube(a.clone().add(mid), b.clone().add(mid), 0.04);
    }
  }

  build(parent: THREE.Object3D, shadows = true) {
    const make = (geo: THREE.BufferGeometry, list: THREE.Matrix4[]) => {
      if (!list.length) return;
      const mesh = new THREE.InstancedMesh(geo, this.material, list.length);
      list.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      mesh.computeBoundingSphere();
      parent.add(mesh);
    };
    make(BOX, this.boxes);
    make(TUBE, this.tubes);
  }
}

export const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
