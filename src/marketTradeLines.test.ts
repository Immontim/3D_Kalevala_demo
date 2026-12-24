import { describe, expect, it } from "vitest";
import {
  MARKET_TRADE_EN, MARKET_TRADE_FI, marketTradeLineKeys,
  type MarketTradeSituation, type MarketTradeSpeaker,
} from "./marketTradeLines";

describe("markkinaväen repliikit", () => {
  const common = ["greet", "accepted", "tooSmall", "unwanted", "soldOut"] as const;
  const market = [...common, "noChange", "banned", "strict", "distrust", "haggleAccepted", "haggleGoodwill", "haggleRefused"] as const;
  const speakers = {
    smith: [...market, "mail", "mailPayment", "mailFromPieces", "greaves", "shield", "arrows"],
    traveller: [...common, "helmet"],
    forge: [...common, "shield", "arrows"],
    trader: [...market, "salt"],
    maid: [...market, "backpack", "largeBackpack", "gloves", "glovesBlack"],
    housewife: [...market, "fish", "flatbread"],
  } as const satisfies Partial<Record<MarketTradeSpeaker, readonly MarketTradeSituation[]>>;

  for (const speaker of Object.keys(speakers) as (keyof typeof speakers)[]) {
    it(`${speaker} saa joka tilanteeseen vähintään kolme eri repliikkiä molemmilla kielillä`, () => {
      for (const situation of speakers[speaker]) {
        const keys = marketTradeLineKeys(speaker, situation);
        for (const key of keys) expect(key.startsWith(`trade.${speaker}.${situation}.`)).toBe(true);
        for (const texts of [MARKET_TRADE_FI, MARKET_TRADE_EN]) {
          expect(new Set(keys.map((key) => texts[key].trim()).filter(Boolean)).size).toBeGreaterThanOrEqual(3);
        }
      }
    });
  }
});
