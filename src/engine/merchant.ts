import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import merchantUrl from "../../assets/kulkukauppias.glb?url";
import travellers from "../../assets/matkavaki.json";
import { isWideAmbushTerrain, parseAmbushSite } from "../ambushTerrain";
import { WIDE_HALF, wideLand } from "../ambushWide";
import { aimBone } from "../boneIk";
import type { CircleCollider } from "../collision";
import { loadGltf } from "../folk";
import { t } from "../i18n";
import { addTalkable, removeTalkable, TALK_ZONE, type Talkable } from "../interact";
import { rngStream } from "../map/placement";
import { wrapAngle } from "../npcTurn";
import { AMBUSH_RZ, type MapDir } from "../sceneLayout";
import { sceneTrails } from "../sceneTrails";
import { groundHeight } from "../world";
import { peace, type Encounter } from "./encounter";
import { g } from "./state";
import { scene, world } from "./view";

export const MERCHANT_NPC_ID = "kulkukauppias";
const MODEL = travellers.hahmot.kulkukauppias;
const RADIUS = 0.30;
/** Polun pää, jonka yli kauppias poistuu, ja kohta, josta hän lähtee kävelemään sankaria vastaan. */
let END_Z = AMBUSH_RZ + 3;
let START_Z = -END_Z;
const WAVE_DURATION = 1.65;
const TURN_RATE = 3.8;
const MAP_ROTATION: Record<MapDir, number> = { n: 0, e: Math.PI / 2, s: Math.PI, w: -Math.PI / 2 };

interface Merchant {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  walk: THREE.AnimationAction;
  idle: THREE.AnimationAction;
  action: THREE.AnimationAction;
  arm: [THREE.Object3D, THREE.Object3D, THREE.Object3D];
  /** Muista mikserin oma asento ennen elettä, sillä muuttumaton kanava ei aina kirjoitu seuraavalla ruudulla. */
  armPose: [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion];
  talkable: Talkable;
  greeted: boolean;
  wave: number;
  point: { yaw: number; elapsed: number } | null;
  carry: { pack: string; staff: boolean; pouches: boolean };
}

let seed = 0;
let travel: MapDir = "n";
let path = sceneTrails("ambush")[0].slice().reverse();
let pendingModel: Promise<GLTF | null> | null = null;
let merchant: Merchant | null = null;
let collider: CircleCollider | null = null;
let visit = 0;

export function configureMerchant(site: string | null) {
  const parsed = parseAmbushSite(site);
  seed = parsed?.seed ?? 0;
  travel = parsed?.travel ?? "n";
  const variant = { terrain: parsed?.terrain ?? "forest", side: parsed?.side ?? "r" } as const;
  path = sceneTrails("ambush", variant)[0].slice().reverse();
  // Pitkällä polulla kauppias tulee vastaan kohtaamispisteen takaa, ei polun toisesta päästä.
  const wide = isWideAmbushTerrain(variant.terrain) ? wideLand(variant.terrain, variant.side) : null;
  END_Z = wide ? WIDE_HALF + 3 : AMBUSH_RZ + 3;
  START_Z = wide ? wide.meet.z - 14 : -END_Z;
  pendingModel = loadGltf(merchantUrl).catch((error: unknown) => {
    console.warn("Kulkukauppiaan mallia ei voitu ladata", error);
    return null;
  });
}

function pathX(z: number) {
  const right = path.findIndex((point) => point.z > z);
  if (right < 0) return path[path.length - 1].x;
  if (right === 0) return path[0].x;
  const a = path[right - 1], b = path[right];
  return THREE.MathUtils.lerp(a.x, b.x, (z - a.z) / (b.z - a.z));
}

