import { describe, expect, it } from "vitest";
import { SHIELD_RECOVERY, recoveredShieldHp, shieldWearStage } from "./combat";
import {
  createCampaign, itemCondition, offHandCondition, parseCampaign, serializeCampaign, tryAddItem, tryEquipItem,
  tryUnequipItem, withOffHandCondition, type CampaignState,
} from "./map/campaign";
import { evaluateTrade, offerableItems } from "./marketTrade";

function withSpareShields(...conditions: number[]): CampaignState {
  const state = createCampaign();
  for (const condition of conditions) state.player.inventory = tryAddItem(state.player.inventory, "round_shield", 1, condition)!;
  return state;
}

describe("kilven pysyvä kuluminen", () => {
  it("palauttaa hengähdyksessä 80 % kärsitystä vahingosta, loput jää pysyväksi", () => {
    expect(SHIELD_RECOVERY).toBe(0.8);
    expect(recoveredShieldHp(5, 10)).toBeCloseTo(9);
    expect(recoveredShieldHp(9, 9)).toBe(9);
    // Kaksi taistelua: kumpikin palautus lasketaan edellisen palautuksen jälkeisestä kestosta.
    expect(recoveredShieldHp(recoveredShieldHp(5, 10) - 4, recoveredShieldHp(5, 10))).toBeCloseTo(8.2);
  });

  it("näyttää viisi kulumisvaihetta, iso lovi samasta rajasta kuin kauppakelvottomuus", () => {
    expect([1, 0.86, 0.85, 0.7, 0.51, 0.5, 0.49, 0.25, 0.24, 0.01].map(shieldWearStage))
      .toEqual([0, 0, 0, 1, 2, 2, 3, 3, 4, 4]);
  });

  it("kirjaa käytössä olevan kilven kunnon ja poistaa hajonneen kilven kädestä", () => {
    const state = createCampaign();
    expect(offHandCondition(state)).toBe(1);
    const worn = withOffHandCondition(state, 0.62);
    expect(offHandCondition(worn)).toBe(0.62);
    expect(withOffHandCondition(worn, 0.62)).toBe(worn);
    const repaired = withOffHandCondition(worn, 1);
    expect(repaired.player.offHandCondition).toBeUndefined();
    const broken = withOffHandCondition(worn, 0);
    expect(broken.player.equipment.offHand).toBeNull();
    expect(broken.player.offHandCondition).toBeUndefined();
    expect(broken.player.inventory.stacks.some((stack) => stack.itemId === "round_shield")).toBe(false);
  });

  it("kantaa useita kilpiä omissa ruuduissaan omine kuntoineen", () => {
    const state = withSpareShields(0.4, 1, 0.75);
    const shields = state.player.inventory.stacks.filter((stack) => stack.itemId === "round_shield");
    expect(shields.map((stack) => [stack.quantity, itemCondition(stack)])).toEqual([[1, 0.4], [1, 1], [1, 0.75]]);
    expect(shields[1]).not.toHaveProperty("condition");
  });

  it("ottaa käteen juuri valitun kilven ja vie vanhan kunnon mukanaan tavaroihin", () => {
    const state = withOffHandCondition(withSpareShields(0.4, 0.9), 0.55);
    const index = state.player.inventory.stacks.findIndex((stack) => stack.itemId === "round_shield" && stack.condition === 0.4);
    const result = tryEquipItem(state, "round_shield", index);
    expect(result.status).toBe("equipped");
    expect(offHandCondition(result.state)).toBe(0.4);
    const spare = result.state.player.inventory.stacks.filter((stack) => stack.itemId === "round_shield").map(itemCondition);
    expect(spare.sort()).toEqual([0.55, 0.9]);
    // Ilman ruutua otetaan parhaassa kunnossa oleva.
    expect(offHandCondition(tryEquipItem(state, "round_shield").state)).toBe(0.9);
    const unequipped = tryUnequipItem(result.state, "offHand");
    expect(unequipped.state.player.offHandCondition).toBeUndefined();
    expect(unequipped.state.player.inventory.stacks.filter((stack) => stack.itemId === "round_shield").map(itemCondition).sort())
      .toEqual([0.4, 0.55, 0.9]);
  });

  it("säilyttää kunnot tallennuksessa ja hylkää kelvottoman kunnon sallivasti", () => {
    const state = withOffHandCondition(withSpareShields(0.3), 0.7);
    const restored = parseCampaign(serializeCampaign(state))!;
    expect(offHandCondition(restored)).toBe(0.7);
    expect(restored.player.inventory.stacks.find((stack) => stack.itemId === "round_shield")?.condition).toBe(0.3);
    const raw = JSON.parse(serializeCampaign(state));
    raw.player.offHandCondition = "rikki";
    raw.player.inventory.stacks.find((stack: { itemId: string }) => stack.itemId === "round_shield").condition = -2;
    raw.player.inventory.stacks.find((stack: { itemId: string }) => stack.itemId === "bow").condition = 0.5;
    const lenient = parseCampaign(raw)!;
    expect(offHandCondition(lenient)).toBe(1);
    expect(lenient.player.inventory.stacks.find((stack) => stack.itemId === "round_shield")).not.toHaveProperty("condition");
    expect(lenient.player.inventory.stacks.find((stack) => stack.itemId === "bow")).not.toHaveProperty("condition");
  });
});

