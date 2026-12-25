// Voitto: tulos kerrotaan maailmamoottorille (`battle.won`), jonka sääntö merkitsee kampanjan voitetuksi ja
// tallentaa loppuruudun tilastot. Pääleiristä kuljetaan muorin luo loppukohtaukseen (homecoming.ts); loppuruutu
// näytetään kartalla (src/map/ending.ts).
import { sceneUrl } from "../app/route";
import { t } from "../i18n";
import { beginHomecoming, homecomingScene } from "../map/homecoming";
import { ARENA } from "../world";
import { FINAL_WAVE } from "../waves";
import { recoverPlayerShield } from "./hero";
import { showMsg } from "./hud";
import { returnToMap } from "./leave";
import { campaignStore, isCampaignVisit, worldRuntime } from "./store";

/** Palauttaa false, jos tallennus epäonnistui (voittoa ei merkitty, ja kutsuja yrittää uudelleen). */
export function finishVictory(): boolean {
  const posted = worldRuntime().post({ type: "battle.won", sceneId: ARENA, wave: FINAL_WAVE });
  if (!posted.saved) {
    showMsg(t("dialogue.saveFailed"), "", 2);
    return false;
  }
  if (ARENA === "raidercamp" && isCampaignVisit()) {
    recoverPlayerShield();
    const update = campaignStore().update((state) => beginHomecoming(state) ?? state);
    const home = update.ok ? homecomingScene(update.state) : null;
    if (home) { location.href = sceneUrl(location.href, home.scene, true, home.site).href; return true; }
  }
  returnToMap(ARENA);
  return true;
}
