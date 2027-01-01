import femalePaperDollUrl from "../../assets/map/paper-doll-hero.png?url";
import malePaperDollUrl from "../../assets/map/paper-doll-hero-male.png?url";
import inventoryAtlasUrl from "../../assets/map/inventory-atlas.png?url";
import bronzeLootAtlasUrl from "../../assets/map/bronze-loot-atlas.png?url";
import weaponLootAtlasUrl from "../../assets/map/weapon-loot-atlas.png?url";
import quickWeaponAtlasUrl from "../../assets/map/quick-weapon-atlas.png?url";
import ukkoBlessingUrl from "../../assets/map/effect-ukko-blessing.png?url";
import pohjaBreathUrl from "../../assets/map/effect-pohja-breath.png?url";
import dreamCurseUrl from "../../assets/map/effect-dream.svg?url";
import heartBrothUrl from "../../assets/map/effect-heart-broth.png?url";
import dogFriendUrl from "../../assets/map/effect-dog-friend.png?url";
import tuoniPeaceUrl from "../../assets/map/effect-tuoni-peace.png?url";
import { getLanguage, t, type TextKey } from "../i18n";
import { allocatePoints } from "../progression";
import { progressPanel } from "./heroProgress";
import { damageAfterArmour, WEAPONS } from "../combat";
import { baseStats, effectiveStats } from "../stats";
import { campaignArmour, campaignStatModifiers } from "../map/transition";
import { SONGS, songSlots, type SongId } from "../songLogic";
import {
  BASE_INVENTORY_CAPACITY,
  ITEMS,
  assignWeaponQuickSlot,
  canDiscardStack,
  consumeFood,
  discardInventoryStack,
  TRADE_MIN_CONDITION,
  inventoryCapacity,
  isMainHand,
  itemCondition,
  moveInventoryStack,
  offHandCondition,
  tryEquipItem,
  tryUnequipItem,
  type CampaignState,
  type EquipmentItemId,
  type EquipmentSlot,
  type FoodId,
  type Inventory,
  type ItemId,
  type ItemStack,
  type WeaponRune,
  type QuickWeaponId,
  type StorageItemId,
} from "../map/campaign";
import { drinkBlessing } from "../map/drink";
import { LONG_EFFECTS, LONG_EFFECT_SLOTS, activeLongEffects, longEffectDaysLeft, type LongEffectId } from "../map/longEffects";

const EFFECT_ICONS: Record<LongEffectId, string> = {
  dream_hp_10: dreamCurseUrl, dream_hp_15: dreamCurseUrl, dream_hp_20: dreamCurseUrl,
  dream_sta_10: dreamCurseUrl, dream_sta_15: dreamCurseUrl, dream_sta_20: dreamCurseUrl,
  ukko_blessing: ukkoBlessingUrl, pohja_breath: pohjaBreathUrl, heart_broth: heartBrothUrl, dog_friend: dogFriendUrl, tuoni_peace: tuoniPeaceUrl,
};

const EQUIPMENT_SLOTS: readonly EquipmentSlot[] = [
  "head", "torso", "hands", "legs", "feet", "mainHand", "offHand",
];

const SLOT_LABELS: Record<EquipmentSlot, Parameters<typeof t>[0]> = {
  head: "map.slot.headwear",
  torso: "map.slot.shirt",
  hands: "map.slot.gloves",
  legs: "map.slot.trousers",
  feet: "map.slot.shoes",
  mainHand: "map.mainHand",
  offHand: "map.offHand",
};

export interface InventoryViewModel {
  gender: CampaignState["player"]["gender"];
  /** `condition` on kuluvan varusteen (kilven) kunto 0–1. */
  equipment: ReadonlyArray<{ slot: EquipmentSlot; itemId: EquipmentItemId | null; condition?: number; rune?: WeaponRune }>;
  backpack: StorageItemId | null;
  quickSlots: ReadonlyArray<{ itemId: QuickWeaponId | null; owned: boolean }>;
  baseStacks: ReadonlyArray<ItemStack | null>;
  extraStacks: ReadonlyArray<ItemStack | null>;
  extraCapacity: number;
  baseDamage: number;
  damageReduction: number;
  songs: readonly (SongId | null)[];
  /** Kolme pitkäkestoisen efektin paikkaa; tyhjä paikka on null. */
  effects: ReadonlyArray<{ id: LongEffectId; daysLeft: number } | null>;
}

