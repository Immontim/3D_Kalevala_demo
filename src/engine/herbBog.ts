import { battleNear, escapeStep, escaped } from "./pathWildlife";
// Yrttisuo 3D-maailmassa: kalman kyyn malli, isku ja kuolema sekä kaksi poimittavaa, jotka muori pyytää.
// Kyyn käyttäytyminen on puhtaassa moduulissa hunt/viper.ts ja maasto tiedostossa herbBogLayout.ts.
import * as THREE from "three";
import viperUrl from "../../assets/animals/kyy.glb?url";
import dreamMushroomsUrl from "../../assets/unisienet.glb?url";
import plantUrl from "../../assets/suopursu.glb?url";
import { angleBetween, damageAfterArmour, inStrikeZone } from "../combat";
import { loadGltf } from "../folk";
import { DREAM_MUSHROOMS, HERB_PLANT, VIPER_DEN } from "../herbBogLayout";
import type { ArrowBody } from "../hunt/archery";
import { VIPER, killViper, spawnViper, updateViper, viperDangerous, type Viper } from "../hunt/viper";
import { t } from "../i18n";
import { taggedItemCount } from "../map/campaign";
import { ARENA, groundHeight } from "../world";
import { FRESH_PLANT_FLAG, PLANT_FLAG, VIPER_FLAG, BROTH_MEAT, dreamHerbs, herbNeeds } from "../world/herbNeeds";
import { withFlag } from "../world/state";
import type { Actor } from "./actor";
import { emitBlood } from "./effects";
import { makeVisit, type Encounter } from "./encounter";
import { meleeWeaponReady } from "./hero";
import { flash, showMsg } from "./hud";
import { hunt } from "./hunt";
import { killActor, setCreatureStrike, spendOnBlock, wearShield } from "./melee";
import type { Pickable } from "./sceneItems";
import { interruptSong, songState } from "./song";
import { fx, g, sfx } from "./state";
import { campaignStore } from "./store";
import { scene } from "./view";

/** Kalman kyy on tavallista kyytä isompi, jotta sen erottaa sankarin selän takaa. */
const VIPER_SCALE = 1.45;
const VIPER_SLAIN_FLAG = "herbs.viperSlain";

let viper: Viper | null = null;
let root: THREE.Group | null = null;
let body: THREE.Mesh | null = null;
let eyes: THREE.Mesh | null = null;
let plant: THREE.Object3D | null = null;
let mushrooms: THREE.Group | null = null;
let coldViper = false;
let hissTimer = 0;

const has = (flag: string) => campaignStore().get().engine.flags[flag] === true;
const needs = () => herbNeeds(campaignStore().get().engine.flags);
const setFlags = (...flags: string[]) => campaignStore().update((state) => ({
  ...state, engine: flags.reduce((engine, flag) => withFlag(engine, flag, true), state.engine),
})).ok;
const event = (text: string) => { g.events.push(text); while (g.events.length > 30) g.events.shift(); };


const pathScene = () => ARENA === "ambush";
let fleeing = false;
export function startPathViper(at: { x: number; z: number }) {
  start(at);
}

function start(at?: { x: number; z: number }) {
  fleeing = false;
  if (!at) setCreatureStrike(heroStrikesViper);
  root?.removeFromParent();
  root = null;
  body = eyes = null;
  viper = null;
  hissTimer = 0;
  const dream = dreamHerbs(campaignStore().get().engine.flags);
  coldViper = !at && dream.viper;
  const slain = has(coldViper ? "dream.slain" : VIPER_SLAIN_FLAG);
  if (!at && dream.mushrooms && !mushrooms) {
    const holder = mushrooms = new THREE.Group();
    const { x, z } = DREAM_MUSHROOMS;
    holder.position.set(x, groundHeight(x, z), z);
    scene.add(holder);
    loadGltf(dreamMushroomsUrl).then((gltf) => {
      if (holder !== mushrooms) return;
      const model = gltf.scene.clone(true);
      model.traverse((o) => { o.castShadow = o.receiveShadow = true; });
      holder.add(model);
    }).catch((err) => console.warn("Unisienten malli ei latautunut:", err));
  }
  // Jos kaksi eri kyytä tarvitaan, seuraavalla käynnillä löytyy toinen.
  // Kaadettu kyy on yhä suolla vain, jos muori odottaa sitä.
  if (at || coldViper || needs().viper || (!slain && !has("dream.viper") && !has("dream.brewed"))) {
    viper = spawnViper(at ?? VIPER_DEN);
    if (!at && slain) killViper(viper);
    const group = root = new THREE.Group();
    group.name = at ? "kyy" : "kalman_kyy";
    group.position.set(viper.x, groundHeight(viper.x, viper.z) + 0.02, viper.z);
    group.rotation.y = viper.yaw;
    scene.add(group);
    loadGltf(viperUrl).then((gltf) => {
      if (root !== group) return;
      const model = gltf.scene.clone(true);
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        // Kloonit jakavat muotoavainten painot lähteen kanssa ilman omaa taulukkoa.
        mesh.morphTargetInfluences = [...(mesh.morphTargetInfluences ?? [])];
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if ((mesh.material as THREE.Material).name === "KyySilma") eyes = mesh; else body = mesh;
      });
      model.scale.setScalar(at ? 1 : VIPER_SCALE);
      group.add(model);
      pose(1);
    }).catch((err) => console.warn("Kyyn malli ei latautunut:", err));
  }
  if (!at && !plant && (needs().plant.length > 0 || !(has(PLANT_FLAG) || has(FRESH_PLANT_FLAG)))) {
    const holder = plant = new THREE.Group();
    holder.position.set(HERB_PLANT.x, groundHeight(HERB_PLANT.x, HERB_PLANT.z) - 0.02, HERB_PLANT.z);
    scene.add(holder);
    loadGltf(plantUrl).then((gltf) => {
      const model = gltf.scene.clone(true);
      model.traverse((o) => { o.castShadow = o.receiveShadow = true; });
      holder.add(model);
    }).catch((err) => console.warn("Suopursun malli ei latautunut:", err));
  }
}

