// Louhen kalmiston hybridi-kohtaaminen. Kampanjatila, Louhen läsnäolo ja
// vartijataistelu ovat erillisiä: myöhemmät liikkeet ja kyvyt voidaan lisätä
// Louhen toimintakerrokseen muuttamatta dialogia tai vartija-aaltoa.
import * as THREE from "three";
import { angleBetween, inStrikeZone } from "../combat";
import { clipVillager, setVillagerAction, villagerPosition } from "../folk";
import type { ClipVillager } from "../clipVillager";
import { addCurse } from "../map/longEffects";
import { t, type TextKey } from "../i18n";
import {
  LOUHI_ENCOUNTER,
  createLouhiEncounterState,
  stepLouhiEncounter,
  type LouhiEncounterEffect,
  type LouhiEncounterState,
} from "../louhiEncounter";
import { walkableDepth, sceneLayout } from "../sceneLayout";
import type { SongId } from "../songLogic";
import { CUPSTONE, LOUHI_AT, groundHeight } from "../world";
import { setState, type Actor } from "./actor";
import { $ } from "./dom";
import { addEnemy } from "./enemies";
import type { Encounter } from "./encounter";
import { emitSparks } from "./effects";
import { flash, showMsg } from "./hud";
import { killActor } from "./melee";
import { ENEMIES } from "./skirmish";
import { songState } from "./song";
import { fx, g, sfx } from "./state";
import { campaignStore } from "./store";
import { world } from "./view";
import { WITCH_VERSE } from "../witchVerseLogic";
import { clearVerses, dissolveVerses, launchVerse, updateVerses, type VerseHit } from "./witchVerse";

const LAYOUT = sceneLayout("cairnfield");
const ARRIVE_TIMEOUT = 12;
const CALLS: readonly TextKey[] = ["world.louhi.call", "world.louhi.call.2", "world.louhi.call.3"];
/** Metsä Louhen takana. Pisteet ovat tarkoituksella kuljettavan kehän ulkopuolella. */
const GUARD_SPAWNS = [
  { x: -13.8, z: 4.2 },
  { x: -14.4, z: 7.1 },
] as const;

let state: LouhiEncounterState = createLouhiEncounterState();
let pendingInterruptedEffects: LouhiEncounterEffect[] = [];
const guardActors = new Set<Actor>();
/** Rummun ohje näytetään kerran käynnillä. */
let drumTold = false;

/**
 * Louhen liike taistelussa: seuraa sankaria hitaasti ja pysähtyy noin viiden metrin päähän (Pohjolan uni
 * kantaa kuusi metriä). Ei peräänny, joten sankari pääsee lähelle. Pysyy `LEASH` metrin säteellä paikastaan
 * kuljettavalla alueella eikä kävele laulun, rummun lyönnin tai sankarin oman laulun aikana.
 */
export const LOUHI_MOVE = { speed: 0.55, stop: 5.0, resume: 6.0, leash: 8.5, radius: 0.4, turnRate: 1.6 } as const;
let walking = false;

export function configureLouhiEncounter(louhiPresent: boolean) {
  state = createLouhiEncounterState(louhiPresent ? "present" : "banished");
  pendingInterruptedEffects = [];
  guardActors.clear();
  drumTold = false;
  walking = false;
  clearVerses();
}

function guardDef() {
  const def = ENEMIES.find((enemy) => enemy.look.character === "pohja" && enemy.look.loadout === "sword_shield");
  if (!def) throw new Error("Pohjan miekka-kilpisoturin määrittely puuttuu");
  return def;
}

function spawnGuards(count = LOUHI_ENCOUNTER.guardCount) {
  const def = guardDef();
  for (let i = 0; i < count; i++) {
    const desired = GUARD_SPAWNS[i % GUARD_SPAWNS.length];
    const solved = world.collision.depenetrateDisc(desired.x, desired.z, 0.6);
    const pos = new THREE.Vector3(solved.x, groundHeight(solved.x, solved.z), solved.z);
    const enemy = addEnemy({ name: def.name, look: def.look, level: 0, rank: 4, story: true }, pos);
    guardActors.add(enemy);
    if (enemy.ai && walkableDepth(LAYOUT, solved.x, solved.z) < enemy.radius + 0.1) {
      enemy.ai.arriveUntil = g.gameTime + ARRIVE_TIMEOUT;
    }
  }
}

