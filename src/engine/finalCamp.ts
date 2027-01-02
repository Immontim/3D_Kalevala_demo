// Vainolaisten pääleiri: portti, heräävä leiri, viimeiset soturit, kaksintaistelu Kourasen kanssa ja siskon
// vapautus. Kulku on puhtaassa tilakoneessa (src/finalCamp.ts), tietäjän tuli ja laulu engine/kouranen.ts:ssä.
import type { FighterLook } from "../fighter";
import * as THREE from "three";
import { angleBetween, WAVES } from "../combat";
import { CAMP_GROUPS, FINAL_CAMP, LAST_FIRST, createCampState, stepCamp, type CampEffect, type CampEvent, type CampFighter, type CampGroup, type CampState } from "../finalCamp";
import { clipVillager } from "../folk";
import { t, type TextKey } from "../i18n";
import type { CampaignState } from "../map/campaign";
import { NavGrid, type Point } from "../navGrid";
import { AWAKE_SPOTS, CAMP_BOUNDS, clearOfFires, GUARD_SPOTS, KOURANEN_SPOT, houseDoor, houseOf } from "../raiderCampLayout";
import { walkableDepth } from "../sceneLayout";
import { campSisterAt, groundHeight, LAYOUT, sisterState } from "../world";
import { withFlag } from "../world/state";
import type { Actor } from "./actor";
import { $ } from "./dom";
import { addEnemy } from "./enemies";
import type { Encounter } from "./encounter";
import { setOpacity } from "./exit";
import { putWeaponAway } from "./hero";
import { showMsg } from "./hud";
import {
  beginKouranenDuel, kouranenBurnsArrow, KOURANEN_CALLS, kouranenDebug, kouranenSongEnd, kouranenSongPattern, kouranenSongStart, resetKouranen,
  spawnKouranen, updateKouranen,
  KOURANEN_LOOK,
} from "./kouranen";
import { lerpAngle } from "./melee";
import { markCampGroup } from "./mercyLoot";
import type { Pickable } from "./sceneItems";
import { aim, fx, g, sfx } from "./state";
import { campaignStore } from "./store";
import { finishVictory } from "./victory";
import { world } from "./view";

type FlagId = "camp.awake" | "camp.cleared";

/** Siskon sanat ja leirin jättäminen: [teksti, näkyvissä (s)]. */
const RESCUE_LINES: readonly (readonly [TextKey, number])[] = [["sister.greet", 3.8], ["sister.mother", 6.8], ["sister.leave", 2.6]];
const RESCUE_FADE = 1.6;

let state: CampState = createCampState("guarded");
/** Voitetun matkan jälkeen leiri on tyhjä. */
let won = false;
let roles = new Map<Actor, CampFighter>();
/** Epäonnistunut tallennus yritetään uudelleen. */
let unsaved: FlagId[] = [];
let retryAt = 0;
/** Kameran kierto sankarin takaa sivulle (rad) ja kierron kesto (s). */
const RESCUE_ORBIT = 1.1, RESCUE_TURN = 1.8;
let rescue: { clock: number; line: number; nextAt: number; done: boolean; look: number } | null = null;

export function configureFinalCamp(campaign: CampaignState) {
  won = campaign.engine.flags["campaign.won"] === true;
  sisterState.here = !won;
}

// ---------- reitit ----------

let nav: NavGrid | null = null;
const routes = new WeakMap<Actor, { at: number; path: Point[] | null }>();
const REPLAN = 0.6;

function navGrid() {
  if (nav) return nav;
  const xs = CAMP_BOUNDS.map((p) => p.x), zs = CAMP_BOUNDS.map((p) => p.z);
  nav = new NavGrid({
    minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs), cell: 0.9, sample: 0.3,
    free: (x, z) => walkableDepth(LAYOUT, x, z) > 0.45 && clearOfFires(x, z) && world.collision.discFree(x, z, 0.42),
  });
  return nav;
}

/** Reittipiste kodan, murroksen tai nuotion ohi; null, kun kohteeseen pääsee suoraan. */
function guide(e: Actor, to: { x: number; z: number }): Point | null {
  const from = { x: e.pos.x, z: e.pos.z };
  let route = routes.get(e);
  if (!route || g.gameTime >= route.at) {
    const path = navGrid().segmentFree(from, to) ? null : navGrid().path(from, { x: to.x, z: to.z });
    route = { at: g.gameTime + REPLAN + Math.random() * 0.2, path };
    routes.set(e, route);
  }
  const path = route.path;
  while (path && path.length > 1 && Math.hypot(path[0].x - from.x, path[0].z - from.z) < 0.5) path.shift();
  return path && path.length > 1 ? path[0] : null;
}

// ---------- väki ----------

function place(spot: Point): THREE.Vector3 {
  const free = world.collision.depenetrateDisc(spot.x, spot.z, 0.45);
  return new THREE.Vector3(free.x, groundHeight(free.x, free.z), free.z);
}

