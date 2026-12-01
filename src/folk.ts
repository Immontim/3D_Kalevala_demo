// Pihan väki: paikallaan seisovat kyläläiset ja eläimet. Nämä eivät ole taistelijoita
// (Fighter/Actor), vaan kevyitä hahmoja, joilla ei ole elämää, tekoälyä eikä osumia.
// Kyläläiset asetetaan koodilla lepoasentoon ja he kääntävät päätään kulkijan perään;
// eläimet toistavat lähdemalliensa valmiita animaatioleikkeitä (AnimationMixer).
// Sijoittelu (kuka seisoo missä) on world.ts:ssä.
import * as THREE from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { bellowsMotion, hammerMotion } from "./smithyMotion";
import { engageTurn, faceYaw, newTurnState, requestTurn, stepLift, updateTurn, yawToward, type TurnState } from "./npcTurn";
import { FOLK_GAIT, advanceGait, footCycle, newGait, newMove, stepMove, type MoveState } from "./folkGait";
import type { FolkActivity, FolkBody, Routine } from "./folkRoutine";
import type { NavGrid, Point } from "./navGrid";
import { CHOP, CHOP_PERIOD, CHOP_PLACE_AT, CHOP_STRIKE_AT, chopPose } from "./chopMotion";
import { presentPose, presentSide, type ArmSide } from "./presentGesture";

const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();
/** Ladattu GLB jaettuna: sama tiedosto ladataan vain kerran (kyläläiset ja naissankari). */
export function loadGltf(url: string): Promise<GLTF> { return load(url); }
function load(url: string): Promise<GLTF> {
  if (!cache.has(url)) cache.set(url, loader.loadAsync(url));
  return cache.get(url)!;
}

function prepareMeshes(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;   // luurangon liikuttama verkko: rajauslaatikko ei seuraa asentoa
    const mat = m.material as THREE.MeshStandardMaterial;
    if (/^M_AN_/.test(mat.name)) { mat.metalness = 0; mat.roughness = Math.max(mat.roughness, 0.85); }
  });
}

/** Käsivarren suunta hahmon omassa koordinaatistossa: [ulos sivulle, ylös, eteen]. */
type Dir = [number, number, number];
export interface ArmPose { upper: Dir; fore: Dir; }
const ARM_DOWN: ArmPose = { upper: [0.14, -1, 0.02], fore: [0.08, -1, 0.16] };

export interface VillagerDef {
  /** Tunniste, jolla hahmo voidaan poistaa kesken kohtauksen (`vanishVillager`). */
  id?: string;
  url: string;
  /** Hahmon nimi tiedostossa ilman etuliitettä `char_`. */
  character: string;
  x: number; y: number; z: number; yaw: number;
  scale?: number;
  armL?: ArmPose; armR?: ArmPose;
  /** Makaa selällään maassa (kuollut): käsivarret asetetaan ensin pystyasennossa, sitten koko hahmo kaadetaan. Jalkaterien kohta on juuri, vartalo ulottuu juuren -z-suuntaan. */
  lying?: boolean;
  /** Kohtaukseen tullessa alkava paikallaan tehtävä toiminta. `hit` on vain hetkellinen reaktio,
   *  joten sitä ei käytetä alkuarvona. */
  action?: Exclude<VillagerAction, "hit">;
  /** Kädessä pidettävä esine. Varsi kulkee pystyssä nyrkin otekanavan läpi: sauva nojaa maahan,
   *  jousi on kädessä kahvastaan; tool seuraa otekanavaa origostaan (esim. sepän vasara).
   *  grip = kanavan piste ja suunta lepoasennossa (mallin
   *  koordinaatit, ks. docs/BLENDER_HANDOFF.md "Otekanavat"). */
  prop?: { name: string; hand: "L" | "R"; kind: "staff" | "bow" | "tool"; grip: { p: Dir; d: Dir } };
  /** Oikean käden otekanava myöhemmin käteen otettavalle työkalulle (urhon kirves, `holdTool`). */
  toolGrip?: { p: Dir; d: Dir };
  /** Päivärutiini: hahmo kävelee asemalta toiselle (`folkRoutine.ts`). Ilman sitä hahmo seisoo paikallaan. */
  routine?: Routine;
  /** Maan korkeus kävelevälle hahmolle. */
  ground?: (x: number, z: number) => number;
  /** Oliot, joiden x ja z siirretään hahmon mukana (liikkuva este, puhuteltava). */
  follow?: { x: number; z: number }[];
  /** Rutiinin tapahtumat (esim. "takeAxe", "strike", "drop") kohtauksen esineille. */
  onEvent?: (name: string, villager: VillagerHandle) => void;
}

/** Kohtauksen esinelogiikalle annettava rajattu kahva kyläläiseen. */
export interface VillagerHandle {
  readonly id: string;
  readonly root: THREE.Object3D;
  /** Ottaa työkalun oikeaan käteen (`toolGrip`) tai laskee sen (null palauttaa vanhan). */
  holdTool(tool: THREE.Object3D | null): THREE.Object3D | null;
  /** Kantaa esinettä molemmin käsin edessään (null laskee ja palauttaa vanhan). */
  carry(item: THREE.Object3D | null): THREE.Object3D | null;
}

let navBuilder: (() => NavGrid) | null = null;
let nav: NavGrid | null = null;
/** Kohtauksen reitinhaku kyläläisille. Rakennetaan vasta, kun joku lähtee ensimmäisen kerran liikkeelle. */
export function setFolkNav(builder: (() => NavGrid) | null) { navBuilder = builder; nav = null; }
function folkNav(): NavGrid | null {
  if (!nav && navBuilder) nav = navBuilder();
  return nav;
}

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
/** Sormiluiden täysi avaus (rad) nyrkistä suoriksi: rystys-, keski- ja kärkinivel (Blender: FINGER_ANG). Lepoasento on nyrkki. */
export const FINGER_OPEN = [1.25, 1.5, 0.9] as const;

/** Kääntää luun niin, että sen oma akseli (oletus: luun pituussuunta) osoittaa annettuun
 *  suuntaan maailman koordinaatistossa; lapsiluut seuraavat. */
function aimBone(bone: THREE.Object3D, dir: THREE.Vector3, axis?: THREE.Vector3) {
  const pw = bone.parent!.getWorldQuaternion(q1);
  const w = bone.getWorldQuaternion(q2);
  const cur = (axis ? v1.copy(axis) : v1.set(0, 1, 0)).applyQuaternion(w).normalize();
  w.premultiply(q3.setFromUnitVectors(cur, v2.copy(dir).normalize()));
  bone.quaternion.copy(pw.invert().multiply(w));
  bone.updateMatrixWorld(true);
}

/** `char_smith.py` testaa nämä asennot Blenderissä maailman X-akselin kiertoina. Three.js:n
 *  X-akseli on sama, joten kierrot voidaan toistaa suoraan ilman akselimuunnosta. */
const WORK_BONES = [
  "spine", "chest", "upper_arm_L", "forearm_L", "upper_arm_R", "forearm_R",
  "thigh_L", "shin_L", "thigh_R", "shin_R",
] as const;
type WorkBone = typeof WORK_BONES[number];
type SmithPose = readonly (readonly [WorkBone, number])[];
const HAMMER_UP: SmithPose = [
  ["spine", 0.18], ["upper_arm_R", -2.3], ["forearm_R", -1.2],
  ["upper_arm_L", -0.75], ["forearm_L", -0.9], ["thigh_L", -0.3], ["shin_L", 0.25],
];
const HAMMER_DOWN: SmithPose = [
  ["spine", 0.32], ["chest", 0.12], ["upper_arm_R", -0.75], ["forearm_R", -0.35],
  ["upper_arm_L", -0.7], ["forearm_L", -0.9], ["thigh_L", -0.3], ["shin_L", 0.25],
];
/** Kääntymisen pikkuaskel: reisi eteen ja polvi koukkuun, jotta jalkaterä irtoaa maasta (`npcTurn.ts`). */
const STEP_L: SmithPose = [["thigh_L", -0.55], ["shin_L", 1.0]];
const STEP_R: SmithPose = [["thigh_R", -0.55], ["shin_R", 1.0]];
const BELLOWS: SmithPose = [
  ["spine", 0.28], ["upper_arm_L", -0.78], ["forearm_L", -0.48],
  ["upper_arm_R", -0.72], ["forearm_R", -0.52], ["thigh_L", -0.25],
  ["shin_L", 0.35], ["thigh_R", -0.15], ["shin_R", 0.25],
];

