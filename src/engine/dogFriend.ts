// Karvakorvan kaveri: pelaajaa vastaan juossut koira voi puhuteltuna antaa siunauksen. Arpa heitetään kerran
// käynnissä (kohtaus ladataan joka käynnillä uudelleen), joten jatkuva puhuminen ei auta.
import { dogHasGreeted } from "../folk";
import { t } from "../i18n";
import { DOG_FRIEND_CHANCE, tryAddLongEffect } from "../map/longEffects";
import { refreshCampaignStats } from "./hero";
import { showMsg } from "./hud";
import { campaignStore } from "./store";

let rolled = false;

/** Palauttaa true, jos koiran vastaus näytettiin (muuten kutsuja näyttää tavallisen nimiviestin). */
export function greetedDogTalk(npcId: string, name: string, rng: () => number = Math.random): boolean {
  if (npcId !== "koira" || rolled || !dogHasGreeted()) return false;
  rolled = true;
  if (rng() >= DOG_FRIEND_CHANCE) { showMsg(name, t("dog.sniffs"), 2); return true; }
  const blessed = tryAddLongEffect(campaignStore().get(), "dog_friend");
  if (!blessed) { showMsg(name, t("dialogue.effectsFull"), 2); return true; }
  if (!campaignStore().update(() => blessed).ok) { rolled = false; showMsg(t("dialogue.saveFailed"), "", 1.6); return true; }
  refreshCampaignStats();
  showMsg(t("dog.friend"), t("dog.friendSub"), 3.2);
  return true;
}
