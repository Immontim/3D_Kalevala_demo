// Väijytyksen ruumissaalis: pysäyttävä DOM-ikkuna, atominen otto ja tilaa vapauttava inventaario.
// Varsinainen arvonta ja ruumiiden elinkaari kuuluvat ambush-moduuleille; tämä kerros vain näyttää
// yhden jo arvotun löydön ja tallentaa sen kampanjan normaalia esineenottopolku pitkin.
import bronzeLootAtlasUrl from "../../assets/map/bronze-loot-atlas.png?url";
import inventoryAtlasUrl from "../../assets/map/inventory-atlas.png?url";
import weaponLootAtlasUrl from "../../assets/map/weapon-loot-atlas.png?url";
import { t } from "../i18n";
import { ITEMS, tryTakeSceneItem, type SceneItemDefinition, type TakeSceneItemResult } from "../map/campaign";
import { sceneLoadout } from "../world";
import { mountInventoryView, type InventoryDiscardTarget, type InventoryView } from "../ui/inventoryView";
import { combatLoadout, isSkyIron } from "../map/campaign";
import type { AmbushCorpseLootInteraction } from "./ambush";
import { setState } from "./actor";
import { $ } from "./dom";
import { heroAtPeace, PLAYER_LOOK, refreshHeroLook } from "./hero";
import { clearInputs, lockPointer } from "./input";
import { paused } from "./loop";
import { g } from "./state";
import { campaignStore } from "./store";

export let lootOpen = false;
let active: AmbushCorpseLootInteraction | null = null;
let inventoryView: InventoryView | null = null;

function itemDefinition(interaction: AmbushCorpseLootInteraction): SceneItemDefinition | null {
  if (!interaction.loot) return null;
  return {
    instanceId: `${interaction.corpseKey}:loot`,
    siteId: interaction.corpseKey,
    itemId: interaction.loot.itemId,
    quantity: interaction.loot.quantity,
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
  refreshHeroLook();
}

function discardLabel(target: InventoryDiscardTarget) {
  const item = t(ITEMS[target.itemId].nameKey);
  return t("loot.discardConfirm", { item, quantity: target.quantity });
}

function renderLoot() {
  if (!active) return;
  const loot = active.loot;
  $("lootSource").textContent = t("loot.fromCorpse", { name: active.corpseName });
  const itemRoot = $("lootItem");
  itemRoot.replaceChildren();
  const take = $("lootTake") as HTMLButtonElement;

  if (!loot) {
    take.classList.add("hidden");
    take.disabled = true;
    setStatus(t("loot.empty"));
    return;
  }

  const definition = ITEMS[loot.itemId];
  const card = document.createElement("div");
  card.className = "loot-card";
  const name = document.createElement("span");
  name.textContent = t(definition.nameKey);
  const count = document.createElement("b");
  count.textContent = `×${loot.quantity}`;
  card.append(itemIcon(loot.itemId), name, count);
  itemRoot.append(card);

  const sceneItem = itemDefinition(active);
  const claimed = !!sceneItem && campaignStore().get().world.sceneItems.takenInstanceIds.includes(sceneItem.instanceId);
  take.classList.toggle("hidden", claimed);
  take.disabled = claimed;
  setStatus(claimed ? t("loot.taken") : "");
  if (claimed) active.resolve();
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
    active.resolve();
    inventoryView?.render();
    renderLoot();
  }
}

export function openAmbushLoot(interaction: AmbushCorpseLootInteraction) {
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
    confirmDiscard(target) {
      return window.confirm(discardLabel(target));
    },
    discardLabel,
    commit(next) {
      return campaignStore().update(() => next).ok;
    },
    onChange() {
      syncHeroLook();
      setStatus(t("loot.discarded"));
    },
  });
  $("lootTake").addEventListener("click", takeLoot);
  $("lootClose").addEventListener("click", () => closeLoot());
}