function callText() { return t(CALLS[Math.floor(Math.random() * CALLS.length)] ?? CALLS[0]); }

function applyEffects(effects: readonly LouhiEncounterEffect[]) {
  for (const effect of effects) {
    switch (effect.kind) {
      case "call-guards":
        spawnGuards(effect.count);
        showMsg(callText(), t("world.louhi.callSub"), 3.2);
        break;
      case "interrupt-player-sleep":
        // Laulu-UI suljetaan engine/song.ts:ssä ennen muiden vaikutusten näyttämistä.
        break;
      case "louhi-cast-started":
        setVillagerAction("louhi", "sing");
        showMsg(t("world.louhi.cast"), t("world.louhi.castSub"), 3);
        break;
      case "louhi-cast-interrupted":
        setVillagerAction("louhi", "idle");
        if (effect.reason === "hit") showMsg(t("world.louhi.castInterrupted"), "", 1.6);
        break;
      case "bog-player": {
        const player = g.player;
        setState(player, "rooted");
        player.rootTime = effect.seconds;
        player.rootedDamageMultiplier = effect.meleeDamageMultiplier;
        player.bogDot = { perSec: effect.damagePerSecond, left: effect.seconds, acc: 0 };
        sfx.swamp();
        fx.shake = Math.max(fx.shake, 0.25);
        showMsg(t("world.louhi.bogged"), t("world.louhi.boggedSub"), 2.8);
        break;
      }
      case "drum-strike":
        setVillagerAction("louhi", "drum");
        break;
      case "battle-cleared":
        dissolveVerses();
        setVillagerAction("louhi", "idle");
        showMsg(t("world.louhi.guardsDown"), t("world.louhi.guardsDownSub"), 3);
        break;
    }
  }
}

function step(event: Parameters<typeof stepLouhiEncounter>[1]) {
  const out = stepLouhiEncounter(state, event);
  state = out.state;
  return out.effects;
}

/** Dialogin haaste käynnistää saman aallon kuin keskeytetty Pohjolan uni. */
export function provokeLouhi() {
  applyEffects(step({ type: "challenge", now: g.realTime }));
}

function restartActiveBattle() {
  guardActors.clear();
  state = {
    ...state,
    guardsAlive: LOUHI_ENCOUNTER.guardCount,
    action: { kind: "idle" },
    nextAbilityAt: g.realTime + LOUHI_ENCOUNTER.initialAbilityDelay,
    battleStartedAt: null,
    nextDrumAt: Infinity,
    lastDrumAt: -Infinity,
  };
  setVillagerAction("louhi", "idle");
  spawnGuards();
  showMsg(callText(), t("world.louhi.callSub"), 3.2);
}

const tmpLouhi = new THREE.Vector3();

const yawTo = (fromX: number, fromZ: number, x: number, z: number) => Math.atan2(x - fromX, z - fromZ);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Askel, joka ei vie esteeseen eikä kuljettavan alueen tai talutusnuoran ulkopuolelle; liukuu tarvittaessa akselia pitkin. */
function freeStep(x: number, z: number, dx: number, dz: number): { x: number; z: number } {
  // Louhen oma paikka on kuljettavan alueen reunan takana: askel kelpaa, jos se on alueella tai vie sitä kohti.
  const depth0 = walkableDepth(LAYOUT, x, z);
  const ok = (px: number, pz: number) => {
    const depth = walkableDepth(LAYOUT, px, pz);
    return (depth > LOUHI_MOVE.radius || depth > depth0)
      && Math.hypot(px - LOUHI_AT.x, pz - LOUHI_AT.z) <= LOUHI_MOVE.leash
      && world.collision.discFree(px, pz, LOUHI_MOVE.radius, (c) => c.id === "folk:louhi");
  };
  if (ok(x + dx, z + dz)) return { x: x + dx, z: z + dz };
  if (Math.abs(dx) > 1e-5 && ok(x + dx, z)) return { x: x + dx, z };
  if (Math.abs(dz) > 1e-5 && ok(x, z + dz)) return { x, z: z + dz };
  return { x, z };
}