/** Muotoavainten painot tilan mukaan; `k` on osuus, jolla lähestytään kohdetta tällä askeleella. */
function pose(k: number) {
  const v = viper;
  if (!v || !body) return;
  const names = body.morphTargetDictionary ?? {};
  const goal: Record<string, number> = {
    lepo: v.state === "rest" ? 1 : v.state === "windup" ? 0.35 : 0,
    isku: v.state === "strike" ? 1 : v.state === "recover" ? Math.max(0, 0.6 - v.time * 1.2) : v.state === "windup" ? -0.12 : 0,
    kuollut: v.state === "dead" ? 1 : 0,
  };
  for (const [name, index] of Object.entries(names)) {
    const weights = body.morphTargetInfluences!;
    weights[index] += ((goal[name] ?? 0) - weights[index]) * (v.state === "strike" ? Math.min(1, k * 4) : k);
    if (eyes?.morphTargetInfluences) eyes.morphTargetInfluences[index] = weights[index];
  }
}

function bite() {
  const p = g.player, v = viper!;
  const dx = p.pos.x - v.x, dz = p.pos.z - v.z;
  const facing = Math.abs(angleBetween(p.yaw, Math.atan2(-dx, -dz))) < Math.PI / 3;
  if (p.state === "block" && p.shield && facing) {
    spendOnBlock(p);
    sfx.shieldImpact({ axe: false, heavy: false, parry: false });
    wearShield(p, 3);
    event("kyy:torjuttu");
    return;
  }
  p.hp -= damageAfterArmour(VIPER.damage * p.stats.damageTaken, p.armour);
  sfx.pain();
  sfx.hit("stab");
  emitBlood(p.pos.clone().setY(groundHeight(p.pos.x, p.pos.z) + 0.4), 8, 1.4);
  fx.shake = Math.max(fx.shake, 0.18);
  flash("#5f7a2a", 0.4);
  event("kyy:osui");
  if (songState) interruptSong();
  if (p.hp <= 0) { p.hp = 0; killActor(p, false); return; }
  showMsg(t("herbbog.bite"), "", 1.1);
}

export function updatePathViper(dt: number) {
  const v = viper;
  if (!v || !root || v.state === "dead") return;
  const noise = battleNear(v);
  if (!fleeing && noise && v.state !== "strike") {
    fleeing = true;
    v.state = "rest";
    v.yaw = Math.atan2(v.x - noise.x, v.z - noise.z);
  }
  if (!fleeing) {
    const danger = g.danger;
    update(dt);
    g.danger ||= danger;
    return;
  }
  const next = escapeStep(v, Math.sin(v.yaw) * dt * 1.8, Math.cos(v.yaw) * dt * 1.8, 0.12);
  if (Math.hypot(next.x - v.x, next.z - v.z) < dt * 0.4) v.yaw += 1.2;
  Object.assign(v, { x: next.x, z: next.z });
  root.position.set(v.x, groundHeight(v.x, v.z) + 0.02, v.z);
  v.time += dt;
  root.rotation.y = v.yaw + Math.sin(v.time * 12) * 0.14;
  pose(1 - Math.exp(-9 * dt));
  if (escaped(v)) {
    root.removeFromParent();
    root = null;
    viper = null;
  }
}

function update(dt: number) {
  const v = viper, p = g.player;
  g.danger = !!v && viperDangerous(v) && p.state !== "dead";
  if (!v || !root) return;
  const alive = p.state !== "dead";
  for (const e of updateViper(v, dt, { x: p.pos.x, z: p.pos.z, alive, hittable: alive && p.state !== "dodge" })) {
    if (e === "hiss") { sfx.viperHiss(1); hissTimer = 2.4; showMsg(t("herbbog.hiss"), t(meleeWeaponReady() || hunt.bowOut ? "herbbog.hissSub" : "herbbog.hissUnarmed"), 2.4); }
    else if (e === "windup") sfx.viperHiss(0.6, 0.35);
    else if (e === "bite") bite();
  }
  if (v.state === "alert" && (hissTimer -= dt) <= 0) { sfx.viperHiss(0.7); hissTimer = 2.2 + Math.random() * 1.6; }
  // Isku syöksähtää hieman eteenpäin kerältä.
  const lunge = v.state === "strike" ? 0.35 * Math.min(1, v.time / VIPER.strike) : v.state === "recover" ? 0.35 * Math.max(0, 1 - v.time * 2) : 0;
  const x = v.x + Math.sin(v.yaw) * lunge, z = v.z + Math.cos(v.yaw) * lunge;
  root.position.set(x, groundHeight(x, z) + 0.02, z);
  root.rotation.y = v.yaw;
  pose(1 - Math.exp(-9 * dt));
}

