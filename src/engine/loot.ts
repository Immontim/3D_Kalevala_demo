// Väijytyksen ruumissaalis: pysäyttävä DOM-ikkuna, atominen otto ja tilaa vapauttava inventaario.
// Varsinainen arvonta ja ruumiiden elinkaari kuuluvat ambush-moduuleille; tämä kerros vain näyttää
// yhden jo arvotun löydön ja tallentaa sen kampanjan normaalia esineenottopolku pitkin.
import bronzeLootAtlasUrl from "../../assets/map/bronze-loot-atlas.png?url";
import inventoryAtlasUrl from "../../assets/map/inventory-atlas.png?url";
import weaponLootAtlasUrl from "../../assets/map/weapon-loot-atlas.png?url";
import { t } from "../i18n";
import { ITEMS, tryTakeSceneItem, type ItemId, type SceneItemDefinition, type TakeSceneItemResult } from "../map/campaign";
import { sceneLoadout } from "../world";
import { mountInventoryView, type InventoryView } from "../ui/inventoryView";
import { combatLoadout, gloveColour, isSkyIron } from "../map/campaign";
import { setState } from "./actor";
import { $ } from "./dom";
import { heroAtPeace, PLAYER_LOOK, refreshHeroLook } from "./hero";
import { clearInputs, lockPointer } from "./input";
import { paused } from "./loop";
import { g } from "./state";
import { campaignStore } from "./store";

export let lootOpen = false;
/** Väijytyksen ja pysyvän vihjeleirin saalis käyttävät samaa tilaa vapauttavaa inventaariota. */
type LootEntry = { itemId: ItemId; quantity: number; condition?: number };
export interface CorpseLootInteraction {
  corpseKey: string;
  corpseName: string;
  persistent?: boolean;
  /** Yksi löytö (ruumis) tai useampi (kätkö). Useamman esineen tunnisteet ovat `<avain>:loot:<i>`. */
  loot: LootEntry | readonly LootEntry[] | null;
  /** Otsikko, löydön kuvaus, vihje ja tyhjän löydön teksti, jos ne eivät ole kaatuneen ruumiin. */
  title?: string;
  source?: string;
  hint?: string;
  emptyText?: string;
  takenText?: string;
  resolve(): void;
}
let active: CorpseLootInteraction | null = null;
let inventoryView: InventoryView | null = null;

function lootEntries(interaction: CorpseLootInteraction): readonly LootEntry[] {
  const loot = interaction.loot;
  return !loot ? [] : Array.isArray(loot) ? loot : [loot as LootEntry];
}

function itemDefinitions(interaction: CorpseLootInteraction): SceneItemDefinition[] {
  const many = Array.isArray(interaction.loot);
  return lootEntries(interaction).map((entry, i) => ({
    instanceId: many ? `${interaction.corpseKey}:loot:${i}` : `${interaction.corpseKey}:loot`,
    siteId: interaction.corpseKey,
    itemId: entry.itemId,
    quantity: entry.quantity,
    ...(entry.condition !== undefined && { condition: entry.condition }),
    takeMode: "allowed",
  }));
}

/** Ottamattomat löydöt; ensimmäinen otetaan seuraavaksi. */
function untaken(interaction: CorpseLootInteraction): { definition: SceneItemDefinition; entry: LootEntry }[] {
  const taken = campaignStore().get().world.sceneItems.takenInstanceIds;
  const entries = lootEntries(interaction);
  return itemDefinitions(interaction).map((definition, i) => ({ definition, entry: entries[i] }))
    .filter(({ definition }) => !taken.includes(definition.instanceId));
}

