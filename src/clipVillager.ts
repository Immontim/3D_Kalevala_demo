// Blenderissä leivotuilla leikkeillä liikkuva kyläläinen (ensimmäisenä Louhi rumpuineen, 2026-12-14).
// Tavallinen `Villager` (folk.ts) asettaa luut koodilla; pitkä helma, sarvipäähine ja kädessä pidettävä rumpu
// menevät siinä vinoon, joten tämä hahmo soittaa GLB:n omia leikkeitä AnimationMixerilla. Liikkeen ja
// suunnan päättää kohtaaminen (`drive`), ja pään katse lisätään leikkeen päälle.
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import type { VillagerAction } from "./folk";
import { SnowVanish } from "./snowVanish";

/** GLB:n leikkeiden nimet. Kävely on paikallaan tehty silmukka, jonka jalka ei liu'u nopeudella `walkSpeed`. */
export interface ClipSet {
  idle: string;
  walk: string;
  walkSpeed: number;
  sing?: string;
  hit?: string;
  drum?: string;
  /** Manan laulu: käsien levitys (kertaliike) ja sen jälkeinen laulusilmukka. */
  manaStart?: string;
  mana?: string;
  /** Kertaliikkeiden tapahtumat: leikkeen nimi → [tapahtuma, aika s]. */
  events?: Record<string, readonly [string, number]>;
}

export interface ClipVillagerDef {
  id?: string;
  character: string;
  x: number; y: number; z: number; yaw: number;
  clips: ClipSet;
  ground?: (x: number, z: number) => number;
  /** Oliot (törmäys, puhuteltava), joiden x ja z seuraavat hahmoa. */
  follow?: { x: number; z: number }[];
}

const UP = new THREE.Vector3(0, 1, 0);
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const v1 = new THREE.Vector3();

type OneShot = "hit" | "drum" | "mana" | "scene";

export class ClipVillager {
  readonly root = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private readonly head: THREE.Object3D | null;
  private base: "idle" | "sing" | "mana" = "idle";
  private oneShot: { kind: OneShot; action: THREE.AnimationAction; fired: Set<string> } | null = null;
  private speed = 0;
  /** Kohtauksen vaihtama lepoleike (esim. siskon seisominen vapautumisen jälkeen). */
  private idle: string;
  private look = 0;
  private faceYaw: number | null = null;
  private readonly pending: string[] = [];
  vanishing = false;
  private readonly snow: SnowVanish;
  /** Viimeksi nähty kulkija: tuuli puhaltaa hänestä katsoen sivulle, jotta hiutaleet näkyvät. */
  private readonly watcher = new THREE.Vector3();
  onGone: (() => void) | null = null;

