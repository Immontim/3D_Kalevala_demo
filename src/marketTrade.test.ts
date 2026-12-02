import { describe, expect, it } from "vitest";
import { createCampaign, itemCount, parseCampaign, serializeCampaign } from "./map/campaign";
import { createCampaignStore } from "./map/campaignStore";
import { WORLD_MINUTES_PER_DAY } from "./map/uiState";
import { evaluateTrade, offerableItems, type TradeOffer } from "./marketTrade";
import { sellerStock } from "./marketTradeStock";

describe("market barter", () => {
  it("exchanges a whole ring for a shield and a real quarter from the rack seller", () => {
    const state = createCampaign();
    state.player.inventory.stacks.push({ itemId: "bronze_ring", quantity: 1 });
    state.marketStock = { smith: { cycle: 0, items: { round_shield: 2, broken_bronze_ring_quarter: 1 } } };
    const offer: TradeOffer = {
      offer: [{ itemId: "bronze_ring", quantity: 1 }],
      request: [{ itemId: "round_shield", quantity: 1 }, { itemId: "broken_bronze_ring_quarter", quantity: 1 }],
    };
    const result = evaluateTrade(state, "smith", offer);
    if (!result.ok) throw new Error(result.reason);
    expect(result.overpay).toBe(false);
    expect(result.state.player.equipment.offHand).toBe("round_shield");
    expect(itemCount(result.state.player.inventory, "round_shield")).toBe(1);
    expect(itemCount(result.state.player.inventory, "broken_bronze_ring_quarter")).toBe(1);
    const restored = parseCampaign(serializeCampaign(result.state))!;
    expect(sellerStock(restored, "smith")).toEqual({ round_shield: 1 });
    expect(evaluateTrade(restored, "smith", offer)).toEqual({ ok: false, reason: "sold-out" });
    expect(sellerStock(state, "smith")).toEqual({ round_shield: 2, broken_bronze_ring_quarter: 1 });
  });

  it("limits the forge to bundles and replenishes it after 30 days", () => {
    const state = createCampaign();
    state.player.inventory.stacks.push({ itemId: "hare_meat", quantity: 2 });
    const offer: TradeOffer = {
      offer: [{ itemId: "hare_meat", quantity: 2 }],
      request: [{ itemId: "arrow", quantity: 5 }],
    };
    expect(evaluateTrade(state, "forge", { ...offer, request: [{ itemId: "arrow", quantity: 1 }] }))
      .toEqual({ ok: false, reason: "sold-out" });
    const result = evaluateTrade(state, "forge", offer);
    if (!result.ok) throw new Error(result.reason);
    expect(result.changeShortfall).toBe(false);
    expect(itemCount(result.state.player.inventory, "arrow")).toBe(20);
    expect(sellerStock(result.state, "forge").arrow).toBe(10);
    result.state.world.worldMinutes = 30 * WORLD_MINUTES_PER_DAY;
    expect(sellerStock(result.state, "forge").arrow).toBe(15);
  });

  it("values salvage at the smith and still lets the player sell a spare equipped weapon type", () => {
    const state = createCampaign();
    state.player.inventory.stacks.push(
      { itemId: "sword", quantity: 1 }, { itemId: "broken_sword", quantity: 1 },
      { itemId: "broken_bronze_ring_quarter", quantity: 1 },
    );
    const offered = [{ itemId: "broken_sword", quantity: 1 }, { itemId: "broken_bronze_ring_quarter", quantity: 1 }] as const;
    const request = [{ itemId: "spear", quantity: 1 }] as const;
    expect(offerableItems(state).map(({ itemId }) => itemId)).toEqual(["barley_flatbread", "sword", "broken_sword", "broken_bronze_ring_quarter"]);
    const salvage = evaluateTrade(state, "smith", { offer: offered, request });
    if (!salvage.ok) throw new Error(salvage.reason);
    expect(evaluateTrade(state, "maid", { offer: offered, request: [{ itemId: "birch_bark_pack", quantity: 1 }] }))
      .toEqual({ ok: false, reason: "unwanted" });
    const spareSword = evaluateTrade(state, "smith", { offer: [{ itemId: "sword", quantity: 1 }], request });
    if (!spareSword.ok) throw new Error(spareSword.reason);
    expect(spareSword.state.player.equipment.mainHand).toBe("sword");
    expect(itemCount(spareSword.state.player.inventory, "sword")).toBe(0);
    expect(sellerStock(salvage.state, "smith")
      .broken_bronze_ring_quarter).toBe((sellerStock(state, "smith").broken_bronze_ring_quarter ?? 0) + 1);
  });

  it("adds the pack before other requested goods and keeps everything on failed save", () => {
    const state = createCampaign();
    state.player.inventory.stacks.push(
      { itemId: "bronze_ring", quantity: 1 }, { itemId: "hare_meat", quantity: 5 }, { itemId: "boar_meat", quantity: 1 },
    );
    state.marketStock = { maid: { cycle: 0, items: {
      birch_bark_pack: 1, broken_bronze_ring_half: 1, broken_bronze_ring_quarter: 1,
    } } };
    const offer: TradeOffer = {
      offer: [{ itemId: "bronze_ring", quantity: 1 }],
      request: [
        { itemId: "broken_bronze_ring_half", quantity: 1 },
        { itemId: "broken_bronze_ring_quarter", quantity: 1 },
        { itemId: "birch_bark_pack", quantity: 1 },
      ],
    };
    const result = evaluateTrade(state, "maid", offer);
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.player.inventory.backpack).toBe("birch_bark_pack");
    expect(result.state.player.inventory.stacks).toHaveLength(7);
    expect(sellerStock(parseCampaign(serializeCampaign(result.state))!, "maid")).toEqual({});
    const failed = createCampaignStore(state, () => false).update(() => result.state);
    expect(failed).toEqual({ ok: false, state, changed: false });
    expect(state.player.inventory.backpack).toBeNull();
    expect(sellerStock(state, "maid").birch_bark_pack).toBe(1);
  });

  it("keeps the goods and payment if the received stack cannot fit", () => {
    const state = createCampaign();
    state.player.inventory.stacks.push(
      { itemId: "hare_meat", quantity: 5 }, { itemId: "boar_meat", quantity: 1 }, { itemId: "bronze_ring", quantity: 1 },
    );
    const result = evaluateTrade(state, "housewife", {
      offer: [{ itemId: "hare_meat", quantity: 1 }],
      request: [{ itemId: "dried_fish", quantity: 1 }],
    });
    expect(result).toEqual({ ok: false, reason: "full" });
    expect(itemCount(state.player.inventory, "hare_meat")).toBe(5);
    expect(sellerStock(state, "housewife").dried_fish).toBe(6);
  });
});
