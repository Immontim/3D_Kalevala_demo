// Matkalaispari väijytyksessä: nuori mies ja nainen seisovat polun keskivaiheilla, Pohjan soturit
// tulevat polun toisesta päästä ja sankari toisesta. Kun sankari näkyy, pari perääntyy hitaasti
// häntä kohti kasvot sotureihin päin ja soturit lähtevät liikkeelle. Soturien kaaduttua naiselle voi
// puhua (`world/coupleDialogue.ts`). Soturien tekoäly ei tunne paria, joten pari selviää aina.
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import manUrl from "../../assets/matkamies.glb?url";
import womanUrl from "../../assets/matkanainen.glb?url";
import travellers from "../../assets/matkavaki.json";
import { isCoupleSite, isWideAmbushTerrain, parseAmbushSite } from "../ambushTerrain";
import { wideLand } from "../ambushWide";
import type { CircleCollider } from "../collision";
import { loadGltf } from "../folk";
import { t } from "../i18n";
import { addTalkable, removeTalkable } from "../interact";
import { rngStream } from "../map/placement";
import { wrapAngle } from "../npcTurn";
import { sceneTrails } from "../sceneTrails";
import { groundHeight } from "../world";
import { showMsg } from "./hud";
import { g } from "./state";
import { scene, world } from "./view";

type PersonId = "matkamies" | "matkanainen";
interface PersonModel {
  kavelynopeus: number;
  vaihtoehdot: Record<string, string[]>;
  piilossa_oletuksena: string[];
  oletusvarit: Record<string, string>;
  asut: { varit: Record<string, string>; nauha: number; osat: Record<string, string | null> }[];
}
const MODELS = travellers.hahmot as unknown as Record<PersonId, PersonModel>;

const RADIUS = 0.30;
const TURN_RATE = 3.0;
/** Perääntymisen vauhti (m/s). Kävelyleike soi takaperin tällä nopeudella, jotta jalat eivät liu'u. */
const BACK_SPEED = 0.6;
/** Pari huomaa sankarin aikaisintaan näin pitkän ajan päästä (s), jotta polunsuun vihje ei peitä avunhuutoa. */
const NOTICE_DELAY = 2.2;
/** Pari pysähtyy näin lähelle sankaria ja jää hänen eteensä. */
const STOP_DISTANCE = 4.5;
const STOP_AHEAD = 3.2;
/** Miehen ja naisen sivuetäisyys polun keskiviivasta (m): soturit mahtuvat kulkemaan välistä. */
const SIDE_OFFSET = 1.1;

/** Kohtauksen sommittelu: parin paikka keskellä, soturien tulopaikka polun etupäässä. */
export interface CoupleLayout {
  coupleZ: number;
  warriorZ: number;
  /** Etäisyys parista, jolla sankari "näkyy" ja perääntyminen alkaa (m). */
  noticeRange: number;
}

interface Person {
  id: PersonId;
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  walk: THREE.AnimationAction;
  idle: THREE.AnimationAction;
  action: THREE.AnimationAction;
  collider: CircleCollider;
  side: number;
  x: number;
  z: number;
}

type Phase = "waiting" | "backing" | "safe";

let active = false;
let seed = 0;
let layout: CoupleLayout = { coupleZ: -1, warriorZ: -13, noticeRange: 20 };
let path = sceneTrails("ambush")[0].slice().reverse();
let pendingModels: Promise<[GLTF | null, GLTF | null]> | null = null;
let people: Person[] = [];
let colliders = new Map<PersonId, CircleCollider>();
let phase: Phase = "waiting";
let waited = 0;
let visit = 0;
let wakeWarriors: () => void = () => {};

/** Pienillä polkumaastoilla (metsä, harju, suo) sankari tulee +z-päästä noin z = 15:ssä. */
function smallLayout(): CoupleLayout {
  return { coupleZ: -1, warriorZ: -13, noticeRange: 20 };
}