/** Louhen paikka ja suunta tälle askeleelle. Taistelun ulkopuolella hän palaa hitaasti paikalleen. */
function steerLouhi(body: ClipVillager, dt: number) {
  if (body.vanishing) return;
  const fighting = state.battle === "active" && state.presence === "present" && g.player.state !== "dead";
  const busy = body.busy || state.action.kind === "casting" || songState !== null;
  let goal: { x: number; z: number } | null = null;
  let face = body.yaw;
  if (fighting) {
    const p = g.player.pos;
    const d = Math.hypot(p.x - body.x, p.z - body.z);
    walking = !busy && (walking ? d > LOUHI_MOVE.stop : d > LOUHI_MOVE.resume);
    face = yawTo(body.x, body.z, p.x, p.z);
    if (walking) goal = p;
  } else if (state.battle === "cleared" && Math.hypot(body.x - LOUHI_AT.x, body.z - LOUHI_AT.z) > 0.25 && !busy) {
    goal = LOUHI_AT;
    face = yawTo(body.x, body.z, LOUHI_AT.x, LOUHI_AT.z);
    walking = true;
  } else {
    walking = false;
    if (!fighting) return;            // rauhassa dialogi kääntää Louhea (turnToward), ei ohjaus
  }
  const turn = wrap(face - body.yaw);
  const step = LOUHI_MOVE.turnRate * dt;
  const yaw = body.yaw + Math.max(-step, Math.min(step, turn));
  let { x, z } = body;
  let speed = 0;
  // Kävellään vasta, kun katse on suunnilleen menosuuntaan; muuten käännytään ensin.
  if (goal && Math.abs(turn) < 0.6 && dt > 0) {
    const dir = yawTo(x, z, goal.x, goal.z);
    const moved = freeStep(x, z, Math.sin(dir) * LOUHI_MOVE.speed * dt, Math.cos(dir) * LOUHI_MOVE.speed * dt);
    speed = Math.hypot(moved.x - x, moved.z - z) / dt;
    x = moved.x;
    z = moved.z;
  }
  body.drive(x, z, yaw, speed);
}

/** Rummun osumahetki: ääni ja uusi säe kohti sankaria. */
function drumStrike(body: ClipVillager) {
  const p = g.player.pos;
  const d = Math.hypot(p.x - body.x, p.z - body.z);
  sfx.drum(Math.max(0.25, Math.min(1, 9 / Math.max(1, d))));
  fx.shake = Math.max(fx.shake, d < 8 ? 0.05 : 0);
  launchVerse(body.x, body.z, yawTo(body.x, body.z, p.x, p.z));
  g.events.push("louhi:rumpu");
  if (g.events.length > 30) g.events.shift();
  if (!drumTold) {
    drumTold = true;
    showMsg(t("world.louhi.drum"), t("world.louhi.drumSub"), 3.4);
  }
}

/** Säkeen osuma: sankariin vahinko ohi haarniskan ja kirous, soturiin parannus. Ei horjutusta eikä keskeytystä. */
function applyVerseHit(hit: VerseHit) {
  const a = hit.actor;
  const at = new THREE.Vector3(a.pos.x, a.pos.y + 1.2, a.pos.z);
  g.events.push(`noitasae:${hit.player ? "pelaaja" : "soturi"}`);
  if (g.events.length > 30) g.events.shift();
  emitSparks(at, 14, 1.6);
  if (!hit.player) {
    a.hp = Math.min(a.stats.maxHp, a.hp + WITCH_VERSE.enemyHeal);
    sfx.verseHit(true);
    showMsg(t("world.louhi.verseHeal"), "", 1.8);
    return;
  }
  a.hp = Math.max(0, a.hp - WITCH_VERSE.playerDamage);
  sfx.verseHit(false);
  flash("#d2551e", 0.35);
  campaignStore().update((s) => addCurse(s, "pohja_breath"));
  showMsg(t("world.louhi.verseHit"), t("world.louhi.verseHitSub"), 2.8);
  if (a.hp <= 0) killActor(a);
}