function warriorName(group: CampGroup, index: number): TextKey {
  const w = CAMP_GROUPS[group][index];
  return w.bowArrows ? "enemy.pohjaBow" : w.loadout === "spear" ? "enemy.pohjaSpear" : w.loadout === "sword_shield" ? "enemy.pohjaShield" : "enemy.pohja";
}

const campLook = ({ bowArrows: _bow, rank: _rank, ...look }: (typeof CAMP_GROUPS)[CampGroup][number]): FighterLook =>
  ({ helmet: true, ringMail: true, greaves: true, ...look });

/** Ryhmän soturit paikoilleen; `from` = ensimmäinen tuleva jäsen, ja paikkoja on yhtä monta kuin tulijoita. */
function spawnGroup(group: CampGroup, spots: readonly Point[], lurk = 0, from = 0) {
  spots.forEach((spot, n) => {
    const i = from + n, member = CAMP_GROUPS[group][i];
    if (!member) return;
    const { bowArrows, rank } = member;
    const e = addEnemy({ name: t(warriorName(group, i)), look: campLook(member), level: 0, rank, story: true, bowArrows }, place(spot));
    e.ai!.guide = guide;
    e.ai!.lurk = lurk;
    // Leirissä kilpisoturi hyökkää heti eikä jää odottamaan toisen kodan jousimiestä.
    e.ai!.archerSupportBroken = !bowArrows;
    roles.set(e, group);
    markCampGroup(e, group);
  });
}

function bringKouranen(spot: Point, lurk = 0) {
  const e = spawnKouranen(place(spot));
  e.ai!.guide = guide;
  e.ai!.lurk = lurk;
  roles.set(e, "kouranen");
}

const doorOf = (who: Parameters<typeof houseOf>[0]) => houseDoor(houseOf(who)).door;

// ---------- kulku ----------

function remember(flag: FlagId) {
  if (campaignStore().get().engine.flags[flag] === true) return;
  if (campaignStore().update((s) => ({ ...s, engine: withFlag(s.engine, flag, true) })).ok) return;
  unsaved.push(flag);
  retryAt = g.realTime + 2;
  showMsg(t("camp.saveFailed"), "", 2);
}

function breather() {
  const p = g.player;
  p.hp = Math.min(p.stats.maxHp, p.hp + WAVES.restHp);
  p.stamina = Math.min(p.stats.maxStamina, p.stamina + WAVES.restStamina);
}

function apply(effects: readonly CampEffect[]) {
  for (const effect of effects) {
    switch (effect.kind) {
      case "alarm":
        for (const e of g.enemies) if (e.ai) e.ai.lurk = 0;
        sfx.horn();
        showMsg(t("camp.alarm"), t("camp.alarmSub"), 3);
        break;
      case "wake":
        remember("camp.awake");
        spawnGroup("hard", [doorOf(0), doorOf(1)]);
        bringKouranen(doorOf("kouranen"));
        sfx.drum(0.9);
        fx.shake = Math.max(fx.shake, 0.08);
        showMsg(t("camp.wake"), t("camp.wakeSub"), 3.4);
        break;
      case "last":
        spawnGroup("last", [doorOf(2), doorOf(3)]);
        sfx.horn();
        showMsg(t("camp.last"), t("camp.lastSub"), 3);
        break;
      case "late":
        spawnGroup("last", [doorOf(0)], 0, LAST_FIRST);
        showMsg(t("camp.late"), "", 2);
        break;
      case "breather":
        breather();
        break;
      case "duel":
        beginKouranenDuel();
        showMsg(t(KOURANEN_CALLS[Math.floor(Math.random() * KOURANEN_CALLS.length)]), t("camp.duelSub"), 4);
        break;
      case "silence":
        remember("camp.cleared");
        showMsg(t("camp.silence"), t("camp.silenceSub"), 5);
        break;
    }
  }
}

function step(event: CampEvent) {
  const out = stepCamp(state, event);
  state = out.state;
  apply(out.effects);
}

function gateDistance() {
  let best = Infinity;
  for (const [e, role] of roles) if (role === "gate" && e.state !== "dead") best = Math.min(best, e.pos.distanceTo(g.player.pos));
  return best;
}
function gateProvoked() {
  for (const [e, role] of roles) if (role === "gate" && (e.state === "dead" || e.ai?.lurk === 0)) return true;
  return false;
}

// ---------- siskon vapautus ----------

export function finalCampPickables(): Pickable[] {
  if (won || rescue || state.phase !== "silent") return [];
  const at = campSisterAt();
  return [{
    id: "camp:sister", x: at.x, y: groundHeight(at.x, at.z) + 0.75, z: at.z, radius: 1.1,
    label: t("camp.sister"), prompt: t("camp.freeSister"), room: () => true, fullText: "",
    take() {
      const seconds = clipVillager("sisko")?.perform("vapautuu", "seisoo") ?? 0;
      rescue = { clock: 0, line: 0, nextAt: Math.max(1.2, seconds * 0.8), done: false, look: rescueLook() };
      return true;
    },
  }];
}

