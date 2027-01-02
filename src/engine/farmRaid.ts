// Nuoren urhon maatilan puolustus (säännöt `map/farmRaid.ts`): vainolaiset ovat pihassa, aitta palaa, ja vanha isäntä
// keihäineen sekä miekan saanut urho pitävät paikkansa. Kumpikin voi kaatua. Kun vihollisia on enää yksi, Pohjolan
// tietäjä Kouranen käy portilla: yksi tuli-isku, huuto ja paluu polulle. Häneen ei voi osua.
import * as THREE from "three";
import { ALLY_AI } from "../allyCombat";
import { BLOCK_RAISE, STYLES, angleBetween, exhausted, makeAttack, timeToImpact, turnToward, type StrikeStyle } from "../combat";
import type { FighterLook } from "../fighter";
import { withModifier } from "../stats";
import { t } from "../i18n";
import { addTalkable, removeTalkable, type Talkable } from "../interact";
import { FIRE_RUN, fireDone, fireFront, inFireRun, pickPit, planFireRun, runCoords, shieldFacesFire, type FireRun } from "../kouranenFire";
import { markDefenderFallen, markRaidFought, markRaidWon, raiderCount } from "../map/farmRaid";
import { FARM_RAID_SPOTS, groundHeight, yardState } from "../world";
import { makeActor, removeActor, setState, type Actor } from "./actor";
import { addAlly, isAlly } from "./allies";
import { syncVisual } from "./animate";
import { bearing } from "./camera";
import { $ } from "./dom";
import { emitSparks } from "./effects";
import { makeVisit, type Encounter } from "./encounter";
import { addEnemy, nearestEnemy } from "./enemies";
import { FireRunView } from "./fireRun";
import { foeOf } from "./foe";
import { flash, showMsg } from "./hud";
import { killActor, moveActor, startAttack, wearShield } from "./melee";
import { interruptSong, songState } from "./song";
import { DEG, fx, g, sfx } from "./state";
import { campaignStore } from "./store";
import { world } from "./view";

export const farmRuinsVisit: Encounter = makeVisit("farmRaid.ruins", "farmRaid.ruinsSub");

type DefenderId = "isanta" | "urho";
interface Defender {
  id: DefenderId;
  actor: Actor;
  post: THREE.Vector3;
  seen: Map<Actor, number>;
  blockAt: number;
  blockStance: StrikeStyle;
  strikeAt: number;
  talk: Talkable | null;
}

const DEFENCE = {
  /** Osuus puolustajaan kohdistuvista iskuista, jotka hän yrittää torjua, ja niistä oikein luettu suunta. */
  blockChance: 0.9, readChance: 0.85,
  strikeMin: 1.4, strikeRandom: 1.7, heavyShare: 0.2,
  /** Näin monen soturin puristuksessa vain torjutaan. */
  pressedBy: 2, pressedRange: 3,
  reserve: 18,
  /** Kotipihan puolustajien saama vahinko kerrotaan tällä, yksin seisovan pienemmällä: sankarin on ehdittävä apuun. */
  hurt: 0.75, hurtAlone: 0.6,
  /** Näin kauas paikaltaan puolustaja enintään siirtyy (m). */
  tether: 4.5,
} as const;

const RAIDERS: readonly (FighterLook & { rank: number; name: Parameters<typeof t>[0] })[] = [
  { character: "pohja", loadout: "sword", axe: "parta", helmet: true, build: "tanakka", rank: 3, name: "enemy.pohja" },
  { character: "pohja", loadout: "spear", helmet: true, build: "hoikka", rank: 2, name: "enemy.pohjaSpear" },
  { character: "pohja", loadout: "sword", build: "hoikka", rank: 1, name: "enemy.pohja" },
  { character: "pohja", loadout: "sword_shield", helmet: true, build: "tanakka", rank: 2, name: "enemy.pohjaShield" },
  { character: "pohja", loadout: "sword", axe: "parta", build: "hoikka", rank: 1, name: "enemy.pohja" },
];

let defenders: Defender[] = [];
let over = false;
let retryAt = 0;
/** Tallennusta odottavat muutokset (kaatuneet puolustajat, voitto); epäonnistunut yritetään uudelleen. */
let pending: Parameters<ReturnType<typeof campaignStore>["update"]>[0][] = [];

const alive = (d: Defender) => isAlly(d.actor);

