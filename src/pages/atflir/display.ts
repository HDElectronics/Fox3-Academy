import { DeliveryVisual, type DeliveryVisualState } from '../../render/attack/deliveryVisual';
import type { LaserDeliverySession } from './delivery';
import { LGB_TRAINING_TIMING } from '../../data/fa18cLgb';
/** 3D pod view with a separate crisp instrument overlay. Owns and disposes its GPU resources. */
import { BasicShadowMap, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer, PCFShadowMap, SRGBColorSpace, ACESFilmicToneMapping } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { readTheme } from '../../ui/theme';
import { h } from '../../ui';
import { AtflirSession, FOVS, TARGETS } from './model';
import { POD_FOV, podAim, setPodCamera } from './camera';
import { AtflirRange } from './range';
import { SensorFilter } from './sensorFilter';
import { wideViewZoom } from '../../render/viewFov';
import { graphicsLevel, startLevel } from '../../render/graphics';
import { pictureDpr } from '../../render/stage';
import { RangeWorld } from './rangeWorld';

export class PodView {
  readonly el = h('div', { class: 'atflir-screen' });
  private readonly overlay = h('canvas', { class: 'atflir-instruments', 'aria-hidden': 'true' });
  private readonly scene = new Scene();
  private readonly theme = readTheme();
  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(38, 1, .001, 5);
  private readonly overview = new PerspectiveCamera(48, 1, .001, 5);
  get rangeCamera() { return this.overview; }
  private readonly orbit: OrbitControls;
  private readonly range: AtflirRange;
  /** Sky, fields and haze of the range view; made on first use, never in the sensor picture. */
  private world: RangeWorld | null = null;
  private readonly deliveryVisual: DeliveryVisual;
  private filter: SensorFilter | null = null;
  private readonly high: boolean;
  private readonly observer: ResizeObserver;
  private readonly visibility: IntersectionObserver;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private delivery: LaserDeliverySession | null = null;
  private storeDelivery: DeliveryVisualState | null = null;
  setStoreDelivery(value: DeliveryVisualState | null): void { this.storeDelivery = value; }
  setDelivery(value: LaserDeliverySession | null): void { this.delivery = value; }
  private session: AtflirSession;
  private aim = new Vector3();
  private fov = POD_FOV[0] as number;
  private nightVision = true;
  private obscured = false;
  private isOverview = false;
  private readonly sensorLights: (HemisphereLight | DirectionalLight)[] = [];
  private followBomb = true;
  private following = false;
  setFollowBomb(value: boolean): void { this.followBomb = value; }
  private width = 1;
  private height = 1;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private visible = true;
  private disposed = false;
  private contextLost = false;
  private readonly onLost = (e: Event) => { e.preventDefault(); this.contextLost = true; this.el.dataset.unavailable = 'true'; };
  private readonly onRestored = () => { this.contextLost = false; delete this.el.dataset.unavailable; this.resize(); };

