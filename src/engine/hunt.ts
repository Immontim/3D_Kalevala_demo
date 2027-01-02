import { pathSpot, escapeStep, escaped } from "./pathWildlife";
import { setCreatureStrike } from "./melee";
import { gainXp } from "../progression";
import { recordDeed } from "../world/reputation";
// Pelaajan jousi, nuolten elinkaari ja metsästyksen riista. Puhdas laskenta on kansiossa src/hunt/.
import * as THREE from "three";
import { codeLabel } from "../bindings";
import { CONTROLS } from "../controls";
import { POSES, bowPose, type Pose } from "../fighter";
import {
  ARCHERY, BOW_TENSION, type Vec3, arrowBreaks, launchSpeed, launchVelocity, recoverArrows, stepArrow,
} from "../hunt/archery";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import hareUrl from "../../assets/animals/janis.glb?url";
import { loadGltf } from "../folk";
import { ARROW_LEN, buildArrow, buildBow, type BowModel } from "../hunt/models";
import { SPECIES, type Prey, type Stimulus, killPrey, meatToTake, spawnPrey, updatePrey } from "../hunt/prey";
import { pickEskerHareSpots, pickHareSpots, rollHuntRoster } from "../hunt/spawns";
import { addBoar, heroStrikesBoar, boarArrowHit, boarBodies, boarPickables, boarRoot, initBoars, isBoarBody, updateBoars } from "./boars";
import { bearArrowHit, bearBodies, bearRoot, initBear, isBearBody, updateBearScene } from "./bear";
import { initMoose, isMooseBody, mooseArrowHit, mooseArrowHost, mooseBodies, mooseDebug, moosePickables, updateMoose } from "./moose";
import { ITEMS, addUpTo, itemCount, tryAddItem, tryRemoveItem } from "../map/campaign";
import { t } from "../i18n";
import { clampToWalkable, walkableDepth } from "../sceneLayout";
import { ARENA, SPAWN, WILDS_ZONES, groundHeight, LAYOUT as SCENE_LAYOUT } from "../world";
import type { Actor } from "./actor";
import { resolveActorArrow, type ActorArrowHit } from "./arrowCombat";
import { $ } from "./dom";
import { showMsg } from "./hud";
import { bindings, strikeHeld } from "./input";
import { choosing, songState } from "./song";
import { traceProjectile, type ProjectileContact } from "./projectileTrace";
import { heroStrikesViper, startPathViper, updatePathViper, isViperBody, viperArrowHit, viperBodies, viperRoot } from "./herbBog";
import type { Pickable } from "./sceneItems";
import { DEG, aim, g, inputs, sfx } from "./state";
import { isPlayerSneaking } from "./playerSneak";
import { TensionHold } from "./tension";
import { campaignStore, isCampaignVisit } from "./store";
import { camera, scene, world } from "./view";

/** Metsästyskohtaukset: jänisapajan erämaa ja hirviapajan harju. Rotkon karhu käyttää samaa nuoli- ja kuolemapolkua. */
export const HUNTING = ARENA === "wilds" || ARENA === "esker" || ARENA === "rotko";
const wildlife = HUNTING || ARENA === "ambush";
const ROTKO_BEAR = ARENA === "rotko";

/** Kuoleman otsikko metsästyskohtauksessa: rotkossa karhu, muualla villisika. */
export function huntDeathTitleKey() { return ROTKO_BEAR ? "bear.deathTitle" as const : "hunt.deathTitle" as const; }

/** Jänikset eivät synny näin lähelle saapumispaikkaa (m): muuten ensimmäinen pakenisi heti. */
const HARE_AVOID_SPAWN = 22;
/** Vapaasti arvottavien jänisten alue ja vähimmäisetäisyys kohtauksen rajasta (m). */
const HARE_ANYWHERE = { x: 0, z: 0, rx: 85, rz: 85 };
const HARE_EDGE_MARGIN = 8;

/** Jäniksen piirtoetäisyys (m): kauempaa 0,5 m:n eläintä ei erota sumun läpi. */
const HARE_DRAW_RANGE = 75;

interface ArrowLaunch { shooter: Actor; origin: Vec3; velocity: Vec3; draw: number; nock?: Vec3 }
interface FlyingArrow {
  shooter: Actor;
  damageDealt: number;
  mesh: THREE.Mesh;
  p: Vec3;
  v: Vec3;
  t: number;
  draw: number;
  from: { x: number; z: number };
  nock?: Vec3;
}
interface StuckArrow {
  id: string;
  mesh: THREE.Mesh;
  pickable: boolean;
  preyId?: string;
  actor?: Actor;
  hitKind?: ActorArrowHit["kind"];
}
/**
 * Jäniksen malli (assets/animals/janis.glb) ja sen leikkeet. Leikkeet ovat paikallaan: peli liikuttaa juurta.
 * `clip` on soiva leike, `grazeClip` laidunnusjakson leike (laidunnus tai istuskelu), `bones` nuolen kiinnitys.
 */
interface HareView {
  root: THREE.Group;
  model: THREE.Object3D | null;
  mixer: THREE.AnimationMixer | null;
  actions: Map<string, THREE.AnimationAction>;
  clip: string;
  grazeClip: "graze" | "idle";
  bones: THREE.Object3D[];
}
interface Game { prey: Prey; view: HareView; lastState: Prey["state"] }

/** Leikkeiden omat nopeudet (hare.py, m/s): loikka ja pako skaalataan pelin vauhtiin. */
const HOP_CLIP_SPEED = 1.6;
const RUN_CLIP_SPEED = 6.67;
/** Luut, joihin osunut nuoli kiinnitetään (lähin osumakohtaa), jotta nuoli seuraa kaatuvaa ruhoa. */
const ARROW_BONES = ["hips", "spine", "chest", "neck", "head"];
/** Kaatuneen jäniksen vartalon keskikohta sivulla (m, mallin +x): mitattu death-leikkeen viimeisestä ruudusta. */
const DEAD_HARE_SIDE = 0.12;
/** Nuolen kiinnitysluuksi kelpaa luu, joka on enintään näin syvällä osumapallon pinnasta nuolen suunnassa (m). */
const PREY_MAX_DEPTH = 0.4;

