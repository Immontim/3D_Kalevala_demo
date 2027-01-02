import { gainXp } from "../progression";
import { recordDeed } from "../world/reputation";
// Hirvet apajoilla: mallit ja leikkeet (assets/animals/hirvi_naaras.glb ja hirvi_uros.glb),
// lauman arvonta, osumapallot mallin luista, verijälki ja ruhon poiminta. Käytös on puhtaassa
// moduulissa src/hunt/moose.ts; tämä tiedosto kytkee sen 3D-maailmaan (kuten boars.ts villisian).
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import cowUrl from "../../assets/animals/hirvi_naaras.glb?url";
import bullUrl from "../../assets/animals/hirvi_uros.glb?url";
import { browseNear, terrainLineOfSight } from "../esker";
import { loadGltf } from "../folk";
import type { ArrowBody, Vec3 } from "../hunt/archery";
import {
  MOOSE, type Moose, type MooseEvent, type MooseHerd, type MooseSound, hitMoose, mooseCarcassEmpty, mooseFallbackSpheres, mooseTurning,
  mooseWounded, takeMooseCarcass, spawnHerd, type MooseSex, updateHerd,
} from "../hunt/moose";
import { eskerHerdCenters } from "../hunt/spawns";
import { t } from "../i18n";
import { ITEMS, tryAddItem, type ItemId } from "../map/campaign";
import { clampToWalkable, walkableDepth } from "../sceneLayout";
import { ARENA, SPAWN, groundHeight, LAYOUT as SCENE_LAYOUT } from "../world";
import { dropTrail, ensureBlood } from "./boars";
import { emitBlood } from "./effects";
import { showMsg } from "./hud";
import type { Pickable } from "./sceneItems";
import { g, sfx } from "./state";
import { isPlayerSneaking } from "./playerSneak";
import { campaignStore, isCampaignVisit } from "./store";
import { scene, world } from "./view";

/** Lauma arvotaan vähintään näin kauas saapumispaikasta (m) vesakon luo. */
const HERD_AVOID_SPAWN = MOOSE.sight + 12;
/** Piirtoetäisyys (m): iso eläin erottuu sumussa kauempaa kuin sika. */
const MOOSE_DRAW_RANGE = 115;
/** Silmien korkeus näkölinjaan (m): hirvi ja sankari. */
const MOOSE_EYE = 2.0, HERO_EYE = 1.6;
/** Kävely- ja ravileikkeen omat nopeudet (moose.py, m/s). */
const CLIP_SPEED = { walk: { cow: 1.33, bull: 1.45 }, trot: { cow: 5.06, bull: 5.5 } } as const;
/** Kallistus rinteessä: maaston korkeus näin kaukaa edestä ja takaa (m). */
const PITCH_REACH = 1.1;
/** Kuollut ruho: maaston kaltevuus mitataan ruhon keskeltä (kaatuu kyljelleen sivuun juuresta) tällä säteellä (m). */
const CARCASS_REACH = 0.9;
/** Kuollut ruho painuu turpeeseen (m; kuolinleike painaa jo 2 cm tasamaalla). */
const CARCASS_SINK = 0.04;
/**
 * Pään painuminen (rad) lepäävällä haavoittuneella: kaula ja pää taivutetaan leikkeen päälle hirven
 * sivuakselin ympäri. Kävelevällä haavoittuneella osa tästä. Etumerkki tarkistettu selaimessa: pää alas.
 */
const DROOP = [["neck1", 0.42], ["neck2", 0.3], ["head", 0.22]] as const;
const DROOP_SIGN = 1;

/** Luut, joista osumapallot lasketaan ja joihin nuoli kiinnittyy. */
const BONES = ["hips", "spine", "chest", "neck1", "neck2", "head", "jaw"] as const;
type BoneName = (typeof BONES)[number];

interface MooseView {
  moose: Moose;
  root: THREE.Group;
  model: THREE.Object3D | null;
  mixer: THREE.AnimationMixer | null;
  actions: Map<string, THREE.AnimationAction>;
  clip: string;
  /** Kertaleike (hit) kesken: sekunteja jäljellä. */
  oneShot: number;
  yawVis: number;
  /** Pään painuma 0..1 (lepo). */
  droop: number;
  bones: Partial<Record<BoneName, THREE.Object3D>>;
  /** Tämän ruudun osumapallot maailmassa (luista); viimeinen on pää. */
  spheres: { x: number; y: number; z: number; r: number }[];
}

