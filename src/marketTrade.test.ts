import { describe, expect, it } from "vitest";
import { createCampaign, itemCount, parseCampaign, serializeCampaign } from "./map/campaign";
import { createCampaignStore } from "./map/campaignStore";
import { WORLD_MINUTES_PER_DAY } from "./map/uiState";
import { evaluateTrade, haggleAcceptanceChance, offerableItems, type TradeOffer } from "./marketTrade";
import { sellerBargaining, sellerStock } from "./marketTradeStock";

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

describe("market haggling", () => {
  const arrows: TradeOffer = {
    offer: [{ itemId: "boar_meat", quantity: 1 }],
    request: [{ itemId: "arrow", quantity: 5 }],
  };
  const shield: TradeOffer = {
    offer: [{ itemId: "broken_bronze_ring_half", quantity: 1 }, { itemId: "broken_bronze_ring_quarter", quantity: 1 }],
    request: [{ itemId: "round_shield", quantity: 1 }],
  };
  function customer(seed: number) {
    const state = createCampaign({ worldSeed: seed });
    state.player.inventory.backpack = "birch_bark_pack";
    state.player.inventory.stacks.push(
      { itemId: "bronze_ring", quantity: 1 }, { itemId: "broken_bronze_ring_half", quantity: 1 },
      { itemId: "broken_bronze_ring_quarter", quantity: 1 }, { itemId: "boar_meat", quantity: 2 },
      { itemId: "broken_sword", quantity: 1 },
    );
    return state;
  }

  it("allows exactly two thirds and commits an accepted proposal with no refusal", () => {
    const state = customer(5);
    expect(evaluateTrade(state, "smith", arrows)).toEqual({ ok: false, reason: "too-small" });
    expect(evaluateTrade(state, "forge", arrows, "proposal")).toEqual({ ok: false, reason: "too-small" });
    expect(sellerBargaining(state, "smith").attempts).toBe(0);
    const result = evaluateTrade(state, "smith", arrows, "proposal");
    if (!result.ok) throw new Error(result.reason);
    expect(itemCount(result.state.player.inventory, "arrow")).toBe(20);
    expect(itemCount(result.state.player.inventory, "boar_meat")).toBe(1);
    expect(sellerStock(result.state, "smith").arrow).toBe(10);
    expect(sellerBargaining(result.state, "smith")).toMatchObject({ attempts: 1, refusals: 0 });
    const restored = parseCampaign(serializeCampaign(result.state))!;
    expect(haggleAcceptanceChance(restored, () => 0.5)).toBeCloseTo(0.575);
  });

  it("counts only the net exchange when the same spear is on both sides", () => {
    const state = customer(5);
    const spear = { itemId: "spear", quantity: 1 } as const;
    state.player.inventory.stacks.push(spear);
    const result = evaluateTrade(state, "smith", {
      offer: [...arrows.offer, spear], request: [...arrows.request, spear],
    }, "proposal");
    expect(result).toEqual(evaluateTrade(state, "smith", arrows, "proposal"));
    expect(result.ok).toBe(true);
  });

  it("spends two refusals across reloads, then requires an offer strictly in the seller's favour", () => {
    const state = customer(1);
    const first = evaluateTrade(state, "smith", arrows, "proposal");
    if (first.ok || !first.state) throw new Error("expected saved rejection");
    expect(first.reason).toBe("haggle-refused");
    expect(first.state.player.inventory).toBe(state.player.inventory);
    expect(sellerStock(first.state, "smith")).toEqual(sellerStock(state, "smith"));
    const loaded = parseCampaign(serializeCampaign(first.state))!;
    const second = evaluateTrade(loaded, "smith", arrows, "proposal");
    if (second.ok || !second.state) throw new Error("expected second saved rejection");
    expect(second.reason).toBe("strict");
    expect(evaluateTrade(second.state, "smith", shield)).toEqual({ ok: false, reason: "strict" });
    const overbid = evaluateTrade(second.state, "smith", { ...shield, offer: [{ itemId: "bronze_ring", quantity: 1 }] });
    if (!overbid.ok) throw new Error(overbid.reason);
    expect(sellerBargaining(overbid.state, "smith")).toMatchObject({ attempts: 2, refusals: 2 });
  });

  it("bans a rude offer even with shared bronze, independently of other sellers", () => {
    const state = customer(5);
    state.marketStock = { smith: { cycle: 0, items: { spear: 1, round_shield: 1, broken_bronze_ring_quarter: 2 } } };
    const result = evaluateTrade(state, "smith", {
      offer: [{ itemId: "broken_sword", quantity: 1 }, { itemId: "broken_bronze_ring_half", quantity: 1 }],
      request: [{ itemId: "spear", quantity: 1 }, { itemId: "broken_bronze_ring_quarter", quantity: 2 }],
    }, "proposal");
    if (result.ok || !result.state) throw new Error("expected saved ban");
    expect(result.reason).toBe("banned");
    const banned = parseCampaign(serializeCampaign(result.state))!;
    expect(evaluateTrade(banned, "smith", shield)).toEqual({ ok: false, reason: "banned" });
    expect(sellerBargaining(banned, "housewife").banned).toBe(false);
    banned.world.worldMinutes = 45 * WORLD_MINUTES_PER_DAY;
    expect(sellerBargaining(banned, "smith")).toMatchObject({ round: 1, banned: false, attempts: 0 });
    expect(sellerStock(banned, "smith").spear).toBe(1);
    expect(evaluateTrade(banned, "smith", shield).ok).toBe(true);
  });

  it("refuses a thief's polite underbid even with every bonus but permits fair exchange", () => {
    const state = customer(5);
    state.engine.flags = { "archer.healed": true, "smithy.tradeMade": true, "offering.made": true };
    state.world.sceneItems.thefts.push({
      type: "theft", instanceId: "yard.food", siteId: "yard", itemId: "barley_flatbread", quantity: 1, atWorldMinutes: 0,
    });
    expect(evaluateTrade(state, "smith", arrows, "proposal")).toEqual({ ok: false, reason: "distrust" });
    expect(evaluateTrade(state, "smith", shield).ok).toBe(true);
    expect(sellerBargaining(state, "smith").refusals).toBe(0);
  });

  it("adds each good deed's chance bonus and can turn a failed roll into a success", () => {
    const state = customer(1);
    expect(haggleAcceptanceChance(state, () => 0.5)).toBe(0.5);
    state.engine.flags["archer.healed"] = true;
    expect(haggleAcceptanceChance(state, () => 0.5)).toBeCloseTo(0.625);
    state.engine.flags["smithy.tradeMade"] = true;
    expect(haggleAcceptanceChance(state, () => 0.5)).toBeCloseTo(0.7);
    state.engine.flags["offering.made"] = true;
    expect(haggleAcceptanceChance(state, () => 0)).toBeCloseTo(0.7);
    expect(haggleAcceptanceChance(state, () => 1)).toBeCloseTo(0.85);
    expect(evaluateTrade(state, "smith", arrows, "proposal").ok).toBe(true);
  });

  it("cannot reroll a proposal by reloading or failing to save", () => {
    const state = customer(1);
    const store = createCampaignStore(state, () => false);
    const attempt = evaluateTrade(state, "smith", arrows, "proposal");
    if (attempt.ok || !attempt.state) throw new Error("expected saved rejection");
    expect(store.update(() => attempt.state!).ok).toBe(false);
    expect(store.get()).toBe(state);
    expect(evaluateTrade(store.get(), "smith", arrows, "proposal")).toEqual(attempt);
    expect(evaluateTrade(parseCampaign(serializeCampaign(state))!, "smith", arrows, "proposal")).toEqual(attempt);
  });
});
