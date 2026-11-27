import type { Target } from '../sim/targets';

export type CamMode = 'orbit' | 'ground' | 'apex' | 'rim' | 'boresight';
export type SkyMode = 'auto' | 'day' | 'night';
const SKY_LABEL: Record<SkyMode, string> = { auto: '◐ Auto', day: '☀ Day', night: '☾ Night' };

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

export const fmtAz = (a: number) => (((a % 360) + 360) % 360).toFixed(2).padStart(6, '0') + '°';
export const fmtEl = (e: number) => e.toFixed(2).padStart(5, '0') + '°';

function fmtBytes(b: number) {
  const u = ['B', 'kB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (b >= 1000 && i < u.length - 1) {
    b /= 1000;
    i++;
  }
  return `${b.toFixed(i ? 2 : 0)} ${u[i]}`;
}

function fmtRate(bps: number) {
  if (bps >= 1e6) return `${(bps / 1e6).toFixed(1)} Mbps`;
  if (bps >= 1e3) return `${(bps / 1e3).toFixed(1)} kbps`;
  return `${bps.toFixed(0)} bps`;
}

function fmtLight(sec: number) {
  if (sec < 120) return `${sec.toFixed(1)} s`;
  if (sec < 7200) return `${(sec / 60).toFixed(1)} min`;
  return `${(sec / 3600).toFixed(2)} h`;
}

export interface HudCallbacks {
  select(t: Target): void;
  setTrack(on: boolean): void;
  stow(): void;
  setCam(m: CamMode): void;
  setSpeed(x: number): void;
  setRates(real: boolean): void;
  setBeam(real: boolean): void;
  setShowBeam(on: boolean): void;
  setCmdAz(v: number): void;
  setCmdEl(v: number): void;
  jog(axis: 'az' | 'el', dir: number, on: boolean): void;
  setTimeOffset(hours: number): void;
  setSky(m: SkyMode): void;
}

export class Hud {
  root = h('div', 'hud');
  private clock = h('div', 'clock');
  private list = h('div', 'tlist');
  private rows = new Map<string, HTMLElement>();
  private read = h('div', 'readout');
  private sig = h('div', 'signal');
  private sigBar = h('div', 'bar');
  private sigText = h('div', 'sigtext');
  private info = h('div', 'tinfo');
  private trackBtn = h('button', 'btn track', 'TRACK');
  private azSlider = h('input') as HTMLInputElement;
  private elSlider = h('input') as HTMLInputElement;
  private wrap = h('div', 'wrap');
  private wrapDot = h('div', 'wrapdot');
  private reticle = h('div', 'reticle');
  private toast = h('div', 'toast');
  private toastTimer = 0;
  private camBtns = new Map<CamMode, HTMLElement>();
  private speedBtns = new Map<number, HTMLElement>();
  private selName = h('span', 'psel');
  private skyBtn = h('button', 'btn sm skybtn', SKY_LABEL.auto);
  private sky: SkyMode = 'auto';
  private bot = h('div', 'panel bottom');
  /** Called whenever the HUD's footprint changes (panel collapsed, resized, hidden). */
  onLayout = () => {};