function save(change: (typeof pending)[number]) {
  pending.push(change);
  flushSaves();
}

function flushSaves() {
  while (pending.length) {
    if (!campaignStore().update(pending[0]).ok) { retryAt = g.realTime + 2; return; }
    pending.shift();
  }
}

const DEFENDER_LOOKS: Record<DefenderId, FighterLook> = {
  isanta: { character: "isanta", loadout: "spear" }, urho: { character: "urho", loadout: "sword" },
};
const KOURANEN_LOOK: FighterLook = { character: "pohja", build: "kouranen", loadout: "sword", axe: "parta" };

function spawnDefender(id: DefenderId): Defender {
  const spot = FARM_RAID_SPOTS[id];
  const at = world.collision.depenetrateDisc(spot.x, spot.z, 0.5);
  const actor = makeActor(
    DEFENDER_LOOKS[id],
    new THREE.Vector3(at.x, groundHeight(at.x, at.z), at.z), 0, 0xd9c08a,
  );
  actor.name = t(id === "isanta" ? "folk.isanta" : "folk.urho");
  actor.fighter.setEquipmentCarry(true, true, false);
  actor.mods = withModifier(actor.mods, { id: "farm-raid", stat: "damageTaken", mul: yardState.urhoSwordGiven ? DEFENCE.hurt : DEFENCE.hurtAlone, until: Infinity });
  const d: Defender = {
    id, actor, post: actor.pos.clone(), seen: new Map(), blockAt: -1, blockStance: "slash", strikeAt: g.gameTime + 1 + Math.random(), talk: null,
  };
  addAlly(actor, { tag: id, update: (_a, dt) => updateDefender(d, dt), holdsFoes: true });
  return d;
}

function attendPlayer(a: Actor, dt: number) {
  if (a.wound || a.fighter.tendingWound) return;
  a.yaw = turnToward(a.yaw, bearing(a.pos, g.player.pos), a.stats.turnSpeed * DEG * 0.7 * dt);
}

const striking = (e: Actor, a: Actor) => foeOf(e) === a && e.pos.distanceTo(a.pos) <= e.attack.range + 1.2;

