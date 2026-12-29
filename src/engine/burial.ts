// Isän saatto kotirannassa: kokoa halot, tuohet ja kivet, rakenna rovio, sytytä, laula ja peitä aamulla luut kivillä.
// Mitään ei tallenneta ennen aamua, joten kesken jätetty saatto alkaa seuraavalla käynnillä alusta. Pelin kello ei liiku.
import { t, type TextKey } from "../i18n";
import { TALKABLES } from "../interact";
import { fatherState } from "../map/homeFather";
import { ARENA, groundHeight, homeBurial, homeGatherSpots, homeRiteSpot, homeState, type HomeGatherId } from "../world";
import { setState } from "./actor";
import { talkTo } from "./dialogue";
import { setOpacity } from "./exit";
import { showMsg, showWorldMessages } from "./hud";
import { clearInputs } from "./input";
import type { Pickable } from "./sceneItems";
import { startLesson } from "./song";
import { aim, g, sfx } from "./state";
import { campaignStore, worldRuntime } from "./store";
import { world } from "./view";

type Phase = "off" | "gather" | "build" | "pyre" | "approach" | "kindle" | "song" | "burn" | "dark" | "morning";
/** Vaiheiden kestot (s). Sytytyksen lopussa liekit ovat täydet ja laulu alkaa. */
const SECONDS = { fade: 0.6, hold: 0.7, kindle: 4.2, burn: 4.6, dark: 1.8, morning: 2.4 } as const;
const GATHER: readonly HomeGatherId[] = ["wood", "bark", "stones"];

let phase: Phase = "off";
let clock = 0;
let swapped = false;
let songPower = 0;
const gathered = new Set<HomeGatherId>();

/** Ruutu pimenee, liekit syttyvät tai palavat loppuun: sankari seisoo paikallaan. Laulu lukitsee hänet itse. */
export function burialBusy() { return phase === "build" || phase === "approach" || phase === "kindle" || phase === "burn" || phase === "dark" || phase === "morning"; }

const enter = (next: Phase) => { phase = next; clock = 0; swapped = false; };

export function startBurial(encounterId: string): boolean {
  if (ARENA !== "home" || !homeBurial) return false;
  if (encounterId === "burial" && phase === "gather") {
    showMsg(t("burial.gather"), gathered.size ? t("burial.left", { items: missing() }) : t("burial.gatherSub"), 8);
    return true;
  }
  if (encounterId === "burial-fire" && phase === "pyre") { enter("approach"); return true; }
  return false;
}

const missing = () => GATHER.filter((id) => !gathered.has(id)).map((id) => t(`burial.${id}`).toLowerCase()).join(", ");

/** Isän kohta puhuteltuna saaton aikana. False = tavallinen dialogi. */
export function burialTalk(npcId: string): boolean {
  if (ARENA !== "home") return false;
  if (burialBusy() || phase === "song") return true;
  if (npcId !== "isa") return false;
  if (phase === "gather" && gathered.size === GATHER.length) { enter("build"); return true; }
  return phase === "pyre" && talkTo("rovio", t("folk.rovio"));
}

/** Isän kohdan nimi ja tähtäyspisteen teksti saaton vaiheen mukaan. */
export function fatherLabel(): { label: string; prompt?: string; lift?: number } {
  if (phase === "pyre") return { label: t("folk.rovio"), lift: 0.45 };
  const state = fatherState(campaignStore().get());
  const label = t(state === "covered" ? "folk.isa" : `folk.isa.${state}` as TextKey);
  return phase === "gather" && gathered.size === GATHER.length ? { label, prompt: t("burial.build") } : { label };
}

export function burialPickables(): Pickable[] {
  if (phase !== "gather") return [];
  const spots = homeGatherSpots();
  return GATHER.filter((id) => !gathered.has(id)).map((id) => ({
    id: `burial:${id}`, ...spots[id], label: t(`burial.${id}`), room: () => true, fullText: "",
    take() {
      gathered.add(id);
      homeBurial?.takeGather(id);
      sfx.impactThud(id !== "bark");
      if (gathered.size === GATHER.length) showMsg(t("burial.ready"), t("burial.readySub"), 4);
      else showMsg(t(`burial.${id}`), t("burial.left", { items: missing() }), 3);
      return true;
    },
  }));
}

