// Pihan väki: paikallaan seisovat kyläläiset ja eläimet. Nämä eivät ole taistelijoita
// (Fighter/Actor), vaan kevyitä hahmoja, joilla ei ole elämää, tekoälyä eikä osumia.
// Kyläläiset asetetaan koodilla lepoasentoon ja he kääntävät päätään kulkijan perään;
// eläimet toistavat lähdemalliensa valmiita animaatioleikkeitä (AnimationMixer).
// Sijoittelu (kuka seisoo missä) on world.ts:ssä.
import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import charactersUrl from "../assets/characters.glb?url";
import { loadGltf, loadGltfCopy } from "./modelCache";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { bellowsMotion, hammerMotion } from "./smithyMotion";
import { engageTurn, faceYaw, newTurnState, requestTurn, stepLift, updateTurn, yawToward, type TurnState } from "./npcTurn";
import { FOLK_GAIT, advanceGait, footCycle, newGait, newMove, stepMove, type MoveState } from "./folkGait";
import { landedFoot, wetFootfall } from "./summerRain";
import type { FolkActivity, FolkBody, Routine } from "./folkRoutine";
import type { NavGrid, Point } from "./navGrid";
import { CHOP_PERIOD, CHOP_PLACE_AT, CHOP_RESUME_AT, CHOP_STRIKE_AT, LOG, axeAxes, axeLodged, chopPose, type ChopPose } from "./chopMotion";
import { presentPose, presentSide, type ArmSide } from "./presentGesture";
import { staffLift } from "./staffTap";
import { aimBone, solveTwoBone } from "./boneIk";
import { SeatPose, type SeatDef } from "./folkSeat";
import { DogBrain, type DogConfig, type DogPlace, type DogSenses, type Walker } from "./dogLife";
import { PigBrain, type PigPen } from "./pigLife";
import { ClipVillager, type ClipSet } from "./clipVillager";
import { applyOutfit, wornPart, type FolkOutfit } from "./folkOutfit";
import { dressFolk, loadFolkDress, type FolkDress } from "./folkDress";

export { loadGltf };
const load = loadGltf;
/** Taistelijat säätävät characters.glb:n materiaaleja omaan valoonsa: kyläläinen saa omat kopiot. */
const loadBody = (url: string) => url === charactersUrl ? loadGltfCopy(url) : load(url);

/** Hakee kyläläisen mallin ja vaatteet välimuistiin jo ennen kuin hänen paikkansa tiedetään. */
export function preloadVillager(url: string, character: string) {
  load(url).catch(() => { /* spawnVillager yrittää uudelleen ja ilmoittaa virheen */ });
  void loadFolkDress(character, load);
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
  /** Osista koottu hahmo (matkaväki) tai väritetty kyläläinen. */
  outfit?: FolkOutfit;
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
  /** Lahjaksi saatu miekka kulkee huotrassa vasemmalla kupeella. */
  sheathedSword?: boolean;
  /** Päivärutiini: hahmo kävelee asemalta toiselle (`folkRoutine.ts`). Ilman sitä hahmo seisoo paikallaan. */
  routine?: Routine;
  /** Maan korkeus kävelevälle hahmolle. */
  ground?: (x: number, z: number) => number;
  /** Kävelyvauhdin kerroin, oletus 1. */
  pace?: number;
  /** Kävely kaltevalla: jalkaterät seuraavat maan pintaa rinteessä (vaatii `ground`in). */
  slopeFeet?: boolean;
  /** Istuva soittaja: GLB:n istuvat leikkeet ja penkillä lepäävä soitin (toiminnat `play` ja `listen`). */
  seat?: SeatDef;
  /** Oliot, joiden x ja z siirretään hahmon mukana (liikkuva este, puhuteltava). */
  follow?: { x: number; z: number }[];
  /** Rutiinin tapahtumat (esim. "takeAxe", "strike", "drop") kohtauksen esineille. */
  onEvent?: (name: string, villager: VillagerHandle) => void;
  /** Hahmo soittaa GLB:n omia leikkeitä (`clipVillager.ts`) koodin asentojen sijaan; kohtaaminen ohjaa liikkeen. */
  clips?: ClipSet;
}

/** Kohtauksen esinelogiikalle annettava rajattu kahva kyläläiseen. */
export interface VillagerHandle {
  readonly id: string;
  readonly root: THREE.Object3D;
  /** Ottaa työkalun oikeaan käteen (`toolGrip`) tai laskee sen (null palauttaa vanhan). */
  holdTool(tool: THREE.Object3D | null): THREE.Object3D | null;
  /** Kantaa esinettä molemmin käsin edessään (null laskee ja palauttaa vanhan). */
  carry(item: THREE.Object3D | null): THREE.Object3D | null;
  /** Siirtää hahmon heti pisteeseen katse kohti `toward`-pistettä (vain ruudun ollessa musta). */
  place(x: number, z: number, toward: Point): void;
}

let navBuilder: (() => NavGrid) | null = null;
let nav: NavGrid | null = null;
/** Kohtauksen reitinhaku kyläläisille. Rakennetaan vasta, kun joku lähtee ensimmäisen kerran liikkeelle. */
export function setFolkNav(builder: (() => NavGrid) | null) { navBuilder = builder; nav = null; }
function folkNav(): NavGrid | null {
  if (!nav && navBuilder) nav = navBuilder();
  return nav;
}

/** Reitti kohtauksen reitinhaulla (koira käyttää samaa kuin kyläläiset), tai null. Ilman reitinhakua suora viiva. */
export function folkPath(from: Point, to: Point): Point[] | null {
  const grid = folkNav();
  return grid ? grid.path(from, to) : [{ x: to.x, z: to.z }];
}

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
/** Sormiluiden täysi avaus (rad) nyrkistä suoriksi: rystys-, keski- ja kärkinivel (Blender: FINGER_ANG). Lepoasento on nyrkki. */
export const FINGER_OPEN = [1.25, 1.5, 0.9] as const;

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

/** Kädet lanteilla -asento vasemmalle kädelle juuren kehyksessä: ranne (korkeus olkapäästä), sormien ja kämmenen suunta. */
const HIPS_HAND: { wrist: Dir; fingers: Dir; palm: Dir } = {
  wrist: [0.265, -0.33, -0.02], fingers: [-0.3, -0.35, 0.9], palm: [-1, -0.1, -0.25],
};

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
  /** Käden asento levossa juuren kehyksessä: kopauttaessa sauva pysyy pystyssä. */
  handRootQ: THREE.Quaternion;
}

/** Nyrkin otekanava käden luun kehyksessä, mitattuna mallin nolla-asennossa ennen käsien kääntämistä. */
interface HandGrip {
  /** Kanavan piste ja suunta (peukalon puolelle). */
  p: THREE.Vector3; d: THREE.Vector3;
  /** Kyynärvarren suunta, kun ranne on suora. */
  straight: THREE.Vector3;
  /** Käden kierto kyynärvarren kehyksessä, kun ranne on suora. */
  rest: THREE.Quaternion;
}

const v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const q4 = new THREE.Quaternion(), q5 = new THREE.Quaternion();

