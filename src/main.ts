import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import './style.css';
import { DEG, EL_MIN, surfY, V0 } from './model/dims';
import { Telescope } from './model/Telescope';
import { equatorialToWorld, horizontal, julian, lst, moon, sun } from './sim/astro';
import { Drive } from './sim/Drive';
import { TARGETS, type Target } from './sim/targets';
import { type CamMode, Hud, type SkyMode } from './ui/Hud';
import { Environment } from './world/Environment';

const app = document.getElementById('app')!;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const labels = new CSS2DRenderer();
labels.setSize(window.innerWidth, window.innerHeight);
labels.domElement.className = 'labels';
app.appendChild(labels.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.3, 45000);
camera.position.set(118, 54, 134);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 34, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 4;
controls.maxDistance = 1200;

const env = new Environment(scene, renderer);
const tel = new Telescope();
scene.add(tel.root);
const drive = new Drive();

// ---------- sky markers ----------
const markers = new Map<string, CSS2DObject>();
for (const t of TARGETS) {
  const div = document.createElement('div');
  div.className = `marker k-${t.kind}`;
  div.innerHTML = `<div class="dot"></div><span>${t.name}</span>`;
  div.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    select(t);
  });
  const o = new CSS2DObject(div);
  scene.add(o);
  markers.set(t.id, o);
}

// ---------- state ----------
const state = {
  simMs: Date.now(),
  speed: 1,
  sel: undefined as Target | undefined,
  tracking: false,
  cam: 'orbit' as CamMode,
  sky: 'auto' as SkyMode,
  hpbw: 0.8, // game beam (deg)
  data: 0,
  jog: { az: 0, el: 0 },
  fine: false,
  prevCmd: { az: 0, el: 0 },
};

const dirFromAzEl = (az: number, el: number, out = new THREE.Vector3()) =>
  out.set(Math.cos(el * DEG) * Math.sin(az * DEG), Math.sin(el * DEG), -Math.cos(el * DEG) * Math.cos(az * DEG));

function select(t: Target) {
  state.sel = t;
  state.data = 0;
  if (t.el < 0) hud.flash(`${t.name} is below the horizon`);
  else if (t.el < EL_MIN) hud.flash(`${t.name} is below the 6° elevation limit`);
  else hud.flash(`${t.name} selected — press TRACK or Space`);
}

function setTrack(on: boolean) {
  if (on && !state.sel) {
    hud.flash('Select a target first');
    return;
  }
  state.tracking = on;
  if (on && state.sel) {
    state.prevCmd.az = Drive.unwrap(state.sel.az, drive.az.pos);
    state.prevCmd.el = state.sel.el;
  }
  if (!on) {
    drive.az.ff = drive.el.ff = 0;
  }
}

const hud = new Hud(app, TARGETS, {
  select,
  setTrack,
  stow() {
    setTrack(false);
    drive.el.cmd = 90;
    hud.flash('Stowing at zenith');
  },
  setCam,
  setSpeed: (x) => (state.speed = x),
  setRates: (real) => drive.setRates(real ? 'real' : 'fast'),
  setBeam: (real) => (state.hpbw = real ? 0.032 : 0.8),
  setShowBeam: (v) => (tel.beam.visible = v),
  setCmdAz(v) {
    setTrack(false);
    drive.az.cmd = v;
  },
  setCmdEl(v) {
    setTrack(false);
    drive.el.cmd = v;
  },
  jog(axis, dir, on) {
    if (on) setTrack(false);
    state.jog[axis] = on ? dir : state.jog[axis] === dir ? 0 : state.jog[axis];
  },
  setSky(m) {
    state.sky = m;
    hud.flash(m === 'auto' ? 'Lighting follows the simulation clock' : m === 'day' ? 'Forced daylight' : 'Forced night');
  },
  setTimeOffset(hrs) {
    if (hrs === 0) state.simMs = Date.now();
    else state.simMs += hrs * 3600e3;
  },
});

// ---------- cameras ----------
function setCam(m: CamMode) {
  state.cam = m;
  hud.markCam(m);
  const follow = m === 'apex' || m === 'rim' || m === 'boresight';
  controls.enabled = !follow;
  // follow cams tilt camera.up with the dish; orbit/ground must pivot around world-up again
  if (!follow) camera.up.set(0, 1, 0);
  fitView();
  if (m === 'orbit') {
    camera.position.set(118, 54, 134);
    controls.target.set(0, 34, 0);
  } else if (m === 'ground') {
    camera.position.set(62, 1.7, -48);
    controls.target.set(0, 34, 0);
  }
}
hud.onLayout = fitView;
setCam('orbit');

/**
 * Narrow (portrait) screens: widen the vertical FOV so the dish still fits side to side, and
 * on phones shift the projection so the scene is centred in the gap between the HUD panels.
 */
