import { enterDream } from "./dream";
// Dialogi 3D:ssä: DOM-paneeli maailmamoottorin dialogin päällä. Dialogilogiikka on puhtaassa
// `src/world/dialogue.ts`:ssä; tämä moduuli vain piirtää ja välittää valinnat tilanomistajalle.
// Dialogin aikana maailma on pysäytetty (ei taistelua, ei aikaa), ja hiiren lukitus vapautetaan.
import { turnVillagerToward } from "../folk";
import { getLanguage, t, type TextKey } from "../i18n";
import { marketDaysLeft } from "../map/marketSeason";
import { numberWord } from "../numberWords";
import { combatLoadout, ITEMS, setSwordLook } from "../map/campaign";
import { PLAYER_LOOK, refreshHeroLook } from "./hero";
import { ARENA, dialoguePlace, sageRite, sceneLoadout } from "../world";
import type { ActiveDialogue, WorldRuntime } from "../world/runtime";
import { setState } from "./actor";
import { $ } from "./dom";
import { showMsg, showWorldMessages } from "./hud";
import { clearInputs, lockPointer } from "./input";
import { paused, toStartMenu } from "./loop";
import { burialTalk, startBurial } from "./burial";
import { beginCurseRite, curseRiteBusy } from "./curseRite";
import { careNode, careStart, finishCare, type CareDialogue } from "./care";
import { careLines } from "../rescueCareText";
import { removeWoundArrows } from "./hunt";
import { startLesson } from "./song";
import { beginLesson } from "./sageLesson";
import { SONGS, type SongId } from "../songLogic";
import { g, sfx } from "./state";
import { voiceUrl } from "../voice";
import { campaignStore, isCampaignVisit, repeatSiteHint, worldRuntime } from "./store";
import { prisonerAnswer, prisonerView } from "../world/prisonerDialogue";
import { greetedDogTalk } from "./dogFriend";
import { provokeLouhi } from "./louhi";
import { lootOpen, openHomeCache } from "./loot";
import { fetchNeedle } from "./wake";
import { mountTrade } from "./trade";
import { homeCacheFound } from "../world/homeDialogue";
import { MERCHANT_NPC_ID, pointMerchantToward } from "./merchant";
import { world } from "./view";
import type { TradeSeller } from "../marketTradeStock";
import type { MerchantTrade } from "../merchantTrade";

export let dialogueOpen = false;
interface PrisonerDialogue { view: ReturnType<typeof prisonerView>; onRelease: () => void }
type Panel = ActiveDialogue | CareDialogue | PrisonerDialogue;
let active: Panel | null = null;
/** Loppusanat, jotka odottavat tietäjän eleen päättymistä (`curseRite.ts`). */
let afterRite: ActiveDialogue | null = null;
let speaker = "";
/** Näytettävä muunnelma nykyisestä solmusta (arvotaan solmuun tullessa, ei joka piirrolla). */
let shownText: TextKey | null = null;
let shownChoices: TextKey[] = [];
let tradeSeller: TradeSeller | MerchantTrade | null = null;
let merchantTrade: MerchantTrade | null = null;
let tradeEntry: string | null = null;
let tradeOpen = false;
const MARKET_SELLERS: Partial<Record<string, TradeSeller>> = {
  kauppias: "trader",
  seppa_markkina: "smith",
  emanta_markkina: "housewife",
  nainen_arki: "maid",
};
const MERCHANT_TRADE_LINES = ["merchant.tradeOpen", "merchant.tradeOpen.2", "merchant.tradeOpen.3"] as const;
/** Viimeksi näytetty muunnelma solmua kohti: sama repliikki ei toistu kahdesti peräkkäin. */
const lastVariant = new Map<string, TextKey>();

/** Arpoo solmun repliikin muunnelmista yhden, mutta ei edellistä kertaa samassa solmussa. */
function pickVariant(view: ActiveDialogue["view"]): TextKey {
  const key = `${view.dialogueId}/${view.nodeId}`;
  const previous = lastVariant.get(key);
  const pool = view.variants.length > 1 ? view.variants.filter((v) => v !== previous) : view.variants;
  const chosen = pool[Math.floor(Math.random() * pool.length)] ?? view.text;
  lastVariant.set(key, chosen);
  return chosen;
}

