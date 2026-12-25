// Louhen kalmiston hybridi-kohtaaminen. Kampanjatila, Louhen läsnäolo ja
// vartijataistelu ovat erillisiä: myöhemmät liikkeet ja kyvyt voidaan lisätä
// Louhen toimintakerrokseen muuttamatta dialogia tai vartija-aaltoa.
import * as THREE from "three";
import { angleBetween, inStrikeZone } from "../combat";
import { clipVillager, setVillagerAction, villagerPosition } from "../folk";
import type { ClipVillager } from "../clipVillager";
import { activeLongEffects, addCurse } from "../map/longEffects";
import { createManaState, loseManaDuel, manaProgress, MANA_SONG, stepMana, type ManaEffect, type ManaState } from "../manaSong";
import { louhiPost, orbitPoint, walkFacing, type Spot } from "../louhiMove";
import { t, type TextKey } from "../i18n";
import {
  bogSongElapsed,
  chantElapsed,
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
import { exitState } from "./exit";
import { cancelDraw } from "./hunt";
import { clearInputs } from "./input";
import { clearManaVerses, dropManaVerse, updateManaVerses } from "./manaVerses";
import { emitSparks } from "./effects";
import { flash, showMsg } from "./hud";
import { killActor } from "./melee";
import { ENEMIES } from "./skirmish";
import { songState, startSong } from "./song";
import { aim, fx, g, sfx } from "./state";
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
/** Riimuvitja syntyy hetken rummun iskun jälkeen (pelin aikaa, s); null = ei tulossa. */
const VERSE_DELAY = 0.22;
let verseIn: number | null = null;

/**
 * Louhen liike taistelussa: hän hakeutuu soturiensa taakse noin kahdeksan metrin päähän sankarista (louhiMove.ts).
 * Hän on selvästi sankaria (3,4 m/s) hitaampi, joten rohkea pääsee iholle. Ei kävele laulun, rummun lyönnin tai
 * sankarin oman laulun aikana. `resume`/`stop` = matka paikasta, jolla liike alkaa ja loppuu; `replan` = paikan haku (s).
 */
export const LOUHI_MOVE = { speed: 1.15, stop: 0.35, resume: 1.3, radius: 0.4, turnRate: 2.6, replan: 0.35 } as const;
let walking = false;
let post: Spot | null = null;
let postAge = 0;

/** Manan laulu soturien kaaduttua (manaSong.ts); null = ei käynnissä. */
let mana: ManaState | null = null;
/** Pelaaja kaatuu juuri manan lauluun: kohtaus hoitaa kuoleman itse. */
let manaFall = false;
let deathReturn: { at: number; go: () => void } | null = null;
const DEATH_RETURN_DELAY = 4.2;

export function configureLouhiEncounter(louhiPresent: boolean) {
  state = createLouhiEncounterState(louhiPresent ? "present" : "banished");
  pendingInterruptedEffects = [];
  guardActors.clear();
  drumTold = false;
  walking = false;
  post = null;
  mana = null;
  manaFall = false;
  deathReturn = null;
  verseIn = null;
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
      case "chant-started":
        break;   // ääni seuraa tilaa joka ruudulla (loop.ts)
      case "drum-strike":
        setVillagerAction("louhi", "drum");
        break;
      case "battle-cleared":
        verseIn = null;
        dissolveVerses();
        setVillagerAction("louhi", "idle");
        showMsg(t("world.louhi.guardsDown"), "", MANA_SONG.delay + 0.6);
        if (present()) mana = createManaState();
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
    chant: null,
    lastDrumAt: -Infinity,
  };
  setVillagerAction("louhi", "idle");
  spawnGuards();
  showMsg(callText(), t("world.louhi.callSub"), 3.2);
}

const tmpLouhi = new THREE.Vector3();

