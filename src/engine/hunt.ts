// Metsästys 3D-kohtauksessa: jousi esiin ja pois, tähtäys ja jännitys, nuolten lento ja osumat,
// riistaeläimet (jänikset) sekä poimittavat nuolet ja saaliit. Puhdas laskenta on kansiossa src/hunt/.
import * as THREE from "three";
import { codeLabel } from "../bindings";
import { CONTROLS } from "../controls";
import { bowPose, type Pose } from "../fighter";
import {
  ARCHERY, BOW_TENSION, type ArrowTraceWorld, type Vec3, arrowBreaks, launchSpeed, launchVelocity,
  recoverArrows, stepArrow, traceSegment,
} from "../hunt/archery";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import hareUrl from "../../assets/animals/janis.glb?url";
import { loadGltf } from "../folk";
import { ARROW_LEN, buildArrow, buildBow, type BowModel } from "../hunt/models";
import { SPECIES, type Prey, type Stimulus, killPrey, meatToTake, spawnPrey, updatePrey } from "../hunt/prey";
import { pickHareSpots } from "../hunt/spawns";
import { boarArrowHit, boarBodies, boarPickables, boarRoot, initBoars, isBoarBody, updateBoars } from "./boars";
import { initMoose, isMooseBody, mooseArrowHit, mooseArrowHost, mooseBodies, mooseDebug, moosePickables, updateMoose } from "./moose";
import { ITEMS, addUpTo, hasBow, itemCount, tryAddItem, tryRemoveItem } from "../map/campaign";
import { t } from "../i18n";
import { clampToWalkable, sceneLayout, walkableDepth } from "../sceneLayout";
import { ARENA, SPAWN, WILDS_ZONES, groundHeight } from "../world";
import { $ } from "./dom";
import { heroAtPeace } from "./hero";
import { showMsg } from "./hud";
import { bindings, strikeHeld } from "./input";
import type { Pickable } from "./sceneItems";
import { DEG, aim, g, inputs, sfx } from "./state";
import { TensionHold } from "./tension";
import { campaignStore } from "./store";
import { camera, scene, world } from "./view";

/** Kohtaukset, joissa jousi on käytössä: erämaa (jänikset ja villisiat) ja harju (hirvet). */
export const HUNTING = ARENA === "wilds" || ARENA === "esker";

/** Jänikset eivät synny näin lähelle saapumispaikkaa (m): muuten ensimmäinen pakenisi heti. */
const HARE_AVOID_SPAWN = 22;
/** Vapaasti arvottavien jänisten alue ja vähimmäisetäisyys kohtauksen rajasta (m). */
const HARE_ANYWHERE = { x: 0, z: 0, rx: 85, rz: 85 };
const HARE_EDGE_MARGIN = 8;

/** Jäniksen piirtoetäisyys (m): kauempaa 0,5 m:n eläintä ei erota sumun läpi. */
const HARE_DRAW_RANGE = 75;

interface FlyingArrow { mesh: THREE.Mesh; p: Vec3; v: Vec3; t: number; draw: number; from: { x: number; z: number } }
interface StuckArrow { id: string; mesh: THREE.Mesh; pickable: boolean; preyId?: string }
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
const game: Game[] = [];
let nocked: THREE.Mesh | null = null;
let sounds: Stimulus[] = [];
let arrowSeq = 0;
let prevDrawHeld = false;
/** Jousen jännitys kestävyytenä, tärinänä ja mittarina (engine/tension.ts). */
const bowTension = new TensionHold(BOW_TENSION);
let lastShot: { from: Vec3; target: Vec3; speed: number } | null = null;
const layout = sceneLayout(ARENA);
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
  let count = 0;
  for (let i = stuck.length - 1; i >= 0; i--) {
    if (stuck[i].preyId !== preyId) continue;
    count++;
    stuck[i].mesh.removeFromParent();
    stuck.splice(i, 1);
  }
  if (count === 0) return { kept: 0, broken: 0 };
  const { intact, broken } = recoverArrows(count, Math.random);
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

