import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noiseTexture, roomTextures } from '../model/materials';

// ---------- value noise ----------
function hash(x: number, y: number) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
function vnoise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x: number, y: number, oct = 5) {
  let s = 0;
  let a = 0.5;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x, y);
    x *= 2.03;
    y *= 2.03;
    a *= 0.5;
  }
  return s;
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function terrainHeight(x: number, z: number) {
  const d = Math.hypot(x, z);
  let h = (fbm(x / 60, z / 60, 3) - 0.5) * 2.2 * smooth(70, 220, d);
  h += (fbm(x / 420 + 10, z / 420, 5) - 0.35) * 70 * smooth(280, 1800, d);
  const ridge = 1 - Math.abs(fbm(x / 900 - 3, z / 900 + 7, 5) * 2 - 1);
  h += ridge * ridge * 420 * smooth(2200, 4200, d);
  return Math.max(h, -2);
}

const SITE_MASK = (x: number, z: number) => Math.hypot(x, z) > 62 && !(x > 40 && x < 160 && z > 10 && z < 110) && Math.abs(z - 0.45 * x) > 8;

export class Environment {
  readonly sky = new Sky();
  readonly key = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xbfd8ff, 0x8a7458, 0.8);
  private stars: THREE.Points;
  private starMat: THREE.ShaderMaterial;
  readonly moon: THREE.Mesh;
  private moonMat: THREE.ShaderMaterial;
  private pmrem: THREE.PMREMGenerator;
  private envScene = new THREE.Scene();
  private envSky = new Sky();
  private envRT?: THREE.WebGLRenderTarget;
  private lastEnvSun = new THREE.Vector3(9, 9, 9);
  private fog = new THREE.FogExp2(0xb8c4d0, 0.00016);
  private buildingMats: THREE.MeshStandardMaterial[] = [];
  night = 0;

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {
    scene.fog = this.fog;
    this.sky.scale.setScalar(20000);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 4.5;
    u.rayleigh.value = 1.4;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.8;
    scene.add(this.sky);
    this.envSky.scale.setScalar(500);
    this.envScene.add(this.envSky);
    this.pmrem = new THREE.PMREMGenerator(renderer);

    this.key.castShadow = true;
    const sc = this.key.shadow.camera;
    sc.left = sc.bottom = -75;
    sc.right = sc.top = 75;
    sc.near = 10;
    sc.far = 450;
    this.key.shadow.mapSize.set(4096, 4096);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.04;
    this.key.target.position.set(0, 25, 0);
    scene.add(this.key, this.key.target, this.hemi);

    // ---- stars (equatorial frame, rotated each frame) ----
    const N = 4500;
    const pos = new Float32Array(N * 3);
    const mag = new Float32Array(N);
    const col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const z = Math.random() * 2 - 1;
      const t = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      pos.set([r * Math.cos(t) * 9000, r * Math.sin(t) * 9000, z * 9000], i * 3);
      mag[i] = Math.pow(Math.random(), 7);
      const temp = Math.random();
      col.set(temp < 0.2 ? [1, 0.8, 0.6] : temp > 0.85 ? [0.75, 0.85, 1] : [1, 0.97, 0.92], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('mag', new THREE.BufferAttribute(mag, 1));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.starMat = new THREE.ShaderMaterial({
      uniforms: { uFade: { value: 0 }, uPx: { value: 1 } },
      vertexShader: `attribute float mag; varying float vM; varying vec3 vC; varying float vH; uniform float uPx;
        void main(){ vM = mag; vC = color; vec4 wp = modelMatrix*vec4(position,1.0); vH = normalize(wp.xyz).y;
          gl_Position = projectionMatrix*viewMatrix*wp; gl_PointSize = (1.2 + mag*3.5)*uPx; }`,
      fragmentShader: `uniform float uFade; varying float vM; varying vec3 vC; varying float vH;
        void main(){ vec2 d = gl_PointCoord-0.5; float a = smoothstep(0.5,0.0,length(d));
          float ext = smoothstep(-0.02, 0.12, vH);
          gl_FragColor = vec4(vC, a*uFade*(0.35+vM*1.6)*ext); }`,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.matrixAutoUpdate = false;
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -1;
    scene.add(this.stars);

    // ---- moon with correct phase from sun direction ----
    this.moonMat = new THREE.ShaderMaterial({
      uniforms: { uSun: { value: new THREE.Vector3() }, uDay: { value: 0 } },
      vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix)*normal); vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `uniform vec3 uSun; uniform float uDay; varying vec3 vN; varying vec3 vP;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
        void main(){ float l = smoothstep(-0.05, 0.25, dot(normalize(vN), uSun));
          float mare = 0.75 + 0.25*smoothstep(0.3,0.7, sin(vP.x*0.25)*sin(vP.y*0.31+1.0)*0.5+0.5);
          vec3 c = vec3(1.0,0.98,0.92)*mare*l*1.6 + vec3(0.02,0.025,0.035);
          gl_FragColor = vec4(c, mix(1.0, 0.55, uDay)); }`,
      transparent: true,
      fog: false,
      depthWrite: false,
    });
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24), this.moonMat);
    this.moon.renderOrder = 0;
    scene.add(this.moon);

    this.buildGround();
    this.buildSite();
    this.buildVegetation();
  }

  private buildGround() {
    const size = 9000;
    const seg = 320;
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    // concentrate resolution near the site
    const p = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i);
      let z = p.getZ(i);
      const d = Math.hypot(x, z);
      if (d > 0) {
        const nd = Math.pow(d / (size / 2), 1.8) * (size / 2);
        x *= nd / d;
        z *= nd / d;
      }
      const h = terrainHeight(x, z);
      p.setXYZ(i, x, h, z);
      const n = fbm(x / 35, z / 35, 4);
      const n2 = fbm(x / 300 + 4, z / 300, 3);
      const rock = smooth(30, 160, h);
      const sand = [0.77, 0.67, 0.52];
      const scrub = [0.58, 0.53, 0.4];
      const rockC = [0.47, 0.39, 0.33];
      const c = [0, 1, 2].map((k) => {
        let v = sand[k] + (scrub[k] - sand[k]) * smooth(0.45, 0.65, n2);
        v = v + (rockC[k] - v) * rock;
        const lin = v * (0.86 + n * 0.28);
        return lin * lin * 1.25; // sRGB-ish → linear
      });
      colors.set(c, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const tex = noiseTexture(512, 225, 70);
    tex.repeat.set(1400, 1400);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.97 });
    const ground = new THREE.Mesh(g, mat);
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  private buildSite() {
    const s = this.scene;
    const asphalt = new THREE.MeshStandardMaterial({ color: 0x3b3a38, roughness: 0.9, map: noiseTexture(256, 140, 60) });
    // road ribbons following terrain
    const road = (pts: [number, number][], w: number) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
      const n = 200;
      const pos: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const p = curve.getPoint(t);
        const tg = curve.getTangent(t);
        const nx = -tg.z;
        const nz = tg.x;
        for (const side of [-1, 1]) {
          const x = p.x + nx * side * w * 0.5;
          const z = p.z + nz * side * w * 0.5;
          pos.push(x, terrainHeight(x, z) + 0.12, z);
        }
        if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, asphalt);
      m.receiveShadow = true;
      s.add(m);
    };
    road(
      [
        [26, 12],
        [60, 27],
        [100, 45],
        [180, 80],
        [320, 150],
        [520, 190],
        [900, 260],
      ],
      7,
    );
    // operations building and parking
    const rt = roomTextures(10);
    const bmat = new THREE.MeshStandardMaterial({ map: rt.map, emissiveMap: rt.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.7 });
    this.buildingMats.push(bmat);
    const plain = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.8 });
    const bld = (w: number, h: number, d: number, x: number, z: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [plain, plain, plain, plain, bmat, bmat]);
      m.position.set(x, h / 2, z);
      m.rotation.y = ry;
      m.castShadow = m.receiveShadow = true;
      s.add(m);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.4, d + 0.6), new THREE.MeshStandardMaterial({ color: 0x8c8479, roughness: 0.9 }));
      roof.position.set(x, h + 0.2, z);
      roof.rotation.y = ry;
      roof.castShadow = true;
      s.add(roof);
    };
    bld(34, 6, 14, 92, 58, -0.42);
    bld(14, 4.5, 10, 128, 42, -0.42);
    bld(8, 3.5, 6, 70, 85, -0.42);
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(36, 22), asphalt);
    lot.rotation.x = -Math.PI / 2;
    lot.rotation.z = 0.42;
    lot.position.set(108, 0.1, 86);
    lot.receiveShadow = true;
    s.add(lot);
    const carCols = [0xf1f1f1, 0x2b3a55, 0x8a1d1d, 0x9aa1a6, 0x222222, 0xc9b27a];
    for (let i = 0; i < 9; i++) {
      const car = new THREE.Group();
      const cm = new THREE.MeshStandardMaterial({ color: carCols[i % carCols.length], roughness: 0.3, metalness: 0.6 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.8, 4.4), cm);
      body.position.y = 0.6;
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.6, 2.4), new THREE.MeshStandardMaterial({ color: 0x1a222a, roughness: 0.1, metalness: 0.9 }));
      top.position.set(0, 1.25, -0.2);
      car.add(body, top);
      car.traverse((o) => (o.castShadow = true));
      const a = -0.42 + Math.PI / 2;
      const along = -14 + i * 3.4;
      car.position.set(108 + Math.cos(-0.42) * along - Math.sin(-0.42) * -5, 0, 86 + Math.sin(0.42) * along + 0);
      car.rotation.y = a + (Math.random() - 0.5) * 0.06;
      s.add(car);
    }
    // perimeter fence: posts + three wires
    const R = 56;
    const nPosts = 88;
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), new THREE.MeshStandardMaterial({ color: 0x8e9396, metalness: 0.7, roughness: 0.4 }), nPosts);
    const m = new THREE.Matrix4();
    const wirePts: THREE.Vector3[][] = [[], [], []];
    for (let i = 0; i < nPosts; i++) {
      const a = (i / nPosts) * Math.PI * 2;
      const x = R * Math.cos(a);
      const z = R * Math.sin(a);
      const y = terrainHeight(x, z);
      m.makeTranslation(x, y + 1.2, z);
      post.setMatrixAt(i, m);
      wirePts.forEach((w, k) => w.push(new THREE.Vector3(x, y + 0.6 + k * 0.8, z)));
    }
    post.castShadow = true;
    s.add(post);
    for (const w of wirePts) {
      w.push(w[0].clone());
      s.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(w), new THREE.LineBasicMaterial({ color: 0x777777 })));
    }
    // fence mesh panels (faint chain-link)
    const linkTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d')!;
      x.strokeStyle = 'rgba(170,175,180,0.9)';
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(0, 0);
      x.lineTo(64, 64);
      x.moveTo(64, 0);
      x.lineTo(0, 64);
      x.stroke();
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(300, 6);
      return t;
    })();
    const fence = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, 2.2, 160, 1, true),
      new THREE.MeshStandardMaterial({ map: linkTex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5 }),
    );
    fence.position.y = 1.1;
    s.add(fence);
    // utility poles along road
    for (let i = 0; i < 14; i++) {
      const x = 70 + i * 60;
      const z = 0.27 * x + 22 + (i > 4 ? (i - 4) * 4 : 0);
      const y = terrainHeight(x, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 10, 8), new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.9 }));
      pole.position.set(x, y + 5, z);
      pole.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.15, 0.15), pole.material);
      arm.position.set(x, y + 9.4, z);
      s.add(pole, arm);
    }
  }

  private buildVegetation() {
    const s = this.scene;
    // Joshua trees
    const trunkParts: THREE.BufferGeometry[] = [];
    const leafParts: THREE.BufferGeometry[] = [];
    const tr = new THREE.CylinderGeometry(0.22, 0.34, 2.6, 7);
    tr.translate(0, 1.3, 0);
    trunkParts.push(tr);
    const branches = [
      [0.9, 0.5, 0.4],
      [-0.8, 0.6, -0.3],
      [0.1, 0.7, -0.9],
      [-0.3, 0.9, 0.7],
    ];
    for (const [bx, by, bz] of branches) {
      const len = 1.6;
      const b = new THREE.CylinderGeometry(0.12, 0.18, len, 6);
      b.translate(0, len / 2, 0);
      const dir = new THREE.Vector3(bx, by * 1.6, bz).normalize();
      b.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
      b.translate(0, 2.4, 0);
      trunkParts.push(b);
      const tip = new THREE.Vector3(0, 2.4, 0).addScaledVector(dir, len);
      const leaf = new THREE.IcosahedronGeometry(0.55, 0);
      leaf.scale(1, 1.25, 1);
      leaf.translate(tip.x, tip.y + 0.2, tip.z);
      leafParts.push(leaf);
    }
    const trunkGeo = mergeGeometries(trunkParts.map((g) => g.toNonIndexed()));
    const leafGeo = mergeGeometries(leafParts.map((g) => g.toNonIndexed()));
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5a45, roughness: 1, map: noiseTexture(64, 170, 120) });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x55663a, roughness: 0.9, flatShading: true });
    const nT = 260;
    const tI = new THREE.InstancedMesh(trunkGeo, trunkMat, nT);
    const lI = new THREE.InstancedMesh(leafGeo, leafMat, nT);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const p = new THREE.Vector3();
    let n = 0;
    while (n < nT) {
      const a = Math.random() * Math.PI * 2;
      const d = 70 + Math.pow(Math.random(), 1.4) * 1100;
      const x = d * Math.cos(a);
      const z = d * Math.sin(a);
      if (!SITE_MASK(x, z)) continue;
      const k = 0.7 + Math.random() * 0.9;
      m.compose(p.set(x, terrainHeight(x, z) - 0.1, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.3), sc.set(k, k * (0.8 + Math.random() * 0.5), k));
      tI.setMatrixAt(n, m);
      lI.setMatrixAt(n, m);
      n++;
    }
    tI.castShadow = lI.castShadow = true;
    s.add(tI, lI);

    // creosote bushes and rocks
    const bushGeo = new THREE.IcosahedronGeometry(1, 1);
    bushGeo.scale(1, 0.55, 1);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x6f7445, roughness: 1, flatShading: true });
    const nB = 2600;
    const bI = new THREE.InstancedMesh(bushGeo, bushMat, nB);
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a7563, roughness: 0.95, flatShading: true });
    const nR = 700;
    const rI = new THREE.InstancedMesh(rockGeo, rockMat, nR);
    const place = (mesh: THREE.InstancedMesh, count: number, minD: number, maxD: number, sMin: number, sMax: number, sink: number) => {
      let i = 0;
      while (i < count) {
        const a = Math.random() * Math.PI * 2;
        const d = minD + Math.pow(Math.random(), 1.6) * (maxD - minD);
        const x = d * Math.cos(a);
        const z = d * Math.sin(a);
        if (!SITE_MASK(x, z)) continue;
        const k = sMin + Math.random() * (sMax - sMin);
        q.setFromEuler(new THREE.Euler(Math.random() * 0.4, Math.random() * 6.3, Math.random() * 0.4));
        m.compose(p.set(x, terrainHeight(x, z) - k * sink, z), q, sc.set(k * (0.8 + Math.random() * 0.5), k, k * (0.8 + Math.random() * 0.5)));
        mesh.setMatrixAt(i++, m);
      }
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      s.add(mesh);
    };
    place(bI, nB, 60, 1400, 0.4, 1.3, 0.15);
    place(rI, nR, 62, 1500, 0.2, 1.6, 0.45);
  }

  /** sunDir/moonDir: unit vectors in world space. */
  update(sunDir: THREE.Vector3, moonDir: THREE.Vector3, eqToWorld: number[][], pixelRatio: number) {
    const sunEl = Math.asin(sunDir.y) * (180 / Math.PI);
    const day = smooth(-8, 6, sunEl);
    this.night = 1 - smooth(-10, 0, sunEl);
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(sunDir);
    this.envSky.material.uniforms.sunPosition.value.copy(sunDir);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG'] as const) this.envSky.material.uniforms[k].value = u[k].value;

    // key light: sun by day, moon at night
    const moonUp = smooth(-2, 8, Math.asin(moonDir.y) * (180 / Math.PI));
    const useMoon = sunEl < -4;
    const dir = useMoon ? moonDir : sunDir;
    this.key.position.copy(this.key.target.position).addScaledVector(dir, 220);
    const warm = smooth(0, 20, sunEl);
    if (useMoon) {
      this.key.color.setRGB(0.6, 0.7, 1.0);
      this.key.intensity = 0.25 * moonUp;
    } else {
      this.key.color.setRGB(1, 0.72 + 0.26 * warm, 0.5 + 0.45 * warm);
      this.key.intensity = 3.2 * smooth(-3, 4, sunEl);
    }
    this.hemi.intensity = 0.06 + 0.45 * day;
    this.hemi.color.setRGB(0.55 + 0.2 * day, 0.65 + 0.2 * day, 1);

    const fogDay = new THREE.Color(0xc4ccd2);
    const fogDusk = new THREE.Color(0xd09a72);
    const fogNight = new THREE.Color(0x0b1120);
    const fc = fogNight.clone().lerp(fogDusk, smooth(-10, 0, sunEl)).lerp(fogDay, smooth(2, 18, sunEl));
    this.fog.color.copy(fc);
    this.renderer.toneMappingExposure = 0.42 + 0.6 * this.night;

    this.starMat.uniforms.uFade.value = this.night;
    this.starMat.uniforms.uPx.value = pixelRatio;
    const R = eqToWorld;
    this.stars.matrix.set(R[0][0], R[0][1], R[0][2], 0, R[1][0], R[1][1], R[1][2], 0, R[2][0], R[2][1], R[2][2], 0, 0, 0, 0, 1);
    this.stars.matrixWorldNeedsUpdate = true;

    this.moon.position.copy(moonDir).multiplyScalar(4600);
    this.moonMat.uniforms.uSun.value.copy(sunDir);
    this.moonMat.uniforms.uDay.value = day;
    this.moon.visible = moonDir.y > -0.05;

    for (const b of this.buildingMats) b.emissiveIntensity = this.night * 1.2;

    if (this.lastEnvSun.distanceTo(sunDir) > 0.02) {
      this.lastEnvSun.copy(sunDir);
      this.envRT?.dispose();
      this.envRT = this.pmrem.fromScene(this.envScene, 0, 1, 2000);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 0.1 + 0.6 * day;
    }
  }
}