export function inventoryViewModel(state: CampaignState): InventoryViewModel {
  const { equipment, inventory } = state.player;
  const base = baseStats("hero");
  const stats = effectiveStats(base, campaignStatModifiers(state, base), 0);
  const weapon = equipment.mainHand ? WEAPONS[equipment.mainHand] : null;
  const extraCapacity = inventoryCapacity(inventory) - BASE_INVENTORY_CAPACITY;
  // V6-migraation ylivuoto näytetään häviöttömästi, vaikka aktiivista repputilaa ei olisi.
  const extraLength = Math.max(extraCapacity, inventory.stacks.length - BASE_INVENTORY_CAPACITY);
  const stackAt = (index: number) => {
    const stack = inventory.stacks[index];
    return stack ? { ...stack } : null;
  };
  return {
    gender: state.player.gender,
    equipment: EQUIPMENT_SLOTS.map((slot) => {
      const itemId = state.player.equipment[slot];
      if (slot === "mainHand" && state.player.mainHandRune) return { slot, itemId, rune: state.player.mainHandRune };
      return itemId && ITEMS[itemId].wears ? { slot, itemId, condition: offHandCondition(state) } : { slot, itemId };
    }),
    backpack: inventory.backpack,
    quickSlots: state.player.weaponQuickSlots.map((itemId) => ({
      itemId,
      owned: itemId === null || state.player.equipment.mainHand === itemId
        || inventory.stacks.some((stack) => stack.itemId === itemId),
    })),
    baseStacks: Array.from({ length: BASE_INVENTORY_CAPACITY }, (_, index) => stackAt(index)),
    extraStacks: Array.from({ length: extraLength }, (_, index) => stackAt(BASE_INVENTORY_CAPACITY + index)),
    extraCapacity,
    baseDamage: stats.power * stats.damageDealt * (weapon?.damage ?? 0),
    damageReduction: 1 - damageAfterArmour(stats.damageTaken, campaignArmour(equipment)),
    songs: songSlots(state.engine.flags),
    effects: Array.from({ length: LONG_EFFECT_SLOTS }, (_, index) => {
      const effect = activeLongEffects(state)[index];
      return effect ? { id: effect.id, daysLeft: longEffectDaysLeft(effect, state.world.worldMinutes) } : null;
    }),
  };
}

export interface InventoryViewOptions {
  getState(): CampaignState;
  /** Tallentaa uuden tilan. false jättää näkymän ennalleen ja näyttää virheen. */
  commit(next: CampaignState): boolean;
  editable: boolean | (() => boolean);
  /** Näyttää tavarapinoille erillisen tuhoamispainikkeen. Oletuksena pois käytöstä. */
  allowDiscard?: boolean | (() => boolean);
  /** Kun palauttaa funktion, tavaran napsautus kutsuu sitä syömisen ja pukemisen sijaan (siirto kätköön). */
  stackAction?(): ((stackIndex: number) => void) | null;
  onChange?(state: CampaignState, change: "edit" | "discard" | "stack" | "attributes"): void;
}

export interface InventoryView {
  render(): void;
}