function slay(point: { x: number; y: number; z: number }) {
  if (!viper || !killViper(viper)) return false;
  if (!pathScene()) g.danger = false;
  emitBlood(new THREE.Vector3(point.x, point.y, point.z), 10, 1.6);
  if (!pathScene()) setFlags(coldViper ? "dream.slain" : VIPER_SLAIN_FLAG);
  event("pelaaja:kyy:dead");
  if (!pathScene()) showMsg(t("herbbog.slain"), coldViper || needs().viper ? t("herbbog.slainSub") : "", 2.8);
  return true;
}

export function heroStrikesViper(att: Actor): boolean {
  const v = viper;
  if (!v || v.state === "dead") return false;
  const distance = Math.max(0, Math.hypot(v.x - att.stepFrom.x, v.z - att.stepFrom.z) - VIPER.hitRadius);
  const angleToDefender = angleBetween(att.yaw, Math.atan2(v.x - att.pos.x, v.z - att.pos.z));
  if (!inStrikeZone({ distance, angleToDefender }, att.attack)) return false;
  sfx.strikeHit(att.weapon.id, att.attack.kind);
  fx.hitstop = Math.max(fx.hitstop, 0.06);
  return slay({ x: v.x, y: groundHeight(v.x, v.z) + 0.15, z: v.z });
}

export function viperBodies(): ArrowBody[] {
  const v = viper;
  return v && v.state !== "dead" ? [{ id: "viper", x: v.x, y: groundHeight(v.x, v.z) + 0.12, z: v.z, radius: 0.27 }] : [];
}
export const isViperBody = (id: string | undefined) => id === "viper";
export const viperRoot = () => root && { id: "viper", root };
export function viperArrowHit(at: { x: number; y: number; z: number }): "dead" | "none" { return slay(at) ? "dead" : "none"; }

function herb(id: string, at: { x: number; z: number }, y: number, label: string, flags: string[], taken: () => void): Pickable {
  return {
    id, x: at.x, y: groundHeight(at.x, at.z) + y, z: at.z, radius: 0.6, label, prompt: t("herbbog.take", { item: label[0].toLowerCase() + label.slice(1) }),
    room: () => true, fullText: "",
    take() {
      if (!setFlags(...flags)) return false;
      taken();
      showMsg(t("herbbog.taken", { item: label }), takenHint(flags), 2.6);
      return true;
    },
  };
}

/** Mitä poiminnan jälkeen vielä puuttuu tai minne saalis viedään. */
function takenHint(flags: string[]): string {
  if (flags.includes("dream.viper") || flags.includes("dream.mushrooms")) {
    const missing = dreamHerbs(campaignStore().get().engine.flags);
    return t(missing.viper ? "dream.findViper" : missing.mushrooms ? "dream.findMushrooms" : "dream.ready");
  }
  if (!flags.includes(FRESH_PLANT_FLAG)) return has(VIPER_FLAG) && has(PLANT_FLAG) ? t("herbbog.bothTaken") : "";
  const meat = taggedItemCount(campaignStore().get().player.inventory, "meat") >= BROTH_MEAT;
  return t(meat ? "herbbog.brothReady" : "herbbog.brothPlantTaken");
}

export function herbBogPickables(): Pickable[] {
  const out: Pickable[] = [];
  const wanted = needs();
  if (mushrooms) {
    out.push(herb("herbbog:mushrooms", DREAM_MUSHROOMS, 0.35, t("dream.mushrooms"), ["dream.mushrooms"],
      () => { mushrooms?.removeFromParent(); mushrooms = null; }));
  }
  if (viper?.state === "dead" && (coldViper || wanted.viper)) {
    out.push(herb("herbbog:viper", viper, 0.1, t(coldViper ? "dream.viper" : "herbbog.viper"), [coldViper ? "dream.viper" : VIPER_FLAG], () => { root?.removeFromParent(); root = null; viper = null; }));
  }
  if (plant && wanted.plant.length > 0) {
    out.push(herb("herbbog:plant", HERB_PLANT, 0.45, t("herbbog.plant"), wanted.plant, () => { plant?.removeFromParent(); plant = null; }));
  }
  return out;
}

const visit = makeVisit("herbbog.title", "herbbog.sub");
export const herbBogVisit: Encounter = { ...visit, start() { visit.start(); start(); }, update };

/** Savutestit. */
export function viperDebug() {
  return viper && { ...viper, morphs: body?.morphTargetInfluences?.map((w) => +w.toFixed(2)), loaded: !!body };
}
