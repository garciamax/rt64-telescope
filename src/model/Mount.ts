import * as THREE from 'three';
import { AXIS_H, BRG_X, DECK_Y, DEG, GEAR_RR, GEAR_X, PED_TOP, PINION_ANGLE, PINION_R, TOWER_X } from './dims';
import type { Mats } from './materials';
import { Members, v3 } from './members';
import { pinionGeometry } from './Reflector';

/** Stationary part: concrete pedestal, hydrostatic runner, azimuth bull gear, apron. */
export function buildPedestal(root: THREE.Group, M: Mats) {
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(11.6, 12.4, PED_TOP, 64, 1, true), M.concrete);
  ped.position.y = PED_TOP / 2;
  ped.castShadow = ped.receiveShadow = true;
  root.add(ped);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(11.7, 11.7, 0.5, 64), M.plainConcrete);
  cap.position.y = PED_TOP - 0.25;
  cap.receiveShadow = cap.castShadow = true;
  root.add(cap);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(13.2, 13.6, 0.8, 64), M.plainConcrete);
  plinth.position.y = 0.4;
  plinth.receiveShadow = true;
  root.add(plinth);
  const apron = new THREE.Mesh(new THREE.CylinderGeometry(30, 30.4, 0.25, 96), M.plainConcrete);
  apron.position.y = 0.1;
  apron.receiveShadow = true;
  root.add(apron);

  // hydrostatic bearing runner (steel ring the pads float on)
  const runner = new THREE.Mesh(
    new THREE.LatheGeometry([new THREE.Vector2(9.7, 0), new THREE.Vector2(11.4, 0), new THREE.Vector2(11.4, 0.6), new THREE.Vector2(9.7, 0.6), new THREE.Vector2(9.7, 0)], 96),
    M.gear,
  );
  runner.position.y = PED_TOP;
  runner.castShadow = runner.receiveShadow = true;
  root.add(runner);
  // azimuth bull gear ring + teeth
  const bull = new THREE.Mesh(
    new THREE.LatheGeometry([new THREE.Vector2(11.4, 0), new THREE.Vector2(11.85, 0), new THREE.Vector2(11.85, 0.45), new THREE.Vector2(11.4, 0.45), new THREE.Vector2(11.4, 0)], 128),
    M.darkSteel,
  );
  bull.position.y = PED_TOP + 0.05;
  root.add(bull);
  const teethN = 300;
  const teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.45, 0.2), M.gear, teethN);
  const m = new THREE.Matrix4();
  for (let i = 0; i < teethN; i++) {
    const a = (i / teethN) * Math.PI * 2;
    m.makeRotationY(-a).setPosition(11.95 * Math.cos(a), PED_TOP + 0.275, 11.95 * Math.sin(a));
    teeth.setMatrixAt(i, m);
  }
  root.add(teeth);

  // entrance annex + loading door
  const annex = new THREE.Mesh(new THREE.BoxGeometry(9, 4.2, 6), M.plainConcrete);
  annex.position.set(-9, 2.1, 10.5);
  annex.rotation.y = 40 * DEG;
  annex.castShadow = annex.receiveShadow = true;
  root.add(annex);
  const door = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 0.1), M.darkSteel);
  door.position.set(-9 + 3.05 * Math.sin(40 * DEG), 1.6, 10.5 + 3.05 * Math.cos(40 * DEG));
  door.rotation.y = 40 * DEG;
  root.add(door);
  // rooftop HVAC units on annex
  for (const dx of [-2, 1.5]) {
    const u = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 1.8), M.roomPlain);
    u.position.set(-9 + dx * Math.cos(40 * DEG), 4.75, 10.5 - dx * Math.sin(40 * DEG));
    u.rotation.y = 40 * DEG;
    u.castShadow = true;
    root.add(u);
  }
  // pedestal floodlights (lit at night)
  const floods: THREE.SpotLight[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.5;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 6, 8), M.darkSteel);
    pole.position.set(26 * Math.cos(a), 3, 26 * Math.sin(a));
    root.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.5), M.darkSteel);
    head.position.set(26 * Math.cos(a), 6.1, 26 * Math.sin(a));
    root.add(head);
    const s = new THREE.SpotLight(0xffe4c0, 0, 120, 0.55, 0.6, 1.2);
    s.position.copy(head.position);
    s.target.position.set(0, 22, 0);
    root.add(s, s.target);
    floods.push(s);
  }
  return { floods };
}

