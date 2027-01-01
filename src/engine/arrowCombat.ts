// Lentävän nuolen tarkistus taistelijoita vasten ja osuessa syntyvät vaikutukset.
import * as THREE from "three";
import { BLOCK_RAISE, COMBAT, damageAfterArmour } from "../combat";
import { segmentSphere, type Vec3 } from "../hunt/archery";
import type { FighterProjectileHit } from "../fighter";
import { ARROW_COMBAT, arrowDamage } from "../projectileDamage";
import { t } from "../i18n";
import type { Actor } from "./actor";
import { isAlly } from "./allies";
import { emitBlood, emitSparks } from "./effects";
import { flash, showMsg } from "./hud";
import { killActor, spendOnBlock, wearShield } from "./melee";
import { gainSongPower, interruptSong, songState } from "./song";
import { g, sfx } from "./state";

export interface ActorArrowHit extends Vec3, FighterProjectileHit {
  actor: Actor;
}

const start = new THREE.Vector3();
const end = new THREE.Vector3();
const center = new THREE.Vector3();
const hitPoint = new THREE.Vector3();

/** Vain ampuja jätetään pois. Nuoli voi osua toiseen soturiin ampumalinjalla; sankarin nuoli ei osu liittolaisiin. */
export function traceActorArrows(from: Vec3, to: Vec3, shooter: Actor): ActorArrowHit | null {
  start.set(from.x, from.y, from.z);
  end.set(to.x, to.y, to.z);
  let nearest: ActorArrowHit | null = null;
  const inspect = (actor: Actor) => {
    if (actor === shooter) return;
    if (segmentSphere(start, end, center.set(actor.pos.x, actor.pos.y + 0.85, actor.pos.z), 1.45) === null) return;
    const shieldUp = actor.shield && actor.shieldHp > 0 && actor.state === "block"
      && actor.stateTime >= BLOCK_RAISE[actor.loadout]
      && withinShieldArc(start, end, actor.yaw, actor.shield.blockArc);
    const impact = actor.fighter.traceProjectile(start, end, !!shieldUp);
    if (!impact || (nearest && nearest.t <= impact.t)) return;
    const p = hitPoint.copy(start).lerp(end, impact.t);
    nearest = { ...impact, x: p.x, y: p.y, z: p.z, actor };
  };
  inspect(g.player);
  for (const actor of g.enemies) inspect(actor);
  if (shooter === g.player && g.prisoner && !g.prisoner.mercy?.captured) inspect(g.prisoner);
  if (shooter !== g.player) for (const actor of g.allies) inspect(actor);
  for (const corpse of g.corpses) inspect(corpse.actor);
  return nearest;
}

function withinShieldArc(from: THREE.Vector3, to: THREE.Vector3, yaw: number, arc: number): boolean {
  const x = from.x - to.x, z = from.z - to.z;
  const length = Math.hypot(x, z);
  return length > 1e-8 && (x * Math.sin(yaw) + z * Math.cos(yaw)) / length >= Math.cos(arc);
}

export function resolveActorArrow(shooter: Actor, impact: ActorArrowHit, draw: number, incoming: Vec3, damageDealt: number): void {
  const defender = impact.actor;
  if (defender.mercy && (defender.mercy.captured || shooter !== g.player)) return;
  const playerTarget = defender === g.player;
  // Liittolainen ottaa nuolesta saman vahingon kuin sankari.
  const sideOfHero = playerTarget || isAlly(defender);
  const fromPlayer = shooter === g.player;
  const at = new THREE.Vector3(impact.x, impact.y, impact.z);
  g.events.push(`${fromPlayer ? "pelaaja" : "vihollinen"}:nuoli:${impact.kind === "shield" ? "kilpi" : "vartalo"}:${defender.character}`);
  if (g.events.length > 30) g.events.shift();
  if (fromPlayer || playerTarget) g.playerEngaged = true;
  if (fromPlayer && defender.ai) defender.ai.playerHitAt = g.gameTime;

  if (impact.kind === "shield") {
    spendOnBlock(defender);
    emitSparks(at, 12, 2.5);
    showMsg(t(playerTarget ? "combat.guardHeld" : "combat.blocked"), "", 0.6);
    if (!wearShield(defender, ARROW_COMBAT.shieldWear)) sfx.arrowImpact("shield");
    return;
  }
  sfx.arrowImpact("body");
  if (defender.state === "dead") return;

  const damage = defender.mercy ? defender.hp : damageAfterArmour(arrowDamage(sideOfHero, draw) * damageDealt * defender.stats.damageTaken, defender.armour);
  const hpBefore = defender.hp;
  defender.hp = Math.max(0, defender.hp - damage);
  if (defender.hp < hpBefore) sfx.pain(0.055);
  emitBlood(at, 11, 1.6);
  if (fromPlayer) gainSongPower(COMBAT.songGainHit);
  if (playerTarget) {
    flash("#b33a2e", 0.3);
    if (songState) interruptSong();
  }
  if (defender.hp <= 0) {
    const facingDot = Math.sin(defender.yaw) * incoming.x + Math.cos(defender.yaw) * incoming.z;
    killActor(defender, facingDot > 0);
  } else defender.fighter.reactToProjectile(incoming.x, incoming.z);
}