/** Kyynärpään paikka samalla kahden nivelen ratkaisulla kuin `solveTwoBone`, luita kääntämättä. */
function elbowPoint(root: THREE.Vector3, l1: number, l2: number, end: THREE.Vector3, pole: THREE.Vector3): THREE.Vector3 {
  const toward = end.clone().sub(root);
  const dist = THREE.MathUtils.clamp(toward.length(), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.999);
  toward.normalize();
  const p = pole.clone().addScaledVector(toward, -pole.dot(toward)).normalize();
  const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  return root.clone().addScaledVector(toward, along).addScaledVector(p, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
}

/** Kierto, joka vie paikalliset suunnat (a, b) maailman suuntiin (a2, b2); a osuu tarkasti, b samaan tasoon. */
function alignPair(a: THREE.Vector3, b: THREE.Vector3, a2: THREE.Vector3, b2: THREE.Vector3): THREE.Quaternion {
  const frame = (u: THREE.Vector3, v: THREE.Vector3) => {
    const w = u.clone().cross(v).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, w.clone().cross(u), w));
  };
  return frame(a2, b2).multiply(frame(a, b).invert());
}
const living: Living[] = [];
const villagers = new Map<string, Villager>();
/** Leikkeillä liikkuvat tunnisteelliset hahmot (Louhi). Samat haku- ja toimintafunktiot kuin `villagers`illa. */
const clipVillagers = new Map<string, ClipVillager>();

/** Leikkeillä liikkuva hahmo kohtaamisen ohjattavaksi (`drive`, `takeEvents`), tai null. */
export function clipVillager(id: string): ClipVillager | null { return clipVillagers.get(id) ?? null; }
/** Kesto, jonka kuluessa poistuva hahmo pienenee ja vaipuu maahan (s). */
const VANISH_SECONDS = 2.2;

/**
 * Kevyen kyläläishahmon ajonaikainen toiminta. Tämä ei tee hahmosta taistelijaa eikä anna
 * sille elämää tai tekoälyä: kohtaaminen päättää, milloin toiminta vaihtuu. Uusia Louhen
 * kykyjä voidaan myöhemmin lisätä tähän rajapintaan ilman Fighter/Actor-kytkentää.
 */
export type VillagerAction = "idle" | "sing" | "hit" | "hammer" | "bellows" | "quench" | "chop" | "present" | "pet" | "bend"
  | "singHips" | "lay" | "bless" | "play" | "listen" | "drum" | "mana"
  /** Kopauttaa sauvalla maata kolmesti (`staffTap.ts`, tietäjä rannalla). */
  | "tap";

/** Toiminnat, joissa kädet ratkaistaan käänteiskinematiikalla kohteeseen (`folkRoutine.ts`). */
function isReachAction(action: VillagerAction): action is "chop" | "present" | "pet" | "bend" | "singHips" | "lay" | "bless" | "tap" {
  return action === "chop" || action === "present" || action === "pet" || action === "bend" || action === "singHips"
    || action === "lay" || action === "bless" || action === "tap";
}

/** Istuen tehtävät toiminnat (`folkSeat.ts`). */
function isSeatAction(action: VillagerAction): action is "play" | "listen" {
  return action === "play" || action === "listen";
}

function isWorkAction(action: VillagerAction): action is "hammer" | "bellows" | "quench" {
  return action === "hammer" || action === "bellows" || action === "quench";
}

/** Vaihtaa tunnisteellisen kyläläisen toiminnan. `hit` on lyhyt säpsähdys, joka palaa edelliseen toimintaan. */
export function setVillagerAction(id: string, action: VillagerAction): boolean {
  const clip = clipVillagers.get(id);
  if (clip) {
    if (clip.vanishing) return false;
    clip.setAction(action);
    return true;
  }
  const villager = villagers.get(id);
  if (!villager || villager.vanishing) return false;
  villager.setAction(action);
  return true;
}

/** Nykyinen toiminta kohtaamisen tarkistuksia ja debuggausta varten. */
export function villagerAction(id: string): VillagerAction | null {
  return villagers.get(id)?.currentAction ?? clipVillagers.get(id)?.currentAction ?? null;
}

/** Työliikkeen yksi, hahmon omasta kellosta luettu tilanne. Tätä käyttää sekä pajamalli että savutesti. */
export function villagerWorkState(id: string) {
  const villager = villagers.get(id);
  return villager ? villager.workState() : null;
}

/** Hahmon juuren sijainti maailmassa. Palautettu vektori on kopio eikä sillä voi siirtää hahmoa. */
export function villagerPosition(id: string, out = new THREE.Vector3()): THREE.Vector3 | null {
  const villager = villagers.get(id) ?? clipVillagers.get(id);
  return villager ? villager.root.getWorldPosition(out) : null;
}

/** Näyttää juuri lahjoitetun miekan myös saman käynnin aikana. */
export function equipVillagerSword(id: string): boolean { return villagers.get(id)?.equipSheathedSword() ?? false; }

/** Hahmo vaipuu näkyvistä hitaasti ja poistuu sitten kokonaan. Palauttaa false, jos tunnistetta ei ole. */
export function vanishVillager(id: string, instant = false): boolean {
  const v = villagers.get(id) ?? clipVillagers.get(id);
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
  const clip = clipVillagers.get(id);
  if (clip) return clip.turnToward(x, z);
  const villager = villagers.get(id);
  if (!villager) animals.get(id)?.attend(x, z);
  return villager ? villager.turnToward(x, z) : false;
}

/** Kääntymisen tila savutestiä ja debuggausta varten. */
export function villagerTurnState(id: string): Readonly<TurnState> | null {
  const villager = villagers.get(id);
  return villager ? villager.turnState : null;
}