function spawnMerchant(model: GLTF): Merchant {
  const root = clone(model.scene);
  root.name = MERCHANT_NPC_ID;
  const random = rngStream(seed, "merchant-appearance");
  const choose = <T>(options: readonly T[]) => options[Math.floor(random() * options.length)];
  const outfit = choose(MODEL.asut);
  const pack = choose(MODEL.vaihtoehdot.kantamus);
  const staff = random() < 0.6;
  const pouches = random() < 0.75;
  const show = (name: string, value: boolean) => { root.getObjectByName(name)!.visible = value; };
  for (const name of MODEL.piilossa_oletuksena) show(name, false);
  for (const variants of [MODEL.vaihtoehdot.tukka, MODEL.vaihtoehdot.parta, MODEL.vaihtoehdot.kantamus]) {
    const selected = variants === MODEL.vaihtoehdot.kantamus ? pack : choose(variants);
    for (const name of variants) show(name, name === selected);
  }
  const part = (name: string) => `char_${MERCHANT_NPC_ID}_${name}`;
  show(part("lakki"), outfit.osat.lakki !== null);
  show(part("pussit"), pouches);
  const stick = root.getObjectByName("kavelysauva")!;
  stick.visible = staff;
  root.getObjectByName("mount_kavelysauva")!.add(stick);
  stick.position.set(0, 0, 0);
  stick.quaternion.identity();

  const colors: Record<string, string> = { ...MODEL.oletusvarit, ...outfit.varit };
  const materials = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  root.traverseVisible((object) => {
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
  root.addEventListener("removed", () => {
    for (const material of materials.values()) {
      if (material.name === "T_Nauha") {
        material.map?.dispose();
        material.normalMap?.dispose();
      }
      material.dispose();
    }
  });

  const mixer = new THREE.AnimationMixer(root);
  const clip = (name: string) => mixer.clipAction(model.animations.find((item) => item.name === name + (staff ? "" : "_vapaa"))!);
  const walk = clip("kavely"), idle = clip("seisoo");
  const arm = ["upper_arm_L", "forearm_L", "hand_L"].map((name) => root.getObjectByName(name)!) as Merchant["arm"];
  const spawn = world.collision.depenetrateDisc(pathX(START_Z), START_Z, RADIUS);
  root.position.set(spawn.x, groundHeight(spawn.x, spawn.z), spawn.z);
  walk.play();
  mixer.update(0);
  scene.add(root);
  const talkable: Talkable = { id: MERCHANT_NPC_ID, name: t("merchant.name"), x: spawn.x, z: spawn.z };
  addTalkable(talkable);
  collider ??= world.collision.addDynamic({
    id: MERCHANT_NPC_ID, kind: "circle", x: spawn.x, z: spawn.z, radius: RADIUS,
    blocksMovement: true, blocksMelee: false, blocksCamera: false,
  });
  Object.assign(collider, { x: spawn.x, z: spawn.z, blocksMovement: true });
  return {
    root, mixer, walk, idle, action: walk, arm, armPose: arm.map((bone) => bone.quaternion.clone()) as Merchant["armPose"],
    talkable, greeted: false, wave: 0, point: null, carry: { pack, staff, pouches },
  };
}

function removeMerchant() {
  if (!merchant) return;
  if (collider) collider.blocksMovement = false;
  merchant.mixer.stopAllAction();
  merchant.mixer.uncacheRoot(merchant.root);
  merchant.root.removeFromParent();
  removeTalkable(MERCHANT_NPC_ID);
  merchant = null;
}

const armDir = new THREE.Vector3();
function animate(npc: Merchant, dt: number, moving: boolean, wave = 0, point = 0) {
  const next = moving ? npc.walk : npc.idle;
  if (next !== npc.action) {
    next.reset().play().crossFadeFrom(npc.action, 0.24, false);
    npc.action = next;
  }
  npc.arm.forEach((bone, i) => bone.quaternion.copy(npc.armPose[i]));
  npc.mixer.update(dt);
  npc.arm.forEach((bone, i) => npc.armPose[i].copy(bone.quaternion));

  const weight = Math.max(wave, point);
  if (weight <= 0) return;
  const [upper, lower, hand] = npc.arm;
  const yaw = npc.root.rotation.y;
  // Vasen käsi jää vapaaksi myös sauvallisella hahmolla.
  const aim = (bone: THREE.Object3D, x: number, y: number, z: number) => {
    armDir.set(Math.cos(yaw) * x + Math.sin(yaw) * z, y, Math.cos(yaw) * z - Math.sin(yaw) * x);
    aimBone(bone, armDir);
  };
  if (wave > 0) {
    const sway = Math.sin(npc.wave * 17) * 0.20;
    aim(upper, 0.8, -0.3, 0.46);
    aim(lower, 0.26 + sway, 0.93, 0.19);
    aim(hand, 0.26 + sway, 0.94, 0.17);
  } else {
    aim(upper, 0.45, 0.05, 0.89);
    aim(lower, 0.37, 0.1, 0.92);
    aim(hand, 0.37, 0.1, 0.92);
  }
  npc.arm.forEach((bone, i) => { bone.quaternion.slerp(npc.armPose[i], 1 - weight); });
}

function face(npc: Merchant, target: number, dt: number) {
  const offset = wrapAngle(target - npc.root.rotation.y);
  npc.root.rotation.y = wrapAngle(npc.root.rotation.y + THREE.MathUtils.clamp(offset, -TURN_RATE * dt, TURN_RATE * dt));
}

function playerYaw(npc: Merchant) {
  return Math.atan2(g.player.pos.x - npc.talkable.x, g.player.pos.z - npc.talkable.z);
}

/** Kun kartalla kuljetaan esimerkiksi itään, kartan itä vastaa kohtauksen etupolkua (−z). */
export function pointMerchantToward(dx: number, dz: number) {
  if (!merchant) return;
  const yaw = Math.hypot(dx, dz) > 0 ? Math.atan2(dx, dz) + MAP_ROTATION[travel] : Math.PI;
  merchant.point = { yaw, elapsed: 0 };
}

function point(npc: Merchant, dt: number): boolean {
  const gesture = npc.point;
  if (!gesture) return false;
  gesture.elapsed += dt;
  // Vartalo jää osoittavaa käsivartta hiukan oikeammalle, jotta käsi näkyy sivulta.
  face(npc, gesture.yaw - 0.39, dt);
  const fadeIn = THREE.MathUtils.smoothstep(gesture.elapsed, 0.12, 0.8);
  const fadeOut = 1 - THREE.MathUtils.smoothstep(gesture.elapsed, 2.8, 3.2);
  animate(npc, dt, false, 0, fadeIn * fadeOut);
  if (gesture.elapsed >= 3.2) npc.point = null;
  return true;
}

/** Peli pysähtyy keskustelun ajaksi. Käsi ja katse liikkuvat silti. */
export function updateMerchantDialogue(dt: number) {
  const npc = merchant;
  if (!npc || g.encounter !== merchantEncounter) return;
  npc.greeted = true;
  npc.wave = 0;
  if (point(npc, dt)) return;
  face(npc, playerYaw(npc), dt);
  animate(npc, dt, false);
}

function walkPast(npc: Merchant, dt: number) {
  const body = collider!;
  const { x, z } = npc.talkable;
  const player = g.player.pos;
  const farZ = z + 1.4;
  const lane = pathX(farZ);
  // Pysytään polulla, mutta ohitetaan sankari hänen vastakkaiselta puoleltaan.
  const side = Math.abs(player.z - z) < 2.2 && Math.abs(player.x - lane) < 1.0
    ? (player.x < x ? 1 : -1) * 1.0 : 0;
  const heading = Math.atan2(lane + side - x, farZ - z);
  if (npc.action === npc.idle && Math.abs(wrapAngle(heading - npc.root.rotation.y)) > 0.55) {
    face(npc, heading, dt);
    animate(npc, dt, false);
    return;
  }
  const step = MODEL.kavelynopeus * dt;
  body.blocksMovement = false;
  const target = world.collision.moveDisc(x, z, Math.sin(heading) * step, Math.cos(heading) * step, RADIUS);
  const playerDist = Math.hypot(player.x - x, player.z - z);
  const nextDist = Math.hypot(player.x - target.x, player.z - target.z);
  if (nextDist < g.player.radius + RADIUS && nextDist < playerDist) {
    // Lähellä jo seisova pelaaja saa kulkea ohi. Jos linja on tukossa, otetaan askel sivuun.
    const lateral = world.collision.moveDisc(x, z, (player.x < x ? 1 : -1) * step, 0, RADIUS);
    target.x = lateral.x;
    target.z = lateral.z;
  }
  body.blocksMovement = true;
  const distance = Math.hypot(target.x - x, target.z - z);
  const moving = distance > 1e-4;
  if (moving) {
    npc.walk.setEffectiveTimeScale(Math.min(1, distance / step));
    face(npc, Math.atan2(target.x - x, target.z - z), dt);
    npc.talkable.x = body.x = target.x;
    npc.talkable.z = body.z = target.z;
    npc.root.position.set(target.x, groundHeight(target.x, target.z), target.z);
  }
  animate(npc, dt, moving);
  if (target.z >= END_Z) removeMerchant();
}

export const merchantEncounter: Encounter = {
  ...peace,
  start() {
    peace.start();
    removeMerchant();
    const currentVisit = ++visit;
    void pendingModel?.then((model) => {
      if (model && visit === currentVisit && g.encounter === merchantEncounter) merchant = spawnMerchant(model);
    }).catch((error: unknown) => console.warn("Kulkukauppiasta ei voitu tuoda polulle", error));
  },
  update(dt) {
    const npc = merchant;
    if (!npc || dt <= 0 || point(npc, dt)) return;
    const { x, z } = npc.talkable;
    if (!npc.greeted && Math.hypot(g.player.pos.x - x, g.player.pos.z - z) <= TALK_ZONE.range - 0.12) {
      npc.greeted = true;
      npc.wave = WAVE_DURATION;
    }
    if (npc.wave > 0) {
      npc.wave = Math.max(0, npc.wave - dt);
      face(npc, playerYaw(npc), dt);
      const rise = THREE.MathUtils.smoothstep(WAVE_DURATION - npc.wave, 0, 0.32);
      const lower = THREE.MathUtils.smoothstep(npc.wave, 0, 0.3);
      animate(npc, dt, false, rise * lower);
    } else walkPast(npc, dt);
  },
};

export function merchantDebug() {
  const npc = merchant;
  return npc && {
    position: npc.root.position.toArray(), yaw: npc.root.rotation.y, greeted: npc.greeted,
    waving: npc.wave > 0, pointing: npc.point !== null, walking: npc.action === npc.walk, ...npc.carry,
  };
}
