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
  BEAR, type Bear, type BearEvent, type BearSound, type PawKind, bearDangerous, bearHitSpheres, damageBear, spawnBear,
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
import { chooseBearClip } from "./bearClips";
import { playClip, strayClipWeights } from "./clipPlayer";
import { emitBlood } from "./effects";
import { type CreatureMeter, flash, setCreatureMeter, showMsg } from "./hud";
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
  setCreatureMeter(bearMeter);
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

/** Vastustajan mittari: hereillä oleva tai haavoittunut karhu (ei nukkuvaa eikä kaatunutta). */
function bearMeter(): CreatureMeter | null {
  const b = view?.bear;
  if (!b || b.state === "dead" || b.state === "sleep" || (b.state === "return" && b.hp >= BEAR.maxHp)) return null;
  if (heroDistance(b) > BEAR.leash + 10) return null;
  return { name: t("bear.name"), hp: b.hp, maxHp: BEAR.maxHp };
}

function play(v: BearView, name: string, fade = 0.25, loop = true, rate = 1, from = 0, restart = false): boolean {
  return playClip(v, name, { fade, loop, rate, from, restart });
}

function heroDistance(b: Bear) { return Math.hypot(b.x - g.player.pos.x, b.z - g.player.pos.z); }

/** Sankari torjuu kilvellä tai aseella, jos hän on torjunta-asennossa karhuun päin. */
function heroBlocks(b: Bear): boolean {
  const p = g.player;
  if (p.state !== "block") return false;
  return Math.abs(angleBetween(p.yaw, Math.atan2(b.x - p.pos.x, b.z - p.pos.z))) < Math.PI / 3;
}

/** Keihään vastaanotto vaatii ajoituksen: torjunta-asento on nostettu enintään näin kauan sitten (s). */
const BRACE_WINDOW = 1.2;

/** Keihään vastaanotto: keihäs käsissä, juuri nostettu torjunta-asento ja kärki karhua kohti (45°). */
function heroBraces(b: Bear): boolean {
  const p = g.player;
  if (p.state !== "block" || p.weapon.id !== "spear" || p.stateTime > BRACE_WINDOW) return false;
  return Math.abs(angleBetween(p.yaw, Math.atan2(b.x - p.pos.x, b.z - p.pos.z))) < Math.PI / 4;
}

function hurtHero(amount: number, dirX: number, dirZ: number, push: number, stagger: boolean, text: string) {
  const p = g.player;
  if (p.state === "dead") return;
  const dmg = damageAfterArmour(amount * p.stats.damageTaken, p.armour);
  const before = p.hp;
  p.hp -= dmg;
  if (p.hp < before) sfx.pain();
  emitBlood(p.pos.clone().setY(groundHeight(p.pos.x, p.pos.z) + 1.0), 24, 2.8);
  sfx.hit("blunt", true);
  fx.hitstop = Math.max(fx.hitstop, 0.1);
  fx.shake = Math.max(fx.shake, 0.35);
  flash("#b33a2e", 0.45);
  g.events.push(`karhu:osui:${dmg.toFixed(1)}`);
  while (g.events.length > 30) g.events.shift();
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
    sfx.weaponBlock(null, p.weapon.id, false);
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
      showMsg(t("bear.wakes"), t(!meleeWeaponReady() ? "bear.wakesUnarmed" : g.player.weapon.id === "spear" ? "bear.wakesSpear" : "bear.wakesSub"), 3.6);
      break;
    case "threat": sfx.bearGrowl(1, 0.9, near); break;
    case "charge": sfx.bearGrowl(0.6, 0.5, near); break;
    case "contact":
      if (play(v, "charge", 0.08, false, 1.3, 1.3, true)) v.oneShot = 0.4;
      // Rynnäkköä ei torjuta: kilpi vain vähentää vahinkoa.
      hurtHero(heroBlocks(b) ? BEAR.chargeDamage * 0.6 : BEAR.chargeDamage, e.dirX, e.dirZ, CHARGE_PUSH, true, t("bear.charge"));
      break;
    case "impaled": {
      // Karhu juoksi keihään kärkeen: iso vahinko sille, sankari vain työntyy taaksepäin ja kestävyys kuluu.
      const p = g.player;
      const head = bearHitSpheres(b, groundHeight(b.x, b.z))[0];
      emitBlood(new THREE.Vector3(head.x, head.y, head.z), 34, 3);
      sfx.hit("stab", true);
      sfx.impactThud(true);
      sfx.bearGrowl(1, 1.1, near);
      fx.hitstop = Math.max(fx.hitstop, 0.14);
      fx.shake = Math.max(fx.shake, 0.3);
      spendOnBlock(p);
      spendOnBlock(p);
      p.bashPushDir.set(e.dirX, 0, e.dirZ).normalize();
      p.bashPushLeft = Math.max(p.bashPushLeft, 0.9);
      if (play(v, "hit", 0.08, false, 1.2, 0.1, true)) v.oneShot = 0.5;
      g.events.push(`pelaaja:keihäs:karhu:${e.dead ? "dead" : "hurt"}`);
      if (e.dead) afterHurt(v, "dead");
      else showMsg(t("bear.impaled"), t("bear.impaledSub"), 2.2);
      break;
    }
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
  while (g.events.length > 30) g.events.shift();
}

/** Päivitys joka ruudulla (hunt.ts). Asettaa `g.danger`in, kun karhu on hereillä. */
export function updateBearScene(dt: number, heard: readonly BearSound[] = []) {
  const v = view;
  if (!v) return;
  const p = g.player;
  const alive = p.state !== "dead";
  const hero = {
    x: p.pos.x, z: p.pos.z, alive, hittable: alive && p.state !== "dodge", sneaking: isPlayerSneaking(),
    braced: alive && heroBraces(v.bear),
  };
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
  for (const e of stepBear(v.bear, dt, hero, env, heard)) handleEvent(v, e);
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
  // Kertaleike (rynnäkön törmäys) soi loppuun; sen aikana alkanut tila saa leikkeensä heti perään.
  if (v.oneShot > 0 && b.state !== "dead") { v.oneShot -= dt; return; }
  const entered = b.state !== v.lastState || force;
  v.lastState = b.state;
  const c = chooseBearClip(b.state, b.speed, entered, v.clip, force);
  if (c) playClip(v, c.name, c);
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
  const spear = (att.weapon.id === "spear" || att.weapon.id === "leaf_spear") && att.attack.kind !== "bash";
  const dmg = meleeBoarDamage(att.weapon.id as Exclude<WeaponId, "staff" | "dagger">, heavy, att.attack.kind === "bash");
  const result = damageBear(b, dmg, heavy || spear);
  emitBlood(best.point, heavy ? 26 : 16, 2.4);
  sfx.strikeHit(att.weapon.id, att.attack.kind, heavy);
  fx.hitstop = Math.max(fx.hitstop, heavy ? 0.1 : 0.06);
  fx.shake = Math.max(fx.shake, heavy ? 0.2 : 0.12);
  g.events.push(`pelaaja:${att.attack.kind}/${att.attack.weight}:karhu:${result}`);
  while (g.events.length > 30) g.events.shift();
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
    stray: strayClipWeights(v),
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