function rotateBoneWorldX(bone: THREE.Object3D, angle: number) {
  const parentWorld = bone.parent!.getWorldQuaternion(q1);
  const world = bone.getWorldQuaternion(q2).premultiply(q3.setFromAxisAngle(AXIS_X, angle));
  bone.quaternion.copy(parentWorld.invert().multiply(world));
  bone.updateMatrixWorld(true);
}

interface Living { update(dt: number, focus: THREE.Vector3 | null): void; }

/** Jalan luut ja lepomitat juuren paikallisessa kehyksessä (mallin mittakaava ilman juuren skaalausta). */
interface LegChain {
  thigh: THREE.Object3D; shin: THREE.Object3D; foot: THREE.Object3D;
  l1: number; l2: number;
  hip: THREE.Vector3; ankle: THREE.Vector3;
  /** Jalkaterän asento juuren kehyksessä: kävellessä jalkapohja pysyy maan suuntaisena. */
  footRootQ: THREE.Quaternion;
  thighRest: THREE.Quaternion; shinRest: THREE.Quaternion; footRest: THREE.Quaternion;
}

interface ArmChain {
  upper: THREE.Object3D; fore: THREE.Object3D; hand: THREE.Object3D;
  l1: number; l2: number;
  shoulder: THREE.Vector3; wrist: THREE.Vector3;
}

const v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3(), v6 = new THREE.Vector3();
const q4 = new THREE.Quaternion(), q5 = new THREE.Quaternion();

/**
 * Kahden nivelen ratkaisu: olkavarsi ja kyynärvarsi (tai reisi ja sääri) niin, että ketjun pää on
 * pisteessä `end` ja keskinivel taipuu `pole`-suuntaan. Pituudet maailman mittakaavassa.
 */
function solveTwoBone(a: THREE.Object3D, b: THREE.Object3D, l1: number, l2: number, end: THREE.Vector3, pole: THREE.Vector3) {
  const root = a.getWorldPosition(v3);
  const toward = v4.copy(end).sub(root);
  const dist = THREE.MathUtils.clamp(toward.length(), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.999);
  toward.normalize();
  const p = v5.copy(pole).addScaledVector(toward, -pole.dot(toward));
  if (p.lengthSq() < 1e-8) p.set(0, -1, 0).addScaledVector(toward, toward.y);
  p.normalize();
  const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const mid = v6.copy(root).addScaledVector(toward, along).addScaledVector(p, height);
  aimBone(a, mid.clone().sub(root));
  const midNow = b.getWorldPosition(v3);
  aimBone(b, v4.copy(end).sub(midNow));
}
const living: Living[] = [];
const villagers = new Map<string, Villager>();
/** Kesto, jonka kuluessa poistuva hahmo pienenee ja vaipuu maahan (s). */
const VANISH_SECONDS = 2.2;

/**
 * Kevyen kyläläishahmon ajonaikainen toiminta. Tämä ei tee hahmosta taistelijaa eikä anna
 * sille elämää tai tekoälyä: kohtaaminen päättää, milloin toiminta vaihtuu. Uusia Louhen
 * kykyjä voidaan myöhemmin lisätä tähän rajapintaan ilman Fighter/Actor-kytkentää.
 */
export type VillagerAction = "idle" | "sing" | "hit" | "hammer" | "bellows" | "quench" | "chop" | "present" | "pet" | "bend";

/** Toiminnat, joissa kädet ratkaistaan käänteiskinematiikalla kohteeseen (`folkRoutine.ts`). */
function isReachAction(action: VillagerAction): action is "chop" | "present" | "pet" | "bend" {
  return action === "chop" || action === "present" || action === "pet" || action === "bend";
}

function isWorkAction(action: VillagerAction): action is "hammer" | "bellows" | "quench" {
  return action === "hammer" || action === "bellows" || action === "quench";
}

/** Vaihtaa tunnisteellisen kyläläisen toiminnan. `hit` on lyhyt säpsähdys, joka palaa edelliseen toimintaan. */
export function setVillagerAction(id: string, action: VillagerAction): boolean {
  const villager = villagers.get(id);
  if (!villager || villager.vanishing) return false;
  villager.setAction(action);
  return true;
}

/** Nykyinen toiminta kohtaamisen tarkistuksia ja debuggausta varten. */
export function villagerAction(id: string): VillagerAction | null {
  return villagers.get(id)?.currentAction ?? null;
}

/** Työliikkeen yksi, hahmon omasta kellosta luettu tilanne. Tätä käyttää sekä pajamalli että savutesti. */
export function villagerWorkState(id: string) {
  const villager = villagers.get(id);
  return villager ? villager.workState() : null;
}

/** Hahmon juuren sijainti maailmassa. Palautettu vektori on kopio eikä sillä voi siirtää hahmoa. */
export function villagerPosition(id: string, out = new THREE.Vector3()): THREE.Vector3 | null {
  const villager = villagers.get(id);
  return villager ? villager.root.getWorldPosition(out) : null;
}

/** Hahmo vaipuu näkyvistä hitaasti ja poistuu sitten kokonaan. Palauttaa false, jos tunnistetta ei ole. */
export function vanishVillager(id: string, instant = false): boolean {
  const v = villagers.get(id);
  if (!v || v.vanishing) return false;
  if (instant) { v.onGone?.(); return true; }      // heti pois (esim. maassa makaava hahmo vaihtuu seisovaan)
  v.startVanish();
  return true;
}

/**
 * Hahmolle puhutaan kohdasta (x, z): jos puhuja on selän takana tai sivulla pään kääntöalueen
 * ulkopuolella, hahmo kääntyy häntä kohti pikkuaskelin ja palaa myöhemmin alkuperäiseen suuntaansa.
 * Vain levossa seisova hahmo kääntyy; työssä oleva seppä tai laulava Louhi ei. Palauttaa true,
 * jos käännös alkoi.
 */
export function turnVillagerToward(id: string, x: number, z: number): boolean {
  const villager = villagers.get(id);
  return villager ? villager.turnToward(x, z) : false;
}

/** Kääntymisen tila savutestiä ja debuggausta varten. */
export function villagerTurnState(id: string): Readonly<TurnState> | null {
  const villager = villagers.get(id);
  return villager ? villager.turnState : null;
}

/** Kävelevien kyläläisten tila savutestiä ja debuggausta varten (`__world.folk()`). */
export function folkDebug() {
  return [...villagers.entries()].map(([id, v]) => v.debug(id));
}

/** Savutesteille: kyläläisen kävely- ja toimintarajapinta (`__world.folkBody(id).goTo(x, z)`). */
export function folkBody(id: string): (FolkBody & VillagerHandle) | null {
  return villagers.get(id) ?? null;
}

/** Päivittää kaikki kyläläiset ja eläimet. focus = kulkija, jota kyläläiset katsovat. */
export function updateFolk(dt: number, focus: THREE.Vector3 | null) {
  for (const l of living) l.update(dt, focus);
}