/** Ruhon oton viesti: saalis ja talteen saadut nuolet, alarivillä hajonneet. */
function gutMessage(item: string, arrows: { kept: number; broken: number }) {
  const text = arrows.kept ? t("hunt.gutArrows", { item, count: arrows.kept }) : t("hunt.gutted", { item });
  const sub = arrows.broken === 1 ? t("hunt.arrowBroke")
    : arrows.broken > 1 ? t("hunt.arrowsBroke", { count: arrows.broken }) : "";
  showMsg(text, sub, sub ? 3 : 1.8);
}

export function initHunt() {
  if (!HUNTING) return;
  bow = buildBow();
  g.player.fighter.setBow(bow.group);
  nocked = buildArrow();
  nocked.visible = false;
  scene.add(nocked);
  hunt.bowOut = false;
  // Harjulla on vain hirvilauma (moose.ts).
  if (ARENA === "esker") { initMoose(); return; }
  // Jokainen käynti arpoo eläimet uusiin paikkoihin (tasapainon luvut: hunt/spawns.ts).
  const spots = pickHareSpots({
    rng: Math.random,
    bog: WILDS_ZONES.bog,
    burn: WILDS_ZONES.burn,
    anywhere: HARE_ANYWHERE,
    valid: (x, z) => {
      if (walkableDepth(layout, x, z) < HARE_EDGE_MARGIN) return false;
      const free = world.collision.depenetrateDisc(x, z, 0.4);
      return Math.hypot(free.x - x, free.z - z) < 0.05;
    },
    avoid: { x: SPAWN.x, z: SPAWN.z, radius: HARE_AVOID_SPAWN },
  });
  for (const [i, { x: x0, z: z0 }] of spots.entries()) {
    const free = world.collision.depenetrateDisc(x0, z0, 0.4);
    const p = spawnPrey(`hare-${i + 1}`, "hare", free.x, free.z, rng() * Math.PI * 2);
    const view = buildHareView();
    scene.add(view.root);
    game.push({ prey: p, view, lastState: p.state });
  }
  // Villisiat: 0–2 apajaa kohti (boars.ts).
  initBoars();
}

/** Sankari on luotu uudelleen (uusi yritys tai varustevaihto): jousi uudelle hahmolle. */
export function rebindHeroBow() {
  if (!bow) return;
  g.player.fighter.setBow(bow.group);
  g.player.fighter.setBowMode(hunt.bowOut);
  bowTension.end();
  hunt.drawing = false;
}

/**
 * Jousi kädessä ja käytettävissä: rauhallisessa kohtauksessa ilman vastustajia, myös villisian
 * hyökätessä (`g.danger`). Ihmisvihollinen pakottaa jousen pois.
 */
export function bowActive() {
  return HUNTING && hunt.bowOut && !!g.encounter.peaceful && g.enemies.length === 0 && g.player.state !== "dead";
}

/** Sankarin asento jousen kanssa (animate.ts), tai null. */
export function heroBowPose(): Pose | null {
  if (!bowActive()) return null;
  return bowPose(hunt.aimBlend, hunt.draw, -aim.pitch);
}

/** Tähtäyssuunta (kameran katse) maailmassa. */
export function aimDirection(out: THREE.Vector3) {
  const elev = -aim.pitch;
  return out.set(Math.sin(aim.yaw) * Math.cos(elev), Math.sin(elev), Math.cos(aim.yaw) * Math.cos(elev));
}

export function setBowOut(on: boolean, announce: boolean) {
  if (hunt.bowOut === on) return;
  hunt.bowOut = on;
  g.player.fighter.setBowMode(on);
  bowTension.end();
  hunt.drawing = false;
  hunt.draw = 0;
  if (!on) endAim();
  if (announce) {
    const key = bindings.bow.find((c) => c) ?? "";
    showMsg(on ? t("hunt.bowOut") : t("hunt.bowAway"), on ? t("hunt.bowOutSub", { key: key ? codeLabel(key) : "—" }) : "", on ? 3 : 1.2);
  }
}

function endAim() {
  hunt.aiming = false;
  // Tähtäyksen laajempi pystykulma palautetaan tavallisen katseen rajoihin.
  aim.pitch = Math.max(CONTROLS.pitchMin * DEG, Math.min(CONTROLS.pitchMax * DEG, aim.pitch));
}

