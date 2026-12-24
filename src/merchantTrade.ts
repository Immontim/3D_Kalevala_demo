import type { CampaignState, ItemStack } from "./map/campaign";
import { rngStream } from "./map/placement";
import { MERCHANT_GOODS, type MerchantGood, type TradeStock } from "./marketTradeStock";

const GOODS = Object.keys(MERCHANT_GOODS) as MerchantGood[];

export function rollMerchantStock(roll: () => number): TradeStock {
  const pack = roll() < 0.33;
  const arrows = roll() < 0.66;
  const flatbread = roll() < 0.33;
  return {
    ...(pack && { birch_bark_pack: MERCHANT_GOODS.birch_bark_pack }),
    ...(arrows && { arrow: 5 * (1 + Math.floor(roll() * 3)) }),
    ...(flatbread && { barley_flatbread: MERCHANT_GOODS.barley_flatbread }),
    ...(roll() < 0.20 && { iron_helmet: MERCHANT_GOODS.iron_helmet }),
  };
}

export interface MerchantTrade {
  siteId: string;
  stock(state: CampaignState): Readonly<TradeStock>;
  goods(state: CampaignState): ItemStack[];
  hasGoods(state: CampaignState): boolean;
}

export function createMerchantTrade(site: string | null): MerchantTrade {
  const siteId = site ?? "merchant";

  function stock(state: CampaignState): Readonly<TradeStock> {
    const saved = state.marketStock?.traveller;
    return saved?.siteId === siteId ? saved.items : rollMerchantStock(rngStream(state.world.worldSeed, `trade:${siteId}`));
  }

  function goods(state: CampaignState): ItemStack[] {
    const available = stock(state);
    return GOODS.flatMap((itemId) => {
      const quantity = available[itemId] ?? 0;
      if (quantity === 0 || (itemId === "birch_bark_pack" && state.player.inventory.backpack)) return [];
      return [{ itemId, quantity }];
    });
  }

  return { siteId, stock, goods, hasGoods: (state) => goods(state).length > 0 };
}
