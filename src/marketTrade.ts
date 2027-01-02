import { rewardOnce } from "./progression";
import {
  ITEMS, TRADE_MIN_CONDITION, itemCondition, itemCount, itemHasTag, tryAddItem, tryRemoveItem,
  type CampaignState, type Inventory, type ItemId, type ItemStack,
} from "./map/campaign";
import { rngStream } from "./map/placement";
import type { MerchantTrade } from "./merchantTrade";
import { haggleBonus } from "./world/reputation";
import { withFlag } from "./world/state";
import {
  CHANGE_ITEMS, MARKET_CATALOGUE, MAX_HAGGLE_REFUSALS, sellerBargaining, sellerStock, stockCycle, stockItems,
  type BargainingState, type StockItem, type TradeSeller, type TradeStock,
} from "./marketTradeStock";

const MARKET_PACK_PRICE = 20;
const ASK_VALUES: Record<StockItem, number> = {
  iron_helmet: 75, ring_mail: 200, iron_greaves: 100, leather_gloves: 40, leather_gloves_black: 50, salt_pouch: 50,
  round_shield: 75, arrow: 3, birch_bark_pack: MARKET_PACK_PRICE, large_birch_bark_pack: 2 * MARKET_PACK_PRICE,
  dried_fish: 8, barley_flatbread: 5,
  broken_bronze_ring_quarter: 25, broken_bronze_ring_half: 50,
};
const MERCHANT_ASK_VALUES: Partial<Record<StockItem, number>> = { birch_bark_pack: 25, arrow: 4, barley_flatbread: 5, iron_helmet: 85 };
const GLOVE_VALUES = { leather_gloves: 25, leather_gloves_black: 30 };
const HUNT_TROPHY_VALUES = { moose_hide: 40, boar_tusk: 35, large_boar_tusk: 50 };
const BRONZE_VALUES: Partial<Record<ItemId, number>> = {
  bronze_ring: 100, broken_bronze_ring_half: 50, broken_bronze_ring_quarter: 25,
};
const MERCHANT_BUY_VALUES: Partial<Record<ItemId, number>> = {
  ...BRONZE_VALUES, bronze_spiral_clasp: 55, ...HUNT_TROPHY_VALUES,
};
const FOOD_VALUES = { hare_meat: 8, boar_meat: 10, moose_meat: 10, dried_fish: 5, barley_flatbread: 3 };
const SMITH_VALUES = {
  ...BRONZE_VALUES, ...FOOD_VALUES, bronze_spiral_clasp: 55, salt_pouch: 50,
  // Matkamiehen tikari on vähän miekkaa halvempi (omistaja 2026-12-18).
  bow: 2 * FOOD_VALUES.moose_meat, sword: 60, dagger: 50, broken_sword: 35, axe: 80, broken_axe: 40, spear: 45, leaf_spear: 40, broken_spear: 20, round_shield: 45,
  // Sarvi kahvoiksi ja nahka palkeisiin ja hihnoihin.
  ...HUNT_TROPHY_VALUES, moose_antlers: 30,
};
const BUY_VALUES: Record<TradeSeller, Partial<Record<ItemId, number>>> = {
  smith: { ...SMITH_VALUES, ...GLOVE_VALUES },
  forge: SMITH_VALUES,
  trader: { ...BRONZE_VALUES, ...HUNT_TROPHY_VALUES, ...GLOVE_VALUES },
  housewife: { ...BRONZE_VALUES, hare_meat: 11, boar_meat: 13, moose_meat: 13, salt_pouch: 50 },
  maid: { ...BRONZE_VALUES, ...FOOD_VALUES, bronze_spiral_clasp: 45, moose_hide: 35, boar_tusk: 30, large_boar_tusk: 45 },
};

export interface TradeOffer {
  offer: readonly ItemStack[];
  request: readonly ItemStack[];
}

export type TradeFailure = "empty" | "too-small" | "unwanted" | "sold-out" | "missing" | "full" | "pack-owned"
  | "banned" | "strict" | "distrust" | "haggle-refused" | "mail-payment";
export type TradeResult =
  | { ok: false; reason: TradeFailure; state?: CampaignState }
  | { ok: true; state: CampaignState; overpay: boolean; changeShortfall: boolean; mailFromPieces: boolean };

export function tradeStep(item: ItemId): number {
  return item === "arrow" ? 5 : 1;
}

