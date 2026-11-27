import * as THREE from 'three';
import { AXIS_H, DEG, GEAR_RR, PINION_R, V0 } from './dims';
import { createMaterials, type Mats } from './materials';
import { buildAlidade, buildPedestal } from './Mount';
import { buildReflector } from './Reflector';

export class Telescope {
  readonly root = new THREE.Group();
  readonly alidade = new THREE.Group();
  readonly elevation = new THREE.Group();
  readonly M: Mats;
  readonly apex: THREE.Object3D;
  readonly vertex = new THREE.Object3D();
  private lights: THREE.Mesh[];
  private pinions: THREE.Mesh[];
  readonly floods: THREE.SpotLight[];
  private cab: THREE.Mesh;
  readonly beam: THREE.Mesh;

  constructor() {
    this.M = createMaterials();
    this.root.add(this.alidade);
    this.alidade.add(this.elevation);
    this.elevation.position.y = AXIS_H;
    this.floods = buildPedestal(this.root, this.M).floods;
    const al = buildAlidade(this.alidade, this.M);
    this.pinions = al.pinions;
    this.cab = al.cab;
    const r = buildReflector(this.elevation, this.M);
    this.lights = r.lights;
    this.apex = r.apex;
    this.vertex.position.y = V0;
    this.elevation.add(this.vertex);

    // faint visualisation of the antenna beam
    const beamGeo = new THREE.CylinderGeometry(60, 3.5, 4000, 32, 1, true);
    beamGeo.translate(0, 2000, 0);
    this.beam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }),
    );
    this.beam.position.y = r.apexBase;
    this.beam.visible = false;
    this.elevation.add(this.beam);
  }

  /** az: degrees from north, clockwise (may be unwrapped); el: degrees above horizon. */
  setPointing(az: number, el: number) {
    this.alidade.rotation.y = Math.PI - az * DEG;
    const theta = (90 - el) * DEG;
    this.elevation.rotation.x = theta;
    for (const p of this.pinions) p.rotation.x = -theta * (GEAR_RR / PINION_R);
  }

  update(t: number, night: number) {
    const on = Math.sin(t * Math.PI * 2 * 0.75) > 0.3;
    this.M.warning.emissiveIntensity = on ? 1.5 + night * 4 : 0.15;
    this.M.concrete.emissiveIntensity = night * 1.2;
    this.M.room.emissiveIntensity = night * 1.4;
    for (const f of this.floods) f.intensity = night * 220;
    this.cab.position.y = 22 + Math.sin(t * 0.05) * 6;
    void this.lights;
  }

  /** Unit vector of the boresight in world space. */
  boresight(out = new THREE.Vector3()) {
    return out.set(0, 1, 0).transformDirection(this.elevation.matrixWorld);
  }
}