/** Kävelevien kyläläisten tila savutestiä ja debuggausta varten (`__world.folk()`). */
export function folkDebug() {
  return [...villagers.entries(), ...clipVillagers.entries()].map(([id, v]) => v.debug(id));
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
  private swordSource: THREE.Object3D | null = null;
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
  /** Molempien nyrkkien otekanavat kahden käden työkalulle (`toolGrip`). */
  private grips: Record<"L" | "R", HandGrip> | null = null;
  private handRest: Partial<Record<"L" | "R", THREE.Quaternion>> = {};
  /** Sormien asennot auki ja nyrkissä sekä nykyinen puristus 0..1. */
  private fingers: { side: "L" | "R"; bone: THREE.Object3D; open: THREE.Quaternion; fist: THREE.Quaternion }[] = [];
  private fist = { L: 0, R: 0 };
  /** Hakkuun kierron aika (s) ja vaihe, josta se alkoi. */
  private chopClock = 0;
  private chopStart = 0;
  /** Juuri otettu työkalu odottaa paikallaan maailmassa, kunnes kädet ovat tarttuneet siihen. */
  private toolRest: { p: THREE.Vector3; q: THREE.Quaternion } | null = null;
  /** Hakkuun haara-asento 0..1 ja lantion lasku polvista (m). */
  private stance = 0;
  private crouch = 0;
  /** Tavaroita näyttävä käsi; pysyy, kunnes kohde siirtyy selvästi toiselle puolelle. */
  private presentSide: ArmSide | null = null;
  private seat: SeatPose | null = null;
  /** Puhuja, jota kohti käännytään vasta, kun penkiltä on noustu. */
  private turnAfterRising: Point | null = null;
  vanishing = false;
  private vanishT = 0;
  private baseScale = 1;
  private baseY = 0;
  onGone: (() => void) | null = null;

  get currentAction(): VillagerAction { return this.action; }
  /** Rutiinin asema ja vaihe (koira tietää, onko lapsi tulossa silittämään). */
  routineState() { return this.routine ? { key: this.routine.key, phase: this.routine.phase.kind } : null; }
  get turnState(): Readonly<TurnState> { return this.turn; }

  turnToward(x: number, z: number): boolean {
    if (this.def.lying || this.vanishing) return false;
    if (this.routine) {
      // Rutiinihahmo pysähtyy ja keskeyttää työnsä; seppä kävelee ensin myyntipöydälle.
      engageTurn(this.turn);
      if (this.routine.onTalk(this, x, z)) return true;
      // Istuja kääntää vain päänsä; kesken nousun puhuteltu kääntyy, kun on jaloillaan.
      if (this.seat?.active || isSeatAction(this.action)) {
        this.turnAfterRising = isSeatAction(this.action) ? null : { x, z };
        return false;
      }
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
  /** Kulkusuunta: suunta seuraavaan reittipisteeseen (lähtiessä vartalo katsoo vielä muualle). */
  get heading() {
    const p = this.move.path[0];
    return p ? yawToward(this.x, this.z, p.x, p.z) : this.root.rotation.y;
  }
  get engaged() { return this.turn.engaged; }
  /** Hakkuusta lähdetään vasta, kun kirves on iskeytynyt pölkkyyn. */
  get busy() { return this.action === "chop" && !!this.tool && !!this.aim && !(this.actionTime > 1 && axeLodged(this.chopClock)); }
  /** Asemalle saapunut hakkaaja kääntyy ensin pölkkyyn päin ja tarttuu kirveeseen vasta sitten. */
  private get turningToChop() { return this.action === "chop" && this.turn.target !== null; }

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

  release() {
    this.turn.engaged = false;
    this.turn.away = 0;
    this.turnAfterRising = null;
  }

  get id() { return this.def.id ?? this.def.character; }

  holdTool(tool: THREE.Object3D | null): THREE.Object3D | null {
    const old = this.tool;
    const hand = this.arms?.R.hand;
    if (old) { old.parent?.remove(old); this.tool = null; }
    this.toolRest = null;
    if (tool && hand && this.toolInHand) {
      if (tool.parent) {
        tool.updateWorldMatrix(true, false);
        this.toolRest = { p: tool.getWorldPosition(new THREE.Vector3()), q: tool.getWorldQuaternion(new THREE.Quaternion()) };
        this.chopStart = this.chopClock = 0;
      }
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

  place(x: number, z: number, toward: Point) {
    this.halt();
    this.move.x = x;
    this.move.z = z;
    this.turn.yaw = this.move.yaw = yawToward(x, z, toward.x, toward.z);
    this.root.position.set(x, this.def.ground?.(x, z) ?? this.root.position.y, z);
  }

  debug(id: string) {
    const r = this.routine;
    return {
      id, x: +this.x.toFixed(2), z: +this.z.toFixed(2), yaw: +this.turn.yaw.toFixed(2),
      action: this.action, station: r?.key ?? null, phase: r?.phase.kind ?? null,
      moving: this.moving, speed: +this.move.speed.toFixed(2), engaged: this.turn.engaged,
      ...(this.def.id === "urho" ? { armed: !!this.model?.getObjectByName("urho-gift-sword") } : {}),
      tool: !!this.tool, carrying: !!this.carried, ...(this.seat ? { seat: +this.seat.t.toFixed(2) } : {}),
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
    // Puhuttelun jälkeen kirves on jo kädessä: jatketaan uuden halon nostosta, ei pölkystä irrottamisesta.
    if (action === "chop") this.chopStart = this.chopClock = this.tool && !this.toolRest ? CHOP_RESUME_AT : 0;
  }

  startVanish() {
    this.vanishing = true;
    this.vanishT = 0;
    this.baseScale = this.root.scale.x;
    this.baseY = this.root.position.y;
  }

  constructor(private def: VillagerDef, source: THREE.Object3D, clips: readonly THREE.AnimationClip[] = [], dress: FolkDress | null = null) {
    const clone = SkeletonUtils.clone(source);
    const rig = clone.getObjectByName("RIG") ?? clone;
    this.swordSource = source.getObjectByName("sword") ?? null;
    let prop: THREE.Object3D | null = null;
    const seatProp = def.seat ? clone.getObjectByName(def.seat.prop.node) ?? null : null;
    for (const child of [...clone.children, ...rig.children]) {
      if (child.name.startsWith("char_") && !wornPart(child.name, def.character, def.outfit)) child.removeFromParent();
      else if (child !== rig && !(child as THREE.Bone).isBone && !child.name.startsWith("char_")) {
        if (def.prop && child.name === def.prop.name) prop = child;
        child.removeFromParent();
      }
    }
    if (dress) dressFolk(clone, dress, `char_${def.character}`);
    prepareMeshes(clone);
    if (def.outfit) applyOutfit(clone, def.outfit);
    // Marketfolk jakaa materiaalit. Värjää vain tämän sepän villavaatteet ja parta.
    if (def.character === "seppa_markkina") {
      clone.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return;
        const mat = part.material as THREE.MeshStandardMaterial;
        if (mat.name !== "C_Wool" && mat.name !== "C_Hair") return;
        part.material = mat.clone();
        if (mat.name === "C_Wool") part.material.color.setRGB(0.32, 0.94, 2.45);
        else part.material.color.setRGB(2.4, 1.1, 0.75);
      });
    }
    this.root.add(clone);
    this.root.updateMatrixWorld(true);
    if (def.seat && seatProp) {
      prepareMeshes(seatProp);
      this.seat = new SeatPose(def.seat, this.root, rig, source, clips, seatProp);
    }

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

    if (def.toolGrip) this.measureGrips(rig, def.toolGrip);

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
        if (!f) return;
        const fist = f.quaternion.clone();
        f.quaternion.multiply(q1.setFromAxisAngle(AXIS_Z, FINGER_OPEN[i - 1] * 0.7));
        if (def.toolGrip) this.fingers.push({ side, bone: f, open: f.quaternion.clone(), fist });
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
    if (def.sheathedSword) this.equipSheathedSword();
    this.action = def.action ?? "idle";
    this.actionBeforeHit = this.action;

    this.root.position.set(def.x, def.y, def.z);
    this.root.rotation.y = def.yaw;
    this.root.scale.setScalar(def.scale ?? 1);
    this.turn = newTurnState(def.yaw);
    this.move = newMove(def.x, def.z, def.yaw, def.pace);
    this.routine = def.lying ? null : def.routine ?? null;
    this.routine?.begin(this);
    if (isSeatAction(this.action)) this.seat?.snap(true);      // käynnin alussa jo istumassa
  }

  /**
   * Lahjoitettu miekka valmiiseen GLB-kiinnitykseen ja huotra hips-luun mukaan.
   */
  equipSheathedSword(): boolean {
    if (!this.model || !this.swordSource) return false;
    if (this.model.getObjectByName("urho-gift-sword")) return true;
    const mount = this.model.getObjectByName("mount_huotra"), hips = this.model.getObjectByName("hips");
    if (!mount || !hips) return false;
    const sword = this.swordSource.clone(true); sword.name = "urho-gift-sword";
    sword.position.set(0, 0, 0); sword.quaternion.identity(); sword.scale.setScalar(1); mount.add(sword);
    // char_build.py: SHEATH_TOP, SHEATH_D ja belt_parts(scabbard=True), Blender Z ylös -> Three Y ylös.
    const sheath = new THREE.Group(); sheath.name = "urho-gift-sheath";
    sheath.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0.10, -0.93, -0.35).normalize());
    sheath.position.set(0.19, 0.985, 0.03);
    const leather = new THREE.MeshStandardMaterial({ color: 0x503626, roughness: 0.95 });
    const bronze = new THREE.MeshStandardMaterial({ color: 0x9e6b24, metalness: 0.65, roughness: 0.65 });
    for (const [width, depth, length, z, material] of [
      [0.062, 0.02, 0.80, 0.40, leather], [0.066, 0.024, 0.05, 0.795, bronze], [0.068, 0.026, 0.04, 0.02, bronze],
    ] as const) {
      const part = new THREE.Mesh(new THREE.BoxGeometry(width, depth, length), material);
      part.position.z = z; sheath.add(part);
    }
    this.model.add(sheath); this.model.updateMatrixWorld(true); hips.attach(sheath);
    prepareMeshes(sheath); prepareMeshes(sword); return true;
  }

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
        arms[side] = { upper, fore, hand, l1: sh.distanceTo(el), l2: el.distanceTo(wr), shoulder: sh, wrist: wr, handRootQ: hand.getWorldQuaternion(new THREE.Quaternion()) };
        this.handRest[side] = hand.quaternion.clone();
      }
    }
    if (legs.L && legs.R) {
      this.legs = legs as Record<"L" | "R", LegChain>;
      this.legScale = (legs.L.l1 + legs.L.l2) / 0.84;
    }
    if (arms.L && arms.R) this.arms = arms as Record<"L" | "R", ArmChain>;
  }

  /**
   * Nyrkkien otekanavat työkalulle. Mitataan mallin nolla-asennossa: kanavan piste on annettu siinä
   * asennossa, joten käsien kääntämisen jälkeen mitattuna varsi jäisi nyrkin viereen.
   */
  private measureGrips(rig: THREE.Object3D, right: { p: Dir; d: Dir }) {
    const grips: Partial<Record<"L" | "R", HandGrip>> = {};
    for (const side of ["L", "R"] as const) {
      const fore = rig.getObjectByName(`forearm_${side}`), hand = rig.getObjectByName(`hand_${side}`);
      if (!fore || !hand) return;
      const m = side === "R" ? 1 : -1;                 // vasen kanava on oikean peilikuva
      const inv = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
      const straight = hand.getWorldPosition(new THREE.Vector3()).sub(fore.getWorldPosition(new THREE.Vector3())).normalize();
      grips[side] = {
        p: hand.worldToLocal(new THREE.Vector3(right.p[0] * m, right.p[1], right.p[2])),
        d: new THREE.Vector3(right.d[0] * m, right.d[1], right.d[2]).normalize().applyQuaternion(inv),
        straight: straight.applyQuaternion(inv),
        rest: hand.quaternion.clone(),
      };
    }
    this.grips = grips as Record<"L" | "R", HandGrip>;
    // Vapaasti kannettu työkalu: varsi (+Z) kanavan suuntaan, terä (+X) sormien rystysten suuntaan.
    const g = this.grips.R;
    const x = g.straight.clone().addScaledVector(g.d, -g.straight.dot(g.d)).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, g.d.clone().cross(x), g.d));
    this.toolInHand = { p: g.p.clone(), q };
  }

  /** Sormet auki tai nyrkkiin, ja kädessä oleva työkalu takaisin vapaaseen otteeseen hakkuun jälkeen. */
  private updateGrip(dt: number, left: number) {
    const chopping = this.action === "chop" && !this.turningToChop;
    const want = { L: left, R: this.tool && (chopping || !this.toolRest) ? 1 : 0 };
    for (const side of ["L", "R"] as const) this.fist[side] += (want[side] - this.fist[side]) * (1 - Math.exp(-16 * dt));
    for (const f of this.fingers) f.bone.quaternion.slerpQuaternions(f.open, f.fist, this.fist[f.side]);
    const tool = this.tool, home = this.toolInHand, hand = this.arms?.R.hand;
    if (!tool || !home || !hand || chopping) return;
    if (this.action === "chop" && this.toolRest) this.pinTool(tool, hand, this.toolRest.p, this.toolRest.q);
    else {
      this.toolRest = null;
      const k = 1 - Math.exp(-8 * dt);
      tool.position.lerp(home.p, k);
      tool.quaternion.slerp(home.q, k);
    }
  }

  /** Asettaa käden lapsena olevan työkalun annettuun paikkaan maailmassa. */
  private pinTool(tool: THREE.Object3D, hand: THREE.Object3D, p: THREE.Vector3, q: THREE.Quaternion) {
    hand.updateWorldMatrix(true, false);
    tool.position.copy(hand.worldToLocal(p.clone()));
    tool.quaternion.copy(hand.getWorldQuaternion(q4).invert().multiply(q));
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
    const waiting = this.turningToChop;
    if (waiting) this.actionTime = 0; else this.actionTime += dt;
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
    const reach = (isReachAction(this.action) && !waiting) || (this.action === "idle" && !!this.carried);
    const targetArms = this.action === "sing" ? this.singArms : this.action === "hit" ? this.hitArms : this.idleArms;
    const rate = this.action === "hit" ? 18 : this.action === "sing" ? 5.5 : 7;
    const blend = 1 - Math.exp(-rate * dt);
    if (!reach) {
      this.slerpArms(targetArms, blend);
      // Alaselkä suoristuu hakkuun tai kumarruksen jälkeen; muuten hahmo kävelisi pois kumarassa.
      const back = this.idleWork.get("spine");
      if (back) this.workBones.get("spine")?.quaternion.slerp(back, blend);
    }
    if (this.returningFromWork) {
      for (const [name, target] of this.idleWork) {
        if (this.actionBones.has(name)) continue; // käsivarret palautuvat yllä valittuun idle/sing-asentoon
        this.workBones.get(name)?.quaternion.slerp(target, blend);
      }
      if (this.actionTime > 0.7) this.returningFromWork = false;
    }
    this.updateBodyTurn(dt, focus);
    let leftGrip = 0;
    if (reach) leftGrip = this.updateReach(dt);
    if (this.grips) this.updateGrip(dt, leftGrip);

    if (this.action === "idle" || this.action === "present" || isSeatAction(this.action) || waiting) {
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

  /** Lepoasennossa kädet yhdessä edessä (pitkähameiset ja muori). */
  private get handsInFront() { return (this.def.armL?.fore[0] ?? 0) < 0; }

  /** Olkaluun asento kierrettynä hahmon sivuakselin ympäri; negatiivinen kulma vie käden eteen. */
  private pitchArm(bone: THREE.Object3D, target: THREE.Quaternion, angle: number) {
    const axis = v1.set(1, 0, 0).applyQuaternion(this.root.quaternion)
      .applyQuaternion(bone.parent!.getWorldQuaternion(q4).invert());
    return q5.setFromAxisAngle(axis.normalize(), angle).multiply(target);
  }

  /** Kädet kohti tavoiteasentoa; kävellessä olkavarret heiluvat vastakkaisen jalan tahdissa. */
  private slerpArms(targetArms: Map<string, THREE.Quaternion>, blend: number) {
    const w = this.action === "idle" ? this.gait.weight : 0;
    const run = THREE.MathUtils.smoothstep(this.move.speed, FOLK_GAIT.walkSpeed, FOLK_GAIT.runSpeed);
    // Edessä yhdessä pidetyt kädet (pitkähameiset): täysi heilahdus veisi käden hameen sisään.
    const front = this.handsInFront;
    const amp = THREE.MathUtils.lerp(FOLK_GAIT.armSwing, FOLK_GAIT.armSwingRun, run) * w * (front ? 0.3 : 1);
    const ahead = front ? 0.12 * w : 0;
    const lead = Math.cos(Math.PI * 2 * this.gait.phase);     // +1 = vasen jalka edessä → vasen käsi taakse
    for (const [name, target] of targetArms) {
      const bone = this.actionBones.get(name);
      if (!bone) continue;
      const side = name === "upper_arm_L" ? 1 : name === "upper_arm_R" ? -1 : 0;
      if (side && amp > 1e-4) {
        bone.quaternion.slerp(this.pitchArm(bone, target, side * lead * amp - ahead), blend);
      } else bone.quaternion.slerp(target, blend);
    }
    if (this.arms) for (const side of ["L", "R"] as const) {
      const rest = this.handRest[side];
      if (rest) this.arms[side].hand.quaternion.slerp(rest, blend);      // ranne suoristuu työasennosta
    }
  }

  /**
   * Kohteeseen ulottuvat kädet: hakkuu (kirves kaarella pölkyn haloon), tavaroiden näyttäminen,
   * silitys, kumarrus ja kantaminen. Ensin selkä kallistuu, sitten kädet ratkaistaan kahden nivelen
   * käänteiskinematiikalla, ja tulos liu'utetaan edellisestä asennosta. Palauttaa vasemman käden
   * puristuksen 0..1 (hakkuussa varrella).
   */
  private updateReach(dt: number): number {
    const arms = this.arms;
    if (!arms) return 0;
    const a = this.action;
    const carrying = a === "idle" && !!this.carried;
    let chop: ChopPose | null = null;
    if (a === "chop" && this.tool && this.grips && this.aim) {
      const t = this.root.worldToLocal(v1.set(this.aim.x, this.aim.y, this.aim.z));
      chop = chopPose(this.chopStart + this.actionTime, { x: t.x, top: t.y, log: LOG.h, z: t.z });
    }
    let lean = 0, spineLean = 0, headPitch = 0.25;
    if (chop) {
      lean = chop.lean * 0.5;
      spineLean = chop.lean * 0.5;
      headPitch = 0.3 - chop.lean * 0.25;          // katse pysyy halossa, kun selkä kallistuu
    } else if (a === "bend" || a === "chop") { lean = 0.5; spineLean = 0.35; headPitch = 0.35; }
    else if (a === "pet") { lean = 0.45; spineLean = 0.3; headPitch = 0.3; }
    else if (a === "present") lean = 0.06;
    else if (a === "lay") { lean = 0.55; spineLean = 0.62; headPitch = 0.1; }
    else if (a === "bless") {
      // Kädet kiven yllä: selkä hieman eteen, katse kivessä, hengitys näkyy kevyenä huojuntana.
      lean = 0.1 + 0.02 * Math.sin(this.actionTime * Math.PI * 2 / 4.6);
      spineLean = 0.06;
      headPitch = 0.26;
    }
    else if (a === "singHips") {
      // Laulu: rinta avautuu sisäänhengityksessä, leuka nousee säkeen ajaksi.
      const breath = Math.sin(this.actionTime * Math.PI * 2 / 4.6);
      lean = -0.05 - 0.035 * breath;
      spineLean = -0.03;
      headPitch = -0.12 - 0.09 * Math.max(0, breath) + 0.025 * Math.sin(this.actionTime * 4.1);
    }
    else if (a === "tap") { lean = 0.03; headPitch = 0.14; }
    else if (carrying) lean = -0.03;
    // Hakkuussa selkä liukuu aluksi asentoon ja seuraa sitten liikettä viiveettä.
    const k = 1 - Math.exp(-(chop ? 7 + this.actionTime * 60 : 7) * dt);
    if (chop) {
      // Lantio laskee jo ennen käsien ratkaisua, jotta kirves osuu kohdalleen samassa ruudussa.
      if (this.model) this.model.position.y -= (chop.crouch - this.crouch) * this.stance;
      this.crouch = chop.crouch;
    }
    if (this.spine) this.spine.quaternion.slerp(q1.copy(this.spineRest).multiply(q2.setFromAxisAngle(AXIS_X, lean)), k);
    const spineBone = this.workBones.get("spine"), spineRest = this.idleWork.get("spine");
    if (spineBone && spineRest) spineBone.quaternion.slerp(q1.copy(spineRest).multiply(q2.setFromAxisAngle(AXIS_X, spineLean)), k);
    if (this.head && a !== "present" && !carrying) {
      q1.copy(this.headRest).multiply(q2.setFromAxisAngle(AXIS_X, headPitch));
      if (a === "singHips") q1.multiply(q2.setFromAxisAngle(UP, 0.14 * Math.sin(this.actionTime * 0.5)));
      this.head.quaternion.slerp(q1, k);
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
    const solve = (side: "L" | "R", end: THREE.Vector3, handQ?: THREE.Quaternion, elbow = pole(side)) => {
      const arm = arms[side];
      arm.upper.quaternion.copy(this.idleArms.get(`upper_arm_${side}`) ?? arm.upper.quaternion);
      arm.fore.quaternion.copy(this.idleArms.get(`forearm_${side}`) ?? arm.fore.quaternion);
      arm.upper.updateMatrixWorld(true);
      solveTwoBone(arm.upper, arm.fore, arm.l1 * s, arm.l2 * s, end, elbow);
      if (handQ) {
        arm.hand.quaternion.copy(arm.hand.parent!.getWorldQuaternion(q4).invert().multiply(handQ));
        arm.hand.updateMatrixWorld(true);
      }
    };
    const used = { L: true, R: true };
    let toolAt: { p: THREE.Vector3; q: THREE.Quaternion; hand: THREE.Matrix4 } | null = null;

    if (chop) {
      const grips = this.grips!;
      const axes = axeAxes(chop);
      const haft = new THREE.Vector3(axes.haft.x, axes.haft.y, axes.haft.z).applyQuaternion(rootQ);
      const blade = new THREE.Vector3(axes.blade.x, axes.blade.y, axes.blade.z).applyQuaternion(rootQ);
      const origin = local(chop.x, chop.y, chop.z);
      const axeQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(blade, haft.clone().cross(blade), haft));
      // Kädet ovat yhdessä vartalon edessä, joten kyynärpäät jäävät sivuille ja vain hieman alas.
      const chopPole = (side: "L" | "R") => new THREE.Vector3(side === "L" ? 1 : -1, -0.15, -0.05).applyQuaternion(rootQ);
      const aimL = this.root.worldToLocal(new THREE.Vector3(this.aim!.x, this.aim!.y, this.aim!.z));
      const place = local(aimL.x + LOG.r + 0.05, aimL.y - LOG.h * 0.35, aimL.z - 0.1);
      this.gripHaft("R", origin, haft, blade, chopPole("R"), s);
      this.gripHaft("L", origin.clone().addScaledVector(haft, chop.slide * s), haft, blade, chopPole("L"), s);
      if (chop.left < 1) {
        // Vasen käsi irti varresta: sivulla rentona, kumarruksessa uuden halon kyljessä pölkyllä.
        const on = [arms.L.upper.quaternion.clone(), arms.L.fore.quaternion.clone(), arms.L.hand.quaternion.clone()];
        solve("L", local(0.27, 0.95, 0.2).lerp(place, chop.bend));
        arms.L.hand.quaternion.copy(grips.L.rest);
        [arms.L.upper, arms.L.fore, arms.L.hand].forEach((b, i) => b.quaternion.slerp(on[i], chop.left));
        arms.L.upper.updateMatrixWorld(true);
      }
      // Kirves on käden lapsi, mutta sen paikka tulee liikkeestä: kädet tarttuvat siihen, eivät toisinpäin.
      const grab = THREE.MathUtils.smoothstep(this.actionTime, 0, 0.35);
      toolAt = { p: origin, q: axeQ, hand: arms.R.hand.matrixWorld.clone() };
      if (this.toolRest && grab >= 1) this.toolRest = null;
      if (this.toolRest) {
        toolAt.p = this.toolRest.p.clone().lerp(origin, grab);
        toolAt.q = this.toolRest.q.clone().slerp(axeQ, grab);
      }

      // Tapahtumat: isku halkaisee halon, kumarruksen keskellä uusi halo ilmestyy pölkylle.
      const prev = this.chopClock, cur = (this.chopStart + this.actionTime) % CHOP_PERIOD;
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
    } else if (a === "singHips") {
      // Kädet lanteilla: kämmen vyötäröä vasten, sormet eteen ja kyynärpäät sivuille. Ranteen paikka on
      // kiinteä juuren kehyksessä ja ratkaistaan joka ruudulla, joten kädet eivät liu'u hengittäessä.
      const rootW = this.root.getWorldQuaternion(new THREE.Quaternion());
      for (const side of ["L", "R"] as const) {
        const m = side === "L" ? 1 : -1;
        const fingers = new THREE.Vector3(HIPS_HAND.fingers[0] * m, HIPS_HAND.fingers[1], HIPS_HAND.fingers[2]).normalize();
        const palm = new THREE.Vector3(HIPS_HAND.palm[0] * m, HIPS_HAND.palm[1], HIPS_HAND.palm[2]);
        palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
        fingers.applyQuaternion(rootW);
        const palmAxis = palm.applyQuaternion(rootW).multiplyScalar(-m);      // kämmenen normaali: vasen −x, oikea +x
        const handQ = new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().makeBasis(palmAxis, fingers, palmAxis.clone().cross(fingers)));
        const hipY = arms[side].shoulder.y + HIPS_HAND.wrist[1];
        solve(side, local(HIPS_HAND.wrist[0] * m, hipY, HIPS_HAND.wrist[2]), handQ, new THREE.Vector3(m, -0.1, -0.35).applyQuaternion(rootQ));
      }
    } else if ((a === "lay" || a === "bless") && this.aim) {
      const target = this.root.worldToLocal(new THREE.Vector3(this.aim.x, this.aim.y, this.aim.z));
      const rootW = this.root.getWorldQuaternion(new THREE.Quaternion());
      for (const side of ["L", "R"] as const) {
        const m = side === "L" ? 1 : -1;
        const arm = arms[side];
        // Kämmenet alaspäin, sormet eteen ja hieman sisäänpäin.
        const fingers = new THREE.Vector3(-0.16 * m, a === "lay" ? -0.45 : -0.12, 1).normalize();
        const palm = new THREE.Vector3(0, -1, 0);
        palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
        const wrist = new THREE.Vector3(target.x + 0.1 * m, target.y + 0.1, target.z - 0.15);
        if (a === "bless") {
          // Lähes suorat käsivarret: ranteen korkeus on kiinteä, ja ulottuma tulee käsivarren mitasta.
          wrist.y = arm.shoulder.y - 0.2 + 0.015 * Math.sin(this.actionTime * Math.PI * 2 / 4.6);
          const shoulder = this.root.worldToLocal(arm.upper.getWorldPosition(new THREE.Vector3()));
          const reach = (arm.l1 + arm.l2) * 0.96;
          const dx = wrist.x - shoulder.x, dy = wrist.y - shoulder.y;
          wrist.z = shoulder.z + Math.sqrt(Math.max(0.01, reach * reach - dx * dx - dy * dy));
        }
        fingers.applyQuaternion(rootW);
        const palmAxis = palm.applyQuaternion(rootW).multiplyScalar(-m);      // kämmenen normaali: vasen −x, oikea +x
        const handQ = new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().makeBasis(palmAxis, fingers, palmAxis.clone().cross(fingers)));
        solve(side, local(wrist.x, wrist.y, wrist.z), handQ);
      }
    } else if (a === "tap") {
      // Sauva on oikean käden lapsi: käsi nousee ja laskee asentoaan muuttamatta, jolloin kärki osuu samaan kohtaan.
      const rest = arms.R.wrist;
      solve("R", local(rest.x, rest.y + staffLift(this.actionTime), rest.z), rootQ.clone().multiply(arms.R.handRootQ));
      used.L = false;
    } else if (a === "bend" || a === "chop") {
      solve("L", local(0.13, 0.42, 0.45));
      solve("R", local(-0.13, 0.42, 0.45));
    } else if (carrying) {
      const y = arms.L.shoulder.y - arms.L.l1 * 0.95;
      solve("L", local(0.12, y, 0.3));
      solve("R", local(-0.12, y, 0.3));
    }

    const kArm = chop ? (this.actionTime > 0.35 ? 1 : 1 - Math.exp(-(10 + this.actionTime * 200) * dt)) : 1 - Math.exp(-(a === "tap" ? 45 : 10) * dt);
    (["L", "R"] as const).forEach((side, i) => {
      const arm = arms[side];
      const [u, f, h] = saved[i];
      if (!used[side]) {
        // Vapaa käsi liukuu omaan lepoasentoonsa.
        const rest = 1 - Math.exp(-7 * dt);
        const target = this.idleArms.get(`upper_arm_${side}`) ?? u;
        // Selkä kallistuu eleeseen: vapaa käsi nousee saman verran eikä jää selän taakse. Hameen edessä vähän enemmän.
        const lift = lean + spineLean + (this.handsInFront ? 0.12 : 0);
        arm.upper.quaternion.copy(u.slerp(lift ? this.pitchArm(arm.upper, target, -lift) : target, rest));
        arm.fore.quaternion.copy(f.slerp(this.idleArms.get(`forearm_${side}`) ?? f, rest));
        arm.hand.quaternion.copy(h);
        return;
      }
      arm.upper.quaternion.copy(u.slerp(arm.upper.quaternion, kArm));
      arm.fore.quaternion.copy(f.slerp(arm.fore.quaternion, kArm));
      arm.hand.quaternion.copy(h.slerp(arm.hand.quaternion, kArm));
    });
    if (!toolAt || !this.tool) return 0;
    if (this.toolRest) this.pinTool(this.tool, arms.R.hand, toolAt.p, toolAt.q);
    else {
      // Paikka ratkaistun käden kehyksessä: kesken liu'un kirves pysyy silti nyrkissä.
      const m = toolAt.hand.invert().multiply(new THREE.Matrix4().compose(toolAt.p, toolAt.q, this.root.scale));
      m.decompose(v1, q1, v2);
      const kTool = 1 - Math.exp(-(10 + this.actionTime * 200) * dt);
      this.tool.position.lerp(v1, kTool);
      this.tool.quaternion.slerp(q1, kTool);
    }
    return chop!.left;
  }

  /**
   * Käsi puristaa varren pisteessä `at`: nyrkin otekanava kulkee varren suuntaan ja käsi kiertyy varren
   * ympäri niin, että ranne jää mahdollisimman suoraksi. Kyynärvarren suunta riippuu ranteen paikasta,
   * joten ratkaisu haetaan muutamalla kierroksella. Puolet ranteen kierrosta tehdään kyynärvarrella.
   */
  private gripHaft(side: "L" | "R", at: THREE.Vector3, haft: THREE.Vector3, blade: THREE.Vector3, pole: THREE.Vector3, s: number) {
    const arm = this.arms![side], grip = this.grips![side];
    arm.upper.quaternion.copy(this.idleArms.get(`upper_arm_${side}`) ?? arm.upper.quaternion);
    arm.fore.quaternion.copy(this.idleArms.get(`forearm_${side}`) ?? arm.fore.quaternion);
    arm.upper.updateMatrixWorld(true);
    const shoulder = arm.upper.getWorldPosition(new THREE.Vector3());
    const wrist = at.clone(), handQ = new THREE.Quaternion(), fore = new THREE.Vector3(), knuckles = new THREE.Vector3();
    for (let i = 0; i < 6; i++) {
      fore.copy(wrist).sub(elbowPoint(shoulder, arm.l1 * s, arm.l2 * s, wrist, pole)).normalize();
      // Pieni veto terän suuntaan: rystyset terän puolella kuten oikeassa otteessa.
      knuckles.copy(fore).addScaledVector(haft, -fore.dot(haft)).addScaledVector(blade, 0.25).normalize();
      handQ.copy(alignPair(grip.d, grip.straight, haft, knuckles));
      wrist.copy(at).sub(grip.p.clone().multiplyScalar(s).applyQuaternion(handQ));
    }
    solveTwoBone(arm.upper, arm.fore, arm.l1 * s, arm.l2 * s, wrist, pole);
    const inFore = arm.fore.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(handQ).multiply(grip.rest.clone().invert());
    let twist = 2 * Math.atan2(inFore.y, inFore.w);
    twist = Math.atan2(Math.sin(twist), Math.cos(twist));
    arm.fore.quaternion.multiply(q1.setFromAxisAngle(UP, twist * 0.5));
    arm.fore.updateMatrixWorld(true);
    arm.hand.quaternion.copy(arm.fore.getWorldQuaternion(q4).invert().multiply(handQ));
    arm.hand.updateMatrixWorld(true);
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
      updateTurn(this.turn, dt, distance, this.action === "idle" || this.action === "present" || this.action === "listen");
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

  /** Onko pelaaja, toinen kyläläinen tai koira kulkusuunnassa edessä. Kyläläinen ja koira ohitetaan 2 s:n odotuksen jälkeen. */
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
    // Koira väistää itse (`dogLife.ts`); sitä odotetaan hetki, paitsi kun koira on määränpäässä (silitys).
    const goal = m.path[m.path.length - 1];
    if (m.waited < 2) {
      for (const a of animals.values()) {
        const d = a.dog;
        if (d && Math.hypot(d.x - goal.x, d.z - goal.z) > 1.1 && inWay(d.x, d.z)) return true;
      }
    }
    return false;
  }

  private updateMove(dt: number, focus: THREE.Vector3 | null) {
    const m = this.move;
    // Penkiltä noustaan ensin, ja vasta sitten lähdetään kävelemään.
    if ((!m.path.length && m.speed <= 0) || this.seat?.active) {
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
  private updateWalkLegs(dt: number) {
    // Hakkuussa seistään hieman leveämmässä haarassa, oikea jalka taaempana, ja joustetaan polvista.
    const chopping = this.action === "chop" && !this.turningToChop && !!this.tool;
    this.stance += ((chopping ? 1 : 0) - this.stance) * (1 - Math.exp(-7 * dt));
    const legs = this.legs, model = this.model;
    if (!legs || !model) return;
    const g = this.gait, w = g.weight;
    const st = this.stance;
    const slope = this.footSlope(legs);
    if (w < 0.001 && st < 0.001 && !slope) { model.position.y = 0; return; }
    const turnLift = slope && w < 0.5 ? stepLift(this.turn) : null;
    const lift = (FOLK_GAIT.liftBase + FOLK_GAIT.liftPerSpeed * this.move.speed) * this.legScale * w;
    let drop = 0;
    for (const side of ["L", "R"] as const) {
      const leg = legs[side];
      const c = footCycle(g.phase + (side === "L" ? 0 : 0.5), g.duty);
      const t = this.footTarget[side].copy(leg.ankle);
      t.z += c.along * g.stepLen * w;
      t.y += c.up * lift;
      t.x -= Math.sign(leg.ankle.x) * 0.03 * w;
      t.x += Math.sign(leg.ankle.x) * 0.03 * st;
      t.z += (side === "L" ? 0 : -0.05) * st;
      if (slope) t.y += this.groundUnder(t.x, t.z) + (turnLift ? turnLift[side] * 0.07 : 0);
      const reach = (leg.l1 + leg.l2) * 0.995;
      const dx = t.x - leg.hip.x, dz = t.z - leg.hip.z;
      const needY = Math.sqrt(Math.max(0.01, reach * reach - dx * dx - dz * dz));
      drop = Math.max(drop, ((leg.hip.y - t.y) - needY) * (1 - c.up));
    }
    model.position.y = -Math.max(0, drop) * 0.9 - this.crouch * st;
    this.root.updateMatrixWorld(true);
    const s = this.root.scale.x;
    const rootQ = this.root.quaternion;
    const pole = new THREE.Vector3(0, 0, 1).applyQuaternion(rootQ);
    const k = Math.min(1, Math.max(w, st) * 3 + (slope?.weight ?? 0));
    for (const side of ["L", "R"] as const) {
      const leg = legs[side];
      leg.thigh.quaternion.copy(leg.thighRest);
      leg.shin.quaternion.copy(leg.shinRest);
      leg.foot.quaternion.copy(leg.footRest);
      leg.thigh.updateMatrixWorld(true);
      const end = this.root.localToWorld(new THREE.Vector3().copy(this.footTarget[side]));
      solveTwoBone(leg.thigh, leg.shin, leg.l1 * s, leg.l2 * s, end, pole);
      // Jalkapohja pysyy maan suuntaisena kuten lepoasennossa.
      const want = q4.copy(rootQ);
      if (slope) want.multiply(slope.tilt);
      want.multiply(leg.footRootQ);
      leg.foot.quaternion.copy(leg.foot.parent!.getWorldQuaternion(q5).invert().multiply(want));
      if (k < 1) {
        leg.thigh.quaternion.copy(q1.copy(leg.thighRest).slerp(leg.thigh.quaternion, k));
        leg.shin.quaternion.copy(q1.copy(leg.shinRest).slerp(leg.shin.quaternion, k));
        leg.foot.quaternion.copy(q1.copy(leg.footRest).slerp(leg.foot.quaternion, k));
      }
    }
  }

  /** Maan korkeus juuren kehyksen pisteessä suhteessa juureen (mallin mittakaavassa). */
  private groundUnder(lx: number, lz: number): number {
    const s = this.root.scale.x, sin = Math.sin(this.root.rotation.y), cos = Math.cos(this.root.rotation.y);
    const x = this.root.position.x + (lx * cos + lz * sin) * s, z = this.root.position.z + (lz * cos - lx * sin) * s;
    return (this.def.ground!(x, z) - this.root.position.y) / s;
  }

  /** Rinteen kallistus jalkaterille; null, kun hahmo ei seuraa rinnettä tai maa on käytännössä tasainen. */
  private footSlope(legs: Record<"L" | "R", LegChain>): { tilt: THREE.Quaternion; weight: number } | null {
    if (!this.def.slopeFeet || !this.def.ground || this.seat?.active) return null;
    const e = 0.22, x = Math.abs(legs.L.ankle.x);
    const front = this.groundUnder(0, e) - this.groundUnder(0, -e), side = this.groundUnder(x, 0) - this.groundUnder(-x, 0);
    const weight = THREE.MathUtils.smoothstep(Math.max(Math.abs(front) / (2 * e), Math.abs(side) / (2 * x)), 0.015, 0.06);
    if (weight <= 0) return null;
    const normal = new THREE.Vector3(-side / (2 * x), 1, -front / (2 * e)).normalize();
    return { tilt: new THREE.Quaternion().setFromUnitVectors(UP, normal), weight };
  }

  /** Istuma-asento seisovan asennon päälle: istutaan vasta, kun on käännytty selin penkkiin. */
  private updateSeat(dt: number) {
    const seat = this.seat;
    if (!seat) return;
    const seated = isSeatAction(this.action) && !this.moving && this.move.speed <= 0.01 && this.turn.target === null;
    seat.update(dt, seated, this.action === "play", this.look);
    if (seat.active || !this.turnAfterRising) return;
    const { x, z } = this.turnAfterRising;
    this.turnAfterRising = null;
    if (this.turn.engaged) requestTurn(this.turn, this.x, this.z, x, z);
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
    this.seat?.restore();
    this.routine?.update(dt, this);
    const previousPhase = this.gait.phase;
    this.updateMove(dt, focus);
    this.updateAction(dt, focus);
    this.updateWalkLegs(dt);
    this.updateSeat(dt);
    this.updateCarried();
    const landed = this.move.speed > 0.2 && !this.seat?.active ? landedFoot(previousPhase, this.gait.phase) : null;
    if (landed && this.legs) wetFootfall(this.legs[landed].foot, this.move.speed);
  }
}

/** Tuo kyläläisen näkymään, kun malli on ladattu. */
export function spawnVillager(scene: THREE.Scene, def: VillagerDef): Promise<void> {
  return Promise.all([loadBody(def.url), def.clips ? null : loadFolkDress(def.character, load)]).then(([gltf, dress]) => {
    if (def.clips) {
      const c = new ClipVillager({ ...def, clips: def.clips }, gltf.scene, gltf.animations);
      scene.add(c.root);
      living.push(c);
      if (def.id) {
        clipVillagers.set(def.id, c);
        c.onGone = () => {
          c.root.removeFromParent();
          const i = living.indexOf(c);
          if (i >= 0) living.splice(i, 1);
          clipVillagers.delete(def.id!);
        };
      }
      return;
    }
    const v = new Villager(def, gltf.scene, gltf.animations, dress);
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
  /** Tunniste (puhuttelu ja savutestit), esim. "koira". */
  id?: string;
  /** Solmun nimi, jos tiedostossa on useita eläimiä (kukko ja kana); muuten koko tiedosto. */
  node?: string;
  x: number; y: number; z: number; yaw: number;
  scale?: number;
  /** idle = toistaa leikettä `clip` paikallaan; dog = koiran käytös (`dogLife.ts`); pig = possu aitauksessa (`pigLife.ts`). */
  behavior?: "idle" | "dog" | "pig";
  clip?: string;
  /** Koiran tyyli, paikat ja reitinhaku. */
  dog?: {
    cfg: DogConfig;
    place: DogPlace;
    /** Kenen perässä koira kulkee (emännän tunniste). */
    leader?: string;
    /** Lapsi, joka käy silittämässä: tunniste ja rutiinin asema. */
    petter?: { id: string; station: string };
  };
  pen?: PigPen;
  /** Maan korkeus liikkuvalle eläimelle. */
  ground?: (x: number, z: number) => number;
  /** Oliot, joiden x ja z siirretään eläimen mukana (liikkuva este, puhuteltava). */
  follow?: { x: number; z: number }[];
}

interface Brain { readonly m: { x: number; z: number; yaw: number }; clip: string; timeScale: number; fade: number }

const animals = new Map<string, Animal>();

/** Etäisyys lähimpään paikallaan tonkivaan pihasikaan. */
export function rootingPigDistance(point: { x: number; z: number }): number {
  let nearest = Infinity;
  for (const animal of animals.values()) {
    const pig = animal.pig;
    if (pig?.state !== "root" || pig.clip !== "tonkii") continue;
    nearest = Math.min(nearest, Math.hypot(pig.m.x - point.x, pig.m.z - point.z));
  }
  return nearest;
}

class Animal implements Living {
  readonly root = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private weights = new Map<string, number>();
  private current = "";
  readonly dog: DogBrain | null = null;
  readonly pig: PigBrain | null = null;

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
    if (def.behavior === "dog" && def.dog) this.dog = new DogBrain(def.x, def.z, def.yaw, def.dog.cfg, def.dog.place);
    if (def.behavior === "pig" && def.pen) this.pig = new PigBrain(def.x, def.z, def.yaw, def.pen);
    if (gltf.animations.length && !def.node) {
      this.mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) {
        const a = this.mixer.clipAction(clip);
        a.play();
        a.setEffectiveWeight(0);
        a.time = Math.random() * clip.duration;
        this.actions.set(clip.name, a);
        this.weights.set(clip.name, 0);
      }
      const first = this.brain?.clip ?? def.clip ?? gltf.animations[0].name;
      if (this.actions.has(first)) { this.weights.set(first, 1); this.actions.get(first)!.setEffectiveWeight(1); this.current = first; }
    }
  }

  private get brain(): Brain | null { return this.dog ?? this.pig; }

  /** Puhuteltu koira istahtaa ja katsoo puhujaa. */
  attend(x: number, z: number) { this.dog?.attend(x, z); }

  private senses(focus: THREE.Vector3 | null): DogSenses {
    const d = this.def.dog!;
    const walker = (v: Villager) => ({ x: v.x, z: v.z, yaw: v.heading, moving: v.moving });
    const leaderV = d.leader ? villagers.get(d.leader) : undefined;
    const petterV = d.petter ? villagers.get(d.petter.id) : undefined;
    const r = petterV?.routineState();
    const coming = r && r.key === d.petter!.station && (r.phase === "travel" || r.phase === "dwell" || r.phase === "held");
    const petter = coming ? { x: petterV!.x, z: petterV!.z, petting: r!.phase !== "travel" } : null;
    const walkers: Walker[] = [];
    for (const v of villagers.values()) if (v.moving && !(coming && v === petterV)) walkers.push(walker(v));
    return { player: focus ? { x: focus.x, z: focus.z } : null, leader: leaderV ? walker(leaderV) : null, walkers, petter };
  }

  /** Leikkeiden painot liukuvat kohti nykyistä leikettä; summa pysyy yhtenä. */
  private blend(dt: number, clip: string, timeScale: number, fade: number) {
    if (!this.mixer || !this.actions.has(clip)) return;
    if (clip !== this.current) {
      const a = this.actions.get(clip)!;
      // Kertaliike (tassu) alkaa alusta; silmukat jatkavat omasta kohdastaan.
      if ((this.weights.get(clip) ?? 0) < 0.05 && clip === "tassu") a.time = 0;
      this.current = clip;
    }
    const k = Math.min(1, dt / Math.max(0.05, fade));
    let sum = 0;
    for (const [name, w] of this.weights) {
      const next = name === clip ? w + (1 - w) * k : w * (1 - k);
      this.weights.set(name, next < 0.002 ? 0 : next);
      sum += next < 0.002 ? 0 : next;
    }
    for (const [name, w] of this.weights) {
      const a = this.actions.get(name)!;
      a.setEffectiveWeight(sum > 0 ? w / sum : 0);
      a.setEffectiveTimeScale(name === clip ? timeScale : a.getEffectiveTimeScale());
    }
  }

  update(dt: number, focus: THREE.Vector3 | null) {
    if (this.dog) this.dog.update(dt, this.senses(focus));
    else if (this.pig) this.pig.update(dt);
    const b = this.brain;
    if (!b) { this.mixer?.update(dt); return; }
    this.blend(dt, b.clip, b.timeScale, b.fade);
    this.mixer?.update(dt);
    const { x, z, yaw } = b.m;
    this.root.position.set(x, this.def.ground ? this.def.ground(x, z) : this.def.y, z);
    this.root.rotation.y = yaw;
    for (const f of this.def.follow ?? []) { f.x = x; f.z = z; }
  }

  debug(id: string) {
    const d = this.dog, p = this.pig;
    return {
      id, x: +this.root.position.x.toFixed(2), z: +this.root.position.z.toFixed(2), clip: this.current,
      ...(d ? { task: d.task.k, pose: d.pose, greeting: d.greeting, speed: +d.m.speed.toFixed(2) } : {}),
      ...(p ? { state: p.state } : {}),
    };
  }
}

/** Liikkuvan eläimen paikka ja suunta (lapsen silitysasema seuraa koiraa), tai null ennen latausta. */
export function animalPose(id: string): { x: number; z: number; yaw: number; moving: boolean } | null {
  const a = animals.get(id)?.dog;
  return a ? { x: a.x, z: a.z, yaw: a.yaw, moving: a.moving } : null;
}

/** Onko koira juossut pelaajaa vastaan tällä käynnillä? */
export function dogHasGreeted(): boolean {
  return animals.get("koira")?.dog?.hasGreeted === true;
}

/** Savutesteille: koira juoksee vastaan seuraavalla pelaajan liikkeellä (`__world.dogGreet()`). */
export function dogGreetNext(): boolean {
  const d = animals.get("koira")?.dog;
  d?.greetNext();
  return !!d;
}

/** Savutesteille: liikkuvien eläinten tila (`__world.animals()`). */
export function animalDebug() {
  return [...animals.entries()].map(([id, a]) => a.debug(id));
}

/** Tuo eläimen näkymään, kun malli on ladattu. */
export function spawnAnimal(scene: THREE.Scene, def: AnimalDef): Promise<void> {
  return load(def.url).then((gltf) => {
    const a = new Animal(def, gltf);
    scene.add(a.root);
    living.push(a);
    if (def.id && (a.dog || a.pig)) animals.set(def.id, a);
  });
}
