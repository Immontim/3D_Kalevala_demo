import { Vector3 } from "three";
import { ambushWeaponKind } from "../ambush";
import { turnToward } from "../combat";
import { t } from "../i18n";
import { pickTarget, TALK_ZONE } from "../interact";
import { MERCY_MOTION } from "../mercyMotion";
import { considerMercy } from "../morale";
import { NavGrid, type Point } from "../navGrid";
import { nearestExit, walkableDepth } from "../sceneLayout";
import { ARENA, LAYOUT } from "../world";
import { COUNTERS } from "../world/registry";
import { withCounterAdded } from "../world/state";
import { removeActor, setState, type Actor } from "./actor";
import { talkToPrisoner } from "./dialogue";
import { currentBand } from "./enemies";
import { showMsg } from "./hud";
import { killActor, moveActor } from "./melee";
import { grantPrisonerLoot, registerExecutionLoot, updateGearCover } from "./mercyLoot";
import { rescuePathX, rescueSceneFor } from "./rescueScene";
import { g } from "./state";
import { campaignStore, isCampaignVisit } from "./store";
import { world } from "./view";

export function checkMorale(roll = Math.random) {
  if (g.enemies.length !== 1 || g.prisoner || g.gameOver || g.encounter.bystander) return;
  const a = g.enemies[0];
  if (a.fighter.look.build === "kouranen" || a.state === "dead") return;
  const fame = campaignStore().get().engine.counters["warrior.praise"] ?? 0;
  if (!considerMercy(currentBand(), a.hp, a.base.maxHp, fame, roll)) return;
  // Ei enää tekoälyn, laulujen tai liittolaisten kohde. Pelastus ratkeaa nyt,
  // mutta seuraava aalto saa alkaa vasta valan tai surman jälkeen.
  const bow = a.ai?.bow;
  a.mercy = { time: 0, release: null, captured: false, weapon: bow?.active ? "bow" : ambushWeaponKind(a.fighter.look) };
  setState(a, "idle");
  a.graceUntil = -1;
  a.bogDot = null;
  a.rootTime = 0;
  a.moveSpeed = 0;
  g.prisoner = a;
  g.enemies.pop();
  if (!g.encounter.waitForMercy) g.encounter.onEnemyDown(a);
  showMsg(t("mercy.plea"), t("mercy.hint"), 5);
}

export function approachPrisoner(from: Point & { yaw: number }) {
  const a = g.prisoner;
  if (!a?.mercy || a.mercy.captured || a.mercy.time < MERCY_MOTION.kneel) return false;
  if (!pickTarget(from, [{ id: "prisoner", name: a.name, x: a.pos.x, z: a.pos.z }], TALK_ZONE)) return false;
  const m = a.mercy;
  m.captured = talkToPrisoner(() => {
    if (g.prisoner !== a || m.release !== null) return;
    m.release = 0;
    g.prisoner = null;
    g.departing.push(a);
    routes.set(a, escapeRoute(a));
    if (g.encounter.waitForMercy) g.encounter.onEnemyDown(a);
    grantPrisonerLoot(a);
  });
  return m.captured;
}

export function executed(a: Actor) {
  registerExecutionLoot(a);
  const id = "bloodthirst.praise";
  const result = campaignStore().update(state => ({
    ...state, engine: withCounterAdded(state.engine, id, 10, COUNTERS[id].max),
  }));
  showMsg(t(result.ok ? "mercy.blood" : "interact.saveFailed"), "", 2);
}

const routes = new WeakMap<Actor, Point[]>();
const direction = new Vector3();
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

