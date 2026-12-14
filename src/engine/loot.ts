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
export interface CorpseLootInteraction {
  corpseKey: string;
  corpseName: string;
  persistent?: boolean;
  loot: { itemId: ItemId; quantity: number; condition?: number } | null;
  resolve(): void;
}
let active: CorpseLootInteraction | null = null;
let inventoryView: InventoryView | null = null;

function itemDefinition(interaction: CorpseLootInteraction): SceneItemDefinition | null {
  if (!interaction.loot) return null;
  return {
    instanceId: `${interaction.corpseKey}:loot`,
    siteId: interaction.corpseKey,
    itemId: interaction.loot.itemId,
    quantity: interaction.loot.quantity,
    ...(interaction.loot.condition !== undefined && { condition: interaction.loot.condition }),
    takeMode: "allowed",
  };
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
  PLAYER_LOOK.ringMail = state.player.equipment.torso === "ring_mail";
  PLAYER_LOOK.greaves = state.player.equipment.legs === "iron_greaves";
  PLAYER_LOOK.shoes = state.player.equipment.feet === "leather_shoes";
  PLAYER_LOOK.gloves = gloveColour(state.player.equipment);
  refreshHeroLook();
}

function renderLoot() {
  if (!active) return;
  const loot = active.loot;
  const sceneItem = itemDefinition(active);
  const claimed = !!sceneItem && campaignStore().get().world.sceneItems.takenInstanceIds.includes(sceneItem.instanceId);
  $("lootHint").textContent = claimed ? "" : t(active.persistent ? "loot.persistentHint" : "loot.hint");
  $("lootSource").textContent = t("loot.fromCorpse", { name: active.corpseName });
  const itemRoot = $("lootItem");
  itemRoot.replaceChildren();
  const take = $("lootTake") as HTMLButtonElement;
  const canTake = !!loot && !claimed;
  take.classList.toggle("hidden", !canTake);
  take.disabled = !canTake;

  if (!loot || claimed) {
    setStatus(t(claimed ? "loot.taken" : "loot.empty"));
    if (claimed) active.resolve();
    return;
  }

  const definition = ITEMS[loot.itemId];
  const card = document.createElement("div");
  card.className = "loot-card";
  const name = document.createElement("span");
  name.textContent = t(definition.nameKey);
  const count = document.createElement("b");
  // Kuluvasta esineestä (kaatuneen kilpi) näytetään kunto määrän sijaan.
  count.textContent = loot.condition !== undefined ? `${Math.round(loot.condition * 100)} %` : `×${loot.quantity}`;
  card.append(itemIcon(loot.itemId), name, count);
  itemRoot.append(card);

  setStatus("");
}

function takeLoot() {
  if (!active) return;
  const definition = itemDefinition(active);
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