function buildHareView(): HareView {
  const root = new THREE.Group();
  root.name = "hunt_hare";
  const view: HareView = { root, model: null, mixer: null, actions: new Map(), clip: "", grazeClip: "graze", bones: [] };
  loadGltf(hareUrl).then((gltf) => {
    const model = SkeletonUtils.clone(gltf.scene);
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        // Luurangon liikuttama verkko: rajauslaatikko ei seuraa asentoa.
        mesh.frustumCulled = false;
      }
      if (ARROW_BONES.includes(o.name)) view.bones.push(o);
    });
    root.add(model);
    view.model = model;
    view.mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) view.actions.set(clip.name, view.mixer.clipAction(clip));
  }).catch((err) => console.warn("Jäniksen malli ei latautunut:", err));
  return view;
}

function playHare(v: HareView, name: string, fade = 0.25, loop = true, timeScale = 1) {
  const a = v.actions.get(name);
  if (!a) return;
  a.timeScale = timeScale;
  if (v.clip === name) return;
  const prev = v.actions.get(v.clip);
  a.reset();
  a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
  a.clampWhenFinished = !loop;
  a.setEffectiveWeight(1);
  if (fade > 0) a.fadeIn(fade);
  a.play();
  if (prev && prev !== a) { if (fade > 0) prev.fadeOut(fade); else prev.stop(); }
  v.clip = name;
}

/** Soivan leikkeen kulunut aika (s), tai Infinity, jos leike ei soi. */
function clipTime(v: HareView, name: string): number {
  const a = v.actions.get(name);
  return v.clip === name && a ? a.time : Infinity;
}

export const hunt = {
  bowOut: false,
  /** Tähtäys päällä (oikea painike tai jännitys). Kamera siirtyy olan yli. */
  aiming: false,
  drawing: false,
  /** Jännitys 0..1 asentoa ja laukausta varten; laskee pehmeästi, kun jännitys päättyy. */
  draw: 0,
  /** Voimat loppuivat kesken jännityksen: uusi jännitys vasta, kun nappi on nostettu. */
  spent: false,
  /** 0..1 pehmennetty tähtäys asentoa ja kameraa varten. */
  aimBlend: 0,
  reload: 0,
  /** Tässä kohtauksessa kaadetut eläimet. */
  bag: 0,
};

let bow: BowModel | null = null;
const flying: FlyingArrow[] = [];
const stuck: StuckArrow[] = [];

export function woundArrowCount(actor: Actor) {
  let count = 0;
  for (const s of stuck) if (s.actor === actor && s.hitKind !== "shield") count++;
  return count;
}

