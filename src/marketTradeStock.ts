import type { CampaignState, ItemId } from "./map/campaign";
import { SITE_PATTERN } from "./app/route";
import { rngStream } from "./map/placement";
import { marketAt } from "./map/marketSeason";
import { WORLD_MINUTES_PER_DAY } from "./map/uiState";

export const TRADE_SELLERS = ["smith", "housewife", "maid", "trader", "forge"] as const;
export type TradeSeller = (typeof TRADE_SELLERS)[number];
export const CHANGE_ITEMS = ["broken_bronze_ring_quarter", "broken_bronze_ring_half"] as const;
type ChangeItem = (typeof CHANGE_ITEMS)[number];

export const TRADE_GOODS = {
  smith: { iron_helmet: 1, ring_mail: 1, iron_greaves: 1, round_shield: 2, arrow: 15 },
  housewife: { dried_fish: 6, barley_flatbread: 6 },
  maid: { birch_bark_pack: 1, large_birch_bark_pack: 1, leather_gloves: 1, leather_gloves_black: 1 },
  trader: { salt_pouch: 2 },
  forge: { round_shield: 2, arrow: 15 },
} as const satisfies Record<TradeSeller, Partial<Record<ItemId, number>>>;

type PropsOfUnion<T> = T extends T ? keyof T : never;
type TradeGood = PropsOfUnion<(typeof TRADE_GOODS)[TradeSeller]>;
export type StockItem = TradeGood | ChangeItem;
export type TradeStock = Partial<Record<StockItem, number>>;
export const MERCHANT_GOODS = { birch_bark_pack: 1, arrow: 15, barley_flatbread: 6, iron_helmet: 1 } as const;
export type MerchantGood = keyof typeof MERCHANT_GOODS;
export const MAX_HAGGLE_REFUSALS = 2;
export const MARKET_CATALOGUE = 5;
export interface BargainingState {
  round: number;
  attempts: number;
  refusals: number;
  banned: boolean;
}
export type MarketStockSave = Partial<Record<TradeSeller, { cycle: number; items: TradeStock; bargaining?: BargainingState; catalogue?: number }>> & {
  /** Yksi vaihtuva merkintä riittää käynnissä olevan polkukohtaamisen uudelleenlatauksille. */
  traveller?: { siteId: string; items: TradeStock };
};

export function sellerBargaining(state: CampaignState, seller: TradeSeller): BargainingState {
  // Myyjä aloittaa uudet neuvottelut seuraavalla markkinakerralla.
  const { round } = marketAt(state.world.worldSeed, state.world.worldMinutes);
  const saved = state.marketStock?.[seller]?.bargaining;
  return saved?.round === round ? saved : { round, attempts: 0, refusals: 0, banned: false };
}

export function stockItems(seller: TradeSeller): StockItem[] {
  const goods = Object.keys(TRADE_GOODS[seller]) as TradeGood[];
  return seller === "forge" ? goods : [...goods, ...CHANGE_ITEMS];
}

export function stockCycle(state: CampaignState, seller: TradeSeller): number {
  // Kauppalaivat tuovat jokaiselle markkinalle uudet tavarat.
  return seller === "forge" ? Math.floor(state.world.worldMinutes / (30 * WORLD_MINUTES_PER_DAY)) : marketAt(state.world.worldSeed, state.world.worldMinutes).round;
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

function parseBargaining(value: unknown): BargainingState | undefined {
  if (!isRecord(value)) return undefined;
  const { round, attempts, refusals, banned } = value;
  if (typeof round !== "number" || !Number.isSafeInteger(round) || round < 0
    || typeof attempts !== "number" || !Number.isSafeInteger(attempts) || attempts < 0
    || typeof refusals !== "number" || !Number.isInteger(refusals) || refusals < 0 || refusals > MAX_HAGGLE_REFUSALS
    || typeof banned !== "boolean") return undefined;
  return { round, attempts, refusals, banned };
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
    // Vanhassa valikoimassa näitä ei voinut ostaa. Täydennä kerran, myös loppuun myytyyn kojuun.
    if (entry.catalogue === undefined) {
      if (seller === "smith") {
        items.ring_mail = TRADE_GOODS.smith.ring_mail;
        items.iron_greaves = TRADE_GOODS.smith.iron_greaves;
      }
      if (seller === "maid") items.leather_gloves = TRADE_GOODS.maid.leather_gloves;
    }
    if (seller === "maid" && (entry.catalogue === undefined || entry.catalogue === 2)) {
      items.large_birch_bark_pack = TRADE_GOODS.maid.large_birch_bark_pack;
    }
    // Mustat hansikkaat tulivat valikoimaan 4: kerran myös loppuun myytyyn kojuun.
    if (seller === "maid" && (typeof entry.catalogue !== "number" || entry.catalogue < 4)) {
      items.leather_gloves_black = TRADE_GOODS.maid.leather_gloves_black;
    }
    // Kalevalan sepän kilvet tulivat valikoimaan 5.
    if (seller === "forge" && (typeof entry.catalogue !== "number" || entry.catalogue < 5)) {
      items.round_shield = TRADE_GOODS.forge.round_shield;
    }
    const bargaining = seller === "forge" ? undefined : parseBargaining(entry.bargaining);
    result[seller] = { catalogue: MARKET_CATALOGUE, cycle: entry.cycle, items, ...(bargaining && { bargaining }) };
  }
  const traveller = value.traveller;
  if (isRecord(traveller) && typeof traveller.siteId === "string" && SITE_PATTERN.test(traveller.siteId)
    && isRecord(traveller.items)) {
    const items: TradeStock = {};
    for (const [item, max] of Object.entries(MERCHANT_GOODS) as [MerchantGood, number][]) {
      const quantity = traveller.items[item];
      if (typeof quantity === "number" && Number.isSafeInteger(quantity) && quantity > 0 && quantity <= max
        && (item !== "arrow" || quantity % 5 === 0)) items[item] = quantity;
    }
    result.traveller = { siteId: traveller.siteId, items };
  }
  return result;
}
