// Rotkolaakson karhu 3D-maailmassa: malli ja leikkeet (assets/animals/karhu.glb, karhu.py), rynnäkön ja
// käpälälyönnin osumat sankariin (kilpi torjuu käpälän kalliilla kestävyydellä), sankarin iskut ja nuolet
// karhuun sekä lipan alla oleva kivikätkö. Käyttäytyminen on puhtaassa moduulissa src/hunt/bear.ts.
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import bearUrl from "../../assets/animals/karhu.glb?url";
import { angleBetween, damageAfterArmour, hitStaggers, inStrikeZone, type WeaponId } from "../combat";
import { loadGltf } from "../folk";
import type { ArrowBody, Vec3 } from "../hunt/archery";
import {
  BEAR, type Bear, type BearEvent, type PawKind, bearDangerous, bearHitSpheres, damageBear, spawnBear,
  updateBear as stepBear,
} from "../hunt/bear";
import { arrowDamage, meleeBoarDamage } from "../hunt/boar";
import { t } from "../i18n";
import type { ItemId } from "../map/campaign";
import { withFlag } from "../world/state";
import { gainXp } from "../progression";
import { ROTKO_CACHE, ROTKO_DEN, ROTKO_MOUTH_Z } from "../rotkoLayout";
import { clampToWalkable } from "../sceneLayout";
import { groundHeight, LAYOUT } from "../world";
import { type Actor, setState } from "./actor";
import { emitBlood } from "./effects";
import { flash, showMsg } from "./hud";
import { meleeWeaponReady } from "./hero";
import { openAmbushLoot } from "./loot";
import { killActor, setCreatureStrike, spendOnBlock, wearShield } from "./melee";
import { isPlayerSneaking } from "./playerSneak";
import type { Pickable } from "./sceneItems";
import { interruptSong, songState } from "./song";
import { fx, g, sfx } from "./state";
import { campaignStore, isCampaignVisit } from "./store";
import { scene, world } from "./view";

/** Kaatunut karhu ei palaa (lippu tallentuu kampanjaan). */
export const BEAR_SLAIN_FLAG = "rotko.bearSlain";
/** Karhun kaadosta sankari saa kokemusta (villisian ruho 25). */
const BEAR_XP = 120;
/** Kätkön sisältö (omistaja 2026-12-19): kaksi ehjää pronssista rannerengasta ja tavallista parempi rengaspaita. */
const CACHE_ITEMS: readonly { itemId: ItemId; quantity: number }[] = [
  { itemId: "bronze_ring", quantity: 1 },
  { itemId: "bronze_ring", quantity: 1 },
  { itemId: "fine_ring_mail", quantity: 1 },
];
/** Leikkeiden alkukohta ja nopeus: lyöntien osumaruutu (karhu.py) osuu BEAR.swipeWindup-hetkeen. */
const PAW_CLIP: Record<PawKind, { clip: string; from: number; rate: number }> = {
  high: { clip: "swipe", from: 0.45, rate: 1.26 },     // osuma leikkeessä 1,08 s → 0,5 s
  low: { clip: "swipeLow", from: 0.3, rate: 1.3 },     // osuma 0,79 s → 0,38 s
};
/** Liikeleikkeiden oma nopeus (m/s, karhu.py mittaus mittakaavassa 0,75). */
const WALK_CLIP_SPEED = 0.79;
const TROT_CLIP_SPEED = 3.69;
const SPRINT_CLIP_SPEED = 10.55;
/** Karhun keskipisteen ja sankarin vähimmäisväli (m): karhun pää ja rintakehä eivät mene sankarin sisään. */
const HERO_GAP = 1.2;
/** Turkin sävy pelin valossa: mallin tekstuuri on aurinkoisessa rotkossa liian vaalea. */
const FUR_TINT = 0.72;
/** Rynnäkön osuma työntää sankaria (m). */
const CHARGE_PUSH = 1.8;

interface BearView {
  bear: Bear;
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  actions: Map<string, THREE.AnimationAction>;
  clip: string;
  oneShot: number;
  lastState: Bear["state"];
  yawVis: number;
  growlTimer: number;
  rewarded: boolean;
}

