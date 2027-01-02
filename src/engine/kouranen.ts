// Pohjolan tietäjä Kouranen: laulaa nuotioiden tulta juoviksi, sotkee sankarin lauluja vastariimuilla ja laulaa
// lopuksi pitkän laulun, johon voi vastata Vihan Vimmalla. Luvut: src/kouranenSong.ts, tuli: src/kouranenFire.ts.
import type { FighterLook } from "../fighter";
import * as THREE from "three";
import { COMBAT, turnToward } from "../combat";
import { t, type TextKey } from "../i18n";
import {
  FIRE_RUN, fireDone, fireFront, inFireRun, pickPit, pitStrength, planFireRun, runCoords, shieldFacesFire, type FirePit, type FireRun,
} from "../kouranenFire";
import { FIRE_VERSES, KOURANEN, rivalRunes } from "../kouranenSong";
import { louhiPost, orbitPoint, type Spot } from "../louhiMove";
import { CAMP_FIRES, clearOfFires } from "../raiderCampLayout";
import { walkableDepth } from "../sceneLayout";
import type { SongId, SongPattern } from "../songLogic";
import { campFireStrength, LAYOUT } from "../world";
import { setState, type Actor } from "./actor";
import { bearing } from "./camera";
import { emitSparks } from "./effects";
import { addEnemy } from "./enemies";
import { FireRunView } from "./fireRun";
import { flash, showMsg } from "./hud";
import { cancelDraw } from "./hunt";
import { clearInputs } from "./input";
import { clearManaVerses, dropVerse, updateManaVerses } from "./manaVerses";
import { killActor, moveActor, wearShield } from "./melee";
import { choosing, interruptSong, songState, startSong } from "./song";
import { DEG, fx, g, sfx } from "./state";
import { campaignStore } from "./store";
import { world } from "./view";

interface ActiveRun {
  view: FireRunView;
  run: FireRun | null;
  clock: number;
  launched: boolean;
  /** Sankarin kääntämä tuli osuu vain laulajaansa. */
  turned: boolean;
  noticed: boolean;
  hit: Set<Actor>;
}
type LongSong = { phase: "raise" | "answer" | "sing"; clock: number; verses: number };

const pits: FirePit[] = CAMP_FIRES.map((f) => ({ id: f.id, x: f.x, z: f.z, readyAt: 0 }));
let runs: ActiveRun[] = [];
let body: Actor | null = null;
/** Käynnissä oleva loitsu, jonka osuma vielä katkaisee. */
let casting: ActiveRun | null = null;
let long: LongSong | null = null;
let duel = false;
let nextCast = 0;
let nextLong = 0;
let lastHp = 0;
let hurtAt = -99;
let post: Spot | null = null;
let postAt = 0;
let fireTold = 0;
let arrowTold = false;

const alive = () => body !== null && body.state !== "dead";
const guards = () => g.enemies.filter((e) => e !== body);
const knowsFury = () => campaignStore().get().engine.flags["song.fury.learned"] === true;
const event = (text: string) => { g.events.push(text); if (g.events.length > 30) g.events.shift(); };

/** Kutsutaan kohtauksen alussa ja uudella yrityksellä. */
export function resetKouranen() {
  if (!runs.length) runs = CAMP_FIRES.map(() => ({ view: new FireRunView(), run: null, clock: 0, launched: false, turned: false, noticed: false, hit: new Set() }));
  for (const r of runs) { r.run = null; r.view.clear(); r.hit.clear(); }
  for (const pit of pits) { pit.readyAt = 0; campFireStrength[pit.id as keyof typeof campFireStrength] = 1; }
  body = casting = long = post = null;
  duel = false;
  hurtAt = -99;
  fireTold = 0;
  arrowTold = false;
  clearManaVerses();
}

export const KOURANEN_LOOK: FighterLook = { character: "pohja", build: "kouranen", loadout: "sword", axe: "parta" };

export function spawnKouranen(pos: THREE.Vector3): Actor {
  const e = addEnemy({
    name: t("enemy.kouranen"), look: KOURANEN_LOOK,
    level: 0, rank: 5, hpScale: KOURANEN.hpScale, story: true,
  }, pos);
  e.ai!.caster = steer;
  body = e;
  lastHp = e.hp;
  nextCast = g.gameTime + KOURANEN.firstCast;
  nextLong = 0;
  return e;
}

