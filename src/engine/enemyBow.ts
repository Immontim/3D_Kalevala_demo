// Pohjan jousimiehen oma viini, jännitys ja näkyvä laukaisuasento.
import * as THREE from "three";
import { ARCHER_SUPPORT, holdsForArcher, inArrowCorridor } from "../archerSupport";
import { angleBetween } from "../combat";
import { POSES, bowPose } from "../fighter";
import { BOW_TENSION, dropAt, launchSpeed, launchVelocity, type Vec3 } from "../hunt/archery";
import { ARROW_LEN, buildArrow, buildBow } from "../hunt/models";
import { startTension, stepTension, type TensionState } from "../tension";
import { groundHeight } from "../world";
import { type Actor } from "./actor";
import { routeClear } from "./arrowDefense";
import { isAlly, livingAllies } from "./allies";
import { bearing } from "./camera";
import { foeOf } from "./foe";
import { isClearArrowLane, launchArrow } from "./hunt";
import { moveActor } from "./melee";
import { g, sfx } from "./state";
import { world } from "./view";

const BOWMAN = {
  fleeToMelee: 3.8,
  maxDistance: 19,
  aimSettle: 0.26,
  holdBeforeRelease: 0.12,
  maxHold: 0.7,
  rearm: 1.05,
  switchTime: 0.30,
  aimError: 0.16,
};

export function giveEnemyBow(e: Actor, arrows: number) {
  const model = buildBow();
  const nocked = buildArrow();
  nocked.visible = false;
  model.group.add(nocked);
  e.fighter.setBow(model.group);
  e.fighter.setBowMode(true);
  e.fighter.setEquipmentCarry(false, false, true);
  return {
    model, nocked, arrows, active: true, tension: null as TensionState | null,
    readyAt: g.gameTime + 0.5 + Math.random() * 0.45, aim: 0,
    target: null as THREE.Vector3 | null, elev: 0, aimOffset: new THREE.Vector2(),
    shotsFired: 0, supportUntil: g.gameTime + ARCHER_SUPPORT.maxWait,
    sidestep: null as THREE.Vector3 | null, nextLaneSearch: 0,
    dispose() {
      this.active = false;
      this.tension = null;
      this.target = null;
      this.aim = 0;
      e.exerting = false;
      nocked.visible = false;
      e.fighter.setBowAim(0, 0, 0);
      e.fighter.setBowMode(false);
      e.fighter.setBow(null);
      nocked.removeFromParent(); // Yhteinen nuoligeometria jää muille nuolille.
      model.group.traverse((part) => {
        if (part instanceof THREE.Mesh || part instanceof THREE.Line) {
          part.geometry.dispose();
          const materials = Array.isArray(part.material) ? part.material : [part.material];
          for (const material of materials) material.dispose();
        }
      });
    },
  };
}

const Z = new THREE.Vector3(0, 0, 1);
const hand = new THREE.Vector3();
const direction = new THREE.Vector3();

export function syncEnemyBow(e: Actor) {
  const bow = e.ai?.bow;
  if (!bow?.active) return;
  const f = e.fighter;
  const nockVisible = e.state === "idle" && bow.tension !== null && bow.aim > 0.54 && f.bowReady;
  bow.nocked.visible = nockVisible;
  if (!nockVisible) { bow.model.setNock(null); return; }

  const fist = f.fistWorld("R", hand);
  bow.model.setNock(fist ? bow.model.group.worldToLocal(fist) : null);
  bow.nocked.position.copy(bow.model.group.worldToLocal(bow.model.nockWorld(hand)));
  bow.nocked.quaternion.setFromUnitVectors(Z, direction.copy(bow.nocked.position).negate().normalize());
}

export function enemyBowPose(e: Actor) {
  const bow = e.ai?.bow;
  if (!bow?.active) return null;
  if (e.state !== "idle") {
    e.fighter.setBowAim(0, 0, 0);
    return null;
  }
  e.fighter.setBowAim(bow.aim, bow.elev, bow.tension?.level ?? 0);
  return bow.aim > 0.001 ? bowPose(bow.aim, bow.tension?.level ?? 0, bow.elev) : POSES.bowCarry;
}

