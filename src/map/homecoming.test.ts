import { describe, expect, it } from "vitest";
import { newCampaign } from "./storage";
import { parseCampaign, serializeCampaign, tryAddItem, type CampaignState } from "./campaign";
import { applyDefeat } from "./defeat";
import { beginHomecoming, homecomingScene, withoutHomecoming } from "./homecoming";
import { MUORI_SITE_ID } from "./sites";
import { GAME_WORLD } from "../world/content";
import { createWorldRuntime } from "../world/runtime";
import { createCampaignStore } from "./campaignStore";

const start = () => newCampaign(7);

describe("loppukohtaus muorin luona", () => {
  it("vie muorin pihaan, säilyy tallennuksessa ja päättyy kerran", () => {
    const home = beginHomecoming(start())!;
    const muori = home.world.siteInstances.find(({ id }) => id === MUORI_SITE_ID)!;
    expect([home.world.x, home.world.y]).toEqual([muori.x, muori.y]);
    const loaded = parseCampaign(serializeCampaign(home))!;
    expect(homecomingScene(loaded)).toEqual({ scene: "muori", site: MUORI_SITE_ID });
    expect(homecomingScene(withoutHomecoming(loaded))).toBeNull();
  });

  it("vanha matka ilman muoria päättyy ilman kohtausta", () => {
    const state = start();
    const old: CampaignState = { ...state, world: { ...state.world, siteInstances: state.world.siteInstances.filter(({ id }) => id !== MUORI_SITE_ID) } };
    expect(beginHomecoming(old)).toBeNull();
    expect(homecomingScene(old)).toBeNull();
  });

  it("muori puhuu ensin ja keskustelu kulkee loppuun", () => {
    const store = createCampaignStore(beginHomecoming(start())!, () => true);
    const world = createWorldRuntime(store, GAME_WORLD);
    let talk = world.startDialogue("muori", "muori");
    const nodes: string[] = [];
    while (talk) {
      nodes.push(talk.view.nodeId);
      const result = world.choose(talk, talk.view.choices[0].id);
      talk = result.saved ? result.next : null;
    }
    expect(nodes).toEqual(["final.muori", "final.sister", "final.mother", "final.end"]);
    expect(store.get().engine.flags["muori.met"]).toBe(true);
  });

  it("pääleirissä kaatunut menettää vain ruoan ja pronssin", () => {
    let state = start();
    for (const item of ["hare_meat", "broken_bronze_ring_half", "salt_pouch"] as const) state = { ...state, player: { ...state.player, inventory: tryAddItem(state.player.inventory, item, 1)! } };
    const after = applyDefeat(state, { cause: "final", rolls: [0, 0] })!;
    expect(after.player.equipment).toEqual(state.player.equipment);
    expect(after.player.inventory.stacks.map(({ itemId }) => itemId)).toContain("salt_pouch");
    expect(after.player.inventory.stacks.map(({ itemId }) => itemId)).not.toContain("hare_meat");
    expect(after.player.inventory.stacks.map(({ itemId }) => itemId)).not.toContain("broken_bronze_ring_half");
    expect(after.wake?.lost).toEqual([]);
    expect(after.stolenGear ?? []).toEqual(state.stolenGear ?? []);
  });
});