const views: MooseView[] = [];
let herd: MooseHerd | null = null;
const layout = SCENE_LAYOUT;
const tmp = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

/** Arpoo lauman lähtöpaikan ja aloittaa mallien latauksen. */
export function initMoose(sexes: MooseSex[], rng: () => number = Math.random) {
  if (!sexes.length) return;
  const valid = (x: number, z: number) => Math.hypot(x - SPAWN.x, z - SPAWN.z) >= HERD_AVOID_SPAWN
    && walkableDepth(layout, x, z) > 18;
  const center = ARENA === "esker" ? pickEskerCenter(rng, valid) : pickWildsCenter(rng, valid);
  if (!center) return;
  ensureBlood();
  herd = spawnHerd("moose", { x: center.x, z: center.z }, rng, sexes);
  for (const m of herd.members) {
    const free = world.collision.depenetrateDisc(m.x, m.z, MOOSE.radius);
    const p = clampToWalkable(layout, free.x, free.z, MOOSE.radius);
    m.x = p.x;
    m.z = p.z;
    addView(m);
  }
}

function pickEskerCenter(rng: () => number, valid: (x: number, z: number) => boolean) {
  const spots = eskerHerdCenters(valid);
  return spots[Math.floor(rng() * spots.length)];
}

function pickWildsCenter(rng: () => number, valid: (x: number, z: number) => boolean) {
  for (let i = 0; i < 100; i++) {
    const x = (rng() * 2 - 1) * 80, z = (rng() * 2 - 1) * 80;
    if (valid(x, z)) return { x, z };
  }
  return null;
}

function addView(m: Moose) {
  const root = new THREE.Group();
  root.name = "hunt_moose";
  // Kallistus (rotation.x) hirven omassa kehyksessä: ensin suunta, sitten rinteen kaltevuus.
  root.rotation.order = "YXZ";
  scene.add(root);
  const view: MooseView = { moose: m, root, model: null, mixer: null, actions: new Map(), clip: "", oneShot: 0, yawVis: m.yaw, droop: 0, bones: {}, spheres: [] };
  views.push(view);
  loadGltf(m.sex === "bull" ? bullUrl : cowUrl).then((gltf) => {
    const model = SkeletonUtils.clone(gltf.scene);
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        // Luurangon liikuttama verkko: rajauslaatikko ei seuraa asentoa.
        mesh.frustumCulled = false;
      }
      if ((BONES as readonly string[]).includes(o.name)) view.bones[o.name as BoneName] = o;
    });
    root.add(model);
    view.model = model;
    view.mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) view.actions.set(clip.name, view.mixer.clipAction(clip));
  }).catch((err) => console.warn("Hirven malli ei latautunut:", err));
}

function play(v: MooseView, name: string, fade = 0.3, loop = true, timeScale = 1) {
  const a = v.actions.get(name);
  if (!a) return;
  a.timeScale = timeScale;
  if (v.clip === name) return;
  const prev = v.actions.get(v.clip);
  a.reset();
  // Silmukka alkaa satunnaisesta kohdasta: lauman askeleet ja syönti eivät käy tahdissa.
  if (loop) a.time = Math.random() * a.getClip().duration;
  a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
  a.clampWhenFinished = !loop;
  a.setEffectiveWeight(1);
  if (fade > 0) a.fadeIn(fade);
  a.play();
  if (prev && prev !== a) { if (fade > 0) prev.fadeOut(fade); else prev.stop(); }
  v.clip = name;
}

function clipDone(v: MooseView, name: string): boolean {
  const a = v.actions.get(name);
  return v.clip === name && !!a && a.time >= a.getClip().duration - 0.02;
}

/**
 * Osumapallot luista: runko viitenä pallona lantiosta rintaan, kaula ja pää. Jalat (alle noin 1 m:n)
 * jäävät pallojen alle, joten jalkaan osunut nuoli menee ohi. Pallot seuraavat syöntiä, ravia ja kaatumista.
 */
