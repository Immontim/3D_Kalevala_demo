// Soturi reagoi näkyvään jännitykseen ja käyttää maaston suojaa lähestyessään.
import * as THREE from "three";
import { angleBetween, exhausted } from "../combat";
import type { CircleCollider } from "../collision";
import { coverApproach, COVER_APPROACH } from "../coverApproach";
import { terrainLineOfSight } from "../esker";
import { sceneLayout, walkableDepth, type Vec2 } from "../sceneLayout";
import { ARENA, groundHeight } from "../world";
import { setState, type Actor } from "./actor";
import { bearing } from "./camera";
import { hunt, playerAimingBow } from "./hunt";
import { moveActor } from "./melee";
import { aim, g } from "./state";
import { world } from "./view";

const LAYOUT = sceneLayout(ARENA);
const AIM_ARC = Math.PI / 5;
const SIGHT_RANGE = 24;
const SAFE_DISTANCE = 4;
const ARM_HEIGHT = 1.32;

export function newArrowDefense() {
  return {
    nextSightAt: 0, visibleThreat: false, lastDrawAt: -Infinity,
    guardAt: -1, guard: false, guardAgainAt: 0,
    cover: null as Vec2 | null, coverUntil: -1, coverAgainAt: 0,
    sideUntil: -1, sideAgainAt: 0, side: 1,
  };
}

function blocksSight(from: Vec2, fromHeight: number, to: Vec2, toHeight: number) {
  return world.collision.firstProjectileHit(
    from.x, groundHeight(from.x, from.z) + fromHeight, from.z,
    to.x, groundHeight(to.x, to.z) + toHeight, to.z,
  );
}

function observeBow(e: Actor, dist: number, d: ReturnType<typeof newArrowDefense>) {
  if (dist > SIGHT_RANGE || !playerAimingBow()) {
    d.visibleThreat = false;
    d.nextSightAt = 0;
    return;
  }
  if (g.gameTime >= d.nextSightAt) {
    const p = g.player.pos;
    const facesPlayer = Math.abs(angleBetween(e.yaw, bearing(e.pos, p))) < Math.PI / 2;
    const aimedNear = Math.abs(angleBetween(aim.yaw, bearing(p, e.pos))) < AIM_ARC;
    d.visibleThreat = facesPlayer && aimedNear
      && terrainLineOfSight(groundHeight, e.pos.x, e.pos.z, 1.55, p.x, p.z, 1.45)
      && !blocksSight(e.pos, 1.55, p, 1.45);
    d.nextSightAt = g.gameTime + 0.12;
  }
  if (d.visibleThreat && hunt.drawing && hunt.draw > 0.08) d.lastDrawAt = g.gameTime;
}

/** Käsittelee jousen vuoksi nostettua kilpeä. Muu torjunta pysyy tavallisessa taistelulogiikassa. */
export function moveArrowGuard(e: Actor, dist: number, toward: THREE.Vector3, dt: number, holdingForArcher: boolean): boolean {
  const d = e.ai!.arrowDefense;
  observeBow(e, dist, d);
  if (e.state !== "block") d.guard = false;
  const valid = e.shield && !exhausted(e.stamina) && g.player.state !== "dead";
  if (d.guard) {
    if (!valid || e.stateTime > 1.7 || (e.stateTime > 0.3 && (dist < 2.45 || g.gameTime - d.lastDrawAt > 0.62))) {
      setState(e, "idle");
      d.guard = false;
      d.guardAgainAt = g.gameTime + 0.48;
      return false;
    }
    const move = toward.clone().setY(0).normalize();
    moveActor(e, move, dist > 1.95 && !holdingForArcher ? e.stats.moveSpeed * 0.63 : 0, dt);
    return true;
  }
  if (!valid || e.state !== "idle" || e.ai!.reorient || dist < 2.8 || g.gameTime - d.lastDrawAt > 0.27) {
    d.guardAt = -1;
    return false;
  }
  if (g.gameTime < d.guardAgainAt) return false;
  if (d.guardAt < 0) d.guardAt = g.gameTime + 0.14 + Math.random() * 0.16;
  if (g.gameTime < d.guardAt) return false;
  d.guardAt = -1;
  d.guard = true;
  e.ai!.attackAt = -1;
  e.ai!.blockAt = -1;
  e.stance = "overhead";
  e.blockStart = -99; // Vain jousen laukaukseen reagoiva puolustus; ei lähitaistelun täydellistä torjuntaa.
  setState(e, "block");
  moveActor(e, toward.clone().setY(0).normalize(), holdingForArcher ? 0 : e.stats.moveSpeed * 0.63, dt);
  return true;
}

