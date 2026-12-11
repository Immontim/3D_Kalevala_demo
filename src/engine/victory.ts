// Voitto: leirin viimeisen aallon kaaduttua tulos kerrotaan maailmamoottorille (`battle.won`), jonka
// sääntö merkitsee kampanjan voitetuksi ja tallentaa loppuruudun tilastot, ja peli palaa kartalle,
// jossa loppuruutu näytetään (src/map/ending.ts).
import { t } from "../i18n";
import { ARENA } from "../world";
import { FINAL_WAVE } from "../waves";
import { showMsg } from "./hud";
import { returnToMap } from "./leave";
import { worldRuntime } from "./store";

/** Palauttaa false, jos tallennus epäonnistui (voittoa ei merkitty, ja kutsuja yrittää uudelleen). */
export function finishVictory(): boolean {
  const posted = worldRuntime().post({ type: "battle.won", sceneId: ARENA, wave: FINAL_WAVE });
  if (!posted.saved) {
    showMsg(t("dialogue.saveFailed"), "", 2);
    return false;
  }
  returnToMap("clearing");
  return true;
}