function computeSpheres(v: MooseView) {
  const b = v.bones;
  if (!v.model || !b.hips || !b.spine || !b.chest || !b.neck1 || !b.neck2 || !b.head || !b.jaw) {
    v.spheres = mooseFallbackSpheres(v.moose, groundHeight(v.moose.x, v.moose.z));
    return;
  }
  const k = v.moose.sex === "bull" ? 1 : 0.93;
  const [hips, spine, chest, n1] = tmp;
  b.hips.getWorldPosition(hips);
  b.spine.getWorldPosition(spine);
  b.chest.getWorldPosition(chest);
  const out: MooseView["spheres"] = [];
  const at = (p: THREE.Vector3, r: number) => out.push({ x: p.x, y: p.y, z: p.z, r: r * k });
  // Lyhennetyn takapään muoto kapenee lantion taakse. Tiiviimpi peitto jättää ilmatilan ruhon takana vapaaksi.
  at(hips, 0.28);
  at(hips.clone().lerp(spine, 0.44), 0.34);
  at(spine, 0.45);
  at(chest, 0.45);
  at(chest.clone().lerp(spine, -0.8), 0.37);               // rinta lapojen edessä
  b.neck1.getWorldPosition(n1);
  at(n1.lerp(b.neck2.getWorldPosition(new THREE.Vector3()), 0.5), 0.26);
  // Pää: päänluusta turvan suuntaan (kaulan tyvestä leukaan).
  const head = b.head.getWorldPosition(new THREE.Vector3());
  const dir = b.jaw.getWorldPosition(new THREE.Vector3()).sub(b.neck2.getWorldPosition(new THREE.Vector3())).normalize();
  at(head.addScaledVector(dir, 0.22 * k), 0.26);
  v.spheres = out;
}

/** Osumapallot nuolille ja tähtäykselle; tunniste "hirven-id#pallo". */
export function mooseBodies(includeDead = true): ArrowBody[] {
  const out: ArrowBody[] = [];
  for (const v of views) {
    if (!includeDead && v.moose.state === "dead") continue;
    v.spheres.forEach((s, i) => out.push({ id: `${v.moose.id}#${i}`, x: s.x, y: s.y, z: s.z, radius: s.r }));
  }
  return out;
}

export function isMooseBody(id: string | undefined): boolean { return !!id && id.startsWith("moose-") && id.includes("#"); }

/** Nuolen kiinnitysluu: osumaa lähin (nuoli seuraa ruhoa kaatuessa), tai juuri, jos malli puuttuu. */
export function mooseArrowHost(bodyId: string, at: Vec3): { id: string; host: THREE.Object3D } | null {
  const v = views.find((x) => bodyId.startsWith(`${x.moose.id}#`));
  if (!v) return null;
  v.root.updateMatrixWorld(true);
  let host: THREE.Object3D = v.root, best = Infinity;
  const p = tmp[3].set(at.x, at.y, at.z);
  for (const name of BONES) {
    const bone = v.bones[name];
    if (!bone || name === "jaw") continue;
    const d = bone.getWorldPosition(tmp[0]).distanceToSquared(p);
    if (d < best) { best = d; host = bone; }
  }
  return { id: v.moose.id, host };
}

/** Nuoli osui hirveen (ruho tai pää): palauttaa "dead", "hurt" tai "none". */
export function mooseArrowHit(bodyId: string, at: Vec3, from: { x: number; z: number }): "dead" | "hurt" | "none" {
  const v = views.find((x) => bodyId.startsWith(`${x.moose.id}#`));
  if (!v || !herd) return "none";
  const { result, events } = hitMoose(herd, v.moose, from);
  if (result === "none") return result;
  sfx.mooseHit(Math.hypot(at.x - g.player.pos.x, at.z - g.player.pos.z));
  emitBlood(new THREE.Vector3(at.x, at.y, at.z), 16, 2.2);
  for (const e of events) handleEvent(e);
  if (result === "dead") {
    play(v, "death", 0.15, false);
    showMsg(t("hunt.killed", { animal: t(MOOSE.nameKey[v.moose.sex]) }), t("hunt.killedSub"), 2.6);
  } else if (v.moose.speed < 1.5) {
    // Paikallaan osuttu hätkähtää ennen kuin lähtee ravaamaan.
    play(v, "hit", 0.06, false);
    v.oneShot = 0.4;
  }
  return result;
}

