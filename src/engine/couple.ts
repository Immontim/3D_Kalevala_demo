// Matkalaispari väijytyksessä: nuori mies ja nainen seisovat polun keskivaiheilla, Pohjan soturit
// tulevat polun toisesta päästä ja sankari toisesta. Puolessa kohtaamisista mies jää tikari kädessä
// torjumaan sotureita; muissa pari pakenee yhdessä, ja mies kääntyy taistelemaan, jos soturit saavat heidät
// kiinni (`coupleCombat.ts`). Miehen taistellessa nainen vetäytyy peloissaan kauas hänen taakseen. Kumpikin on moottorin taistelija
// ja liittolainen (allies.ts), joten Pohjan soturit ja jousimies voivat kaataa heidät. Soturien kaaduttua
// elossa olevalle voi puhua (`world/coupleDialogue.ts`).
import type { FighterLook } from "../fighter";
import * as THREE from "three";
import manUrl from "../../assets/matkamies.glb?url";
import womanUrl from "../../assets/matkanainen.glb?url";
import travellers from "../../assets/matkavaki.json";
import { ALLY_AI } from "../allyCombat";
import { isCoupleSite } from "../ambushTerrain";
import { BLOCK_RAISE, STYLES, angleBetween, exhausted, timeToImpact, turnToward, type StrikeStyle } from "../combat";
import { COUPLE_AI, coupleVariant, type CoupleVariant } from "../coupleCombat";
import { t } from "../i18n";
import { addTalkable, removeTalkable, type Talkable } from "../interact";
import { rngStream } from "../map/placement";
import { groundHeight } from "../world";
import { makeActor, setState, type Actor } from "./actor";
import { addAlly, isAlly } from "./allies";
import { woundArrowCount } from "./hunt";
import { bearing } from "./camera";
import { nearestEnemy } from "./enemies";
import { foeOf, turnFoe } from "./foe";
import { showMsg } from "./hud";
import { moveActor, startAttack } from "./melee";
import { rescueNoticed, rescuePathX, rescueSceneFor } from "./rescueScene";
import { DEG, g } from "./state";
import { world } from "./view";

type PersonId = "matkamies" | "matkanainen";
interface PersonModel {
  kavelynopeus: number;
  vaihtoehdot: Record<string, string[]>;
  piilossa_oletuksena: string[];
  oletusvarit: Record<string, string>;
  asut: { varit: Record<string, string>; nauha: number; osat: Record<string, string | null> }[];
}
const MODELS = travellers.hahmot as unknown as Record<PersonId, PersonModel>;

/** Miehen ja naisen sivuetäisyys polun keskiviivasta (m): soturit mahtuvat kulkemaan välistä. */
const SIDE_OFFSET = 1.1;
/** Puhetunnisteet: nainen, leskeksi jäänyt nainen ja mies. */
const WOMAN_NPC_ID = "matkanainen";
const WIDOW_NPC_ID = "matkanainen_yksin";
const MAN_NPC_ID = "matkamies";

type Phase = "waiting" | "fighting" | "safe";

interface Mind {
  /** Iskut, jotka on jo harkittu torjuttaviksi (vastustaja → iskun tunniste). */
  seen: Map<Actor, number>;
  blockAt: number;
  blockStance: StrikeStyle;
  strikeAt: number;
  /** Pakeneva mies on jäänyt kiinni ja taistelee. */
  standing: boolean;
  /** Nainen on matkalla paikkaansa miehen taakse. */
  retreating: boolean;
}

let active = false;
let layout = rescueSceneFor(null);
let variant: CoupleVariant = "flee";
let phase: Phase = "waiting";
let waited = 0;
let man: Actor | null = null;
let woman: Actor | null = null;
let post = new THREE.Vector3();
const speakers = new Map<Actor, Talkable>();
let mind: Mind = freshMind();
let wakeWarriors: () => void = () => {};

function freshMind(): Mind {
  return { seen: new Map(), blockAt: -1, blockStance: "slash", strikeAt: 0, standing: false, retreating: true };
}

const living = (a: Actor | null) => a && isAlly(a) ? a : null;
/** Mies on elossa ja pitää sotureita tikarilla. */
const manFights = () => living(man) !== null && (variant === "defend" || mind.standing);

export function coupleActive() {
  return active;
}

/** Joku parista on elossa ja voi kiittää sankaria. */
export function coupleCanThank() {
  return coupleSurvivors() > 0;
}