export function coupleLayoutFor(site: string | null): CoupleLayout {
  const parsed = parseAmbushSite(site);
  const terrain = parsed?.terrain ?? "forest";
  if (!isWideAmbushTerrain(terrain)) return smallLayout();
  const land = wideLand(terrain, parsed?.side ?? "r");
  // Laajalla maastolla pari seisoo kohtaamispisteessä ja soturit tulevat sen takaa.
  return { coupleZ: land.meet.z, warriorZ: land.meet.z - 15, noticeRange: 34 };
}

export function coupleActive() {
  return active;
}

/** Nainen on paikalla ja voi kiittää sankaria. */
export function coupleCanThank() {
  return active && people.some((person) => person.id === "matkanainen");
}

/** Soturien lähtöpaikat polun etupäässä: kärki polulla, muut sen sivuilla ja takana. */
export function coupleWarriorSpots(): { x: number; z: number }[] {
  const z = layout.warriorZ;
  const at = (dz: number, dx: number) => ({ x: pathX(z + dz) + dx, z: z + dz });
  return [at(0, 0), at(-1.4, -1.4), at(-1.2, 1.4), at(-3, 0.4)];
}

/** Väijytys kertoo, miten soturit herätetään, kun pari huomaa sankarin. */
export function setCoupleWarriorWake(wake: () => void) {
  wakeWarriors = wake;
}

export function configureCouple(site: string | null) {
  active = isCoupleSite(site);
  if (!active) return;
  const parsed = parseAmbushSite(site);
  seed = parsed?.seed ?? 0;
  const variant = { terrain: parsed?.terrain ?? "forest", side: parsed?.side ?? "r" } as const;
  path = sceneTrails("ambush", variant)[0].slice().sort((a, b) => a.z - b.z);
  layout = coupleLayoutFor(site);
  const load = (url: string, who: string) => loadGltf(url).catch((error: unknown) => {
    console.warn(`Matkalaisen (${who}) mallia ei voitu ladata`, error);
    return null;
  });
  pendingModels = Promise.all([load(manUrl, "matkamies"), load(womanUrl, "matkanainen")]);
}

function pathX(z: number) {
  const right = path.findIndex((point) => point.z > z);
  if (right < 0) return path[path.length - 1].x;
  if (right === 0) return path[0].x;
  const a = path[right - 1], b = path[right];
  return THREE.MathUtils.lerp(a.x, b.x, (z - a.z) / (b.z - a.z));
}

/** Pukee hahmon siemenestä arvotulla asulla (samat säännöt kuin `TRAVELLERS_INTEGRATION.md`:ssä). */
function dress(root: THREE.Object3D, id: PersonId, random: () => number): { staff: boolean; dispose(): void } {
  const model = MODELS[id];
  const outfit = model.asut[Math.floor(random() * model.asut.length)];
  const part = (name: string) => `char_${id}_${name}`;
  const show = (name: string, value: boolean) => {
    const node = root.getObjectByName(name);
    if (node) node.visible = value;
  };
  for (const name of model.piilossa_oletuksena) show(name, false);
  for (const [group, choice] of Object.entries(outfit.osat)) {
    const variants = model.vaihtoehdot[group];
    if (variants) {
      // Ryhmä (tukka, parta): valittu kirjain näkyviin, muut piiloon; null piilottaa kaikki.
      for (const name of variants) show(name, choice !== null && name === part(`${group}_${choice}`));
    } else if (choice === null) show(part(group), false);
  }
  // Käsiesine kiinnitetään käteen; ilman siirtoa se jäisi jalkoihin.
  let staff = false;
  const prop = id === "matkamies" ? "kavelysauva" : "kasikori";
  const item = root.getObjectByName(prop);
  const mount = root.getObjectByName(`mount_${prop}`);
  if (item && mount) {
    mount.add(item);
    item.position.set(0, 0, 0);
    item.quaternion.identity();
    staff = id === "matkamies" ? random() < 0.5 : true;
    item.visible = staff;
  } else if (item) item.visible = false;

  const colors: Record<string, string> = { ...model.oletusvarit, ...outfit.varit };
  const materials = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.castShadow = object.receiveShadow = true;
    object.frustumCulled = false;
    const recolor = (source: THREE.MeshStandardMaterial) => {
      const color = colors[source.name];
      if (!color && (source.name !== "T_Nauha" || outfit.nauha === 0)) return source;
      const existing = materials.get(source);
      if (existing) return existing;
      const material = source.clone();
      if (color) material.color.set(color);
      else {
        material.map = source.map?.clone() ?? null;
        material.normalMap = source.normalMap?.clone() ?? null;
        for (const texture of [material.map, material.normalMap]) {
          if (texture) texture.offset.y = outfit.nauha / 4;
        }
      }
      materials.set(source, material);
      return material;
    };
    object.material = Array.isArray(object.material) ? object.material.map(recolor) : recolor(object.material);
  });
  return {
    staff,
    dispose() {
      for (const material of materials.values()) {
        if (material.name === "T_Nauha") {
          material.map?.dispose();
          material.normalMap?.dispose();
        }
        material.dispose();
      }
    },
  };
}

