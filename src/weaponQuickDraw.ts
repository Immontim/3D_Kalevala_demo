import { hasBow, ownsMainHand, type CampaignState } from "./map/campaign";
import type { Loadout } from "./combat";

export const BOW_SLOT = 4;

/** Kilpi seuraa miekkaa myös rauhassa. Sama valmiuslippu ohjaa keihään lepoasentoa.
 * Käytä kohtauksen varustusta, josta metsästysleiriin jätetty kilpi on jo poistettu. */
export function shieldReadyForMelee(loadout: Loadout, meleeReady: boolean, calm: boolean) {
  return meleeReady && (loadout === "sword_shield" || (loadout === "spear" && !calm));
}

/** Valitsee 3D-kädentoiminnon. Varsinainen varustevaihto tallennetaan erikseen. */
export function weaponQuickDraw(campaign: CampaignState, slot: number, activeSlot: number | null): "stow" | "bow" | "melee" | null {
  if (slot === BOW_SLOT) {
    if (slot === activeSlot) return "stow";
    return hasBow(campaign) ? "bow" : null;
  }
  const item = campaign.player.weaponQuickSlots[slot];
  if (!item || item === "bow" || !ownsMainHand(campaign, item)) return null;
  return slot === activeSlot ? "stow" : "melee";
}