let view: BearView | null = null;
let cacheResolved = false;

function cacheKey() { return `rotko-cache:${campaignStore().get().world.worldSeed}`; }

/** Karhu pesäänsä (ellei se ole jo kaatunut tällä matkalla) ja sankarin iskut karhuun. */
export function initBear() {
  setCreatureStrike(heroStrikesBear);
  cacheResolved = false;
  view = null;
  if (campaignStore().get().engine.flags[BEAR_SLAIN_FLAG] === true) return;
  addBear();
}

/** Savutestit: karhu pesään (myös uudelleen). */
export function addBear(): Bear {
  view?.root.removeFromParent();
  const bear = spawnBear({ ...ROTKO_DEN });
  const root = new THREE.Group();
  root.name = "rotko_bear";
  scene.add(root);
  const v: BearView = {
    bear, root, mixer: null, actions: new Map(), clip: "", oneShot: 0, lastState: bear.state, yawVis: bear.yaw,
    growlTimer: 3, rewarded: false,
  };
  view = v;
  loadGltf(bearUrl).then((gltf) => {
    const model = SkeletonUtils.clone(gltf.scene);
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mat.color.multiplyScalar(FUR_TINT);
      mesh.material = mat;
    });
    root.add(model);
    v.mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) v.actions.set(clip.name, v.mixer.clipAction(clip));
    v.clip = "";
    animate(v, 0, true);
  }).catch((err) => console.warn("Karhun malli ei latautunut:", err));
  return bear;
}

function play(v: BearView, name: string, fade = 0.25, loop = true, rate = 1, from = 0): boolean {
  const a = v.actions.get(name);
  if (!a) return false;
  a.timeScale = rate;
  if (v.clip === name) return true;
  const prev = v.actions.get(v.clip);
  a.reset();
  a.time = from;
  a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
  a.clampWhenFinished = !loop;
  a.setEffectiveWeight(1);
  if (fade > 0) a.fadeIn(fade);
  a.play();
  if (prev && prev !== a) { if (fade > 0) prev.fadeOut(fade); else prev.stop(); }
  v.clip = name;
  return true;
}

function heroDistance(b: Bear) { return Math.hypot(b.x - g.player.pos.x, b.z - g.player.pos.z); }

/** Sankari torjuu kilvellä tai aseella, jos hän on torjunta-asennossa karhuun päin. */
function heroBlocks(b: Bear): boolean {
  const p = g.player;
  if (p.state !== "block") return false;
  return Math.abs(angleBetween(p.yaw, Math.atan2(b.x - p.pos.x, b.z - p.pos.z))) < Math.PI / 3;
}

function hurtHero(amount: number, dirX: number, dirZ: number, push: number, stagger: boolean, text: string) {
  const p = g.player;
  if (p.state === "dead") return;
  const dmg = damageAfterArmour(amount * p.stats.damageTaken, p.armour);
  const before = p.hp;
  p.hp -= dmg;
  if (p.hp < before) sfx.pain();
  emitBlood(p.pos.clone().setY(groundHeight(p.pos.x, p.pos.z) + 1.0), 24, 2.8);
  sfx.hit();
  fx.hitstop = Math.max(fx.hitstop, 0.1);
  fx.shake = Math.max(fx.shake, 0.35);
  flash("#b33a2e", 0.45);
  g.events.push(`karhu:osui:${dmg.toFixed(1)}`);
  if (g.events.length > 30) g.events.shift();
  if (songState) interruptSong();
  if (p.hp <= 0) { p.hp = 0; killActor(p, false); return; }
  if (stagger && hitStaggers("bash", "hit", p.state, g.gameTime, p.staggerFreeUntil)) setState(p, "stagger");
  if (push > 0) {
    p.bashPushDir.set(dirX, 0, dirZ).normalize();
    p.bashPushLeft = Math.max(p.bashPushLeft, push);
  }
  showMsg(text, "", 0.9);
}