/** Rotating alidade: base girders, A-frame towers, bearings, drives, rooms, stairs, elevator. */
export function buildAlidade(g: THREE.Group, M: Mats) {
  const heavy = new Members(M.whiteSteel);
  const light = new Members(M.ribSteel);
  const rails = new Members(M.yellow);
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material = M.whiteSteel) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    b.position.set(x, y, z);
    b.castShadow = b.receiveShadow = true;
    g.add(b);
    return b;
  };

  const Y0 = 13.0; // underside of base girders (pads ride below)
  const ZF = 8;
  const ZB = -11;
  // ---- base: two side box girders + cross girders ----
  // inner girders ride the pads; outer girders carry the towers clear of the reflector drum
  for (const s of [-1, 1]) {
    box(1.5, DECK_Y - Y0, ZF - ZB + 1.5, s * 9.5, (Y0 + DECK_Y) / 2, (ZF + ZB) / 2);
    box(1.6, DECK_Y - Y0 + 0.6, ZF - ZB + 1.5, s * TOWER_X, (Y0 - 0.6 + DECK_Y) / 2, (ZF + ZB) / 2);
  }
  for (const z of [ZB, -3, ZF]) box(2 * TOWER_X + 1.5, DECK_Y - Y0 - 0.2, 1.3, 0, (Y0 + DECK_Y) / 2, z);
  for (const [z0, z1] of [
    [ZB, -3],
    [-3, ZF],
  ]) {
    light.beam(v3(-9, Y0 + 0.8, z0), v3(9, Y0 + 0.8, z1), 0.6);
    light.beam(v3(9, Y0 + 0.8, z0), v3(-9, Y0 + 0.8, z1), 0.6);
  }
  const deck = box(2 * TOWER_X + 1.6, 0.15, ZF - ZB + 2.2, 0, DECK_Y + 0.07, (ZF + ZB) / 2, M.grating);
  deck.castShadow = false;

  // ---- hydrostatic pads (4) ----
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = sx * 9.5;
      const z = sz * 4.7;
      box(2.6, 0.45, 2.6, x, PED_TOP + 0.6 + 0.22, z, M.machinery);
      box(1.9, 0.6, 1.9, x, PED_TOP + 0.6 + 0.45 + 0.3 - 0.4, z, M.gear);
      // oil manifold
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3, 8), M.yellow);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(x + sx * 1.1, PED_TOP + 1.25, z);
      g.add(pipe);
    }

  // ---- azimuth drives (4 gearbox/motor sets on the bull gear) ----
  for (const angle of [60, 120, 240, 300]) {
    const a = angle * DEG;
    const r = 12.5;
    const x = r * Math.sin(a);
    const z = r * Math.cos(a);
    const grp = new THREE.Group();
    grp.position.set(x, PED_TOP + 0.3, z);
    grp.rotation.y = a;
    const gb = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.5, 1.3), M.machinery);
    gb.position.y = 0.9;
    gb.castShadow = true;
    grp.add(gb);
    for (const dx of [-0.45, 0.45]) {
      const mot = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.3, 20), M.yellow);
      mot.position.set(dx, 2.3, 0);
      mot.castShadow = true;
      grp.add(mot);
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.15, 20), M.darkSteel);
      fan.position.set(dx, 3.0, 0);
      grp.add(fan);
    }
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.5, 16), M.gear);
    pin.position.set(0, 0.15, -0.55);
    grp.add(pin);
    g.add(grp);
    heavy.beam(v3(x * 0.82, DECK_Y - 0.6, z * 0.82), v3(x, PED_TOP + 1.2, z), 0.6);
  }

  // ---- A-frame towers ----
  const yT = AXIS_H - 1.5;
  const front = (s: number, y: number) => {
    const t = (y - DECK_Y) / (yT - DECK_Y);
    return v3(s * (TOWER_X + t * 0.4), y, ZF - 0.5 + t * (1.4 - (ZF - 0.5)));
  };
  const back = (s: number, y: number) => {
    const t = (y - DECK_Y) / (yT - DECK_Y);
    return v3(s * (TOWER_X + t * 0.4), y, ZB + 0.5 + t * (-1.4 - (ZB + 0.5)));
  };
  const levels = [DECK_Y, 18.6, 24, 29.5, 33.5, yT];
  for (const s of [-1, 1]) {
    heavy.beam(front(s, DECK_Y), front(s, yT), 1.35);
    heavy.beam(back(s, DECK_Y), back(s, yT), 1.45);
    for (let i = 1; i < levels.length; i++) {
      const y = levels[i];
      const y0 = levels[i - 1];
      heavy.beam(front(s, y), back(s, y), 0.7, 0.9);
      // K bracing in the side frame
      const midB = new THREE.Vector3().lerpVectors(front(s, y0), back(s, y0), 0.5);
      light.tube(midB, front(s, y), 0.32);
      light.tube(midB, back(s, y), 0.32);
    }
    // elevation bearing pillow block + housing
    box(2.4, 1.6, 4.0, s * BRG_X, yT + 0.4, 0);
    const brg = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 1.7, 40), M.whiteSteel);
    brg.rotation.z = Math.PI / 2;
    brg.position.set(s * BRG_X, AXIS_H, 0);
    brg.castShadow = true;
    g.add(brg);
    const cover = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.4, 32), M.machinery);
    cover.rotation.z = Math.PI / 2;
    cover.position.set(s * (BRG_X + 1.05), AXIS_H, 0);
    g.add(cover);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 6), M.darkSteel);
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(s * (BRG_X + 0.95), AXIS_H + 1.7 * Math.cos(a), 1.7 * Math.sin(a));
      g.add(bolt);
    }
    // bearing platform
    const px = s * (BRG_X + 1.7);
    box(3.6, 0.15, 6.5, px, yT - 0.9, 0, M.grating).castShadow = false;
    rails.railing([v3(s * BRG_X, yT - 0.82, 3.25), v3(s * (BRG_X + 3.5), yT - 0.82, 3.25), v3(s * (BRG_X + 3.5), yT - 0.82, -3.25), v3(s * BRG_X, yT - 0.82, -3.25)]);
    light.beam(v3(s * (BRG_X + 3.4), yT - 1.0, 3.1), front(s, 29.5), 0.25);
    light.beam(v3(s * (BRG_X + 3.4), yT - 1.0, -3.1), back(s, 29.5), 0.25);

    // elevation pinion + gearbox + motors (meshing with the dish's bull gear sector)
    const pr = GEAR_RR + PINION_R + 0.05;
    const py = AXIS_H + pr * Math.cos(PINION_ANGLE);
    const pz = pr * Math.sin(PINION_ANGLE);
    box(1.8, 2.0, 1.9, s * GEAR_X, py - 0.7, pz - 1.3, M.machinery);
    for (const dz of [-0.5, 0.5]) {
      const mot = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.5, 20), M.yellow);
      mot.rotation.z = Math.PI / 2;
      mot.position.set(s * (GEAR_X - 1.6), py - 1.0, pz - 1.3 + dz);
      g.add(mot);
    }
  }
  // back cross girders between towers (pinion support), front tie low down
  for (const y of [18.6, 24]) heavy.beam(back(-1, y), back(1, y), 0.9, 1.1);
  heavy.beam(front(-1, 17.2), front(1, 17.2), 0.8);
  light.tube(back(-1, DECK_Y), back(1, 18.6), 0.35);
  light.tube(back(1, DECK_Y), back(-1, 18.6), 0.35);
  light.tube(back(-1, 18.6), back(1, 24), 0.32);
  light.tube(back(1, 18.6), back(-1, 24), 0.32);
  for (const s of [-1, 1]) {
    heavy.beam(back(s, 24), v3(s * GEAR_X, 24.6, -5.6), 0.6);
  }

  // ---- alidade equipment room ----
  const room = new THREE.Mesh(new THREE.BoxGeometry(14, 3.6, 3.6), [M.roomPlain, M.roomPlain, M.roomPlain, M.roomPlain, M.room, M.room]);
  room.position.set(0, DECK_Y + 1.9, -8.6);
  room.castShadow = room.receiveShadow = true;
  g.add(room);
  box(14.4, 0.25, 4.0, 0, DECK_Y + 3.82, -8.6, M.darkSteel);
  for (let i = 0; i < 3; i++) box(1.4, 0.8, 1.4, -4 + i * 4, DECK_Y + 4.35, -8.6, M.roomPlain);
  // electronics racks / cable wrap drum at deck centre
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1.6, 32), M.machinery);
  wrap.position.set(0, DECK_Y + 0.9, -0.5);
  wrap.castShadow = true;
  g.add(wrap);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    light.tube(v3(2.2 * Math.cos(a), DECK_Y + 0.2, -0.5 + 2.2 * Math.sin(a)), v3(2.25 * Math.cos(a), DECK_Y + 1.6, -0.5 + 2.25 * Math.sin(a)), 0.1);
  }
  // hydraulic/oil tanks
  for (const x of [-6, -3.6]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 2.2, 20), M.roomPlain);
    t.position.set(x, DECK_Y + 1.1, 4.5);
    t.castShadow = true;
    g.add(t);
  }
  box(2.4, 1.8, 1.4, 5, DECK_Y + 0.9, 4.8, M.machinery);

  // deck railings
  rails.railing([v3(-TOWER_X - 0.6, DECK_Y + 0.15, ZF + 1), v3(TOWER_X + 0.6, DECK_Y + 0.15, ZF + 1)]);
  rails.railing([v3(-TOWER_X - 0.6, DECK_Y + 0.15, ZB - 1), v3(TOWER_X + 0.6, DECK_Y + 0.15, ZB - 1)]);

  // ---- elevator shaft (right side) ----
  const ex = BRG_X + 2.0;
  const ez = -8.4;
  light.tower(v3(ex, DECK_Y, ez), v3(ex, yT - 0.9, ez), 2.4, 0.22, 0.09, 2.3);
  box(2.4, 0.15, 2.6, ex, DECK_Y + 0.07, ez, M.grating);
  const cab = box(1.9, 2.4, 1.9, ex, 22, ez, M.roomPlain);
  cab.name = 'elevatorCab';
  light.beam(v3(ex - 1.2, DECK_Y + 4, ez), back(1, DECK_Y + 4), 0.3);
  light.beam(v3(ex - 1.2, 26, ez), back(1, 26), 0.3);
  light.beam(v3(ex - 1.2, 32, ez), back(1, 32), 0.3);
  // bridge from elevator top to bearing platform
  box(1.4, 0.15, 6.0, ex + 0.4, yT - 0.9, ez + 3.9, M.grating).castShadow = false;
  rails.railing([v3(ex + 1.1, yT - 0.82, ez + 1.2), v3(ex + 1.1, yT - 0.82, -3.25)]);

  // ---- switchback stair tower (left side) ----
  const sx0 = -(BRG_X + 1.2);
  const sx1 = -(BRG_X + 2.4);
  const zA = -9.8;
  const zB = -4.2;
  const rise = 3.04;
  const flights = Math.round((yT - 0.9 - DECK_Y) / rise);
  const steps = new Members(M.grating);
  for (let f = 0; f < flights; f++) {
    const y0 = DECK_Y + f * rise;
    const y1 = y0 + rise;
    const x = f % 2 === 0 ? sx0 : sx1;
    const za = f % 2 === 0 ? zA : zB;
    const zb = f % 2 === 0 ? zB : zA;
    const n = 15;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const z = za + (zb - za) * t;
      const y = y0 + rise * t;
      steps.beam(v3(x - 0.55, y, z), v3(x + 0.55, y, z), 0.32, 0.05);
    }
    light.beam(v3(x - 0.6, y0, za), v3(x - 0.6, y1, zb), 0.12, 0.3);
    light.beam(v3(x + 0.6, y0, za), v3(x + 0.6, y1, zb), 0.12, 0.3);
    rails.tube(v3(x - 0.6, y0 + 1.0, za), v3(x - 0.6, y1 + 1.0, zb), 0.05);
    // landing
    const lz = zb + (f % 2 === 0 ? 0.7 : -0.7);
    box(2.5, 0.12, 1.4, (sx0 + sx1) / 2, y1, lz, M.grating).castShadow = false;
  }
  for (const x of [sx0 + 0.7, sx1 - 0.7]) for (const z of [zA - 1.4, zB + 1.4]) light.tube(v3(x, DECK_Y, z), v3(x, yT - 0.9, z), 0.22);
  for (const y of [DECK_Y + 6, DECK_Y + 13, yT - 1.0]) {
    light.beam(v3(sx0 + 0.7, y, zA - 1.4), back(-1, y), 0.3);
    light.beam(v3(sx0 + 0.7, y, zB + 1.4), back(-1, y), 0.3);
  }
  rails.railing([v3(sx1 - 0.7, yT - 0.82, zA - 1.4), v3(sx1 - 0.7, yT - 0.82, -3.25)]);
  box(1.6, 0.15, Math.abs(-3.25 - (zB + 1.4)) + 1.6, sx1 + 0.1, yT - 0.9, (-3.25 + zB + 1.4) / 2 + 0.2, M.grating).castShadow = false;

  heavy.build(g);
  light.build(g);
  rails.build(g, false);
  steps.build(g, false);

  // pinions (rotate with elevation)
  const pinions: THREE.Mesh[] = [];
  const pg = pinionGeometry(PINION_R, 14, 0.55);
  for (const s of [-1, 1]) {
    const pr = GEAR_RR + PINION_R + 0.05;
    const p = new THREE.Mesh(pg, M.gear);
    p.position.set(s * GEAR_X, AXIS_H + pr * Math.cos(PINION_ANGLE), pr * Math.sin(PINION_ANGLE));
    p.castShadow = true;
    g.add(p);
    pinions.push(p);
  }
  return { pinions, cab };
}