function standAtPyre() {
  const at = homeRiteSpot();
  const free = world.collision.depenetrateDisc(at.x, at.z, 0.45);
  g.player.pos.set(free.x, groundHeight(free.x, free.z), free.z);
  g.player.yaw = aim.yaw = at.yaw;
  aim.pitch = 0;
  setState(g.player, "idle");
}

/** Pimennyksen kulku: `swap` tehdään mustassa, true kun ruutu on taas auki. */
function throughDark(swap: () => void): boolean {
  const dark = SECONDS.fade + SECONDS.hold;
  setOpacity(clock < SECONDS.fade ? clock / SECONDS.fade : clock < dark ? 1 : Math.max(0, 1 - (clock - dark) / SECONDS.fade));
  if (!swapped && clock >= SECONDS.fade) { swapped = true; swap(); }
  if (clock < dark + SECONDS.fade) return false;
  setOpacity(0);
  return true;
}

/** Aamu: isä on haudattu, jos tallennus onnistuu. Muuten rovio jää sytyttämättä uutta yritystä varten. */
function commit() {
  const posted = worldRuntime().post({ type: "song.performed", songId: "burial", context: "lesson", success: true, hits: 0, sceneId: ARENA });
  const buried = fatherState(campaignStore().get()) === "buried";
  homeBurial!.fire = 0;
  homeBurial!.setStage(buried ? "grave" : "pyre");
  standAtPyre();
  if (!buried) {
    setOpacity(0);
    enter("pyre");
    showMsg(t("dialogue.saveFailed"), "", 3);
    return;
  }
  homeState.rite = false;
  const talkable = TALKABLES.find(({ id }) => id === "isa");
  if (talkable) talkable.name = t("folk.isa.buried");
  enter("morning");
  showWorldMessages(posted.result.messages, 7);
}

export function updateBurial(realDt: number) {
  // Muorin eväiden kanssa kotiin tultua tarpeet voi koota heti, puhumatta ensin isän kohdalla.
  if (phase === "off" && homeState.rite && homeBurial) { enter("gather"); homeBurial.showGather(true); }
  if (phase === "off" || phase === "gather" || phase === "pyre" || phase === "song" || !homeBurial) return;
  clock += realDt;
  clearInputs();
  if (phase === "build") {
    if (!throughDark(() => { homeBurial!.setStage("pyre"); standAtPyre(); sfx.impactThud(true); })) return;
    enter("pyre");
    showMsg(t("burial.built"), t("burial.builtSub"), 4);
  } else if (phase === "approach") {
    if (!throughDark(standAtPyre)) return;
    enter("kindle");
    sfx.fireKindle(SECONDS.kindle);
  } else if (phase === "kindle") {
    const k = Math.min(1, clock / SECONDS.kindle);
    homeBurial.fire = k * k;
    if (k < 1) return;
    sfx.fireRush(0.8);
    enter("song");
    songPower = g.songPower;
    startLesson("burial", { npcId: "isa", name: "", done() {
      // Saatto ei kuluta taistelulaulujen voimaa.
      g.songPower = songPower;
      enter("burn");
      sfx.fireRush(1);
      showMsg(t("burial.farewell"), t("burial.farewellSub"), SECONDS.burn);
    } });
  } else if (phase === "burn") {
    setOpacity(Math.max(0, Math.min(1, (clock - SECONDS.burn + 1.6) / 1.6)));
    if (clock >= SECONDS.burn) enter("dark");
  } else if (phase === "dark") {
    if (clock >= SECONDS.dark) commit();
  } else {
    setOpacity(Math.max(0, 1 - clock / SECONDS.morning));
    if (clock >= SECONDS.morning) { setOpacity(0); enter("off"); }
  }
}

/** Savutestit: `__game.burial()`. */
export function burialDebug() {
  return { phase, clock: +clock.toFixed(2), gathered: [...gathered], father: fatherState(campaignStore().get()), fire: homeBurial?.fire ?? null };
}