const yawTo = (fromX: number, fromZ: number, x: number, z: number) => Math.atan2(x - fromX, z - fromZ);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Askel, joka ei vie esteeseen eikä kuljettavan alueen ulkopuolelle; liukuu tarvittaessa akselia pitkin. */
function freeStep(x: number, z: number, dx: number, dz: number): { x: number; z: number } {
  // Louhen oma paikka on kuljettavan alueen reunan takana: askel kelpaa, jos se on alueella tai vie sitä kohti.
  const depth0 = walkableDepth(LAYOUT, x, z);
  const ok = (px: number, pz: number) => {
    const depth = walkableDepth(LAYOUT, px, pz);
    return (depth > LOUHI_MOVE.radius || depth > depth0)
      && world.collision.discFree(px, pz, LOUHI_MOVE.radius, (c) => c.id === "folk:louhi");
  };
  if (ok(x + dx, z + dz)) return { x: x + dx, z: z + dz };
  if (Math.abs(dx) > 1e-5 && ok(x + dx, z)) return { x: x + dx, z };
  if (Math.abs(dz) > 1e-5 && ok(x, z + dz)) return { x, z: z + dz };
  return { x, z };
}

/** Askelyritykset esteen ohi: ensin suoraan, sitten yhä jyrkemmin samalle puolelle kuin viimeksi. */
const DETOURS = [0, 0.6, 1.2, 1.8] as const;
let detourSide: 1 | -1 = 1;

function walkToward(x: number, z: number, to: Spot, length: number): Spot {
  const dir = yawTo(x, z, to.x, to.z);
  for (const side of [detourSide, -detourSide as 1 | -1]) {
    for (const off of DETOURS) {
      const a = dir + side * off;
      const moved = freeStep(x, z, Math.sin(a) * length, Math.cos(a) * length);
      if (Math.hypot(moved.x - x, moved.z - z) > length * 0.6) { detourSide = side; return moved; }
    }
  }
  return { x, z };
}

/** Seisomapaikaksi kelpaava kohta kalmistolla. */
const standable = (x: number, z: number) => walkableDepth(LAYOUT, x, z) > LOUHI_MOVE.radius
  && world.collision.discFree(x, z, LOUHI_MOVE.radius, (c) => c.id === "folk:louhi");

/** Louhen paikka ja suunta tälle askeleelle: soturien takana noin kahdeksan metriä sankarista (louhiMove.ts). */
function steerLouhi(body: ClipVillager, dt: number) {
  if (body.vanishing || dt <= 0) return;
  const singing = mana !== null && mana.phase !== "waiting";
  const fighting = state.battle === "active" && state.presence === "present" && g.player.state !== "dead";
  if (!fighting && !mana) { walking = false; return; }      // rauhassa dialogi kääntää Louhea (turnToward), ei ohjaus
  const p = g.player.pos;
  const toPlayer = yawTo(body.x, body.z, p.x, p.z);
  const busy = body.busy || singing || state.action.kind === "casting" || songState !== null;
  postAge += dt;
  if (fighting && !busy && (!post || postAge > LOUHI_MOVE.replan)) {
    postAge = 0;
    post = louhiPost(p, g.enemies.map((e) => ({ x: e.pos.x, z: e.pos.z })), body, standable);
  }
  const off = post ? Math.hypot(post.x - body.x, post.z - body.z) : 0;
  walking = fighting && !busy && post !== null && (walking ? off > LOUHI_MOVE.stop : off > LOUHI_MOVE.resume);
  const target = walking && post ? orbitPoint(p, body, post) : null;
  const facing = target ? walkFacing(yawTo(body.x, body.z, target.x, target.z), toPlayer) : { yaw: toPlayer, direction: 1 as const };
  const turn = wrap(facing.yaw - body.yaw);
  const limit = LOUHI_MOVE.turnRate * dt;
  const yaw = body.yaw + Math.max(-limit, Math.min(limit, turn));
  let { x, z } = body;
  let speed = 0;
  // Kävellään vasta, kun vartalo on suunnilleen menosuunnassa; muuten käännytään ensin.
  if (target && Math.abs(turn) < 0.7) {
    const moved = walkToward(x, z, target, Math.min(LOUHI_MOVE.speed * dt, off));
    speed = (Math.hypot(moved.x - x, moved.z - z) / dt) * facing.direction;
    x = moved.x;
    z = moved.z;
  }
  body.drive(x, z, yaw, speed);
}