/** Poistaa yhden täsmällisen tavararuudun koko pinon muuttamatta alkuperäistä kampanjatilaa. */
export function discardCampaignInventoryStack(state: CampaignState, stackIndex: number): CampaignState | null {
  const inventory = discardInventoryStack(state.player.inventory, stackIndex);
  if (!inventory) return null;
  return { ...state, player: { ...state.player, inventory } };
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function itemIcon(itemId: ItemId | "bow" | "arrows") {
  const icon = element("span", `inventory-item-icon item-${itemId}`);
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

/** Kuluvan esineen kuntopalkki; punainen, kun esine on liian kulunut vaihtokauppaan. */
function conditionBar(condition: number) {
  const bar = element("i", "inventory-condition");
  bar.setAttribute("aria-hidden", "true");
  bar.style.setProperty("--condition", `${Math.round(condition * 100)}%`);
  if (condition < TRADE_MIN_CONDITION) bar.classList.add("worthless");
  return bar;
}

function conditionName(itemName: string, condition: number | undefined) {
  if (condition === undefined) return itemName;
  const percent = new Intl.NumberFormat(getLanguage(), { style: "percent", maximumFractionDigits: 0 }).format(Math.floor(condition * 100) / 100);
  return t(condition < TRADE_MIN_CONDITION ? "inventory.conditionWorthless" : "inventory.condition", { item: itemName, percent });
}

function combatStat(icon: "sword" | "round_shield", value: string, label: TextKey) {
  const row = element("div", "inventory-combat-stat");
  const iconWrap = element("span", `inventory-stat-icon stat-${icon}`);
  iconWrap.setAttribute("aria-hidden", "true");
  iconWrap.append(itemIcon(icon));
  const number = element("strong");
  number.textContent = value;
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", `${t(label)} ${value}`);
  row.title = t(label);
  row.append(iconWrap, number);
  return row;
}

export function mountInventoryView(root: HTMLElement, options: InventoryViewOptions): InventoryView {
  root.classList.add("inventory-view");
  root.style.setProperty("--inventory-atlas", `url(${JSON.stringify(inventoryAtlasUrl)})`);
  root.style.setProperty("--bronze-loot-atlas", `url(${JSON.stringify(bronzeLootAtlasUrl)})`);
  root.style.setProperty("--weapon-loot-atlas", `url(${JSON.stringify(weaponLootAtlasUrl)})`);
  root.style.setProperty("--quick-weapon-atlas", `url(${JSON.stringify(quickWeaponAtlasUrl)})`);
  const editable = () => typeof options.editable === "function" ? options.editable() : options.editable;
  const allowDiscard = () => typeof options.allowDiscard === "function" ? options.allowDiscard() : options.allowDiscard === true;
  const stackDragType = "application/x-kalevala-stack";
  let draggedStack: { inventory: Inventory; index: number } | null = null;

  const setNote = (key: Parameters<typeof t>[0]) => {
    const note = root.querySelector<HTMLElement>(".inventory-note");
    if (note) note.textContent = t(key);
  };

  const commit = (next: CampaignState, change: "edit" | "discard" | "stack" | "attributes" = "edit") => {
    if (next === options.getState()) return;
    if (!options.commit(next)) { setNote("map.saveFailed"); return; }
    options.onChange?.(next, change);
    render();
  };

  const equip = (itemId: EquipmentItemId, stackIndex: number) => {
    if (!editable()) return;
    const result = tryEquipItem(options.getState(), itemId, stackIndex);
    if (result.status === "inventory-full") { setNote("inventory.full"); return; }
    if (result.status === "incompatible") { setNote("map.shieldNeedsSword"); return; }
    if (result.status !== "equipped") return;
    commit(result.state);
  };

  const unequip = (slot: EquipmentSlot) => {
    if (!editable()) return;
    const result = tryUnequipItem(options.getState(), slot);
    if (result.status === "inventory-full") { setNote("inventory.full"); return; }
    if (result.status === "incompatible") { setNote("inventory.weaponRequired"); return; }
    commit(result.state);
  };

  const eat = (itemId: FoodId, stackIndex: number) => {
    if (!editable()) return;
    const result = consumeFood(options.getState(), itemId, stackIndex);
    if (result.consumed) commit(result.state);
  };

  const drink = (stackIndex: number) => {
    if (!editable()) return;
    const result = drinkBlessing(options.getState(), stackIndex);
    if (result.status === "effects-full") setNote("dialogue.effectsFull");
    else if (result.status === "drunk") commit(result.state);
  };

  const confirmDiscard = (stackIndex: number, target: ItemStack, message: string) => {
    if (!editable() || !allowDiscard() || document.getElementById("inventoryConfirm")) return;
    const inventory = options.getState().player.inventory;
    const stack = inventory.stacks[stackIndex];
    if (stack?.itemId !== target.itemId || stack.quantity !== target.quantity) return;
    // showModal pitää muut käyttöliittymät poissa fokuksesta ja sulkeutuu Escillä.
    const theme = document.body.classList.contains("mode-map") ? "map-modal-card" : "panel";
    const dialog = element("dialog", `${theme} inventory-confirm`);
    dialog.id = "inventoryConfirm";
    dialog.setAttribute("aria-labelledby", "inventoryConfirmTitle");
    dialog.setAttribute("aria-describedby", "inventoryConfirmMessage");
    const title = element("h2");
    title.id = "inventoryConfirmTitle";
    title.textContent = t("loot.discardTitle");
    const description = element("p");
    description.id = "inventoryConfirmMessage";
    description.textContent = message;
    const actions = element("form", "inventory-confirm-actions");
    actions.method = "dialog";
    const cancel = element("button");
    cancel.value = "cancel";
    cancel.autofocus = true;
    cancel.textContent = t("loot.discardCancel");
    const destroy = element("button", "inventory-confirm-destroy");
    destroy.value = "destroy";
    destroy.textContent = t("loot.discard");
    actions.append(cancel, destroy);
    dialog.append(title, description, actions);
    dialog.addEventListener("keydown", (event) => event.stopPropagation());
    dialog.addEventListener("close", () => {
      dialog.remove();
      const current = options.getState();
      if (dialog.returnValue !== "destroy" || !editable() || !allowDiscard()
        || current.player.inventory !== inventory) return;
      const next = discardCampaignInventoryStack(current, stackIndex);
      if (next) commit(next, "discard");
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
  };

  const assignQuickSlot = (index: number, itemId: QuickWeaponId) => {
    if (itemId === "bow" || !editable()) return;
    commit(assignWeaponQuickSlot(options.getState(), index, itemId));
  };

  const makeWeaponDraggable = (node: HTMLElement, itemId: ItemId) => {
    if (!editable() || !isMainHand(itemId)) return;
    node.draggable = true;
    node.classList.add("inventory-weapon-source");
    node.addEventListener("dragstart", (event) => {
      event.dataTransfer?.setData("application/x-kalevala-weapon", itemId);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
    });
  };

  const bindStackDrag = (slot: HTMLButtonElement, item: ItemStack, index: number, inventory: Inventory) => {
    const limit = ITEMS[item.itemId].stackMax;
    slot.draggable = true;
    slot.classList.add("inventory-stack-source");
    slot.addEventListener("dragstart", (event) => {
      if (!event.dataTransfer || !editable() || options.getState().player.inventory !== inventory) {
        event.preventDefault();
        return;
      }
      draggedStack = { inventory, index };
      event.dataTransfer.setData(stackDragType, String(index));
      event.dataTransfer.effectAllowed = "move";
    });
    const canDrop = (event: DragEvent) => editable() && draggedStack
      && draggedStack.inventory === options.getState().player.inventory && draggedStack.inventory === inventory
      && draggedStack.index !== index && inventory.stacks[draggedStack.index]?.itemId === item.itemId
      && item.quantity < limit && event.dataTransfer?.types.includes(stackDragType);
    slot.addEventListener("dragover", (event) => {
      if (!canDrop(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      slot.classList.add("inventory-stack-target");
    });
    slot.addEventListener("dragleave", (event) => {
      if (!(event.relatedTarget instanceof Node) || !slot.contains(event.relatedTarget)) slot.classList.remove("inventory-stack-target");
    });
    slot.addEventListener("drop", (event) => {
      slot.classList.remove("inventory-stack-target");
      if (!canDrop(event) || !draggedStack) return;
      event.preventDefault();
      const { index: source } = draggedStack;
      draggedStack = null;
      const current = options.getState();
      const next = moveInventoryStack(inventory, source, index);
      if (next) commit({ ...current, player: { ...current.player, inventory: next } }, "stack");
    });
    slot.addEventListener("dragend", () => {
      draggedStack = null;
      root.querySelector(".inventory-stack-target")?.classList.remove("inventory-stack-target");
    });
  };

  function render() {
    const state = options.getState();
    const model = inventoryViewModel(state);
    root.textContent = "";
    root.dataset.gender = model.gender;
    root.style.setProperty("--paper-doll", `url(${JSON.stringify(model.gender === "female" ? femalePaperDollUrl : malePaperDollUrl)})`);

    const title = element("h2", "inventory-title");
    title.textContent = t("map.paperDoll");
    const quickbar = element("div", "inventory-quickbar");
    quickbar.setAttribute("aria-label", t("inventory.quickSlots"));
    model.quickSlots.forEach((entry, index) => {
      const slot = element("button", "inventory-quick-slot");
      slot.type = "button";
      slot.dataset.slot = String(index + 1);
      const number = element("b", "inventory-quick-number");
      number.textContent = String(index + 1);
      slot.append(number);
      if (entry.itemId) {
        slot.append(itemIcon(entry.itemId));
        if (entry.itemId === "bow") {
          const arrows = itemIcon("arrows");
          arrows.classList.add("inventory-ammo-badge");
          slot.append(arrows);
        }
      }
      if (!entry.owned) slot.classList.add("is-missing");
      if (index === 4) slot.classList.add("is-fixed");
      const itemName = entry.itemId === "bow" ? t("inventory.bow")
        : entry.itemId ? t(ITEMS[entry.itemId].nameKey) : t("map.empty");
      slot.title = index === 4 ? t("inventory.quickSlotBow", { slot: index + 1 })
        : t("inventory.quickSlot", { slot: index + 1, item: itemName });
      slot.setAttribute("aria-label", slot.title);
      if (index < 4 && editable()) {
        slot.addEventListener("dragover", (event) => { event.preventDefault(); if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"; });
        slot.addEventListener("drop", (event) => {
          event.preventDefault();
          const itemId = event.dataTransfer?.getData("application/x-kalevala-weapon") as QuickWeaponId;
          if (itemId) assignQuickSlot(index, itemId);
        });
      }
      quickbar.append(slot);
    });
    const content = element("div", "inventory-content");
    const armour = element("div", "inventory-equipment");
    armour.setAttribute("aria-label", t("map.clothingSlots"));
    const portrait = element("div", "inventory-portrait");
    portrait.setAttribute("aria-hidden", "true");
    const hands = element("div", "inventory-hands");

    for (const entry of model.equipment) {
      const target = entry.slot === "mainHand" || entry.slot === "offHand" ? hands : armour;
      const slot = element("button", `inventory-equipment-slot slot-${entry.slot}`);
      slot.type = "button";
      const label = element("span", "inventory-slot-label");
      label.textContent = t(SLOT_LABELS[entry.slot]);
      if (entry.itemId) {
        const itemName = conditionName(t(ITEMS[entry.itemId].nameKey), entry.condition) + (entry.rune ? " · " + t("dream.rune") : "");
        if (entry.rune) label.textContent += " ✧";
        slot.append(label, itemIcon(entry.itemId));
        if (entry.condition !== undefined) slot.append(conditionBar(entry.condition));
        if (entry.slot === "mainHand") makeWeaponDraggable(slot, entry.itemId);
        slot.title = itemName;
        slot.setAttribute("aria-label", `${t(SLOT_LABELS[entry.slot])}: ${itemName}`);
        if (editable()) slot.addEventListener("click", () => unequip(entry.slot));
      } else {
        const empty = element("span", "inventory-empty-mark");
        empty.textContent = "◇";
        slot.append(label, empty);
        slot.setAttribute("aria-label", `${t(SLOT_LABELS[entry.slot])}: ${t("map.empty")}`);
        slot.disabled = true;
      }
      if (!editable()) slot.disabled = true;
      target.append(slot);
    }

    const backpackSlot = element("button", "inventory-equipment-slot inventory-backpack-inline");
    backpackSlot.type = "button";
    backpackSlot.disabled = true;
    const backpackLabel = element("span", "inventory-slot-label");
    backpackLabel.textContent = t("map.backpackSlot");
    if (model.backpack) {
      const itemName = t(ITEMS[model.backpack].nameKey);
      backpackSlot.append(backpackLabel, itemIcon(model.backpack));
      backpackSlot.title = itemName;
      backpackSlot.setAttribute("aria-label", `${t("map.backpackSlot")}: ${itemName}`);
    } else {
      const empty = element("span", "inventory-empty-mark");
      empty.textContent = "◇";
      backpackSlot.append(backpackLabel, empty);
      backpackSlot.setAttribute("aria-label", t("map.emptyBackpackSlot"));
    }
    const format = { maximumFractionDigits: 2 };
    const number = new Intl.NumberFormat(getLanguage(), format);
    const percent = new Intl.NumberFormat(getLanguage(), { ...format, style: "percent" });
    const combatStats = element("div", "inventory-combat-stats");
    combatStats.append(
      combatStat("sword", number.format(model.baseDamage), "inventory.baseDamage"),
      combatStat("round_shield", percent.format(model.damageReduction), "inventory.damageReduction"),
    );
    hands.append(backpackSlot, combatStats);
    content.append(armour, portrait, hands);

    const itemsTitle = element("h3");
    itemsTitle.textContent = t("map.items");
    const makeItemSlot = (stack: InventoryViewModel["baseStacks"][number], stackIndex: number, overflow = false) => {
      const slot = element("button", "inventory-grid-slot");
      slot.type = "button";
      if (overflow) slot.classList.add("inventory-overflow-slot");
      if (!stack) {
        slot.disabled = true;
        slot.setAttribute("aria-label", t("map.emptyItemSlot"));
      } else {
        const definition = ITEMS[stack.itemId];
        slot.append(itemIcon(stack.itemId));
        makeWeaponDraggable(slot, stack.itemId);
        if (definition.wears) {
          // Kuluva esine ei pinoudu: määrän sijaan sen oma kunto.
          const condition = itemCondition(stack);
          slot.append(conditionBar(condition));
          slot.title = conditionName(t(definition.nameKey), condition);
          slot.setAttribute("aria-label", slot.title);
        } else {
          const itemName = t(definition.nameKey) + (stack.rune ? " · " + t("dream.rune") : "");
          const count = element("b");
          count.textContent = stack.rune ? "✧" : definition.stackMax > 1 ? `${stack.quantity}/${definition.stackMax}` : String(stack.quantity);
          slot.append(count);
          slot.title = itemName;
          slot.setAttribute("aria-label", definition.stackMax > 1
            ? t("inventory.stackQuantity", { item: itemName, quantity: stack.quantity, max: definition.stackMax })
            : t("map.itemQuantity", { item: itemName, quantity: stack.quantity }));
        }
        const canStack = editable() && definition.stackMax > 1;
        if (canStack) bindStackDrag(slot, stack, stackIndex, state.player.inventory);
        const action = editable() ? options.stackAction?.() : null;
        if (action) {
          slot.addEventListener("click", () => action(stackIndex));
        } else if (editable() && definition.satietyGain !== undefined) {
          slot.addEventListener("click", () => eat(stack.itemId as FoodId, stackIndex));
        } else if (editable() && definition.blessing) {
          slot.addEventListener("click", () => drink(stackIndex));
          slot.title = t("inventory.drink", { item: t(definition.nameKey), effect: t(LONG_EFFECTS[definition.blessing].descKey) });
        } else if (editable() && definition.equipmentSlot) {
          slot.addEventListener("click", () => equip(stack.itemId as EquipmentItemId, stackIndex));
        } else if (canStack) {
          slot.setAttribute("aria-disabled", "true");
          slot.tabIndex = -1;
        } else slot.disabled = true;
      }
      if (!editable()) slot.disabled = true;
      if (!stack || !editable() || !allowDiscard() || !canDiscardStack(state.player.inventory, stackIndex)) return slot;

      // Roskapainike on sisarus, ei napin sisäinen nappi. Inline-mitat pitävät tämän
      // opt-in-lisän toimivana sekä kartan vaaleassa että taukovalikon tummassa teemassa.
      const cell = element("span", "inventory-grid-cell");
      cell.style.cssText = "position:relative;display:inline-grid;width:46px;height:46px";
      const destroy = element("button", "inventory-discard");
      destroy.type = "button";
      destroy.textContent = "×";
      const itemName = t(ITEMS[stack.itemId].nameKey);
      destroy.title = t("loot.discardConfirm", { item: itemName, quantity: stack.quantity });
      destroy.setAttribute("aria-label", destroy.title);
      destroy.style.cssText = "position:absolute;z-index:1;top:-5px;right:-5px;width:19px;height:19px;margin:0;padding:0;border-radius:50%;font:700 15px/15px sans-serif";
      destroy.addEventListener("click", () => confirmDiscard(stackIndex, stack, destroy.title));
      cell.append(slot, destroy);
      return cell;
    };

    const storage = element("div", "inventory-storage");
    const baseItems = element("div", "inventory-base-grid");
    baseItems.setAttribute("aria-label", t("map.items"));
    model.baseStacks.forEach((stack, index) => baseItems.append(makeItemSlot(stack, index)));

    const extraItems = element("div", "inventory-extra-grid");
    extraItems.setAttribute("aria-label", t("map.backpackExtraSlots"));
    extraItems.style.setProperty("--extra-columns", String(model.extraCapacity <= 6 ? 2 : 4));
    model.extraStacks.forEach((stack, index) => {
      extraItems.append(makeItemSlot(stack, BASE_INVENTORY_CAPACITY + index, index >= model.extraCapacity));
    });
    storage.append(baseItems, extraItems);

    const collections = element("div", "inventory-collections");
    const songsSection = element("section");
    const songsTitle = element("h3");
    songsTitle.textContent = t("inventory.songs");
    const songs = element("div", "inventory-songs");
    for (const id of model.songs) {
      const slot = element("div", "inventory-song-slot");
      if (id) {
        const { name, rune } = SONGS[id];
        const icon = element("span", `inventory-song-rune song-${id}`);
        icon.textContent = rune;
        icon.setAttribute("aria-hidden", "true");
        const label = element("span", "inventory-effect-name");
        label.textContent = id === "heal" ? t("inventory.healSongLabel") : name;
        slot.title = name;
        slot.append(icon, label);
      } else {
        const empty = element("span", "inventory-empty-mark");
        empty.textContent = "◇";
        slot.append(empty);
        slot.setAttribute("role", "img");
        slot.setAttribute("aria-label", t("inventory.emptySong"));
      }
      songs.append(slot);
    }
    songsSection.append(songsTitle, songs);

    const effectsSection = element("section");
    const effectsTitle = element("h3");
    effectsTitle.textContent = t("map.longEffects");
    const effects = element("div", "inventory-effects");
    effects.setAttribute("aria-label", t("map.longEffects"));
    for (const effect of model.effects) {
      const slot = element("div", "inventory-effect-slot");
      slot.setAttribute("role", "img");
      if (effect) {
        const def = LONG_EFFECTS[effect.id];
        slot.classList.add(`effect-${def.kind}`);
        const icon = element("span", "inventory-effect-icon");
        icon.style.backgroundImage = `url(${JSON.stringify(EFFECT_ICONS[effect.id])})`;
        icon.setAttribute("aria-hidden", "true");
        const name = element("span", "inventory-effect-name");
        name.textContent = t(def.nameKey);
        const days = t(effect.daysLeft === 1 ? "map.effectDaysOne" : "map.effectDaysMany", { days: effect.daysLeft });
        const left = element("span", "inventory-effect-days");
        left.textContent = String(effect.daysLeft);
        slot.append(icon, left, name);
        slot.title = `${t(def.nameKey)}: ${t(def.descKey)} · ${days}`;
        slot.setAttribute("aria-label", slot.title);
      } else {
        const empty = element("span", "inventory-empty-mark");
        empty.textContent = "◇";
        slot.append(empty);
        slot.setAttribute("aria-label", t("map.emptyEffectSlot"));
      }
      effects.append(slot);
    }
    effectsSection.append(effectsTitle, effects);
    collections.append(songsSection, effectsSection);

    const note = element("p", "inventory-note");
    note.setAttribute("role", "status");
    note.textContent = editable() ? t(options.stackAction?.() ? "home.cacheHint" : "inventory.hint") : t("inventory.readOnly");
    const progress = progressPanel(state, (increments) => {
      const current = options.getState();
      if (current.player.attributes === state.player.attributes) commit(allocatePoints(current, increments), "attributes");
    });
    root.append(title, quickbar, content, progress, itemsTitle, storage, collections, note);
  }

  render();
  return { render };
}
