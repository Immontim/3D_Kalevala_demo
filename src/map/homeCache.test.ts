import { describe, expect, it } from "vitest";
import { withFlag } from "../world/state";
import { ARROW_STACK, createCampaign, parseCampaign, serializeCampaign, type CampaignState, type ItemStack } from "./campaign";
import { HOME_CACHE_FIND, homeCacheStacks, storeInHomeCache, takeFromHomeCache } from "./homeCache";

const withStacks = (stacks: ItemStack[], homeCache?: ItemStack[]): CampaignState => {
  const state = createCampaign();
  return { ...state, ...(homeCache && { homeCache }), player: { ...state.player, inventory: { backpack: null, stacks } } };
};
const reload = (state: CampaignState) => parseCampaign(serializeCampaign(state))!;
const clasps = (n: number): ItemStack[] => Array.from({ length: n }, () => ({ itemId: "bronze_spiral_clasp", quantity: 1 }));

describe("kotitalon kätkö", () => {
  it("sisältää aluksi isän esineet, ja talletettu tavara säilyy tallennuksessa", () => {
    const start = withStacks([{ itemId: "salt_pouch", quantity: 3 }]);
    expect(homeCacheStacks(start)).toEqual(HOME_CACHE_FIND);
    const stored = reload(storeInHomeCache(start, 0)!);
    expect(stored.player.inventory.stacks).toEqual([]);
    expect(homeCacheStacks(stored)).toEqual([...HOME_CACHE_FIND, { itemId: "salt_pouch", quantity: 3 }]);
    const back = takeFromHomeCache(stored, 2)!;
    expect(back.player.inventory.stacks).toEqual([{ itemId: "salt_pouch", quantity: 3 }]);
    expect(homeCacheStacks(back)).toEqual(HOME_CACHE_FIND);
  });

  it("tyhjennetty kätkö pysyy tyhjänä, eivätkä isän esineet palaa", () => {
    const emptied = reload(takeFromHomeCache(takeFromHomeCache(withStacks([]), 0)!, 0)!);
    expect(homeCacheStacks(emptied)).toEqual([]);
    const old = withStacks([]);
    expect(homeCacheStacks({ ...old, engine: withFlag(old.engine, "home.cacheTaken", true) })).toEqual([]);
    const half = { ...old, world: { ...old.world, sceneItems: { ...old.world.sceneItems, takenInstanceIds: ["home:cache:loot:0"] } } };
    expect(homeCacheStacks(reload(half))).toEqual([HOME_CACHE_FIND[1]]);
  });

  it("täyteen kätköön tai täysiin tavaroihin ei mahdu uutta pinoa", () => {
    expect(storeInHomeCache(withStacks([{ itemId: "axe", quantity: 1 }], clasps(6)), 0)).toBeNull();
    expect(takeFromHomeCache(withStacks(clasps(6), [{ itemId: "axe", quantity: 1 }]), 0)).toBeNull();
  });

  it("vajaa pino täyttyy ja ylijäämä jää paikalleen", () => {
    const full = [...clasps(5), { itemId: "arrow", quantity: ARROW_STACK - 4 } as ItemStack];
    const next = storeInHomeCache(withStacks([{ itemId: "arrow", quantity: 10 }], full), 0)!;
    expect(next.homeCache![5].quantity).toBe(ARROW_STACK);
    expect(next.player.inventory.stacks).toEqual([{ itemId: "arrow", quantity: 6 }]);
  });

  it("kuluneen kilven kunto säilyy", () => {
    const worn: ItemStack = { itemId: "round_shield", quantity: 1, condition: 0.4 };
    const stored = reload(storeInHomeCache(withStacks([worn], []), 0)!);
    expect(stored.homeCache).toEqual([worn]);
    expect(takeFromHomeCache(stored, 0)!.player.inventory.stacks).toEqual([worn]);
  });

  it("rikkinäinen pino pudotetaan ilman, että matka katoaa", () => {
    const broken = { ...withStacks([]), homeCache: [{ itemId: "olematon", quantity: 1 }, { itemId: "axe", quantity: 9 }, { itemId: "axe", quantity: 1 }] };
    expect(parseCampaign(JSON.stringify(broken))!.homeCache).toEqual([{ itemId: "axe", quantity: 1 }]);
  });
});