type EnemyBow = ReturnType<typeof giveEnemyBow>;

function endDraw(e: Actor, bow: EnemyBow, delay: number) {
  sfx.stopBowDraw(e);
  bow.tension = null;
  bow.target = null;
  bow.readyAt = g.gameTime + delay;
  e.exerting = false;
}

function stopArchery(e: Actor, bow: EnemyBow) {
  endDraw(e, bow, BOWMAN.switchTime);
  bow.active = false;
  bow.nocked.visible = false;
  e.fighter.setBowMode(false);
  e.fighter.setBowAim(0, 0, 0);
  e.fighter.setEquipmentCarry(true, false, true);
  e.ai!.decide = Math.min(e.ai!.decide, BOWMAN.switchTime);
}

function roughOrigin(e: Actor) {
  return new THREE.Vector3(e.pos.x + Math.sin(e.yaw) * 0.6, groundHeight(e.pos.x, e.pos.z) + 1.35, e.pos.z + Math.cos(e.yaw) * 0.6);
}

function releaseOrigin(e: Actor, bow: EnemyBow) {
  if (!e.fighter.bowReady || !bow.nocked.visible) return { from: roughOrigin(e) };
  const nock = bow.nocked.getWorldPosition(new THREE.Vector3());
  const from = bow.nocked.localToWorld(new THREE.Vector3(0, 0, ARROW_LEN));
  return { from, nock };
}

/** Ammuttavan rintakehän korkeus; suohon juuttunut on matalammalla. */
function centerOf(x: number, z: number, target: Actor) {
  return new THREE.Vector3(x, groundHeight(x, z) + (target.state === "rooted" ? 0.76 : 1.14), z);
}

/** Vapaa laukaus kohteeseen: ei toveria linjalla eikä muuta estettä. */
function openShot(e: Actor, origin: THREE.Vector3, target: Actor) {
  const chest = centerOf(target.pos.x, target.pos.z, target);
  return !allyInLine(e, origin, chest) && laneTo(e, target, origin, chest);
}

/** Ampumalinja kohteeseen. Liittolaista ammuttaessa linjalle osuva toinen liittolainen kelpaa yhtä hyvin. */
function laneTo(e: Actor, foe: Actor, from: Vec3, to: Vec3) {
  return isClearArrowLane(e, foe, from, to, isAlly(foe) ? isAlly : undefined);
}

function compensated(from: THREE.Vector3, to: THREE.Vector3, level: number) {
  const horizontalDistance = Math.hypot(to.x - from.x, to.z - from.z);
  return to.clone().addScaledVector(THREE.Object3D.DEFAULT_UP, dropAt(launchSpeed(level), horizontalDistance));
}

function allyInLine(shooter: Actor, from: Vec3, to: Vec3, margin = 0) {
  return g.enemies.some((ally) => ally !== shooter && ally.state !== "dead"
    && inArrowCorridor(from, to, ally.pos, ally.radius + margin));
}

function findSidestep(e: Actor, toward: THREE.Vector3, from: THREE.Vector3, target: THREE.Vector3) {
  const side = new THREE.Vector3(toward.z, 0, -toward.x).normalize().multiplyScalar(e.ai!.strafeDir);
  const height = from.y - groundHeight(e.pos.x, e.pos.z);
  for (const distance of [0.85, 1.65, 2.45]) {
    for (const sign of [1, -1]) {
      const spot = e.pos.clone().addScaledVector(side, distance * sign);
      if (!routeClear(e, spot)) continue;
      const origin = from.clone().addScaledVector(side, distance * sign);
      origin.y = groundHeight(spot.x, spot.z) + height;
      if (!allyInLine(e, origin, target, 0.2) && laneTo(e, foeOf(e), origin, target)) return spot;
    }
  }
  return null;
}