export function beginKouranenDuel() {
  duel = true;
  nextCast = Math.min(nextCast, g.gameTime + 3);
}

// ---------- tuli ----------

function launch(target: { x: number; z: number }, turned = false): ActiveRun | null {
  const slot = runs.find((r) => !r.view.busy);
  const pit = pickPit(pits, target, g.gameTime);
  if (!slot || !pit) return null;
  slot.run = planFireRun(pit, target);
  slot.clock = turned ? FIRE_RUN.warn : 0;
  slot.launched = slot.noticed = false;
  slot.turned = turned;
  slot.hit.clear();
  slot.view.start(slot.run);
  pit.readyAt = Infinity;   // varattu; lepo alkaa, kun tuli lähtee
  return slot;
}

function abort(r: ActiveRun) {
  const pit = pits.find((p) => p.id === r.run?.pit);
  if (pit) pit.readyAt = g.gameTime;
  r.run = null;
  r.view.cancel();
}

function burn(a: Actor, r: ActiveRun) {
  const run = r.run!, hero = a === g.player;
  r.hit.add(a);
  if (r.turned) {
    a.hp = Math.max(1, a.hp - a.stats.maxHp * KOURANEN.turnedDamage);
  } else {
    const shielded = !!a.shield && a.state === "block" && shieldFacesFire(run, a.yaw);
    a.hp -= (hero ? FIRE_RUN.heroDamage : FIRE_RUN.warriorDamage) * (shielded ? FIRE_RUN.shield : 1) * a.stats.damageTaken;
    if (shielded) wearShield(a, 1);
    if (!shielded && a.state !== "rooted" && a.state !== "stagger" && g.gameTime >= a.staggerFreeUntil && a.hp > 0) {
      setState(a, "stagger");
      a.stateTime = COMBAT.staggerTime - COMBAT.hitStagger;
    }
    event(`tuli:${hero ? "pelaaja" : "soturi"}${shielded ? "+kilpi" : ""}`);
  }
  a.calmTime = 0;
  sfx.pain();
  emitSparks(new THREE.Vector3(a.pos.x, a.pos.y + 0.7, a.pos.z), 26, 3.4);
  if (hero) {
    flash("#e36b2c", 0.4);
    fx.shake = Math.max(fx.shake, 0.22);
    if (songState) interruptSong();
  }
  if (a.hp <= 0) killActor(a);
}

function stepRun(r: ActiveRun, dt: number) {
  const run = r.run;
  if (run) {
    r.clock += dt;
    if (!r.turned && !r.noticed && r.clock >= FIRE_RUN.warn - FIRE_RUN.warriorNotice) {
      r.noticed = true;
      // Soturit huomaavat juovan vasta viime hetkellä. Suossa tai lyönnissä oleva ei ehdi pois.
      for (const e of guards()) {
        if (!e.ai || !inFireRun(run, e.pos, e.radius + 0.3)) continue;
        const side = runCoords(run, e.pos).side >= 0 ? 1 : -1;
        e.ai.flee = { x: run.dir.z * side, z: -run.dir.x * side, until: g.gameTime + FIRE_RUN.warriorNotice + 0.35 };
      }
    }
    if (!r.launched && r.clock >= FIRE_RUN.warn) {
      r.launched = true;
      if (casting === r) casting = null;
      const pit = pits.find((p) => p.id === run.pit);
      if (pit) pit.readyAt = g.gameTime + FIRE_RUN.pitRest;
      sfx.fireRush();
      fx.shake = Math.max(fx.shake, 0.1);
    }
    const front = fireFront(run, r.clock);
    if (front > 0 && !fireDone(run, r.clock)) {
      for (const a of r.turned ? (body ? [body] : []) : [g.player, ...guards()]) {
        if (a.state === "dead" || r.hit.has(a) || !inFireRun(run, a.pos, a.radius)) continue;
        if (runCoords(run, a.pos).along <= front) burn(a, r);
      }
    }
    if (fireDone(run, r.clock)) r.run = null;
  } else r.clock += dt;
  r.view.update(dt, r.clock, g.gameTime);
}

function castFire() {
  const r = launch(g.player.pos);
  nextCast = g.gameTime + (r ? (duel ? KOURANEN.duelEvery : KOURANEN.castEvery) + Math.random() * 1.5 : 1);
  if (!r) return;
  casting = r;
  sfx.fireKindle(FIRE_RUN.warn);
  event("kouranen:tuli");
  if (fireTold++ < 2) showMsg(t("kouranen.fire"), t("kouranen.fireSub"), 2.6);
}