function spawnPerson(model: GLTF, id: PersonId, side: number): Person | null {
  const root = clone(model.scene);
  root.name = id;
  const look = dress(root, id, rngStream(seed, `couple-${id}`));
  root.addEventListener("removed", () => look.dispose());
  const mixer = new THREE.AnimationMixer(root);
  // Sauvaton mies käyttää `_vapaa`-leikkeitä; naisella on vain perusleikkeet.
  const find = (name: string) => model.animations.find((clip) => clip.name === name + (id === "matkamies" && !look.staff ? "_vapaa" : ""))
    ?? model.animations.find((clip) => clip.name === name);
  const walkClip = find("kavely"), idleClip = find("seisoo");
  if (!walkClip || !idleClip) {
    console.warn(`Matkalaisen (${id}) leikkeet puuttuvat`);
    return null;
  }
  const walk = mixer.clipAction(walkClip), idle = mixer.clipAction(idleClip);
  const z0 = layout.coupleZ;
  const spawn = world.collision.depenetrateDisc(pathX(z0) + side, z0, RADIUS);
  root.position.set(spawn.x, groundHeight(spawn.x, spawn.z), spawn.z);
  // Kasvot sotureihin päin (−z); yaw = atan2(dx, dz).
  root.rotation.y = Math.PI;
  idle.play();
  // Eri vaihe kummallekin, jotta hengitys ei käy tahdissa.
  idle.time = side > 0 ? 2.1 : 0;
  mixer.update(0);
  scene.add(root);
  const existing = colliders.get(id);
  const collider = existing ?? world.collision.addDynamic({
    id: `couple-${id}`, kind: "circle", x: spawn.x, z: spawn.z, radius: RADIUS,
    blocksMovement: true, blocksMelee: false, blocksCamera: false,
  });
  Object.assign(collider, { x: spawn.x, z: spawn.z, blocksMovement: true });
  colliders.set(id, collider);
  return { id, root, mixer, walk, idle, action: idle, collider, side, x: spawn.x, z: spawn.z };
}

function removeCouple() {
  removeTalkable("matkanainen");
  for (const person of people) {
    person.collider.blocksMovement = false;
    person.mixer.stopAllAction();
    person.mixer.uncacheRoot(person.root);
    person.root.removeFromParent();
  }
  people = [];
}

/** Kutsutaan väijytyksen alussa (myös uusintayrityksessä). */
export function startCouple() {
  removeCouple();
  if (!active) return;
  phase = "waiting";
  waited = 0;
  const currentVisit = ++visit;
  void pendingModels?.then(([man, woman]) => {
    if (visit !== currentVisit || !active) return;
    const spawned = [
      man ? spawnPerson(man, "matkamies", -SIDE_OFFSET) : null,
      woman ? spawnPerson(woman, "matkanainen", SIDE_OFFSET) : null,
    ];
    people = spawned.filter((person): person is Person => person !== null);
  }).catch((error: unknown) => console.warn("Matkalaisparia ei voitu tuoda polulle", error));
}

function face(person: Person, target: number, dt: number) {
  const offset = wrapAngle(target - person.root.rotation.y);
  person.root.rotation.y = wrapAngle(person.root.rotation.y + THREE.MathUtils.clamp(offset, -TURN_RATE * dt, TURN_RATE * dt));
}