function pickChoiceVariants(view: ActiveDialogue["view"]): TextKey[] {
  return view.choices.map((choice) => {
    const key = `${view.dialogueId}/${view.nodeId}/choice/${choice.id}`;
    const previous = lastVariant.get(key);
    const pool = choice.variants.length > 1 ? choice.variants.filter((variant) => variant !== previous) : choice.variants;
    const chosen = pool[Math.floor(Math.random() * pool.length)] ?? choice.text;
    lastVariant.set(key, chosen);
    return chosen;
  });
}

function showNode(next: Panel) {
  active = next;
  shownText = pickVariant(next.view);
  shownChoices = pickChoiceVariants(next.view);
  speakShown();
}

/** Näytetyn muunnelman puhe, jos sille on tiedosto (`src/voice.ts`); muuten edellinenkin vaikenee. */
function speakShown() {
  const url = shownText ? voiceUrl(getLanguage(), shownText) : undefined;
  if (url) void sfx.speak(url);
  else sfx.stopSpeech();
}

/** Vietyjen varusteiden luettelo heräämisen puheeseen: "pyörökilpi ja rengaspaita". */
function lostGear() {
  const names = (campaignStore().get().wake?.lost ?? []).map((itemId) => t(ITEMS[itemId].nameKey).toLowerCase());
  return new Intl.ListFormat(getLanguage(), { type: "conjunction" }).format(names);
}

function render() {
  if (!active) return;
  const { view } = active;
  $("dialogueName").textContent = speaker;
  $("dialogueText").textContent = t(shownText ?? view.text, { days: numberWord(marketDaysLeft(campaignStore().get()), getLanguage()), lost: lostGear() });
  if ("patient" in active && active.hint) $("dialogueText").append(" " + t(active.hint));
  const box = $("dialogueChoices");
  box.classList.remove("trade-panel");
  $("dialogueHint").hidden = "onRelease" in active && view.nodeId !== "oath";
  box.replaceChildren();
  const canTrade = tradeSeller !== null && tradeEntry === view.nodeId;
  if (canTrade) {
    const button = document.createElement("button");
    button.type = "button";
    const key = document.createElement("kbd");
    key.textContent = "1";
    const variantIndex = shownText === null ? 0 : view.variants.indexOf(shownText);
    const label = tradeSeller === merchantTrade ? MERCHANT_TRADE_LINES[variantIndex] ?? MERCHANT_TRADE_LINES[0] : "trade.open";
    button.append(key, t(label));
    button.addEventListener("click", openTrade);
    box.appendChild(button);
  }
  view.choices.forEach((choice, i) => {
    const button = document.createElement("button");
    button.type = "button";
    const key = document.createElement("kbd");
    key.textContent = String(i + (canTrade ? 2 : 1));
    button.append(key, t(shownChoices[i] ?? choice.text));
    if (choice.id === "forge-power") {
      const weapon = campaignStore().get().player.equipment.mainHand;
      if (weapon) button.append(` (${t(ITEMS[weapon].nameKey)})`);
    }
    button.addEventListener("click", () => choose(i));
    box.appendChild(button);
  });
  (box.firstElementChild as HTMLButtonElement | null)?.focus({ preventScroll: true });
}

function openTrade() {
  if (!tradeSeller) return;
  tradeOpen = true;
  $("dialogueText").textContent = "";
  $("dialogueHint").hidden = true;
  const box = $("dialogueChoices");
  box.classList.add("trade-panel");
  mountTrade(tradeSeller, box, () => {
    tradeOpen = false;
    if (merchantTrade && tradeSeller === merchantTrade && !merchantTrade.hasGoods(campaignStore().get())) {
      const topics = worldRuntime().startDialogue(ARENA, MERCHANT_NPC_ID, "empty");
      if (topics) showNode(topics);
    }
    render();
  });
}

function failureText(reason: string): TextKey {
  if (reason === "inventory-full") return "dialogue.inventoryFull";
  if (reason === "missing-item") return "dialogue.missingItem";
  if (reason === "effects-full") return "dialogue.effectsFull";
  return "dialogue.saveFailed";
}

/**
 * Puhe hahmolle: ilmoittaa moottorille `npc.talked`, ja jos hahmolla on tässä kohtauksessa
 * dialogi, avaa sen. Palauttaa true, jos dialogi avautui (muuten kutsuja näyttää vanhan nimiviestin).
 */