function walkToLane(e: Actor, bow: EnemyBow, dt: number) {
  const spot = bow.sidestep;
  if (!spot) return false;
  const step = spot.clone().sub(e.pos).setY(0);
  if (step.lengthSq() < 0.12 ** 2 || !routeClear(e, spot)) {
    bow.sidestep = null;
    return false;
  }
  moveActor(e, step, e.stats.moveSpeed * 0.7, dt);
  return true;
}

/** Lähitaistelijat antavat jousimiehelle muutaman laukauksen ja väistävät ampumalinjaa. */
export function supportingArcher(e: Actor, distance: number): Actor | undefined {
  return g.enemies.find((ally) => {
    const bow = ally.ai?.bow;
    return ally !== e && ally.state !== "dead" && bow?.active && bow.arrows > 0
      && holdsForArcher(bow.shotsFired, g.gameTime, bow.supportUntil, distance);
  });
}

export function holdForArcher(e: Actor, archer: Actor, dt: number) {
  const target = g.player.pos;
  const origin = roughOrigin(archer);
  e.moveSpeed = 0;
  e.ai!.attackAt = -1;
  if (!inArrowCorridor(origin, target, e.pos, e.radius + 0.15)) return;
  const side = new THREE.Vector3(target.z - origin.z, 0, origin.x - target.x).normalize();
  const off = (e.pos.x - origin.x) * side.x + (e.pos.z - origin.z) * side.z;
  side.multiplyScalar(Math.abs(off) > 0.05 ? Math.sign(off) : e.ai!.strafeDir);
  if (!routeClear(e, e.pos.clone().addScaledVector(side, 0.7))) side.negate();
  if (routeClear(e, e.pos.clone().addScaledVector(side, 0.7))) {
    moveActor(e, side, e.stats.moveSpeed * 0.6, dt);
  }
}

function closeWithBow(e: Actor, toward: THREE.Vector3, dt: number) {
  const dir = toward.clone().setY(0).normalize();
  if (world.collision.moveDisc(e.pos.x, e.pos.z, dir.x, dir.z, e.radius, "stop").hit) {
    const side = e.ai!.strafeDir;
    const turn = new THREE.Vector3(dir.z * side, 0, -dir.x * side);
    const sidestep = turn.clone().addScaledVector(dir, 0.35);
    if (!world.collision.moveDisc(e.pos.x, e.pos.z, sidestep.x, sidestep.z, e.radius, "stop").hit) dir.copy(sidestep);
    else dir.copy(turn.negate().addScaledVector(dir, 0.35));
  }
  moveActor(e, dir, e.stats.moveSpeed * 0.86, dt);
}

/**
 * Jousimies käyttää omaa toimintalogiikkaa, kunnes hän vetää miekan esiin. Kohde on sankari tai
 * liittolainen (foe.ts); `dist` ja `toward` mitataan kohteeseen.
 */