function handleEvent(e: MooseEvent) {
  switch (e.kind) {
    // Jäljen tippakohta: arvottu ryväs (yksi tippa, muutama pienempi, roiske tai läikkä).
    case "blood": dropTrail(e.x, e.z, e.yaw); break;
    case "noticed": g.events.push(`hirvet:huomasivat:${e.id}`); break;
    case "flee": g.events.push(`hirvet:pakenevat:${e.reason}`); break;
    case "calm": g.events.push("hirvet:rauhoittuivat"); break;
  }
  if (g.events.length > 30) g.events.shift();
}

/** Päivitys joka ruudulla (hunt.ts): käytös, mallit ja osumapallot. */
export function updateMoose(dt: number, sounds: readonly MooseSound[]) {
  if (!herd) return;
  const p = g.player;
  const env = {
    rng: Math.random,
    move: (x: number, z: number, dx: number, dz: number, radius: number) => {
      const m = world.collision.moveDisc(x, z, dx, dz, radius, "slide");
      return clampToWalkable(layout, m.x, m.z, radius);
    },
    sees: (x: number, z: number, hx: number, hz: number) => terrainLineOfSight(groundHeight, x, z, MOOSE_EYE, hx, hz, HERO_EYE),
    browse: ARENA === "esker" ? browseNear : () => [],
    // Hirvenaisti: syvyys alueen sisällä, jotta lauma pysyy erossa reunan tiheiköstä.
    depth: (x: number, z: number) => walkableDepth(layout, x, z),
  };
  const hero = { x: p.pos.x, z: p.pos.z, alive: p.state !== "dead", sneaking: isPlayerSneaking() };
  const events = updateHerd(herd, dt, hero, sounds, env);
  for (const e of events) handleEvent(e);
  for (const v of views) animate(v, dt);
}

function animate(v: MooseView, dt: number) {
  const m = v.moose, hero = g.player.pos;
  v.root.visible = Math.hypot(m.x - hero.x, m.z - hero.z) < MOOSE_DRAW_RANGE;
  if (m.state === "dead") settleCarcass(v, dt);
  else v.root.position.set(m.x, groundHeight(m.x, m.z), m.z);
  if (m.state !== "dead") {
    const dy = Math.atan2(Math.sin(m.yaw - v.yawVis), Math.cos(m.yaw - v.yawVis));
    v.yawVis += dy * (1 - Math.exp(-(m.state === "flee" ? 5 : 3) * dt));
    v.root.rotation.y = v.yawVis;
    // Rinteessä runko kallistuu maaston mukaan (nokka ylös ylämäessä).
    const sx = Math.sin(v.yawVis), sz = Math.cos(v.yawVis);
    const front = groundHeight(m.x + sx * PITCH_REACH, m.z + sz * PITCH_REACH), back = groundHeight(m.x - sx * PITCH_REACH, m.z - sz * PITCH_REACH);
    const pitch = -Math.atan2(front - back, PITCH_REACH * 2);
    v.root.rotation.x += (pitch - v.root.rotation.x) * (1 - Math.exp(-6 * dt));
  }
  if (!v.mixer) { computeSpheres(v); return; }
  pickClip(v, dt);
  const droopWant = m.state === "rest" ? 1 : mooseWounded(m) && m.state !== "flee" && m.state !== "wary" ? 0.35 : 0;
  v.droop += (droopWant - v.droop) * (1 - Math.exp(-(droopWant > v.droop ? 0.8 : 2.5) * dt));
  if (v.root.visible) {
    v.mixer.update(dt);
    v.root.updateMatrixWorld(true);
    droopNeck(v);
  }
  computeSpheres(v);
}

/**
 * Kuollut hirvi kaatuu kyljelleen noin 0,8 m juuren sivuun. Rinteessä ruho kallistetaan sen maaston mukaan, jonka
 * päälle se kaatui, ja juuri asetetaan saman tason korkeudelle: ruho lepää rinteessä eikä leiju alarinteen yllä.
 */