export function coupleSurvivors() {
  if (!active) return 0;
  return Number(living(woman) !== null) + Number(living(man) !== null);
}

/** Kiittääkö nainen (muuten mies). */
export function coupleWomanAlive() {
  return living(woman) !== null;
}

/** Väijytys kertoo, miten soturit herätetään, kun pari huomaa sankarin. */
export function setCoupleWarriorWake(wake: () => void) {
  wakeWarriors = wake;
}

/** Palauttaa true, jos paikalla on matkalaispari. Versio (puolustus tai pako) tulee paikan siemenestä. */
export function configureCouple(site: string | null): boolean {
  active = isCoupleSite(site);
  if (!active) return false;
  layout = rescueSceneFor(site);
  variant = coupleVariant(rngStream(layout.seed, "couple-variant")());
  return true;
}

const pathX = (z: number) => rescuePathX(layout, z);

function personLook(id: PersonId): FighterLook {
  const random = rngStream(layout.seed, `couple-${id}`);
  return {
    character: id, loadout: "sword", ...(id === "matkamies" ? { dagger: true } : { unarmed: true }),
    traveller: { url: id === "matkamies" ? manUrl : womanUrl, dress: (root) => dress(root, id, random) },
  };
}
export const coupleCast = (): FighterLook[] => active ? [personLook("matkamies"), personLook("matkanainen")] : [];