describe("kuluneen kilven vaihtoarvo", () => {
  it("ei tarjoa alle puolikuntoista kilpeä kauppaan", () => {
    const state = withSpareShields(0.49, 0.5);
    expect(offerableItems(state).find((item) => item.itemId === "round_shield")?.quantity).toBe(1);
    expect(offerableItems(withSpareShields(0.2)).some((item) => item.itemId === "round_shield")).toBe(false);
    const offer = { offer: [{ itemId: "round_shield" as const, quantity: 2 }], request: [{ itemId: "arrow" as const, quantity: 5 }] };
    expect(evaluateTrade(state, "forge", offer)).toEqual({ ok: false, reason: "unwanted" });
  });

  it("myy kuluneimman kauppakelpoisen ensin ja hinnoittelee sen kunnon mukaan", () => {
    const state = withSpareShields(0.3, 1, 0.6);
    state.marketStock = { smith: { cycle: 0, items: { spear: 1 } } };
    // Seppä maksaa ehjästä 45, keihäs maksaa 55: 60 % kilpi (27) ei riitä, ehjä ja 60 % yhdessä riittävät.
    const one = evaluateTrade(state, "smith", { offer: [{ itemId: "round_shield", quantity: 1 }], request: [{ itemId: "spear", quantity: 1 }] });
    expect(one).toMatchObject({ ok: false, reason: "too-small" });
    const two = evaluateTrade(state, "smith", { offer: [{ itemId: "round_shield", quantity: 2 }], request: [{ itemId: "spear", quantity: 1 }] });
    if (!two.ok) throw new Error(two.reason);
    expect(two.overpay).toBe(true);
    expect(two.state.player.inventory.stacks.filter((stack) => stack.itemId === "round_shield").map(itemCondition)).toEqual([0.3]);
  });

  it("antaa vanhan kilven osamaksuksi uudesta", () => {
    const state = withSpareShields(0.8);
    state.player.inventory.stacks.push({ itemId: "broken_bronze_ring_half", quantity: 1 });
    state.marketStock = { smith: { cycle: 0, items: { round_shield: 1 } } };
    const result = evaluateTrade(state, "smith", {
      offer: [{ itemId: "round_shield", quantity: 1 }, { itemId: "broken_bronze_ring_half", quantity: 1 }],
      request: [{ itemId: "round_shield", quantity: 1 }],
    });
    if (!result.ok) throw new Error(result.reason);
    const shields = result.state.player.inventory.stacks.filter((stack) => stack.itemId === "round_shield");
    expect(shields.map(itemCondition)).toEqual([1]);
  });
});
