// Kenen kimppuun vastustaja käy: sankarin vai jonkin kohtauksen liittolaisen (allies.ts).
import { shouldFightAlly } from "../allyCombat";
import type { Actor } from "./actor";
import { isAlly, nearestAlly } from "./allies";
import { g } from "./state";

const living = (a: Actor | null) => a && a.state !== "dead" && isAlly(a) ? a : null;

/** Vastustajan nykyinen kohde. Ilman liittolaista aina sankari. */
export function foeOf(e: Actor): Actor {
  return living(e.ai?.allyTarget ?? null) ?? g.player;
}

/** Päivittää kohteen ennen vastustajan muita päätöksiä. Kaatuneen tilalle valitaan lähin elävä liittolainen. */
export function updateFoe(e: Actor) {
  const ai = e.ai!;
  const current = living(ai.allyTarget);
  const candidate = current ?? nearestAlly(e);
  const fight = !!candidate && shouldFightAlly({
    onAlly: current !== null,
    playerDistance: g.player.state === "dead" ? Infinity : e.pos.distanceTo(g.player.pos),
    allyDistance: e.pos.distanceTo(candidate.pos),
    sincePlayerHit: g.gameTime - ai.playerHitAt,
  });
  const next = fight ? candidate : null;
  if (next === ai.allyTarget) return;
  ai.allyTarget = next;
  // Edelliseen kohteeseen sidotut päätökset raukeavat.
  ai.reactedTo = ai.blockAt = ai.attackAt = -1;
  ai.counter = false;
}