  constructor(private readonly def: ClipVillagerDef, source: THREE.Object3D, clips: readonly THREE.AnimationClip[]) {
    const model = SkeletonUtils.clone(source);
    // Vientiin jääneet apusolmut pois (Blenderin tyhjät ja vanhan tiedoston Icosphere); luut ja hahmo jäävät.
    for (const child of [...model.children]) {
      if (child.name !== "RIG" && !child.name.startsWith("char_") && !(child as THREE.Bone).isBone) child.removeFromParent();
    }
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
    });
    this.root.add(model);
    this.snow = new SnowVanish(model);
    this.root.position.set(def.x, def.y, def.z);
    this.root.rotation.y = def.yaw;
    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of clips) this.actions.set(clip.name, this.mixer.clipAction(clip));
    this.head = model.getObjectByName("head") ?? null;
    this.idle = def.clips.idle;
    this.play(this.idle, 0);
    this.current?.setEffectiveTimeScale(1);
    if (this.current) this.current.time = Math.random() * this.current.getClip().duration;
  }

  get id() { return this.def.id ?? this.def.character; }
  get x() { return this.root.position.x; }
  get z() { return this.root.position.z; }
  get yaw() { return this.root.rotation.y; }
  /** Kertaliike (lyönti tai säpsähdys) on kesken. */
  get busy() { return this.oneShot !== null; }
  get currentAction(): VillagerAction { return this.oneShot && this.oneShot.kind !== "scene" ? this.oneShot.kind : this.base; }

  /** Kohtaamisen ohjaus: paikka, suunta ja nopeus (m/s; kävelyleike nopeudesta, negatiivinen = takaperin). */
  drive(x: number, z: number, yaw: number, speed: number) {
    this.root.position.x = x;
    this.root.position.z = z;
    if (this.def.ground) this.root.position.y = this.def.ground(x, z);
    this.root.rotation.y = yaw;
    this.speed = speed;
    this.faceYaw = null;
    for (const f of this.def.follow ?? []) { f.x = x; f.z = z; }
  }

  /** Puhuteltu kääntyy puhujaan (ei kesken kertaliikkeen). */
  turnToward(x: number, z: number): boolean {
    if (this.vanishing || this.oneShot) return false;
    this.faceYaw = Math.atan2(x - this.x, z - this.z);
    return true;
  }

  setAction(action: VillagerAction) {
    if (action === "hit" || action === "drum" || action === "mana") {
      const clips = this.def.clips;
      const name = action === "hit" ? clips.hit : action === "drum" ? clips.drum : clips.manaStart;
      if (action === "mana") this.base = "mana";
      const a = name ? this.actions.get(name) : undefined;
      if (!a) return;
      a.reset();
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      this.oneShot = { kind: action, action: a, fired: new Set() };
      this.play(name!, action === "hit" ? 0.08 : 0.2);
      return;
    }
    this.base = action === "sing" && this.def.clips.sing ? "sing" : "idle";
  }

  /** Kohtauksen oma leike kerran, ja sen jälkeen lepoasento `then`. Palauttaa leikkeen keston (s), 0 = leikettä ei ole. */
  perform(name: string, then: string = this.idle): number {
    this.base = "idle";
    this.idle = then;
    const a = this.actions.get(name);
    if (!a) return 0;
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    this.oneShot = { kind: "scene", action: a, fired: new Set() };
    this.play(name, 0.2);
    return a.getClip().duration;
  }

  /** Hahmon malli (köysien piilotus). */
  part(name: string) { return this.root.getObjectByName(name) ?? null; }

  /** Kertaliikkeiden tapahtumat (esim. "strike") tämän ruudun jälkeen; lista tyhjenee. */
  takeEvents(): string[] {
    return this.pending.splice(0);
  }

  /** Hahmo jähmettyy ja hajoaa ylhäältä alas lumihiutaleiksi (snowVanish.ts). */
  startVanish() {
    this.vanishing = true;
    const away = Math.atan2(this.x - this.watcher.x, this.z - this.watcher.z) + 1.25;
    this.snow.start({ x: Math.sin(away), z: Math.cos(away) });
  }

  debug(id: string) {
    return {
      id, x: +this.x.toFixed(2), z: +this.z.toFixed(2), yaw: +this.yaw.toFixed(2), action: this.currentAction,
      clip: this.current?.getClip().name ?? null, speed: +this.speed.toFixed(2),
    };
  }

  private play(name: string, fade: number) {
    const next = this.actions.get(name);
    if (!next || next === this.current) return;
    if (next !== this.oneShot?.action) next.reset();
    next.setEffectiveWeight(1).play();
    if (this.current && fade > 0) next.crossFadeFrom(this.current, fade, false);
    else this.current?.stop();
    this.current = next;
  }

  update(dt: number, focus: THREE.Vector3 | null) {
    if (this.vanishing) {
      if (this.snow.update(dt)) { this.snow.dispose(); this.onGone?.(); }
      return;
    }
    if (focus) this.watcher.copy(focus);
    const clips = this.def.clips;
    if (this.faceYaw !== null && !this.oneShot) {
      const d = Math.atan2(Math.sin(this.faceYaw - this.yaw), Math.cos(this.faceYaw - this.yaw));
      const step = 2.4 * dt;
      this.root.rotation.y += Math.max(-step, Math.min(step, d));
      if (Math.abs(d) < 0.01) this.faceYaw = null;
    }
    const shot = this.oneShot;
    if (shot) {
      const t = shot.action.time;
      const ev = clips.events?.[shot.action.getClip().name];
      if (ev && t >= ev[1] && !shot.fired.has(ev[0])) {
        shot.fired.add(ev[0]);
        this.pending.push(ev[0]);
      }
      if (t >= shot.action.getClip().duration - 0.02 || !shot.action.isRunning()) this.oneShot = null;
    }
    if (!this.oneShot) {
      const moving = Math.abs(this.speed) > 0.05;
      const still = this.base === "sing" ? clips.sing : this.base === "mana" ? clips.mana : undefined;
      const name = moving ? clips.walk : still ?? this.idle;
      this.play(name, 0.3);
      if (moving) this.current?.setEffectiveTimeScale(this.speed / clips.walkSpeed);
      else this.current?.setEffectiveTimeScale(1);
    }
    this.mixer.update(dt);
    this.lookAt(dt, focus);
  }

  /** Pää kääntyy kulkijaan leikkeen asennon päälle (vain seisoessa levossa). */
  private lookAt(dt: number, focus: THREE.Vector3 | null) {
    let want = 0;
    if (focus && !this.oneShot && this.base === "idle" && Math.abs(this.speed) <= 0.05) {
      const dx = focus.x - this.x, dz = focus.z - this.z;
      const d = Math.hypot(dx, dz);
      let a = Math.atan2(dx, dz) - this.yaw;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      if (d < 9 && d > 0.6 && Math.abs(a) < 1.9) want = THREE.MathUtils.clamp(a, -1.0, 1.0) * 0.85;
    }
    this.look += (want - this.look) * Math.min(1, dt * 2.2);
    const head = this.head;
    if (!head?.parent || Math.abs(this.look) < 1e-4) return;
    head.parent.updateWorldMatrix(true, false);
    const up = v1.copy(UP).applyQuaternion(head.parent.getWorldQuaternion(q1).invert()).normalize();
    head.quaternion.premultiply(q2.setFromAxisAngle(up, this.look));
  }
}
