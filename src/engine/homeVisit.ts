// Kotiranta: rauhallinen kohtaus, jonka jäljet näkyvät tähtäyspisteessä tutkittavina kohteina. Tutkiminen avaa
// maailmamoottorin dialogin (`world/homeDialogue.ts`), samoin kuin puhenappi kohteen vieressä.
import { t, type TextKey } from "../i18n";
import { homeCacheFound, HOME_CLUES } from "../world/homeDialogue";
import { fatherState } from "../map/homeFather";
import type { CampaignState } from "../map/campaign";
import { arriveHomeByBoat, homeClueSpots, homeState } from "../world";
import { burialPickables, fatherLabel, updateBurial } from "./burial";
import { talkTo } from "./dialogue";
import { campaignStore } from "./store";
import { peace, type Encounter } from "./encounter";
import { showMsg } from "./hud";
import type { Pickable } from "./sceneItems";

/** Kutsutaan ennen maailman rakentamista: ensimmäinen saapuminen on veneellä laiturille, ja pihassa näkyy, miten isän kävi. */
export function configureHome(campaign: CampaignState) {
  const { flags } = campaign.engine;
  if (flags["home.arrived"] !== true) arriveHomeByBoat();
  homeState.father = fatherState(campaign);
  homeState.rite = homeState.father === "covered" && flags["muori.burialUrged"] === true;
}

export function homePickables(): Pickable[] {
  const spots = homeClueSpots();
  const clues = HOME_CLUES.map((id) => {
    const father = id === "isa" ? fatherLabel() : null;
    const label = father?.label ?? t(id === "lovipuu" && homeCacheFound(campaignStore().get()) ? "home.cache" : `folk.${id}` as TextKey);
    return {
      id: `home:${id}`, ...spots[id], y: spots[id].y + (father?.lift ?? 0), label, prompt: father?.prompt ?? t("home.examine", { item: label }),
      room: () => true, fullText: "",
      take: () => talkTo(id, label),
    };
  });
  return [...burialPickables(), ...clues];
}

export const homeVisit: Encounter = {
  ...peace,
  start() {
    peace.start();
    if (homeState.rite) { showMsg(t("burial.gather"), t("burial.gatherSub"), 9); return; }
    showMsg(t("home.title"), t(homeState.byBoat ? "home.sub"
      : homeState.father === "taken" ? "home.takenSub" : homeState.father === "buried" ? "home.buriedSub" : "home.returnSub"), homeState.byBoat ? 5 : 3);
  },
  update(dt, realDt = dt) { updateBurial(realDt); },
};
