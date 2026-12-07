import { choosing, songState } from "./song";
import { g } from "./state";

export const SNEAK_MOVE_SCALE = 0.5;

/** Eläin reagoi pelaajan tämänhetkiseen toimintaan. Puhe ja muut eleet voivat paljastaa hänet. */
export function isPlayerSneaking(): boolean {
  return g.sneaking && !songState && !choosing
    && (g.player.state === "idle" || g.player.state === "weapon-switch");
}
