// Loppukohtaus: silmät avautuvat muorin pihalla, sisko on mukana ja muori puhuu ensin. Puheen jälkeen ruutu
// pimenee ja kartta näyttää loppuruudun. Rakenne on sama kuin heräämisellä (wake.ts).
import type { AppRoute } from "../app/route";
import { clipVillager, folkBody } from "../folk";
import { t } from "../i18n";
import { TALKABLES } from "../interact";
import type { CampaignState } from "../map/campaign";
import { homecomingScene, withoutHomecoming } from "../map/homecoming";
import { MUORI_HOMECOMING } from "../muoriLayout";
import { groundHeight, muoriState } from "../world";
import { dialogueOpen, talkTo } from "./dialogue";
import { $ } from "./dom";
import { setOpacity } from "./exit";
import { returnToMap } from "./leave";
import { aim, g } from "./state";
import { campaignStore } from "./store";
import { world } from "./view";

const EYES_SECONDS = 2.4, CLOSE_SECONDS = 2.2;
let phase: "off" | "waiting" | "opening" | "talking" | "closing" | "left" = "off";
let clock = 0;

export function configureHomecoming(campaign: CampaignState, route: Extract<AppRoute, { mode: "scene" }>) {
  if (route.scene !== "muori") return;
  muoriState.sister = campaign.engine.flags["campaign.won"] === true;
  if (!route.returnToMap || homecomingScene(campaign)?.site !== route.site) return;
  muoriState.homecoming = true;
  phase = "waiting";
}

export function initHomecomingMenu() {
  if (phase === "off") return;
  document.body.classList.add("waking");
  const tag = document.querySelector<HTMLElement>("#start .tag");
  if (tag) tag.textContent = t("final.start");
  $("startBtn").textContent = t("final.open");
  setOpacity(1);
}

export function homecomingBusy() { return phase !== "off" && phase !== "talking"; }

export function updateHomecoming(realDt: number) {
  if (phase === "off" || phase === "left" || !g.running) return;
  if (phase === "waiting") {
    const muori = folkBody("muori");
    if (!muori || !clipVillager("sisko")) return;   // mallit latautuvat vielä: ruutu pysyy mustana
    const { hero } = MUORI_HOMECOMING, free = world.collision.depenetrateDisc(hero.x, hero.z, 0.5);
    g.player.pos.set(free.x, groundHeight(free.x, free.z), free.z);
    g.player.yaw = aim.yaw = Math.atan2(muori.x - free.x, muori.z - free.z);
    phase = "opening";
    clock = 0;
    return;
  }
  clock += realDt;
  if (phase === "opening") {
    setOpacity(1 - Math.min(1, clock / EYES_SECONDS));
    if (clock < EYES_SECONDS) return;
    talkTo("muori", TALKABLES.find(({ id }) => id === "muori")?.name ?? "");
    phase = "talking";
  } else if (phase === "talking") {
    if (dialogueOpen) return;
    phase = "closing";
    clock = 0;
  } else {
    setOpacity(Math.min(1, clock / CLOSE_SECONDS));
    if (clock < CLOSE_SECONDS) return;
    // Epäonnistunut tallennus: yritetään hetken päästä uudelleen, ettei kohtaus ala alusta.
    if (!campaignStore().update(withoutHomecoming).ok) { clock = CLOSE_SECONDS - 1; return; }
    phase = "left";
    returnToMap("muori");
  }
}