export function removeWoundArrows(actor: Actor) {
  for (let i = stuck.length - 1; i >= 0; i--) {
    const s = stuck[i];
    if (s.actor !== actor || s.hitKind === "shield") continue;
    s.mesh.removeFromParent();
    stuck.splice(i, 1);
  }
}
const game: Game[] = [];
const rewardedHares = new Set<Prey>();
let nocked: THREE.Mesh | null = null;
let sounds: Stimulus[] = [];
let arrowSeq = 0;
let prevDrawHeld = false;
/** Jousen jännitys kestävyytenä, tärinänä ja mittarina (engine/tension.ts). */
const bowTension = new TensionHold(BOW_TENSION);
let lastShot: { from: Vec3; target: Vec3; speed: number } | null = null;
const layout = SCENE_LAYOUT;
const rng = (() => { let s = 1849; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

/** Hajonneen nuolen ilmoitus ruudulla (s): sama paikka kuin "Polku vie pois", hieman pidempään. */
const ARROW_BROKE_MSG = 2.5;

/** Nuolet ovat inventaariossa (v08.12): määrä luetaan kampanjasta, ei kohtauskohtaisesta viinistä. */
function arrowsLeft(): number {
  return itemCount(campaignStore().get().player.inventory, "arrow");
}

/** Ammuttu nuoli lähtee inventaariosta heti, joten uudelleenlataus ei palauta sitä. */
function spendArrow(): boolean {
  let spent = false;
  const update = campaignStore().update((state) => {
    const inventory = tryRemoveItem(state.player.inventory, "arrow", 1);
    spent = !!inventory;
    return inventory ? { ...state, player: { ...state.player, inventory } } : state;
  });
  return update.ok && spent;
}

/**
 * Ruhoon jääneet nuolet: neljännes hajoaa, ehjät palaavat inventaarioon niin monta kuin mahtuu.
 * Palauttaa talteen saadut ja hajonneet.
 */
function salvagePreyArrows(preyId: string): { kept: number; broken: number } {
  const buried = buriedBroken.get(preyId) ?? 0;
  buriedBroken.delete(preyId);
  let count = 0;
  for (let i = stuck.length - 1; i >= 0; i--) {
    if (stuck[i].preyId !== preyId) continue;
    count++;
    stuck[i].mesh.removeFromParent();
    stuck.splice(i, 1);
  }
  if (count === 0) return { kept: 0, broken: buried };
  const recovered = recoverArrows(count, Math.random);
  const intact = recovered.intact, broken = recovered.broken + buried;
  let kept = 0;
  if (intact > 0) {
    const update = campaignStore().update((state) => {
      const result = addUpTo(state.player.inventory, "arrow", intact);
      kept = result.added;
      return result.added ? { ...state, player: { ...state.player, inventory: result.inventory } } : state;
    });
    if (!update.ok) kept = 0;
  }
  return { kept, broken };
}

/** Kaatuvan ruhon alle jääneet nuolet katkeavat: saaliin tunnus → katkenneiden määrä (lasketaan ruhon otossa). */
const buriedBroken = new Map<string, number>();
/** Nuolen varresta tarkistetaan perä ja kohta tämän matkan päässä kärjen suuntaan (m). */
const BURY_PROBE = 0.25;

/**
 * Saaliiseen jäänyt nuoli katkeaa, kun sen näkyvä varsi painuu maan alle (eläin kaatuu kyljelleen nuolen päälle).
 * Nuoli poistetaan heti ja lasketaan hajonneeksi, kun ruho otetaan.
 */
function breakBuriedArrows() {
  for (let i = stuck.length - 1; i >= 0; i--) {
    const s = stuck[i];
    if (!s.preyId) continue;
    const nock = s.mesh.getWorldPosition(v1);
    const mid = v2.set(0, 0, BURY_PROBE).applyMatrix4(s.mesh.matrixWorld);
    if (nock.y > groundHeight(nock.x, nock.z) && mid.y > groundHeight(mid.x, mid.z)) continue;
    s.mesh.removeFromParent();
    stuck.splice(i, 1);
    buriedBroken.set(s.preyId, (buriedBroken.get(s.preyId) ?? 0) + 1);
  }
}

/** Ruhon oton viesti: saalis ja talteen saadut nuolet, alarivillä hajonneet. */
function gutMessage(item: string, arrows: { kept: number; broken: number }) {
  const text = arrows.kept ? t("hunt.gutArrows", { item, count: arrows.kept }) : t("hunt.gutted", { item });
  const sub = arrows.broken === 1 ? t("hunt.arrowBroke")
    : arrows.broken > 1 ? t("hunt.arrowsBroke", { count: arrows.broken }) : "";
  showMsg(text, sub, sub ? 3 : 1.8);
}

export function initHunt() {
  rewardedHares.clear();
  nocked = buildArrow();
  nocked.visible = false;
  scene.add(nocked);
  if (ARENA === "ambush") {
    const occupied: { x: number; z: number }[] = [];
    const hare = Math.random() < 0.25, boar = Math.random() < 0.1;
    const viper = world.environment.weather === "clear" && world.environment.phase !== "night" && !world.environment.mist && Math.random() < 0.1;
    if (boar) {
      const spot = pathSpot(1, 17, occupied);
      if (spot) {
        initBoars(0);
        addBoar(spot.x, spot.z, rng() * Math.PI * 2);
      }
    }
    if (viper) {
      const spot = pathSpot(0.4, 8, occupied);
      if (spot) startPathViper(spot);
    }
    if (hare) {
      const spot = pathSpot(0.4, 13, occupied);
      if (spot) addHare(0, spot.x, spot.z);
    }
    setCreatureStrike(att => heroStrikesViper(att) || heroStrikesBoar(att));
    return;
  }
  if (!HUNTING) return;
  if (ROTKO_BEAR) { initBear(); return; }
  const esker = ARENA === "esker";
  const healing = esker && new URLSearchParams(location.search).get("site") === "hunt-healing";
  const roster = rollHuntRoster(esker, healing, Math.random);
  const placement = {
    rng: Math.random,
    valid: (x: number, z: number) => {
      if (walkableDepth(layout, x, z) < HARE_EDGE_MARGIN) return false;
      const free = world.collision.depenetrateDisc(x, z, 0.4);
      return Math.hypot(free.x - x, free.z - z) < 0.05;
    },
    avoid: { x: SPAWN.x, z: SPAWN.z, radius: HARE_AVOID_SPAWN },
  };
  const spots = esker
    ? pickEskerHareSpots(roster.eskerHares, placement)
    : pickHareSpots({ ...placement, ...WILDS_ZONES, anywhere: HARE_ANYWHERE });
  for (const [i, { x: x0, z: z0 }] of spots.entries()) {
    const free = world.collision.depenetrateDisc(x0, z0, 0.4);
    addHare(i, free.x, free.z);
  }
  initMoose(roster.moose);
  initBoars(roster.boars);
}

function addHare(i: number, x: number, z: number) {
  const p = spawnPrey(`hare-${i + 1}`, "hare", x, z, rng() * Math.PI * 2);
  const view = buildHareView();
  scene.add(view.root);
  game.push({ prey: p, view, lastState: p.state });
}

/** Sankari on luotu uudelleen (uusi yritys tai varustevaihto): jousi uudelle hahmolle. */
export function rebindHeroBow() {
  if (!hunt.bowOut || !bow) return;
  g.player.fighter.setBow(bow.group);
  g.player.fighter.setBowMode(true);
  cancelDraw();
}

/** Ampuminen apajilla ja taistelussa. Rauhallisen kohtauksen muuttuessa vaaralliseksi jousi on heti käytössä. */
function bowAllowed() {
  return !!g.prisoner || wildlife || g.danger || !g.encounter.peaceful || g.enemies.length > 0;
}

export function bowActive() {
  return hunt.bowOut && bowAllowed() && !g.gameOver && !choosing && !songState && g.player.state !== "dead";
}

/** Lukitus väistyy jo tähtäyksen ensimmäisestä painalluksesta. */
export function playerAimingBow() {
  return bowActive() && g.player.state === "idle" &&
    (inputs.blockHeld || hunt.drawing || (strikeHeld.slash && !hunt.spent && hunt.reload <= 0));
}

/** Sankarin asento jousen kanssa (animate.ts), tai null. */
export function heroBowPose(): Pose | null {
  if (!hunt.bowOut) return null;
  return bowActive() ? bowPose(hunt.aimBlend, hunt.draw, -aim.pitch) : POSES.bowCarry;
}

/** Tähtäyssuunta (kameran katse) maailmassa. */
export function aimDirection(out: THREE.Vector3) {
  const elev = -aim.pitch;
  return out.set(Math.sin(aim.yaw) * Math.cos(elev), Math.sin(elev), Math.cos(aim.yaw) * Math.cos(elev));
}

export function setBowOut(on: boolean, announce: boolean) {
  if (hunt.bowOut === on) return;
  hunt.bowOut = on;
  if (on) {
    bow ??= buildBow();
    g.player.fighter.setBow(bow.group);
  }
  g.player.fighter.setBowMode(on);
  cancelDraw();
  if (announce) {
    const key = bindings.bow.find((c) => c);
    const lowerKey = key ? `5 / ${codeLabel(key)}` : "5";
    showMsg(on ? t("hunt.bowOut") : t("hunt.bowAway"), on && bowAllowed() ? t("hunt.bowOutSub", { key: lowerKey }) : "", on ? 3 : 1.2);
  }
}

export function cancelDraw() {
  sfx.stopBowDraw(g.player);
  bowTension.end();
  hunt.drawing = false;
  hunt.draw = 0;
  hunt.spent = strikeHeld.slash;
  hunt.aimBlend = 0;
  bow?.setNock(null);
  if (nocked) nocked.visible = false;
  if (hunt.aiming) endAim();
}

function endAim() {
  hunt.aiming = false;
  // Tähtäyksen laajempi pystykulma palautetaan tavallisen katseen rajoihin.
  aim.pitch = Math.max(CONTROLS.pitchMin * DEG, Math.min(CONTROLS.pitchMax * DEG, aim.pitch));
}

function preyBodies() {
  const bodies = [...game.map((e) => {
    const def = SPECIES[e.prey.species];
    const dead = e.prey.state === "dead";
    // Kuolinleike kaataa jäniksen kyljelleen oman +x:n puolelle.
    const yaw = e.view.root.rotation.y, side = dead ? DEAD_HARE_SIDE : 0;
    const x = e.prey.x + Math.cos(yaw) * side, z = e.prey.z - Math.sin(yaw) * side;
    return { id: e.prey.id, x, y: groundHeight(x, z) + (dead ? 0.1 : def.hitHeight), z, radius: dead ? 0.18 : def.hitRadius };
  }), ...boarBodies(true), ...mooseBodies(true), ...bearBodies(), ...viperBodies()];
  // Rajan takaa ei saa syntya saalista, jota ei voi poimia.
  return ARENA === "ambush" ? bodies.filter(b => walkableDepth(layout, b.x, b.z) >= -0.5) : bodies;
}

/**
 * Suora näkyvyys kohteeseen päätöksentekoa varten. Osuma ratkeaa vasta kaartuvasta lennosta.
 * `alsoFine` hyväksyy linjalla myös muun taistelijan (vihollisen jousimiehelle kaikki liittolaiset käyvät).
 */
export function isClearArrowLane(shooter: Actor, target: Actor, from: Vec3, to: Vec3, alsoFine?: (a: Actor) => boolean) {
  const hit = traceProjectile(from, to, shooter, wildlife ? preyBodies() : []);
  return !hit || (hit.kind === "actor" && (hit.hit.actor === target || !!alsoFine?.(hit.hit.actor)));
}

/** Kohta, johon tähtäin osoittaa: kameran säde lähimpään osumaan (enintään 200 m). */
function aimPoint(): Vec3 {
  const dir = camera.getWorldDirection(v1);
  // Säde alkaa sankarin kohdalta kameran katseella, jottei kameran vieressä oleva runko kaappaa sitä.
  const hero = v2.copy(g.player.pos).setY(g.player.pos.y + 1.5);
  const along = Math.max(0, v3.copy(hero).sub(camera.position).dot(dir));
  const from = { x: camera.position.x + dir.x * along, y: camera.position.y + dir.y * along, z: camera.position.z + dir.z * along };
  const to = { x: from.x + dir.x * 200, y: from.y + dir.y * 200, z: from.z + dir.z * 200 };
  const hit = traceProjectile(from, to, g.player, wildlife ? preyBodies() : []);
  return hit ? { x: hit.x, y: hit.y, z: hit.z } : to;
}

function orient(mesh: THREE.Object3D, v: Vec3) {
  mesh.quaternion.setFromUnitVectors(Z, v1.set(v.x, v.y, v.z).normalize());
}

/** Lentävä nuoli: simuloitu piste on kärki; mallin origo (perä) jää nuolen pituuden verran taakse. */
function placeArrow(mesh: THREE.Object3D, tip: Vec3, v: Vec3) {
  orient(mesh, v);
  mesh.position.set(tip.x, tip.y, tip.z).addScaledVector(v1, -ARROW_LEN);
}

export function launchArrow({ shooter, origin, velocity, draw, nock }: ArrowLaunch) {
  if (ARENA === "ambush") sounds.push({ kind: "sound", x: origin.x, z: origin.z, loudness: 16 });
  const mesh = buildArrow();
  placeArrow(mesh, origin, velocity);
  scene.add(mesh);
  flying.push({
    shooter, damageDealt: shooter.stats.damageDealt, mesh, p: { x: origin.x, y: origin.y, z: origin.z },
    v: { x: velocity.x, y: velocity.y, z: velocity.z },
    t: 0, draw, from: { x: shooter.pos.x, z: shooter.pos.z },
    nock: nock ? { x: nock.x, y: nock.y, z: nock.z } : undefined,
  });
  sfx.bowRelease(draw);
  const side = shooter === g.player ? "pelaaja" : "vihollinen";
  g.events.push(`${side}:jousi:laukaus:${draw.toFixed(2)}`);
  if (g.events.length > 30) g.events.shift();
}

function shoot() {
  if (!spendArrow()) return;
  const { tip: from, nock } = nockedArrow();
  const speed = launchSpeed(hunt.draw);
  let target = aimPoint();
  const forward = aimDirection(v1);
  // Olkakameran säde voi osua nuolenkärkeä lähemmäs. Älä käännä laukausta sivulle tai taaksepäin.
  if (v2.set(target.x - from.x, target.y - from.y, target.z - from.z).dot(forward) < 0.1) {
    target = { x: from.x + forward.x * 200, y: from.y + forward.y * 200, z: from.z + forward.z * 200 };
  }
  const v = launchVelocity(from, target, speed);
  lastShot = { from, target, speed };
  launchArrow({ shooter: g.player, origin: from, nock, velocity: v, draw: hunt.draw });
  hunt.reload = ARCHERY.reloadTime;
}

/** Jänteellä olevan nuolen kärki ja perä maailman koordinaateissa. */
function nockedArrow(): { tip: Vec3; nock: Vec3 } {
  if (bow && g.player.fighter.bowReady) {
    const nock = bow.nockWorld(v1);
    const grip = bow.group.getWorldPosition(v2);
    const dir = v3.copy(grip).sub(nock).normalize();
    const tip = nocked?.visible ? grip.copy(nock).addScaledVector(dir, ARROW_LEN) : grip.addScaledVector(dir, 0.1);
    return { tip: { x: tip.x, y: tip.y, z: tip.z }, nock: { x: nock.x, y: nock.y, z: nock.z } };
  }
  const d = aimDirection(v1);
  const nock = { x: g.player.pos.x, y: g.player.pos.y + 1.45, z: g.player.pos.z };
  return { nock, tip: { x: nock.x + d.x * 0.6, y: nock.y + d.y * 0.6, z: nock.z + d.z * 0.6 } };
}

/** Jousen jänne ja jänteellä oleva nuoli seuraavat oikeaa kättä. */
function updateBowVisual() {
  if (!bow || !nocked) return;
  const f = g.player.fighter;
  const show = bowActive() && f.bowReady && hunt.aimBlend > 0.6 && hunt.reload <= 0 && arrowsLeft() > 0 && g.player.state === "idle";
  if (!show) { bow.setNock(null); nocked.visible = false; return; }
  // Jänne seuraa oikean käden nyrkkiä (asento vetää kättä jännityksen mukana); nuolen perä jänteellä,
  // kärki kahvan editse.
  f.root.updateMatrixWorld(true);
  const fist = f.fistWorld("R", v1);
  bow.setNock(fist ? bow.group.worldToLocal(fist) : v1.set(0, -0.09 - 0.55 * hunt.draw, 0));
  const nock = bow.nockWorld(v2);
  const grip = bow.group.getWorldPosition(v3);
  const dir = grip.sub(nock).normalize();
  nocked.position.copy(nock);
  nocked.quaternion.setFromUnitVectors(Z, dir);
  nocked.visible = true;
}

function updateInput(dt: number) {
  const p = g.player;
  const active = bowActive() && p.state === "idle";
  const drawHeld = active && strikeHeld.slash;
  hunt.reload = Math.max(0, hunt.reload - dt);
  if (!strikeHeld.slash) hunt.spent = false;
  if (active && drawHeld && !prevDrawHeld && !hunt.drawing && arrowsLeft() <= 0) showMsg(t("hunt.quiverEmpty"), t("hunt.quiverEmptySub"), 1.6);
  // Jännitys alkaa painalluksesta, tai heti kun uusi nuoli on jänteellä, jos nappi pidettiin latauksen yli.
  if (active && drawHeld && !hunt.drawing && !hunt.spent && hunt.reload <= 0 && arrowsLeft() > 0) {
    hunt.drawing = true;
    bowTension.begin(p);
    sfx.bowDraw(p);
  }
  prevDrawHeld = drawHeld;
  if (hunt.drawing) {
    if (!active) cancelDraw();
    else if (drawHeld) {
      // Jännitys kuluttaa kestävyyttä (12 täyteen, 1/s täytenä). Voimien loppuessa jänne lepää ja nuoli jää
      // jänteelle; asento laskee pehmeästi viimeisestä jännityksestä.
      if (bowTension.hold(dt)) {
        sfx.stopBowDraw(p);
        hunt.drawing = false;
        hunt.spent = true;
        showMsg(t("hunt.drawSpent"), t("hunt.drawSpentSub"), 1.8);
        g.events.push("pelaaja:jousi:voimat-loppu");
        if (g.events.length > 30) g.events.shift();
      } else hunt.draw = bowTension.level;
    } else {
      bowTension.end();
      sfx.stopBowDraw(p);
      hunt.drawing = false;
      if (hunt.draw >= ARCHERY.minDraw) shoot();
      hunt.draw = 0;
    }
  }
  if (!hunt.drawing) hunt.draw = Math.max(0, hunt.draw - dt * 4);
  // Tähdätään aina: jännitys vie myös tähtäykseen (omistajan päätös 2026-11-21).
  const aiming = active && (inputs.blockHeld || hunt.drawing);
  if (hunt.aiming && !aiming) endAim();
  hunt.aiming = aiming;
  hunt.aimBlend += ((aiming ? 1 : 0) - hunt.aimBlend) * (1 - Math.exp(-12 * dt));
}

function stickArrow(f: FlyingArrow, hit: { x: number; y: number; z: number }, preyGame: Game | null, boar: { id: string; root: THREE.Object3D } | null = null) {
  // Kärki uppoaa osumakohtaan: varren keskipiste jää taakse.
  const dir = v3.set(f.v.x, f.v.y, f.v.z).normalize();
  placeArrow(f.mesh, { x: hit.x + dir.x * ARCHERY.stickDepth, y: hit.y + dir.y * ARCHERY.stickDepth, z: hit.z + dir.z * ARCHERY.stickDepth }, f.v);
  const id = `arrow-${++arrowSeq}`;
  if (boar) {
    boar.root.updateMatrixWorld(true);
    boar.root.attach(f.mesh);
    stuck.push({ id, mesh: f.mesh, pickable: false, preyId: boar.id });
    return;
  }
  if (preyGame) {
    // Nuoli jää eläimeen: se kulkee ruhon mukana ja palaa viiniin, kun saalis poimitaan. Kiinnitys nuolen
    // linjaa lähimpään selkärangan luuhun, jolloin nuoli seuraa kuolinleikkeessä kyljelleen kaatuvaa vartaloa.
    // Osumapallo on noin kaksi kertaa vartalon levyinen, joten osunut nuoli voi kulkea vartalon ohi: nuoli
    // siirretään (suunta ennallaan) niin, että kärki on luun kohdalla vartalon sisällä. Vain ulkonäkö; osuma
    // ratkesi jo pallosta. Jos GLB ei ole vielä latautunut, kiinnitys juureen tavallisella uppoumalla.
    const v = preyGame.view;
    v.root.updateMatrixWorld(true);
    let host: THREE.Object3D = v.root, best = Infinity;
    const tip = new THREE.Vector3(hit.x, hit.y, hit.z).addScaledVector(dir, ARCHERY.stickDepth);
    for (const b of v.bones) {
      const rel = b.getWorldPosition(v2).sub(v1.set(hit.x, hit.y, hit.z));
      const along = THREE.MathUtils.clamp(rel.dot(dir), 0, PREY_MAX_DEPTH);
      const d = rel.addScaledVector(dir, -along).lengthSq();
      if (d < best) { best = d; host = b; tip.copy(b.getWorldPosition(v2)).addScaledVector(dir, 0.03); }
    }
    placeArrow(f.mesh, tip, f.v);
    host.attach(f.mesh);
    stuck.push({ id, mesh: f.mesh, pickable: false, preyId: preyGame.prey.id });
    return;
  }
  const reach = hit.y - groundHeight(hit.x, hit.z) <= ARCHERY.pickupReach;
  stuck.push({ id, mesh: f.mesh, pickable: reach });
}

function stickCombatArrow(f: FlyingArrow, hit: ActorArrowHit) {
  const dir = v3.set(f.v.x, f.v.y, f.v.z).normalize();
  const depth = hit.kind === "shield" ? 0.035 : 0.07;
  const tip = { x: hit.x + dir.x * depth, y: hit.y + dir.y * depth, z: hit.z + dir.z * depth };
  placeArrow(f.mesh, tip, f.v);
  hit.host.attach(f.mesh);
  stuck.push({ id: `arrow-${++arrowSeq}`, mesh: f.mesh, pickable: false, actor: hit.actor, hitKind: hit.kind });
}

function isInScene(obj: THREE.Object3D) {
  let node: THREE.Object3D | null = obj;
  while (node && node !== scene) node = node.parent;
  return node === scene;
}

function settleArrow(f: FlyingArrow, hit: ProjectileContact) {
  if (hit.kind === "actor") {
    stickCombatArrow(f, hit.hit);
    resolveActorArrow(f.shooter, hit.hit, f.draw, f.v, f.damageDealt);
    return;
  }
  const boar = hit.kind === "body" && isBoarBody(hit.id) ? boarRoot(hit.id!) : null;
  // Hirvi: nuoli kiinnittyy osumaa lähimpään luuhun, jolloin se seuraa ravia ja kaatumista.
  const moose = hit.kind === "body" && isMooseBody(hit.id) ? mooseArrowHost(hit.id!, hit) : null;
  const bear = hit.kind === "body" && isBearBody(hit.id) ? bearRoot() : null;
  const viper = hit.kind === "body" && isViperBody(hit.id) ? viperRoot() : null;
  const e = hit.kind === "body" && !boar && !moose && !bear && !viper ? game.find((x) => x.prey.id === hit.id) ?? null : null;
  stickArrow(f, hit, e, boar ?? bear ?? viper ?? (moose ? { id: moose.id, root: moose.host } : null));
  sfx.arrowImpact(hit.kind === "static" ? hit.surface ?? "wood" : hit.kind);
  if (moose) {
    // Hirvi kaatuu arvotulla 3–5 osumalla ruhoon tai päähän (moose.ts); jalat eivät ole osuma-aluetta.
    const result = mooseArrowHit(hit.id!, hit, f.from);
    if (result === "dead") hunt.bag++;
    g.events.push(`pelaaja:nuoli:hirvi:${result}`);
  } else if (bear) {
    const result = bearArrowHit(f.draw, hit);
    g.events.push(`pelaaja:nuoli:karhu:${result}`);
  } else if (viper) {
    g.events.push(`pelaaja:nuoli:kyy:${viperArrowHit(hit)}`);
  } else if (boar) {
    const result = boarArrowHit(hit.id!, f.draw, hit, f.from);
    if (result === "dead") hunt.bag++;
    g.events.push(`pelaaja:nuoli:villisika:${result}`);
  } else if (e && e.prey.state !== "dead") {
    killPrey(e.prey);
    hunt.bag++;
    const name = t(SPECIES[e.prey.species].nameKey);
    showMsg(t("hunt.killed", { animal: name }), t("hunt.killedSub"), 2.6);
    g.events.push(`pelaaja:saalis:${e.prey.id}`);
  } else {
    // Ohi mennyt nuoli kuuluu: lähellä oleva riista säikähtää.
    if (wildlife) sounds.push({ kind: "sound", x: hit.x, z: hit.z, loudness: ARCHERY.impactLoudness });
    const side = f.shooter === g.player ? "pelaaja" : "vihollinen";
    g.events.push(`${side}:nuoli:${hit.kind}${hit.id ? `:${hit.id}` : ""}`);
  }
  if (g.events.length > 30) g.events.shift();
}

function updateArrows(dt: number) {
  if (dt <= 0 || flying.length === 0) return;
  let prey = wildlife ? preyBodies() : [];
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i];
    // Kärki saattoi jo jännittäessä työntyä lähellä olevaan puuhun tai vastustajaan.
    // Tarkista tämä ensimmäinen jana ennen kuin kärki jatkaa eteenpäin.
    let hit = f.nock ? traceProjectile(f.nock, f.p, f.shooter, prey) : null;
    f.nock = undefined;
    let remaining = dt;
    while (remaining > 1e-6 && !hit) {
      const h = Math.min(remaining, 1 / 120);
      remaining -= h;
      const next = stepArrow(f.p, f.v, h);
      hit = traceProjectile(f.p, next.p, f.shooter, prey);
      f.t += h;
      if (hit) {
        // Nuoli jää osumaan lennon senhetkisessä kulmassa, myös jyrkästi laskeutuessaan.
        f.v = { ...f.v, y: THREE.MathUtils.lerp(f.v.y, next.v.y, hit.t) };
        break;
      }
      f.p = next.p;
      f.v = next.v;
    }
    if (f.shooter === g.player && g.encounter.burnsArrow?.(f.from, hit?.kind === "actor" ? hit.hit : f.p)) {
      f.mesh.removeFromParent();
      flying.splice(i, 1);
      continue;
    }
    if (hit) {
      settleArrow(f, hit);
      if (hit.kind === "body") prey = preyBodies();
      flying.splice(i, 1);
      continue;
    }
    placeArrow(f.mesh, f.p, f.v);
    // Lentänyt pois kohtauksesta: nuoli on menetetty.
    if (f.t > ARCHERY.maxFlight || Math.abs(f.p.x) > 190 || Math.abs(f.p.z) > 190) {
      f.mesh.removeFromParent();
      flying.splice(i, 1);
    }
  }
}

