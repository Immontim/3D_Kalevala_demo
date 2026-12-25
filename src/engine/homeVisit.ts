// Kotiranta: rauhallinen kohtaus, jonka jäljet näkyvät tähtäyspisteessä tutkittavina kohteina. Tutkiminen avaa
// maailmamoottorin dialogin (`world/homeDialogue.ts`), samoin kuin puhenappi kohteen vieressä.
import { t, type TextKey } from "../i18n";
import { homeCacheFound, HOME_CLUES } from "../world/homeDialogue";
import { arriveHomeByBoat, homeClueSpots, homeState } from "../world";
import { talkTo } from "./dialogue";
import { campaignStore } from "./store";
import { peace, type Encounter } from "./encounter";
import { showMsg } from "./hud";
import type { Pickable } from "./sceneItems";

/** Kutsutaan ennen sankarin luontia: ensimmäinen saapuminen on veneellä laiturille. */
export function configureHome(visitedBefore: boolean) { if (!visitedBefore) arriveHomeByBoat(); }

export function homePickables(): Pickable[] {
  const spots = homeClueSpots();
  return HOME_CLUES.map((id) => {
    const label = t(id === "lovipuu" && homeCacheFound(campaignStore().get()) ? "home.cache" : `folk.${id}` as TextKey);
    return {
      id: `home:${id}`, ...spots[id], label, prompt: t("home.examine", { item: label }),
      room: () => true, fullText: "",
      take: () => talkTo(id, label),
    };
  });
}

export const homeVisit: Encounter = {
  ...peace,
  start() {
    peace.start();
    showMsg(t("home.title"), t(homeState.byBoat ? "home.sub" : "home.returnSub"), homeState.byBoat ? 5 : 3);
  },
};
