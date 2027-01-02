// Efektien soveltaminen. Efektilista on atominen: jos yksikin epäonnistuu (esim. tavarat eivät
// mahdu mukaan), mikään sen vaikutus ei tule voimaan. Efektit eivät kosketa maailma-aikaa
// (`worldMinutes`): 3D-kohtaus ei kuluta aikaa.
import { drinkDarkDream } from "./dreamQuest";
import { takeUrhoSword } from "./urhoGift";
import { setSceneItemTakeMode, tryAddItem, tryRemoveItem, tryRemoveTagged, type CampaignState, type SiteInstanceKind } from "../map/campaign";
import type { TextKey } from "../i18n";
import { tryTakeBronzeRing, tryTakeHalfRing, type BronzePiece } from "../bronzeRing";
import { revealHuntTip } from "../map/huntGrounds";
import { revealEsker, revealRaiderCamp } from "../map/storySites";
import { curseCount, tryAddLongEffect, withoutCurses } from "../map/longEffects";
import { revealSiteOnMap } from "../map/reveal";
import { OFFERING_CAIRN_ID } from "../map/sites";
import { withoutWake } from "../map/defeat";
import { currentMoonMark, worldTimeCounterMark } from "./conditions";
import { resolveInstanceId, resolveSiteId } from "./instances";
import { merchantDestination, merchantGiftMeat } from "./merchantAdvice";
import { marketMark } from "../map/marketSeason";
import { totalDays } from "../map/uiState";
import { recordDeed } from "./reputation";
import { withCounterAdded, withCounterSet, withFlag } from "./state";
import type { Effect, OutAction, OutMessage, WorldData } from "./types";

export type EffectFailure = "inventory-full" | "missing-item" | "unknown-flag" | "unknown-counter" | "unknown-site" | "effects-full";

export type ApplyResult =
  | { ok: true; state: CampaignState; messages: OutMessage[]; actions: OutAction[] }
  | { ok: false; reason: EffectFailure; detail: string; state: CampaignState; messages: []; actions: [] };

const REVEALED_SITE_NAME: Record<SiteInstanceKind, TextKey> = {
  yard: "yard.title",
  smithy: "arena.smithy.name",
  camp: "raiderCamp.title",
  raiderCamp: "raiderCamp.title",
  hunt: "world.site.hunt",
  esker: "world.site.esker",
  lakeside: "world.site.lakeside",
  cairn: "arena.cairnfield.name",
  market: "arena.market.name",
  sagehome: "arena.sagehome.name",
  lakefarm: "arena.lakefarm.name",
  home: "arena.home.name",
  muori: "arena.muori.name",
  herbbog: "arena.herbbog.name",
};

function revealedSiteMessages(before: CampaignState, after: CampaignState): OutMessage[] {
  if (before.world.knownSiteIds === after.world.knownSiteIds) return [];
  return after.world.siteInstances
    .filter((site) => after.world.knownSiteIds.includes(site.id) && !before.world.knownSiteIds.includes(site.id))
    .map((site) => ({
      text: "world.siteRevealed",
      sub: site.kind === "yard" && site.archer ? "world.site.archerYard"
        : site.id === OFFERING_CAIRN_ID ? "world.site.offeringCairn"
        : REVEALED_SITE_NAME[site.kind],
    }));
}

