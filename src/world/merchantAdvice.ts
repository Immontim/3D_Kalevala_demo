import { itemCount, type CampaignState, type SiteInstance } from "../map/campaign";
import { MARKET_SITE_ID } from "../map/sites";

export type MerchantDestination = "farm" | "market";

export function merchantDestination({ world }: CampaignState, destination: MerchantDestination): SiteInstance | null {
  if (destination === "market") return world.siteInstances.find((site) => site.id === MARKET_SITE_ID) ?? null;
  const farms = world.siteInstances.filter((site) => site.kind === "yard");
  if (farms.some((farm) => world.knownSiteIds.includes(farm.id))) return null;
  const distance = (farm: SiteInstance) => (farm.x - world.x) ** 2 + (farm.y - world.y) ** 2;
  return farms.sort((a, b) => distance(a) - distance(b))[0] ?? null;
}

/** Tasatilanteessa kauppias ottaa jänistä. */
export function merchantGiftMeat(state: CampaignState): "hare_meat" | "moose_meat" | null {
  const hare = itemCount(state.player.inventory, "hare_meat");
  const moose = itemCount(state.player.inventory, "moose_meat");
  if (hare === 0 && moose === 0) return null;
  return hare >= moose ? "hare_meat" : "moose_meat";
}