// ---------- manan laulu ----------

const present = () => state.presence === "present";
const manaActive = () => mana !== null && mana.phase !== "done" && present();

function endMana() {
  mana = null;
  faceLeft = 0;
  clearManaVerses();
  sfx.stopManaDrone();
}

function applyMana(effects: readonly ManaEffect[]) {
  for (const effect of effects) {
    switch (effect.kind) {
      case "spread-arms":
        setVillagerAction("louhi", "mana");
        showMsg(t("world.louhi.mana"), t(knowsSleep() && !mana?.duelLost ? "world.louhi.manaAnswer" : "world.louhi.manaFlee"), MANA_SONG.spread);
        break;
      case "open-duel":
        clearInputs();
        cancelDraw();
        startSong("sleep");
        faceLeft = 0.9;
        break;
      case "verse":
        dropManaVerse(effect.index);
        sfx.drum(0.55);
        break;
      case "player-falls":
        manaFall = true;
        g.player.hp = 0;
        killActor(g.player);
        break;
    }
  }
}

function knowsSleep() { return campaignStore().get().engine.flags["song.sleep.learned"] === true; }

/** Kaksinlaulun alussa sankari kääntyy Louheen, jotta laulajat näkevät toisensa. */
let faceLeft = 0;
function faceLouhi(realDt: number) {
  const body = clipVillager("louhi");
  if (faceLeft <= 0 || !body) return;
  faceLeft -= realDt;
  const p = g.player;
  const turn = wrap(yawTo(p.pos.x, p.pos.z, body.x, body.z) - aim.yaw) * (1 - Math.exp(-7 * realDt));
  aim.yaw += turn;
  p.yaw = aim.yaw;
}

function updateMana(dt: number) {
  if (!mana || !manaActive()) return;
  const out = stepMana(mana, {
    dt,
    ready: songState === null && g.player.state !== "rooted",
    knowsSleep: knowsSleep(),
    escaping: exitState().fading,
  });
  mana = out.state;
  applyMana(out.effects);
  if (!mana) return;
  const progress = manaProgress(mana);
  if (mana.phase !== "waiting") sfx.setManaDrone(progress);
  updateManaVerses(dt, progress);
}

/** Rummun osumahetki: isku kuuluu, ja riimuvitja syntyy heti sen perään (`updateVerseLaunch`). */
function drumStrike(body: ClipVillager) {
  const p = g.player.pos;
  const d = Math.hypot(p.x - body.x, p.z - body.z);
  sfx.louhiDrumBeat(Math.max(0.25, Math.min(1, 9 / Math.max(1, d))));
  fx.shake = Math.max(fx.shake, d < 8 ? 0.05 : 0);
  verseIn = VERSE_DELAY;
  g.events.push("louhi:rumpu");
  if (g.events.length > 30) g.events.shift();
  if (!drumTold) {
    drumTold = true;
    showMsg(t("world.louhi.drum"), t("world.louhi.drumSub"), 3.4);
  }
}

function updateVerseLaunch(body: ClipVillager, dt: number) {
  if (verseIn === null || (verseIn -= dt) > 0) return;
  verseIn = null;
  const p = g.player.pos;
  launchVerse(body.x, body.z, yawTo(body.x, body.z, p.x, p.z));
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
  verseIn = null;
  clearVerses();
  endMana();
  manaFall = false;
  deathReturn = null;
  walking = false;
  post = null;
  const body = clipVillager("louhi");
  if (!body || body.vanishing) return;
  body.drive(LOUHI_AT.x, LOUHI_AT.z, yawTo(LOUHI_AT.x, LOUHI_AT.z, CUPSTONE.x, CUPSTONE.z), 0);
  body.setAction("idle");
}