function pawHitsHero(b: Bear, paw: PawKind, dirX: number, dirZ: number) {
  const p = g.player;
  const damage = paw === "high" ? BEAR.swipeDamage : BEAR.lowDamage;
  if (heroBlocks(b)) {
    // Kilpi kestää käpälän, mutta isku vie paljon kestävyyttä ja kuluttaa kilpeä. Aseella torjuttuna puolet läpi.
    spendOnBlock(p);
    spendOnBlock(p);
    if (p.shield) {
      sfx.shieldImpact({ axe: true, heavy: paw === "high", parry: false });
      wearShield(p, paw === "high" ? 16 : 9);
      p.bashPushDir.set(dirX, 0, dirZ).normalize();
      p.bashPushLeft = Math.max(p.bashPushLeft, 0.6);
      fx.shake = Math.max(fx.shake, 0.2);
      g.events.push(`karhu:torjuttu:${paw}`);
      return;
    }
    sfx.clang(false, true);
    hurtHero(damage * 0.5, dirX, dirZ, 0.5, true, t("bear.swipe"));
    return;
  }
  hurtHero(damage, dirX, dirZ, paw === "high" ? 1.1 : 0.6, paw === "high", t("bear.swipe"));
}

function handleEvent(v: BearView, e: BearEvent) {
  const b = v.bear;
  const near = heroDistance(b);
  switch (e.kind) {
    case "woke":
      sfx.bearGrowl(0.8, 1.2, near);
      showMsg(t("bear.wakes"), t(meleeWeaponReady() ? "bear.wakesSub" : "bear.wakesUnarmed"), 3.6);
      break;
    case "threat": sfx.bearGrowl(1, 0.9, near); break;
    case "charge": sfx.bearGrowl(0.6, 0.5, near); break;
    case "contact":
      if (play(v, "charge", 0.08, false, 1.3, 1.3)) v.oneShot = 0.4;
      // Rynnäkköä ei torjuta: kilpi vain vähentää vahinkoa.
      hurtHero(heroBlocks(b) ? BEAR.chargeDamage * 0.6 : BEAR.chargeDamage, e.dirX, e.dirZ, CHARGE_PUSH, true, t("bear.charge"));
      break;
    case "rammed":
      sfx.impactThud(true);
      fx.shake = Math.max(fx.shake, 0.12);
      break;
    case "pawStart": sfx.bearGrowl(e.paw === "high" ? 0.9 : 0.5, 0.5, near); break;
    case "paw": pawHitsHero(b, e.paw, e.dirX, e.dirZ); break;
    case "whiff": break;
    case "giveUp": showMsg(t("bear.returns"), "", 2.2); break;
    case "home": break;
  }
  g.events.push(`karhu:${e.kind}`);
  if (g.events.length > 30) g.events.shift();
}

/** Päivitys joka ruudulla (hunt.ts). Asettaa `g.danger`in, kun karhu on hereillä. */
export function updateBearScene(dt: number) {
  const v = view;
  if (!v) return;
  const p = g.player;
  const alive = p.state !== "dead";
  const hero = { x: p.pos.x, z: p.pos.z, alive, hittable: alive && p.state !== "dodge", sneaking: isPlayerSneaking() };
  const env = {
    rng: Math.random,
    escapeZ: ROTKO_MOUTH_Z - 5,
    move: (x: number, z: number, dx: number, dz: number, radius: number) => {
      const m = world.collision.moveDisc(x, z, dx, dz, radius, "slide");
      const c = clampToWalkable(LAYOUT, m.x, m.z, radius);
      // Karhu ei kävele sankarin läpi: lähempänä kuin HERO_GAP se ei enää etene häntä kohti.
      const before = Math.hypot(x - hero.x, z - hero.z), after = Math.hypot(c.x - hero.x, c.z - hero.z);
      return alive && after < HERO_GAP && after < before ? { x, z } : c;
    },
  };
  for (const e of stepBear(v.bear, dt, hero, env)) handleEvent(v, e);
  if (bearDangerous(v.bear) && alive) {
    g.danger = true;
    if ((v.growlTimer -= dt) <= 0) {
      sfx.bearGrowl(0.35, 0.7, heroDistance(v.bear));
      v.growlTimer = 4 + Math.random() * 5;
    }
  }
  animate(v, dt, false);
}