function play(person: Person, next: THREE.AnimationAction) {
  if (next === person.action) return;
  next.reset().play().crossFadeFrom(person.action, 0.3, false);
  person.action = next;
}

/** Suunta, josta uhka tulee: elävien soturien keskipiste, muuten polun etupää. */
function threatYaw(person: Person) {
  if (g.enemies.length === 0) return Math.PI;
  let x = 0, z = 0;
  for (const enemy of g.enemies) { x += enemy.pos.x; z += enemy.pos.z; }
  x /= g.enemies.length;
  z /= g.enemies.length;
  return Math.atan2(x - person.x, z - person.z);
}

function center() {
  let x = 0, z = 0;
  for (const person of people) { x += person.x; z += person.z; }
  return { x: x / people.length, z: z / people.length };
}

/** Perääntyy askeleen polkua pitkin sankaria kohti; palauttaa true, jos hahmo liikkui. */
function backAway(person: Person, dt: number): boolean {
  const player = g.player.pos;
  const ahead = player.z - person.z;
  const distance = Math.hypot(player.x - person.x, ahead);
  // Pari ei kulje sankarin ohi: se pysähtyy hänen eteensä.
  if (ahead < STOP_AHEAD || distance < STOP_DISTANCE) return false;
  const step = BACK_SPEED * dt;
  const targetZ = person.z + step * 4;
  const heading = Math.atan2(pathX(targetZ) + person.side - person.x, targetZ - person.z);
  person.collider.blocksMovement = false;
  const moved = world.collision.moveDisc(person.x, person.z, Math.sin(heading) * step, Math.cos(heading) * step, RADIUS);
  person.collider.blocksMovement = true;
  const travelled = Math.hypot(moved.x - person.x, moved.z - person.z);
  if (travelled < 1e-4) return false;
  person.x = person.collider.x = moved.x;
  person.z = person.collider.z = moved.z;
  person.root.position.set(moved.x, groundHeight(moved.x, moved.z), moved.z);
  // Takaperin kävely: leike soi negatiivisella nopeudella liikkeen mukaan.
  person.walk.setEffectiveTimeScale(-(travelled / dt) / MODELS[person.id].kavelynopeus);
  return true;
}

export function updateCouple(dt: number) {
  if (!active || people.length === 0 || dt <= 0) return;
  if (phase === "waiting") {
    const at = center();
    waited += dt;
    const near = Math.hypot(g.player.pos.x - at.x, g.player.pos.z - at.z) <= layout.noticeRange;
    const noticed = (near && waited >= NOTICE_DELAY)
      || g.enemies.some((enemy) => enemy.ai?.lurk === 0);
    if (noticed) {
      phase = "backing";
      wakeWarriors();
      showMsg(t("couple.helpTitle"), t("couple.helpSub"), 3);
    }
  }
  if (phase !== "safe" && g.enemies.length === 0) {
    phase = "safe";
    const woman = people.find((person) => person.id === "matkanainen");
    if (woman) addTalkable({ id: woman.id, name: t("couple.womanName"), x: woman.x, z: woman.z });
  }
  for (const person of people) {
    if (phase === "safe") attendPlayer(person, dt);
    else {
      face(person, threatYaw(person), dt);
      const moving = phase === "backing" && backAway(person, dt);
      play(person, moving ? person.walk : person.idle);
    }
    person.mixer.update(dt);
  }
}

/** Vaara on ohi: käännytään sankariin päin ja jäädään odottamaan puhetta. */
function attendPlayer(person: Person, dt: number) {
  face(person, Math.atan2(g.player.pos.x - person.x, g.player.pos.z - person.z), dt);
  play(person, person.idle);
}

/** Peli pysähtyy keskustelun ajaksi. Pari katsoo sankaria ja hengittää silti. */
export function updateCoupleDialogue(dt: number) {
  if (!active || phase !== "safe") return;
  for (const person of people) {
    attendPlayer(person, dt);
    person.mixer.update(dt);
  }
}

export function coupleDebug() {
  return active ? {
    phase,
    people: people.map((person) => ({ id: person.id, x: person.x, z: person.z, yaw: person.root.rotation.y, walking: person.action === person.walk })),
    layout,
  } : null;
}