const carcassC = new THREE.Vector3(), carcassH = new THREE.Vector3();
function settleCarcass(v: MooseView, dt: number) {
  const m = v.moose, b = v.bones;
  // Ruhon keskikohta: lantion ja rinnan välissä (leikkeen asento edelliseltä ruudulta riittää).
  if (b.hips && b.chest) carcassC.copy(b.hips.getWorldPosition(carcassH)).add(b.chest.getWorldPosition(carcassH)).multiplyScalar(0.5);
  else carcassC.set(m.x, 0, m.z);
  const cx = carcassC.x, cz = carcassC.z, r = CARCASS_REACH;
  const hc = groundHeight(cx, cz);
  const gx = (groundHeight(cx + r, cz) - groundHeight(cx - r, cz)) / (2 * r);
  const gz = (groundHeight(cx, cz + r) - groundHeight(cx, cz - r)) / (2 * r);
  const yaw = v.root.rotation.y, sx = Math.sin(yaw), sz = Math.cos(yaw);
  const pitch = -Math.atan(gx * sx + gz * sz);           // nokka ylös ylämäessä (kuten elävällä)
  const roll = Math.atan(gx * sz - gz * sx);              // mallin +x (vasen kylki) ylös, kun maa nousee sinne
  const k = 1 - Math.exp(-6 * dt);
  v.root.rotation.x += (pitch - v.root.rotation.x) * k;
  v.root.rotation.z += (roll - v.root.rotation.z) * k;
  // Juuri samalle tasolle kuin maa ruhon alla: taso kulkee keskikohdan maanpinnan kautta.
  const want = hc + gx * (m.x - cx) + gz * (m.z - cz) - CARCASS_SINK;
  v.root.position.set(m.x, v.root.position.y + (want - v.root.position.y) * k, m.z);
}

/** Painaa kaulaa ja päätä alas leikkeen päälle (mixer kirjoittaa luut joka ruudulla uudelleen). */
const droopQ = new THREE.Quaternion(), parentQ = new THREE.Quaternion(), axis = new THREE.Vector3();
function droopNeck(v: MooseView) {
  if (v.droop < 0.01) return;
  for (const [name, angle] of DROOP) {
    const bone = v.bones[name];
    if (!bone?.parent) continue;
    // Hirven sivuakseli maailmassa vanhemman luun koordinaatteihin.
    axis.set(Math.cos(v.yawVis), 0, -Math.sin(v.yawVis)).applyQuaternion(bone.parent.getWorldQuaternion(parentQ).invert());
    bone.quaternion.premultiply(droopQ.setFromAxisAngle(axis, angle * v.droop * DROOP_SIGN));
    bone.updateMatrixWorld(true);
  }
}

function pickClip(v: MooseView, dt: number) {
  const m = v.moose;
  if (m.state === "dead") { play(v, "death", 0.15, false); return; }
  if (v.oneShot > 0) { v.oneShot -= dt; return; }
  const walk = CLIP_SPEED.walk[m.sex], trot = CLIP_SPEED.trot[m.sex];
  // Paikallaan kääntyvä astelee hitaasti ympäri (ei liu'u pyörien kuin pahvitaulu).
  if (mooseTurning(m)) { play(v, "walk", 0.3, true, 0.55); return; }
  switch (m.state) {
    case "wary":
      // Ihmettely: pää pystyyn (alert, pidä viimeinen ruutu), sitten kuulostelu (alert_loop).
      if (v.clip !== "alert" && v.clip !== "alert_loop") play(v, "alert", 0.3, false);
      else if (clipDone(v, "alert")) play(v, "alert_loop", 0.25);
      return;
    case "browse": play(v, "graze", 0.4); return;
    case "look": play(v, "idle", 0.4); return;
    // Lepäävä haavoittunut: hidas hengitys, pää painuu (droopNeck).
    case "rest": play(v, "idle", 0.6, true, 0.5); return;
  }
  // Liikkuvat tilat: ravi kovassa vauhdissa, muuten kävely; tahti seuraa todellista vauhtia.
  if (m.speed > 2.6) play(v, "trot", 0.25, true, Math.max(0.6, m.speed / trot));
  else if (m.speed > 0.2) play(v, "walk", 0.3, true, Math.max(0.5, m.speed / walk));
  else play(v, "idle", 0.4);
}