function updateGame(dt: number) {
  const hero = g.player.pos;
  if (ARENA === "ambush") {
    for (const a of [g.player, ...g.allies, ...g.enemies]) {
      if (a.state === "release" || a.state === "stagger") sounds.push({ kind: "sound", x: a.pos.x, z: a.pos.z, loudness: 16 });
    }
  }
  const stimuli: Stimulus[] = [{ kind: "sight", x: hero.x, z: hero.z, sneaking: isPlayerSneaking() }, ...sounds];
  const heard = sounds.flatMap((s) => (s.kind === "sound" ? [{ x: s.x, z: s.z, loudness: s.loudness }] : []));
  updateBoars(dt, heard);
  if (ARENA === "ambush") updatePathViper(dt);
  else updateMoose(dt, heard);
  if (ROTKO_BEAR) updateBearScene(dt, heard);
  sounds = [];
  const env = {
    rng,
    move: (x: number, z: number, dx: number, dz: number, radius: number) => {
      const m = world.collision.moveDisc(x, z, dx, dz, radius, "slide");
      return clampToWalkable(layout, m.x, m.z, radius);
    },
  };
  for (let i = game.length - 1; i >= 0; i--) {
    const e = game[i], p = e.prey, v = e.view;
    if (ARENA === "ambush" && p.state === "flee") {
      p.timer = Infinity;
      updatePrey(p, dt, stimuli, { rng, move: (x, z, dx, dz, r) => escapeStep({ x, z }, dx, dz, r) });
      if (escaped(p)) {
        v.root.removeFromParent();
        game.splice(i, 1);
        continue;
      }
    } else updatePrey(p, dt, stimuli, env);
    const entered = p.state !== e.lastState;
    e.lastState = p.state;
    // Kaukana (sumussa) oleva eläin ei piirry eikä animoidu: säästää piirtokutsuja, varjoja ja luurankoja.
    v.root.visible = Math.hypot(p.x - hero.x, p.z - hero.z) < HARE_DRAW_RANGE;
    v.root.position.set(p.x, groundHeight(p.x, p.z), p.z);
    if (p.state !== "dead") {
      // Kääntyminen pehmeästi kohti liikesuuntaa; istuallaan tarkkaileva kääntyy hitaammin.
      const dy = Math.atan2(Math.sin(p.yaw - v.root.rotation.y), Math.cos(p.yaw - v.root.rotation.y));
      v.root.rotation.y += dy * (1 - Math.exp(-(p.state === "watch" ? 4 : 14) * dt));
    }
    if (entered && p.state === "graze") v.grazeClip = rng() < 0.7 ? "graze" : "idle";
    animateHare(v, p, dt);
  }
}