class Villager implements Living, FolkBody, VillagerHandle {
  readonly root = new THREE.Group();
  private head: THREE.Object3D | null = null;
  private headRest = new THREE.Quaternion();
  private headParent = new THREE.Quaternion();
  private spine: THREE.Object3D | null = null;
  private spineRest = new THREE.Quaternion();
  private look = 0;
  private t = Math.random() * 50;
  private action: VillagerAction = "idle";
  private actionBeforeHit: Exclude<VillagerAction, "hit"> = "idle";
  private actionTime = 0;
  private actionBones = new Map<string, THREE.Object3D>();
  private idleArms = new Map<string, THREE.Quaternion>();
  private singArms = new Map<string, THREE.Quaternion>();
  private hitArms = new Map<string, THREE.Quaternion>();
  private workBones = new Map<WorkBone, THREE.Object3D>();
  private modelRest = new Map<WorkBone, THREE.Quaternion>();
  private idleWork = new Map<WorkBone, THREE.Quaternion>();
  private hammerUp = new Map<WorkBone, THREE.Quaternion>();
  private hammerDown = new Map<WorkBone, THREE.Quaternion>();
  private bellows = new Map<WorkBone, THREE.Quaternion>();
  private stepPose = { L: new Map<WorkBone, THREE.Quaternion>(), R: new Map<WorkBone, THREE.Quaternion>() };
  private turn: TurnState;
  private bellowsArms = new Map<"L" | "R", {
    upper: THREE.Object3D; fore: THREE.Object3D; hand: THREE.Object3D;
    upperLen: number; foreLen: number; gripP: THREE.Vector3; gripD: THREE.Vector3;
  }>();
  private bellowsGripError = { L: 0, R: 0 };
  private returningFromWork = false;
  /** Malli juuren alla: kävellessä sitä lasketaan, kun askel ei muuten yllä maahan. */
  private model: THREE.Object3D | null = null;
  private legs: Record<"L" | "R", LegChain> | null = null;
  private arms: Record<"L" | "R", ArmChain> | null = null;
  /** Jalan pituus suhteessa aikuiseen mieheen (lapsella pienempi askel). */
  private legScale = 1;
  private move: MoveState;
  private gait = newGait();
  private routine: Routine | null = null;
  /** Tavoitepiste näyttö-, silitys- ja hakkuueleelle (maailma). */
  private aim: (Point & { y: number }) | null = null;
  /** Oikean käden työkalu ja sen paikka käden kehyksessä (`toolGrip`). */
  private tool: THREE.Object3D | null = null;
  private toolInHand: { p: THREE.Vector3; q: THREE.Quaternion } | null = null;
  private carried: THREE.Object3D | null = null;
  /** Kiertävä aika hakkuuliikkeen tapahtumille (isku, uusi halo). */
  private chopClock = 0;
  /** Tavaroita näyttävä käsi; pysyy, kunnes kohde siirtyy selvästi toiselle puolelle. */
  private presentSide: ArmSide | null = null;
  vanishing = false;
  private vanishT = 0;
  private baseScale = 1;
  private baseY = 0;
  onGone: (() => void) | null = null;

  get currentAction(): VillagerAction { return this.action; }
  get turnState(): Readonly<TurnState> { return this.turn; }

  turnToward(x: number, z: number): boolean {
    if (this.def.lying || this.vanishing) return false;
    if (this.routine) {
      // Rutiinihahmo pysähtyy ja keskeyttää työnsä; seppä kävelee ensin myyntipöydälle.
      engageTurn(this.turn);
      if (this.routine.onTalk(this, x, z)) return true;
      this.syncTurnFromMove();
      return requestTurn(this.turn, this.root.position.x, this.root.position.z, x, z);
    }
    if (this.action !== "idle" || this.returningFromWork) return false;
    return requestTurn(this.turn, this.root.position.x, this.root.position.z, x, z);
  }

  // ---------- FolkBody: rutiinin ohjaama kävely ja toiminta ----------
  get x() { return this.root.position.x; }
  get z() { return this.root.position.z; }
  get moving() { return this.move.path.length > 0; }
  get engaged() { return this.turn.engaged; }

  goTo(x: number, z: number, run: boolean): boolean {
    const grid = folkNav();
    const from = { x: this.move.x, z: this.move.z };
    if (Math.hypot(x - from.x, z - from.z) < 0.05) return false;
    const path = grid ? grid.path(from, { x, z }) : [{ x, z }];
    if (!path) return false;
    this.move.path = path;
    this.move.run = run;
    this.move.yaw = this.turn.yaw;
    this.turn.target = null;
    this.turn.speed = 0;
    return true;
  }

  halt() {
    this.move.path = [];
    this.move.speed = 0;
    this.syncTurnFromMove();
  }

  face(x: number, z: number) {
    if (Math.hypot(x - this.x, z - this.z) < 0.05) return;
    this.syncTurnFromMove();
    faceYaw(this.turn, yawToward(this.x, this.z, x, z));
  }

  act(activity: FolkActivity, aim?: Point & { y: number }) {
    this.aim = aim ?? null;
    if (this.action !== activity) this.setAction(activity);
  }

  event(name: string) {
    this.def.onEvent?.(name, this);
  }

  get id() { return this.def.id ?? this.def.character; }

  holdTool(tool: THREE.Object3D | null): THREE.Object3D | null {
    const old = this.tool;
    const hand = this.arms?.R.hand;
    if (old) { old.parent?.remove(old); this.tool = null; }
    if (tool && hand && this.toolInHand) {
      tool.parent?.remove(tool);
      tool.position.copy(this.toolInHand.p);
      tool.quaternion.copy(this.toolInHand.q);
      hand.add(tool);
      this.tool = tool;
    }
    return old;
  }

  carry(item: THREE.Object3D | null): THREE.Object3D | null {
    const old = this.carried;
    this.carried = item;
    if (item && !item.parent) this.root.parent?.add(item);
    return old;
  }

  debug(id: string) {
    const r = this.routine;
    return {
      id, x: +this.x.toFixed(2), z: +this.z.toFixed(2), yaw: +this.turn.yaw.toFixed(2),
      action: this.action, station: r?.key ?? null, phase: r?.phase.kind ?? null,
      moving: this.moving, speed: +this.move.speed.toFixed(2), engaged: this.turn.engaged,
      tool: !!this.tool, carrying: !!this.carried,
    };
  }

  private syncTurnFromMove() {
    this.turn.yaw = this.move.yaw;
  }

  workState() {
    return {
      action: this.action,
      time: this.actionTime,
      bellowsGripError: { ...this.bellowsGripError },
    };
  }

  setAction(action: VillagerAction) {
    if (this.def.lying) return;
    if (action === "hit") {
      if (this.action !== "hit") this.actionBeforeHit = this.action;
    } else {
      this.returningFromWork = isWorkAction(this.action) && !isWorkAction(action);
      this.actionBeforeHit = action;
    }
    this.action = action;
    this.actionTime = 0;
    this.presentSide = null;
  }

  startVanish() {
    this.vanishing = true;
    this.vanishT = 0;
    this.baseScale = this.root.scale.x;
    this.baseY = this.root.position.y;
  }

