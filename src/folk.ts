// Pihan väki: paikallaan seisovat kyläläiset ja eläimet. Nämä eivät ole taistelijoita
// (Fighter/Actor), vaan kevyitä hahmoja, joilla ei ole elämää, tekoälyä eikä osumia.
// Kyläläiset asetetaan koodilla lepoasentoon ja he kääntävät päätään kulkijan perään;
// eläimet toistavat lähdemalliensa valmiita animaatioleikkeitä (AnimationMixer).
// Sijoittelu (kuka seisoo missä) on world.ts:ssä.
import * as THREE from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { bellowsMotion, hammerMotion } from "./smithyMotion";
import { newTurnState, requestTurn, stepLift, updateTurn, type TurnState } from "./npcTurn";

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
const living: Living[] = [];
const villagers = new Map<string, Villager>();
/** Kesto, jonka kuluessa poistuva hahmo pienenee ja vaipuu maahan (s). */
const VANISH_SECONDS = 2.2;

/**
 * Kevyen kyläläishahmon ajonaikainen toiminta. Tämä ei tee hahmosta taistelijaa eikä anna
 * sille elämää tai tekoälyä: kohtaaminen päättää, milloin toiminta vaihtuu. Uusia Louhen
 * kykyjä voidaan myöhemmin lisätä tähän rajapintaan ilman Fighter/Actor-kytkentää.
 */
export type VillagerAction = "idle" | "sing" | "hit" | "hammer" | "bellows" | "quench";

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

/** Päivittää kaikki kyläläiset ja eläimet. focus = kulkija, jota kyläläiset katsovat. */
export function updateFolk(dt: number, focus: THREE.Vector3 | null) {
  for (const l of living) l.update(dt, focus);
}

class Villager implements Living {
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
  vanishing = false;
  private vanishT = 0;
  private baseScale = 1;
  private baseY = 0;
  onGone: (() => void) | null = null;

  get currentAction(): VillagerAction { return this.action; }
  get turnState(): Readonly<TurnState> { return this.turn; }

  turnToward(x: number, z: number): boolean {
    if (this.def.lying || this.vanishing || this.action !== "idle" || this.returningFromWork) return false;
    return requestTurn(this.turn, this.root.position.x, this.root.position.z, x, z);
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
    if (!def.lying) this.buildActionPoses(rig);
    this.action = def.action ?? "idle";
    this.actionBeforeHit = this.action;

    this.root.position.set(def.x, def.y, def.z);
    this.root.rotation.y = def.yaw;
    this.root.scale.setScalar(def.scale ?? 1);
    this.turn = newTurnState(def.yaw);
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
      this.updateWork(dt);
      return;
    }
    const targetArms = this.action === "sing" ? this.singArms : this.action === "hit" ? this.hitArms : this.idleArms;
    const rate = this.action === "hit" ? 18 : this.action === "sing" ? 5.5 : 7;
    const blend = 1 - Math.exp(-rate * dt);
    for (const [name, target] of targetArms) this.actionBones.get(name)?.quaternion.slerp(target, blend);
    if (this.returningFromWork) {
      for (const [name, target] of this.idleWork) {
        if (this.actionBones.has(name)) continue; // käsivarret palautuvat yllä valittuun idle/sing-asentoon
        this.workBones.get(name)?.quaternion.slerp(target, blend);
      }
      if (this.actionTime > 0.7) this.returningFromWork = false;
    }
    this.updateBodyTurn(dt, focus);

    if (this.action === "idle") {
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
      if (this.spine) {
        q1.setFromAxisAngle(v1.set(1, 0, 0), Math.sin(this.t * 1.25) * 0.012);
        this.spine.quaternion.slerp(q2.copy(this.spineRest).multiply(q1), blend);
      }
      return;
    }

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

  /**
   * Vartalon käännös puhujaa kohti (`npcTurn.ts`): juuri kiertyy ja jalat nousevat vuorotellen
   * pikkuaskeliksi. Pää seuraa kulkijaa omalla katseellaan, joten katse johtaa ja vartalo seuraa.
   */
  private updateBodyTurn(dt: number, focus: THREE.Vector3 | null) {
    const distance = focus ? Math.hypot(focus.x - this.root.position.x, focus.z - this.root.position.z) : null;
    updateTurn(this.turn, dt, distance, this.action === "idle");
    this.root.rotation.y = this.turn.yaw;
    if (this.returningFromWork) return;        // jalat palaavat vielä työasennosta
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
    this.updateAction(dt, focus);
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