/** Restart: Louhi takaisin paikalleen ja säkeet pois (maailmaa ei rakenneta uudelleen). */
function resetLouhiBody() {
  clearVerses();
  walking = false;
  const body = clipVillager("louhi");
  if (!body || body.vanishing) return;
  body.drive(LOUHI_AT.x, LOUHI_AT.z, yawTo(LOUHI_AT.x, LOUHI_AT.z, CUPSTONE.x, CUPSTONE.z), 0);
  body.setAction("idle");
}

export const louhiEncounter: Encounter = {
  peaceful: true,

  start() {
    $("wave").textContent = "";
    resetLouhiBody();
    if (state.battle === "active") restartActiveBattle();
    else showMsg(t("cairnfield.title"), t("cairnfield.sub"), 3);
  },

  update(dt, _realDt) {
    if (g.player.state === "dead") return;
    const louhi = villagerPosition("louhi", tmpLouhi) ?? tmpLouhi.set(LOUHI_AT.x, 0, LOUHI_AT.z);
    const effects = step({
      type: "tick",
      now: g.realTime,
      gameNow: g.gameTime,
      playerDistance: Math.hypot(g.player.pos.x - louhi.x, g.player.pos.z - louhi.z),
      playerRooted: g.player.state === "rooted",
    });
    applyEffects(effects);
    const body = clipVillager("louhi");
    if (body) {
      steerLouhi(body, dt);
      for (const event of body.takeEvents()) if (event === "strike" && state.presence === "present") drumStrike(body);
    }
    // Louhen paikka on alueen reunan takana: säe haihtuu vasta selvästi kalmiston ulkopuolella.
    for (const hit of updateVerses(dt, (x, z) => walkableDepth(LAYOUT, x, z) > -3.5)) applyVerseHit(hit);
  },

  onEnemyDown(enemy) {
    if (!guardActors.delete(enemy)) return;
    applyEffects(step({ type: "guard-down", now: g.realTime }));
  },

  onPlayerSongStart(songId: SongId, listenerId: string | null) {
    if (songId !== "sleep") return;
    applyEffects(step({ type: "player-sleep-started", now: g.realTime, nearLouhi: listenerId === "louhi" }));
  },

  onPlayerSongBeat(songId: SongId, beat: number) {
    const effects = step({ type: "player-song-beat", songId, beat, now: g.realTime });
    if (!effects.some((effect) => effect.kind === "interrupt-player-sleep")) {
      applyEffects(effects);
      return false;
    }
    pendingInterruptedEffects = effects.filter((effect) => effect.kind !== "interrupt-player-sleep");
    return true;
  },

  afterPlayerSongInterrupted() {
    const effects = pendingInterruptedEffects;
    pendingInterruptedEffects = [];
    applyEffects(effects);
  },

  onPlayerStrike(attacker: Actor, combatTarget: Actor | null) {
    if (state.presence !== "present" || state.action.kind !== "casting") return false;
    const louhi = villagerPosition("louhi", tmpLouhi);
    if (!louhi) return false;
    const dx = louhi.x - attacker.pos.x, dz = louhi.z - attacker.pos.z;
    const distance = Math.hypot(louhi.x - attacker.stepFrom.x, louhi.z - attacker.stepFrom.z);
    if (!inStrikeZone({ distance, angleToDefender: angleBetween(attacker.yaw, Math.atan2(dx, dz)) }, attacker.attack)) return false;
    if (combatTarget) {
      const tx = combatTarget.pos.x - attacker.pos.x, tz = combatTarget.pos.z - attacker.pos.z;
      const targetDistance = combatTarget.pos.distanceTo(attacker.stepFrom);
      const targetInZone = inStrikeZone(
        { distance: targetDistance, angleToDefender: angleBetween(attacker.yaw, Math.atan2(tx, tz)) },
        attacker.attack,
      );
      if (targetInZone && targetDistance <= distance) return false;
    }
    applyEffects(step({ type: "louhi-hit", now: g.realTime }));
    setVillagerAction("louhi", "hit");
    sfx.strikeHit(attacker.weapon.id, attacker.attack.kind);
    fx.shake = Math.max(fx.shake, 0.08);
    flash("#654b83", 0.12);
    return true;
  },

  onNpcRemoved(npcId: string) {
    if (npcId !== "louhi") return;
    dissolveVerses();
    applyEffects(step({ type: "louhi-removed", now: g.realTime }));
  },
};

export function louhiEncounterState() { return state; }