/** Leike jäniksen tilan mukaan. Leikkeet ovat hare.py:stä (30 fps, paikallaan). */
function animateHare(v: HareView, p: Prey, dt: number) {
  if (!v.mixer) return;
  switch (p.state) {
    case "dead":
      // Kuolinleike kaataa kyljelleen ja jää viimeiseen ruutuun.
      playHare(v, "death", 0.1, false);
      break;
    case "flee":
      // Pakolaukka: leikkeen askel 2,0 m / 0,30 s; tahti seuraa todellista vauhtia (myös esteeseen hidastuessa).
      playHare(v, "run", 0.12, true, Math.max(0.6, p.speed / RUN_CLIP_SPEED));
      break;
    case "alert":
      // Säikähdys: jähmettyy ja nousee korvat pystyyn (0,18 s ennen pakoa, joten vain leikkeen alku näkyy).
      playHare(v, "alert", 0.08, false, 1.6);
      break;
    case "watch":
      // Tarkkailu: nousee istumaan (alert, pidä viimeinen ruutu) ja jää kuulostelemaan (alert_loop).
      if (v.clip !== "alert" && v.clip !== "alert_loop") playHare(v, "alert", 0.3, false);
      else if (clipTime(v, "alert") >= (v.actions.get("alert")?.getClip().duration ?? 1.5) - 0.01) playHare(v, "alert_loop", 0.2);
      break;
    case "hop":
      // Rauhallinen loikka: leikkeen 1,6 m/s pelin vauhtiin (2,4 m/s → 1,5×). Este edessä: istahtaa.
      if (p.speed > 0.1) playHare(v, "hop", 0.15, true, Math.max(0.5, p.speed / HOP_CLIP_SPEED));
      else playHare(v, "idle", 0.3);
      break;
    case "graze":
      playHare(v, v.grazeClip, 0.35);
      break;
  }
  if (v.root.visible) v.mixer.update(dt);
}

