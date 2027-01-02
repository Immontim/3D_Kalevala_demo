import { describe, expect, it } from "vitest";
import { createCampaign, gloveColour, itemCount, parseCampaign, serializeCampaign, tryEquipItem } from "./map/campaign";
import { campaignArmour } from "./map/transition";
import { createCampaignStore } from "./map/campaignStore";
import { WORLD_MINUTES_PER_DAY } from "./map/uiState";
import { evaluateTrade, haggleAcceptanceChance, offerableItems, type TradeOffer } from "./marketTrade";
import { marketAt } from "./map/marketSeason";
import { sellerBargaining, sellerStock } from "./marketTradeStock";
import { createMerchantTrade, rollMerchantStock } from "./merchantTrade";

describe("market barter", () => {
  it("rantasepällä ei ole lehtikeihästä myynnissä", () => {
    expect(sellerStock(createCampaign(), "smith")).not.toHaveProperty("leaf_spear");
  });

  it("tarjoaa ja ottaa vain tavallisen aseen vaikka riimuase on repussa viimeisenä", () => {
    const state = createCampaign();
    state.player.inventory.stacks = [{ itemId: "sword", quantity: 1 }, { itemId: "sword", quantity: 1, rune: "power" }];
    expect(offerableItems(state, "smith")).toEqual([{ itemId: "sword", quantity: 1 }]);
    const request = [{ itemId: "arrow" as const, quantity: 5 }];
    const result = evaluateTrade(state, "smith", { offer: [{ itemId: "sword", quantity: 1 }], request });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.state.player.inventory.stacks).toContainEqual({ itemId: "sword", quantity: 1, rune: "power" });
    expect(evaluateTrade(state, "smith", { offer: [{ itemId: "sword", quantity: 2 }], request }).ok).toBe(false);
  });
  it.each(["smith", "forge"] as const)("%s ostaa ylimääräisen jousen kahden hirvenlihan arvosta", (seller) => {
    const state = createCampaign();
    const bow = { itemId: "bow", quantity: 1 } as const;
    const quarter = { itemId: "broken_bronze_ring_quarter", quantity: 1 } as const;
    const request = [{ itemId: "arrow", quantity: 15 }] as const;
    state.player.inventory.stacks.push(quarter);
    expect(offerableItems(state, seller)).not.toContainEqual(bow);
    expect(evaluateTrade(state, seller, { offer: [bow, quarter], request })).toEqual({ ok: false, reason: "missing" });
    state.player.inventory.stacks.push(bow);
    expect(offerableItems(state, seller)).toContainEqual(bow);
    expect(evaluateTrade(state, seller, { offer: [{ ...bow, quantity: 2 }, quarter], request }))
      .toEqual({ ok: false, reason: "missing" });
    const result = evaluateTrade(state, seller, { offer: [bow, quarter], request });
    if (!result.ok) throw new Error(result.reason);
    expect(result.overpay).toBe(false); // 20 + 25 = 15 nuolta
    expect(itemCount(result.state.player.inventory, "bow")).toBe(1);
    expect(itemCount(result.state.player.inventory, "arrow")).toBe(30);
  });

  it("sells a helmet once and rewards only the first trade", () => {
    const state = createCampaign();
    state.player.inventory.stacks.push({ itemId: "bronze_ring", quantity: 1 }, { itemId: "bronze_ring", quantity: 1 });
    const offer = [{ itemId: "bronze_ring" as const, quantity: 1 }];
    const first = evaluateTrade(state, "smith", { offer, request: [{ itemId: "iron_helmet", quantity: 1 }] });
    if (!first.ok) throw new Error(first.reason);
    expect(first.state.player.xp).toBe(10);
    expect(itemCount(first.state.player.inventory, "iron_helmet")).toBe(1);
    const saved = parseCampaign(serializeCampaign(first.state))!;
    expect(sellerStock(saved, "smith").iron_helmet).toBeUndefined();
    const second = evaluateTrade(saved, "smith", { offer, request: [{ itemId: "round_shield", quantity: 1 }] });
    if (!second.ok) throw new Error(second.reason);
    expect(second.state.player.xp).toBe(10);
  });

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

  it("Kalevalan seppä myy kilven markkinahintaan ja vanha varasto saa kilvet kerran", () => {
    const state = createCampaign();
    state.player.inventory.stacks.push({ itemId: "broken_bronze_ring_half", quantity: 1 }, { itemId: "broken_bronze_ring_quarter", quantity: 1 });
    const half = { itemId: "broken_bronze_ring_half", quantity: 1 } as const;
    const request = [{ itemId: "round_shield", quantity: 1 }] as const;
    expect(evaluateTrade(state, "forge", { offer: [half], request })).toEqual({ ok: false, reason: "too-small" });
    const offer = [half, { itemId: "broken_bronze_ring_quarter", quantity: 1 }] as const;
    for (const seller of ["forge", "smith"] as const) {
      expect(evaluateTrade(state, seller, { offer, request })).toMatchObject({ ok: true, overpay: false });
    }
    const result = evaluateTrade(state, "forge", { offer, request });
    if (!result.ok) throw new Error(result.reason);
    expect(itemCount(result.state.player.inventory, "round_shield")).toBe(1);
    expect(sellerStock(parseCampaign(serializeCampaign(result.state))!, "forge")).toEqual({ round_shield: 1, arrow: 15 });

    const saved = (catalogue: number) => parseCampaign({ ...state, marketStock: { forge: { catalogue, cycle: 0, items: { arrow: 5 } } } })!;
    expect(sellerStock(saved(4), "forge")).toEqual({ round_shield: 2, arrow: 5 });
    expect(sellerStock(saved(5), "forge")).toEqual({ arrow: 5 });
  });

  it("values salvage at the smith and still lets the player sell a spare equipped weapon type", () => {
    const state = createCampaign();
    state.player.inventory.stacks.push(
      { itemId: "sword", quantity: 1 }, { itemId: "broken_sword", quantity: 1 },
      { itemId: "broken_bronze_ring_quarter", quantity: 1 },
    );
    const offered = [{ itemId: "broken_sword", quantity: 1 }, { itemId: "broken_bronze_ring_quarter", quantity: 1 }] as const;
    const request = [{ itemId: "arrow", quantity: 15 }] as const;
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

describe("rantamarkkinoiden tuontitavarat", () => {
  const mail = { itemId: "ring_mail", quantity: 1 } as const;
  const ring = { itemId: "bronze_ring", quantity: 1 } as const;
  const half = { itemId: "broken_bronze_ring_half", quantity: 1 } as const;
  const twoRings = [{ ...ring, quantity: 2 }];

  it("ei hyväksy kahden renkaan hintaa palasina eikä anna paidan hinnasta vaihtorahaa", () => {
    const state = createCampaign();
    state.player.inventory.backpack = "birch_bark_pack";
    const meat = { itemId: "moose_meat", quantity: 10 } as const;
    state.player.inventory.stacks.push(ring, ring, half, half, meat, meat);
    state.marketStock = { smith: { cycle: 0, items: { ring_mail: 1, broken_bronze_ring_half: 1 } } };
    for (const mode of ["direct", "proposal"] as const) {
      for (const offer of [[{ ...meat, quantity: 20 }], [ring, meat], [ring, { ...half, quantity: 2 }]]) {
        expect(evaluateTrade(state, "smith", { offer, request: [mail] }, mode))
          .toEqual({ ok: false, reason: "mail-payment" });
      }
      expect(evaluateTrade(state, "smith", { offer: [...twoRings, meat], request: [mail, half] }, mode))
        .toEqual({ ok: false, reason: "mail-payment" });
    }
    const result = evaluateTrade(state, "smith", { offer: twoRings, request: [mail] });
    if (!result.ok) throw new Error(result.reason);
    const saved = parseCampaign(serializeCampaign(result.state))!;
    expect(itemCount(saved.player.inventory, "ring_mail")).toBe(1);
    expect(itemCount(saved.player.inventory, "bronze_ring")).toBe(0);
    expect(sellerStock(saved, "smith").ring_mail).toBeUndefined();
  });

  it("hyväksyy yhdeksän neljännestä eri kokoisina ja varaa koko summan paidalle", () => {
    const quarter = { itemId: "broken_bronze_ring_quarter", quantity: 1 } as const;
    for (const offer of [[{ ...quarter, quantity: 9 }], [{ ...half, quantity: 4 }, quarter], [ring, { ...half, quantity: 2 }, quarter]]) {
      const state = createCampaign();
      state.player.inventory.backpack = "birch_bark_pack";
      state.player.inventory.stacks.push(...offer);
      const result = evaluateTrade(state, "smith", { offer, request: [mail] });
      if (!result.ok) throw new Error(result.reason);
      expect(result).toMatchObject({ mailFromPieces: true, overpay: false, changeShortfall: false });
      expect(itemCount(result.state.player.inventory, "ring_mail")).toBe(1);
      for (const { itemId } of offer) expect(itemCount(result.state.player.inventory, itemId)).toBe(0);
      expect(evaluateTrade(state, "smith", { offer, request: [mail, quarter] }, "proposal"))
        .toMatchObject({ ok: false, reason: "mail-payment" });
      expect(evaluateTrade(state, "smith", { offer, request: [mail, { itemId: "arrow", quantity: 5 }] }, "proposal"))
        .toMatchObject({ ok: false, reason: "banned" });
    }
  });

  it.each(["leather_gloves", "leather_gloves_black"] as const)("kumpikin vierasmaalainen ottaa hansikkaat %s", (itemId) => {
    const state = createCampaign();
    const offer = [{ itemId, quantity: 1 }, half];
    state.player.inventory.stacks.push(...offer);
    for (const seller of ["smith", "trader"] as const) {
      expect(offerableItems(state, seller)).toContainEqual(offer[0]);
      const request = [{ itemId: seller === "smith" ? "iron_helmet" : "salt_pouch", quantity: 1 }] as const;
      const result = evaluateTrade(state, seller, { offer, request });
      if (!result.ok) throw new Error(result.reason);
      expect(itemCount(result.state.player.inventory, itemId)).toBe(0);
    }
    expect(offerableItems(state, "forge")).not.toContainEqual(offer[0]);
  });

  it("täydentää vanhan valikoiman vain kerran eikä palauta myytyjä tavaroita", () => {
    const state = createCampaign();
    const saved = parseCampaign({ ...state, marketStock: {
      smith: { cycle: 0, items: { spear: 2, arrow: 5 } }, maid: { cycle: 0, items: {} },
    } })!;
    expect(sellerStock(saved, "smith")).toEqual({ ring_mail: 1, iron_greaves: 1, arrow: 5 });
    expect(sellerStock(saved, "maid")).toEqual({ leather_gloves: 1, leather_gloves_black: 1, large_birch_bark_pack: 1 });
    saved.player.inventory.stacks.push(ring);
    expect(evaluateTrade(saved, "smith", { offer: [ring], request: [{ itemId: "spear", quantity: 1 }] }))
      .toEqual({ ok: false, reason: "sold-out" });
    const result = evaluateTrade(saved, "smith", { offer: [ring], request: [{ itemId: "iron_greaves", quantity: 1 }] });
    if (!result.ok) throw new Error(result.reason);
    expect(sellerStock(parseCampaign(serializeCampaign(result.state))!, "smith")).toEqual({ ring_mail: 1, arrow: 5 });
  });

  it("kauppias vaihtaa suolaa ja nuori nainen hanskoja, ostokset säilyvät", () => {
    const state = createCampaign();
    const hide = { itemId: "moose_hide", quantity: 1 } as const;
    state.player.inventory.stacks.push(half, hide);
    const salt = { itemId: "salt_pouch", quantity: 1 } as const;
    const result = evaluateTrade(state, "trader", { offer: [half], request: [salt] });
    if (!result.ok) throw new Error(result.reason);
    const gloves = evaluateTrade(result.state, "maid", {
      offer: [hide, { itemId: "barley_flatbread", quantity: 2 }], request: [{ itemId: "leather_gloves", quantity: 1 }],
    });
    if (!gloves.ok) throw new Error(gloves.reason);
    const saved = parseCampaign(serializeCampaign(gloves.state))!;
    expect(sellerStock(saved, "trader").salt_pouch).toBe(1);
    expect(sellerStock(saved, "maid").leather_gloves).toBeUndefined();
    expect(itemCount(saved.player.inventory, "leather_gloves")).toBe(1);
    expect(itemCount(saved.player.inventory, "salt_pouch")).toBe(1);
    expect(evaluateTrade(saved, "housewife", { offer: [salt], request: [{ itemId: "dried_fish", quantity: 6 }] }).ok).toBe(true);
  });

  it("nuori nainen myy myös mustat hansikkaat, jotka voi pukea ja jotka suojaavat kuten ruskeat", () => {
    const state = createCampaign();
    expect(sellerStock(state, "maid")).toMatchObject({ leather_gloves: 1, leather_gloves_black: 1 });
    state.player.inventory.stacks.push(half);
    const black = { itemId: "leather_gloves_black", quantity: 1 } as const;
    const bought = evaluateTrade(state, "maid", { offer: [half], request: [black] });
    if (!bought.ok) throw new Error(bought.reason);
    const saved = parseCampaign(serializeCampaign(bought.state))!;
    expect(sellerStock(saved, "maid").leather_gloves_black).toBeUndefined();
    expect(sellerStock(saved, "maid").leather_gloves).toBe(1);
    const worn = tryEquipItem(saved, "leather_gloves_black");
    expect(worn.status).toBe("equipped");
    const restored = parseCampaign(serializeCampaign(worn.state))!;
    expect(restored.player.equipment.hands).toBe("leather_gloves_black");
    expect(gloveColour(restored.player.equipment)).toBe("black");
    expect(campaignArmour(restored.player.equipment).gloves).toBe(true);
    expect(gloveColour({ hands: "leather_gloves" })).toBe("brown");
    expect(gloveColour({ hands: null })).toBeUndefined();
  });

  it("vanha valikoima 3 saa mustat hansikkaat kerran, ei uudelleen myynnin jälkeen", () => {
    const state = createCampaign();
    const old = parseCampaign({ ...state, marketStock: { maid: { catalogue: 3, cycle: 0, items: { leather_gloves: 1 } } } })!;
    expect(sellerStock(old, "maid")).toEqual({ leather_gloves: 1, leather_gloves_black: 1 });
    const sold = parseCampaign({ ...state, marketStock: { maid: { catalogue: 4, cycle: 0, items: { leather_gloves: 1 } } } })!;
    expect(sellerStock(sold, "maid")).toEqual({ leather_gloves: 1 });
  });
});

describe("rantakojun kontit", () => {
  const small = { itemId: "birch_bark_pack", quantity: 1 } as const;
  const large = { itemId: "large_birch_bark_pack", quantity: 1 } as const;
  const meat = { itemId: "boar_meat", quantity: 4 } as const;

  it("myy ison kahden pienen hinnalla, muttei kahta konttia samaan reppupaikkaan", () => {
    const state = createCampaign();
    state.player.inventory.stacks.push(meat, meat);
    for (const [pack, price] of [[small, 2], [large, 4]] as const) {
      const request = [pack];
      expect(evaluateTrade(state, "maid", { offer: [{ ...meat, quantity: price - 1 }], request }))
        .toMatchObject({ ok: false, reason: "too-small" });
      expect(evaluateTrade(state, "maid", { offer: [{ ...meat, quantity: price }], request }))
        .toMatchObject({ ok: true, overpay: false, state: { player: { inventory: { backpack: pack.itemId } } } });
    }
    expect(evaluateTrade(state, "maid", { offer: [{ ...meat, quantity: 6 }], request: [small, large] }))
      .toEqual({ ok: false, reason: "pack-owned" });
  });

  it("vaihtaa täyden pienen kontin isoon, säilyttää tavarat eikä täydennä kojua uudelleen", () => {
    const state = createCampaign();
    state.player.inventory = {
      backpack: small.itemId,
      stacks: [...Array.from({ length: 11 }, () => ({ itemId: "sword" as const, quantity: 1 })), { ...meat, quantity: 5 }],
    };
    const old = parseCampaign({ ...state, marketStock: { maid: { catalogue: 2, cycle: 0, items: {} } } })!;
    expect(sellerStock(old, "maid")).toEqual({ large_birch_bark_pack: 1, leather_gloves_black: 1 });
    const trade = evaluateTrade(old, "maid", { offer: [meat], request: [large] });
    if (!trade.ok) throw new Error(trade.reason);
    const restored = parseCampaign(serializeCampaign(trade.state))!;
    expect(restored.player.inventory.backpack).toBe(large.itemId);
    expect(restored.player.inventory.stacks).toHaveLength(12);
    expect(itemCount(restored.player.inventory, "boar_meat")).toBe(1);
    expect(sellerStock(restored, "maid")).toEqual({ leather_gloves_black: 1 });
    expect(old.player.inventory.backpack).toBe(small.itemId);
    expect(itemCount(old.player.inventory, "boar_meat")).toBe(5);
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
    state.marketStock = { smith: { cycle: 0, items: { round_shield: 1, broken_bronze_ring_quarter: 2 } } };
    const result = evaluateTrade(state, "smith", {
      offer: [{ itemId: "broken_sword", quantity: 1 }, { itemId: "broken_bronze_ring_half", quantity: 1 }],
      request: [{ itemId: "round_shield", quantity: 1 }, { itemId: "broken_bronze_ring_quarter", quantity: 2 }],
    }, "proposal");
    if (result.ok || !result.state) throw new Error("expected saved ban");
    expect(result.reason).toBe("banned");
    const banned = parseCampaign(serializeCampaign(result.state))!;
    expect(evaluateTrade(banned, "smith", shield)).toEqual({ ok: false, reason: "banned" });
    expect(sellerBargaining(banned, "housewife").banned).toBe(false);
    banned.world.worldMinutes = marketAt(banned.world.worldSeed, 0).closeDay * WORLD_MINUTES_PER_DAY;
    expect(sellerBargaining(banned, "smith")).toMatchObject({ round: 1, banned: false, attempts: 0 });
    expect(sellerStock(banned, "smith").round_shield).toBe(2); // uusi markkina, uudet tavarat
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

  it("adds five percentage points for the traveller's meat gift on purchases", () => {
    const state = customer(8);
    expect(evaluateTrade(state, "smith", arrows, "proposal")).toMatchObject({ ok: false, reason: "haggle-refused" });
    state.engine.flags["merchant.meatGift"] = true;
    expect(haggleAcceptanceChance(state, () => 0)).toBeCloseTo(0.55);
    expect(haggleAcceptanceChance(state, () => 1)).toBeCloseTo(0.55);
    expect(haggleAcceptanceChance(state, () => 0, false)).toBe(0.5);
    const loaded = parseCampaign(serializeCampaign(state))!;
    expect(evaluateTrade(loaded, "smith", arrows, "proposal").ok).toBe(true);

    loaded.player.inventory.stacks.push({ itemId: "dried_fish", quantity: 4 });
    loaded.marketStock = { smith: { cycle: 0, items: { broken_bronze_ring_quarter: 1 } } };
    expect(evaluateTrade(loaded, "smith", {
      offer: [{ itemId: "dried_fish", quantity: 4 }],
      request: [{ itemId: "broken_bronze_ring_quarter", quantity: 1 }],
    }, "proposal")).toMatchObject({ ok: false, reason: "haggle-refused" });
  });

  it("adds five percentage points to all haggling for helping travellers without reward", () => {
    const state = customer(8);
    expect(evaluateTrade(state, "smith", arrows, "proposal")).toMatchObject({ ok: false, reason: "haggle-refused" });
    state.engine.flags["travellers.goodwill"] = true;
    expect(haggleAcceptanceChance(state, () => 0)).toBeCloseTo(0.55);
    expect(haggleAcceptanceChance(state, () => 0, false)).toBeCloseTo(0.55);
    expect(evaluateTrade(state, "smith", arrows, "proposal").ok).toBe(true);
    state.engine.flags["merchant.meatGift"] = true;
    expect(haggleAcceptanceChance(state, () => 0)).toBeCloseTo(0.6);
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

describe("travelling merchant", () => {
  const siteId = "merchant-5-n-esker";
  const merchant = createMerchantTrade(siteId);

  function customer() {
    const state = createCampaign();
    state.player.inventory.stacks.push(
      { itemId: "broken_bronze_ring_quarter", quantity: 1 },
      { itemId: "broken_bronze_ring_half", quantity: 1 },
      { itemId: "bronze_ring", quantity: 1 },
    );
    state.marketStock = { traveller: { siteId, items: { birch_bark_pack: 1, arrow: 15, barley_flatbread: 6 } } };
    return state;
  }

  it("rolls its four goods independently, including full and empty packs", () => {
    const roll = (...values: number[]) => () => values.shift()!;
    expect(rollMerchantStock(roll(0.33, 0.66, 0.33, 0.20))).toEqual({});
    expect(rollMerchantStock(roll(0.32, 0.65, 0.32, 0.99, 0.199))).toEqual({ birch_bark_pack: 1, arrow: 15, barley_flatbread: 6, iron_helmet: 1 });
    expect(rollMerchantStock(roll(0.99, 0.65, 0.99, 0, 0.9))).toEqual({ arrow: 5 });
    expect(rollMerchantStock(roll(0.99, 0.66, 0.32, 0.9))).toEqual({ barley_flatbread: 6 });
  });

  it("saves the helmet and sells it once for 85 instead of 75", () => {
    const state = customer();
    state.marketStock!.traveller!.items.iron_helmet = 1;
    const saved = parseCampaign(serializeCampaign(state))!;
    const request = [{ itemId: "iron_helmet", quantity: 1 }] as const;
    expect(merchant.goods(saved)).toContainEqual(request[0]);
    const half = { itemId: "broken_bronze_ring_half", quantity: 1 } as const;
    const tusk = { itemId: "boar_tusk", quantity: 1 } as const;
    saved.player.inventory.stacks.push(tusk);
    expect(evaluateTrade(saved, merchant, { offer: [half, { itemId: "broken_bronze_ring_quarter", quantity: 1 }], request }))
      .toMatchObject({ ok: false, reason: "too-small" });
    const result = evaluateTrade(saved, merchant, { offer: [half, tusk], request });
    if (!result.ok) throw new Error(result.reason);
    expect(result.overpay).toBe(false);
    expect(merchant.stock(parseCampaign(serializeCampaign(result.state))!).iron_helmet).toBeUndefined();
  });

  it.each([
    "bronze_ring", "bronze_spiral_clasp", "broken_bronze_ring_half", "broken_bronze_ring_quarter",
    "moose_hide", "boar_tusk", "large_boar_tusk",
  ] as const)("lists and accepts %s for the travelling merchant", (itemId) => {
    const state = customer();
    const payment = { itemId, quantity: 1 };
    state.player.inventory.stacks = [payment];
    expect(offerableItems(state)).toEqual([payment]);
    const trade = evaluateTrade(state, merchant, {
      offer: [payment], request: [{ itemId: "birch_bark_pack", quantity: 1 }],
    });
    if (!trade.ok) throw new Error(trade.reason);
    expect(itemCount(trade.state.player.inventory, itemId)).toBe(0);
    expect(trade.state.player.inventory.backpack).toBe("birch_bark_pack");
  });

  it("refuses food and underbids, and accepts a moose hide", () => {
    const state = customer();
    const request = [{ itemId: "arrow", quantity: 10 }] as const;
    expect(evaluateTrade(state, merchant, { offer: [{ itemId: "barley_flatbread", quantity: 1 }], request }))
      .toEqual({ ok: false, reason: "unwanted" });
    expect(evaluateTrade(state, merchant, { offer: [{ itemId: "broken_bronze_ring_quarter", quantity: 1 }], request }, "proposal"))
      .toEqual({ ok: false, reason: "too-small" });
    state.player.inventory.backpack = "birch_bark_pack";
    state.player.inventory.stacks.push({ itemId: "moose_hide", quantity: 1 });
    const trade = evaluateTrade(state, merchant, { offer: [{ itemId: "moose_hide", quantity: 1 }], request });
    if (!trade.ok) throw new Error(trade.reason);
    expect(trade.overpay).toBe(false);
    expect(itemCount(trade.state.player.inventory, "moose_hide")).toBe(0);
    expect(merchant.stock(trade.state)).toMatchObject({ arrow: 5 });
  });

  it("values a tusk below a hide and a large tusk above it", () => {
    const state = customer();
    state.player.inventory.backpack = "birch_bark_pack";
    state.player.inventory.stacks.push(
      { itemId: "boar_tusk", quantity: 1 }, { itemId: "large_boar_tusk", quantity: 1 },
    );
    const request = [{ itemId: "arrow", quantity: 10 }] as const;
    expect(evaluateTrade(state, merchant, { offer: [{ itemId: "boar_tusk", quantity: 1 }], request }))
      .toEqual({ ok: false, reason: "too-small" });
    const trade = evaluateTrade(state, merchant, { offer: [{ itemId: "large_boar_tusk", quantity: 1 }], request });
    if (!trade.ok) throw new Error(trade.reason);
    expect(trade.overpay).toBe(true);
    expect(itemCount(trade.state.player.inventory, "large_boar_tusk")).toBe(0);
  });

  it("only lets the player buy the pack once, keeping the exchange atomic and the stock through reloads", () => {
    const state = customer();
    const offer = [{ itemId: "broken_bronze_ring_quarter", quantity: 1 }, { itemId: "broken_bronze_ring_half", quantity: 1 }] as const;
    const request = [{ itemId: "birch_bark_pack", quantity: 1 }, { itemId: "arrow", quantity: 5 }, { itemId: "barley_flatbread", quantity: 6 }] as const;
    const trade = evaluateTrade(state, merchant, { offer, request });
    if (!trade.ok) throw new Error(trade.reason);
    expect(trade.overpay).toBe(false);
    expect(trade.state.player.inventory.backpack).toBe("birch_bark_pack");
    const loaded = parseCampaign(serializeCampaign(trade.state))!;
    expect(createMerchantTrade(siteId).stock(loaded)).toEqual({ arrow: 10 });
    const store = createCampaignStore(state, () => false);
    expect(store.update(() => trade.state).ok).toBe(false);
    expect(merchant.stock(store.get())).toEqual({ birch_bark_pack: 1, arrow: 15, barley_flatbread: 6 });

    state.player.inventory.backpack = "birch_bark_pack";
    expect(merchant.goods(state).map(({ itemId }) => itemId)).toEqual(["arrow", "barley_flatbread"]);
    expect(evaluateTrade(state, merchant, { offer, request })).toEqual({ ok: false, reason: "pack-owned" });
  });
});
