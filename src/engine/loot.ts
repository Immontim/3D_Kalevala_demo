// Väijytyksen ruumissaalis: pysäyttävä DOM-ikkuna, atominen otto ja tilaa vapauttava inventaario.
// Varsinainen arvonta ja ruumiiden elinkaari kuuluvat ambush-moduuleille; tämä kerros vain näyttää
// jo arvotut löydöt ja tallentaa sen kampanjan normaalia esineenottopolku pitkin.
import bronzeLootAtlasUrl from "../../assets/map/bronze-loot-atlas.png?url";
import inventoryAtlasUrl from "../../assets/map/inventory-atlas.png?url";
import weaponLootAtlasUrl from "../../assets/map/weapon-loot-atlas.png?url";
import quickWeaponAtlasUrl from "../../assets/map/quick-weapon-atlas.png?url";
import { t, type TextKey } from "../i18n";
import { homeCacheStacks, homeCacheUntouched, HOME_CACHE_SLOTS, storeInHomeCache, takeFromHomeCache } from "../map/homeCache";
import { hasBow, ITEMS, itemCondition, tryTakeSceneItem, type CampaignState, type ItemStack, type SceneItemDefinition, type TakeSceneItemResult } from "../map/campaign";
import { reclaimStolenGear } from "../map/defeat";
import { lootItemDefinitions } from "../map/lootItems";
import { sceneLoadout } from "../world";
import { mountInventoryView, type InventoryView } from "../ui/inventoryView";
import { combatLoadout, gloveColour, setSwordLook } from "../map/campaign";
import { setState } from "./actor";
import { $ } from "./dom";
import { heroAtPeace, PLAYER_LOOK, refreshHeroLook } from "./hero";
import { hunt, setBowOut } from "./hunt";
import { clearInputs, lockPointer } from "./input";
import { paused } from "./loop";
import { g } from "./state";
import { campaignStore } from "./store";

export let lootOpen = false;
/** Väijytyksen ja pysyvän vihjeleirin saalis käyttävät samaa tilaa vapauttavaa inventaariota. */
type LootEntry = ItemStack;
export interface CorpseLootInteraction {
  corpseKey: string;
  corpseName: string;
  persistent?: boolean;
  /** Ruumiilta löytyvä sankarin oma varuste: ottaminen poistaa sen ryöstäjien tavaroista. */
  stolen?: ItemStack | null;
  /** Yksi löytö tai useampi. Useamman esineen tunnisteet ovat `<avain>:loot:<i>`. */
  loot: LootEntry | readonly LootEntry[] | null;
  /** Otsikko, löydön kuvaus, vihje ja tyhjän löydön teksti, jos ne eivät ole kaatuneen ruumiin. */
  title?: string;
  source?: string;
  hint?: string;
  emptyText?: string;
  resolve(): void;
}
let active: CorpseLootInteraction | null = null;
let inventoryView: InventoryView | null = null;
/** Kotitalon kätkö käyttää samaa ikkunaa, mutta tavarat liikkuvat molempiin suuntiin. */
let storage = false;

function lootEntries(interaction: CorpseLootInteraction): readonly LootEntry[] {
  const loot = interaction.loot;
  return !loot ? [] : Array.isArray(loot) ? loot : [loot as LootEntry];
}

/** Ottamattomat löydöt; ensimmäinen otetaan seuraavaksi. */
function untaken(interaction: CorpseLootInteraction): { definition: SceneItemDefinition; entry: LootEntry }[] {
  const taken = campaignStore().get().world.sceneItems.takenInstanceIds;
  const entries = lootEntries(interaction);
  return lootItemDefinitions(interaction.corpseKey, interaction.loot).map((definition, i) => ({ definition, entry: entries[i] }))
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
  setSwordLook(PLAYER_LOOK, state.player.equipment);
  PLAYER_LOOK.female = state.player.gender === "female";
  PLAYER_LOOK.helmet = state.player.equipment.head === "iron_helmet";
  PLAYER_LOOK.ringMail = state.player.equipment.torso !== null;
  PLAYER_LOOK.fineMail = state.player.equipment.torso === "fine_ring_mail";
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
    setStatus(claimed ? t("loot.taken") : active.emptyText ?? t("loot.empty"));
    if (claimed) active.resolve();
    return;
  }

  // Kortista voi valita minkä tahansa esineen. Ota-painike ottaa ensimmäisen.
  for (const { entry, definition: item } of left) {
    const definition = ITEMS[entry.itemId];
    const card = document.createElement("button");
    card.type = "button";
    card.addEventListener("click", () => takeLoot(item.instanceId));
    card.className = "loot-card";
    const name = document.createElement("span");
    name.textContent = t(definition.nameKey);
    const count = document.createElement("b");
    // Kuluvasta esineestä (kaatuneen kilpi) näytetään kunto määrän sijaan.
    count.textContent = entry.condition !== undefined ? `${Math.round(entry.condition * 100)} %` : `×${entry.quantity}`;
    card.append(itemIcon(entry.itemId), name, count);
    if (entry === active.stolen) {
      const own = document.createElement("b");
      own.textContent = t("loot.ownGear");
      card.prepend(own);
    }
    itemRoot.append(card);
  }

  setStatus("");
}