/** Kameran suunta vapautuksessa: vinosti sivulta, jottei sankari peitä siskoa. Oikea sivu on avoin, vasemmalla on vuotaseinä. */
function rescueLook() {
  const at = campSisterAt(), p = g.player.pos;
  const side = angleBetween(at.yaw, Math.atan2(p.x - at.x, p.z - at.z));
  return at.yaw + side + (side > 0.35 ? -RESCUE_ORBIT : RESCUE_ORBIT) + Math.PI;
}

/** Kääntää kameran sivulle vapautuksen alussa. Sankari katsoo siskoa, kunnes pelaaja lähtee liikkeelle. */
function aimRescue(r: { clock: number; look: number }, realDt: number) {
  const at = campSisterAt(), p = g.player;
  if (r.clock < RESCUE_TURN) aim.yaw = lerpAngle(aim.yaw, r.look, 1 - Math.exp(-3.5 * realDt));
  if (Math.hypot(p.pos.x - at.x, p.pos.z - at.z) < 1.2) p.yaw = Math.atan2(at.x - p.pos.x, at.z - p.pos.z);
}

function stepRescue(realDt: number) {
  const r = rescue;
  if (!r || r.done) return;
  r.clock += realDt;
  aimRescue(r, realDt);
  if (r.clock > 0.5) putWeaponAway();
  const sister = clipVillager("sisko");
  // Köydet on katkaistu heti: leikkeen alussa sisko hieroo jo ranteitaan.
  if (r.clock > 0.15) { const ropes = sister?.part("koydet"); if (ropes) ropes.visible = false; }
  if (r.line > 0) sister?.turnToward(g.player.pos.x, g.player.pos.z);
  if (r.clock < r.nextAt) {
    if (r.line >= RESCUE_LINES.length) setOpacity(Math.max(0, 1 - (r.nextAt - r.clock) / RESCUE_FADE));
    return;
  }
  if (r.line < RESCUE_LINES.length) {
    const [key, seconds] = RESCUE_LINES[r.line++];
    showMsg(t(key), "", seconds);
    r.nextAt = r.clock + seconds + (r.line >= RESCUE_LINES.length ? RESCUE_FADE : 0.3);
    return;
  }
  setOpacity(1);
  if (finishVictory()) r.done = true;
  else r.nextAt = r.clock + 2;
}

export const finalCamp: Encounter = {
  cast: () => won ? [] : [...Object.values(CAMP_GROUPS).flat().map(campLook), KOURANEN_LOOK],
  waitForMercy: true,
  noShieldRest: true,
  keepCorpses: true,
  get peaceful() { return won || state.phase === "silent"; },

  start() {
    $("wave").textContent = "";
    roles = new Map();
    unsaved = [];
    rescue = null;
    resetKouranen();
    const flags = campaignStore().get().engine.flags;
    state = createCampState(won || flags["camp.cleared"] ? "cleared" : flags["camp.awake"] ? "awake" : "guarded");
    if (state.phase === "waiting") spawnGroup("gate", GUARD_SPOTS, FINAL_CAMP.gateRange);
    if (state.phase === "awake") {
      spawnGroup("hard", AWAKE_SPOTS, FINAL_CAMP.awakeRange);
      bringKouranen(KOURANEN_SPOT, FINAL_CAMP.awakeRange);
    }
    showMsg(t("camp.title"), t(state.phase === "waiting" ? "camp.sub" : state.phase === "awake" ? "camp.awakeSub" : "camp.clearedSub"), 4);
  },

  update(dt, realDt = dt) {
    if (unsaved.length && g.realTime >= retryAt) for (const flag of unsaved.splice(0)) remember(flag);
    if (g.prisoner) return;
    if (g.player.state !== "dead") step({ type: "tick", now: g.gameTime, gateDistance: gateDistance(), provoked: gateProvoked() });
    updateKouranen(dt);
    stepRescue(realDt);
  },

  onEnemyDown(e) {
    const who = roles.get(e);
    if (!who) return;
    roles.delete(e);
    if (who === "kouranen") showMsg(t("kouranen.fallen"), "", 2.4);
    else if (!e.mercy?.captured) showMsg(t("wave.enemyDown"), "", 1.4);
    step({ type: "down", who, now: g.gameTime });
    if (state.alive.gate === 0) remember("camp.awake");
  },

  songPattern: kouranenSongPattern,
  onPlayerSongStart: (songId) => kouranenSongStart(songId),
  onPlayerSongEnd: kouranenSongEnd,
  burnsArrow: kouranenBurnsArrow,
};

/** Savutestit: leirin vaihe ja Kourasen tila. */
export function finalCampDebug() {
  return { ...state, now: +g.gameTime.toFixed(1), fighters: [...roles].map(([e, r]) => ({ r, hp: Math.round(e.hp), s: e.state, x: +e.pos.x.toFixed(1), z: +e.pos.z.toFixed(1) })), rescue, kouranen: kouranenDebug() };
}
/** Kaataa kentällä olevat (tai vain annetun ryhmän), jotta vaiheet voi käydä läpi nopeasti. */
export function finalCampDown(kill: (e: Actor) => void, who?: CampFighter) {
  for (const [e, r] of [...roles]) if (!who || r === who) kill(e);
}
