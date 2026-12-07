// Kyläläisten askareiden esineet: urhon kirves ja halottavat pölkyt pihalla sekä pikkusällin kantamat
// aihiot pajan myyntipöydälle. Liike on `folk.ts`:ssä ja rutiini `folkRoutine.ts`:ssä; tämä moduuli
// reagoi rutiinin tapahtumiin ("takeAxe", "strike", "place", "dropAxe", "take", "drop").
// Halot ja aihiot ovat koodilla tehtyjä yksinkertaisia kappaleita, eivät Blender-malleja.
import * as THREE from "three";
import { LOG, axeAxes, chopPose } from "./chopMotion";
import type { VillagerHandle } from "./folk";

const bark = new THREE.MeshStandardMaterial({ color: 0x5f4630, roughness: 0.95 });
const wood = new THREE.MeshStandardMaterial({ color: 0xcfae80, roughness: 0.85 });
const iron = new THREE.MeshStandardMaterial({ color: 0x3b3a3a, roughness: 0.5, metalness: 0.75 });

/** Maahan jäävien halkojen enimmäismäärä; vanhimmat poistuvat. */
const MAX_HALVES = 10;

function shadow<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return o;
}

function makeLog(): THREE.Mesh {
  // Ryhmät: kylki kuorta, päät puuta.
  return shadow(new THREE.Mesh(new THREE.CylinderGeometry(LOG.r, LOG.r * 1.05, LOG.h, 12), [bark, wood, wood]));
}

/** Puolikas halko: kylki ja päät kuten pölkyllä, halkaisupinta vaalea. `side` ±1 = kumpi puolisko. */
function makeHalf(side: 1 | -1): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(LOG.r, LOG.r * 1.05, LOG.h, 8, 1, false, side > 0 ? 0 : Math.PI, Math.PI), [bark, wood, wood]));
  const cut = new THREE.Mesh(new THREE.PlaneGeometry(LOG.r * 2, LOG.h), wood);
  cut.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;     // halkaisupinta osoittaa puoliskon ulkopuolelta poispäin
  g.add(cut);
  return shadow(g);
}

interface Falling { obj: THREE.Group; side: 1 | -1; t: number; from: THREE.Vector3; yaw: number; ground: number }

/**
 * Urhon halonhakkuu pölkyllä. Kirves on pölkyssä, kun urho on muualla; pölkyllä hän ottaa sen,
 * halkaisee halon (puoliskot kaatuvat sivuille ja jäävät maahan), nostaa uuden ja lopuksi iskee
 * kirveen takaisin pölkkyyn.
 */
export class WoodChopping {
  private log: THREE.Mesh | null = null;
  private falling: Falling[] = [];
  private halves: THREE.Group[] = [];

