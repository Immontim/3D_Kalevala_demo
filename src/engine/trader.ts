// Väijytetty kulkukauppias: hän seisoo polun keskivaiheilla ja puolustautuu kävelysauvallaan kahta
// Pohjan soturia vastaan, kunnes sankari ehtii apuun. Hän on moottorin taistelija (g.ally), joten isku,
// torjunta, kestävyys ja kaatuminen noudattavat samoja sääntöjä kuin muilla. Soturien kaaduttua
// hänelle voi puhua (`world/traderDialogue.ts`).
import type { FighterLook } from "../fighter";
import * as THREE from "three";
import merchantUrl from "../../assets/kulkukauppias.glb?url";
import { ALLY_AI } from "../allyCombat";
import { isTraderSite } from "../ambushTerrain";
import { BLOCK_RAISE, angleBetween, exhausted, makeAttack, timeToImpact, turnToward } from "../combat";
import { t } from "../i18n";
import { addTalkable, removeTalkable, type Talkable } from "../interact";
import { groundHeight } from "../world";
import { makeActor, setState, type Actor } from "./actor";
import { bearing } from "./camera";
import { addAlly, isAlly } from "./allies";
import { nearestEnemy } from "./enemies";
import { foeOf } from "./foe";
import { showMsg } from "./hud";
import { moveActor, startAttack } from "./melee";
import { dressMerchant } from "./merchantLook";
import { rescueNoticed, rescuePathX, rescueSceneFor } from "./rescueScene";
import { DEG, g } from "./state";
import { world } from "./view";

/** Pelastetun kauppiaan puhetunniste. Rauhallisella polulla vastaan tuleva kauppias on `kulkukauppias`. */
const TRADER_NPC_ID = "pelastettu_kauppias";

let active = false;
let layout = rescueSceneFor(null);
let phase: "waiting" | "fighting" | "safe" = "waiting";
let waited = 0;
let post = new THREE.Vector3();
let talkable: Talkable | null = null;
let wakeWarriors: () => void = () => {};
/** Kentällä oleva kauppias; kaatuneena hän ei ole enää liittolainen (allies.ts). */
let trader: Actor | null = null;
const living = () => trader && isAlly(trader) ? trader : null;

/** Kauppiaan päätökset taistelussa. */
let mind = { seen: new Map<Actor, number>(), blockAt: -1, thrustAt: 0 };

export function setTraderWarriorWake(wake: () => void) { wakeWarriors = wake; }

/** Palauttaa true, jos paikalla on väijytetty kauppias. */
export function configureTrader(site: string | null): boolean {
  active = isTraderSite(site);
  if (active) layout = rescueSceneFor(site);
  return active;
}

/** Kauppias on hengissä ja voi kiittää sankaria. */
export function traderCanThank() { return active && living() !== null; }

const traderLook = (): FighterLook => ({
  character: "kulkukauppias", loadout: "spear",
  traveller: { url: merchantUrl, dress: (root) => dressMerchant(root, layout.seed, "char_kulkukauppias_kontti") },
});
export const traderCast = (): FighterLook[] => active ? [traderLook()] : [];

/** Kutsutaan väijytyksen alussa, myös uusintayrityksessä (edellinen on jo poistettu, ks. clearEnemies). */
export function spawnTrader() {
  if (talkable) removeTalkable(TRADER_NPC_ID);
  talkable = null;
  trader = null;
  if (!active) return;
  phase = "waiting";
  waited = 0;
  mind = { seen: new Map(), blockAt: -1, thrustAt: 0 };
  const at = world.collision.depenetrateDisc(rescuePathX(layout, layout.meetZ), layout.meetZ, 0.45);
  post = new THREE.Vector3(at.x, groundHeight(at.x, at.z), at.z);
  const actor = makeActor(traderLook(), post, 0, 0xd9c08a);
  actor.name = t("merchant.name");
  actor.yaw = Math.PI; // kasvot polun etupäähän, josta soturit tulevat
  actor.fighter.setEquipmentCarry(true, false, false);
  trader = actor;
  addAlly(actor, { tag: "kauppias", update: updateTrader });
  for (const enemy of g.enemies) if (enemy.ai) enemy.ai.allyTarget = actor;
}

/** Kohtauksen kulku: herätys, kun sankari näkyy, ja puhuttelu, kun soturit ovat kaatuneet. */
export function updateTraderScene(dt: number) {
  const trader = living();
  if (!active || !trader || dt <= 0) return;
  if (phase === "waiting") {
    waited += dt;
    if (rescueNoticed(layout, trader.pos, waited)) {
      phase = "fighting";
      mind.thrustAt = g.gameTime + ALLY_AI.thrustMin;
      trader.fighter.setEquipmentCarry(true, true, false);
      wakeWarriors();
      showMsg(t("trader.helpTitle"), t("trader.helpSub"), 3);
    }
  }
  if (phase !== "safe" && g.enemies.length === 0) {
    phase = "safe";
    trader.fighter.setEquipmentCarry(true, false, false);
    talkable = { id: TRADER_NPC_ID, name: trader.name, x: trader.pos.x, z: trader.pos.z };
    addTalkable(talkable);
  }
  // Kauppias on tavallinen vartalo, joten sankari voi työntää häntä hieman.
  if (talkable) Object.assign(talkable, { x: trader.pos.x, z: trader.pos.z });
}

