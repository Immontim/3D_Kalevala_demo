import { Vector3 } from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCampaign, discardInventoryStack, itemCount, tryAddItem, tryTakeSceneItem } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { lootItemDefinitions } from "../map/lootItems";
import type { Actor } from "./actor";
import { ambush } from "./ambush";
import { pressedFoliage } from "./foliageFade";
import { openAmbushLoot } from "./loot";
import { clearMercyLoot, grantPrisonerLoot, markCampGroup, mercyPickables, registerExecutionLoot, updateGearCover } from "./mercyLoot";
import { raiderCamp } from "./raiderCamp";
import { g } from "./state";

vi.mock("../world", () => ({ ARENA: "yard" }));
vi.mock("./ambush", () => ({ ambush: {}, prisonerStolenGear: () => store.get().stolenGear?.[0], ambushState: { seed: 1, travel: "n" } }));
vi.mock("./raiderCamp", () => ({ raiderCamp: {} }));
vi.mock("./skirmish", () => ({ skirmish: {}, currentWave: () => 1 }));
vi.mock("./state", () => ({ g: {} }));
vi.mock("./loot", () => ({ openAmbushLoot: vi.fn() }));
vi.mock("./hud", () => ({ showMsg: vi.fn() }));
vi.mock("./store", () => ({ campaignStore: () => store }));

let store: ReturnType<typeof createCampaignStore>;
function thrown(isShield: boolean, x: number) {
  return { isShield, keep: false, group: { position: new Vector3(x, 0.03, 4) }, collect: vi.fn() };
}
function prisoner(weapon: NonNullable<Actor["mercy"]>["weapon"], hp = 0) {
  return {
    name: "Vainolainen", pos: new Vector3(1, 0, 3), state: "idle",
    mercy: { weapon, captured: true },
    fighter: {
      look: { loadout: hp ? "sword_shield" : "sword" },
      thrownGear: [thrown(false, 2), ...(hp ? [thrown(true, 0)] : [])],
    },
    shield: hp ? { durability: 100 } : null, shieldHp: hp,
  } as unknown as Actor;
}

