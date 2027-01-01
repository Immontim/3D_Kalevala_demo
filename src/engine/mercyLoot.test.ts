import { Vector3 } from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCampaign, discardInventoryStack, itemCount, tryAddItem, tryTakeSceneItem } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { lootItemDefinitions } from "../map/lootItems";
import type { Actor } from "./actor";
import { ambush } from "./ambush";
import { openAmbushLoot } from "./loot";
import { clearMercyLoot, grantPrisonerLoot, markCampGroup, mercyPickables, registerExecutionLoot } from "./mercyLoot";
import { raiderCamp } from "./raiderCamp";
import { g } from "./state";

vi.mock("../world", () => ({ ARENA: "yard" }));
vi.mock("./ambush", () => ({ ambush: {}, ambushState: { seed: 1, travel: "n" } }));
vi.mock("./raiderCamp", () => ({ raiderCamp: {} }));
vi.mock("./skirmish", () => ({ skirmish: {}, currentWave: () => 1 }));
vi.mock("./state", () => ({ g: {} }));
vi.mock("./loot", () => ({ openAmbushLoot: vi.fn() }));
vi.mock("./hud", () => ({ showMsg: vi.fn() }));
vi.mock("./store", () => ({ campaignStore: () => store }));

let store: ReturnType<typeof createCampaignStore>;
function prisoner(weapon: NonNullable<Actor["mercy"]>["weapon"], hp = 0) {
  return {
    name: "Vainolainen", pos: new Vector3(1, 0, 3), state: "idle",
    mercy: { weapon, captured: true },
    fighter: { look: { loadout: hp ? "sword_shield" : "sword" } },
    shield: hp ? { durability: 100 } : null, shieldHp: hp,
  } as Actor;
}

describe("vangin saalis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMercyLoot();
    store = createCampaignStore(createCampaign(), () => true);
    g.encounter = { start() {}, update() {}, onEnemyDown() {} };
  });

  it.each(["spear", "axe", "sword", "bow"] as const)("antaa juuri pois heitetyn aseen %s kerran", weapon => {
    const before = itemCount(store.get().player.inventory, weapon);
    grantPrisonerLoot(prisoner(weapon));
    clearMercyLoot();
    grantPrisonerLoot(prisoner(weapon));
    const inventory = store.get().player.inventory;
    expect(itemCount(inventory, weapon)).toBe(before + 1);
    expect(itemCount(inventory, "round_shield")).toBe(0);
    expect(openAmbushLoot).not.toHaveBeenCalled();
    if (weapon === "bow") {
      const index = inventory.stacks.findIndex(s => s.itemId === "bow");
      const one = discardInventoryStack(inventory, index)!;
      expect(itemCount(one, "bow")).toBe(1);
      expect(discardInventoryStack(one, one.stacks.findIndex(s => s.itemId === "bow"))).toBeNull();
    }
  });

  it("säilyttää kuluman ja erottaa pääleirin ryhmät toisistaan", () => {
    for (const group of ["gate", "hard"] as const) {
      const a = prisoner("axe", 37);
      markCampGroup(a, group);
      grantPrisonerLoot(a);
      expect(store.get().player.inventory.stacks).toContainEqual({ itemId: "round_shield", quantity: 1, condition: 0.37 });
    }
    expect(itemCount(store.get().player.inventory, "axe")).toBe(2);
  });

  it("viimeiseen paikkaan mahtuu miekka, kilven saa vielä maasta ilman uutta miekkaa", () => {
    const state = createCampaign();
    state.player.inventory = tryAddItem(state.player.inventory, "spear", 2)!;
    store = createCampaignStore(state, () => true);
    const actor = prisoner("sword", 42);
    grantPrisonerLoot(actor);
    expect(itemCount(store.get().player.inventory, "sword")).toBe(1);
    actor.pos.x = 100;
    const [pick] = mercyPickables();
    expect(pick.x).toBe(1);
    expect(pick.take()).toBe(true);
    expect(openAmbushLoot).toHaveBeenCalledTimes(2);
    const [offer] = vi.mocked(openAmbushLoot).mock.calls[1];
    const [sword, shield] = lootItemDefinitions(offer.corpseKey, offer.loot);
    expect(tryTakeSceneItem(store.get(), sword).status).toBe("already-taken");
    expect(tryTakeSceneItem(store.get(), shield).status).toBe("inventory-full");
    store.update(s => ({ ...s, player: { ...s.player, inventory: discardInventoryStack(s.player.inventory, 0)! } }));
    store.update(s => tryTakeSceneItem(s, shield).state);
    offer.resolve();
    expect(mercyPickables()).toEqual([]);
    expect(store.get().player.inventory.stacks).toContainEqual({ itemId: "round_shield", quantity: 1, condition: 0.42 });
  });

  it("tallennuksen epäonnistuminen jättää koko saaliin saataville", () => {
    store = createCampaignStore(createCampaign(), () => false);
    grantPrisonerLoot(prisoner("sword", 20));
    expect(itemCount(store.get().player.inventory, "sword")).toBe(0);
    expect(mercyPickables()).toHaveLength(1);
    expect(vi.mocked(openAmbushLoot).mock.calls[0][0].loot).toHaveLength(2);
  });

  it("teloitus avaa vain ruumiin, väijytyksessä ja vihjeleirissä käytetään omaa saalista", () => {
    const a = prisoner("sword");
    a.mercy!.captured = false;
    a.state = "dead";
    grantPrisonerLoot(a);
    expect(itemCount(store.get().player.inventory, "sword")).toBe(0);
    registerExecutionLoot(a);
    expect(mercyPickables()).toHaveLength(1);
    expect(openAmbushLoot).not.toHaveBeenCalled();
    clearMercyLoot();
    for (const scene of [ambush, raiderCamp]) {
      g.encounter = scene;
      registerExecutionLoot(a);
      expect(mercyPickables()).toEqual([]);
    }
  });
});