export function resetArrows() {
  cancelDraw();
  hunt.reload = 0;
  prevDrawHeld = false;
  lastShot = null;
  for (const { mesh } of [...flying, ...stuck]) mesh.removeFromParent();
  flying.length = 0;
  stuck.length = 0;
  buriedBroken.clear();
}

/** Ohjaus ja asento päivittyvät ennen hahmojen animointia. */
export function updateHuntInput(dt: number) {
  updateInput(dt);
  // Täyttä pitkään pidettäessä kädet värisevät (vain asento); tähtäin vaeltaa jo syötteessä.
  g.player.fighter.setBowAim(bowActive() ? hunt.aimBlend : 0, -aim.pitch + bowTension.shake(), hunt.draw);
}

/** Osumat käyttävät juuri päivitettyä vartalon ja kilven asentoa. */
export function updateHunt(dt: number) {
  for (let i = stuck.length - 1; i >= 0; i--) {
    if (!isInScene(stuck[i].mesh)) {
      stuck[i].mesh.removeFromParent();
      stuck.splice(i, 1);
    }
  }
  updateArrows(dt);
  if (wildlife) {
    updateGame(dt);
    breakBuriedArrows();
  }
}

/** Piirtoa edeltävä päivitys (myös tauolla): jänne, jänteen nuoli ja HUD. */
export function updateHuntVisuals() {
  updateBowVisual();
  const hud = $("huntHud");
  hud.classList.toggle("hidden", !hunt.bowOut && hunt.bag === 0);
  if (hunt.bowOut || hunt.bag) $("huntArrows").textContent = t("hunt.arrows", { count: arrowsLeft() });
  $("huntBag").textContent = hunt.bag ? t("hunt.bag", { count: hunt.bag }) : "";
  const cross = $("crosshair");
  cross.classList.toggle("hidden", !(bowActive() && hunt.aimBlend > 0.5));
  // Tähtäin kapenee jännityksen mukana: täysi jännitys = tarkin (vain visuaalinen vihje).
  cross.style.setProperty("--spread", `${Math.round(16 - 11 * hunt.draw)}px`);
  cross.classList.toggle("full", hunt.draw >= 1);
}

