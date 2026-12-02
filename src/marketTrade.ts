import { tryAddItem, tryRemoveItem, type CampaignState, type ItemId, type ItemStack } from "./map/campaign";
import { CHANGE_ITEMS, sellerStock, stockCycle, stockItems, type StockItem, type TradeSeller, type TradeStock } from "./marketTradeStock";

const ASK_VALUES: Record<StockItem, number> = {
  spear: 55, round_shield: 75, arrow: 3, birch_bark_pack: 20,
  dried_fish: 8, barley_flatbread: 5,
  broken_bronze_ring_quarter: 25, broken_bronze_ring_half: 50,
};

const BRONZE_VALUES = { bronze_ring: 100, broken_bronze_ring_half: 50, broken_bronze_ring_quarter: 25 };
const FOOD_VALUES = { hare_meat: 8, boar_meat: 10, dried_fish: 5, barley_flatbread: 3 };
const SMITH_VALUES = {
  ...BRONZE_VALUES, ...FOOD_VALUES, bronze_spiral_clasp: 55,
  sword: 60, broken_sword: 35, axe: 80, broken_axe: 40, spear: 45, broken_spear: 20, round_shield: 45,
};
const BUY_VALUES: Record<TradeSeller, Partial<Record<ItemId, number>>> = {
  smith: SMITH_VALUES,
  forge: SMITH_VALUES,
  housewife: { ...BRONZE_VALUES, hare_meat: 11, boar_meat: 13 },
  maid: { ...BRONZE_VALUES, ...FOOD_VALUES, bronze_spiral_clasp: 45 },
};

export interface TradeOffer {
  offer: readonly ItemStack[];
  request: readonly ItemStack[];
}

export type TradeFailure = "empty" | "too-small" | "unwanted" | "sold-out" | "missing" | "full" | "pack-owned";
export type TradeResult =
  | { ok: false; reason: TradeFailure }
  | { ok: true; state: CampaignState; overpay: boolean; changeShortfall: boolean };

export function tradeStep(item: ItemId): number {
  return item === "arrow" ? 5 : 1;
}

export function offerableItems(state: CampaignState): ItemStack[] {
  const quantities = new Map<ItemId, number>();
  for (const { itemId, quantity } of state.player.inventory.stacks) {
    if (Object.hasOwn(SMITH_VALUES, itemId)) quantities.set(itemId, (quantities.get(itemId) ?? 0) + quantity);
  }
  return Array.from(quantities, ([itemId, quantity]) => ({ itemId, quantity }));
}

function validSelection(items: readonly ItemStack[]): boolean {
  return new Set(items.map(({ itemId }) => itemId)).size === items.length
    && items.every(({ quantity }) => Number.isSafeInteger(quantity) && quantity > 0);
}

/** Hinnoittelu, tilan tarkistus ja kaupan uusi tila samasta kampanjakopiosta. */
export function evaluateTrade(state: CampaignState, seller: TradeSeller, trade: TradeOffer): TradeResult {
  if (!trade.offer.length || !trade.request.length) return { ok: false, reason: "empty" };
  if (!validSelection(trade.offer) || !validSelection(trade.request)) return { ok: false, reason: "missing" };
  const stock = sellerStock(state, seller);
  const goods = stockItems(seller);
  const incoming = trade.request as readonly { itemId: StockItem; quantity: number }[];
  let cost = 0;
  for (const { itemId, quantity } of incoming) {
    if (!goods.includes(itemId) || quantity > (stock[itemId] ?? 0) || quantity % tradeStep(itemId) !== 0) {
      return { ok: false, reason: "sold-out" };
    }
    cost += ASK_VALUES[itemId] * quantity;
  }

  const prices = BUY_VALUES[seller];
  let value = 0;
  let inventory = state.player.inventory;
  for (const { itemId, quantity } of trade.offer) {
    const price = prices[itemId];
    if (!Object.hasOwn(prices, itemId) || !price) return { ok: false, reason: "unwanted" };
    const next = tryRemoveItem(inventory, itemId, quantity);
    if (!next) return { ok: false, reason: "missing" };
    inventory = next;
    value += price * quantity;
  }
  if (value < cost) return { ok: false, reason: "too-small" };

  // Kontti avaa uusille tavaroille tilaa tässä samassa vaihdossa.
  if (incoming.some(({ itemId }) => itemId === "birch_bark_pack")) {
    const expanded = tryAddItem(inventory, "birch_bark_pack", 1);
    if (!expanded) return { ok: false, reason: "pack-owned" };
    inventory = expanded;
  }
  const remaining: TradeStock = { ...stock };
  for (const { itemId, quantity } of incoming) {
    if (itemId !== "birch_bark_pack") {
      const next = tryAddItem(inventory, itemId, quantity);
      if (!next) return { ok: false, reason: "full" };
      inventory = next;
    }
    remaining[itemId] = (remaining[itemId] ?? 0) - quantity;
    if (!remaining[itemId]) delete remaining[itemId];
  }
  const surplus = value - cost;
  const changeShortfall = seller !== "forge" && surplus >= ASK_VALUES.broken_bronze_ring_quarter
    && trade.offer.some(({ itemId }) => Object.hasOwn(BRONZE_VALUES, itemId))
    && !CHANGE_ITEMS.some((piece) => (remaining[piece] ?? 0) > 0 && ASK_VALUES[piece] <= surplus);
  if (seller !== "forge") {
    // Myyjän saamat vaskenkappaleet käyvät vastineeksi myöhemmissä kaupoissa.
    for (const piece of CHANGE_ITEMS) {
      const paid = trade.offer.find(({ itemId }) => itemId === piece)?.quantity ?? 0;
      if (paid) remaining[piece] = (remaining[piece] ?? 0) + paid;
    }
  }
  return {
    ok: true,
    overpay: surplus > 0,
    changeShortfall,
    state: {
      ...state,
      player: { ...state.player, inventory },
      marketStock: { ...state.marketStock, [seller]: { cycle: stockCycle(state, seller), items: remaining } },
    },
  };
}