export function talkTo(npcId: string, name: string, runtime: WorldRuntime = worldRuntime()): boolean {
  // Pronssia vievää tai kiven yllä seisovaa tietäjää ei keskeytetä.
  const rite = npcId === "runolaulaja" ? sageRite() : null;
  if (rite?.busy || curseRiteBusy()) { showMsg(name, t("sagehome.riteBusy"), 1.4); return true; }
  if (burialTalk(npcId)) return true;
  if (npcId === "lovipuu" && homeCacheFound(campaignStore().get())) { openHomeCache(); return true; }
  // Selän takaa puhuteltu kyläläinen kääntyy puhujaan; dialogin aikana kyläläiset elävät reaaliajassa.
  if (g.player) turnVillagerToward(npcId, g.player.pos.x, g.player.pos.z);
  const care = careStart(npcId);
  if (care) return openNode(care, name);
  return ordinaryTalk(npcId, name, runtime, rite?.place() ?? dialoguePlace(npcId));
}

function ordinaryTalk(npcId: string, name: string, runtime: WorldRuntime, place = dialoguePlace(npcId)) {
  const posted = runtime.post({ type: "npc.talked", npcId, sceneId: ARENA });
  const start = runtime.startDialogue(ARENA, npcId, place);
  if (!start) {
    if (posted.saved) showWorldMessages(posted.result.messages);
    return greetedDogTalk(npcId, name);
  }
  const isMerchant = npcId === MERCHANT_NPC_ID && merchantTrade !== null;
  tradeSeller = isMerchant ? merchantTrade : ARENA === "market" ? MARKET_SELLERS[npcId] ?? null
    : ARENA === "smithy" && npcId === "seppa" ? "forge" : null;
  tradeEntry = isMerchant ? "goods" : start.view.nodeId;
  tradeOpen = false;
  return openNode(start, name);
}

function openNode(start: Panel, name: string) {
  showNode(start);
  speaker = name;
  dialogueOpen = true;
  clearInputs();
  setState(g.player, "idle");
  render();
  $("dialogue").classList.remove("hidden");
  showMsg("", "", 0.01);
  if (document.pointerLockElement) { g.choiceUnlock = true; document.exitPointerLock(); }
  return true;
}

function chooseCare(entry: CareDialogue, id: string) {
  const { patient, view: { npcId } } = entry;
  if (id === "leave") return closeDialogue();
  if (id === "topics") {
    if (!ordinaryTalk(npcId, patient.name, worldRuntime())) closeDialogue();
    return;
  }
  if (id === "pull" || id === "sing") removeWoundArrows(patient);
  if (id !== "sing") {
    showNode(careNode(patient, npcId, id === "pull" ? "pulled" : "help"));
    render();
    return;
  }
  closeDialogue();
  startLesson("heal", {
    npcId, name: patient.name, care: true,
    done(hits) {
      const result = finishCare(entry, hits);
      if (result === "gone") return;
      if (result === "dead") {
        showMsg(patient.name, t(careLines.death[Math.floor(Math.random() * careLines.death.length)]), 4);
        return;
      }
      const healed = result === "rewarded" || result === "healed";
      const next = careNode(patient, npcId, healed ? "thanks" : undefined);
      if (result === "rewarded") next.hint = "care.reward";
      if (result === "saveFailed") next.hint = "dialogue.saveFailed";
      openNode(next, patient.name);
    },
  });
}

export function talkToPrisoner(onRelease: () => void): boolean {
  if (dialogueOpen) return false;
  return openNode({ view: prisonerView(), onRelease }, t("mercy.name"));
}

function choosePrisoner(entry: PrisonerDialogue, id: string) {
  if (id === "go") return closeDialogue();
  const store = campaignStore();
  const answer = prisonerAnswer(store.get(), entry.view, id);
  if (!answer) return;
  const { state, siteId } = answer;
  if (siteId && isCampaignVisit()) {
    if (!state || !store.update(() => state).ok) {
      // Valinta säilyy uusintaa varten. Vapautus onnistuu myös täyden tallennustilan aikana.
      render();
      $("dialogueText").append(" " + t("dialogue.saveFailed"));
      return;
    }
    repeatSiteHint(siteId);
  }
  showNode({ ...entry, view: answer.view });
  render();
}