export const louhiEncounter: Encounter = {
  // Manan laulun aikana ei ole rauha, vaikka sotureita ei enää ole: ase pysyy kädessä eikä Louhelle puhuta.
  get peaceful() { return !manaActive(); },

  start() {
    $("wave").textContent = "";
    resetLouhiBody();
    // Manan lauluun kaatunut aloittaa kohtaamisen alusta (vain suoraan avattu kohtaus; kartalta tullut palaa kartalle).
    if (state.battle === "cleared" && present()) state = createLouhiEncounterState();
    if (state.battle === "active") restartActiveBattle();
    else showMsg(t("cairnfield.title"), t("cairnfield.sub"), 3);
  },

  update(dt, realDt = dt) {
    if (deathReturn && g.realTime >= deathReturn.at) {
      const { go } = deathReturn;
      deathReturn = null;
      endMana();
      go();
      return;
    }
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
    updateMana(dt);
    faceLouhi(realDt);
    const body = clipVillager("louhi");
    if (body) {
      steerLouhi(body, dt);
      for (const event of body.takeEvents()) if (event === "strike" && present() && state.battle !== "cleared") drumStrike(body);
      updateVerseLaunch(body, dt);
    }
    // Louhen paikka on alueen reunan takana: säe haihtuu vasta selvästi kalmiston ulkopuolella.
    for (const hit of updateVerses(dt, (x, z) => walkableDepth(LAYOUT, x, z) > -3.5)) applyVerseHit(hit);
  },

  onEnemyDown(enemy) {
    if (!guardActors.delete(enemy)) return;
    applyEffects(step({ type: "guard-down", now: g.realTime }));
  },

  bogSongElapsed() { return bogSongElapsed(state, g.realTime); },
  chantElapsed() { return chantElapsed(state, g.realTime); },

  songPattern(songId: SongId) {
    return songId === "sleep" && manaActive() ? { rival: MANA_SONG.rivalRunes } : {};
  },
  songListener(songId: SongId) { return songId === "sleep" && manaActive() ? "louhi" : null; },
  songBlocked(songId: SongId) { return songId === "sleep" && manaActive() && mana!.duelLost; },

  onPlayerSongEnd(songId: SongId, _success: boolean) {
    // Onnistunut laulu on tässä vaiheessa jo karkottanut Louhen (onNpcRemoved), joten manan laulua ei enää ole.
    if (songId !== "sleep" || !mana || !manaActive()) return;
    const out = loseManaDuel(mana);
    mana = out.state;
    if (clipVillager("louhi")?.currentAction !== "mana") setVillagerAction("louhi", "mana");   // laulu alkoi ennen käsien nostoa
    applyMana(out.effects);
    showMsg(t("world.louhi.manaLost"), t("world.louhi.manaFlee"), 3.6);
  },

  onPlayerDeath(goToMap) {
    clearManaVerses();
    sfx.stopManaDrone();
    if (!manaFall) return false;
    manaFall = false;
    const cursed = activeLongEffects(campaignStore().get()).some((effect) => effect.id === "pohja_breath");
    if (!cursed && !campaignStore().update((s) => addCurse(s, "pohja_breath")).ok) {
      console.warn("Manan laulu: kirouksen tallennus epäonnistui");
    }
    deathReturn = { at: g.realTime + DEATH_RETURN_DELAY, go: goToMap };
    sfx.swamp();
    showMsg(t("world.louhi.manaFall"), t(cursed ? "world.louhi.manaFallSub" : "world.louhi.manaFallCursed"), 9999);
    return true;
  },
  deathPending() { return deathReturn !== null; },

  onPlayerSongStart(songId: SongId, listenerId: string | null) {
    if (songId !== "sleep") return;
    // Pelaaja ehti aloittaa Pohjolan unen itse, ennen kuin Louhen kädet olivat ylhäällä.
    if (mana && manaActive()) { mana = { ...mana, phase: "duel", clock: 0 }; return; }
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
    verseIn = null;
    dissolveVerses();
    endMana();
    applyEffects(step({ type: "louhi-removed", now: g.realTime }));
  },
};

export function louhiEncounterState() { return { ...state, mana, post }; }
