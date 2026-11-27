import * as THREE from 'three';
import { DEG, F, GEAR_RI, GEAR_RR, GEAR_RT, GEAR_X, R_DISH, R_HUB, V0, surfY } from './dims';
import type { Mats } from './materials';
import { Members, v3 } from './members';

/**
 * Everything that tilts in elevation: reflector panels, backup structure,
 * elevation wedge + trunnions, bull-gear sectors, quadripod, subreflector, tricone.
 * Frame: origin on the elevation axis, boresight +Y, elevation axis = X.
 */
export function buildReflector(group: THREE.Group, M: Mats) {
  group.add(panelMesh(M));
  const steel = new Members(M.ribSteel);
  const heavy = new Members(M.whiteSteel);
  const lace = new Members(M.whiteSteel);
  const rails = new Members(M.yellow);

  // ---------- backup structure: 48 radial ribs + hoop trusses ----------
  const N = 48;
  const stations = [4.5, 7.5, 10.5, 13.5, 16.5, 19.5, 22.5, 25.5, 28.5, 31.5, 35];
  const depth = (r: number) => 7.5 - (r - 4.5) * (5.9 / 30.5);
  const ang = (k: number) => ((k + 0.5) * 2 * Math.PI) / N;
  const top = (i: number, k: number) => {
    const r = stations[i];
    const a = ang(k);
    return v3(r * Math.cos(a), surfY(r) - 0.28, r * Math.sin(a));
  };
  const bot = (i: number, k: number) => {
    const r = stations[i];
    const a = ang(k);
    return v3(r * Math.cos(a), surfY(r) - depth(r), r * Math.sin(a));
  };
  const has = (i: number, k: number) => k % 2 === 0 || i >= 2;
  const S = stations.length;
  for (let k = 0; k < N; k++) {
    const start = k % 2 === 0 ? 0 : 2;
    for (let i = start; i < S; i++) {
      steel.tube(top(i, k), bot(i, k), 0.24);
      if (i < S - 1) {
        steel.beam(top(i, k), top(i + 1, k), 0.38, 0.38);
        steel.beam(bot(i, k), bot(i + 1, k), 0.42, 0.42);
        lace.tube(i % 2 ? top(i, k) : bot(i, k), i % 2 ? bot(i + 1, k) : top(i + 1, k), 0.17);
      }
    }
  }
  for (let i = 0; i < S; i++) {
    const step = i < 2 ? 2 : 1;
    for (let k = 0; k < N; k += step) {
      if (!has(i, k)) continue;
      const k2 = (k + step) % N;
      steel.beam(top(i, k), top(i, k2), 0.26);
      steel.beam(bot(i, k), bot(i, k2), 0.3);
      if ((k / step) % 2 === 0) lace.tube(top(i, k), bot(i, k2), 0.14);
      else lace.tube(bot(i, k), top(i, k2), 0.14);
      // hoop plane X-bracing between stations (stiffens the bowl)
      if (i < S - 1 && i % 2 === 1 && has(i + 1, k) && has(i + 1, k2)) {
        lace.tube(bot(i, k), bot(i + 1, k2), 0.12);
      }
    }
  }
  // perimeter (rim) girder
  for (let k = 0; k < 96; k++) {
    const a0 = (k / 96) * Math.PI * 2;
    const a1 = ((k + 1) / 96) * Math.PI * 2;
    const y = surfY(R_DISH) - 0.4;
    heavy.beam(v3(R_DISH * Math.cos(a0), y, R_DISH * Math.sin(a0)), v3(R_DISH * Math.cos(a1), y, R_DISH * Math.sin(a1)), 0.35, 0.7);
  }

  // ---------- central hub ----------
  const hubH = 7.6;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(R_HUB, R_HUB, hubH, 48, 1), M.whiteSteel);
  hub.position.y = V0 - 0.15 - hubH / 2;
  hub.castShadow = hub.receiveShadow = true;
  group.add(hub);
  const hubRing = new THREE.Mesh(new THREE.TorusGeometry(R_HUB, 0.25, 8, 64), M.ribSteel);
  hubRing.rotation.x = Math.PI / 2;
  hubRing.position.y = V0 - hubH;
  group.add(hubRing);
  // hub access hatch + ladder
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.15), M.darkSteel);
  hatch.position.set(0, V0 - 4.5, R_HUB + 0.02);
  group.add(hatch);

  // ---------- elevation wedge, trunnions ----------
  const bottoms: THREE.Vector3[] = [];
  for (let k = 0; k < N; k++) for (let i = 0; i < 5; i++) if (has(i, k)) bottoms.push(bot(i, k));
  for (const s of [-1, 1]) {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 1.8, 32), M.gear);
    tr.rotation.z = Math.PI / 2;
    tr.position.set(s * 9.3, 0, 0);
    tr.castShadow = true;
    group.add(tr);
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.35, 32), M.whiteSteel);
    flange.rotation.z = Math.PI / 2;
    flange.position.set(s * 8.45, 0, 0);
    group.add(flange);
    const T = [v3(s * 8.4, 0, 1.6), v3(s * 8.4, 0, -1.6), v3(s * 8.4, 1.7, 0), v3(s * 8.4, -1.5, 0)];
    for (let k = 0; k < N; k += 2) {
      const a = ang(k);
      if (s * Math.cos(a) < 0.8) continue;
      for (let i = 0; i < 4; i++) {
        const p = bot(i, k);
        heavy.beam(Math.sin(a) > 0 ? T[0] : T[1], p, 0.55);
        if (i < 2) heavy.beam(T[2], p, 0.5);
      }
    }
    // wedge box web from trunnion to hub
    heavy.beam(T[2], v3(s * R_HUB, V0 - hubH, 0), 0.7);
    heavy.beam(T[3], v3(s * R_HUB * 0.7, V0 - hubH, R_HUB * 0.7), 0.5);
    heavy.beam(T[3], v3(s * R_HUB * 0.7, V0 - hubH, -R_HUB * 0.7), 0.5);
    heavy.beam(T[0], T[3], 0.5);
    heavy.beam(T[1], T[3], 0.5);
    heavy.beam(T[0], T[2], 0.5);
    heavy.beam(T[1], T[2], 0.5);

    // ---------- elevation bull gear sector ----------
    const g = gearSector(-252 * DEG, -152 * DEG);
    const gm = new THREE.Mesh(g, M.gear);
    gm.position.x = s * GEAR_X;
    gm.castShadow = gm.receiveShadow = true;
    group.add(gm);
    const center = v3(s * GEAR_X, 0, 0);
    heavy.beam(center, v3(s * 8.4, 0, 0), 0.8);
    const spokes = 9;
    const arcPts: THREE.Vector3[] = [];
    for (let j = 0; j < spokes; j++) {
      const phi = (-250 + (j * 96) / (spokes - 1)) * DEG;
      arcPts.push(v3(s * GEAR_X, GEAR_RI * Math.cos(phi), GEAR_RI * Math.sin(phi)));
    }
    arcPts.forEach((p, j) => {
      heavy.beam(center, p, 0.5);
      if (j < spokes - 1) {
        heavy.beam(p, arcPts[j + 1], 0.45, 0.6);
        lace.tube(p, new THREE.Vector3().lerpVectors(center, arcPts[j + 1], 0.55), 0.2);
      }
    });
    // brace the gear back to the nearest rib bottoms
    for (const p of [arcPts[0], arcPts[2], arcPts[spokes - 1]]) {
      let best = bottoms[0];
      for (const b of bottoms) if (b.distanceTo(p) < best.distanceTo(p) && Math.sign(b.x) === s) best = b;
      heavy.beam(p, best, 0.45);
    }
    // counterweight boxes on the gear sector
    const cw = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 3.6), M.darkSteel);
    const phiC = -205 * DEG;
    cw.position.set(s * (GEAR_X - 1.1), 10.4 * Math.cos(phiC), 10.4 * Math.sin(phiC));
    cw.rotation.x = phiC;
    cw.castShadow = true;
    group.add(cw);
  }

  // ---------- tricone feed (three feed cones on the hub) ----------
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.6, 0.7, 48), M.whiteSteel);
  deck.position.y = V0 + 0.2;
  deck.castShadow = deck.receiveShadow = true;
  group.add(deck);
  rails.railing(
    Array.from({ length: 24 }, (_, i) => v3(4.3 * Math.cos((i / 24) * Math.PI * 2), V0 + 0.55, 4.3 * Math.sin((i / 24) * Math.PI * 2))),
    1.0,
    true,
  );
  const coneSpecs = [
    { a: 90, h: 7.2, rb: 1.35, rt: 0.62 }, // X/S-band
    { a: 210, h: 6.4, rb: 1.2, rt: 0.55 }, // X-band receive
    { a: 330, h: 6.8, rb: 1.25, rt: 0.5 }, // Ka/S-band
  ];
  for (const c of coneSpecs) {
    const a = c.a * DEG;
    const cone = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(c.rt, c.rb, c.h, 32, 6), M.feed);
    body.position.y = c.h / 2;
    body.castShadow = body.receiveShadow = true;
    cone.add(body);
    // stiffening bands
    for (let j = 1; j < 6; j++) {
      const t = j / 6;
      const r = c.rb + (c.rt - c.rb) * t + 0.03;
      const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, 32), M.ribSteel);
      band.rotation.x = Math.PI / 2;
      band.position.y = c.h * t;
      cone.add(band);
    }
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(c.rt * 0.85, c.rt, 0.35, 32), M.feedCap);
    cap.position.y = c.h + 0.15;
    cone.add(cap);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.1), M.darkSteel);
    door.position.set(0, 1.2, c.rb - 0.12);
    door.rotation.x = -Math.atan((c.rb - c.rt) / c.h);
    cone.add(door);
    cone.position.set(2.35 * Math.cos(a), V0 + 0.55, 2.35 * Math.sin(a));
    // lean slightly inward so the horn axis aims at the subreflector
    const tilt = 4 * DEG;
    cone.rotation.set(-Math.sin(a) * tilt, 0, Math.cos(a) * tilt);
    group.add(cone);
  }

  // ---------- quadripod ----------
  const apexBase = V0 + 19.6;
  const apexTop = V0 + 25.2;
  const hw = 2.4;
  const qp = new Members(M.whiteSteel);
  for (let q = 0; q < 4; q++) {
    const a = (45 + q * 90) * DEG;
    const foot = v3(20.5 * Math.cos(a), surfY(20.5) + 0.3, 20.5 * Math.sin(a));
    const head = v3(3.4 * Math.cos(a), apexBase + 1.6, 3.4 * Math.sin(a));
    qp.truss(foot, head, 1.7, 1.0, 0.24, 0.1, 1.5, v3(-Math.sin(a), 0, Math.cos(a)));
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 2.2), M.whiteSteel);
    shoe.position.copy(foot).setY(foot.y - 0.1);
    shoe.rotation.y = -a;
    shoe.castShadow = true;
    group.add(shoe);
    // leg support struts below the surface down to the backup structure
    const k = Math.round(a / ((2 * Math.PI) / N) - 0.5);
    heavy.beam(foot, bot(6, k), 0.4);
    heavy.beam(foot, bot(6, (k + 1) % N), 0.4);
  }
  // apex cage (subreflector positioner housing)
  const corners = (y: number) => [v3(hw, y, hw), v3(-hw, y, hw), v3(-hw, y, -hw), v3(hw, y, -hw)];
  for (const y of [apexBase + 1.0, apexBase + 3.2, apexTop]) {
    const c = corners(y);
    for (let i = 0; i < 4; i++) qp.beam(c[i], c[(i + 1) % 4], 0.3);
  }
  const cb = corners(apexBase + 1.0);
  const ct = corners(apexTop);
  for (let i = 0; i < 4; i++) {
    qp.beam(cb[i], ct[i], 0.35);
    qp.tube(cb[i], ct[(i + 1) % 4], 0.12);
  }
  const housing = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.7, 3.0, hw * 1.7), M.roomPlain);
  housing.position.y = apexBase + 4.4;
  housing.castShadow = housing.receiveShadow = true;
  group.add(housing);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(hw * 2.2, 0.3, hw * 2.2), M.grating);
  roof.position.y = apexTop + 0.15;
  group.add(roof);
  rails.railing(corners(apexTop + 0.3), 1.0, true);
  // positioner (focus/tilt) actuator column
  const act = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 24), M.machinery);
  act.position.y = apexBase + 2.0;
  group.add(act);

  // ---------- subreflector (hyperboloidal, convex toward the main reflector) ----------
  const subPts: THREE.Vector2[] = [];
  const RS = 4.0;
  for (let i = 0; i <= 24; i++) {
    const r = (i / 24) * RS;
    subPts.push(new THREE.Vector2(r, apexBase + 0.055 * r * r));
  }
  subPts.push(new THREE.Vector2(RS, apexBase + 0.055 * RS * RS + 0.25));
  subPts.push(new THREE.Vector2(0.01, apexBase + 1.6));
  const subGeo = new THREE.LatheGeometry(subPts, 72);
  const sub = new THREE.Mesh(subGeo, M.sub);
  sub.castShadow = sub.receiveShadow = true;
  group.add(sub);
  const subRim = new THREE.Mesh(new THREE.TorusGeometry(RS, 0.12, 8, 72), M.ribSteel);
  subRim.rotation.x = Math.PI / 2;
  subRim.position.y = apexBase + 0.055 * RS * RS + 0.1;
  group.add(subRim);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    qp.tube(v3(RS * 0.95 * Math.cos(a), apexBase + 0.95, RS * 0.95 * Math.sin(a)), v3(hw * Math.sign(Math.cos(a)) * (Math.abs(Math.cos(a)) > 0.3 ? 1 : 0.4), apexBase + 1.0, hw * Math.sign(Math.sin(a)) * (Math.abs(Math.sin(a)) > 0.3 ? 1 : 0.4)), 0.12);
  }

  // ---------- aircraft warning lights ----------
  const lights: THREE.Mesh[] = [];
  const lampGeo = new THREE.SphereGeometry(0.22, 12, 8);
  for (const c of corners(apexTop + 1.4)) {
    const l = new THREE.Mesh(lampGeo, M.warning);
    l.position.copy(c);
    group.add(l);
    lights.push(l);
    qp.tube(c.clone().setY(apexTop + 0.3), c, 0.08);
  }
  for (let q = 0; q < 4; q++) {
    const a = (q * 90) * DEG;
    const l = new THREE.Mesh(lampGeo, M.warning);
    l.position.set(R_DISH * Math.cos(a), surfY(R_DISH) + 0.4, R_DISH * Math.sin(a));
    group.add(l);
    lights.push(l);
  }

  steel.build(group);
  heavy.build(group);
  lace.build(group);
  qp.build(group);
  rails.build(group, false);

  const apex = new THREE.Object3D();
  apex.position.set(0, apexTop + 1.5, 0);
  group.add(apex);
  return { lights, apex, apexBase };
}