// ---------- pitkä laulu ----------

function endLong() {
  long = null;
  nextLong = g.gameTime + KOURANEN.longEvery;
  nextCast = Math.max(nextCast, g.gameTime + 4);
  clearManaVerses();
}

function heroFree() {
  const s = g.player.state;
  return !songState && !choosing && (s === "idle" || s === "block" || s === "recovery" || s === "windup" || s === "weapon-switch");
}

function stepLong(dt: number) {
  if (!long) return;
  long.clock += dt;
  updateManaVerses(dt, long.phase === "sing" ? Math.min(0.8, long.clock / KOURANEN.sing) : 0.15);
  if (long.phase === "raise" && long.clock >= KOURANEN.raise) {
    if (duel && knowsFury()) {
      if (!heroFree()) return;          // odottaa horjahduksen tai väistön loppuun
      long.phase = "answer";
      clearInputs();
      cancelDraw();
      startSong("fury");
      return;
    }
    long.phase = "sing";
    long.clock = 0;
  }
  if (long.phase !== "sing") return;
  if (long.verses < FIRE_VERSES.length && long.clock >= long.verses * (KOURANEN.sing / FIRE_VERSES.length)) {
    dropVerse(FIRE_VERSES[long.verses], long.verses++);
  }
  if (long.clock < KOURANEN.sing || songState || choosing) return;
  // Laulu valmistui: jokainen valmis nuotio lähettää tulensa.
  for (let i = 0; i < pits.length; i++) launch(g.player.pos);
  sfx.fireKindle(FIRE_RUN.warn);
  showMsg(t("kouranen.longFalls"), t("kouranen.fireSub"), 2.4);
  event("kouranen:pitkä:valmis");
  endLong();
}

/** Tuli kääntyi laulajaansa: viimeinen isku jää silti aseelle. */
function turnFire() {
  const e = body;
  if (!e) return;
  const r = launch(e.pos, true);
  if (!r) e.hp = Math.max(1, e.hp - e.stats.maxHp * KOURANEN.turnedDamage);
  setState(e, "stagger");
  e.stateTime = COMBAT.staggerTime - KOURANEN.turnedStagger;
  lastHp = e.hp;
  fx.shake = Math.max(fx.shake, 0.25);
  event("kouranen:tuli kääntyi");
  showMsg(t("kouranen.duelWon"), t("kouranen.duelWonSub"), 3);
}

// ---------- liike ja päätökset ----------

const standable = (x: number, z: number) => walkableDepth(LAYOUT, x, z) > 0.7 && clearOfFires(x, z, 1.1) && world.collision.discFree(x, z, 0.5);

/** Tekoälyn koukku (ai.ts): true = Kouranen laulaa tai pysyttelee sotureidensa takana, eikä taistele lähellä. */
function steer(e: Actor, dt: number): boolean {
  if (e.state !== "idle") return false;
  const p = g.player.pos, d = p.distanceTo(e.pos);
  const face = () => { e.yaw = turnToward(e.yaw, bearing(e.pos, p), e.stats.turnSpeed * DEG * dt); };
  if (casting || long) { e.moveSpeed = 0; face(); return true; }
  if (e.hp <= e.stats.maxHp * KOURANEN.longAt && g.gameTime >= nextLong && !songState && !runs.some((r) => r.run)) {
    long = { phase: "raise", clock: 0, verses: 0 };
    sfx.fireKindle(KOURANEN.raise);
    showMsg(t("kouranen.long"), t(knowsFury() ? "kouranen.longAnswer" : "kouranen.longStrike"), 3);
    event("kouranen:pitkä");
    return true;
  }
  const near = d < KOURANEN.meleeRange;
  // Laulun aikana uusia tulia ei syty: laulava sankari ei voisi väistää.
  const ready = g.gameTime >= nextCast && !songState && !choosing;
  if (ready && d < FIRE_RUN.maxLength && (!near || (duel && g.gameTime > nextCast + 3))) {
    castFire();
    if (casting) { e.moveSpeed = 0; return true; }
  }
  if (duel || near) return false;
  if (g.gameTime >= postAt) {
    postAt = g.gameTime + 0.35;
    post = louhiPost(p, guards().map((o) => ({ x: o.pos.x, z: o.pos.z })), { x: e.pos.x, z: e.pos.z }, standable);
  }
  const here = { x: e.pos.x, z: e.pos.z };
  const goal = post && Math.hypot(post.x - here.x, post.z - here.z) > 0.7 ? e.ai?.guide?.(e, post) ?? orbitPoint(p, here, post) : null;
  if (goal) moveActor(e, new THREE.Vector3(goal.x - here.x, 0, goal.z - here.z).normalize(), e.stats.moveSpeed * 0.8, dt);
  else e.moveSpeed = 0;
  face();
  return true;
}