  constructor(private def: VillagerDef, source: THREE.Object3D) {
    const clone = SkeletonUtils.clone(source);
    const rig = clone.getObjectByName("RIG") ?? clone;
    let prop: THREE.Object3D | null = null;
    for (const child of [...clone.children, ...rig.children]) {
      if (child.name.startsWith("char_") && child.name !== `char_${def.character}`) child.removeFromParent();
      else if (child !== rig && !(child as THREE.Bone).isBone && !child.name.startsWith("char_")) {
        if (def.prop && child.name === def.prop.name) prop = child;
        child.removeFromParent();
      }
    }
    prepareMeshes(clone);
    this.root.add(clone);
    this.root.updateMatrixWorld(true);

    // Palkeiden kahva kulkee nyrkin saman otekanavan läpi kuin miehen oikean käden esineet.
    // Kanavat mitataan mallin nolla-asennossa ennen kuin työasentoja rakennetaan.
    if (def.action === "bellows") {
      const grips = {
        L: { p: [0.383, 0.795, 0.112] as Dir, d: [-0.31, -0.06, 0.95] as Dir },
        R: { p: [-0.383, 0.795, 0.112] as Dir, d: [0.31, -0.06, 0.95] as Dir },
      };
      for (const side of ["L", "R"] as const) {
        const upper = rig.getObjectByName(`upper_arm_${side}`);
        const fore = rig.getObjectByName(`forearm_${side}`);
        const handBone = rig.getObjectByName(`hand_${side}`);
        if (!upper || !fore || !handBone) continue;
        const upperP = upper.getWorldPosition(new THREE.Vector3());
        const foreP = fore.getWorldPosition(new THREE.Vector3());
        const handP = handBone.getWorldPosition(new THREE.Vector3());
        const channel = grips[side];
        const localP = handBone.worldToLocal(new THREE.Vector3(...channel.p));
        const localD = new THREE.Vector3(...channel.d).normalize()
          .applyQuaternion(handBone.getWorldQuaternion(new THREE.Quaternion()).invert());
        this.bellowsArms.set(side, {
          upper, fore, hand: handBone,
          upperLen: upperP.distanceTo(foreP), foreLen: foreP.distanceTo(handP),
          gripP: localP, gripD: localD,
        });
      }
    }

    // Otekanava käden luun omassa koordinaatistossa, mitattuna ennen kuin käsiä käännetään.
    const hand = def.prop ? rig.getObjectByName(`hand_${def.prop.hand}`) ?? null : null;
    const gripP = new THREE.Vector3(), gripD = new THREE.Vector3();
    if (hand && def.prop) {
      hand.worldToLocal(gripP.set(...def.prop.grip.p));
      gripD.set(...def.prop.grip.d).normalize().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()).invert());
    }

    // Työasennot on testattu mallin varsinaisesta lepoasennosta, ei pelin rennosta ARM_DOWN-asennosta.
    for (const name of WORK_BONES) {
      const bone = rig.getObjectByName(name);
      if (bone) this.modelRest.set(name, bone.quaternion.clone());
    }

    // Kädet levällään olevasta lepoasennosta alas tai esineen pitoon. Juuri on vielä origossa
    // kääntämättä, joten maailman suunnat ovat hahmon omia suuntia.
    for (const side of ["L", "R"] as const) {
      const upper = rig.getObjectByName(`upper_arm_${side}`);
      const fore = rig.getObjectByName(`forearm_${side}`);
      if (!upper || !fore) continue;
      const out = Math.sign(upper.getWorldPosition(v1).x) || 1;
      const pose = (side === "L" ? def.armL : def.armR) ?? ARM_DOWN;
      aimBone(upper, new THREE.Vector3(pose.upper[0] * out, pose.upper[1], pose.upper[2]));
      aimBone(fore, new THREE.Vector3(pose.fore[0] * out, pose.fore[1], pose.fore[2]));
    }

    // Sormet: nyrkki on lepoasento. Vapaa käsi on rennosti auki, esinettä pitävä käsi pysyy nyrkissä.
    for (const side of ["L", "R"] as const) {
      if (def.prop?.hand === side || def.action === "bellows") continue;
      [1, 2, 3].forEach((i) => {
        const f = rig.getObjectByName(`finger${i}_${side}`);
        if (f) f.quaternion.multiply(q1.setFromAxisAngle(AXIS_Z, FINGER_OPEN[i - 1] * 0.7));
      });
    }

    if (prop && def.lying) {
      // Pudonnut sauva makaa maassa vartalon vieressä, varsi hahmon pituussuunnassa (-z).
      prop.position.set(0, 0, 0);
      prop.scale.setScalar(1);
      prop.quaternion.identity();
      prepareMeshes(prop);
      this.root.add(prop);
      this.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(prop);
      prop.position.set(0.8, 0.02 - box.min.y, -0.55);
      prop.rotation.y = 0.14;
    } else if (prop && def.prop && hand) {
      // Vasara seuraa nyrkin omaa otekanavaa. Sauvalle ja jouselle säilyy niiden vanha pystysuora ote.
      if (def.prop.kind !== "tool") {
        const up = gripD.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion())).y >= 0 ? 1 : -1;
        aimBone(hand, new THREE.Vector3(0, up, 0), gripD);
      }
      const h = hand.localToWorld(gripP.clone());
      const out = Math.sign(h.x) || 1;
      prop.position.set(0, 0, 0);
      prop.scale.setScalar(1);
      if (def.prop.kind === "staff") {
        // Sauvan varsi on mallissa +z-suuntaan ja linnun nokka +y: pystyyn, nokka eteen.
        prop.quaternion.setFromAxisAngle(UP, Math.PI).multiply(q1.setFromAxisAngle(v1.set(1, 0, 0), -Math.PI / 2));
      } else if (def.prop.kind === "bow") {
        // Jousen lavat ovat pystyssä ja jänne -z: jänne käännetään vartaloon päin.
        prop.quaternion.setFromAxisAngle(UP, out > 0 ? Math.PI / 2 : -Math.PI / 2);
      } else {
        // `sepan_vasara`: ote on origossa ja paikallinen +Z kulkee varren suuntaan kohti päätä.
        // Y-akseli pidetään mahdollisimman lähellä pystysuuntaa, jotta vasaran pää ei kierry
        // sattumanvaraisesti varren ympäri animaation aikana.
        const gripWorld = gripD.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion())).normalize();
        const y = UP.clone().addScaledVector(gripWorld, -UP.dot(gripWorld)).normalize();
        const x = y.clone().cross(gripWorld).normalize();
        y.crossVectors(gripWorld, x).normalize();
        prop.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, gripWorld));
      }
      prop.updateMatrixWorld(true);
      // Sauva seisoo maassa ja käsi on varrella siinä, mihin se osuu; jousi on kädessä kahvastaan.
      if (def.prop.kind === "staff") {
        const box = new THREE.Box3().setFromObject(prop);
        prop.position.set(h.x, -box.min.y + 0.01, h.z);
      } else prop.position.copy(h);
      prepareMeshes(prop);
      this.root.add(prop);
      this.root.updateMatrixWorld(true);
      hand.attach(prop);      // seuraa kättä (hengitys)
    }

    if (def.lying) {
      // Selälleen: -90° x-akselin ympäri (pää -z-suuntaan, etupuoli ylös). Selän paksuus (viitta, kantele) nostaa vartaloa.
      clone.rotation.x = -Math.PI / 2;
      clone.position.y = 0.24;
      const head = rig.getObjectByName("head");
      if (head) head.rotation.z += 0.45;      // pää kääntyy sivulle
    }

    this.head = rig.getObjectByName("head") ?? null;
    if (this.head) {
      this.headRest.copy(this.head.quaternion);
      this.head.parent!.getWorldQuaternion(this.headParent);
    }
    this.spine = rig.getObjectByName("chest") ?? null;
    if (this.spine) this.spineRest.copy(this.spine.quaternion);
    if (!def.lying) {
      this.buildActionPoses(rig);
      this.measureLimbs(rig);
    }
    this.model = clone;
    this.action = def.action ?? "idle";
    this.actionBeforeHit = this.action;

    this.root.position.set(def.x, def.y, def.z);
    this.root.rotation.y = def.yaw;
    this.root.scale.setScalar(def.scale ?? 1);
    this.turn = newTurnState(def.yaw);
    this.move = newMove(def.x, def.z, def.yaw);
    this.routine = def.lying ? null : def.routine ?? null;
    this.routine?.begin(this);
  }

  /**
   * Mittaa jalkojen ja käsien ketjut lepoasennosta. Juuri on vielä origossa kääntämättä, joten
   * maailman pisteet ovat juuren paikallisia pisteitä.
   */
  private measureLimbs(rig: THREE.Object3D) {
    rig.updateMatrixWorld(true);
    const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const legs: Partial<Record<"L" | "R", LegChain>> = {};
    const arms: Partial<Record<"L" | "R", ArmChain>> = {};
    for (const side of ["L", "R"] as const) {
      const thigh = rig.getObjectByName(`thigh_${side}`), shin = rig.getObjectByName(`shin_${side}`), foot = rig.getObjectByName(`foot_${side}`);
      if (thigh && shin && foot) {
        const hip = at(thigh), knee = at(shin), ankle = at(foot);
        legs[side] = {
          thigh, shin, foot, l1: hip.distanceTo(knee), l2: knee.distanceTo(ankle),
          hip, ankle, footRootQ: foot.getWorldQuaternion(new THREE.Quaternion()),
          thighRest: thigh.quaternion.clone(), shinRest: shin.quaternion.clone(), footRest: foot.quaternion.clone(),
        };
      }
      const upper = rig.getObjectByName(`upper_arm_${side}`), fore = rig.getObjectByName(`forearm_${side}`), hand = rig.getObjectByName(`hand_${side}`);
      if (upper && fore && hand) {
        const sh = at(upper), el = at(fore), wr = at(hand);
        arms[side] = { upper, fore, hand, l1: sh.distanceTo(el), l2: el.distanceTo(wr), shoulder: sh, wrist: wr };
      }
    }
    if (legs.L && legs.R) {
      this.legs = legs as Record<"L" | "R", LegChain>;
      this.legScale = (legs.L.l1 + legs.L.l2) / 0.84;
    }
    if (arms.L && arms.R) this.arms = arms as Record<"L" | "R", ArmChain>;
    // Työkalun ote oikeassa kädessä samalla tavalla kuin sepän vasaralla: +Z varren suuntaan, Y ylöspäin.
    const grip = this.def.toolGrip, hand = this.arms?.R.hand;
    if (grip && hand) {
      const handQ = hand.getWorldQuaternion(new THREE.Quaternion());
      const p = hand.worldToLocal(new THREE.Vector3(...grip.p));
      const d = new THREE.Vector3(...grip.d).normalize();
      const y = UP.clone().addScaledVector(d, -UP.dot(d)).normalize();
      const x = y.clone().cross(d).normalize();
      y.crossVectors(d, x).normalize();
      const world = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, d));
      this.toolInHand = { p, q: handQ.invert().multiply(world) };
    }
  }

  /**
   * Tekee käsien tavoiteasennot nykyisestä lepoasennosta samalla luuohjauksella kuin hahmon
   * alkuasento. Tavoitteet ovat paikallisia kvaternioita, joten niitä kohti voidaan liukua
   * pehmeästi joka ruudulla. Malliin ei tarvita leivottuja animaatioleikkeitä.
   */
  private buildActionPoses(rig: THREE.Object3D) {
    const names = ["upper_arm_L", "forearm_L", "upper_arm_R", "forearm_R"] as const;
    for (const name of names) {
      const bone = rig.getObjectByName(name);
      if (!bone) continue;
      this.actionBones.set(name, bone);
      this.idleArms.set(name, bone.quaternion.clone());
    }
    const capture = (target: Map<string, THREE.Quaternion>, upper: Dir, fore: Dir) => {
      for (const side of ["L", "R"] as const) {
        const up = this.actionBones.get(`upper_arm_${side}`);
        const fo = this.actionBones.get(`forearm_${side}`);
        if (!up || !fo) continue;
        const out = Math.sign(up.getWorldPosition(v1).x) || 1;
        aimBone(up, new THREE.Vector3(upper[0] * out, upper[1], upper[2]));
        aimBone(fo, new THREE.Vector3(fore[0] * out, fore[1], fore[2]));
      }
      for (const [name, bone] of this.actionBones) target.set(name, bone.quaternion.clone());
      for (const [name, rest] of this.idleArms) this.actionBones.get(name)?.quaternion.copy(rest);
      rig.updateMatrixWorld(true);
    };
    // Pelaajan lauluasennon tapaan kädet leviävät sivuille ja hieman ylöspäin.
    capture(this.singArms, [0.96, 0.16, 0.08], [0.98, 0.08, 0.12]);
    // Osuma ei vahingoita kyläläistä: ylävartalo ja kädet vain väistävät lyhyesti taakse.
    capture(this.hitArms, [0.35, -0.72, -0.5], [0.38, -0.42, -0.62]);

    for (const name of WORK_BONES) {
      const bone = rig.getObjectByName(name);
      if (!bone) continue;
      this.workBones.set(name, bone);
      this.idleWork.set(name, bone.quaternion.clone());
    }
    const captureSmith = (target: Map<WorkBone, THREE.Quaternion>, pose: SmithPose) => {
      for (const [name, rest] of this.modelRest) this.workBones.get(name)?.quaternion.copy(rest);
      rig.updateMatrixWorld(true);
      for (const [name, angle] of pose) {
        const bone = this.workBones.get(name);
        if (bone) rotateBoneWorldX(bone, angle);
      }
      for (const [name, bone] of this.workBones) target.set(name, bone.quaternion.clone());
      for (const [name, rest] of this.idleWork) this.workBones.get(name)?.quaternion.copy(rest);
      rig.updateMatrixWorld(true);
    };
    captureSmith(this.hammerUp, HAMMER_UP);
    captureSmith(this.hammerDown, HAMMER_DOWN);
    captureSmith(this.bellows, BELLOWS);
    // Askelasennoista otetaan vain nostetun jalan luut; muut luut jäävät oman toimintansa haltuun.
    for (const [side, pose] of [["L", STEP_L], ["R", STEP_R]] as const) {
      const all = new Map<WorkBone, THREE.Quaternion>();
      captureSmith(all, pose);
      for (const [name] of pose) {
        const q = all.get(name);
        if (q) this.stepPose[side].set(name, q);
      }
    }
  }

  private updateWork(dt: number) {
    const action = this.action;
    if (!isWorkAction(action)) return;
    const rate = action === "hammer" ? 15 : action === "bellows" ? 8 : 5;
    const blend = 1 - Math.exp(-rate * dt);
    const hammerMix = hammerMotion(this.actionTime).mix;
    const quenchWave = Math.sin(this.actionTime * Math.PI / 1.2);     // rauhallinen 2,4 s kierros

    for (const [name, bone] of this.workBones) {
      if (action === "hammer") {
        const up = this.hammerUp.get(name), down = this.hammerDown.get(name);
        if (!up || !down) continue;
        q1.copy(up).slerp(down, hammerMix);
      } else {
        const base = this.bellows.get(name);
        if (!base) continue;
        q1.copy(base);
        if ((name.startsWith("upper_arm_") || name.startsWith("forearm_")) && action !== "bellows") {
          const amount = quenchWave * 0.035;
          q1.multiply(q2.setFromAxisAngle(AXIS_X, amount));
        } else if (name === "chest") {
          const amount = action === "bellows" ? Math.sin(this.actionTime * Math.PI * 2) * 0.025 : quenchWave * 0.018;
          q1.multiply(q2.setFromAxisAngle(AXIS_X, amount));
        }
      }
      bone.quaternion.slerp(q1, blend);
    }

    if (action === "bellows") this.solveBellowsArms();

    this.look += (0 - this.look) * Math.min(1, dt * 4);
    if (this.head) {
      const pitch = action === "hammer" ? 0.08 : action === "bellows" ? 0.12 : 0.18 + quenchWave * 0.025;
      q1.setFromAxisAngle(AXIS_X, pitch);
      this.head.quaternion.slerp(q2.copy(this.headRest).multiply(q1), blend);
    }
  }

  /**
   * Kahden nivelen IK palkeiden todellisiin, morph-targetien kanssa yhteisiin kahvapisteisiin.
   * Näin kädet eivät vain jäljittele liikettä, vaan palkeet seuraavat täsmälleen samaa kelloa.
   */
  private solveBellowsArms() {
    const motion = bellowsMotion(this.actionTime);
    this.root.updateMatrixWorld(true);
    for (const side of ["L", "R"] as const) {
      const arm = this.bellowsArms.get(side);
      if (!arm) continue;
      const point = side === "L" ? motion.left : motion.right;
      const targetGrip = this.root.localToWorld(new THREE.Vector3(point.x, point.y, point.z));
      const targetAxis = new THREE.Vector3(side === "L" ? -1 : 1, 0, 0)
        .applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion())).normalize();

      // Säilytä ranteen nykyinen kierto varren ympäri, mutta käännä otekanava kahvan suuntaiseksi.
      const handWorld = arm.hand.getWorldQuaternion(new THREE.Quaternion());
      const currentAxis = arm.gripD.clone().applyQuaternion(handWorld).normalize();
      const desiredHand = new THREE.Quaternion().setFromUnitVectors(currentAxis, targetAxis).multiply(handWorld);
      const wristTarget = targetGrip.clone().sub(arm.gripP.clone().applyQuaternion(desiredHand));

      const shoulder = arm.upper.getWorldPosition(new THREE.Vector3());
      const toward = wristTarget.clone().sub(shoulder);
      const distance = THREE.MathUtils.clamp(toward.length(), 0.001, (arm.upperLen + arm.foreLen) * 0.999);
      toward.normalize();
      const poleLocal = side === "L" ? new THREE.Vector3(0.7, -1, -0.2) : new THREE.Vector3(-0.7, -1, -0.2);
      const pole = poleLocal.applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()));
      pole.addScaledVector(toward, -pole.dot(toward)).normalize();
      const along = (arm.upperLen * arm.upperLen - arm.foreLen * arm.foreLen + distance * distance) / (2 * distance);
      const height = Math.sqrt(Math.max(0, arm.upperLen * arm.upperLen - along * along));
      const elbow = shoulder.clone().addScaledVector(toward, along).addScaledVector(pole, height);

      aimBone(arm.upper, elbow.sub(shoulder));
      aimBone(arm.fore, wristTarget.clone().sub(arm.fore.getWorldPosition(new THREE.Vector3())));
      const parentWorld = arm.hand.parent!.getWorldQuaternion(new THREE.Quaternion());
      arm.hand.quaternion.copy(parentWorld.invert().multiply(desiredHand));
      arm.hand.updateMatrixWorld(true);
      this.bellowsGripError[side] = arm.hand.localToWorld(arm.gripP.clone()).distanceTo(targetGrip);
    }
  }

  private updateAction(dt: number, focus: THREE.Vector3 | null) {
    this.actionTime += dt;
    if (this.action === "hit" && this.actionTime >= 0.42) {
      this.action = this.actionBeforeHit;
      this.actionTime = 0;
    }
    if (isWorkAction(this.action)) {
      this.returningFromWork = false;
      // Asemalle saapunut seppä tai sälli kääntyy vielä työpisteeseensä; jalat ovat työasennossa.
      this.updateBodyTurn(dt, focus);
      this.updateWork(dt);
      return;
    }
    const reach = isReachAction(this.action) || (this.action === "idle" && !!this.carried);
    const targetArms = this.action === "sing" ? this.singArms : this.action === "hit" ? this.hitArms : this.idleArms;
    const rate = this.action === "hit" ? 18 : this.action === "sing" ? 5.5 : 7;
    const blend = 1 - Math.exp(-rate * dt);
    if (!reach) this.slerpArms(targetArms, blend);
    if (this.returningFromWork) {
      for (const [name, target] of this.idleWork) {
        if (this.actionBones.has(name)) continue; // käsivarret palautuvat yllä valittuun idle/sing-asentoon
        this.workBones.get(name)?.quaternion.slerp(target, blend);
      }
      if (this.actionTime > 0.7) this.returningFromWork = false;
    }
    this.updateBodyTurn(dt, focus);
    if (reach) this.updateReach(dt);

    if (this.action === "idle" || this.action === "present") {
      // Katse seuraa kulkijaa vain levossa. Laulaessa Louhi pitää pään ylhäällä eikä seuraa pelaajaa.
      let want = 0;
      if (focus) {
        const dx = focus.x - this.root.position.x, dz = focus.z - this.root.position.z;
        const d = Math.hypot(dx, dz);
        let a = Math.atan2(dx, dz) - this.root.rotation.y;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        if (d < 7 && d > 0.6 && Math.abs(a) < 1.9) want = THREE.MathUtils.clamp(a, -1.0, 1.0);
      }
      this.look += (want - this.look) * Math.min(1, dt * 2.2);
      if (this.head) {
        const sway = Math.sin(this.t * 0.37) * 0.05;
        q1.setFromAxisAngle(UP, this.look * 0.85 + sway);
        const target = q2.copy(this.headParent).invert().multiply(q1).multiply(this.headParent).multiply(this.headRest);
        this.head.quaternion.slerp(target, blend);
      }
      if (this.spine && !reach) {
        q1.setFromAxisAngle(v1.set(1, 0, 0), Math.sin(this.t * 1.25) * 0.012);
        this.spine.quaternion.slerp(q2.copy(this.spineRest).multiply(q1), blend);
      }
      return;
    }
    if (reach) return;                  // hakkuu, silitys ja kumarrus hoitavat pään ja selän itse

    this.look += (0 - this.look) * Math.min(1, dt * 4);
    if (this.spine) {
      const pitch = this.action === "sing" ? -0.12 : 0.22;
      q1.setFromAxisAngle(v1.set(1, 0, 0), pitch);
      this.spine.quaternion.slerp(q2.copy(this.spineRest).multiply(q1), blend);
    }
    if (this.head) {
      const pitch = this.action === "sing" ? -0.28 : 0.18;
      q1.setFromAxisAngle(v1.set(1, 0, 0), pitch);
      const target = q2.copy(this.headRest).multiply(q1);
      if (this.action === "hit") target.multiply(q1.setFromAxisAngle(v1.set(0, 0, 1), 0.18));
      this.head.quaternion.slerp(target, blend);
    }
  }

  /** Kädet kohti tavoiteasentoa; kävellessä olkavarret heiluvat vastakkaisen jalan tahdissa. */
  private slerpArms(targetArms: Map<string, THREE.Quaternion>, blend: number) {
    const w = this.action === "idle" ? this.gait.weight : 0;
    const run = THREE.MathUtils.smoothstep(this.move.speed, FOLK_GAIT.walkSpeed, FOLK_GAIT.runSpeed);
    const amp = THREE.MathUtils.lerp(FOLK_GAIT.armSwing, FOLK_GAIT.armSwingRun, run) * w;
    const lead = Math.cos(Math.PI * 2 * this.gait.phase);     // +1 = vasen jalka edessä → vasen käsi taakse
    for (const [name, target] of targetArms) {
      const bone = this.actionBones.get(name);
      if (!bone) continue;
      const side = name === "upper_arm_L" ? 1 : name === "upper_arm_R" ? -1 : 0;
      if (side && amp > 1e-4) {
        // Heilahdus hahmon sivuakselin ympäri, ilmaistuna olkaluun vanhemman kehyksessä.
        const axis = v1.set(1, 0, 0).applyQuaternion(this.root.quaternion)
          .applyQuaternion(bone.parent!.getWorldQuaternion(q4).invert());
        bone.quaternion.slerp(q5.setFromAxisAngle(axis.normalize(), side * lead * amp).multiply(target), blend);
      } else bone.quaternion.slerp(target, blend);
    }
  }

  /**
   * Kohteeseen ulottuvat kädet: hakkuu (kirves kaarella pölkyn haloon), tavaroiden näyttäminen,
   * silitys, kumarrus ja kantaminen. Ensin selkä kallistuu, sitten kädet ratkaistaan kahden nivelen
   * käänteiskinematiikalla, ja tulos liu'utetaan edellisestä asennosta.
   */
  private updateReach(dt: number) {
    const arms = this.arms;
    if (!arms) return;
    const a = this.action;
    const carrying = a === "idle" && !!this.carried;
    const chop = a === "chop" && this.tool && this.toolInHand && this.aim ? chopPose(this.actionTime) : null;
    let lean = 0, spineLean = 0, headPitch = 0.25;
    if (chop) {
      lean = chop.lean + chop.bend * 0.35;
      spineLean = chop.bend * 0.35 + Math.max(0, chop.lean) * 0.4;
      headPitch = 0.3 + chop.bend * 0.2;
    } else if (a === "bend" || a === "chop") { lean = 0.5; spineLean = 0.35; headPitch = 0.35; }
    else if (a === "pet") { lean = 0.45; spineLean = 0.3; headPitch = 0.3; }
    else if (a === "present") lean = 0.06;
    else if (carrying) lean = -0.03;
    const k = 1 - Math.exp(-7 * dt);
    if (this.spine) this.spine.quaternion.slerp(q1.copy(this.spineRest).multiply(q2.setFromAxisAngle(AXIS_X, lean)), k);
    const spineBone = this.workBones.get("spine"), spineRest = this.idleWork.get("spine");
    if (spineBone && spineRest) spineBone.quaternion.slerp(q1.copy(spineRest).multiply(q2.setFromAxisAngle(AXIS_X, spineLean)), k);
    if (this.head && a !== "present" && !carrying) {
      this.head.quaternion.slerp(q1.copy(this.headRest).multiply(q2.setFromAxisAngle(AXIS_X, headPitch)), k);
    }
    this.root.updateMatrixWorld(true);

    // Edellinen asento talteen: ratkaisu liu'utetaan siitä, jotta siirtymä toiseen eleeseen on pehmeä.
    const saved = (["L", "R"] as const).map((side) => [
      arms[side].upper.quaternion.clone(), arms[side].fore.quaternion.clone(), arms[side].hand.quaternion.clone(),
    ]);
    const s = this.root.scale.x;
    const rootQ = this.root.quaternion;
    const local = (x: number, y: number, z: number) => this.root.localToWorld(new THREE.Vector3(x, y, z));
    const pole = (side: "L" | "R") => new THREE.Vector3(side === "L" ? 0.7 : -0.7, -1, -0.3).applyQuaternion(rootQ);
    const solve = (side: "L" | "R", end: THREE.Vector3, handQ?: THREE.Quaternion) => {
      const arm = arms[side];
      arm.upper.quaternion.copy(this.idleArms.get(`upper_arm_${side}`) ?? arm.upper.quaternion);
      arm.fore.quaternion.copy(this.idleArms.get(`forearm_${side}`) ?? arm.fore.quaternion);
      arm.upper.updateMatrixWorld(true);
      solveTwoBone(arm.upper, arm.fore, arm.l1 * s, arm.l2 * s, end, pole(side));
      if (handQ) {
        arm.hand.quaternion.copy(arm.hand.parent!.getWorldQuaternion(q4).invert().multiply(handQ));
        arm.hand.updateMatrixWorld(true);
      }
    };
    const used = { L: true, R: true };

    if (chop) {
      // Kirveen pää kulkee kaarta olkapäiden yläpuolisen pisteen ympäri; iskukulma osuu halon päälle.
      const aimL = this.root.worldToLocal(new THREE.Vector3(this.aim!.x, this.aim!.y, this.aim!.z));
      const pivot = new THREE.Vector3(aimL.x * 0.3, 1.3, 0.12);
      const dy = aimL.y - pivot.y, dz = aimL.z - pivot.z;
      const radius = Math.hypot(dy, dz), strike = Math.atan2(dz, dy);
      const ang = CHOP.top + (chop.angle - CHOP.top) * (strike - CHOP.top) / (CHOP.strike - CHOP.top);
      const radial = new THREE.Vector3(0, Math.cos(ang), Math.sin(ang));
      const blade = new THREE.Vector3(0, -Math.sin(ang), Math.cos(ang));
      const head = pivot.clone().addScaledVector(radial, radius);
      head.x = aimL.x;
      const gripW = this.root.localToWorld(head.clone().addScaledVector(radial, -0.54));
      const dW = radial.applyQuaternion(rootQ).normalize(), bW = blade.applyQuaternion(rootQ).normalize();
      const axeQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(bW, dW.clone().cross(bW), dW));
      const handQ = axeQ.clone().multiply(this.toolInHand!.q.clone().invert());
      const wrist = gripW.clone().sub(this.toolInHand!.p.clone().multiplyScalar(s).applyQuaternion(handQ));
      solve("R", wrist, handQ);
      // Vasen käsi varressa; kumarruksessa se irtoaa ja laskee uuden halon pölkylle.
      const onHaft = gripW.clone().addScaledVector(dW, 0.17 * s);
      const place = local(aimL.x + 0.05, aimL.y - 0.05, aimL.z - 0.1);
      solve("L", onHaft.lerp(place, chop.bend));
      // Tapahtumat: isku halkaisee halon, kumarruksen keskellä uusi halo ilmestyy pölkylle.
      const prev = this.chopClock, cur = this.actionTime % CHOP_PERIOD;
      const crossed = (at: number) => (prev <= cur ? prev < at && at <= cur : prev < at || at <= cur);
      if (crossed(CHOP_STRIKE_AT)) this.event("strike");
      if (crossed(CHOP_PLACE_AT)) this.event("place");
      this.chopClock = cur;
    } else if (a === "present" && this.aim) {
      // Tavaroiden puoleinen käsi ojentuu alas ja sivulle kämmen auki (`presentGesture.ts`); suunta
      // rajataan käden omalle puolelle, joten käsi ei kurota rinnan poikki eikä vartalon läpi taakse.
      const aimL = this.root.worldToLocal(new THREE.Vector3(this.aim.x, this.aim.y, this.aim.z));
      // Vasara oikeassa kädessä: näytetään aina vapaalla vasemmalla, raja pitää sen vartalon edessä.
      const rightHeld = !!this.tool || this.def.prop?.hand === "R";
      const side = this.presentSide = rightHeld ? "L" : presentSide(aimL, this.presentSide);
      const arm = arms[side];
      const shoulderL = this.root.worldToLocal(arm.upper.getWorldPosition(new THREE.Vector3()));
      const pose = presentPose(aimL, shoulderL, arm.l1 + arm.l2, side);
      const rootW = this.root.getWorldQuaternion(new THREE.Quaternion());
      const fingers = new THREE.Vector3(pose.fingers.x, pose.fingers.y, pose.fingers.z).applyQuaternion(rootW);
      // Kämmenen normaali on vasemmassa kädessä luun −x ja oikeassa +x (mallin lepoasennosta).
      const palmAxis = new THREE.Vector3(pose.palm.x, pose.palm.y, pose.palm.z).applyQuaternion(rootW)
        .multiplyScalar(side === "L" ? -1 : 1);
      const handQ = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(palmAxis, fingers, palmAxis.clone().cross(fingers)));
      solve(side, local(pose.wrist.x, pose.wrist.y, pose.wrist.z), handQ);
      used[side === "L" ? "R" : "L"] = false;
    } else if (a === "pet" && this.aim) {
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(rootQ);
      solve("R", new THREE.Vector3(this.aim.x, this.aim.y, this.aim.z).addScaledVector(fwd, Math.sin(this.actionTime * 6.5) * 0.06));
      used.L = false;
    } else if (a === "bend" || a === "chop") {
      solve("L", local(0.13, 0.42, 0.45));
      solve("R", local(-0.13, 0.42, 0.45));
    } else if (carrying) {
      const y = arms.L.shoulder.y - arms.L.l1 * 0.95;
      solve("L", local(0.12, y, 0.3));
      solve("R", local(-0.12, y, 0.3));
    }

    const kArm = chop && this.actionTime > 0.5 ? 1 : 1 - Math.exp(-10 * dt);
    (["L", "R"] as const).forEach((side, i) => {
      const arm = arms[side];
      const [u, f, h] = saved[i];
      if (!used[side]) {
        // Vapaa käsi liukuu omaan lepoasentoonsa.
        const rest = 1 - Math.exp(-7 * dt);
        arm.upper.quaternion.copy(u.slerp(this.idleArms.get(`upper_arm_${side}`) ?? u, rest));
        arm.fore.quaternion.copy(f.slerp(this.idleArms.get(`forearm_${side}`) ?? f, rest));
        arm.hand.quaternion.copy(h);
        return;
      }
      arm.upper.quaternion.copy(u.slerp(arm.upper.quaternion, kArm));
      arm.fore.quaternion.copy(f.slerp(arm.fore.quaternion, kArm));
      arm.hand.quaternion.copy(h.slerp(arm.hand.quaternion, kArm));
    });
  }

  /**
   * Vartalon käännös puhujaa kohti (`npcTurn.ts`): juuri kiertyy ja jalat nousevat vuorotellen
   * pikkuaskeliksi. Pää seuraa kulkijaa omalla katseellaan, joten katse johtaa ja vartalo seuraa.
   * Kävellessä suunnan antaa reitti (`folkGait.ts`).
   */
  private updateBodyTurn(dt: number, focus: THREE.Vector3 | null) {
    const walking = this.moving || this.move.speed > 0.01;
    if (walking) {
      this.turn.yaw = this.move.yaw;
      this.turn.target = null;
    } else {
      const distance = focus ? Math.hypot(focus.x - this.root.position.x, focus.z - this.root.position.z) : null;
      updateTurn(this.turn, dt, distance, this.action === "idle" || this.action === "present");
      this.move.yaw = this.turn.yaw;
    }
    this.root.rotation.y = this.turn.yaw;
    if (this.returningFromWork || walking || this.gait.weight > 0.001 || isWorkAction(this.action)) return;   // jalat: työasento tai kävely
    const lift = stepLift(this.turn);
    const blend = 1 - Math.exp(-22 * dt);
    for (const side of ["L", "R"] as const) {
      for (const [name, lifted] of this.stepPose[side]) {
        const rest = this.idleWork.get(name);
        const bone = this.workBones.get(name);
        if (!rest || !bone) continue;
        bone.quaternion.slerp(q1.copy(rest).slerp(lifted, lift[side]), blend);
      }
    }
  }

  /** Onko pelaaja tai toinen kyläläinen kulkusuunnassa edessä. Toinen kyläläinen ohitetaan 2 s:n odotuksen jälkeen. */
  private blockedAhead(focus: THREE.Vector3 | null): boolean {
    const m = this.move;
    if (!m.path.length) return false;
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
    const inWay = (x: number, z: number) => {
      const dx = x - m.x, dz = z - m.z;
      const along = dx * fx + dz * fz;
      return along > 0 && along < FOLK_GAIT.blockAhead && Math.abs(dx * fz - dz * fx) < 0.55;
    };
    if (focus && inWay(focus.x, focus.z)) return true;
    if (m.waited < 2) for (const v of villagers.values()) if (v !== this && inWay(v.x, v.z)) return true;
    return false;
  }

  private updateMove(dt: number, focus: THREE.Vector3 | null) {
    const m = this.move;
    if (!m.path.length && m.speed <= 0) {
      advanceGait(this.gait, 0, dt, this.legScale);
      return;
    }
    stepMove(m, dt, this.blockedAhead(focus));
    this.root.position.x = m.x;
    this.root.position.z = m.z;
    if (this.def.ground) this.root.position.y = this.def.ground(m.x, m.z);
    for (const f of this.def.follow ?? []) { f.x = m.x; f.z = m.z; }
    advanceGait(this.gait, m.speed, dt, this.legScale);
  }

  /**
   * Kävelyn jalat: nilkan paikka lasketaan askelkäyrästä juuren kehyksessä (maassa oleva jalka ei
   * liu'u), lantio laskeutuu, jos askel ei muuten ylety, ja reisi ja sääri ratkaistaan polvi eteen.
   */
  private readonly footTarget = { L: new THREE.Vector3(), R: new THREE.Vector3() };
  private updateWalkLegs() {
    const legs = this.legs, model = this.model;
    if (!legs || !model) return;
    const g = this.gait, w = g.weight;
    if (w < 0.001) { model.position.y = 0; return; }
    const lift = (FOLK_GAIT.liftBase + FOLK_GAIT.liftPerSpeed * this.move.speed) * this.legScale * w;
    let drop = 0;
    for (const side of ["L", "R"] as const) {
      const leg = legs[side];
      const c = footCycle(g.phase + (side === "L" ? 0 : 0.5), g.duty);
      const t = this.footTarget[side].copy(leg.ankle);
      t.z += c.along * g.stepLen * w;
      t.y += c.up * lift;
      t.x -= Math.sign(leg.ankle.x) * 0.03 * w;
      const reach = (leg.l1 + leg.l2) * 0.995;
      const dx = t.x - leg.hip.x, dz = t.z - leg.hip.z;
      const needY = Math.sqrt(Math.max(0.01, reach * reach - dx * dx - dz * dz));
      drop = Math.max(drop, ((leg.hip.y - t.y) - needY) * (1 - c.up));
    }
    model.position.y = -Math.max(0, drop) * 0.9;
    this.root.updateMatrixWorld(true);
    const s = this.root.scale.x;
    const rootQ = this.root.quaternion;
    const pole = new THREE.Vector3(0, 0, 1).applyQuaternion(rootQ);
    const k = Math.min(1, w * 3);
    for (const side of ["L", "R"] as const) {
      const leg = legs[side];
      leg.thigh.quaternion.copy(leg.thighRest);
      leg.shin.quaternion.copy(leg.shinRest);
      leg.foot.quaternion.copy(leg.footRest);
      leg.thigh.updateMatrixWorld(true);
      const end = this.root.localToWorld(new THREE.Vector3().copy(this.footTarget[side]));
      solveTwoBone(leg.thigh, leg.shin, leg.l1 * s, leg.l2 * s, end, pole);
      // Jalkapohja pysyy maan suuntaisena kuten lepoasennossa.
      const want = q4.copy(rootQ).multiply(leg.footRootQ);
      leg.foot.quaternion.copy(leg.foot.parent!.getWorldQuaternion(q5).invert().multiply(want));
      if (k < 1) {
        leg.thigh.quaternion.copy(q1.copy(leg.thighRest).slerp(leg.thigh.quaternion, k));
        leg.shin.quaternion.copy(q1.copy(leg.shinRest).slerp(leg.shin.quaternion, k));
        leg.foot.quaternion.copy(q1.copy(leg.footRest).slerp(leg.foot.quaternion, k));
      }
    }
  }

  /** Kannettava esine pysyy käsien välissä poikittain. */
  private updateCarried() {
    const item = this.carried, arms = this.arms;
    if (!item || !arms) return;
    this.root.updateMatrixWorld(true);
    const l = arms.L.hand.getWorldPosition(v3), r = arms.R.hand.getWorldPosition(v4);
    item.position.copy(l).add(r).multiplyScalar(0.5);
    item.position.y += 0.02;
    item.quaternion.setFromAxisAngle(UP, this.root.rotation.y + Math.PI / 2);
  }

  update(dt: number, focus: THREE.Vector3 | null) {
    if (this.vanishing) {
      // Louhi vaipuu uneen: hahmo pienenee ja painuu maahan, kunnes se poistuu.
      this.vanishT += dt;
      const k = Math.min(1, this.vanishT / VANISH_SECONDS);
      const ease = k * k;
      this.root.scale.setScalar(Math.max(0.001, this.baseScale * (1 - ease)));
      this.root.position.y = this.baseY - ease * 0.5;
      if (k >= 1) this.onGone?.();
      return;
    }
    if (this.def.lying) return;        // kuollut ei hengitä eikä katso
    this.t += dt;
    this.routine?.update(dt, this);
    this.updateMove(dt, focus);
    this.updateAction(dt, focus);
    this.updateWalkLegs();
    this.updateCarried();
  }
}