/** Kuluvaa esinettä (kilpeä) ei oteta vaihtokaupassa, jos se on liian kulunut. */
function tradeable(stack: ItemStack): boolean {
  // Vaihtotarjous yksilöi vain lajin ja määrän. Suojaa henkilökohtainen riimuase.
  return !stack.rune && (!ITEMS[stack.itemId].wears || itemCondition(stack) >= TRADE_MIN_CONDITION);
}

// Pikavalinnan jousi on repussa myös silloin, kun sitä pidetään kädessä.
function spareBows(inventory: Inventory): number {
  return Math.max(0, itemCount(inventory, "bow") - 1);
}

export function offerableItems(state: CampaignState, seller?: TradeSeller | MerchantTrade): ItemStack[] {
  const items = seller === "smith" || seller === "trader" ? BUY_VALUES.smith : SMITH_VALUES;
  const quantities = new Map<ItemId, number>();
  for (const stack of state.player.inventory.stacks) {
    const { itemId, quantity } = stack;
    if (Object.hasOwn(items, itemId) && tradeable(stack)) quantities.set(itemId, (quantities.get(itemId) ?? 0) + quantity);
  }
  if (quantities.has("bow")) {
    const spare = spareBows(state.player.inventory);
    if (spare) quantities.set("bow", spare);
    else quantities.delete("bow");
  }
  return Array.from(quantities, ([itemId, quantity]) => ({ itemId, quantity }));
}

function validSelection(items: readonly ItemStack[]): boolean {
  return new Set(items.map(({ itemId }) => itemId)).size === items.length
    && items.every(({ quantity }) => Number.isSafeInteger(quantity) && quantity > 0);
}

function bronzeValue(items: readonly ItemStack[]): number {
  return items.reduce((total, { itemId, quantity }) => total + (BRONZE_VALUES[itemId] ?? 0) * quantity, 0);
}

function netSelection(items: readonly ItemStack[], opposite: readonly ItemStack[]): ItemStack[] {
  return items.flatMap(({ itemId, quantity }) => {
    // Kulunut kilpi ei ole sama tavara kuin uusi: vanhan voi antaa osamaksuksi uudesta.
    const net = quantity - (ITEMS[itemId].wears ? 0 : opposite.find((item) => item.itemId === itemId)?.quantity ?? 0);
    return net > 0 ? [{ itemId, quantity: net }] : [];
  });
}

function saveBargain(state: CampaignState, seller: TradeSeller, bargaining: BargainingState): CampaignState {
  return {
    ...state,
    marketStock: { ...state.marketStock, [seller]: {
      catalogue: MARKET_CATALOGUE, cycle: stockCycle(state, seller), items: sellerStock(state, seller), bargaining,
    } },
  };
}

/**
 * Myy kuluvista esineistä ensin kuluneimmat kauppakelpoiset, joten paremmat jäävät pelaajalle.
 * Hinta on täysi hinta kerrottuna kunnolla.
 */
function sellWorn(inventory: Inventory, itemId: ItemId, quantity: number, price: number): { inventory: Inventory; value: number } | null {
  const picks = inventory.stacks.map((stack, index) => ({ stack, index }))
    .filter(({ stack }) => stack.itemId === itemId && tradeable(stack))
    .sort((a, b) => itemCondition(a.stack) - itemCondition(b.stack))
    .slice(0, quantity);
  if (picks.length < quantity) return null;
  const sold = new Set(picks.map(({ index }) => index));
  return {
    inventory: { backpack: inventory.backpack, stacks: inventory.stacks.filter((_, i) => !sold.has(i)).map((stack) => ({ ...stack })) },
    value: picks.reduce((total, { stack }) => total + Math.round(price * itemCondition(stack)), 0),
  };
}

/** Varmaa kauppaa tinkimällä ei saa, vaikka kaikki hyvät teot olisi tehty. */
const MAX_HAGGLE_CHANCE = 0.95;