  constructor(parent: HTMLElement, targets: Target[], private cb: HudCallbacks) {
    parent.appendChild(this.root);
    parent.appendChild(this.reticle);
    this.reticle.innerHTML = '<div class="ring"></div><div class="cross h"></div><div class="cross v"></div><div class="rlabel">BORESIGHT · HPBW ring</div>';
    parent.appendChild(this.toast);

    const compact = Hud.compact();
    // top stack: left column (title, cameras) + targets; flows into one column on phones
    const stack = h('div', 'stack');
    const lcol = h('div', 'lcol');
    stack.appendChild(lcol);
    this.root.appendChild(stack);

    // ---- top-left: title + clock + time controls ----
    const top = h('div', 'panel top');
    const thead = h('div', 'thead');
    const title = h('div', 'title', 'RT-64 <span>DSS-14 · “Mars” 70 m</span>');
    title.title = 'Show / hide time controls';
    title.onclick = () => {
      top.classList.toggle('collapsed');
      this.onLayout();
    };
    const hide = h('button', 'btn sm hidebtn', 'Hide UI');
    hide.title = 'Hide panels (H)';
    hide.onclick = () => this.toggleUi();
    this.skyBtn.title = 'Lighting: follow the clock, or force day / night (N)';
    this.skyBtn.onclick = () => this.cycleSky();
    const tbtns = h('div', 'tbtns');
    tbtns.append(this.skyBtn, hide);
    thead.append(title, tbtns);
    top.appendChild(thead);
    top.appendChild(h('div', 'sub', 'Goldstone Deep Space Communications Complex · 35.426° N 116.889° W'));
    top.appendChild(this.clock);
    if (compact) top.classList.add('collapsed');
    const speeds = h('div', 'row');
    for (const [label, x] of [
      ['❚❚', 0],
      ['1×', 1],
      ['60×', 60],
      ['600×', 600],
      ['3600×', 3600],
    ] as [string, number][]) {
      const b = h('button', 'btn sm', label);
      b.onclick = () => {
        this.cb.setSpeed(x);
        this.markSpeed(x);
      };
      this.speedBtns.set(x, b);
      speeds.appendChild(b);
    }
    top.appendChild(speeds);
    const tRow = h('div', 'row');
    tRow.innerHTML = '<span class="lbl">Jump</span>';
    for (const [label, hrs] of [
      ['−6 h', -6],
      ['−1 h', -1],
      ['+1 h', 1],
      ['+6 h', 6],
      ['Now', 0],
    ] as [string, number][]) {
      const b = h('button', 'btn sm', label);
      b.onclick = () => this.cb.setTimeOffset(hrs);
      tRow.appendChild(b);
    }
    top.appendChild(tRow);
    lcol.appendChild(top);

    // ---- right: targets ----
    const right = h('div', 'panel right');
    const rh = h('div', 'phead', 'Targets <span class="hint">click to select · Space to track</span>');
    rh.appendChild(this.selName);
    rh.onclick = () => {
      right.classList.toggle('collapsed');
      this.onLayout();
    };
    right.appendChild(rh);
    right.appendChild(this.list);
    for (const t of targets) {
      const r = h('div', 'trow');
      r.innerHTML = `<div class="tname"><i class="k-${t.kind}"></i>${t.name}</div><div class="tpos"></div>`;
      r.onclick = () => this.cb.select(t);
      this.list.appendChild(r);
      this.rows.set(t.id, r);
    }
    right.appendChild(this.info);
    const acts = h('div', 'row');
    this.trackBtn.onclick = () => this.cb.setTrack(!this.trackBtn.classList.contains('on'));
    const stow = h('button', 'btn', 'STOW');
    stow.title = 'Point to zenith (wind stow)';
    stow.onclick = () => this.cb.stow();
    acts.append(this.trackBtn, stow);
    right.appendChild(acts);
    if (compact || window.innerWidth < window.innerHeight) right.classList.add('collapsed');
    stack.appendChild(right);

    // ---- bottom: drive console ----
    const bot = this.bot;
    bot.appendChild(this.read);
    const sliders = h('div', 'sliders');
    const mk = (label: string, s: HTMLInputElement, min: number, max: number, on: (v: number) => void) => {
      const w = h('label', 'sl');
      w.innerHTML = `<span>${label}</span>`;
      s.type = 'range';
      s.min = String(min);
      s.max = String(max);
      s.step = '0.05';
      s.oninput = () => on(parseFloat(s.value));
      w.appendChild(s);
      sliders.appendChild(w);
    };
    mk('AZ cmd', this.azSlider, -85, 445, (v) => this.cb.setCmdAz(v));
    mk('EL cmd', this.elSlider, 6, 90, (v) => this.cb.setCmdEl(v));
    bot.appendChild(sliders);
    this.wrap.innerHTML = '<span class="wl">CCW</span><span class="wr">CW</span><span class="wc">cable wrap</span>';
    this.wrap.appendChild(this.wrapDot);
    bot.appendChild(this.wrap);

    // jog pad
    const pad = h('div', 'pad');
    const jog = (label: string, axis: 'az' | 'el', dir: number, cls: string) => {
      const b = h('button', `btn jog ${cls}`, label);
      const on = (e: Event) => {
        e.preventDefault();
        this.cb.jog(axis, dir, true);
      };
      const off = () => this.cb.jog(axis, dir, false);
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointerleave', off);
      b.addEventListener('pointercancel', off);
      pad.appendChild(b);
    };
    jog('▲', 'el', 1, 'j-up');
    jog('◀', 'az', -1, 'j-left');
    jog('▶', 'az', 1, 'j-right');
    jog('▼', 'el', -1, 'j-down');
    bot.appendChild(pad);

    this.sig.append(h('div', 'slabel', 'SIGNAL'), this.sigBar, this.sigText);
    bot.appendChild(this.sig);
    this.root.appendChild(bot);

    // ---- left-bottom: cameras & options ----
    const cams = h('div', 'panel cams');
    const camRow = h('div', 'row');
    for (const [m, label] of [
      ['orbit', '1 Orbit'],
      ['ground', '2 Ground'],
      ['rim', '3 Rim'],
      ['apex', '4 Apex'],
      ['boresight', '5 Boresight'],
    ] as [CamMode, string][]) {
      const b = h('button', 'btn sm', label.replace(/^(\d) /, '<span class="kn">$1 </span>'));
      b.onclick = () => this.cb.setCam(m);
      this.camBtns.set(m, b);
      camRow.appendChild(b);
    }
    cams.appendChild(camRow);
    const opts = h('div', 'opts');
    const chk = (label: string, on: (v: boolean) => void, init = false) => {
      const l = h('label', 'chk');
      const i = h('input') as HTMLInputElement;
      i.type = 'checkbox';
      i.checked = init;
      i.onchange = () => on(i.checked);
      l.append(i, document.createTextNode(label));
      opts.appendChild(l);
    };
    chk('Real drive rates (0.25°/s)', (v) => this.cb.setRates(v));
    chk('Real X-band beam (0.032°)', (v) => this.cb.setBeam(v));
    chk('Show beam', (v) => this.cb.setShowBeam(v));
    cams.appendChild(opts);
    const help = h('div', 'help', 'WASD / arrows jog · Shift fine · Space track · double-click sky to point · drag to orbit · N day/night · H hide UI');
    cams.appendChild(help);
    lcol.appendChild(cams);
    this.markSpeed(1);

    // keep the top stack clear of the drive console, and let the scene re-frame itself
    const ro = new ResizeObserver(() => {
      this.root.style.setProperty('--console-h', `${bot.offsetHeight}px`);
      this.onLayout();
    });
    ro.observe(bot);
    ro.observe(stack);
  }

