import { choosing, songState } from "./song";
import type { Sneaking } from "../hunt/senses";
import { g } from "./state";
import { campaignStore } from "./store";

export const SNEAK_MOVE_SCALE = 0.5;

/** Eläin reagoi pelaajan tämänhetkiseen toimintaan. Puhe ja muut eleet voivat paljastaa hänet. */
export function isPlayerSneaking(): Sneaking {
  const sneaking = g.sneaking && !songState && !choosing
    && (g.player.state === "idle" || g.player.state === "weapon-switch");
  return sneaking && campaignStore().get().player.equipment.feet === "hunter_shoes" ? "hunter" : sneaking;
}
