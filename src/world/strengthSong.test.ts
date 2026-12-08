// Voimistavan laulun opetus metsän tietäjän luona: pronssi, yritys, oppiminen ja dialogien paikat.
import { describe, expect, it } from "vitest";
import { bronzeRingPieces, piecesByCount, tryTakeBronzeRing } from "../bronzeRing";
import { finnishText } from "../i18n";
import { createCampaign, itemCount, parseCampaign, serializeCampaign, tryAddItem, type Inventory, type ItemId } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { GENERATED_MAP_ID, generateMap } from "../map/generator";
import { newSiteInstances } from "../map/siteInstances";
import { GAME_WORLD } from "./content";
import { choiceVariants } from "./dialogue";
import { createWorldRuntime } from "./runtime";

const RING: ItemId = "bronze_ring", HALF: ItemId = "broken_bronze_ring_half", QUARTER: ItemId = "broken_bronze_ring_quarter";

function setup(items: Partial<Record<ItemId, number>> = {}) {
  const generated = generateMap(1);
  const store = createCampaignStore(createCampaign({
    mapId: GENERATED_MAP_ID, width: generated.map.width, height: generated.map.height, ...generated.start,
    worldSeed: 1, siteInstances: newSiteInstances(1, generated.map, generated.start),
  }), () => true);
  const give = (more: Partial<Record<ItemId, number>>) => store.update((s) => {
    let inventory: Inventory = s.player.inventory;
    for (const [id, n] of Object.entries(more)) inventory = tryAddItem(inventory, id as ItemId, n!)!;
    return { ...s, player: { ...s.player, inventory } };
  });
  // Tyhjät tavarapaikat: palat eivät pinoudu, joten neljä neljännestä ei mahdu alkuvarusteiden seuraksi.
  store.update((s) => ({ ...s, player: { ...s.player, inventory: { ...s.player.inventory, stacks: [] } } }));
  give(items);
  const runtime = createWorldRuntime(store, GAME_WORLD);
  const talk = (place: string | null = "stones") => runtime.startDialogue("sagehome", "runolaulaja", place)!;
  const choose = (active: ReturnType<typeof talk>, id: string) => {
    const out = runtime.choose(active, id);
    if (!out.saved) throw new Error(out.reason);
    return out;
  };
  const start = () => runtime.post({ type: "song.lessonStarted", songId: "strength", sceneId: "sagehome" });
  const sing = (hits: number) => runtime.post({ type: "song.performed", songId: "strength", context: "lesson", success: hits >= 4, hits, sceneId: "sagehome" });
  const bronze = () => [RING, HALF, QUARTER].map((id) => itemCount(store.get().player.inventory, id));
  return { store, give, talk, choose, start, sing, bronze };
}
const ids = (a: { view: { choices: { id: string }[] } }) => a.view.choices.map((c) => c.id);

describe("pronssia renkaan verran", () => {
  it("kaikki yhdistelmät käyvät, kun paloja on yhteensä rengas, ja pronssia kuluu täsmälleen rengas", () => {
    for (let r = 0; r <= 1; r++) for (let h = 0; h <= 3; h++) for (let q = 0; q <= 5; q++) {
      const stack = (itemId: ItemId, n: number) => Array.from({ length: n }, () => ({ itemId, quantity: 1 }));
      const inv: Inventory = { backpack: "birch_bark_pack", stacks: [...stack(RING, r), ...stack(HALF, h), ...stack(QUARTER, q)] };
      const worth = (i: Inventory) => 4 * itemCount(i, RING) + 2 * itemCount(i, HALF) + itemCount(i, QUARTER);
      const taken = tryTakeBronzeRing(inv);
      expect(taken !== null, `${r} ${h} ${q}`).toBe(worth(inv) >= 4);
      if (!taken) continue;
      expect(worth(inv) - worth(taken.inventory)).toBe(4);
      expect(piecesByCount(taken.pieces.length)).toEqual(taken.pieces);
    }
  });

  it("pienet palat menevät ennen ehyttä rengasta, eikä solki kelpaa", () => {
    const mixed = setup({ [RING]: 1, [HALF]: 1, [QUARTER]: 3 });
    expect(bronzeRingPieces(mixed.store.get().player.inventory)).toEqual(["half", "quarter", "quarter"]);
    expect(bronzeRingPieces(setup({ bronze_spiral_clasp: 2 }).store.get().player.inventory)).toBeNull();
  });
});