export function updateEnemyBow(e: Actor, dist: number, toward: THREE.Vector3, canStart: boolean, dt: number): boolean {
  const ai = e.ai!;
  const foe = foeOf(e);
  const bow = ai.bow;
  if (!bow?.active) return false;
  bow.aim += ((bow.tension ? 1 : 0) - bow.aim) * (1 - Math.exp(-12 * dt));
  ai.attackAt = -1;
  ai.blockAt = -1;

  if (e.state !== "idle" || ai.reorient || foe.state === "dead") {
    if (bow.tension) endDraw(e, bow, 0.55);
    bow.aim = 0;
    e.moveSpeed = 0;
    return true;
  }
  if (dist < BOWMAN.fleeToMelee || bow.arrows === 0 || (!bow.tension && e.stamina < BOW_TENSION.fullCost)) {
    stopArchery(e, bow);
    e.moveSpeed = 0;
    return true;
  }

  e.moveSpeed = 0;
  if (!bow.tension) {
    if (walkToLane(e, bow, dt)) return true;
    const origin = roughOrigin(e);
    const target = centerOf(foe.pos.x, foe.pos.z, foe);
    const inRange = ai.arriveUntil < 0 && dist <= BOWMAN.maxDistance;
    const allyBlocks = inRange && allyInLine(e, origin, target);
    const lane = inRange && !allyBlocks && laneTo(e, foe, origin, target);
    // Liittolaista ammuttaessa toveri voi juosta kohteen perässä samalla linjalla: vaihdetaan toiseen
    // liittolaiseen, johon on vapaa linja (esim. pakeneva nainen, kun mies on piiritetty).
    if (inRange && !lane && isAlly(foe)) {
      const other = livingAllies().find((o) => o !== foe && e.pos.distanceTo(o.pos) <= BOWMAN.maxDistance
        && openShot(e, origin, o));
      if (other) { ai.allyTarget = other; return true; }
    }
    if (inRange && !lane && g.gameTime >= bow.nextLaneSearch) {
      bow.sidestep = findSidestep(e, toward, origin, target);
      bow.nextLaneSearch = g.gameTime + 0.25;
      if (walkToLane(e, bow, dt)) return true;
    }
    if (!lane && !allyBlocks) closeWithBow(e, toward, dt);
    if (lane && canStart && e.fighter.bowReady && g.gameTime >= bow.readyAt && Math.abs(angleBetween(e.yaw, bearing(e.pos, ai.seen))) < 0.22) {
      bow.tension = startTension();
      sfx.bowDraw(e, 0.55);
      e.exerting = true;
      bow.aimOffset.set((Math.random() * 2 - 1) * BOWMAN.aimError, (Math.random() * 2 - 1) * BOWMAN.aimError);
    }
    return true;
  }

  const step = stepTension(bow.tension, BOW_TENSION, e.stamina, dt);
  bow.tension = step.state;
  e.stamina = step.stamina;
  if (step.spent) { stopArchery(e, bow); return true; }

  // Alkuliikkeessä katse seuraa vielä havaittua paikkaa; sen jälkeen laukaus jää tähän pisteeseen.
  if (!bow.target || step.state.time < BOWMAN.aimSettle) {
    bow.target = centerOf(ai.seen.x, ai.seen.z, foe)
      .addScaledVector(new THREE.Vector3(Math.cos(e.yaw), 0, -Math.sin(e.yaw)), bow.aimOffset.x)
      .addScaledVector(THREE.Object3D.DEFAULT_UP, bow.aimOffset.y);
  }
  const pitchFrom = roughOrigin(e);
  const displayTarget = compensated(pitchFrom, bow.target, Math.max(0.65, step.state.level));
  bow.elev = Math.atan2(displayTarget.y - pitchFrom.y, Math.hypot(displayTarget.x - pitchFrom.x, displayTarget.z - pitchFrom.z));

  if (step.state.heldFull < BOWMAN.holdBeforeRelease) return true;
  const { from, nock } = releaseOrigin(e, bow);
  const chest = centerOf(foe.pos.x, foe.pos.z, foe);
  // Ajoita laukaus lyöntien väliin. Tarkista myös suora väli pelaajaan ja aiottu ampumalinja.
  const swinging = g.enemies.some((other) => other !== e && (other.state === "release"
    || (other.state === "windup" && other.timing.windup - other.stateTime < 0.13)));
  const bowClear = !nock || laneTo(e, foe, nock, from);
  // Lentävä nuoli voi silti osua liittolaiseen, joka astuu linjalle laukauksen jälkeen.
  if (allyInLine(e, nock ?? from, bow.target) || allyInLine(e, from, chest)) {
    bow.sidestep = findSidestep(e, toward, nock ?? from, chest);
    endDraw(e, bow, 0.25);
    return true;
  }
  if (!swinging && bowClear && laneTo(e, foe, from, chest) && laneTo(e, foe, from, bow.target)) {
    const velocity = launchVelocity(from, compensated(from, bow.target, step.state.level), launchSpeed(step.state.level));
    launchArrow({ shooter: e, origin: from, nock, velocity, draw: step.state.level });
    bow.arrows--;
    bow.shotsFired++;
    endDraw(e, bow, BOWMAN.rearm + Math.random() * 0.65);
  } else if (step.state.heldFull > BOWMAN.maxHold) {
    if (!swinging) bow.sidestep = findSidestep(e, toward, nock ?? from, chest);
    endDraw(e, bow, 0.6);
  }
  return true;
}