function animate(v: BearView, dt: number, force: boolean) {
  const b = v.bear;
  v.root.position.set(b.x, groundHeight(b.x, b.z), b.z);
  const dy = angleBetween(v.yawVis, b.yaw);
  v.yawVis += dy * (1 - Math.exp(-(b.state === "charge" ? 16 : 9) * dt));
  if (force) v.yawVis = b.yaw;
  v.root.rotation.y = v.yawVis;
  if (!v.mixer) return;
  v.mixer.update(dt);
  const entered = b.state !== v.lastState || force;
  v.lastState = b.state;
  if (v.oneShot > 0 && b.state !== "dead") { v.oneShot -= dt; return; }
  switch (b.state) {
    case "dead": play(v, "death", 0.2, false); return;
    case "sleep": play(v, "lie", force ? 0 : 0.6); return;
    case "wake": if (entered) { v.clip = ""; play(v, "wake", 0.3, false, 4.0 / BEAR.wakeTime / 1.05); } return;
    case "threat": if (entered) play(v, "angryIn", 0.15, false, 2.4); return;
    case "flinch": if (entered) { v.clip = ""; play(v, "hit", 0.1, false, 1.6, 0.15); } return;
    case "swipe":
    case "swipeLow": {
      if (!entered) return;
      const c = PAW_CLIP[b.state === "swipe" ? "high" : "low"];
      v.clip = "";
      play(v, c.clip, 0.12, false, c.rate, c.from);
      return;
    }
    case "recover": if (b.speed < 1) { play(v, "angry", 0.3); return; } break;
    case "idle": if (b.speed < 0.2) { play(v, "angry", 0.3); return; } break;
  }
  const speed = b.speed;
  if (speed > 6) play(v, "sprint", 0.15, true, Math.max(0.7, speed / SPRINT_CLIP_SPEED));
  else if (speed > 1.6) play(v, "trot", 0.2, true, Math.max(0.6, speed / TROT_CLIP_SPEED));
  else if (speed > 0.15) play(v, "walk", 0.25, true, Math.max(0.6, speed / WALK_CLIP_SPEED));
  else play(v, b.state === "return" ? "idle" : "angry", 0.3);
}

/** Sankarin isku osuu karhuun, jos karhu on iskun kaaressa (melee.ts kutsuu). */
function heroStrikesBear(att: Actor): boolean {
  const v = view;
  if (!v || v.bear.state === "dead") return false;
  const b = v.bear;
  let best: { d: number; point: THREE.Vector3 } | null = null;
  for (const s of bearHitSpheres(b, groundHeight(b.x, b.z))) {
    const dx = s.x - att.stepFrom.x, dz = s.z - att.stepFrom.z;
    const distance = Math.max(0, Math.hypot(dx, dz) - s.r * 0.7);
    const angleToDefender = angleBetween(att.yaw, Math.atan2(s.x - att.pos.x, s.z - att.pos.z));
    if (!inStrikeZone({ distance, angleToDefender }, att.attack)) continue;
    if (world.collision.firstMeleeHit(att.pos.x, att.pos.z, s.x, s.z)) continue;
    if (!best || distance < best.d) best = { d: distance, point: new THREE.Vector3(s.x, s.y, s.z) };
  }
  if (!best) return false;
  const heavy = att.attack.weight === "heavy";
  const spear = att.weapon.id === "spear" && att.attack.kind !== "bash";
  const dmg = meleeBoarDamage(att.weapon.id as Exclude<WeaponId, "staff" | "dagger">, heavy, att.attack.kind === "bash");
  const result = damageBear(b, dmg, heavy || spear);
  emitBlood(best.point, heavy ? 26 : 16, 2.4);
  sfx.hit();
  fx.hitstop = Math.max(fx.hitstop, heavy ? 0.1 : 0.06);
  fx.shake = Math.max(fx.shake, heavy ? 0.2 : 0.12);
  g.events.push(`pelaaja:${att.attack.kind}/${att.attack.weight}:karhu:${result}`);
  if (g.events.length > 30) g.events.shift();
  afterHurt(v, result);
  return true;
}