/** Tuo kyläläisen näkymään, kun malli on ladattu. */
export function spawnVillager(scene: THREE.Scene, def: VillagerDef): Promise<void> {
  return load(def.url).then((gltf) => {
    const v = new Villager(def, gltf.scene);
    scene.add(v.root);
    living.push(v);
    if (def.id) {
      villagers.set(def.id, v);
      v.onGone = () => {
        v.root.removeFromParent();
        const i = living.indexOf(v);
        if (i >= 0) living.splice(i, 1);
        villagers.delete(def.id!);
      };
    }
  });
}

export interface AnimalDef {
  url: string;
  /** Solmun nimi, jos tiedostossa on useita eläimiä (kukko ja kana); muuten koko tiedosto. */
  node?: string;
  x: number; y: number; z: number; yaw: number;
  scale?: number;
  /** idle = toistaa leikettä `clip` paikallaan; dog = seisoo ja istuu vuorotellen;
   *  circle = kävelee ympyrää (keskipiste x, z; säde radius). */
  behavior?: "idle" | "dog" | "circle";
  clip?: string;
  radius?: number;
  speed?: number;
  /** Maan korkeus liikkuvalle eläimelle. */
  ground?: (x: number, z: number) => number;
}

/** Koiran leikkeet kierrossa; ensimmäinen vaihto on istuminen, koska koira alkaa seisten. */
const DOG_CYCLE = ["istuu", "seisoo", "tassu", "seisoo"];