describe("vangin saalis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMercyLoot();
    store = createCampaignStore(createCampaign(), () => true);
    g.encounter = { start() {}, update() {}, onEnemyDown() {} };
  });

  it.each(["spear", "axe", "sword", "leaf_spear"] as const)("heitetty ase %s odottaa maassa ja nousee reppuun kerran", weapon => {
    const before = itemCount(store.get().player.inventory, weapon);
    const actor = prisoner(weapon);
    const [prop] = actor.fighter.thrownGear;
    grantPrisonerLoot(actor);
    expect(itemCount(store.get().player.inventory, weapon)).toBe(before);
    expect(prop.keep).toBe(true);
    actor.pos.x = 100;
    const [pick, ...rest] = mercyPickables();
    expect(rest).toEqual([]);
    expect(pick.id).toMatch(/^mercy:/);
    expect([pick.x, pick.z]).toEqual([2, 4]);
    expect(pick.take()).toBe(true);
    expect(itemCount(store.get().player.inventory, weapon)).toBe(before + 1);
    expect(mercyPickables()).toEqual([]);
    expect(prop.collect).toHaveBeenCalledOnce();
    expect(openAmbushLoot).not.toHaveBeenCalled();
    grantPrisonerLoot(prisoner(weapon));
    expect(mercyPickables()).toEqual([]);
  });

  it.each(["bow", "sword"] as const)("jousimiehen viisi nuolta säilyvät myös aseen vaihduttua (%s)", weapon => {
    const actor = prisoner(weapon);
    Object.assign(actor, { ai: { bow: { active: weapon === "bow" } } });
    const state = createCampaign();
    state.player.inventory.stacks = [];
    store = createCampaignStore(state, () => true);
    grantPrisonerLoot(actor);
    const [main, arrows] = mercyPickables();
    expect(arrows.take()).toBe(true);
    expect(itemCount(store.get().player.inventory, "arrow")).toBe(5);
    expect(mercyPickables()).toEqual([main]);
    expect(actor.fighter.thrownGear[0].collect).not.toHaveBeenCalled();
    main.take();
    expect(itemCount(store.get().player.inventory, weapon)).toBe(1);
    expect(mercyPickables()).toEqual([]);
  });

  it("samanniminen tavallinen saalis ei kuittaa sankarin omaa asetta", () => {
    g.encounter = ambush;
    const state = createCampaign();
    state.player.inventory.stacks = [];
    state.stolenGear = [{ itemId: "sword", quantity: 1 }];
    store = createCampaignStore(state, () => true);
    grantPrisonerLoot(prisoner("sword"));
    const [normal, own] = mercyPickables();
    normal.take();
    expect(store.get().stolenGear).toHaveLength(1);
    own.take();
    expect(store.get().stolenGear).toBeUndefined();
    expect(itemCount(store.get().player.inventory, "sword")).toBe(2);
  });

  it("ase ja kilpi poimitaan erikseen, kuluma säilyy ja pääleirin ryhmät ovat erillisiä", () => {
    const state = createCampaign();
    state.player.inventory.stacks = [];
    store = createCampaignStore(state, () => true);
    for (const group of ["gate", "hard"] as const) {
      const a = prisoner("axe", 37);
      markCampGroup(a, group);
      grantPrisonerLoot(a);
      const [axe, shield] = mercyPickables();
      expect(shield.x).toBe(0);
      axe.take();
      expect(mercyPickables().map(p => p.id)).toEqual([shield.id]);
      shield.take();
      expect(store.get().player.inventory.stacks).toContainEqual({ itemId: "round_shield", quantity: 1, condition: 0.37 });
      expect(mercyPickables()).toEqual([]);
    }
    expect(itemCount(store.get().player.inventory, "axe")).toBe(2);
  });

  it("täysi reppu avaa ikkunan, ja siitä otettu esine häviää maasta", () => {
    const state = createCampaign();
    state.player.inventory = tryAddItem(state.player.inventory, "spear", 2)!;
    store = createCampaignStore(state, () => true);
    const actor = prisoner("sword", 42);
    grantPrisonerLoot(actor);
    const [sword, shield] = mercyPickables();
    sword.take();
    expect(openAmbushLoot).not.toHaveBeenCalled();
    shield.take();
    expect(openAmbushLoot).toHaveBeenCalledOnce();
    expect(mercyPickables()).toHaveLength(1);
    const [offer] = vi.mocked(openAmbushLoot).mock.calls[0];
    const [swordItem, shieldItem] = lootItemDefinitions(offer.corpseKey, offer.loot);
    expect(tryTakeSceneItem(store.get(), swordItem).status).toBe("already-taken");
    expect(tryTakeSceneItem(store.get(), shieldItem).status).toBe("inventory-full");
    store.update(s => ({ ...s, player: { ...s.player, inventory: discardInventoryStack(s.player.inventory, 0)! } }));
    store.update(s => tryTakeSceneItem(s, shieldItem).state);
    expect(mercyPickables()).toEqual([]);
    expect(actor.fighter.thrownGear[1].collect).toHaveBeenCalledOnce();
    expect(store.get().player.inventory.stacks).toContainEqual({ itemId: "round_shield", quantity: 1, condition: 0.42 });
  });

  it("varvut painuvat esineen kohdalta ja nousevat poiminnan jälkeen", () => {
    grantPrisonerLoot(prisoner("sword", 20));
    updateGearCover(1);
    expect(pressedFoliage.map(p => p.w)).toEqual([1, 1, 0, 0]);
    expect(pressedFoliage[0].x).toBe(2);
    mercyPickables()[0].take();
    updateGearCover(1);
    expect(pressedFoliage.map(p => p.w)).toEqual([0, 1, 0, 0]);
    clearMercyLoot();
    expect(pressedFoliage.every(p => p.w === 0)).toBe(true);
  });

  it("tallennuksen epäonnistuminen jättää esineen maahan", () => {
    store = createCampaignStore(createCampaign(), () => false);
    const actor = prisoner("sword", 20);
    grantPrisonerLoot(actor);
    expect(mercyPickables()[0].take()).toBe(false);
    expect(itemCount(store.get().player.inventory, "sword")).toBe(0);
    expect(mercyPickables()).toHaveLength(2);
    expect(actor.fighter.thrownGear[0].collect).not.toHaveBeenCalled();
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