  /** Phone-sized viewport (portrait or landscape). */
  static compact() {
    return window.innerWidth <= 700 || window.innerHeight <= 500;
  }

  cycleSky() {
    const order: SkyMode[] = ['auto', 'day', 'night'];
    this.sky = order[(order.indexOf(this.sky) + 1) % order.length];
    this.skyBtn.textContent = SKY_LABEL[this.sky];
    this.skyBtn.classList.toggle('on', this.sky !== 'auto');
    this.cb.setSky(this.sky);
  }

  toggleUi() {
    const min = this.root.classList.toggle('min');
    (this.root.querySelector('.hidebtn') as HTMLElement).textContent = min ? 'Show UI' : 'Hide UI';
    this.onLayout();
  }

  /** Vertical band of the viewport not covered by HUD panels that span the screen width. */
  freeBand() {
    const H = window.innerHeight;
    if (this.root.classList.contains('min') || !(window.innerWidth <= 700)) return { top: 0, bottom: H };
    // portrait: title + cameras stack at the top, targets sit just above the drive console
    const top = (this.root.querySelector('.lcol') as HTMLElement).getBoundingClientRect().bottom;
    const right = (this.root.querySelector('.right') as HTMLElement).getBoundingClientRect().top;
    return { top, bottom: Math.min(right, this.bot.getBoundingClientRect().top) };
  }

  markSpeed(x: number) {
    this.speedBtns.forEach((b, k) => b.classList.toggle('on', k === x));
  }
  markCam(m: CamMode) {
    this.camBtns.forEach((b, k) => b.classList.toggle('on', k === m));
    this.reticle.classList.toggle('show', m === 'boresight');
  }
  setReticle(px: number) {
    const r = this.reticle.querySelector('.ring') as HTMLElement;
    const d = Math.max(6, Math.min(4000, px));
    r.style.width = r.style.height = `${d}px`;
  }

