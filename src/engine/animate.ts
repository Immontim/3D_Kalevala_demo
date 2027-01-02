// Taistelijan tila näkyväksi: asento, paikka, terän hehku ja miekan vana.
import * as THREE from "three";
import { COMBAT, blockPoseRate } from "../combat";
import { GESTURE_TIME, POSES, gesturePose } from "../fighter";
import { groundHeight, groundSurface } from "../world";
import { alignWoundGround } from "../woundGround";
import { Actor, bogged } from "./actor";
import { choosing, songState } from "./song";
import { isAlly } from "./allies";
import { foeOf } from "./foe";
import { g, sfx } from "./state";
import { scene } from "./view";
import { heroBowPose } from "./hunt";
import { enemyBowPose, syncEnemyBow } from "./enemyBow";

export function targetPose(a: Actor) {
  if (a.mercy) return { pose: a.fighter.bowReady ? POSES.bowCarry : POSES.guard, rate: 10 };
  const k = a.attack.kind, hv = a.attack.weight === "heavy";
  const enemyPose = enemyBowPose(a);
  switch (a.state) {
    case "windup": {
      const pose = k === "bash" ? POSES.bashWindup : k === "slash" ? POSES.slashWindup : k === "thrust" ? POSES.thrustWindup : hv ? POSES.heavyWindup : POSES.windup;
      return { pose, rate: 7 / a.timing.windup };
    }
    case "release": {
      const pose = k === "bash" ? POSES.bashStrike : k === "slash" ? POSES.slashStrike : k === "thrust" ? POSES.thrustStrike : hv ? POSES.heavyStrike : POSES.strike;
      // Iskuasento valmistuu osumahetkeen, samaan aikaan tukiaskeleen kanssa.
      return { pose, rate: 3.2 / (a.timing.release * COMBAT.strikePoint) };
    }
    case "recovery": return { pose: POSES.guard, rate: 5 };
    // Nousunopeus tulee varustuksen BLOCK_RAISE-ajasta, jota myös vastustajan torjuntareaktio käyttää.
    case "block": return { pose: a.stance === "slash" ? POSES.blockSide : a.stance === "thrust" ? POSES.blockThrust : POSES.block, rate: blockPoseRate(a.loadout) };
    case "talk": case "use":
      // Molemmat kädet varattuina ei vilkuteta kilvellä. Eleen vaikutus ajastetaan silti melee.ts:ssä.
      if (a.shield && a.fighter.gestureHand === "L") return { pose: POSES.guard, rate: 8 };
      return { pose: gesturePose(a.state, Math.min(a.stateTime, GESTURE_TIME[a.state].total), a.fighter.gestureHand), rate: 16 };
    case "weapon-switch": return { pose: POSES.weaponSwitch, rate: 12 };
    case "stagger": return { pose: POSES.stagger, rate: 14 };
    case "rooted": return { pose: POSES.rooted, rate: 6 };
    case "dead": return { pose: POSES.stagger, rate: 6 };
    case "dodge": return { pose: POSES.guard, rate: 10 };
    default: {
      if (a === g.player && !songState && !choosing) {
        const bow = heroBowPose();
        if (bow) return { pose: bow, rate: 14 };
      }
      if (enemyPose) return { pose: enemyPose, rate: 14 };
      return a.ai?.casting || (a === g.player && (songState || choosing)) ? { pose: POSES.sing, rate: 4.5 } : { pose: POSES.guard, rate: 8 };
    }
  }
}

/** Etäisyys (m) omaan kohteeseen tai lähimpään elävään vastapuoleen: valitsee taisteluaskeleen juoksun sijaan. */
function foeDistance(a: Actor): number {
  if (a.ai) return foeOf(a).pos.distanceTo(a.pos);
  let near = Infinity;
  for (const e of g.enemies) if (e.state !== "dead") near = Math.min(near, e.pos.distanceTo(a.pos));
  return near;
}

export const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
export function syncVisual(a: Actor, dt: number) {
  const f = a.fighter;
  f.mercy = a.mercy;
  const bow = a.ai?.bow;
  if (a.mercy && bow?.active) {
    sfx.stopBowDraw(a);
    bow.active = false;
    bow.tension = null;
    bow.nocked.visible = false;
    bow.model.setNock(null);
    f.setBowAim(0, 0, 0);
  }
  if (a.allyMind) f.setWoundPose(a.wound?.pose ?? null);
  if (a.state === "dead" && !a.wound) {
    f.fall = Math.min(1, f.fall + dt * 1.6);
    const p = a.fallPlan;
    if (p) {
      const k = f.fall * f.fall * (3 - 2 * f.fall);
      a.yaw = p.yaw0 + (p.yaw1 - p.yaw0) * k;
      a.pos.x = p.x0 + (p.x1 - p.x0) * k;
      a.pos.z = p.z0 + (p.z1 - p.z0) * k;
    }
  }
  a.pos.y = groundHeight(a.pos.x, a.pos.z);
  f.root.position.copy(a.pos);
  f.root.rotation.set(0, a.yaw, 0);
  const { pose, rate } = targetPose(a);
  // Väistö on askel: jalat astuvat (Fighter.setSidestep), eikä koko hahmoa enää kallisteta.
  f.setSidestep(a.state === "dodge" ? Math.min(1, a.stateTime / COMBAT.dodgeTime) : null, a.dodgeDir, COMBAT.dodgeDistance);
  // Vyötäisiin asti; rimpuilu keinuttaa vartaloa.
  const sinkTarget = bogged(a) ? 0.82 + 0.04 * Math.sin(a.rootTime * 4.2) : 0;
  f.sink += (sinkTarget - f.sink) * (1 - Math.exp(-4 * dt));
  const sneaking = a === g.player && g.sneaking && !songState && !choosing
    && (a.state === "idle" || a.state === "talk" || a.state === "weapon-switch");
  f.setFoeDistance(foeDistance(a));
  const striking = a.state === "windup" || a.state === "release" || a.state === "recovery";
  f.setStrike(striking ? a.attack.kind : null, striking ? a.state as "windup" | "release" | "recovery" : undefined, a.stateTime, a.timing, a.extraRecovery);
  f.animate(pose, rate, dt, a.moveSpeed, sneaking);
  if (f.tendingWound) alignWoundGround(f.root, a.yaw, f.woundPoseTime, groundSurface);
  // Vihollisen terä hehkuu noston aikana: ajoitusvihje.
  const glow = a !== g.player && !isAlly(a) && a.state === "windup" ? Math.min(1, a.stateTime / a.timing.windup) : 0;
  f.setGlow(glow * (a.attack.weight === "heavy" ? 1.5 : 0.9));
  f.root.updateMatrixWorld(true);
  if (a.mercy && a.state !== "dead") {
    for (const prop of f.castGear()) { scene.add(prop.group); g.debris.push(prop); }
  }
  syncEnemyBow(a);
  f.bladeBase.getWorldPosition(tmpA);
  f.bladeTip.getWorldPosition(tmpB);
  a.trail.update(tmpA, tmpB, a.attack.kind !== "bash" && (a.state === "release" || (a.state === "recovery" && a.stateTime < a.timing.windup + a.timing.release + 0.05)));
}