function traceWorld(includeDead = true): ArrowTraceWorld {
  return {
    groundAt: groundHeight,
    staticHit: (a, b) => {
      const h = world.collision.firstProjectileHit(a.x, a.y, a.z, b.x, b.y, b.z);
      return h ? { t: h.t, id: h.collider.id } : null;
    },
    bodies: [...game.filter((e) => includeDead || e.prey.state !== "dead").map((e) => {
      const def = SPECIES[e.prey.species];
      const dead = e.prey.state === "dead";
      // Kuolinleike kaataa jäniksen kyljelleen oman +x:n puolelle: ruhon pallo siirtyy sinne, missä ruho on.
      const yaw = e.view.root.rotation.y, side = dead ? DEAD_HARE_SIDE : 0;
      const x = e.prey.x + Math.cos(yaw) * side, z = e.prey.z - Math.sin(yaw) * side;
      return { id: e.prey.id, x, y: groundHeight(x, z) + (dead ? 0.1 : def.hitHeight), z, radius: dead ? 0.18 : def.hitRadius };
    }), ...boarBodies(includeDead), ...mooseBodies(includeDead)],
  };
}

/** Kohta, johon tähtäin osoittaa: kameran säde lähimpään osumaan (enintään 200 m). */
function aimPoint(): Vec3 {
  const dir = camera.getWorldDirection(v1);
  // Säde alkaa sankarin kohdalta kameran katseella, jottei kameran vieressä oleva runko kaappaa sitä.
  const hero = v2.copy(g.player.pos).setY(g.player.pos.y + 1.5);
  const along = Math.max(0, v3.copy(hero).sub(camera.position).dot(dir));
  const from = { x: camera.position.x + dir.x * along, y: camera.position.y + dir.y * along, z: camera.position.z + dir.z * along };
  const to = { x: from.x + dir.x * 200, y: from.y + dir.y * 200, z: from.z + dir.z * 200 };
  const hit = traceSegment(from, to, traceWorld());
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

function shoot() {
  if (!spendArrow()) return;
  const from = nockedTip();
  const speed = launchSpeed(hunt.draw);
  const target = aimPoint();
  const v = launchVelocity(from, target, speed);
  lastShot = { from, target, speed };
  const mesh = buildArrow();
  placeArrow(mesh, from, v);
  scene.add(mesh);
  flying.push({ mesh, p: from, v, t: 0, draw: hunt.draw, from: { x: g.player.pos.x, z: g.player.pos.z } });
  sfx.bowRelease(hunt.draw);
  hunt.reload = ARCHERY.reloadTime;
  g.events.push(`pelaaja:jousi:laukaus:${hunt.draw.toFixed(2)}`);
  if (g.events.length > 30) g.events.shift();
}

/** Jänteellä olevan nuolen kärki (laukauksen lähtöpiste). */
function nockedTip(): Vec3 {
  if (bow && g.player.fighter.bowReady) {
    const nock = bow.nockWorld(v1);
    const grip = bow.group.getWorldPosition(v2);
    const dir = v3.copy(grip).sub(nock).normalize();
    return { x: grip.x + dir.x * 0.1, y: grip.y + dir.y * 0.1, z: grip.z + dir.z * 0.1 };
  }
  const d = aimDirection(v1);
  return { x: g.player.pos.x + d.x * 0.6, y: g.player.pos.y + 1.45, z: g.player.pos.z + d.z * 0.6 };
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
  if (!HUNTING) return;
  const p = g.player;
  // X: rauhassa jousi ja tyhjä käsi, villisian hyökätessä jousi ja ase (ase tulee esiin heroAtPeace-säännöllä).
  // Jousi esiin vain, jos se on inventaariossa (pois laittaminen onnistuu aina).
  if (inputs.bowQueued && (heroAtPeace() || g.danger) && p.state !== "dead"
    && (hunt.bowOut || hasBow(campaignStore().get()))) setBowOut(!hunt.bowOut, true);
  // Ihmisvihollinen: jousi selkään (miekka esiin hoituu heroAtPeace-säännöllä).
  if (hunt.bowOut && (g.enemies.length > 0 || !g.encounter.peaceful)) setBowOut(false, false);
  const active = bowActive() && p.state === "idle";
  const drawHeld = active && strikeHeld.slash;
  hunt.reload = Math.max(0, hunt.reload - dt);
  if (!drawHeld) hunt.spent = false;
  if (active && drawHeld && !prevDrawHeld && !hunt.drawing && arrowsLeft() <= 0) showMsg(t("hunt.quiverEmpty"), t("hunt.quiverEmptySub"), 1.6);
  // Jännitys alkaa painalluksesta, tai heti kun uusi nuoli on jänteellä, jos nappi pidettiin latauksen yli.
  if (active && drawHeld && !hunt.drawing && !hunt.spent && hunt.reload <= 0 && arrowsLeft() > 0) {
    hunt.drawing = true;
    bowTension.begin(p);
  }
  prevDrawHeld = drawHeld;
  if (hunt.drawing) {
    if (!active) { bowTension.end(); hunt.drawing = false; hunt.draw = 0; }
    else if (drawHeld) {
      // Jännitys kuluttaa kestävyyttä (12 täyteen, 1/s täytenä). Voimien loppuessa jänne lepää ja nuoli jää
      // jänteelle; asento laskee pehmeästi viimeisestä jännityksestä.
      if (bowTension.hold(dt)) {
        hunt.drawing = false;
        hunt.spent = true;
        showMsg(t("hunt.drawSpent"), t("hunt.drawSpentSub"), 1.8);
        g.events.push("pelaaja:jousi:voimat-loppu");
        if (g.events.length > 30) g.events.shift();
      } else hunt.draw = bowTension.level;
    } else {
      bowTension.end();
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

function updateArrows(dt: number) {
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i];
    let remaining = dt, done = false;
    while (remaining > 1e-6 && !done) {
      const h = Math.min(remaining, 1 / 120);
      remaining -= h;
      const next = stepArrow(f.p, f.v, h);
      const hit = traceSegment(f.p, next.p, traceWorld());
      f.t += h;
      if (hit) {
        done = true;
        const boar = hit.kind === "body" && isBoarBody(hit.id) ? boarRoot(hit.id!) : null;
        // Hirvi: nuoli kiinnittyy osumaa lähimpään luuhun, jolloin se seuraa ravia ja kaatumista.
        const moose = hit.kind === "body" && isMooseBody(hit.id) ? mooseArrowHost(hit.id!, hit) : null;
        const e = hit.kind === "body" && !boar && !moose ? game.find((x) => x.prey.id === hit.id) ?? null : null;
        stickArrow(f, hit, e, boar ?? (moose ? { id: moose.id, root: moose.host } : null));
        sfx.arrowImpact(hit.kind === "static");
        if (moose) {
          // Hirvi kaatuu arvotulla 3–5 osumalla ruhoon tai päähän (moose.ts); jalat eivät ole osuma-aluetta.
          const result = mooseArrowHit(hit.id!, hit, f.from);
          if (result === "dead") hunt.bag++;
          g.events.push(`pelaaja:nuoli:hirvi:${result}`);
        } else if (boar) {
          // Villisika ei kaadu yhdestä nuolesta: vahinko jännityksen mukaan (boar.ts).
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
          sounds.push({ kind: "sound", x: hit.x, z: hit.z, loudness: ARCHERY.impactLoudness });
          g.events.push(`pelaaja:nuoli:${hit.kind}${hit.id ? `:${hit.id}` : ""}`);
        }
        if (g.events.length > 30) g.events.shift();
        flying.splice(i, 1);
        break;
      }
      f.p = next.p;
      f.v = next.v;
    }
    if (done) continue;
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
  const stimuli: Stimulus[] = [{ kind: "sight", x: hero.x, z: hero.z }, ...sounds];
  const heard = sounds.flatMap((s) => (s.kind === "sound" ? [{ x: s.x, z: s.z, loudness: s.loudness }] : []));
  updateBoars(dt, heard, hunt.bowOut);
  updateMoose(dt, heard);
  sounds = [];
  const env = {
    rng,
    move: (x: number, z: number, dx: number, dz: number, radius: number) => {
      const m = world.collision.moveDisc(x, z, dx, dz, radius, "slide");
      return clampToWalkable(layout, m.x, m.z, radius);
    },
  };
  for (const e of game) {
    updatePrey(e.prey, dt, stimuli, env);
    const p = e.prey, v = e.view;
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

/** Kuoleman jälkeinen paluu kartalle (reaaliaikaa) ja sen toteuttava kutsu (loop.toStartMenu). */
const DEATH_RETURN_DELAY = 3.5;
let deathReturn: { at: number; go: () => void } | null = null;

/** Metsästyskohtauksessa kuolema palauttaa kartalle viiveellä. Palauttaa false muualla. */
export function huntDeathReturn(go: () => void): boolean {
  if (!HUNTING) return false;
  deathReturn = { at: g.realTime + DEATH_RETURN_DELAY, go };
  return true;
}
export function huntDeathPending() { return deathReturn !== null; }
/** Kenttä aloitetaan alusta (alkuvalikko): odottava paluu ei saa laueta uudessa yrityksessä. */
export function clearHuntDeath() { deathReturn = null; }

/** Kutsutaan joka ruudulla sankarin päivityksen jälkeen. */
export function updateHunt(dt: number) {
  if (!HUNTING) return;
  if (deathReturn && g.realTime >= deathReturn.at) {
    const go = deathReturn.go;
    deathReturn = null;
    go();
    return;
  }
  updateInput(dt);
  // Tähtäyksen kädet (Fighter.bowArms): jousikäsi linjalla, vetokäsi jänteellä.
  // Täyttä pitkään pidettäessä kädet värisevät (vain asento); hidas vaellus on jo tähtäyksessä (aim).
  g.player.fighter.setBowAim(bowActive() ? hunt.aimBlend : 0, -aim.pitch + bowTension.shake(), hunt.draw);
  updateArrows(dt);
  updateGame(dt);
}

/** Piirtoa edeltävä päivitys (myös tauolla): jänne, jänteen nuoli ja HUD. */
export function updateHuntVisuals() {
  if (!HUNTING) return;
  updateBowVisual();
  const hud = $("huntHud");
  hud.classList.toggle("hidden", !hunt.bowOut && hunt.bag === 0);
  $("huntArrows").textContent = t("hunt.arrows", { count: arrowsLeft() });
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
  if (!HUNTING) return [];
  const out: Pickable[] = [];
  for (const s of stuck) {
    if (!s.pickable) continue;
    const pos = s.mesh.getWorldPosition(v1).addScaledVector(v2.set(0, 0, 1).applyQuaternion(s.mesh.quaternion), ARROW_LEN * 0.4);
    const gy = groundHeight(pos.x, pos.z);
    out.push({
      id: `hunt:${s.id}`, x: pos.x, y: Math.max(pos.y, gy + 0.3), z: pos.z, radius: 0.55,
      label: t("hunt.arrow"),
      room: () => tryAddItem(campaignStore().get().player.inventory, "arrow", 1) !== null,
      fullText: t("interact.inventoryFull"),
      take: () => {
        // Neljännes poimituista nuolista hajoaa (archery.ts); ehjä palaa inventaarioon.
        if (arrowBreaks(Math.random())) {
          s.mesh.removeFromParent();
          stuck.splice(stuck.indexOf(s), 1);
          showMsg(t("hunt.arrowBroke"), "", ARROW_BROKE_MSG);
          g.events.push("pelaaja:nuoli:hajosi");
          return true;
        }
        const update = campaignStore().update((state) => {
          const inventory = tryAddItem(state.player.inventory, "arrow", 1);
          return inventory ? { ...state, player: { ...state.player, inventory } } : state;
        });
        if (!update.ok) { showMsg(t("interact.saveFailed"), "", 1.6); return false; }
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
          return inventory ? { ...state, player: { ...state.player, inventory } } : state;
        });
        if (!update.ok) { showMsg(t("interact.saveFailed"), "", 1.6); return false; }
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
    flying: flying.length, stuck: stuck.map((s) => ({ id: s.id, pickable: s.pickable, prey: s.preyId ?? null, at: s.mesh.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)) })),
    prey: game.map((e) => ({ id: e.prey.id, state: e.prey.state, clip: e.view.clip, x: +e.prey.x.toFixed(1), z: +e.prey.z.toFixed(1) })),
    moose: mooseDebug(),
  };
}