function updateDefender(d: Defender, dt: number) {
  const a = d.actor;
  if (dt <= 0 || a.state === "dead") return;
  a.moveSpeed = 0;
  if (over) {
    if (a.state === "block") setState(a, "idle");
    // Portille ilmestynyttä tietäjää katsotaan, kunnes hän on poissa: se näyttää sankarillekin suunnan.
    if (visit && visit.phase !== "gone") a.yaw = turnToward(a.yaw, bearing(a.pos, visit.actor.pos), a.stats.turnSpeed * DEG * dt);
    else attendPlayer(a, dt);
    return;
  }
  const threat = g.enemies.filter((e) => striking(e, a) && (e.state === "windup" || e.state === "release"))
    .sort((p, q) => timeToImpact(p.stateTime, p.timing) - timeToImpact(q.stateTime, q.timing))[0] ?? null;
  const target = threat ?? nearestEnemy(a.pos);
  if (!target) return;
  const busy = a.state === "windup" || a.state === "release" || a.state === "recovery" || a.state === "stagger";
  if (a.state !== "rooted") a.yaw = turnToward(a.yaw, bearing(a.pos, target.pos), a.stats.turnSpeed * DEG * (busy ? 0.35 : 1) * dt);
  if (a.state === "block") {
    if ((!threat && a.stateTime > 0.3) || exhausted(a.stamina)) setState(a, "idle");
    return;
  }
  if (a.state !== "idle") { d.blockAt = -1; return; }

  // Jokaista iskua harkitaan kerran; hidas reaktio ja väärin arvattu suunta päästävät osan läpi.
  const raise = a.loadout === "spear" ? BLOCK_RAISE.spear : BLOCK_RAISE.sword;
  for (const e of g.enemies) {
    if (!striking(e, a) || e.state !== "windup" || d.seen.get(e) === e.attackId) continue;
    d.seen.set(e, e.attackId);
    if (Math.random() >= DEFENCE.blockChance) continue;
    const delay = ALLY_AI.reactMin + Math.random() * ALLY_AI.reactRandom;
    if (delay > timeToImpact(e.stateTime, e.timing) - raise - 0.03) continue;
    const real: StrikeStyle = e.attack.kind === "bash" ? "slash" : e.attack.kind;
    const wrong = STYLES.filter((style) => style !== real);
    d.blockStance = Math.random() < DEFENCE.readChance ? real : wrong[Math.floor(Math.random() * wrong.length)];
    d.blockAt = d.blockAt < 0 ? g.gameTime + delay : Math.min(d.blockAt, g.gameTime + delay);
  }
  if (d.blockAt >= 0 && g.gameTime >= d.blockAt) {
    d.blockAt = -1;
    if (threat && !exhausted(a.stamina)) {
      setState(a, "block");
      a.stance = d.blockStance;
      a.blockStart = -99; // ei täydellisiä torjuntoja
      return;
    }
  }

  const to = target.pos.clone().sub(a.pos).setY(0), distance = to.length();
  const spear = a.loadout === "spear";
  const style: StrikeStyle = spear ? "thrust" : STYLES[Math.floor(Math.random() * STYLES.length)];
  const attack = makeAttack(a.weapon, style, "light");
  const facing = Math.abs(angleBetween(a.yaw, bearing(a.pos, target.pos))) < 0.32;
  const pressed = g.enemies.filter((e) => foeOf(e) === a && e.pos.distanceTo(a.pos) < DEFENCE.pressedRange).length >= DEFENCE.pressedBy;
  if (!threat && d.blockAt < 0 && g.gameTime >= d.strikeAt && a.stamina > DEFENCE.reserve
    && distance < attack.range - 0.1 && distance > attack.minRange + 0.1 && facing) {
    startAttack(a, style, !spear && !pressed && Math.random() < DEFENCE.heavyShare ? "heavy" : "light");
    d.strikeAt = g.gameTime + (DEFENCE.strikeMin + Math.random() * DEFENCE.strikeRandom) * (pressed ? 1.7 : 1);
    return;
  }
  const strayed = a.pos.distanceTo(d.post) > DEFENCE.tether;
  if (strayed) moveActor(a, d.post.clone().sub(a.pos).setY(0).normalize(), a.stats.moveSpeed * 0.6, dt);
  else if (distance > attack.range - 0.25) moveActor(a, to.normalize(), a.stats.moveSpeed * 0.6, dt);
  else if (distance < attack.minRange + 0.25) moveActor(a, to.normalize().negate(), a.stats.moveSpeed * 0.55, dt);
}

// ---------- Kouranen portilla ----------

type VisitPhase = "arrive" | "cast" | "shout" | "leave" | "gone";
interface Visit { actor: Actor; phase: VisitPhase; clock: number; run: FireRun | null; hit: boolean; launched: boolean }
const VISIT = {
  /** Kävelyvauhti (m/s), hengähdys ennen loitsua ja huudon kesto (s). */
  speed: 2.6, settle: 0.7, shout: 7.5,
} as const;
let visit: Visit | null = null;
let fireView: FireRunView | null = null;

function beginVisit() {
  const { road } = FARM_RAID_SPOTS;
  const actor = makeActor(KOURANEN_LOOK,
    new THREE.Vector3(road.x, groundHeight(road.x, road.z), road.z), 0, 0xff6a3a);
  actor.name = t("enemy.kouranen");
  actor.yaw = Math.PI;
  // Ei vastustajien eikä liittolaisten listalla: iskut, nuolet, laulut ja tähtäys eivät tunne häntä.
  visit = { actor, phase: "arrive", clock: 0, run: null, hit: false, launched: false };
  showMsg(t("farmRaid.kouranen"), t("farmRaid.kouranenSub"), 3.4);
}

/** Kävelee suoraan kohti pistettä; palauttaa true, kun on perillä. Portin läpi kulkee vain hän, joten esteitä ei tarkisteta. */
function walkTo(a: Actor, to: { x: number; z: number }, dt: number): boolean {
  const dx = to.x - a.pos.x, dz = to.z - a.pos.z, d = Math.hypot(dx, dz);
  if (d < 0.15) { a.moveSpeed = 0; return true; }
  a.yaw = turnToward(a.yaw, Math.atan2(dx, dz), 260 * DEG * dt);
  if (Math.abs(angleBetween(a.yaw, Math.atan2(dx, dz))) > 0.8) { a.moveSpeed = 0; return false; }
  const step = Math.min(d, VISIT.speed * dt);
  a.pos.x += (dx / d) * step;
  a.pos.z += (dz / d) * step;
  a.moveSpeed = VISIT.speed;
  return false;
}