/** ~900 individually gapped reflector panels in 17 rings, one merged geometry. */
function panelMesh(M: Mats) {
  const rings = 17;
  const r0 = R_HUB;
  const gap = 0.022;
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const SR = 3;
  const SA = 4;
  let count = 0;
  for (let i = 0; i < rings; i++) {
    const ra = r0 + ((R_DISH - r0) * i) / rings;
    const rb = r0 + ((R_DISH - r0) * (i + 1)) / rings;
    const rm = (ra + rb) / 2;
    const n = Math.max(24, 24 * Math.round((2 * Math.PI * rm) / (24 * 2.4)));
    for (let j = 0; j < n; j++) {
      const a0 = (j / n) * Math.PI * 2;
      const a1 = ((j + 1) / n) * Math.PI * 2;
      const shade = 0.93 + Math.random() * 0.07;
      const tint = Math.random() < 0.03 ? 0.86 : 1; // the odd replaced / weathered panel
      const base = count;
      for (let u = 0; u <= SR; u++) {
        const r = ra + gap + ((rb - ra - 2 * gap) * u) / SR;
        const ga = gap / r;
        for (let v = 0; v <= SA; v++) {
          const a = a0 + ga + ((a1 - a0 - 2 * ga) * v) / SA;
          const x = r * Math.cos(a);
          const z = r * Math.sin(a);
          pos.push(x, surfY(r), z);
          const nx = -x / (2 * F);
          const nz = -z / (2 * F);
          const l = Math.hypot(nx, 1, nz);
          nor.push(nx / l, 1 / l, nz / l);
          // faint radial dirt gradient toward the panel's lower edge
          const c = shade * tint * (0.985 + 0.015 * (u / SR));
          col.push(c, c, c * 0.985);
          count++;
        }
      }
      for (let u = 0; u < SR; u++) {
        for (let v = 0; v < SA; v++) {
          const i00 = base + u * (SA + 1) + v;
          const i10 = i00 + SA + 1;
          const i01 = i00 + 1;
          const i11 = i10 + 1;
          idx.push(i00, i01, i10, i10, i01, i11);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, M.panel);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Toothed annular sector in the Y–Z plane, thickness along X. */
function gearSector(phi0: number, phi1: number) {
  const shape = new THREE.Shape();
  const pitch = 0.55 / GEAR_RR;
  const P = (r: number, p: number) => new THREE.Vector2(r * Math.cos(p), r * Math.sin(p));
  const start = P(GEAR_RR, phi0);
  shape.moveTo(start.x, start.y);
  for (let p = phi0; p < phi1 - pitch; p += pitch) {
    const pts = [P(GEAR_RR, p + pitch * 0.2), P(GEAR_RT, p + pitch * 0.35), P(GEAR_RT, p + pitch * 0.65), P(GEAR_RR, p + pitch * 0.8), P(GEAR_RR, p + pitch)];
    for (const q of pts) shape.lineTo(q.x, q.y);
  }
  const e = P(GEAR_RR, phi1);
  shape.lineTo(e.x, e.y);
  const segs = 48;
  for (let i = 0; i <= segs; i++) {
    const q = P(GEAR_RI, phi1 + ((phi0 - phi1) * i) / segs);
    shape.lineTo(q.x, q.y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -0.25);
  // (2D x, 2D y, extrude z) -> (local y, local z, local x)
  geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  geo.computeVertexNormals();
  return geo;
}

/** Small spur gear (pinion), axis along X. */
export function pinionGeometry(r: number, teeth: number, width: number) {
  const shape = new THREE.Shape();
  const rr = r - 0.12;
  const rt = r + 0.22;
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const st = (Math.PI * 2) / teeth;
    const pts = [
      [rr, a],
      [rr, a + st * 0.2],
      [rt, a + st * 0.35],
      [rt, a + st * 0.65],
      [rr, a + st * 0.8],
    ];
    pts.forEach(([R, A], j) => {
      const x = R * Math.cos(A);
      const y = R * Math.sin(A);
      if (i === 0 && j === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -width / 2);
  geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  geo.computeVertexNormals();
  return geo;
}