function attendPlayer(a: Actor, dt: number) {
  if (a.wound || a.fighter.tendingWound) return;
  a.yaw = turnToward(a.yaw, bearing(a.pos, g.player.pos), a.stats.turnSpeed * DEG * 0.7 * dt);
}

/** Peli pysähtyy keskustelun ajaksi, mutta kauppias kääntyy silti puhujaan. */
export function updateTraderDialogue(dt: number) {
  const trader = living();
  if (trader && phase === "safe") attendPlayer(trader, dt);
}

/** Lähin soturi, joka on juuri lyömässä kauppiasta. */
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

/** Kauppiaan tekoäly: kasvot lyöjään, sauva poikittain iskun tielle ja pisto, kun kukaan ei ole lyömässä. */
export function updateTrader(a: Actor, dt: number) {
  if (dt <= 0) return;
  a.moveSpeed = 0;
  if (phase === "safe" || a.state === "dead") { attendPlayer(a, dt); return; }
  if (phase === "waiting") return;
  const threat = incoming(a), target = threat ?? nearestEnemy(a.pos);
  if (!target) return;
  const busy = a.state === "windup" || a.state === "release" || a.state === "recovery" || a.state === "stagger";
  if (a.state !== "rooted") a.yaw = turnToward(a.yaw, bearing(a.pos, target.pos), a.stats.turnSpeed * DEG * (busy ? 0.35 : 1) * dt);

  if (a.state === "block") {
    if ((!threat && a.stateTime > 0.3) || exhausted(a.stamina)) {
      setState(a, "idle");
      if (Math.random() < ALLY_AI.counterChance) mind.thrustAt = Math.min(mind.thrustAt, g.gameTime);
    }
    return;
  }
  if (a.state !== "idle") { mind.blockAt = -1; return; }

  // Jokaista häneen kohdistuvaa iskua harkitaan kerran; osa pääsee läpi, koska hän myöhästyy.
  for (const e of g.enemies) {
    if (foeOf(e) !== a || e.state !== "windup" || mind.seen.get(e) === e.attackId) continue;
    if (e.pos.distanceTo(a.pos) > e.attack.range + 1.2) continue;
    mind.seen.set(e, e.attackId);
    if (Math.random() >= ALLY_AI.blockChance) continue;
    // Hidas reaktio myöhästyy nopeasta iskusta: sauva ei ehdi iskun tielle, ja isku osuu.
    const delay = ALLY_AI.reactMin + Math.random() * ALLY_AI.reactRandom;
    if (delay > timeToImpact(e.stateTime, e.timing) - BLOCK_RAISE.spear - 0.03) continue;
    const at = g.gameTime + delay;
    mind.blockAt = mind.blockAt < 0 ? at : Math.min(mind.blockAt, at);
  }
  if (mind.blockAt >= 0 && g.gameTime >= mind.blockAt) {
    mind.blockAt = -1;
    if (threat && !exhausted(a.stamina)) {
      setState(a, "block");
      a.stance = "overhead"; // sauva on aina poikittain: kilven tavoin se torjuu kaikki suunnat
      a.blockStart = -99; // ei täydellisiä torjuntoja
      return;
    }
  }

  const away = a.pos.clone().sub(target.pos).setY(0);
  const distance = away.length();
  const thrust = makeAttack(a.weapon, "thrust", "light");
  if (!threat && mind.blockAt < 0 && g.gameTime >= mind.thrustAt && a.stamina > ALLY_AI.reserve
    && distance < thrust.range && distance > thrust.minRange + 0.1
    && Math.abs(angleBetween(a.yaw, bearing(a.pos, target.pos))) < 0.3) {
    startAttack(a, "thrust");
    mind.thrustAt = g.gameTime + ALLY_AI.thrustMin + Math.random() * ALLY_AI.thrustRandom;
    return;
  }
  // Liian lähelle tulevaa väistetään askel taaksepäin, mutta omaa paikkaa ei jätetä.
  if (distance < ALLY_AI.tooClose && a.pos.distanceTo(post) < ALLY_AI.tether) moveActor(a, away.normalize(), a.stats.moveSpeed * 0.6, dt);
}

export function traderDebug() {
  const trader = living();
  return active ? {
    phase, alive: trader !== null,
    ...(trader && { hp: trader.hp, stamina: trader.stamina, state: trader.state, x: trader.pos.x, z: trader.pos.z, yaw: trader.yaw }),
    foes: g.enemies.map((e) => (foeOf(e) === trader ? "kauppias" : "sankari")),
    layout: { meetZ: layout.meetZ, warriorZ: layout.warriorZ, noticeRange: layout.noticeRange },
  } : null;
}
