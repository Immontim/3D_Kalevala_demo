// Isän kätkö kotirannassa: dialogin "Nosta sammal" avaa saman saalisikkunan kuin kaatuneen vihollisen tutkiminen.
import { t } from "../i18n";
import { HOME_CACHE, HOME_CACHE_FLAG } from "../world/homeDialogue";
import { withFlag } from "../world/state";
import { openAmbushLoot } from "./loot";
import { campaignStore } from "./store";

export function openHomeCache() {
  openAmbushLoot({
    corpseKey: HOME_CACHE.key, corpseName: t("home.cache"), persistent: true, title: t("home.cache"),
    source: t("dialogue.home.treeCache"), hint: t("home.cacheHint"), takenText: t("home.cacheTaken"),
    loot: HOME_CACHE.items.map((item) => ({ ...item })),
    // Kun kaikki on otettu, juurella on vain tyhjä kuoppa: dialogi lukee saman lipun.
    resolve: () => { campaignStore().update((state) => ({ ...state, engine: withFlag(state.engine, HOME_CACHE_FLAG, true) })); },
  });
}