/** Pukee hahmon siemenestä arvotulla asulla (samat säännöt kuin `TRAVELLERS_INTEGRATION.md`:ssä). */
function dress(root: THREE.Object3D, id: PersonId, random: () => number): { dispose(): void } {
  const model = MODELS[id];
  const outfit = model.asut[Math.floor(random() * model.asut.length)];
  const part = (name: string) => `char_${id}_${name}`;
  const show = (name: string, value: boolean) => {
    const node = root.getObjectByName(name);
    if (node) node.visible = value;
  };
  for (const name of model.piilossa_oletuksena) show(name, false);
  for (const [group, choice] of Object.entries(outfit.osat)) {
    const variants = model.vaihtoehdot[group];
    if (variants) {
      // Ryhmä (tukka, parta): valittu kirjain näkyviin, muut piiloon; null piilottaa kaikki.
      for (const name of variants) show(name, choice !== null && name === part(`${group}_${choice}`));
    } else if (choice === null) show(part(group), false);
  }
  // Naisen kori kiinnitetään käteen; ilman siirtoa se jäisi jalkoihin. Miehen kävelysauvan Fighter jättää pois,
  // koska mies taistelee tikarilla.
  if (id === "matkanainen") {
    const item = root.getObjectByName("kasikori");
    const mount = root.getObjectByName("mount_kasikori");
    if (item && mount) {
      mount.add(item);
      item.position.set(0, 0, 0);
      item.quaternion.identity();
      item.visible = true;
    } else if (item) item.visible = false;
  }

  const colors: Record<string, string> = { ...model.oletusvarit, ...outfit.varit };
  const materials = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  root.traverse((object) => {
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
  return {
    dispose() {
      for (const material of materials.values()) {
        if (material.name === "T_Nauha") {
          material.map?.dispose();
          material.normalMap?.dispose();
        }
        material.dispose();
      }
    },
  };
}

function spawnPerson(id: PersonId, side: number): Actor {
  const z = layout.meetZ;
  const at = world.collision.depenetrateDisc(pathX(z) + side, z, 0.4);
  const actor = makeActor(personLook(id), new THREE.Vector3(at.x, groundHeight(at.x, at.z), at.z), 0, 0xd9c08a);
  actor.name = t(id === "matkamies" ? "couple.manName" : "couple.womanName");
  actor.yaw = Math.PI; // kasvot sotureihin päin (−z)
  actor.fighter.setEquipmentCarry(false, false, false);
  addAlly(actor, id === "matkamies" ? { tag: "mies", update: updateMan, holdsFoes: true } : {
    tag: "nainen", update: updateWoman,
    // Taistelevan miehen kimppuun käydään ensin; nainen houkuttaa vain, jos hän on selvästi lähempänä.
    targetWeight: () => manFights() ? COUPLE_AI.womanTargetWeight : 1,
  });
  return actor;
}

/** Kutsutaan väijytyksen alussa, myös uusintayrityksessä (edelliset on jo poistettu, ks. clearEnemies). */
export function startCouple() {
  for (const talk of speakers.values()) removeTalkable(talk.id);
  speakers.clear();
  man = woman = null;
  if (!active) return;
  phase = "waiting";
  waited = 0;
  mind = freshMind();
  man = spawnPerson("matkamies", -SIDE_OFFSET);
  woman = spawnPerson("matkanainen", SIDE_OFFSET);
  post = man.pos.clone();
}

function center() {
  const people = [living(man), living(woman)].filter((a): a is Actor => a !== null);
  if (people.length === 0) return { x: post.x, z: post.z };
  let x = 0, z = 0;
  for (const a of people) { x += a.pos.x; z += a.pos.z; }
  return { x: x / people.length, z: z / people.length };
}

/** Kohtauksen kulku: herätys, puolustajan miekka esiin ja puhuttelu, kun soturit ovat kaatuneet. */
export function updateCouple(dt: number) {
  if (!active || dt <= 0 || (!man && !woman)) return;
  if (phase === "waiting") {
    waited += dt;
    if (rescueNoticed(layout, center(), waited)) {
      phase = "fighting";
      mind.strikeAt = g.gameTime + COUPLE_AI.strikeMin;
      // Puolustaja vetää tikarin heti; pakeneva vasta kiinni jäädessään.
      if (variant === "defend") living(man)?.fighter.setEquipmentCarry(true, false, false);
      wakeWarriors();
      showMsg(t("couple.helpTitle"), t(variant === "defend" ? "couple.helpSubDefend" : "couple.helpSub"), 3);
    }
  }
  if (phase !== "safe" && g.enemies.length === 0) {
    phase = "safe";
    living(man)?.fighter.setEquipmentCarry(false, false, false);
  }
  if (phase !== "safe") return;
  // Miehen tavallinen puhe olettaa naisen kuolleeksi. Parin eläessä hänelle puhutaan vain hoidosta.
  for (const a of [woman, man]) {
    if (!a) continue;
    const id = a === woman ? (living(man) ? WOMAN_NPC_ID : WIDOW_NPC_ID) : MAN_NPC_ID;
    const canTalk = living(a) && (a === woman || !living(woman) || a.wound || woundArrowCount(a));
    const old = speakers.get(a);
    if (old && (!canTalk || id !== old.id)) {
      removeTalkable(old.id);
      speakers.delete(a);
    }
    if (!canTalk) continue;
    const talk = speakers.get(a) ?? { id, name: a.name, x: a.pos.x, z: a.pos.z };
    if (!speakers.has(a)) { speakers.set(a, talk); addTalkable(talk); }
    talk.x = a.pos.x;
    talk.z = a.pos.z;
  }
}

function attendPlayer(a: Actor, dt: number) {
  if (a.wound || a.fighter.tendingWound) return;
  a.yaw = turnToward(a.yaw, bearing(a.pos, g.player.pos), a.stats.turnSpeed * DEG * 0.7 * dt);
}

/** Peli pysähtyy keskustelun ajaksi, mutta elossa olevat kääntyvät silti sankariin. */
export function updateCoupleDialogue(dt: number) {
  if (!active || phase !== "safe") return;
  for (const a of [living(man), living(woman)]) if (a) attendPlayer(a, dt);
}

/** Pakoaskel sankaria kohti; pysähtyy hänen eteensä. Palauttaa true, jos liikkui. */
function fleeTowardHero(a: Actor, dt: number): boolean {
  const to = g.player.pos.clone().sub(a.pos).setY(0);
  if (g.player.state === "dead" || to.length() <= COUPLE_AI.stopNearHero) return false;
  moveActor(a, to.normalize(), COUPLE_AI.fleeSpeed, dt);
  a.yaw = turnToward(a.yaw, Math.atan2(to.x, to.z), a.stats.turnSpeed * DEG * dt);
  return true;
}

/** Kasvot lähintä soturia kohti. */
function faceThreat(a: Actor, dt: number) {
  const e = nearestEnemy(a.pos);
  if (e) a.yaw = turnToward(a.yaw, bearing(a.pos, e.pos), a.stats.turnSpeed * DEG * dt);
}

/** Juoksee polkua pitkin sen kohtaan z; väliaskeleet pitävät hänet polulla mutkissa. */
function runAlongPath(a: Actor, z: number, dt: number) {
  const step = THREE.MathUtils.clamp(z - a.pos.z, -2.5, 2.5);
  const next = a.pos.z + step;
  const to = new THREE.Vector3(pathX(next) - a.pos.x, 0, step);
  if (to.lengthSq() < 0.01) return;
  a.yaw = turnToward(a.yaw, Math.atan2(to.x, to.z), a.stats.turnSpeed * DEG * dt);
  moveActor(a, to.normalize(), COUPLE_AI.fleeSpeed, dt);
}

/** Nainen vetäytyy miehen taakse, poispäin soturien tulosuunnasta. Palauttaa true, jos hän on vielä matkalla. */
function retreatBehindMan(a: Actor, dt: number): boolean {
  const z = man!.pos.z + COUPLE_AI.retreat;
  const off = Math.hypot(pathX(z) - a.pos.x, z - a.pos.z);
  if (off > COUPLE_AI.retreatSlack) mind.retreating = true;
  else if (off < 0.4) mind.retreating = false;
  if (!mind.retreating) return false;
  runAlongPath(a, z, dt);
  // Kulkualueen reuna tai este pysäytti: siihen jäädään odottamaan kasvot sotureihin.
  return a.moveSpeed > COUPLE_AI.fleeSpeed * 0.2;
}

/** Vaaran mentyä nainen palaa miehensä luo, elossa olevan tai kaatuneen, ellei sankari ole jo puhe-etäisyydellä. */
function returnToMan(a: Actor, dt: number): boolean {
  if (!man || a.state !== "idle" || a.pos.distanceTo(g.player.pos) < COUPLE_AI.stopNearHero) return false;
  const to = man.pos.clone().sub(a.pos).setY(0);
  if (to.length() <= COUPLE_AI.reunite) return false;
  a.yaw = turnToward(a.yaw, Math.atan2(to.x, to.z), a.stats.turnSpeed * DEG * dt);
  moveActor(a, to.normalize(), COUPLE_AI.fleeSpeed, dt);
  return a.moveSpeed > COUPLE_AI.fleeSpeed * 0.2;
}

/** Nainen ei taistele: hän vetäytyy taistelevan miehen taakse tai juoksee sankarin turviin. */
function updateWoman(a: Actor, dt: number) {
  a.moveSpeed = 0;
  if (a.state === "dead") return;
  if (phase === "safe") { if (!returnToMan(a, dt)) attendPlayer(a, dt); return; }
  if (phase === "waiting") { faceThreat(a, dt); return; }
  if (a.state !== "idle") return;
  const chased = g.enemies.some((e) => foeOf(e) === a && e.pos.distanceTo(a.pos) < COUPLE_AI.womanChased);
  const moving = manFights() && !chased ? retreatBehindMan(a, dt) : fleeTowardHero(a, dt);
  if (!moving) faceThreat(a, dt);
}

/** Lähin soturi, joka on juuri lyömässä miestä. */
function incoming(a: Actor): Actor | null {
  let best: Actor | null = null, soonest = Infinity;
  for (const e of g.enemies) {
    if (foeOf(e) !== a || (e.state !== "windup" && e.state !== "release")) continue;
    if (e.pos.distanceTo(a.pos) > e.attack.range + 1.2) continue;
    const left = timeToImpact(e.stateTime, e.timing);
    if (left < soonest) { best = e; soonest = left; }
  }
  return best;
}

/** Onko soturi saanut pakenevan parin kiinni. */
function caught(a: Actor): boolean {
  const her = living(woman);
  return g.enemies.some((e) => e.pos.distanceTo(a.pos) < COUPLE_AI.caught
    || (her !== null && foeOf(e) === her && e.pos.distanceTo(her.pos) < COUPLE_AI.caught));
}

/** Mies: puolustaa paikallaan tai pakenee, kunnes jää kiinni. Taistellessa hän torjuu tikarilla ja lyö väleissä. */
function updateMan(a: Actor, dt: number) {
  a.moveSpeed = 0;
  if (a.state === "dead") return;
  if (phase === "safe") { attendPlayer(a, dt); return; }
  if (phase === "waiting") { faceThreat(a, dt); return; }
  if (variant === "flee" && !mind.standing) {
    if (a.state === "idle" && caught(a)) {
      mind.standing = true;
      // Mies käy jahtaajien tielle, jotta nainen pääsee vetäytymään. Jousimies valitsee kohteensa itse.
      for (const e of g.enemies) if (foeOf(e) === woman && !e.ai?.bow?.active) turnFoe(e, a);
      a.fighter.setEquipmentCarry(true, false, false);
    } else {
      if (a.state === "idle" && !fleeTowardHero(a, dt)) faceThreat(a, dt);
      return;
    }
  }
  fight(a, dt);
}

function fight(a: Actor, dt: number) {
  const threat = incoming(a), target = threat ?? nearestEnemy(a.pos);
  if (!target) return;
  const busy = a.state === "windup" || a.state === "release" || a.state === "recovery" || a.state === "stagger";
  if (a.state !== "rooted") a.yaw = turnToward(a.yaw, bearing(a.pos, target.pos), a.stats.turnSpeed * DEG * (busy ? 0.35 : 1) * dt);

  if (a.state === "block") {
    if ((!threat && a.stateTime > 0.3) || exhausted(a.stamina)) setState(a, "idle");
    return;
  }
  if (a.state !== "idle") { mind.blockAt = -1; return; }

  // Jokaista iskua harkitaan kerran. Hidas reaktio myöhästyy nopeasta iskusta, ja suunnan voi arvata väärin.
  for (const e of g.enemies) {
    if (foeOf(e) !== a || e.state !== "windup" || mind.seen.get(e) === e.attackId) continue;
    if (e.pos.distanceTo(a.pos) > e.attack.range + 1.2) continue;
    mind.seen.set(e, e.attackId);
    if (Math.random() >= COUPLE_AI.blockChance) continue;
    const delay = ALLY_AI.reactMin + Math.random() * ALLY_AI.reactRandom;
    if (delay > timeToImpact(e.stateTime, e.timing) - BLOCK_RAISE.sword - 0.03) continue;
    const real: StrikeStyle = e.attack.kind === "bash" ? "slash" : e.attack.kind;
    const wrong = STYLES.filter((st) => st !== real);
    mind.blockStance = Math.random() < COUPLE_AI.readChance ? real : wrong[Math.floor(Math.random() * wrong.length)];
    const at = g.gameTime + delay;
    mind.blockAt = mind.blockAt < 0 ? at : Math.min(mind.blockAt, at);
  }
  if (mind.blockAt >= 0 && g.gameTime >= mind.blockAt) {
    mind.blockAt = -1;
    if (threat && !exhausted(a.stamina)) {
      setState(a, "block");
      a.stance = mind.blockStance;
      a.blockStart = -99; // ei täydellisiä torjuntoja
      return;
    }
  }

  const to = target.pos.clone().sub(a.pos).setY(0);
  const distance = to.length();
  const reach = a.attack.range > 0 ? Math.min(a.attack.range, 1.6) : 1.4;
  const facing = Math.abs(angleBetween(a.yaw, bearing(a.pos, target.pos))) < 0.35;
  // Kahden soturin puristuksessa oma isku jättäisi kyljen auki toiselle: silloin vain torjutaan.
  const pressed = g.enemies.filter((e) => foeOf(e) === a && e.pos.distanceTo(a.pos) < COUPLE_AI.pressedRange).length >= COUPLE_AI.pressedBy;
  if (!threat && !pressed && mind.blockAt < 0 && g.gameTime >= mind.strikeAt && a.stamina > COUPLE_AI.reserve && distance < reach && facing) {
    const style = STYLES[Math.floor(Math.random() * STYLES.length)];
    startAttack(a, style, Math.random() < COUPLE_AI.heavyShare ? "heavy" : "light");
    mind.strikeAt = g.gameTime + COUPLE_AI.strikeMin + Math.random() * COUPLE_AI.strikeRandom;
    return;
  }
  // Lyhyellä terällä on mentävä lähelle, mutta puolustaja ei jätä paikkaansa.
  const tethered = variant === "defend" && a.pos.distanceTo(post) > COUPLE_AI.tether;
  if (distance > reach - 0.2 && !tethered) moveActor(a, to.normalize(), a.stats.moveSpeed * 0.6, dt);
  else if (tethered) moveActor(a, post.clone().sub(a.pos).setY(0).normalize(), a.stats.moveSpeed * 0.6, dt);
  else if (distance < 0.9) moveActor(a, to.normalize().negate(), a.stats.moveSpeed * 0.5, dt);
}

export function coupleDebug() {
  if (!active) return null;
  const who = (a: Actor | null) => a && { alive: isAlly(a), hp: a.hp, state: a.state, x: a.pos.x, z: a.pos.z };
  return {
    phase, variant, standing: mind.standing, man: who(man), woman: who(woman), talk: speakers.values().next().value?.id ?? null,
    foes: g.enemies.map((e) => { const f = foeOf(e); return f === man ? "mies" : f === woman ? "nainen" : "sankari"; }),
    layout: { meetZ: layout.meetZ, warriorZ: layout.warriorZ, noticeRange: layout.noticeRange },
  };
}