/** Joka askeleella: osuma katkaisee laulun, tulijuovat etenevät ja nuotiot syttyvät uudelleen. */
export function updateKouranen(dt: number) {
  const e = body;
  if (e && alive()) {
    const hurt = e.hp < lastHp - 0.01;
    if (hurt) hurtAt = g.gameTime;
    lastHp = e.hp;
    const broken = hurt || e.state === "stagger" || e.state === "rooted";
    if (broken && casting) {
      abort(casting);
      casting = null;
      nextCast = g.gameTime + 4;
      showMsg(t("kouranen.interrupted"), "", 1.4);
      event("kouranen:katkesi");
    }
    if (broken && long && long.phase !== "answer") {
      showMsg(t("kouranen.longBroken"), "", 1.8);
      event("kouranen:pitkä:katkesi");
      endLong();
    }
    if (e.ai) e.ai.casting = !!casting || !!long;
    stepLong(dt);
  } else if (casting || long) {
    if (casting) abort(casting);
    casting = null;
    long = null;
    clearManaVerses();
  }
  for (const r of runs) stepRun(r, dt);
  for (const pit of pits) campFireStrength[pit.id as keyof typeof campFireStrength] = pitStrength(pit.readyAt, g.gameTime);
}

// ---------- laulu ja nuolet ----------

export function kouranenSongPattern(songId: SongId): SongPattern {
  const e = body;
  if (!e || !alive()) return {};
  const answering = songId === "fury" && long !== null;
  const silenced = g.gameTime - hurtAt < KOURANEN.silencedFor || e.state === "rooted" || e.state === "stagger";
  const rival = rivalRunes({ long: answering, duel, silenced });
  return rival ? { rival } : {};
}

export function kouranenSongStart(songId: SongId) {
  if (songId === "fury" && long && alive()) long.phase = "answer";
}

export function kouranenSongEnd(songId: SongId, success: boolean) {
  if (songId !== "fury" || !long || long.phase !== "answer" || !alive()) return;
  if (success) { endLong(); turnFire(); return; }
  long.phase = "sing";
  long.clock = 0;
  showMsg(t("kouranen.duelLost"), t("kouranen.duelLostSub"), 3);
}

/** Soturien takaa Kouranen näkee kaukaa ammutut nuolet ja polttaa ne ilmassa. */
export function kouranenBurnsArrow(from: { x: number; z: number }, at: { x: number; y: number; z: number }): boolean {
  const e = body;
  if (!e || !alive() || e.state === "stagger" || e.state === "rooted" || !guards().length) return false;
  if (Math.hypot(from.x - e.pos.x, from.z - e.pos.z) < KOURANEN.arrowRange || Math.hypot(at.x - e.pos.x, at.z - e.pos.z) > 2.2) return false;
  emitSparks(new THREE.Vector3(at.x, at.y, at.z), 34, 2.6);
  sfx.fireRush(0.35);
  event("kouranen:nuoli paloi");
  if (!arrowTold) { arrowTold = true; showMsg(t("kouranen.arrowBurn"), t("kouranen.arrowBurnSub"), 3); }
  return true;
}

export const KOURANEN_CALLS: readonly TextKey[] = ["kouranen.call", "kouranen.call.2"];

/** Savutestit. */
export function kouranenDebug() {
  return {
    hp: body ? Math.round(body.hp) : null, state: body?.state ?? null, duel, casting: !!casting, long: long ? { ...long } : null,
    runs: runs.map((r) => r.run ? { pit: r.run.pit, clock: +r.clock.toFixed(2) } : null), fires: { ...campFireStrength },
  };
}
export function kouranenTest(what: "fire" | "long") {
  if (!body) return;
  if (what === "fire") castFire();
  else { body.hp = lastHp = Math.min(body.hp, body.stats.maxHp * KOURANEN.longAt); nextLong = 0; }
}