  /**
   * @param block pölkyn yläpinnan keskikohta maailmassa
   * @param stand kohta, josta urho hakkaa (kirves nojaa siihen päin pölkyssä)
   */
  constructor(
    private readonly scene: THREE.Scene,
    private readonly axe: THREE.Object3D,
    private readonly block: THREE.Vector3,
    private readonly stand: { x: number; z: number },
    private readonly ground: (x: number, z: number) => number,
  ) {
    shadow(axe);
    // Pihalla ei ole metallin heijastuksia, joten täysi metalli näkyisi mustana: oma, himmeämpi kopio.
    axe.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !((m.material as THREE.MeshStandardMaterial).metalness > 0.5)) return;
      const own = (m.material as THREE.MeshStandardMaterial).clone();
      own.metalness = 0.35;
      m.material = own;
    });
    this.lodgeAxe();
  }

  /** Halon yläpinnan keskikohta: urhon iskukohta. */
  get strikePoint(): { x: number; y: number; z: number } {
    return { x: this.block.x, y: this.block.y + LOG.h, z: this.block.z };
  }

  /** Kirves pölkyssä samassa asennossa, johon isku päättyy: urho tarttuu siihen ja irrottaa otteen hyppäyksettä. */
  private lodgeAxe() {
    const dx = this.block.x - this.stand.x, dz = this.block.z - this.stand.z;
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(dx, dz));
    const pose = chopPose(0, { x: 0, top: this.block.y + LOG.h, log: LOG.h, z: Math.hypot(dx, dz) });
    const a = axeAxes(pose);
    const haft = new THREE.Vector3(a.haft.x, a.haft.y, a.haft.z), blade = new THREE.Vector3(a.blade.x, a.blade.y, a.blade.z);
    this.scene.add(this.axe);
    this.axe.scale.setScalar(1);
    this.axe.position.set(pose.x, pose.y, pose.z).applyQuaternion(yaw).add(new THREE.Vector3(this.stand.x, 0, this.stand.z));
    this.axe.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(blade, haft.clone().cross(blade), haft)).premultiply(yaw);
  }

  private placeLog() {
    if (this.log) return;
    const log = makeLog();
    log.position.set(this.block.x, this.block.y + LOG.h / 2, this.block.z);
    log.rotation.y = Math.random() * Math.PI;
    log.scale.setScalar(0.01);
    this.scene.add(log);
    this.log = log;
  }

  private split(yaw: number) {
    const log = this.log;
    if (!log) return;
    this.scene.remove(log);
    this.log = null;
    for (const side of [1, -1] as const) {
      const obj = makeHalf(side);
      obj.position.copy(log.position);
      obj.rotation.y = yaw;
      this.scene.add(obj);
      const dir = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(side);
      const at = log.position.clone().addScaledVector(dir, 0.45);
      this.falling.push({ obj, side, t: 0, from: log.position.clone(), yaw, ground: this.ground(at.x, at.z) });
    }
  }

  onEvent(name: string, villager: VillagerHandle) {
    if (name === "takeAxe") villager.holdTool(this.axe);
    else if (name === "dropAxe") { villager.holdTool(null); this.lodgeAxe(); }
    else if (name === "strike") this.split(villager.root.rotation.y);
    else if (name === "place") this.placeLog();
  }

  update(dt: number) {
    if (this.log && this.log.scale.x < 1) this.log.scale.setScalar(Math.min(1, this.log.scale.x + dt * 7));
    for (const f of this.falling) {
      f.t += dt;
      // Puolisko kaatuu ulospäin ja putoaa pölkyn vierelle kyljelleen, halkaisupinta ylös tai sivulle.
      const k = Math.min(1, f.t / 0.45);
      const out = new THREE.Vector3(Math.cos(f.yaw), 0, -Math.sin(f.yaw)).multiplyScalar(f.side);
      f.obj.position.copy(f.from).addScaledVector(out, 0.45 * k);
      f.obj.position.y = THREE.MathUtils.lerp(f.from.y, f.ground + LOG.r * 0.6, k * k);
      f.obj.rotation.set(0, f.yaw, 0);
      f.obj.rotateZ(-f.side * k * Math.PI / 2);
    }
    const done = this.falling.filter((f) => f.t >= 0.45);
    if (done.length) {
      this.falling = this.falling.filter((f) => f.t < 0.45);
      for (const f of done) this.halves.push(f.obj);
      while (this.halves.length > MAX_HALVES) {
        const old = this.halves.shift()!;
        this.scene.remove(old);
      }
    }
  }
}

/**
 * Pikkusällin aihiot: karkaisukaukalolta otettu rautakappale kulkee käsissä myyntipöydälle ja jää
 * sinne. Pöydälle mahtuu muutama, minkä jälkeen vanhin poistuu (seppä on myynyt sen).
 */
export class SmithyBlanks {
  private onTable: THREE.Object3D[] = [];
  private slot = 0;

  /** @param slots pöydän vapaat kohdat (maailma, y = pöydän pinta) ja niiden suunta */
  constructor(private readonly scene: THREE.Scene, private readonly slots: readonly { x: number; y: number; z: number; yaw: number }[]) {}

  onEvent(name: string, villager: VillagerHandle) {
    if (name === "take") {
      const blank = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.32), iron));
      this.scene.add(blank);
      villager.carry(blank);
    } else if (name === "drop") {
      const blank = villager.carry(null);
      if (!blank || !this.slots.length) { if (blank) this.scene.remove(blank); return; }
      const s = this.slots[this.slot++ % this.slots.length];
      blank.position.set(s.x, s.y + 0.0125, s.z);
      blank.rotation.set(0, s.yaw, 0);
      this.onTable.push(blank);
      if (this.onTable.length > this.slots.length) this.scene.remove(this.onTable.shift()!);
    }
  }
}