function escapeRoute(a: Actor): Point[] {
  // Polulla palataan vainolaisten tulosuuntaan. Näin vanki jatkaa näkyvissä
  // myös, kun pelaaja on jäänyt seisomaan oman polunsuunsa eteen.
  const exit = ARENA === "ambush" ? LAYOUT.exits.find(e => e.id === "forward")
    : nearestExit(LAYOUT, a.pos.x, a.pos.z)?.exit;
  if (!exit) return [];
  const path: Point[] = [];
  if (ARENA === "ambush") {
    const trail = rescueSceneFor(new URLSearchParams(location.search).get("site"));
    const sign = Math.sign(exit.z - a.pos.z);
    for (let z = a.pos.z + sign * 2; Math.abs(z - a.pos.z) < Math.abs(exit.z - a.pos.z); z += sign * 2) {
      path.push({ x: rescuePathX(trail, z), z });
    }
  }
  path.push(exit);
  // Polulle asti kierretään puut ja rakennukset. Ruudukko vain vapautuksen yhteydessä.
  const to = path[0], from = a.pos;
  const grid = new NavGrid({
    minX: Math.min(from.x, to.x) - 8, maxX: Math.max(from.x, to.x) + 8,
    minZ: Math.min(from.z, to.z) - 8, maxZ: Math.max(from.z, to.z) + 8,
    cell: 0.9, sample: 0.32,
    free: (x, z) => Math.hypot(x - g.player.pos.x, z - g.player.pos.z) > a.radius + g.player.radius + 0.1
      && walkableDepth(LAYOUT, x, z) >= a.radius && world.collision.discFree(x, z, a.radius),
  });
  const approach = grid.path(from, to);
  if (approach) path.splice(0, 1, ...approach);
  path.push({ x: exit.x + 12 * Math.sin(exit.yaw), z: exit.z + 12 * Math.cos(exit.yaw) });
  return path;
}

export function updateMercy(dt: number) {
  updateGearCover(dt);
  const a = g.prisoner;
  if (a?.mercy) {
    const m = a.mercy;
    m.time += dt;
    if (m.time < MERCY_MOTION.back) {
      const p = g.player.pos;
      a.yaw = turnToward(a.yaw, Math.atan2(p.x - a.pos.x, p.z - a.pos.z), dt * 6);
      moveActor(a, direction.set(-Math.sin(a.yaw), 0, -Math.cos(a.yaw)), 2 * Math.sin(Math.PI * m.time / MERCY_MOTION.back), dt);
    } else a.moveSpeed = 0;
  }
  for (let i = g.departing.length - 1; i >= 0; i--) {
    const runner = g.departing[i];
    const m = runner.mercy!;
    m.release = (m.release ?? 0) + dt;
    if (m.release < MERCY_MOTION.run) continue;
    const path = routes.get(runner)!;
    while (path.length && distance(runner.pos, path[0]) < 0.5) path.shift();
    if (!path.length || m.release > 40) {
      g.departing.splice(i, 1);
      removeActor(runner);
      continue;
    }
    const target = Math.atan2(path[0].x - runner.pos.x, path[0].z - runner.pos.z);
    runner.yaw = turnToward(runner.yaw, target, 8 * dt);
    const speed = 5.2 * Math.min(1, (m.release - MERCY_MOTION.run) * 3) * Math.max(0, Math.cos(target - runner.yaw));
    moveActor(runner, direction.set(Math.sin(runner.yaw), 0, Math.cos(runner.yaw)), speed, dt);
  }
}

/** Suora harjoitusavaus ei koske kampanjaan. */
export function mercyPractice() {
  const params = new URLSearchParams(location.search);
  if (params.get("return") === "map" || isCampaignVisit() || ARENA !== "ambush" || params.get("mercy") !== "1") return;
  if (g.enemies.length < 2) return;
  g.playerEngaged = true;
  for (const e of g.enemies.slice(1)) { e.hp = 0; killActor(e); }
  const a = g.enemies[0], p = g.player;
  a.pos.copy(p.pos).add(direction.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)));
  a.yaw = p.yaw + Math.PI;
  a.hp = a.base.maxHp / 2;
  checkMorale(() => 0);
}
