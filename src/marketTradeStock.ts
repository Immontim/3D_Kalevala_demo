import type { CampaignState, ItemId } from "./map/campaign";
import { rngStream } from "./map/placement";
import { WORLD_MINUTES_PER_DAY } from "./map/uiState";

export const TRADE_SELLERS = ["smith", "housewife", "maid", "forge"] as const;
export type TradeSeller = (typeof TRADE_SELLERS)[number];
export const CHANGE_ITEMS = ["broken_bronze_ring_quarter", "broken_bronze_ring_half"] as const;
type ChangeItem = (typeof CHANGE_ITEMS)[number];

export const TRADE_GOODS = {
  smith: { spear: 2, round_shield: 2, arrow: 15 },
  housewife: { dried_fish: 6, barley_flatbread: 6 },
  maid: { birch_bark_pack: 1 },
  forge: { arrow: 15 },
} as const satisfies Record<TradeSeller, Partial<Record<ItemId, number>>>;

type PropsOfUnion<T> = T extends T ? keyof T : never;
type TradeGood = PropsOfUnion<(typeof TRADE_GOODS)[TradeSeller]>;
export type StockItem = TradeGood | ChangeItem;
export type TradeStock = Partial<Record<StockItem, number>>;
export type MarketStockSave = Partial<Record<TradeSeller, { cycle: number; items: TradeStock }>>;

export function stockItems(seller: TradeSeller): StockItem[] {
  const goods = Object.keys(TRADE_GOODS[seller]) as TradeGood[];
  return seller === "forge" ? goods : [...goods, ...CHANGE_ITEMS];
}

export function stockCycle(state: CampaignState, seller: TradeSeller): number {
  // Rantamarkkinoilla on tässä vaiheessa yksi jatkuva markkinakerta.
  return seller === "forge" ? Math.floor(state.world.worldMinutes / (30 * WORLD_MINUTES_PER_DAY)) : 0;
}

export function sellerStock(state: CampaignState, seller: TradeSeller): Readonly<TradeStock> {
  const cycle = stockCycle(state, seller);
  const saved = state.marketStock?.[seller];
  if (saved?.cycle === cycle) return saved.items;
  const base: TradeStock = { ...TRADE_GOODS[seller] };
  if (seller !== "forge") {
    const roll = rngStream(state.world.worldSeed, `market-trade:${cycle}:${seller}`);
    const changeRoll = roll();
    const count = changeRoll < 0.25 ? 0 : changeRoll < 0.8 ? 1 : 2;
    for (let i = 0; i < count; i++) {
      const piece = roll() < 0.75 ? CHANGE_ITEMS[0] : CHANGE_ITEMS[1];
      base[piece] = (base[piece] ?? 0) + 1;
    }
  }
  return base;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Puuttuva tai vioittunut kauppasäästö ei estä kampanjan lukemista. */
export function parseMarketStock(value: unknown): MarketStockSave | undefined {
  if (!isRecord(value)) return undefined;
  const result: MarketStockSave = {};
  for (const seller of TRADE_SELLERS) {
    const entry = value[seller];
    if (!isRecord(entry) || typeof entry.cycle !== "number" || !Number.isSafeInteger(entry.cycle)
      || entry.cycle < 0 || !isRecord(entry.items)) continue;
    const items: TradeStock = {};
    for (const item of stockItems(seller)) {
      const quantity = entry.items[item];
      const base = (TRADE_GOODS[seller] as TradeStock)[item];
      if (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity <= 0
        || (base !== undefined && quantity > base)
        || (item === "arrow" && quantity % 5 !== 0)) continue;
      items[item] = quantity;
    }
    result[seller] = { cycle: entry.cycle, items };
  }
  return result;
}