class Animal implements Living {
  readonly root = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private current = "";
  private nextSwitch = 6 + Math.random() * 8;
  private angle = Math.random() * Math.PI * 2;
  private dogStep = 0;

  constructor(private def: AnimalDef, gltf: GLTF) {
    const source = def.node ? gltf.scene.getObjectByName(def.node) : gltf.scene;
    if (!source) { console.warn("Eläin puuttuu:", def.node); return; }
    // Ladattu GLB on jaettu (välimuisti): jokainen eläin saa oman kopionsa, jotta samasta
    // tiedostosta voi olla pihalla useita (esim. 2–4 animoitua kanaa).
    const model = SkeletonUtils.clone(source);
    prepareMeshes(model);
    this.root.add(model);
    this.root.position.set(def.x, def.y, def.z);
    this.root.rotation.y = def.yaw;
    this.root.scale.setScalar(def.scale ?? 1);
    if (gltf.animations.length && !def.node) {
      this.mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) this.actions.set(clip.name, this.mixer.clipAction(clip));
      const first = def.behavior === "dog" ? "seisoo" : def.clip ?? gltf.animations[0].name;
      const a = this.actions.get(first);
      if (a) { a.play(); a.time = Math.random() * a.getClip().duration; this.current = first; }
    }
    if (def.behavior === "circle") this.walk(0);
  }

  private walk(dt: number) {
    const d = this.def, r = d.radius ?? 0.7;
    this.angle += ((d.speed ?? 0.3) / r) * dt;
    const x = d.x + Math.sin(this.angle) * r, z = d.z + Math.cos(this.angle) * r;
    this.root.position.set(x, d.ground ? d.ground(x, z) : d.y, z);
    this.root.rotation.y = this.angle + Math.PI / 2;   // kulkusuunta on ympyrän tangentti
  }

  update(dt: number) {
    this.mixer?.update(dt);
    if (this.def.behavior === "circle") this.walk(dt);
    if (this.def.behavior === "dog") {
      this.nextSwitch -= dt;
      if (this.nextSwitch <= 0) {
        // Koira vaihtaa vuorotellen asentoa: seisoo, istuu, seisoo, nostaa tassua.
        const next = DOG_CYCLE[this.dogStep++ % DOG_CYCLE.length];
        const from = this.actions.get(this.current), to = this.actions.get(next);
        if (from && to && from !== to) {
          to.reset().play();
          from.crossFadeTo(to, 0.6, false);
          this.current = next;
        }
        this.nextSwitch = next === "tassu" ? Math.max(3, (to?.getClip().duration ?? 2) * 2) : 9 + Math.random() * 9;
      }
    }
  }
}

/** Tuo eläimen näkymään, kun malli on ladattu. */
export function spawnAnimal(scene: THREE.Scene, def: AnimalDef): Promise<void> {
  return load(def.url).then((gltf) => {
    const a = new Animal(def, gltf);
    scene.add(a.root);
    living.push(a);
  });
}