function itemIcon(itemId: keyof typeof ITEMS) {
  const icon = document.createElement("span");
  icon.className = `inventory-item-icon item-${itemId}`;
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

function setStatus(text: string) {
  $("lootStatus").textContent = text;
}

function syncHeroLook() {
  const state = campaignStore().get();
  const loadout = combatLoadout(state.player.equipment);
  if (!loadout) return;
  PLAYER_LOOK.loadout = sceneLoadout(loadout);
  PLAYER_LOOK.skyIron = isSkyIron(state.player.equipment);
  PLAYER_LOOK.female = state.player.gender === "female";
  PLAYER_LOOK.helmet = state.player.equipment.head === "iron_helmet";
  PLAYER_LOOK.ringMail = state.player.equipment.torso !== null;
  PLAYER_LOOK.greaves = state.player.equipment.legs === "iron_greaves";
  PLAYER_LOOK.shoes = state.player.equipment.feet !== null;
  PLAYER_LOOK.gloves = gloveColour(state.player.equipment);
  refreshHeroLook();
}

function renderLoot() {
  if (!active) return;
  const hasLoot = lootEntries(active).length > 0;
  const left = untaken(active);
  const claimed = hasLoot && left.length === 0;
  $("lootHint").textContent = claimed ? "" : active.hint ?? t(active.persistent ? "loot.persistentHint" : "loot.hint");
  $("lootTitle").textContent = active.title ?? t("loot.title");
  $("lootSource").textContent = active.source ?? t("loot.fromCorpse", { name: active.corpseName });
  const itemRoot = $("lootItem");
  itemRoot.replaceChildren();
  itemRoot.classList.toggle("multi", left.length > 1);
  const take = $("lootTake") as HTMLButtonElement;
  const canTake = left.length > 0;
  take.classList.toggle("hidden", !canTake);
  take.disabled = !canTake;

  if (!canTake) {
    setStatus(claimed ? active.takenText ?? t("loot.taken") : active.emptyText ?? t("loot.empty"));
    if (claimed) active.resolve();
    return;
  }

  // Kätkössä näkyvät kaikki jäljellä olevat esineet; "Ota" ottaa ensimmäisen.
  for (const { entry } of left) {
    const definition = ITEMS[entry.itemId];
    const card = document.createElement("div");
    card.className = "loot-card";
    const name = document.createElement("span");
    name.textContent = t(definition.nameKey);
    const count = document.createElement("b");
    // Kuluvasta esineestä (kaatuneen kilpi) näytetään kunto määrän sijaan.
    count.textContent = entry.condition !== undefined ? `${Math.round(entry.condition * 100)} %` : `×${entry.quantity}`;
    card.append(itemIcon(entry.itemId), name, count);
    itemRoot.append(card);
  }

  setStatus("");
}

function takeLoot() {
  if (!active) return;
  const definition = untaken(active)[0]?.definition;
  if (!definition) return;
  let result!: TakeSceneItemResult;
  const update = campaignStore().update((state) => {
    result = tryTakeSceneItem(state, definition);
    return result.state;
  });
  if (result.status === "inventory-full") {
    setStatus(t("loot.inventoryFull"));
    return;
  }
  if (!update.ok) {
    setStatus(t("loot.saveFailed"));
    return;
  }
  if (result.status === "taken" || result.status === "already-taken") {
    inventoryView?.render();
    renderLoot();
  }
}

export function openAmbushLoot(interaction: CorpseLootInteraction) {
  active = interaction;
  lootOpen = true;
  clearInputs();
  setState(g.player, "idle");
  $("loot").classList.remove("hidden");
  renderLoot();
  inventoryView?.render();
  if (document.pointerLockElement) { g.choiceUnlock = true; document.exitPointerLock(); }
}

export function closeLoot(silent = false) {
  if (!lootOpen) return;
  lootOpen = false;
  active = null;
  $("loot").classList.add("hidden");
  clearInputs();
  if (!silent && !paused) lockPointer();
}

export function initLoot() {
  const root = $("loot");
  root.style.setProperty("--inventory-atlas", `url(${JSON.stringify(inventoryAtlasUrl)})`);
  root.style.setProperty("--bronze-loot-atlas", `url(${JSON.stringify(bronzeLootAtlasUrl)})`);
  root.style.setProperty("--weapon-loot-atlas", `url(${JSON.stringify(weaponLootAtlasUrl)})`);
  inventoryView = mountInventoryView($("lootInventory"), {
    getState: () => campaignStore().get(),
    editable: heroAtPeace,
    allowDiscard: true,
    commit(next) {
      return campaignStore().update(() => next).ok;
    },
    onChange(_state, change) {
      if (change === "edit") syncHeroLook();
      if (change === "discard") setStatus(t("loot.discarded"));
    },
  });
  $("lootTake").addEventListener("click", takeLoot);
  $("lootClose").addEventListener("click", () => closeLoot());
}
