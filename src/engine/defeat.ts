// Sankarin kaatuminen kampanjassa: menetykset, siirto ja herääminen tallennetaan heti yhtenä muutoksena
// (`map/defeat.ts`), ruutu häipyy mustaksi ja sivu vaihtuu paikkaan, jossa sankari herää (`engine/wake.ts`).
import { sceneUrl } from "../app/route";
import { t, type TextKey } from "../i18n";
import { applyDefeat, wakeScene } from "../map/defeat";
import type { DefeatCause } from "../map/wake";
import { ARENA, raiderCampState, yardState } from "../world";
import { withFlag } from "../world/state";
import { coupleSurvivors } from "./couple";
import { $, isTouch } from "./dom";
import { setOpacity } from "./exit";
import { heroAtPeace } from "./hero";
import { showMsg } from "./hud";
import { huntDeathTitleKey } from "./hunt";
import { g } from "./state";
import { campaignStore, isCampaignVisit } from "./store";
import { traderCanThank } from "./trader";

/** Kaatunut näkyy hetken maassa ennen häivytystä (reaaliaikaa, s). */
const FALL_SECONDS = 2.4;
const FADE_SECONDS = 1.6;
/** Pakovihje näytetään, kun elämää on jäljellä enintään tämä osuus. */
const HINT_HP = 0.25;

let clock = 0;
let leave: (() => void) | null = null;

export function defeatPending() { return leave !== null; }

function defeatCause(): DefeatCause {
  if (ARENA === "ambush") return "path";
  if (raiderCampState.active) return "camp";
  if (ARENA === "yard" && yardState.raid === "attack") return "farm";
  if (ARENA === "cairnfield") return "louhi";
  if (ARENA === "herbbog") return "viper";
  return ARENA === "raidercamp" || ARENA === "clearing" || ARENA === "homestead" ? "final" : "beast";
}

const TITLES: Record<Exclude<DefeatCause, "beast">, TextKey> = {
  path: "ambush.deathTitle", camp: "raiderCamp.deathTitle", louhi: "wake.louhiDown", final: "wake.finalDown", viper: "wake.viperDown", farm: "farmRaid.deathTitle",
};

/**
 * Aloittaa häviön kampanjassa. Suoraan avatussa kohtauksessa palauttaa false: siellä yritetään uudelleen.
 * `goToMap` on varatie, jos tallennus ei onnistu: silloin mitään ei viedä.
 */
export function beginDefeat(goToMap: () => void, scene?: { title: TextKey; sub: TextKey } | null): boolean {
  if (!isCampaignVisit()) return false;
  const cause = defeatCause();
  const companion = cause !== "path" ? null : traderCanThank() ? "trader" : coupleSurvivors() > 0 ? "couple" : null;
  const rolls = [Math.random(), Math.random()] as const;
  const update = campaignStore().update((state) => applyDefeat(state, { cause, companion, rolls }) ?? state);
  if (!update.ok) console.warn("Häviö: tallennus epäonnistui, palataan kartalle");
  const target = update.changed ? wakeScene(update.state) : null;
  clock = 0;
  leave = target ? () => { location.href = sceneUrl(location.href, target.scene, true, target.site).href; } : goToMap;
  showMsg(t(scene?.title ?? (cause === "beast" ? huntDeathTitleKey() : TITLES[cause])), t(scene?.sub ?? "wake.fading"), 9999);
  return true;
}

/** Häivytys kulkee reaaliajassa. */
export function updateDefeat(realDt: number) {
  if (!leave) { updateEscapeHint(); return; }
  if (clock >= FALL_SECONDS + FADE_SECONDS) return;
  clock += realDt;
  setOpacity(Math.max(0, Math.min(1, (clock - FALL_SECONDS) / FADE_SECONDS)));
  if (clock >= FALL_SECONDS + FADE_SECONDS) leave();
}

/** Valikosta ei pääse kartalle kesken taistelun: pakoon juostaan polunsuusta. */
export function escapeLocked() {
  return ARENA !== "dream" && isCampaignVisit() && g.running && !heroAtPeace();
}

/** Paluunapin tila taukovalikon avautuessa. */
export function syncEscapeButton() {
  if (!isCampaignVisit()) return;
  const button = $("menuBtn") as HTMLButtonElement;
  button.disabled = escapeLocked();
  button.textContent = t(ARENA === "dream" ? "dream.wake" : button.disabled ? "pause.fleeOnly" : "map.return");
}

let hintChecked = false;
function updateEscapeHint() {
  if (hintChecked || !g.running || g.gameOver || !g.player || g.player.hp > g.player.stats.maxHp * HINT_HP || !escapeLocked()) return;
  hintChecked = true;
  if (campaignStore().get().engine.flags["escape.hinted"]) return;
  campaignStore().update((state) => ({ ...state, engine: withFlag(state.engine, "escape.hinted", true) }));
  showMsg(t("exit.escapeHint"), "", 3.5);
}

/** Uuden yrityksen ohje suoraan avatussa kohtauksessa. */
export function showRetry() {
  showMsg(t("death.title"), t(isTouch ? "death.touch" : "death.keyboard"), 9999);
}