/** Kaadettujen hirvien ruhot poimittaviksi (liha ja ruhon nuolet), kuten villisialla. */
const rewardedCarcasses = new WeakSet<object>();

export function moosePickables(
  salvageArrows: (preyId: string) => { kept: number; broken: number },
  announce: (item: string, arrows: { kept: number; broken: number }) => void,
): Pickable[] {
  const out: Pickable[] = [];
  for (const v of views) {
    const m = v.moose;
    if (m.state !== "dead") continue;
    const body = v.spheres[2] ?? { x: m.x, y: groundHeight(m.x, m.z) + 0.6, z: m.z };
    out.push({
      id: `hunt:${m.id}`, x: body.x, y: Math.max(body.y, groundHeight(body.x, body.z) + 0.5), z: body.z, radius: 1.3,
      label: t("hunt.carcass", { animal: t(MOOSE.nameKey[m.sex]) }),
      room: () => takeMooseCarcass(m, campaignStore().get().player.inventory, tryAddItem) !== null,
      fullText: t("interact.inventoryFull"),
      take: () => {
        // Liha, sarvet (sarvipää) ja nahka (70 %) samalla eleellä; mahtumaton jää ruhoon.
        let taken: { itemId: ItemId; count: number }[] = [];
        const update = campaignStore().update((state) => {
          const plan = takeMooseCarcass(m, state.player.inventory, tryAddItem);
          taken = plan?.taken ?? [];
          if (!plan || !taken.length) return state;
          const next = { ...state, player: { ...state.player, inventory: plan.inventory } };
          return !isCampaignVisit() || rewardedCarcasses.has(m) ? next : recordDeed(gainXp(next, m.sex === "bull" ? 50 : 40), "mooseHunted");
        });
        if (!update.ok) { showMsg(t("interact.saveFailed"), "", 1.6); return false; }
        if (!taken.length) return false;
        rewardedCarcasses.add(m);
        for (const { itemId, count } of taken) {
          if (itemId === "moose_antlers") m.antlers -= count;
          else if (itemId === "moose_hide") m.hide -= count;
          else m.meat -= count;
        }
        const arrows = salvageArrows(m.id);
        if (mooseCarcassEmpty(m)) {
          v.root.removeFromParent();
          views.splice(views.indexOf(v), 1);
          if (herd) herd.members = herd.members.filter((x) => x !== m);
        }
        announce(taken.map(({ itemId, count }) => count > 1 ? `${t(ITEMS[itemId].nameKey)} ×${count}` : t(ITEMS[itemId].nameKey)).join(", "), arrows);
        g.events.push(`pelaaja:otti:${m.id}:${taken.map((x) => x.itemId).join("+")}`);
        if (g.events.length > 30) g.events.shift();
        return true;
      },
    });
  }
  return out;
}

/** Savutestit: siirtää hirven (esim. kaadetun ruhon rinteeseen). */
export function debugPlaceMoose(id: string, x: number, z: number): boolean {
  const v = views.find((w) => w.moose.id === id);
  if (!v) return false;
  v.moose.x = x;
  v.moose.z = z;
  return true;
}

/** Savutestit: lauman tila, hirvien tilat ja leikkeet (`__game.moose`). */
export function mooseDebug() {
  return {
    mode: herd?.mode ?? null, timer: herd ? +herd.timer.toFixed(1) : null, spooked: herd?.spooked ?? 0,
    members: views.map((v) => ({
      id: v.moose.id, sex: v.moose.sex, state: v.moose.state, clip: v.clip, x: +v.moose.x.toFixed(1), z: +v.moose.z.toFixed(1),
      yaw: +v.moose.yaw.toFixed(2), yawVis: +v.yawVis.toFixed(2), droop: +v.droop.toFixed(2), alone: v.moose.alone, pending: v.moose.pending,
      speed: +v.moose.speed.toFixed(1), hits: v.moose.hits, toKill: v.moose.arrowsToKill, meat: v.moose.meat, antlers: v.moose.antlers, hide: v.moose.hide, loaded: !!v.model,
      spheres: v.spheres.map((s) => [+s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(2), +s.r.toFixed(2)]),
    })),
  };
}
