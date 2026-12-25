// Herääminen häviön jälkeen: silmät avautuvat mustasta, sankari on noussut vuoteesta pihalle ja hoitaja
// aloittaa puheen itse. Puhe on tavallinen dialogi (`world/wakeDialogue.ts`).
import { sceneUrl, type AppRoute } from "../app/route";
import { folkBody } from "../folk";
import { TALKABLES } from "../interact";
import { t } from "../i18n";
import type { CampaignState } from "../map/campaign";
import { wakeScene } from "../map/defeat";
import { homecomingScene } from "../map/homecoming";
import { MUORI_BED_DOOR } from "../muoriLayout";
import { ARENA, groundHeight, muoriState, yardHousewifeId } from "../world";
import { $ } from "./dom";
import { setOpacity } from "./exit";
import { showMsg } from "./hud";
import { aim, g } from "./state";
import { campaignStore } from "./store";
import { talkTo } from "./dialogue";
import { world } from "./view";

const EYES_SECONDS = 2.2;
const DIG_WALK = 2.6;
const DIG_DARK = 1.1;
/** Hoitajan etäisyys sankarista talon pihalla (m). */
const BESIDE = 1.9;

let phase: "off" | "waiting" | "opening" = "off";
let clock = 0;
let woke = false;
let dig: { clock: number; done: () => void; given: boolean } | null = null;

/** Heräsikö sankari tässä kohtauksessa. Hän ei silloin tullut paikalle omasta tahdostaan (`leave.ts`). */
export function wokeHere() { return woke; }

/** Kesken jäänyt herääminen jatkuu oikeassa paikassa, vaikka sivu ladattaisiin uudelleen. */
export function pendingWakeUrl(campaign: CampaignState, route: Extract<AppRoute, { mode: "scene" }>): string | null {
  if (!route.returnToMap) return null;
  const target = wakeScene(campaign) ?? homecomingScene(campaign);
  if (!target || (target.scene === route.scene && target.site === route.site)) return null;
  return sceneUrl(location.href, target.scene, true, target.site).href;
}

/** Ennen maailman rakentamista: tunnistaa heräämisen ja tuo muorin ovelle. */
export function configureWake(campaign: CampaignState, route: Extract<AppRoute, { mode: "scene" }>) {
  woke = route.returnToMap && !!campaign.wake && campaign.wake.siteId === route.site;
  if (!woke) return;
  phase = "waiting";
  muoriState.waking = route.scene === "muori";
}

/** Aloitusikkuna on musta, ja sen nappi avaa silmät. */
export function initWakeMenu() {
  if (!woke) return;
  document.body.classList.add("waking");
  const tag = document.querySelector<HTMLElement>("#start .tag");
  if (tag) tag.textContent = t("wake.start");
  $("startBtn").textContent = t("wake.open");
  setOpacity(1);
  syncNeedle();
}

/** Neula näkyy vyöllä vasta, kun muori on antanut sen. */
function syncNeedle() {
  g.player.fighter.hideWeapon(!!campaignStore().get().wake?.needle && !dig?.given);
}

const carerId = () => ARENA === "muori" ? "muori" : ARENA === "lakefarm" ? "rantaemanta" : yardHousewifeId();

function placeHero(): boolean {
  const body = folkBody(carerId());
  if (!body) return false;
  let at: { x: number; z: number };
  if (ARENA === "muori") {
    at = MUORI_BED_DOOR;
  } else {
    // Talossa hoitaja voi olla missä puuhassa tahansa: sankari nousee hänen viereensä, vapaaseen kohtaan.
    const spots = Array.from({ length: 12 }, (_, i) => body.root.rotation.y + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 6)
      .map((yaw) => ({ x: body.x + Math.sin(yaw) * BESIDE, z: body.z + Math.cos(yaw) * BESIDE }));
    at = spots.find(({ x, z }) => world.collision.discFree(x, z, 0.5)) ?? spots[0];
  }
  const free = world.collision.depenetrateDisc(at.x, at.z, 0.5);
  g.player.pos.set(free.x, groundHeight(free.x, free.z), free.z);
  g.player.yaw = aim.yaw = Math.atan2(body.x - free.x, body.z - free.z);
  return true;
}

export function updateWake(realDt: number) {
  if (dig) updateDig(realDt);
  if (phase === "off" || !g.running) return;
  if (phase === "waiting") {
    if (!placeHero()) return;   // hahmojen mallit latautuvat vielä: ruutu pysyy mustana
    phase = "opening";
    clock = 0;
    return;
  }
  clock += realDt;
  setOpacity(1 - Math.min(1, clock / EYES_SECONDS));
  if (clock < EYES_SECONDS) return;
  phase = "off";
  const id = carerId();
  talkTo(id, TALKABLES.find((talkable) => talkable.id === id)?.name ?? "");
}

/** Muori lähtee kodan taakse, ruutu pimenee hetkeksi ja hän on takaisin neula kädessään. Puhe jatkuu `done`-kutsusta. */
export function fetchNeedle(done: () => void) {
  dig = { clock: 0, done, given: false };
  const muori = folkBody("muori");
  if (muori) muoriState.routine?.send(muori, "dig");
}

function updateDig(realDt: number) {
  const d = dig!;
  d.clock += realDt;
  const dark = DIG_WALK + DIG_DARK;
  setOpacity(d.clock < DIG_WALK ? Math.max(0, d.clock - DIG_WALK + 0.7) / 0.7 : d.clock < dark ? 1 : Math.max(0, 1 - (d.clock - dark) / 0.7));
  if (!d.given && d.clock >= DIG_WALK + 0.3) {
    d.given = true;
    syncNeedle();
    const muori = folkBody("muori"), door = muoriState.routine?.stations.find(({ key }) => key === "door");
    if (muori && door) {
      muori.place(door.x, door.z, g.player.pos);
      muoriState.routine!.send(muori, "door");
    }
  }
  if (d.clock < dark + 0.7) return;
  setOpacity(0);
  dig = null;
  showMsg(t("wake.needleGiven"), t("wake.needleGivenSub"), 5);
  d.done();
}

export function wakeBusy() { return phase !== "off" || dig !== null; }
