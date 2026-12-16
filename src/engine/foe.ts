// Kenen kimppuun vastustaja käy: sankarin vai kohtauksen liittolaisen (ahdistettu kulkukauppias).
import { shouldFightAlly } from "../allyCombat";
import type { Actor } from "./actor";
import { g } from "./state";

const ally = () => g.ally && g.ally.state !== "dead" ? g.ally : null;

/** Vastustajan nykyinen kohde. Ilman liittolaista aina sankari. */
export function foeOf(e: Actor): Actor {
  return (e.ai?.onAlly && ally()) || g.player;
}

/** Päivittää kohteen ennen vastustajan muita päätöksiä. */
export function updateFoe(e: Actor) {
  const ai = e.ai!, friend = ally();
  const onAlly = !!friend && shouldFightAlly({
    onAlly: ai.onAlly,
    playerDistance: g.player.state === "dead" ? Infinity : e.pos.distanceTo(g.player.pos),
    allyDistance: e.pos.distanceTo(friend.pos),
    sincePlayerHit: g.gameTime - ai.playerHitAt,
  });
  if (onAlly === ai.onAlly) return;
  ai.onAlly = onAlly;
  // Edelliseen kohteeseen sidotut päätökset raukeavat.
  ai.reactedTo = ai.blockAt = ai.attackAt = -1;
  ai.counter = false;
}