describe("voimistavan laulun opetus", () => {
  it("muualla kuin kivillä tietäjä pyytää seuraamaan ja lähtee kiville", () => {
    const s = setup({ [RING]: 1 });
    const asked = s.choose(s.talk(null), "ask-strength");
    expect(asked.next?.view.nodeId).toBe("follow");
    expect(ids(asked.next!)).toEqual(["follow", "leave"]);
    expect(s.choose(asked.next!, "follow").actions).toEqual([{ kind: "npcState", npcId: "runolaulaja", state: "leadToStones" }]);
    expect(s.bronze()).toEqual([1, 0, 0]);
    expect(s.talk("leading").view.nodeId).toBe("leading");
  });

  it("ilman täyttä rengasta pronssia ei voi antaa", () => {
    const s = setup({ [HALF]: 1, [QUARTER]: 1 });
    const demand = s.choose(s.talk(), "ask-strength").next!;
    expect(ids(demand)).toEqual(["no-bronze", "why-bronze", "leave"]);
    expect(s.choose(demand, "no-bronze").next?.view.nodeId).toBe("noBronze");
    expect(s.choose(demand, "why-bronze").next?.view.nodeId).toBe("why");
  });

  it("neljä osumaa opettaa laulun, ja pronssi kuluu", () => {
    const s = setup({ [HALF]: 2 });
    const offered = s.choose(s.choose(s.talk(), "ask-strength").next!, "give-bronze").next!;
    expect(offered.view.nodeId).toBe("offered");
    expect(s.bronze()).toEqual([0, 0, 0]);
    expect(s.store.get().engine.counters["sagehome.bronzePieces"]).toBe(2);
    expect(s.choose(offered, "ready-strength").actions).toEqual([{ kind: "songLesson", songId: "strength" }]);
    s.start();
    expect(s.sing(4).result.messages[0].text).toBe("song.lesson.strengthLearned");
    expect(s.store.get().engine.flags["song.strength.learned"]).toBe(true);
    expect(s.talk().view.nodeId).toBe("taught");
    expect(s.talk(null).view.nodeId).toBe("learned");
  });

  it("kolme osumaa ei riitä, ja uusi yritys vaatii uuden pronssin", () => {
    const s = setup({ [QUARTER]: 4 });
    s.choose(s.choose(s.talk(), "ask-strength").next!, "give-bronze");
    s.start();
    expect(s.sing(3).result.messages[0].text).toBe("song.lesson.strengthFailed");
    expect(s.store.get().engine.flags["song.strength.learned"]).toBeUndefined();
    expect(s.talk().view.nodeId).toBe("failed");
    expect(ids(s.talk())).not.toContain("give-bronze");
    s.give({ [RING]: 1 });
    expect(s.choose(s.talk(), "give-bronze").next?.view.nodeId).toBe("offered");
    s.start();
    s.sing(8);
    expect(s.talk().view.nodeId).toBe("taught");
  });

  it("annettu pronssi säilyy tallennuksessa laulun alkuun asti, mutta kesken jätetty laulu kuluttaa sen", () => {
    const s = setup({ [RING]: 1 });
    s.choose(s.choose(s.talk(), "ask-strength").next!, "give-bronze");
    expect(parseCampaign(serializeCampaign(s.store.get()))?.engine.counters["sagehome.bronzePieces"]).toBe(1);
    expect(s.talk().view.nodeId).toBe("offered");
    expect(s.talk(null).view.nodeId).toBe("bronzeWaiting");
    s.start();
    expect(s.store.get().engine.counters["sagehome.bronzePieces"]).toBeUndefined();
    expect(s.talk().view.nodeId).toBe("failed");
  });

  it("myös pelaajan vaihtoehdoilla on kolme muunnelmaa (jäähyväiset ovat yhteiset muille hahmoille)", () => {
    for (const d of GAME_WORLD.dialogues.filter((x) => x.sceneId === "sagehome")) {
      for (const node of Object.values(d.nodes)) for (const c of node.choices) {
        const variants = choiceVariants(c);
        if (variants[0] === "dialogue.sage.leave") continue;
        expect(new Set(variants.map((k) => finnishText(k))).size, `${d.id}/${c.id}`).toBe(3);
      }
    }
  });
});