/** Reilu alitarjous saa uuden arvonnan vain, kun edellinen yritys on tallennettu. */
export function haggleAcceptanceChance(state: CampaignState, spread: () => number, buying = true): number {
  const flags = state.engine.flags;
  let chance = 0.5;
  if (flags["archer.healed"]) chance += 0.10 + 0.05 * spread();
  if (flags["smithy.tradeMade"] || flags["trade.smithMeat"]) chance += 0.05 + 0.05 * spread();
  if (flags["offering.made"]) chance += 0.05 + 0.05 * spread();
  if (buying && flags["merchant.meatGift"]) chance += 0.05;
  if (flags["travellers.goodwill"]) chance += 0.05;
  return Math.min(MAX_HAGGLE_CHANCE, chance + haggleBonus(state));
}

/** Hinnoittelu ja uusi tila samasta kampanjakopiosta. Arvonta tehdään vain lähetetylle ehdotukselle. */
export function evaluateTrade(state: CampaignState, seller: TradeSeller | MerchantTrade, trade: TradeOffer, mode: "direct" | "proposal" = "direct"): TradeResult {
  const marketSeller = typeof seller === "string" ? seller : undefined;
  const bargaining = marketSeller && marketSeller !== "forge" ? sellerBargaining(state, marketSeller) : undefined;
  if (bargaining?.banned) return { ok: false, reason: "banned" };
  if (!validSelection(trade.offer) || !validSelection(trade.request)) return { ok: false, reason: "missing" };
  if (typeof seller !== "string" && trade.offer.some(({ itemId }) => !Object.hasOwn(MERCHANT_BUY_VALUES, itemId))) {
    return { ok: false, reason: "unwanted" };
  }
  // Saman tavaran edestakainen siirtäminen ei muuta hintaa eikä kauppiaan varastoa.
  const offered = netSelection(trade.offer, trade.request);
  const requested = netSelection(trade.request, trade.offer);
  if (!offered.length || !requested.length) return { ok: false, reason: "empty" };
  const stock = typeof seller === "string" ? sellerStock(state, seller) : seller.stock(state);
  const goods = typeof seller === "string" ? stockItems(seller) : Object.keys(stock);
  const askValues = marketSeller ? ASK_VALUES : MERCHANT_ASK_VALUES;
  const incoming = requested as readonly { itemId: StockItem; quantity: number }[];
  let cost = 0;
  for (const { itemId, quantity } of incoming) {
    const price = askValues[itemId];
    if (!price || !goods.includes(itemId) || quantity > (stock[itemId] ?? 0) || quantity % tradeStep(itemId) !== 0) {
      return { ok: false, reason: "sold-out" };
    }
    cost += price * quantity;
  }

  // Varaa paidan hinta ennen vaihtorahaa ja tinkimistä. Palojen sulatus maksaa neljänneksen.
  const buysMail = incoming.some(({ itemId }) => itemId === "ring_mail");
  const mailFromPieces = buysMail && !offered.some(({ itemId, quantity }) => itemId === "bronze_ring" && quantity >= 2);
  const surcharge = mailFromPieces ? ASK_VALUES.broken_bronze_ring_quarter : 0;
  const mailCost = buysMail ? ASK_VALUES.ring_mail + surcharge : 0;
  cost += surcharge;
  if (buysMail && bronzeValue(offered) - bronzeValue(requested) < mailCost) {
    return { ok: false, reason: "mail-payment" };
  }
  const prices = marketSeller ? BUY_VALUES[marketSeller] : MERCHANT_BUY_VALUES;
  let value = 0;
  let inventory = state.player.inventory;
  for (const { itemId, quantity } of offered) {
    const price = prices[itemId];
    if (!Object.hasOwn(prices, itemId) || !price) return { ok: false, reason: "unwanted" };
    if (ITEMS[itemId].wears) {
      const sold = sellWorn(inventory, itemId, quantity, price);
      if (!sold) return { ok: false, reason: itemCount(inventory, itemId) >= quantity ? "unwanted" : "missing" };
      inventory = sold.inventory;
      value += sold.value;
      continue;
    }
    if (itemId === "bow" && quantity > spareBows(inventory)) return { ok: false, reason: "missing" };
    const next = tryRemoveItem(inventory, itemId, quantity);
    if (!next) return { ok: false, reason: "missing" };
    inventory = next;
    value += price * quantity;
  }
  if (bargaining?.refusals === MAX_HAGGLE_REFUSALS && value <= cost) return { ok: false, reason: "strict" };
  if (value < cost && !bargaining) return { ok: false, reason: "too-small" };

  // Vaihda kontti ennen muita ostoksia. Täydenkin pienen kontin sisältö siirtyy suoraan isoon.
  const packs = incoming.filter(({ itemId }) => ITEMS[itemId].storageCapacity !== undefined);
  if (packs.length) {
    const pack = packs[0];
    const current = inventory.backpack ? ITEMS[inventory.backpack].storageCapacity ?? 0 : 0;
    if (packs.length > 1 || pack.quantity !== 1 || (ITEMS[pack.itemId].storageCapacity ?? 0) <= current) {
      return { ok: false, reason: "pack-owned" };
    }
    inventory = { ...inventory, backpack: pack.itemId };
  }
  const remaining: TradeStock = { ...stock };
  for (const { itemId, quantity } of incoming) {
    if (ITEMS[itemId].storageCapacity === undefined) {
      const next = tryAddItem(inventory, itemId, quantity);
      if (!next) return { ok: false, reason: "full" };
      inventory = next;
    }
    remaining[itemId] = (remaining[itemId] ?? 0) - quantity;
    if (!remaining[itemId]) delete remaining[itemId];
  }
  const surplus = value - cost;
  let nextBargaining = bargaining;
  if (marketSeller && bargaining && surplus < 0) {
    if (mode === "direct") return { ok: false, reason: "too-small" };
    const attempt = { ...bargaining, attempts: bargaining.attempts + 1 };
    // Sama vaskiarvo eri nimellisarvoina ei laimenna tinkimisen suuruutta.
    const sharedBronze = mailCost + Math.min(bronzeValue(offered) - mailCost, bronzeValue(requested));
    if ((value - sharedBronze) * 3 < (cost - sharedBronze) * 2) {
      return { ok: false, reason: "banned", state: saveBargain(state, marketSeller, {
        ...attempt, refusals: MAX_HAGGLE_REFUSALS, banned: true,
      }) };
    }
    if (state.world.sceneItems.thefts.length || state.engine.counters["thefts.noticed"] > 0) {
      return { ok: false, reason: "distrust" };
    }
    const random = rngStream(state.world.worldSeed, `haggle:${marketSeller}:${bargaining.round}:${bargaining.attempts}`);
    const roll = random();
    const buying = requested.some(({ itemId }) => !Object.hasOwn(BRONZE_VALUES, itemId));
    if (roll >= haggleAcceptanceChance(state, random, buying)) {
      const refusals = bargaining.refusals + 1;
      return { ok: false, reason: refusals === MAX_HAGGLE_REFUSALS ? "strict" : "haggle-refused",
        state: saveBargain(state, marketSeller, { ...attempt, refusals }) };
    }
    nextBargaining = attempt;
  }
  const marketStall = marketSeller !== undefined && marketSeller !== "forge";
  const changeShortfall = marketStall && surplus >= ASK_VALUES.broken_bronze_ring_quarter
    && offered.some(({ itemId }) => Object.hasOwn(BRONZE_VALUES, itemId))
    && !CHANGE_ITEMS.some((piece) => (remaining[piece] ?? 0) > 0 && ASK_VALUES[piece] <= surplus);
  if (marketStall) {
    // Myyjän saamat vaskenkappaleet käyvät vastineeksi myöhemmissä kaupoissa.
    for (const piece of CHANGE_ITEMS) {
      const paid = offered.find(({ itemId }) => itemId === piece)?.quantity ?? 0;
      if (paid) remaining[piece] = (remaining[piece] ?? 0) + paid;
    }
  }
  const soldMeatToSmith = (marketSeller === "smith" || marketSeller === "forge")
    && offered.some(({ itemId }) => itemHasTag(itemId, "meat"));
  const stockEntry: NonNullable<CampaignState["marketStock"]> = typeof seller === "string"
    ? { [seller]: {
      catalogue: MARKET_CATALOGUE, cycle: stockCycle(state, seller), items: remaining,
      ...(nextBargaining?.attempts && { bargaining: nextBargaining }),
    } }
    : { traveller: { siteId: seller.siteId, items: remaining } };
  return {
    ok: true,
    overpay: surplus > 0,
    mailFromPieces,
    changeShortfall,
    state: rewardOnce({
      ...state,
      engine: soldMeatToSmith ? withFlag(state.engine, "trade.smithMeat", true) : state.engine,
      player: { ...state.player, inventory },
      marketStock: { ...state.marketStock, ...stockEntry },
    }, "trade", 10),
  };
}
