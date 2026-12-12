import { traceSegment, type ArrowBody, type ArrowHit, type Vec3 } from "../hunt/archery";
import { groundHeight } from "../world";
import type { Actor } from "./actor";
import { traceActorArrows, type ActorArrowHit } from "./arrowCombat";
import { world } from "./view";

export type ProjectileContact = ArrowHit | (Vec3 & { kind: "actor"; t: number; hit: ActorArrowHit });

/** Maa, esteet, riista ja taistelijat kilpailevat samasta ensimmäisestä osumasta. */
export function traceProjectile(from: Vec3, to: Vec3, shooter: Actor, prey: readonly ArrowBody[] = []): ProjectileContact | null {
  const obstacle = traceSegment(from, to, {
    groundAt: groundHeight,
    staticHit: (a, b) => {
      const hit = world.collision.firstProjectileHit(a.x, a.y, a.z, b.x, b.y, b.z);
      return hit ? { t: hit.t, id: hit.collider.id, surface: hit.collider.projectileSurface } : null;
    },
    bodies: prey,
  });
  const actor = traceActorArrows(from, to, shooter);
  if (actor && (!obstacle || actor.t < obstacle.t)) {
    return { kind: "actor", t: actor.t, x: actor.x, y: actor.y, z: actor.z, hit: actor };
  }
  return obstacle;
}