export function routeClear(e: Actor, dest: Vec2) {
  const dx = dest.x - e.pos.x, dz = dest.z - e.pos.z;
  const steps = Math.ceil(Math.hypot(dx, dz) / 0.5);
  for (let i = 1; i <= steps; i++) {
    if (walkableDepth(LAYOUT, e.pos.x + dx * i / steps, e.pos.z + dz * i / steps) < e.radius + 0.1) return false;
  }
  return !world.collision.moveDisc(e.pos.x, e.pos.z, dx, dz, e.radius + 0.04, "stop").hit;
}

function findCover(e: Actor) {
  const p = g.player.pos;
  const candidates = world.collision.movementObstaclesNear(e.pos.x, e.pos.z, COVER_APPROACH.reach)
    .filter((c): c is CircleCollider => c.kind === "circle" && c.radius >= 0.26 && /^prop:(pine_|spruce_[ab]|birch_|rock_)/.test(c.id));
  return coverApproach(e.pos, p, e.radius, candidates, (to) => routeClear(e, to),
    (to, obstacle) => blocksSight(p, ARM_HEIGHT, to, 1.02)?.collider.id === obstacle.id);
}

export function approachUnderBow(e: Actor, dist: number, forward: THREE.Vector3, movement: THREE.Vector3) {
  const d = e.ai!.arrowDefense;
  if (e.shield || dist < SAFE_DISTANCE || e.ai!.arriveUntil >= 0 || e.ai!.resting) {
    d.cover = null;
    return;
  }
  if (d.cover) {
    const gap = Math.hypot(d.cover.x - e.pos.x, d.cover.z - e.pos.z);
    if (gap > 0.26 && g.gameTime < d.coverUntil) {
      movement.set(d.cover.x - e.pos.x, 0, d.cover.z - e.pos.z).normalize();
      return;
    }
    d.cover = null;
    // Suojan taakse päästyään jatkaa sen laitaa pitkin, jottei pysähdy tai juokse suoraan kiveen.
    d.sideUntil = g.gameTime + 0.9;
    d.sideAgainAt = d.sideUntil + 0.35;
  }
  if (d.visibleThreat && g.gameTime >= d.coverAgainAt) {
    d.cover = findCover(e);
    d.coverAgainAt = g.gameTime + 0.48;
    if (d.cover) {
      d.coverUntil = g.gameTime + 2.5;
      d.side = Math.sign(forward.z * (d.cover.x - e.pos.x) - forward.x * (d.cover.z - e.pos.z)) || e.ai!.strafeDir;
      movement.set(d.cover.x - e.pos.x, 0, d.cover.z - e.pos.z).normalize();
      return;
    }
  }
  if (d.visibleThreat && g.gameTime >= d.sideAgainAt) {
    d.side = Math.random() < 0.5 ? -1 : 1;
    d.sideUntil = g.gameTime + 0.25 + Math.random() * 0.32;
    d.sideAgainAt = d.sideUntil + 0.45 + Math.random() * 0.55;
  }
  if (g.gameTime < d.sideUntil) {
    const side = new THREE.Vector3(forward.z, 0, -forward.x).multiplyScalar(d.side);
    const step = new THREE.Vector3().copy(movement).addScaledVector(side, 0.85);
    const goal = e.pos.clone().addScaledVector(step, 0.85);
    if (routeClear(e, goal)) movement.copy(step);
    else if (routeClear(e, e.pos.clone().addScaledVector(side, 0.85))) movement.copy(side);
    else {
      const other = step.addScaledVector(side, -1.7);
      if (routeClear(e, e.pos.clone().addScaledVector(other, 0.85))) {
        d.side *= -1;
        movement.copy(other);
      }
    }
  }
}