/** Kätkön kuusi paikkaa. Napsautus siirtää pinon sankarille. */
function renderStorage() {
  if (!storage) return;
  const state = campaignStore().get();
  const stacks = homeCacheStacks(state);
  $("lootTitle").textContent = t("home.cache");
  $("lootSource").textContent = t(homeCacheUntouched(state) ? "dialogue.home.treeCache" : "home.cacheSource");
  $("lootHint").textContent = t("home.cacheHint");
  $("lootTake").classList.add("hidden");
  const root = $("lootItem");
  root.replaceChildren();
  root.classList.add("multi");
  for (let i = 0; i < HOME_CACHE_SLOTS; i++) {
    const stack = stacks[i];
    const card = document.createElement("button");
    card.type = "button";
    card.className = "loot-card";
    if (!stack) {
      card.classList.add("empty");
      card.disabled = true;
      card.textContent = "◇";
      card.setAttribute("aria-label", t("map.emptyItemSlot"));
    } else {
      const definition = ITEMS[stack.itemId];
      const name = document.createElement("span");
      name.textContent = t(definition.nameKey);
      const count = document.createElement("b");
      count.textContent = definition.wears ? `${Math.floor(itemCondition(stack) * 100)} %` : `×${stack.quantity}`;
      card.append(itemIcon(stack.itemId), name, count);
      card.title = t("home.cacheTake", { item: t(definition.nameKey) });
      card.addEventListener("click", () => moveStored(takeFromHomeCache, i, "inventory.full"));
    }
    root.append(card);
  }
}

function moveStored(move: (state: CampaignState, index: number) => CampaignState | null, index: number, full: TextKey) {
  const next = move(campaignStore().get(), index);
  if (!next) { setStatus(t(full)); return; }
  if (!campaignStore().update(() => next).ok) { setStatus(t("loot.saveFailed")); return; }
  // Kätköön pantu jousi ei jää käteen.
  if (hunt.bowOut && !hasBow(next)) setBowOut(false, true);
  setStatus("");
  renderStorage();
  inventoryView?.render();
}

function takeLoot(instanceId?: string) {
  if (!active) return;
  const pick = untaken(active).find(p => !instanceId || p.definition.instanceId === instanceId);
  if (!pick) return;
  const { definition, entry } = pick;
  const own = entry === active.stolen;
  let result!: TakeSceneItemResult;
  const update = campaignStore().update((state) => {
    result = tryTakeSceneItem(state, definition);
    return result.status === "taken" && own ? reclaimStolenGear(result.state, entry) : result.state;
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
    if (own && result.status === "taken") setStatus(t("loot.reclaimed", { item: t(ITEMS[entry.itemId].nameKey) }));
  }
}

export function openAmbushLoot(interaction: CorpseLootInteraction) {
  active = interaction;
  openWindow();
}

/** Avaa kotitalon kätkön säilönä. */
export function openHomeCache() {
  storage = true;
  setStatus("");
  openWindow();
}

function openWindow() {
  lootOpen = true;
  clearInputs();
  setState(g.player, "idle");
  $("loot").classList.remove("hidden");
  if (storage) renderStorage(); else renderLoot();
  inventoryView?.render();
  if (document.pointerLockElement) { g.choiceUnlock = true; document.exitPointerLock(); }
}

export function closeLoot(silent = false) {
  if (!lootOpen) return;
  lootOpen = false;
  active = null;
  storage = false;
  $("loot").classList.add("hidden");
  clearInputs();
  if (!silent && !paused) lockPointer();
}

export function initLoot() {
  const root = $("loot");
  root.style.setProperty("--inventory-atlas", `url(${JSON.stringify(inventoryAtlasUrl)})`);
  root.style.setProperty("--bronze-loot-atlas", `url(${JSON.stringify(bronzeLootAtlasUrl)})`);
  root.style.setProperty("--weapon-loot-atlas", `url(${JSON.stringify(weaponLootAtlasUrl)})`);
  root.style.setProperty("--quick-weapon-atlas", `url(${JSON.stringify(quickWeaponAtlasUrl)})`);
  inventoryView = mountInventoryView($("lootInventory"), {
    getState: () => campaignStore().get(),
    editable: () => heroAtPeace() || (!!active?.corpseKey.startsWith("mercy:") && !g.enemies.length && !g.danger),
    allowDiscard: true,
    stackAction: () => !storage ? null : (index) => moveStored(storeInHomeCache, index, "home.cacheFull"),
    commit(next) {
      return campaignStore().update(() => next).ok;
    },
    onChange(_state, change) {
      if (change === "edit") syncHeroLook();
      if (change === "discard") setStatus(t("loot.discarded"));
    },
  });
  $("lootTake").addEventListener("click", () => takeLoot());
  $("lootClose").addEventListener("click", () => closeLoot());
}
