import * as THREE from 'three';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, base: number, spread: number, alpha = 0.5) {
  for (let i = 0; i < n; i++) {
    const v = base + (Math.random() - 0.5) * spread;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    const s = Math.random() * 2 + 0.5;
    ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

/** Board-formed concrete with pour lines, stains, windows and a door. Returns colour + emissive (lit windows). */
export function pedestalTextures() {
  const W = 2048;
  const H = 512;
  const [c, x] = canvas(W, H);
  const [e, ex] = canvas(W, H);
  x.fillStyle = '#b8b3aa';
  x.fillRect(0, 0, W, H);
  speckle(x, W, H, 60000, 175, 60, 0.35);
  // formwork boards
  for (let y = 0; y < H; y += 16) {
    x.fillStyle = `rgba(90,85,78,${0.08 + Math.random() * 0.06})`;
    x.fillRect(0, y, W, 1);
  }
  // pour lifts
  for (let y = 0; y < H; y += 128) {
    x.fillStyle = 'rgba(70,66,60,0.35)';
    x.fillRect(0, y, W, 3);
  }
  // vertical panel joints
  for (let i = 0; i < 32; i++) {
    x.fillStyle = 'rgba(80,75,70,0.25)';
    x.fillRect((i * W) / 32, 0, 2, H);
  }
  // rain streaks
  for (let i = 0; i < 260; i++) {
    const sx = Math.random() * W;
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(60,55,50,0.18)');
    g.addColorStop(1, 'rgba(60,55,50,0)');
    x.fillStyle = g;
    x.fillRect(sx, Math.random() * 40, 1 + Math.random() * 3, H * (0.3 + Math.random() * 0.6));
  }
  // dust at base
  const dg = x.createLinearGradient(0, H * 0.8, 0, H);
  dg.addColorStop(0, 'rgba(160,125,85,0)');
  dg.addColorStop(1, 'rgba(160,125,85,0.55)');
  x.fillStyle = dg;
  x.fillRect(0, H * 0.8, W, H * 0.2);
  ex.fillStyle = '#000';
  ex.fillRect(0, 0, W, H);
  // window bands (two floors), skipping some sectors
  for (const row of [0.22, 0.52]) {
    for (let i = 0; i < 32; i++) {
      if (i % 4 === 3) continue;
      const wx = (i * W) / 32 + 14;
      const wy = H * row;
      x.fillStyle = '#2b3438';
      x.fillRect(wx, wy, 36, 40);
      x.fillStyle = 'rgba(150,180,200,0.35)';
      x.fillRect(wx + 2, wy + 2, 14, 36);
      x.fillStyle = '#6d6b66';
      x.fillRect(wx - 2, wy + 40, 40, 4);
      if (Math.random() < 0.55) {
        ex.fillStyle = Math.random() < 0.5 ? '#ffd9a0' : '#cfe6ff';
        ex.fillRect(wx, wy, 36, 40);
      }
    }
  }
  // doors
  for (const dx of [0.02, 0.5]) {
    x.fillStyle = '#5b6066';
    x.fillRect(W * dx, H * 0.7, 52, 154);
    x.fillStyle = '#3d4246';
    x.fillRect(W * dx + 25, H * 0.7, 2, 154);
    ex.fillStyle = '#ffe2b0';
    ex.fillRect(W * dx + 10, H * 0.66, 32, 10);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const emissive = new THREE.CanvasTexture(e);
  emissive.colorSpace = THREE.SRGBColorSpace;
  return { map, emissive };
}

export function noiseTexture(size = 256, base = 128, spread = 90, tint: [number, number, number] = [1, 1, 1]) {
  const [c, x] = canvas(size, size);
  const img = x.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = base + (Math.random() - 0.5) * spread;
    img.data[i * 4] = v * tint[0];
    img.data[i * 4 + 1] = v * tint[1];
    img.data[i * 4 + 2] = v * tint[2];
    img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Steel floor grating texture. */
function gratingTexture() {
  const [c, x] = canvas(128, 128);
  x.fillStyle = '#4a4d50';
  x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#7d8286';
  for (let i = 0; i < 128; i += 8) x.fillRect(i, 0, 3, 128);
  for (let i = 0; i < 128; i += 32) x.fillRect(0, i, 128, 2);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Windowed equipment-room siding with emissive lit windows. */
export function roomTextures(cols = 6) {
  const [c, x] = canvas(512, 128);
  const [e, ex] = canvas(512, 128);
  x.fillStyle = '#e4e2dc';
  x.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 512; i += 8) {
    x.fillStyle = 'rgba(0,0,0,0.06)';
    x.fillRect(i, 0, 1, 128);
  }
  ex.fillStyle = '#000';
  ex.fillRect(0, 0, 512, 128);
  for (let i = 0; i < cols; i++) {
    const wx = 20 + i * (472 / cols);
    x.fillStyle = '#26323a';
    x.fillRect(wx, 38, 40, 34);
    x.fillStyle = 'rgba(170,200,220,0.3)';
    x.fillRect(wx + 3, 40, 12, 30);
    ex.fillStyle = '#ffdcae';
    if (Math.random() < 0.7) ex.fillRect(wx, 38, 40, 34);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissive = new THREE.CanvasTexture(e);
  emissive.colorSpace = THREE.SRGBColorSpace;
  return { map, emissive };
}

export type Mats = ReturnType<typeof createMaterials>;

export function createMaterials() {
  const ped = pedestalTextures();
  const room = roomTextures();
  const grate = gratingTexture();
  grate.repeat.set(10, 10);
  const steelNoise = noiseTexture(128, 235, 18);
  return {
    whiteSteel: new THREE.MeshStandardMaterial({ color: 0xd9d8d2, roughness: 0.6, metalness: 0.15, map: steelNoise }),
    ribSteel: new THREE.MeshStandardMaterial({ color: 0xb4aea4, roughness: 0.75, metalness: 0.15, map: noiseTexture(128, 230, 40, [1, 0.96, 0.9]) }),
    rust: new THREE.MeshStandardMaterial({ color: 0xa79a8b, roughness: 0.85, metalness: 0.1, map: noiseTexture(256, 220, 60, [1, 0.93, 0.85]), side: THREE.DoubleSide }),
    panel: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.32,
      metalness: 0.35,
      side: THREE.DoubleSide,
      envMapIntensity: 0.8,
    }),
    sub: new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.18, metalness: 0.6, side: THREE.DoubleSide }),
    machinery: new THREE.MeshStandardMaterial({ color: 0x6f7a82, roughness: 0.45, metalness: 0.55 }),
    gear: new THREE.MeshStandardMaterial({ color: 0x8a8d8f, roughness: 0.32, metalness: 0.85 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: 0x3a3e42, roughness: 0.5, metalness: 0.6 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xe0b020, roughness: 0.5, metalness: 0.2 }),
    feed: new THREE.MeshStandardMaterial({ color: 0xf0efe8, roughness: 0.45, metalness: 0.1 }),
    feedCap: new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.7, metalness: 0.1 }),
    concrete: new THREE.MeshStandardMaterial({
      map: ped.map,
      emissiveMap: ped.emissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0,
      roughness: 0.92,
      metalness: 0,
    }),
    plainConcrete: new THREE.MeshStandardMaterial({ color: 0xaaa59c, roughness: 0.95, map: noiseTexture(256, 200, 50) }),
    room: new THREE.MeshStandardMaterial({
      map: room.map,
      emissiveMap: room.emissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0,
      roughness: 0.6,
      metalness: 0.2,
    }),
    roomPlain: new THREE.MeshStandardMaterial({ color: 0xe2e0da, roughness: 0.6, metalness: 0.2 }),
    grating: new THREE.MeshStandardMaterial({ map: grate, roughness: 0.7, metalness: 0.6 }),
    warning: new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a10, emissiveIntensity: 2 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1d2a33, roughness: 0.1, metalness: 0.8 }),
  };
}