function burnPlayer(run: FireRun) {
  const p = g.player;
  const shielded = !!p.shield && p.state === "block" && shieldFacesFire(run, p.yaw);
  p.hp -= FIRE_RUN.heroDamage * (shielded ? FIRE_RUN.shield : 1) * p.stats.damageTaken;
  if (over) p.hp = Math.max(1, p.hp); // voitettua pihaa ei enää menetetä tietäjän jäähyväisiin
  if (shielded) wearShield(p, 1);
  else if (p.state !== "rooted" && p.state !== "stagger" && p.hp > 0) setState(p, "stagger");
  p.calmTime = 0;
  sfx.pain();
  emitSparks(new THREE.Vector3(p.pos.x, p.pos.y + 0.7, p.pos.z), 26, 3.4);
  flash("#e36b2c", 0.4);
  fx.shake = Math.max(fx.shake, 0.22);
  if (songState) interruptSong();
  if (p.hp <= 0) killActor(p);
}

function stepVisit(dt: number) {
  const v = visit;
  if (!v || !fireView || dt <= 0) return;
  v.clock += dt;
  const a = v.actor, next = (phase: VisitPhase) => { v.phase = phase; v.clock = 0; };
  a.stateTime += dt;
  if (v.phase === "arrive") {
    if (!walkTo(a, FARM_RAID_SPOTS.gate, dt)) v.clock = 0;
    else {
      attendPlayer(a, dt);
      if (v.clock > VISIT.settle && !songState) {
        const pits = FARM_RAID_SPOTS.pits.map((pit) => ({ ...pit, readyAt: 0 }));
        const pit = pickPit(pits, g.player.pos, g.gameTime) ?? pits[1];
        v.run = planFireRun(pit, g.player.pos);
        fireView.start(v.run);
        sfx.fireKindle(FIRE_RUN.warn);
        setState(a, "windup");
        a.timing = { windup: FIRE_RUN.warn, release: 0.25, recovery: 0.7 };
        next("cast");
      }
    }
  } else if (v.phase === "cast") {
    const run = v.run!;
    attendPlayer(a, dt);
    if (!v.launched && v.clock >= FIRE_RUN.warn) {
      v.launched = true;
      setState(a, "release");
      sfx.fireRush();
      fx.shake = Math.max(fx.shake, 0.1);
    } else if (a.state === "release" && a.stateTime > a.timing.release) setState(a, "recovery");
    else if (a.state === "recovery" && a.stateTime > a.timing.recovery) setState(a, "idle");
    const p = g.player, front = fireFront(run, v.clock);
    if (!v.hit && p.state !== "dead" && front > 0 && !fireDone(run, v.clock) && inFireRun(run, p.pos, p.radius) && runCoords(run, p.pos).along <= front) {
      v.hit = true;
      burnPlayer(run);
    }
    if (fireDone(run, v.clock) && a.state === "idle") {
      showMsg(t("farmRaid.shout"), t("farmRaid.shoutSub"), VISIT.shout);
      next("shout");
    }
  } else if (v.phase === "shout") {
    a.moveSpeed = 0;
    attendPlayer(a, dt);
    if (v.clock > VISIT.shout * 0.7) next("leave");
  } else if (v.phase === "leave" && walkTo(a, FARM_RAID_SPOTS.road, dt)) {
    removeActor(a);
    v.phase = "gone";
    if (over) announceVictory();
  }
  fireView.update(dt, v.phase === "cast" ? v.clock : FIRE_RUN.warn + 9 + v.clock, g.gameTime);
  if (v.phase !== "gone") syncVisual(a, dt);
}

const visiting = () => visit !== null && visit.phase !== "gone";

// ---------- kohtauksen kulku ----------

function announceVictory() {
  showMsg(t("farmRaid.won"), t(defenders.some(alive) || !yardState.urhoSwordGiven ? "farmRaid.wonSub" : "farmRaid.wonAlone"), 5);
}

function win() {
  over = true;
  save(markRaidWon);
  for (const d of defenders) {
    if (!alive(d)) continue;
    d.actor.fighter.setEquipmentCarry(true, d.id === "isanta", false);
    d.talk = { id: d.id, name: d.actor.name, x: d.actor.pos.x, z: d.actor.pos.z };
    addTalkable(d.talk);
  }
  // Haavoittunut urho makaa vielä paikallaan: hänelle puhutaan vasta seuraavalla käynnillä.
  if (!visiting()) announceVictory();
}