function fitView() {
  const m = state.cam;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const aspect = W / H;
  const free = m === 'orbit' || m === 'ground';
  if (m === 'boresight') camera.fov = 6;
  else if (m === 'rim' || m === 'apex') camera.fov = Math.min(90, Math.max(70, (2 * Math.atan(Math.tan(35 * DEG) / aspect)) / DEG));
  else camera.fov = Math.min(80, Math.max(45, (2 * Math.atan((Math.tan(22.5 * DEG) * 0.8) / aspect)) / DEG));
  camera.aspect = aspect;
  const band = hud.freeBand();
  const shift = free ? (band.top + band.bottom) / 2 - H / 2 : 0;
  if (Math.abs(shift) > 1) camera.setViewOffset(W, H, 0, -shift, W, H);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const _up = new THREE.Vector3();
function updateFollowCam() {
  const E = tel.elevation.matrixWorld;
  if (state.cam === 'apex') {
    camera.position.copy(_p.set(9, tel.apex.position.y + 2.5, 9).applyMatrix4(E));
    camera.lookAt(_t.set(0, V0, -2).applyMatrix4(E));
    camera.up.copy(_up.set(0, 0, -1).transformDirection(E));
    camera.lookAt(_t);
  } else if (state.cam === 'rim') {
    camera.position.copy(_p.set(0, surfY(32) + 1.7, 32).applyMatrix4(E));
    camera.up.copy(_up.set(0, 1, 0).transformDirection(E));
    camera.lookAt(_t.set(0, V0 + 9, -6).applyMatrix4(E));
  } else if (state.cam === 'boresight') {
    camera.position.copy(_p.set(0, tel.apex.position.y + 2, 0).applyMatrix4(E));
    camera.up.copy(_up.set(0, 0, -1).transformDirection(E));
    camera.lookAt(_t.set(0, tel.apex.position.y + 100, 0).applyMatrix4(E));
  }
}

// ---------- input ----------
const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'checkbox' && (e.target as HTMLInputElement).type !== 'range') return;
  const k = e.key.toLowerCase();
  keys.add(k);
  state.fine = e.shiftKey;
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd'].includes(k)) {
    setTrack(false);
    e.preventDefault();
  }
  if (k === ' ') {
    e.preventDefault();
    setTrack(!state.tracking);
  }
  const cm: Record<string, CamMode> = { '1': 'orbit', '2': 'ground', '3': 'rim', '4': 'apex', '5': 'boresight' };
  if (cm[k]) setCam(cm[k]);
  if (k === 'b') tel.beam.visible = !tel.beam.visible;
  if (k === 'h') hud.toggleUi();
  if (k === 'n') hud.cycleSky();
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
  state.fine = e.shiftKey;
});
window.addEventListener('blur', () => keys.clear());

renderer.domElement.addEventListener('dblclick', (e) => {
  const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, camera);
  const d = ray.ray.direction;
  const el = Math.asin(d.y) / DEG;
  const az = ((Math.atan2(d.x, -d.z) / DEG) % 360 + 360) % 360;
  if (el < 0) return;
  setTrack(false);
  drive.az.cmd = Drive.unwrap(az, drive.az.pos);
  drive.el.cmd = Math.max(EL_MIN, el);
  hud.flash(`Slewing to AZ ${az.toFixed(1)}°  EL ${Math.max(EL_MIN, el).toFixed(1)}°`);
});

window.addEventListener('resize', () => {
  fitView();
  renderer.setSize(window.innerWidth, window.innerHeight);
  labels.setSize(window.innerWidth, window.innerHeight);
});

// ---------- initial target: highest spacecraft in the sky ----------
{
  const jd = julian(state.simMs);
  const L = lst(jd);
  for (const t of TARGETS) Object.assign(t, horizontal(t.equ(jd), L));
  const up = TARGETS.filter((t) => t.kind === 'spacecraft').sort((a, b) => b.el - a.el)[0];
  if (up) state.sel = up;
}

// ---------- URL parameters: ?az=..&el=..&cam=apex&time=2026-11-27T04:00Z&track=vgr1 ----------
{
  const q = new URLSearchParams(location.search);
  if (q.has('time')) state.simMs = Date.parse(q.get('time')!) || state.simMs;
  if (q.has('az')) drive.az.pos = drive.az.cmd = Drive.unwrap(parseFloat(q.get('az')!), 180);
  if (q.has('el')) drive.el.pos = drive.el.cmd = Math.max(EL_MIN, parseFloat(q.get('el')!));
  if (q.has('cam')) setCam(q.get('cam') as CamMode);
  const tr = TARGETS.find((t) => t.id === q.get('track'));
  if (tr) {
    const jd = julian(state.simMs);
    Object.assign(tr, horizontal(tr.equ(jd), lst(jd)));
    state.sel = tr;
    setTrack(true);
  }
}

// ---------- loop ----------
const clock = new THREE.Clock();
const sunDir = new THREE.Vector3();
const moonDir = new THREE.Vector3();
const bore = new THREE.Vector3();
const tdir = new THREE.Vector3();
let realT = 0;