function afterHurt(v: BearView, result: "dead" | "hurt" | "none") {
  if (result === "none") return;
  sfx.bearGrowl(result === "dead" ? 1 : 0.7, result === "dead" ? 1.4 : 0.45, heroDistance(v.bear));
  if (result !== "dead") return;
  v.oneShot = 0;
  showMsg(t("bear.killed"), t("bear.killedSub"), 3.2);
  if (v.rewarded) return;
  v.rewarded = true;
  const update = campaignStore().update((state) => {
    const next = { ...state, engine: withFlag(state.engine, BEAR_SLAIN_FLAG, true) };
    return isCampaignVisit() ? gainXp(next, BEAR_XP) : next;
  });
  if (!update.ok) showMsg(t("interact.saveFailed"), "", 1.6);
}

/** Osumapallot nuolille ja tähtäykselle; tunniste "bear#pallo". */
export function bearBodies(): ArrowBody[] {
  const v = view;
  if (!v) return [];
  const b = v.bear;
  return bearHitSpheres(b, groundHeight(b.x, b.z)).map((s, i) => ({ id: `bear#${i}`, x: s.x, y: s.y, z: s.z, radius: s.r }));
}

export function isBearBody(id: string | undefined): boolean { return !!id && id.startsWith("bear#"); }

export function bearRoot(): { id: string; root: THREE.Object3D } | null {
  return view ? { id: "bear", root: view.root } : null;
}

/** Nuoli osui karhuun: palauttaa "dead", "hurt" tai "none". Täysi jännitys voi horjuttaa. */
export function bearArrowHit(draw: number, at: Vec3): "dead" | "hurt" | "none" {
  const v = view;
  if (!v) return "none";
  const result = damageBear(v.bear, arrowDamage(draw) * BEAR.arrowFactor, draw >= 1);
  emitBlood(new THREE.Vector3(at.x, at.y, at.z), 12, 2);
  afterHurt(v, result);
  return result;
}

/** Kivikätkö lipan alla lohkareen takana. Otetut esineet kirjautuvat kampanjaan, joten kätkö ei täyty uudelleen. */
export function rotkoPickables(): Pickable[] {
  if (cacheResolved) return [];
  const key = cacheKey();
  const taken = campaignStore().get().world.sceneItems.takenInstanceIds;
  if (CACHE_ITEMS.every((_, i) => taken.includes(`${key}:loot:${i}`))) return [];
  const y = groundHeight(ROTKO_CACHE.x, ROTKO_CACHE.z) + 0.35;
  return [{
    id: key, x: ROTKO_CACHE.x, y, z: ROTKO_CACHE.z, radius: 0.9,
    label: t("rotko.cache"),
    prompt: t("interact.searchCorpse", { name: t("rotko.cache") }),
    room: () => true,
    fullText: "",
    take() {
      openAmbushLoot({
        corpseKey: key, corpseName: t("rotko.cache"), persistent: true, title: t("rotko.cache"),
        source: t("rotko.cacheSource"), hint: t("rotko.cacheHint"), emptyText: t("rotko.cacheEmpty"),
        loot: CACHE_ITEMS.map((item) => ({ ...item })),
        resolve: () => { cacheResolved = true; },
      });
      return true;
    },
  }];
}

/** Savutestit. */
export function bearDebug() {
  const v = view;
  if (!v) return null;
  const b = v.bear;
  return {
    state: b.state, hp: +b.hp.toFixed(2), x: +b.x.toFixed(1), z: +b.z.toFixed(1), yaw: +b.yaw.toFixed(2),
    speed: +b.speed.toFixed(1), clip: v.clip, loaded: !!v.mixer, hero: +heroDistance(b).toFixed(1),
  };
}

/** Savutestit: vahinkoa karhulle suoraan. */
export function hurtBearDebug(amount: number, heavy = false): string {
  const v = view;
  if (!v) return "none";
  const result = damageBear(v.bear, amount, heavy);
  afterHurt(v, result);
  return result;
}
