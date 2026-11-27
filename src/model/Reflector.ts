import * as THREE from 'three';
import { DEG, DRUM_H, DRUM_R, F, GEAR_RI, GEAR_RR, GEAR_RT, GEAR_X, R_DISH, R_HUB, TRUNNION_X, V0, surfY } from './dims';
import type { Mats } from './materials';
import { Members, v3 } from './members';

/**
 * Everything that tilts in elevation: reflector panels, lattice backup cone, ring drum +
 * trunnions, bull-gear sectors, quadripod, apex cabin, subreflector, tricone.
 * Frame: origin on the elevation axis, boresight +Y, elevation axis = X.
 */
export function buildReflector(group: THREE.Group, M: Mats) {
  group.add(panelMesh(M));
  const steel = new Members(M.ribSteel);
  const heavy = new Members(M.whiteSteel);
  const lace = new Members(M.ribSteel);
  const rails = new Members(M.yellow);
  const rust = new Members(M.rust);

  // ---------- backup structure: 48 radial ribs + hoop rings, an open cone at ~45° ----------
  // Lower chords run in a straight line from the rim down to the top of the ring drum
  // (Δr = Δh), which gives the deep, funnel-shaped silhouette of the reference photo.
  const N = 48;
  const RIM_Y = surfY(R_DISH);
  const DRUM_TOP = RIM_Y - (R_DISH - DRUM_R);
  const DRUM_BOT = DRUM_TOP - DRUM_H;
  const stations = [R_HUB, 7.5, 10.5, DRUM_R, 17, 20, 23, 26, 29, 32, R_DISH];
  const IDRUM = 3;
  const botY = (r: number) => Math.min(surfY(r) - 0.8, Math.max(DRUM_TOP, RIM_Y - 0.8 - (R_DISH - r)));
  const ang = (k: number) => ((k + 0.5) * 2 * Math.PI) / N;
  const top = (i: number, k: number) => {
    const r = stations[i];
    const a = ang(k);
    return v3(r * Math.cos(a), surfY(r) - 0.28, r * Math.sin(a));
  };
  const bot = (i: number, k: number) => {
    const r = stations[i];
    const a = ang(k);
    return v3(r * Math.cos(a), botY(r), r * Math.sin(a));
  };
  const has = (i: number, k: number) => k % 2 === 0 || i >= 2;
  const S = stations.length;
  for (let k = 0; k < N; k++) {
    const start = k % 2 === 0 ? 0 : 2;
    for (let i = start; i < S; i++) {
      steel.tube(top(i, k), bot(i, k), 0.24);
      if (i < S - 1) {
        steel.beam(top(i, k), top(i + 1, k), 0.38, 0.38);
        steel.beam(bot(i, k), bot(i + 1, k), 0.46, 0.46);
        lace.tube(i % 2 ? top(i, k) : bot(i, k), i % 2 ? bot(i + 1, k) : top(i + 1, k), 0.17);
        // intermediate verticals: the deep outer bays get a mid-panel post
        if (i >= IDRUM && i < S - 2) {
          const mt = new THREE.Vector3().lerpVectors(top(i, k), top(i + 1, k), 0.5);
          const mb = new THREE.Vector3().lerpVectors(bot(i, k), bot(i + 1, k), 0.5);
          lace.tube(mt, mb, 0.14);
        }
      }
    }
  }
  for (let i = 0; i < S; i++) {
    const step = i < 2 ? 2 : 1;
    for (let k = 0; k < N; k += step) {
      if (!has(i, k)) continue;
      const k2 = (k + step) % N;
      steel.beam(top(i, k), top(i, k2), 0.26);
      steel.beam(bot(i, k), bot(i, k2), 0.32);
      if ((k / step) % 2 === 0) lace.tube(top(i, k), bot(i, k2), 0.14);
      else lace.tube(bot(i, k), top(i, k2), 0.14);
    }
  }
  // the big diagonals of the cone skin: a lattice of long members spiralling both ways
  // from the drum to the rim (the rhombic pattern seen on the underside)
  for (let k = 0; k < N; k += 4) {
    for (let i = IDRUM; i < S - 1; i++) {
      const d = i - IDRUM;
      for (const dir of [1, -1]) {
        const k0 = (k + dir * d * 2 + N * 4) % N;
        const k1 = (k + dir * (d + 1) * 2 + N * 4) % N;
        heavy.tube(bot(i, k0), bot(i + 1, k1), 0.3);
      }
    }
  }
  // perimeter (rim) girder
  for (let k = 0; k < 96; k++) {
    const a0 = (k / 96) * Math.PI * 2;
    const a1 = ((k + 1) / 96) * Math.PI * 2;
    const y = RIM_Y - 0.4;
    heavy.beam(v3(R_DISH * Math.cos(a0), y, R_DISH * Math.sin(a0)), v3(R_DISH * Math.cos(a1), y, R_DISH * Math.sin(a1)), 0.35, 0.7);
  }

  // ---------- ring drum: the heavy box ring the cone sits on, carrying the trunnions ----------
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(DRUM_R, DRUM_R, DRUM_H, 96, 1, true), M.rust);
  drum.position.y = (DRUM_TOP + DRUM_BOT) / 2;
  drum.castShadow = drum.receiveShadow = true;
  group.add(drum);
  const drumIn = new THREE.Mesh(new THREE.CylinderGeometry(DRUM_R - 1.6, DRUM_R - 1.6, DRUM_H, 96, 1, true), M.rust);
  drumIn.position.y = drum.position.y;
  (drumIn.geometry as THREE.CylinderGeometry).scale(-1, 1, 1); // face inward
  group.add(drumIn);
  for (const [y, w] of [
    [DRUM_TOP, 0.35],
    [DRUM_BOT, 0.35],
    [DRUM_TOP - DRUM_H * 0.45, 0.18],
  ] as const) {
    const f = new THREE.Mesh(new THREE.TorusGeometry(DRUM_R + 0.05, w, 6, 96), M.rust);
    f.rotation.x = Math.PI / 2;
    f.position.y = y;
    group.add(f);
  }
  // top/bottom flange plates (annulus) closing the box ring
  for (const y of [DRUM_TOP, DRUM_BOT]) {
    const plate = new THREE.Mesh(new THREE.RingGeometry(DRUM_R - 1.6, DRUM_R + 0.4, 96), M.rust);
    plate.rotation.x = -Math.PI / 2;
    plate.position.y = y;
    group.add(plate);
  }
  // outer stiffeners
  for (let k = 0; k < N; k++) {
    const a = ang(k);
    const c = Math.cos(a);
    const sn = Math.sin(a);
    rust.beam(v3((DRUM_R + 0.15) * c, DRUM_BOT, (DRUM_R + 0.15) * sn), v3((DRUM_R + 0.15) * c, DRUM_TOP, (DRUM_R + 0.15) * sn), 0.22, 0.3);
  }
  // radial spokes inside the drum to the central hub
  for (let k = 0; k < N; k += 4) {
    const a = ang(k);
    heavy.beam(v3(R_HUB * Math.cos(a), DRUM_TOP - 0.6, R_HUB * Math.sin(a)), v3((DRUM_R - 1.6) * Math.cos(a), DRUM_TOP - 0.6, (DRUM_R - 1.6) * Math.sin(a)), 0.5, 0.9);
    lace.tube(v3(R_HUB * Math.cos(a), V0 - 5, R_HUB * Math.sin(a)), v3((DRUM_R - 1.6) * Math.cos(a), DRUM_BOT + 0.4, (DRUM_R - 1.6) * Math.sin(a)), 0.25);
  }

  // ---------- central hub (feed cabin column) ----------
  const hubH = V0 - DRUM_BOT;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(R_HUB, R_HUB, hubH, 48, 1), M.whiteSteel);
  hub.position.y = V0 - 0.15 - hubH / 2;
  hub.castShadow = hub.receiveShadow = true;
  group.add(hub);
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.15), M.darkSteel);
  hatch.position.set(0, V0 - 4.5, R_HUB + 0.02);
  group.add(hatch);

  // ---------- trunnions on the drum + elevation bull-gear sectors ----------
  const bottoms: THREE.Vector3[] = [];
  for (let k = 0; k < N; k++) for (let i = 0; i <= IDRUM; i++) if (has(i, k)) bottoms.push(bot(i, k));
  for (const s of [-1, 1]) {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 1.8, 32), M.gear);
    tr.rotation.z = Math.PI / 2;
    tr.position.set(s * TRUNNION_X, 0, 0);
    tr.castShadow = true;
    group.add(tr);
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.35, 32), M.rust);
    flange.rotation.z = Math.PI / 2;
    flange.position.set(s * (DRUM_R + 0.3), 0, 0);
    group.add(flange);
    // doubler plate where the trunnion load enters the drum
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.5, DRUM_H + 0.8, 7), M.rust);
    cheek.position.set(s * (DRUM_R + 0.05), drum.position.y, 0);
    cheek.castShadow = true;
    group.add(cheek);

    // ---------- elevation bull gear sector (hangs under the drum) ----------
    const g = gearSector(-252 * DEG, -152 * DEG);
    const gm = new THREE.Mesh(g, M.gear);
    gm.position.x = s * GEAR_X;
    gm.castShadow = gm.receiveShadow = true;
    group.add(gm);
    const center = v3(s * GEAR_X, 0, 0);
    heavy.beam(center, v3(s * (DRUM_R - 1.6), 0, 0), 0.8);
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
    // brace the gear sector up to the drum's bottom flange
    for (const p of [arcPts[0], arcPts[2], arcPts[spokes - 1]]) {
      const a = Math.atan2(p.z, p.x);
      heavy.beam(p, v3((DRUM_R - 0.8) * Math.cos(a), DRUM_BOT, (DRUM_R - 0.8) * Math.sin(a)), 0.45);
    }
    // counterweight boxes on the gear sector
    const cw = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 3.6), M.darkSteel);
    const phiC = -205 * DEG;
    cw.position.set(s * (GEAR_X - 1.1), 10.4 * Math.cos(phiC), 10.4 * Math.sin(phiC));
    cw.rotation.x = phiC;
    cw.castShadow = true;
    group.add(cw);
  }
  void bottoms;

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
    const tilt = 4 * DEG;
    cone.rotation.set(-Math.sin(a) * tilt, 0, Math.cos(a) * tilt);
    group.add(cone);
  }

  // ---------- quadripod: four lattice legs up to a tall apex cabin ----------
  // Apex cabin top sits ~19 m above the rim plane, the subreflector hangs below it.
  const apexBase = RIM_Y + 14.8; // underside of the apex cabin
  const apexTop = RIM_Y + 19.2;
  const hw = 3.0;
  const qp = new Members(M.ribSteel);
  const qlace = new Members(M.ribSteel);
  for (let q = 0; q < 4; q++) {
    const a = (45 + q * 90) * DEG;
    const rf = 21;
    const foot = v3(rf * Math.cos(a), surfY(rf) + 0.3, rf * Math.sin(a));
    const head = v3(hw * Math.SQRT2 * Math.cos(a), apexBase + 1.6, hw * Math.SQRT2 * Math.sin(a));
    squareTruss(qp, qlace, foot, head, 2.6, 1.3, 0.3, 0.12, 2.2, v3(-Math.sin(a), 0, Math.cos(a)));
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.6, 3.0), M.ribSteel);
    shoe.position.copy(foot).setY(foot.y - 0.1);
    shoe.rotation.y = -a;
    shoe.castShadow = true;
    group.add(shoe);
    // leg support struts below the surface down to the backup cone
    const k = Math.round(a / ((2 * Math.PI) / N) - 0.5);
    heavy.beam(foot, bot(5, k), 0.45);
    heavy.beam(foot, bot(5, (k + 1) % N), 0.45);
    heavy.beam(foot, bot(7, k), 0.45);
  }
  // apex cabin: an open lattice box with a deck and railing on top
  const corners = (y: number, w = hw) => [v3(w, y, w), v3(-w, y, w), v3(-w, y, -w), v3(w, y, -w)];
  const levels = [apexBase, apexBase + 1.6, apexBase + 3.0, apexTop];
  for (const y of levels) {
    const c = corners(y);
    for (let i = 0; i < 4; i++) qp.beam(c[i], c[(i + 1) % 4], 0.3);
  }
  for (let l = 0; l < levels.length - 1; l++) {
    const cb = corners(levels[l]);
    const ct = corners(levels[l + 1]);
    for (let i = 0; i < 4; i++) {
      qp.beam(cb[i], ct[i], 0.35);
      qlace.tube(cb[i], ct[(i + 1) % 4], 0.12);
      qlace.tube(cb[(i + 1) % 4], ct[i], 0.12);
    }
  }
  const housing = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.5, 2.4, hw * 1.5), M.roomPlain);
  housing.position.y = apexBase + 3.0 + 0.1;
  housing.castShadow = housing.receiveShadow = true;
  group.add(housing);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(hw * 2.2, 0.3, hw * 2.2), M.grating);
  roof.position.y = apexTop + 0.15;
  group.add(roof);
  rails.railing(corners(apexTop + 0.3, hw * 1.1), 1.0, true);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.25, hw * 2), M.grating);
  floor.position.y = apexBase + 0.1;
  group.add(floor);
  // positioner (focus/tilt) actuator column
  const act = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.2, 24), M.machinery);
  act.position.y = apexBase - 0.5;
  group.add(act);
  // cables / waveguide runs hanging from the cabin down to the feed deck
  for (const x of [-2.6, 2.6]) qp.tube(v3(x, apexBase, -0.4), v3(x * 0.7, V0 + 1.2, -0.4), 0.09);

  // ---------- subreflector: a ~6 m bowl hanging just under the apex cabin ----------
  const RS = 3.1;
  const subRimY = apexBase - 0.6;
  const subVtxY = subRimY - 2.3;
  const kk = (subRimY - subVtxY) / (RS * RS);
  const subPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const r = (i / 24) * RS;
    subPts.push(new THREE.Vector2(r, subVtxY + kk * r * r));
  }
  subPts.push(new THREE.Vector2(RS, subRimY + 0.3));
  subPts.push(new THREE.Vector2(0.01, subRimY + 0.6));
  const sub = new THREE.Mesh(new THREE.LatheGeometry(subPts, 72), M.sub);
  sub.castShadow = sub.receiveShadow = true;
  group.add(sub);
  const subRim = new THREE.Mesh(new THREE.TorusGeometry(RS, 0.14, 8, 72), M.ribSteel);
  subRim.rotation.x = Math.PI / 2;
  subRim.position.y = subRimY + 0.15;
  group.add(subRim);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    qp.tube(v3(RS * 0.92 * Math.cos(a), subRimY + 0.3, RS * 0.92 * Math.sin(a)), v3(hw * 0.8 * Math.cos(a), apexBase, hw * 0.8 * Math.sin(a)), 0.14);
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
    const a = q * 90 * DEG;
    const l = new THREE.Mesh(lampGeo, M.warning);
    l.position.set(R_DISH * Math.cos(a), RIM_Y + 0.4, R_DISH * Math.sin(a));
    group.add(l);
    lights.push(l);
  }

  steel.build(group);
  heavy.build(group);
  lace.build(group);
  rust.build(group);
  qp.build(group);
  qlace.build(group);
  rails.build(group, false);

  const apex = new THREE.Object3D();
  apex.position.set(0, apexTop + 1.5, 0);
  group.add(apex);
  return { lights, apex, apexBase: subVtxY };
}