  constructor(session: AtflirSession, weapon: 'gbu12' | 'gbu38' = 'gbu12', flightSeconds: number = LGB_TRAINING_TIMING.flight) {
    this.session = session; this.aim.copy(podAim(session)); this.fov = POD_FOV[session.fov]!;
    this.renderer = new WebGLRenderer({ antialias: false, logarithmicDepthBuffer: true, depth: false, alpha: false, powerPreference: 'high-performance' });
    startLevel(this.renderer);
    this.high = graphicsLevel() === 'high';
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = this.high ? PCFShadowMap : BasicShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.domElement.className = 'atflir-video';
    this.renderer.domElement.setAttribute('role', 'img');
    this.renderer.domElement.setAttribute('aria-label', '3D ATFLIR training range. Slew and change FOV with the controls.');
    this.renderer.domElement.addEventListener('webglcontextlost', this.onLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onRestored);
    this.el.append(this.renderer.domElement, this.overlay,
      h('div', { class: 'atflir-context-error', role: 'status' }, '3D image paused. Waiting for graphics to recover.'));
    this.scene.background = new Color(this.theme.earth);
    const hemi = new HemisphereLight(this.theme.skyHorizon, this.theme.earth, 1.4);
    this.scene.add(hemi);
    const sun = new DirectionalLight(this.theme.placard, 2.4);
    sun.position.set(-.25, .55, .28); sun.castShadow = true;
    sun.shadow.mapSize.setScalar(this.high ? 2048 : 1024);
    sun.shadow.camera.left = -.48; sun.shadow.camera.right = .48;
    sun.shadow.camera.top = .48; sun.shadow.camera.bottom = -.48;
    sun.shadow.camera.near = .05; sun.shadow.camera.far = 2;
    sun.shadow.bias = -.00015; sun.shadow.normalBias = .0008;
    this.scene.add(sun, sun.target);
    this.sensorLights.push(hemi, sun);
    this.range = new AtflirRange(this.theme, () => { if (!this.disposed) this.renderer.shadowMap.needsUpdate = true; });
    this.range.scale.setScalar(.001); this.scene.add(this.range);
    this.deliveryVisual = new DeliveryVisual(this.theme, weapon, flightSeconds); this.scene.add(this.deliveryVisual);
    this.renderer.shadowMap.needsUpdate = true;
    this.overview.position.set(.32, .28, .36);
    this.orbit = new OrbitControls(this.overview, this.renderer.domElement);
    this.orbit.target.set(0, 0, 0); this.orbit.enableDamping = true;
    this.orbit.minDistance = .12; this.orbit.maxDistance = 1;
    this.orbit.maxPolarAngle = Math.PI * .46; this.orbit.enabled = false;
    this.orbit.update();
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(this.el);
    this.visibility = new IntersectionObserver(entries => { this.visible = entries.at(-1)?.isIntersecting ?? true; });
    this.visibility.observe(this.el);
    const tick = (now: number) => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(tick);
      if ((!this.high && now - this.last < 32) || !this.visible || document.hidden || this.contextLost) return;
      const dt = Math.min(.1, (now - this.last) / 1000); this.last = now;
      this.render(dt, now / 1000);
    };
    this.raf = requestAnimationFrame(tick);
  }

  update(session: AtflirSession, nightVision: boolean, overview: boolean, snap = false, deferRender = false): void {
    this.session = session; this.nightVision = nightVision; this.isOverview = overview;
    this.orbit.enabled = overview; this.el.dataset.view = overview ? 'range' : 'pod';
    this.range.setObscured(session.obscured); this.range.setInfrared(session.ir && !overview);
    this.showWorld(overview);
    // Obstruction and channel changes are rare; refresh static shadows only on user actions.
    if (this.obscured !== session.obscured) this.renderer.shadowMap.needsUpdate = true;
    this.obscured = session.obscured;
    if (snap || this.reducedMotion) { this.aim.copy(podAim(session)); this.fov = POD_FOV[session.fov]!; }
    if (!deferRender) this.render(snap ? 1 : 0, 0);
  }
  /** The range view uses the shared world (sky, sun, fields, haze); the sensor picture keeps its own ground and light. */
  private showWorld(on: boolean): void {
    if (on === (this.world?.visible ?? false)) return;
    this.world ??= new RangeWorld(this.renderer, this.scene, this.overview, this.theme);
    this.world.visible = on;
    this.range.setBareGround(!on);
    for (const l of this.sensorLights) l.visible = !on;
    if (!on) this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.needsUpdate = true;
  }
  private resize(): void {
    if (this.disposed || this.contextLost) return;
    this.width = Math.max(1, this.el.clientWidth); this.height = Math.max(1, this.el.clientHeight);
    this.dpr = pictureDpr(this.width, this.height, Math.min(1.5, devicePixelRatio || 1), graphicsLevel());
    this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(this.width, this.height, false);
    this.overlay.width = Math.floor(this.width * this.dpr); this.overlay.height = Math.floor(this.height * this.dpr);
    this.camera.aspect = this.width / this.height; this.overview.aspect = this.camera.aspect;
    // A wide range view keeps a sane horizontal field instead of stretching (render/viewFov.ts, as the Stage does).
    this.camera.zoom = this.overview.zoom = wideViewZoom(this.camera.aspect);
    this.overview.updateProjectionMatrix(); this.render(1, 0);
  }
  private render(dt: number, time: number): void {
    if (this.disposed || this.contextLost) return;
    const s = this.session;
    const a = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 14);
    this.aim.lerp(podAim(s), a); this.fov += (POD_FOV[s.fov]! - this.fov) * a;
    setPodCamera(this.camera, this.aim, this.fov);
    this.deliveryVisual.update(this.storeDelivery ?? this.delivery, s, dt, this.isOverview ? this.world?.impacts : undefined);
    if (this.isOverview) {
      const active = this.followBomb && this.deliveryVisual.label !== '';
      this.orbit.minDistance = active ? .02 : .12;
      if (active) {
        const point = this.deliveryVisual.positionCue;
        const offset = (this.storeDelivery ?? this.delivery)?.phase === 'flight' ? new Vector3(.026,.016,.038) : new Vector3(.075,.055,.09);
        this.overview.position.copy(point).add(offset); this.orbit.target.copy(point); this.orbit.enabled = false;
      } else if (this.following) {
        this.overview.position.set(.32,.28,.36); this.orbit.target.set(0,0,0);
      }
      this.following = active; this.orbit.enabled = !active; this.orbit.update();
    }
    if (this.isOverview) {
      this.world?.render(this.reducedMotion || dt === 1 ? 0 : dt);
    } else {
      this.filter ??= new SensorFilter(this.renderer, this.theme);
      this.filter.render(this.scene, this.camera, {
        infrared: s.ir, whiteHot: s.whiteHot, nightVision: this.nightVision,
        time: this.reducedMotion ? 0 : time,
      });
    }
    this.drawInstruments();
  }
  private drawInstruments(): void {
    const c = this.overlay.getContext('2d'); if (!c) return;
    const w = this.width, h = this.height, s = this.session, t = this.theme;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, w, h);
    c.strokeStyle = t.sym; c.fillStyle = t.sym;
    c.shadowColor = t.screen; c.shadowBlur = 4; c.lineWidth = 1.25;
    c.font = `14px ${t.fontMono}`; c.textAlign = 'left';
    const text = (v: string, x: number, y: number) => {
      if (this.isOverview) { // a dark plate: the range view has bright sky and concrete behind its labels
        const m = c.measureText(v), left = c.textAlign === 'center' ? x - m.width / 2 : x;
        c.save(); c.shadowBlur = 0; c.globalAlpha = .8; c.fillStyle = t.screen;
        c.fillRect(left - 5, y - m.actualBoundingBoxAscent - 4, m.width + 10, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + 8); c.restore();
      }
      c.fillText(v, x, y);
    };
    if (this.isOverview) {
      text('TRAINING RANGE', 24, 34);
      c.font = `11px ${t.fontMono}`; text('Bomb enlarged ×4 · illustrative path / impact', 24, 54);
      if (this.deliveryVisual.label) {
        const p = this.deliveryVisual.positionCue.clone().project(this.overview);
        const x = (p.x + 1) * w / 2, y = (1 - p.y) * h / 2;
        c.strokeStyle = t.caution; c.fillStyle = t.caution;
        c.beginPath(); c.arc(x,y,11,0,Math.PI*2); c.stroke();
        c.textAlign = 'center'; text(this.deliveryVisual.label, Math.max(100,Math.min(w-110,x)), Math.max(78,y-20));
        c.textAlign = 'left'; c.strokeStyle = t.sym; c.fillStyle = t.sym;
      }
      c.font = `12px ${t.fontMono}`; text(this.following ? 'FOLLOW BOMB · select Range camera to orbit' : 'Drag to orbit · scroll to zoom', 24, h - 24);
      for (const truck of TARGETS) {
        if (truck.id === 'assigned' && ((this.storeDelivery ?? this.delivery)?.phase === 'hit')) continue;
        const p = new Vector3(truck.x * .001, .007, truck.y * .001).project(this.overview);
        if (p.z > 1 || Math.abs(p.x) > .9 || Math.abs(p.y) > .9) continue;
        const x = (p.x + 1) * w / 2, y = (1 - p.y) * h / 2;
        c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.stroke();
        c.textAlign = 'center'; text(truck.id === 'assigned' ? 'ASSIGNED TRUCK' : 'OTHER TRUCK', x, y - 13);
      }
      return;
    }
    text(FOVS[s.fov]!, 24, 34); text(s.ir ? `IR  ${s.whiteHot ? 'WHT' : 'BLK'}` : 'TV', 24, 55);
    c.textAlign = 'right'; text(s.focused ? 'TDC ◇' : 'NO TDC', w - 24, 34);
    if (this.delivery) {
      const d = this.delivery;
      text(`LTDC ${d.laserCode}`, w - 24, 58);
      text(d.armed ? 'L ARM' : 'L SAFE', w - 24, 82);
      if (d.cue) text(`${d.cue} ${Math.ceil(d.cueTime)}`, w - 24, 106);
      c.textAlign = 'left'; text(d.laserOn ? 'LASING · TRAINING' : 'LASER OFF', 24, 82);
      c.textAlign = 'right';
    }
    text('A/G', w - 24, h - 26); c.textAlign = 'left'; text('OPR', 24, h - 26);
    c.textAlign = 'center'; text(s.mode === 'AUTO' && !s.tracked ? 'INR AUTO' : s.mode, w / 2, h - 26);
    const cx = w / 2, cy = h / 2;
    if (s.mode === 'AUTO' && s.tracked) {
      // A ground-referenced gate fitted to the actual 8 m visual, not the old diagram rectangle.
      const truck = TARGETS.find(t => t.id === s.tracked)!;
      const p = new Vector3(truck.x * .001, .0018, truck.y * .001).project(this.camera);
      const x = (p.x + 1) * w / 2, y = (1 - p.y) * h / 2;
      const radius = Math.max(12, Math.min(w * .22, h * .003 / (2 * Math.tan(this.camera.getEffectiveFOV() * Math.PI / 360) * this.camera.position.distanceTo(this.aim))));
      this.corners(c, x, y, radius * .65, radius, 10);
    } else {
      c.beginPath();
      for (const d of [-1, 1]) { c.moveTo(cx + d * 12, cy); c.lineTo(cx + d * 42, cy); c.moveTo(cx, cy + d * 12); c.lineTo(cx, cy + d * 42); }
      c.stroke();
      if (s.mode === 'SCENE') this.corners(c, cx, cy, 66, 50, 12);
    }
    c.fillRect(cx - 1, cy - 1, 2, 2);
    if (s.fov < 2) this.corners(c, cx, cy, w * .16, h * .16, 9);
  }
  private corners(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, size: number): void {
    c.beginPath();
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      c.moveTo(x + sx * (rx - size), y + sy * ry); c.lineTo(x + sx * rx, y + sy * ry); c.lineTo(x + sx * rx, y + sy * (ry - size));
    }
    c.stroke();
  }
  dispose(): void {
    if (this.disposed) return; this.disposed = true;
    cancelAnimationFrame(this.raf); this.observer.disconnect(); this.visibility.disconnect(); this.orbit.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onRestored);
    this.world?.dispose(); this.deliveryVisual.dispose(); this.range.dispose(); this.filter?.dispose();
    this.scene.traverse(o => { if (o instanceof DirectionalLight) o.shadow.dispose(); });
    this.scene.clear(); this.renderer.dispose(); this.renderer.forceContextLoss(); this.el.remove();
  }
}