export const farmRaid: Encounter = {
  cast: () => [...RAIDERS.map(({ rank: _rank, name: _name, ...look }) => look), KOURANEN_LOOK,
    DEFENDER_LOOKS.isanta, ...(yardState.urhoSwordGiven ? [DEFENDER_LOOKS.urho] : [])],
  keepCorpses: true,
  get peaceful() { return over; },
  start() {
    $("wave").textContent = "";
    for (const d of defenders) if (d.talk) removeTalkable(d.id);
    if (visit && visit.phase !== "gone") removeActor(visit.actor);
    visit = null;
    fireView ??= new FireRunView();
    fireView.clear();
    over = false;
    pending = [];
    retryAt = 0;
    save(markRaidFought);
    defenders = [spawnDefender("isanta"), ...(yardState.urhoSwordGiven ? [spawnDefender("urho")] : [])];
    const query = new URLSearchParams(location.search);
    const count = Math.min(RAIDERS.length, Number(query.get("return") === "map" ? 0 : query.get("raiders")) || raiderCount(campaignStore().get()));
    for (let i = 0; i < count; i++) {
      const { rank, name, ...look } = RAIDERS[i];
      const d = defenders[i % defenders.length];
      // Kaari puolustajien etelä- eli portinpuolella: sankari tulee vihollisten selän taakse.
      const angle = (i - (count - 1) / 2) * 0.52, r = 4.4 + (i % 2) * 0.9;
      const at = world.collision.depenetrateDisc(0.4 + Math.sin(angle) * r, -6.8 + Math.cos(angle) * r, 0.6);
      const enemy = addEnemy({ name: t(name), look, level: 0, rank, story: true }, new THREE.Vector3(at.x, groundHeight(at.x, at.z), at.z));
      enemy.yaw = Math.atan2(d.actor.pos.x - at.x, d.actor.pos.z - at.z);
      if (enemy.ai) enemy.ai.allyTarget = d.actor;
    }
    for (const d of defenders) { const e = nearestEnemy(d.actor.pos); if (e) d.actor.yaw = bearing(d.actor.pos, e.pos); }
    showMsg(t("farmRaid.title"), t(yardState.urhoSwordGiven ? "farmRaid.subBoth" : "farmRaid.subAlone"), 4);
  },
  update(dt) {
    if (pending.length && g.realTime >= retryAt) flushSaves();
    for (const d of defenders) if (d.talk) Object.assign(d.talk, { x: d.actor.pos.x, z: d.actor.pos.z });
    stepVisit(dt);
  },
  onEnemyDown() {
    if (g.enemies.length === 0) { win(); return; }
    if (g.enemies.length === 1 && !visit) { beginVisit(); return; }
    if (!visiting()) showMsg(t("wave.enemyDown"), t("wave.remaining", { count: g.enemies.length }), 1.4);
  },
  onAllyDown(a) {
    const d = defenders.find(({ actor }) => actor === a);
    if (!d) return;
    save((state) => markDefenderFallen(state, d.id));
    if (!visiting()) showMsg(t(d.id === "urho" ? "farmRaid.urhoFell" : "farmRaid.isantaFell"), "", 2.4);
  },
  onPlayerDeath() { return over ? null : { title: "farmRaid.deathTitle", sub: "farmRaid.lostSub" }; },
};

/** Peli pysähtyy keskustelun ajaksi, mutta puolustajat kääntyvät silti puhujaan. */
export function updateDefenderDialogue(dt: number) {
  if (over) for (const d of defenders) if (alive(d)) attendPlayer(d.actor, dt);
}

/** Savutestit. */
export function farmRaidDebug() {
  return {
    over, enemies: g.enemies.map((e) => ({ hp: Math.round(e.hp), foe: defenders.find(({ actor }) => actor === foeOf(e))?.id ?? "sankari" })),
    defenders: defenders.map(({ id, actor }) => ({ id, hp: Math.round(actor.hp), state: actor.state })),
    visit: visit && { phase: visit.phase, clock: +visit.clock.toFixed(2), pit: visit.run?.pit ?? null, hit: visit.hit, x: visit.actor.pos.x, z: visit.actor.pos.z },
  };
}