export function applyEffects(state: CampaignState, effects: readonly Effect[], data: WorldData): ApplyResult {
  let current = state;
  const messages: OutMessage[] = [];
  const actions: OutAction[] = [];
  let bronze: readonly BronzePiece[] = [];
  for (const effect of effects) {
    switch (effect.kind) {
      case "setFlag": {
        if (!data.flags[effect.flag]) return fail(state, "unknown-flag", `tuntematon lippu ${effect.flag}`);
        const engine = withFlag(current.engine, effect.flag, effect.value ?? true);
        if (engine !== current.engine) current = { ...current, engine };
        break;
      }
      case "addCounter": {
        if (!data.counters[effect.counter]) return fail(state, "unknown-counter", `tuntematon laskuri ${effect.counter}`);
        const engine = withCounterAdded(current.engine, effect.counter, effect.amount, data.counters[effect.counter].max);
        if (engine !== current.engine) current = { ...current, engine };
        break;
      }
      case "recordDeed":
        current = recordDeed(current, effect.deed);
        break;
      case "giveItem": {
        const inventory = tryAddItem(current.player.inventory, effect.itemId, effect.quantity);
        if (!inventory) return fail(state, "inventory-full", `${effect.itemId} ×${effect.quantity} ei mahdu inventaarioon`);
        current = { ...current, player: { ...current.player, inventory } };
        break;
      }
      case "drinkDarkDream":
        current = drinkDarkDream(current);
        actions.push({ kind: "startEncounter", encounterId: "dream" });
        break;
      case "forgePowerRune":
        if (!current.player.equipment.mainHand) return fail(state, "missing-item", "ase puuttuu");
        current = { ...current, player: { ...current.player, mainHandRune: "power" } };
        break;
      case "giveUrhoSword": {
        const next = takeUrhoSword(current);
        if (!next) return fail(state, "missing-item", "lahjoitettava miekka tai varalle jäävä lähitaisteluase puuttuu");
        current = next; break;
      }
      case "takeItem": {
        const inventory = tryRemoveItem(current.player.inventory, effect.itemId, effect.quantity);
        if (!inventory) return fail(state, "missing-item", `${effect.itemId} ×${effect.quantity} ei löydy inventaariosta`);
        current = { ...current, player: { ...current.player, inventory } };
        break;
      }
      case "takeTagged": {
        const inventory = tryRemoveTagged(current.player.inventory, effect.tag, effect.quantity);
        if (!inventory) return fail(state, "missing-item", `${effect.tag} ×${effect.quantity} ei löydy inventaariosta`);
        current = { ...current, player: { ...current.player, inventory } };
        break;
      }
      case "takeMerchantMeat": {
        const meat = merchantGiftMeat(current);
        const inventory = meat && tryRemoveItem(current.player.inventory, meat, 1);
        if (!inventory) return fail(state, "missing-item", "pelaajalla ei ole jäniksen- eikä hirvenlihaa");
        current = { ...current, player: { ...current.player, inventory } };
        break;
      }
      case "takeBronzeRing": {
        const { counter } = effect;
        if (counter && !data.counters[counter]) return fail(state, "unknown-counter", `tuntematon laskuri ${counter}`);
        const taken = tryTakeBronzeRing(current.player.inventory);
        if (!taken) return fail(state, "missing-item", "pronssia ei ole täyden renkaan verran");
        const engine = counter ? withCounterSet(current.engine, counter, taken.pieces.length, data.counters[counter].max) : current.engine;
        current = { ...current, engine, player: { ...current.player, inventory: taken.inventory } };
        break;
      }
      case "takeHalfBronzeRing": {
        const taken = tryTakeHalfRing(current.player.inventory);
        if (!taken) return fail(state, "missing-item", "pronssia ei ole puolen renkaan verran");
        bronze = taken.pieces;
        current = { ...current, player: { ...current.player, inventory: taken.inventory } };
        break;
      }
      case "liftCurses":
        actions.push({ kind: "cursesLifted", count: curseCount(current), bronze });
        current = withoutCurses(current);
        break;
      case "setSceneItemTakeMode": {
        const id = resolveInstanceId(current, effect.instanceId);
        if (!id) return fail(state, "unknown-site", `pihaa ei löydy esineelle ${effect.instanceId}`);
        current = setSceneItemTakeMode(current, id, effect.takeMode);
        break;
      }
      case "message":
        messages.push(effect.sub ? { text: effect.text, sub: effect.sub } : { text: effect.text });
        break;
      case "startSongLesson":
        actions.push({ kind: "songLesson", songId: effect.songId });
        break;
      case "digNeedle":
        actions.push({ kind: "digNeedle" });
        break;
      case "endWake":
        current = withoutWake(current);
        break;
      case "openHomeCache":
        actions.push({ kind: "openHomeCache" });
        break;
      case "revealSite": {
        const siteId = resolveSiteId(current, effect.siteId);
        const revealed = siteId ? revealSiteOnMap(current, siteId) : null;
        if (!revealed) return fail(state, "unknown-site", `tuntematon karttapaikka ${effect.siteId}`);
        current = revealed;
        break;
      }
      case "revealMerchantDirection": {
        const site = merchantDestination(current, effect.destination);
        const revealed = site && revealSiteOnMap(current, site.id);
        if (!revealed) return fail(state, "unknown-site", `kauppiaan neuvomaa paikkaa (${effect.destination}) ei löydy`);
        actions.push({ kind: "merchantPoint", dx: site.x - current.world.x, dz: site.y - current.world.y });
        current = revealed;
        break;
      }
      case "removeNpc":
        actions.push({ kind: "removeNpc", npcId: effect.npcId });
        break;
      case "recordVictory": {
        const cells = current.world.discovered;
        const explored = cells.length ? (100 * cells.filter(Boolean).length) / cells.length : 0;
        let engine = withFlag(current.engine, "campaign.won", true);
        engine = withCounterSet(engine, "win.days", totalDays(current.world.worldMinutes), data.counters["win.days"]?.max ?? 9999);
        engine = withCounterSet(engine, "win.explored", explored, data.counters["win.explored"]?.max ?? 100);
        current = { ...current, engine };
        break;
      }
      case "setNpcState":
        actions.push({ kind: "npcState", npcId: effect.npcId, state: effect.state });
        break;
      case "startEncounter":
        actions.push({ kind: "startEncounter", encounterId: effect.encounterId });
        break;
      case "returnToMap":
        actions.push({ kind: "returnToMap" });
        break;
      case "markMoon": {
        if (!data.counters[effect.counter]) return fail(state, "unknown-counter", `tuntematon laskuri ${effect.counter}`);
        const engine = withCounterSet(current.engine, effect.counter, currentMoonMark(current), data.counters[effect.counter].max);
        if (engine !== current.engine) current = { ...current, engine };
        break;
      }
      case "markMarket": {
        if (!data.counters[effect.counter]) return fail(state, "unknown-counter", `tuntematon laskuri ${effect.counter}`);
        const engine = withCounterSet(current.engine, effect.counter, marketMark(current), data.counters[effect.counter].max);
        if (engine !== current.engine) current = { ...current, engine };
        break;
      }
      case "markWorldTime": {
        if (!data.counters[effect.counter]) return fail(state, "unknown-counter", `tuntematon laskuri ${effect.counter}`);
        const engine = withCounterSet(
          current.engine,
          effect.counter,
          worldTimeCounterMark(current.world.worldMinutes),
          data.counters[effect.counter].max,
        );
        if (engine !== current.engine) current = { ...current, engine };
        break;
      }
      case "revealHuntGround": {
        const revealed = revealHuntTip(current, effect.eskerChance);
        if (!revealed) return fail(state, "unknown-site", "kartalla ei ole tuntematonta metsästysapajaa");
        current = revealed;
        break;
      }
      case "revealRaiderCamp": {
        const revealed = revealRaiderCamp(current, effect.npcId);
        if (!revealed) return fail(state, "unknown-site", "vainolaisleirin vihjettä ei voi antaa");
        current = revealed;
        break;
      }
      case "revealEsker": {
        const revealed = revealEsker(current, effect.guaranteedBull);
        if (!revealed) return fail(state, "unknown-site", "hirviapajalle ei löydy saavutettavaa paikkaa");
        current = revealed;
        break;
      }
      case "addLongEffect": {
        const next = tryAddLongEffect(current, effect.effectId);
        if (!next) return fail(state, "effects-full", `efektipaikat ovat täynnä (${effect.effectId})`);
        current = next;
        break;
      }
    }
  }
  messages.push(...revealedSiteMessages(state, current));
  return { ok: true, state: current, messages, actions };
}

function fail(state: CampaignState, reason: EffectFailure, detail: string): ApplyResult {
  return { ok: false, reason, detail, state, messages: [], actions: [] };
}

/** Kaikki efektien viittaamat liput, laskurit ja instanssit tarkistuksia varten. */
export function effectRefs(effects: readonly Effect[], out: { flags: string[]; counters: string[]; instances: string[] } = { flags: [], counters: [], instances: [] }) {
  for (const e of effects) {
    if (e.kind === "setFlag") out.flags.push(e.flag);
    else if (e.kind === "addCounter" || (e.kind === "takeBronzeRing" && e.counter) || e.kind === "markMoon" || e.kind === "markMarket" || e.kind === "markWorldTime") out.counters.push(e.counter!);
    else if (e.kind === "setSceneItemTakeMode") out.instances.push(e.instanceId);
  }
  return out;
}