function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  realT += dt;
  const simDt = dt * state.speed;
  state.simMs += simDt * 1000;
  const jd = julian(state.simMs);
  const L = lst(jd);

  for (const t of TARGETS) {
    const e = t.equ(jd);
    const hz = horizontal(e, L);
    t.az = hz.az;
    t.el = t.id === 'moon' ? hz.el - 0.95 * Math.cos(hz.el * DEG) : hz.el; // lunar parallax
    t.dist = e.distAU;
    const m = markers.get(t.id)!;
    m.position.copy(dirFromAzEl(t.az, t.el)).multiplyScalar(5200);
    m.visible = t.el > 0;
    m.element.classList.toggle('sel', t === state.sel);
  }
  const s = horizontal(sun(jd), L);
  // day/night override only moves the light; targets and the clock keep real time
  if (state.sky === 'day') dirFromAzEl(s.el > 20 ? s.az : 160, Math.max(s.el, 48), sunDir);
  else if (state.sky === 'night') dirFromAzEl(s.el < -18 ? s.az : (s.az + 180) % 360, Math.min(s.el, -30), sunDir);
  else dirFromAzEl(s.az, s.el, sunDir);
  const mo = horizontal(moon(jd), L);
  dirFromAzEl(mo.az, mo.el - 0.95 * Math.cos(mo.el * DEG), moonDir);
  env.update(sunDir, moonDir, equatorialToWorld(L), renderer.getPixelRatio());

  // --- drive ---
  if (state.tracking && state.sel) {
    const caz = Drive.unwrap(state.sel.az, drive.az.pos);
    const cel = Math.max(EL_MIN, state.sel.el);
    if (dt > 0) {
      const daz = caz - state.prevCmd.az;
      drive.az.ff = Math.abs(daz) < 30 ? daz / dt : 0;
      drive.el.ff = (cel - state.prevCmd.el) / dt;
    }
    drive.az.cmd = caz;
    drive.el.cmd = cel;
    state.prevCmd.az = caz;
    state.prevCmd.el = cel;
  }
  const jogAz = (keys.has('a') || keys.has('arrowleft') ? -1 : 0) + (keys.has('d') || keys.has('arrowright') ? 1 : 0) + state.jog.az;
  const jogEl = (keys.has('s') || keys.has('arrowdown') ? -1 : 0) + (keys.has('w') || keys.has('arrowup') ? 1 : 0) + state.jog.el;
  const fine = state.fine ? 0.08 : 1;
  for (const [ax, j] of [
    [drive.az, jogAz],
    [drive.el, jogEl],
  ] as const) {
    if (j !== 0) {
      ax.cmd = ax.pos + Math.sign(j) * Math.max(0.02, ax.maxRate * fine * 0.6);
    } else if (ax.jogging) {
      // released: stop smoothly where we can
      ax.cmd = ax.pos + (Math.sign(ax.vel) * ax.vel * ax.vel) / (2 * ax.maxAcc);
    }
    ax.jogging = j !== 0;
  }
  drive.update(dt);
  tel.setPointing(drive.az.pos, drive.el.pos);
  tel.update(realT, env.night);

  // --- signal ---
  let gain = 0;
  let err = 180;
  let rateNow = 0;
  if (state.sel) {
    dirFromAzEl(drive.az.pos, drive.el.pos, bore);
    dirFromAzEl(state.sel.az, state.sel.el, tdir);
    err = Math.acos(Math.min(1, bore.dot(tdir))) / DEG;
    gain = state.sel.el > 0 ? Math.exp(-4 * Math.LN2 * (err / state.hpbw) ** 2) : 0;
    // terrain blockage below ~2°
    if (state.sel.el < 2) gain *= Math.max(0, state.sel.el / 2);
    const eff = Math.max(0, (gain - 0.3) / 0.7);
    if (state.sel.kind === 'spacecraft') {
      rateNow = state.sel.rate * eff;
      state.data += (rateNow / 8) * simDt;
    } else {
      rateNow = state.sel.rate * eff;
      state.data += rateNow * 4 * simDt;
    }
  }

  if (state.cam === 'boresight' || state.cam === 'apex' || state.cam === 'rim') updateFollowCam();
  else controls.update();
  if (state.cam === 'boresight') hud.setReticle((state.hpbw / camera.fov) * window.innerHeight);

  hud.update({
    utc: new Date(state.simMs),
    lst: L,
    targets: TARGETS,
    sel: state.sel,
    tracking: state.tracking,
    az: drive.az.pos,
    el: drive.el.pos,
    cmdAz: drive.az.cmd,
    cmdEl: drive.el.cmd,
    azRate: drive.az.vel,
    elRate: drive.el.vel,
    err,
    gain,
    data: state.data,
    rateNow,
    sunEl: s.el,
  });

  renderer.render(scene, camera);
  labels.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