function choose(index: number) {
  if (!active) return;
  const choice = active.view.choices[index];
  if (!choice) return;
  if ("onRelease" in active) return choosePrisoner(active, choice.id);
  if ("patient" in active) return chooseCare(active, choice.id);
  const runtime = worldRuntime();
  const entry = choice.id === "ask-goods" && active.view.npcId === MERCHANT_NPC_ID
    && merchantTrade && !merchantTrade.hasGoods(campaignStore().get())
    ? runtime.startDialogue(ARENA, MERCHANT_NPC_ID, "empty") ?? active
    : active;
  const outcome = runtime.choose(entry, choice.id);
  if (!outcome.saved) {
    showMsg(t(failureText(outcome.reason)), "", 1.6);
    return;
  }
  if (outcome.actions.some((action) => action.kind === "npcState" && action.npcId === "urho" && action.state === "armed")) {
    const equipment = campaignStore().get().player.equipment;
    const loadout = combatLoadout(equipment);
    if (loadout) { PLAYER_LOOK.loadout = sceneLoadout(loadout); setSwordLook(PLAYER_LOOK, equipment); refreshHeroLook(); }
  }
  showWorldMessages(outcome.messages);
  const lesson = outcome.actions.find((a) => a.kind === "songLesson");
  const cache = outcome.actions.some((action) => action.kind === "openHomeCache");
  const npcId = active.view.npcId;
  const lifted = outcome.actions.find((action) => action.kind === "cursesLifted");
  if (outcome.next && lifted) {
    // Tietäjän ele ensin, loppusanat sen jälkeen. Esc sulkee puheen: ele jatkuu, mutta loppusanat jäävät pois.
    const next = outcome.next;
    active = null;
    afterRite = next;
    $("dialogue").classList.add("hidden");
    beginCurseRite(npcId, lifted.bronze, () => {
      showMsg(t(lifted.count > 1 ? "curse.liftedMany" : "curse.lifted"), t("curse.liftedSub"), 4);
      if (afterRite !== next) return;
      afterRite = null;
      showNode(next);
      render();
      $("dialogue").classList.remove("hidden");
    });
  } else if (outcome.next && outcome.actions.some((action) => action.kind === "digNeedle")) {
    // Muori käy kodan takana: puhe jatkuu, kun hän on takaisin.
    const next = outcome.next;
    active = null;
    $("dialogue").classList.add("hidden");
    fetchNeedle(() => { showNode(next); render(); $("dialogue").classList.remove("hidden"); });
  } else if (outcome.next) {
    showNode(outcome.next);
    render();
  } else closeDialogue(cache);   // saalisikkuna tarvitsee hiiren: sitä ei lukita välillä
  for (const action of outcome.actions) {
    if (action.kind === "startEncounter") {
      if (action.encounterId === "dream") enterDream();
      else if (action.encounterId === "louhi") provokeLouhi();
      else if (!startBurial(action.encounterId)) console.warn("Tuntematon kohtaaminen:", action.encounterId);
    } else if (action.kind === "npcState") world.setNpcState(action.npcId, action.state);
    else if (action.kind === "merchantPoint") pointMerchantToward(action.dx, action.dz);
    else if (action.kind === "returnToMap") toStartMenu();
  }
  if (cache) openHomeCache();
  // Opetus alkaa vasta, kun dialogi on suljettu ja valinnan tila tallennettu.
  if (lesson && Object.prototype.hasOwnProperty.call(SONGS, lesson.songId)) {
    beginLesson(lesson.songId as SongId, { npcId, name: speaker });
  }
}

export function closeDialogue(silent = false) {
  if (!dialogueOpen) return;
  // Esc voi kuitata valan, mutta ei ohittaa sitä. Kentän nollaus purkaa puheen ilman seurauksia.
  const prisoner = !silent && active && "onRelease" in active ? active : null;
  if (prisoner && prisoner.view.nodeId !== "oath") return;
  dialogueOpen = false;
  active = null;
  afterRite = null;
  sfx.stopSpeech();
  shownText = null;
  shownChoices = [];
  tradeSeller = null;
  tradeEntry = null;
  tradeOpen = false;
  $("dialogue").classList.add("hidden");
  $("dialogueChoices").replaceChildren();
  clearInputs();
  prisoner?.onRelease();
  if (!silent && !paused && !lootOpen) lockPointer();
}

/** Numeronäppäimet valitsevat vaihtoehdon. Esc käsitellään `input.ts`:ssä. */
export function initDialogue(merchant: MerchantTrade | null = null) {
  merchantTrade = merchant;
  window.addEventListener("keydown", (e) => {
    if (!active || tradeOpen || e.repeat) return;
    const match = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (!match) return;
    e.preventDefault();
    const index = Number(match[1]) - 1;
    if (tradeSeller && tradeEntry === active.view.nodeId) {
      if (index === 0) openTrade();
      else choose(index - 1);
    } else choose(index);
  });
}