/** Square-section lattice truss (four chords, X-laced faces) tapering from wa to wb. */
function squareTruss(chords: Members, lace: Members, a: THREE.Vector3, b: THREE.Vector3, wa: number, wb: number, chord: number, lc: number, bay: number, hint: THREE.Vector3) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  d.normalize();
  const u = new THREE.Vector3().crossVectors(d, hint).normalize();
  const v = new THREE.Vector3().crossVectors(d, u).normalize();
  const n = Math.max(1, Math.round(len / bay));
  const ring = (i: number) => {
    const t = i / n;
    const c = new THREE.Vector3().lerpVectors(a, b, t);
    const h = (wa + (wb - wa) * t) / 2;
    return [
      c.clone().addScaledVector(u, h).addScaledVector(v, h),
      c.clone().addScaledVector(u, -h).addScaledVector(v, h),
      c.clone().addScaledVector(u, -h).addScaledVector(v, -h),
      c.clone().addScaledVector(u, h).addScaledVector(v, -h),
    ];
  };
  let prev = ring(0);
  for (let i = 1; i <= n; i++) {
    const cur = ring(i);
    for (let k = 0; k < 4; k++) {
      chords.beam(prev[k], cur[k], chord);
      lace.tube(cur[k], cur[(k + 1) % 4], lc);
      lace.tube(prev[k], cur[(k + 1) % 4], lc);
      lace.tube(prev[(k + 1) % 4], cur[k], lc);
    }
    prev = cur;
  }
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
