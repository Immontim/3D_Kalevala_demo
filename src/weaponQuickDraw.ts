import { hasBow, ownsMainHand, type CampaignState } from "./map/campaign";

export const BOW_SLOT = 4;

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