/** Olan yli -kameran paino 0..1 (camera.ts). */
export function aimCameraBlend() { return bowActive() ? hunt.aimBlend : 0; }

/** Poimittavat nuolet ja saaliit katsekohdistukseen (sceneItems.ts). */
export function huntPickables(): Pickable[] {
  const out: Pickable[] = [];
  for (const s of stuck) {
    if (!s.pickable) continue;
    const pos = s.mesh.getWorldPosition(v1).addScaledVector(v2.set(0, 0, 1).applyQuaternion(s.mesh.quaternion), ARROW_LEN * 0.4);
    const gy = groundHeight(pos.x, pos.z);
    out.push({
      id: `hunt:${s.id}`, x: pos.x, y: Math.max(pos.y, gy + 0.3), z: pos.z, radius: 0.55,
      label: t("hunt.arrow"),
      arrow: true,
      room: () => tryAddItem(campaignStore().get().player.inventory, "arrow", 1) !== null,
      fullText: t("interact.inventoryFull"),
      take: () => {
        if (g.enemies.length || g.danger || !stuck.includes(s)) return false;
        // Neljännes poimituista nuolista hajoaa (archery.ts); ehjä palaa inventaarioon.
        if (arrowBreaks(Math.random())) {
          s.mesh.removeFromParent();
          stuck.splice(stuck.indexOf(s), 1);
          showMsg(t("hunt.arrowBroke"), "", ARROW_BROKE_MSG);
          g.events.push("pelaaja:nuoli:hajosi");
          return true;
        }
        let kept = false;
        const update = campaignStore().update((state) => {
          const inventory = tryAddItem(state.player.inventory, "arrow", 1);
          kept = !!inventory;
          return inventory ? { ...state, player: { ...state.player, inventory } } : state;
        });
        if (!update.ok) { showMsg(t("interact.saveFailed"), "", 1.6); return false; }
        if (!kept) return false;
        s.mesh.removeFromParent();
        stuck.splice(stuck.indexOf(s), 1);
        showMsg(t("hunt.arrows", { count: arrowsLeft() }), "", 1);
        return true;
      },
    });
  }
  for (const e of game) {
    if (e.prey.state !== "dead") continue;
    const def = SPECIES[e.prey.species];
    const item = ITEMS[def.meat.itemId];
    const fits = (n: number) => tryAddItem(campaignStore().get().player.inventory, def.meat.itemId, n) !== null;
    out.push({
      id: `hunt:${e.prey.id}`, x: e.prey.x, y: groundHeight(e.prey.x, e.prey.z) + 0.3, z: e.prey.z, radius: 0.6,
      label: t("hunt.carcass", { animal: t(def.nameKey) }),
      room: () => meatToTake(e.prey, fits) > 0,
      fullText: t("interact.inventoryFull"),
      take: () => {
        // Mahtuva määrä otetaan; loput jäävät ruhoon, jos inventaario täyttyy kesken.
        const count = meatToTake(e.prey, fits);
        if (count === 0) return false;
        const update = campaignStore().update((state) => {
          const inventory = tryAddItem(state.player.inventory, def.meat.itemId, count);
          if (!inventory) return state;
          const next = { ...state, player: { ...state.player, inventory } };
          return isCampaignVisit() && rewardedHares.size < 2 && !rewardedHares.has(e.prey) ? recordDeed(gainXp(next, 10), "hareHunted") : next;
        });
        if (!update.ok) { showMsg(t("interact.saveFailed"), "", 1.6); return false; }
        if (!update.changed) return false;
        rewardedHares.add(e.prey);
        e.prey.meat -= count;
        const arrows = salvagePreyArrows(e.prey.id);
        if (e.prey.meat <= 0) {
          e.view.root.removeFromParent();
          game.splice(game.indexOf(e), 1);
        }
        const name = count > 1 ? `${t(item.nameKey)} ×${count}` : t(item.nameKey);
        gutMessage(name, arrows);
        g.events.push(`pelaaja:otti:${e.prey.id}:${def.meat.itemId}`);
        return true;
      },
    });
  }
  // Villisian ruho: liha ja ruhoon jääneet nuolet.
  out.push(...boarPickables(salvagePreyArrows, gutMessage, () => {}));
  // Hirven ruho: liha ja ruhoon jääneet nuolet.
  out.push(...moosePickables(salvagePreyArrows, gutMessage));
  return out;
}

/** Savutestit: tila ja eläinten paikat konsolista (`__game.hunt()`). */
export function huntDebug() {
  return {
    lastShot, bowOut: hunt.bowOut, aiming: hunt.aiming, draw: +hunt.draw.toFixed(2), tremor: +bowTension.tremor.toFixed(2),
    spent: hunt.spent, stamina: +g.player.stamina.toFixed(1), exerting: g.player.exerting, arrows: arrowsLeft(), bag: hunt.bag,
    flying: flying.length, flight: flying.map(({ shooter, p, v, t }) => ({ side: shooter === g.player ? "player" : "enemy", p, v, t })),
    stuck: stuck.map((s) => ({
      id: s.id, pickable: s.pickable, prey: s.preyId ?? null,
      actor: s.actor ? (s.actor === g.player ? "player" : s.actor.name) : null,
      hit: s.hitKind ?? null, host: s.mesh.parent?.name,
      at: s.mesh.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)),
    })),
    prey: game.map((e) => ({ id: e.prey.id, state: e.prey.state, clip: e.view.clip, x: +e.prey.x.toFixed(1), z: +e.prey.z.toFixed(1) })),
    moose: mooseDebug(),
  };
}