  flash(msg: string) {
    this.toast.textContent = msg;
    this.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('show'), 2600);
  }

  update(s: {
    utc: Date;
    lst: number;
    targets: Target[];
    sel?: Target;
    tracking: boolean;
    az: number;
    el: number;
    cmdAz: number;
    cmdEl: number;
    azRate: number;
    elRate: number;
    err: number;
    gain: number;
    data: number;
    rateNow: number;
    sunEl: number;
  }) {
    const u = s.utc;
    const lh = s.lst / 15;
    this.clock.innerHTML = `<b>${u.toISOString().slice(0, 10)}</b> ${u.toISOString().slice(11, 19)} UTC · LST ${String(Math.floor(lh)).padStart(2, '0')}:${String(Math.floor((lh % 1) * 60)).padStart(2, '0')} · Sun ${s.sunEl >= 0 ? '+' : ''}${s.sunEl.toFixed(0)}°`;

    for (const t of s.targets) {
      const r = this.rows.get(t.id)!;
      r.classList.toggle('sel', t === s.sel);
      r.classList.toggle('down', t.el < 6);
      (r.querySelector('.tpos') as HTMLElement).textContent = t.el < 0 ? 'below horizon' : `${fmtAz(t.az)} / ${fmtEl(t.el)}`;
    }
    if (s.sel) {
      const t = s.sel;
      const owlt = t.dist !== undefined ? `<div>One-way light time <b>${fmtLight(t.dist * 499.0048)}</b></div>` : '';
      const rate = t.kind === 'spacecraft' ? `<div>Downlink <b>${fmtRate(t.rate)}</b> · ${t.band}</div>` : `<div>Flux ≈ <b>${t.rate || '—'} Jy</b> · ${t.band}</div>`;
      this.info.innerHTML = `<div class="iname">${t.name}</div><div class="idesc">${t.info}</div>${rate}${owlt}`;
    } else this.info.innerHTML = '<div class="idesc">Select a spacecraft or radio source, then TRACK it — or point the dish yourself.</div>';
    this.trackBtn.classList.toggle('on', s.tracking);
    const sn = s.sel ? s.sel.name : '';
    if (this.selName.textContent !== sn) this.selName.textContent = sn;

    const row = (k: string, a: string, c: string, r: string) => `<div class="rr"><span>${k}</span><b>${a}</b><i>${c}</i><em>${r}</em></div>`;
    this.read.innerHTML =
      '<div class="rr hd"><span></span><b>actual</b><i>command</i><em>rate</em></div>' +
      row('AZ', fmtAz(s.az), fmtAz(s.cmdAz), `${s.azRate >= 0 ? '+' : ''}${s.azRate.toFixed(3)}°/s`) +
      row('EL', fmtEl(s.el), fmtEl(s.cmdEl), `${s.elRate >= 0 ? '+' : ''}${s.elRate.toFixed(3)}°/s`) +
      `<div class="rr err"><span>ERR</span><b>${s.sel ? (s.err < 10 ? s.err.toFixed(3) + '°' : s.err.toFixed(1) + '°') : '—'}</b><i>${s.tracking ? 'AUTOTRACK' : 'MANUAL'}</i><em></em></div>`;

    if (document.activeElement !== this.azSlider) this.azSlider.value = String(s.cmdAz);
    if (document.activeElement !== this.elSlider) this.elSlider.value = String(s.cmdEl);
    this.wrapDot.style.left = `${((s.az + 85) / 530) * 100}%`;

    const g = s.gain;
    const lock = g > 0.5;
    this.sigBar.style.setProperty('--g', String(Math.max(0.02, g)));
    this.sigBar.classList.toggle('lock', lock);
    const snr = g > 1e-6 ? (10 * Math.log10(g) + 12).toFixed(1) : '—';
    this.sigText.innerHTML = s.sel
      ? `${lock ? '<b class="lk">CARRIER LOCK</b>' : g > 0.05 ? '<b class="acq">ACQUIRING…</b>' : '<b>NO SIGNAL</b>'} · SNR ${snr} dB<br>${s.sel.kind === 'spacecraft' ? `rx ${fmtRate(s.rateNow)} · total ${fmtBytes(s.data)}` : `integrated ${fmtBytes(s.data)}`}`
      : 'no target';
  }
}
