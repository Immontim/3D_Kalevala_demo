import { describe, expect, it } from "vitest";
import { getLanguage, setLanguage, t } from "../i18n";
import { createCampaign, itemCount, parseCampaign, serializeCampaign, tryAddItem } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { GENERATED_MAP_ID } from "../map/generator";
import { atMarket } from "../map/marketTestKit";
import { GAME_WORLD } from "./content";
import { choiceVariants, nodeVariants } from "./dialogue";
import { MERCHANT_DIALOGUES } from "./merchantDialogue";
import { createWorldRuntime, type ActiveDialogue } from "./runtime";

const CAMP_VICTORY = {
  "raiders.firstGiven": true,
  "raiders.firstOccupied": true,
  "raiders.defeated": true,
};

function setup(flags: Record<string, boolean> = {}, hare = 0, moose = 0) {
  const campaign = createCampaign({
    mapId: GENERATED_MAP_ID, width: 30, height: 30, worldSeed: 1, x: 7, y: 7,
    siteInstances: [
      { id: "yard", kind: "yard", x: 3, y: 3, archer: false },
      { id: "yard-b", kind: "yard", x: 8, y: 5, archer: true },
      { id: "market", kind: "market", x: 5, y: 12, archer: false },
    ],
  });
  campaign.engine.flags = flags;
  for (const [item, quantity] of [["hare_meat", hare], ["moose_meat", moose]] as const) {
    if (quantity > 0) campaign.player.inventory = tryAddItem(campaign.player.inventory, item, quantity)!;
  }
  let canSave = true;
  const store = createCampaignStore(atMarket(campaign), () => canSave);
  const runtime = createWorldRuntime(store, GAME_WORLD);
  function choose(active: ActiveDialogue, id: string) {
    const outcome = runtime.choose(active, id);
    if (!outcome.saved || !outcome.next) throw new Error(`Valinta ${id} ei avannut seuraavaa solmua`);
    return { ...outcome, next: outcome.next };
  }
  return {
    store, runtime, choose, failSave: () => { canSave = false; },
    talk: (place?: string) => runtime.startDialogue("ambush", "kulkukauppias", place)!,
  };
}

describe("kulkukauppias", () => {
  it("näyttää lähimmän maatilan ja sen suunnan, kun kumpaakaan ei tunneta", () => {
    const { store, talk, choose } = setup();
    const tip = choose(talk(), "ask-farm");
    expect(tip.actions).toEqual([{ kind: "merchantPoint", dx: 1, dz: -2 }]);
    expect(tip.messages).toContainEqual({ text: "world.siteRevealed", sub: "world.site.archerYard" });
    expect(store.get().world.knownSiteIds).toEqual(["yard-b"]);
    expect(talk().view.choices.map(({ id }) => id)).not.toContain("ask-farm");
  });

  it("ei neuvo maatilaa, jos pelaaja tietää kaukaisemman", () => {
    const { store, talk } = setup();
    store.update((state) => ({ ...state, world: { ...state.world, knownSiteIds: ["yard"] } }));
    expect(talk().view.choices.map(({ id }) => id)).not.toContain("ask-farm");
  });

  it.each<Record<string, boolean>>([
    { "raiders.firstGiven": true, "raiders.firstOccupied": true },
    { "raiders.firstGiven": true, "raiders.emptyVisited": true, "raiders.secondGiven": true, "raiders.defeated": true },
  ])("markkinavihje vaatii ensimmäisen miehitetyn leirin voiton (%j)", (flags) => {
    const { talk } = setup(flags);
    expect(talk().view.choices.map(({ id }) => id)).not.toContain("ask-market");
  });

  it("paljastaa markkinat, vaikka pelaajalla olisi vain villisianlihaa", () => {
    const { store, talk, choose } = setup(CAMP_VICTORY);
    store.update((state) => ({ ...state, player: { ...state.player, inventory: tryAddItem(state.player.inventory, "boar_meat", 1)! } }));
    const tip = choose(talk(), "ask-market");
    expect(tip.actions).toEqual([{ kind: "merchantPoint", dx: -2, dz: 5 }]);
    expect(tip.messages).toContainEqual({ text: "world.siteRevealed", sub: "arena.market.name" });
    expect(tip.next.view.choices.map(({ id }) => id)).toEqual(["no-meat", "leave"]);
    expect(choose(tip.next, "no-meat").next.view.nodeId).toBe("noMeatReply");
    expect(store.get().world.knownSiteIds).toEqual(["market"]);
    expect(itemCount(store.get().player.inventory, "boar_meat")).toBe(1);
    expect(store.get().engine.flags["merchant.meatGift"]).toBeUndefined();
  });

  it.each([[1, 2, 1, 1], [2, 1, 1, 1], [1, 1, 0, 1]])(
    "lahjoittaa kerran runsaampaa lihaa (%i jänistä, %i hirveä)",
    (hare, moose, remainingHare, remainingMoose) => {
      const { store, talk, choose, runtime } = setup(CAMP_VICTORY, hare, moose);
      const offer = choose(talk(), "ask-market").next;
      expect(offer.view.choices.map(({ id }) => id)).toEqual(["give-meat", "decline-meat", "leave"]);
      choose(offer, "decline-meat");
      expect(itemCount(store.get().player.inventory, "hare_meat")).toBe(hare);
      expect(itemCount(store.get().player.inventory, "moose_meat")).toBe(moose);
      expect(store.get().engine.flags["merchant.meatGift"]).toBeUndefined();
      expect(choose(offer, "give-meat").next.view.nodeId).toBe("meatThanks");
      expect(itemCount(store.get().player.inventory, "hare_meat")).toBe(remainingHare);
      expect(itemCount(store.get().player.inventory, "moose_meat")).toBe(remainingMoose);
      expect(parseCampaign(serializeCampaign(store.get()))?.engine.flags["merchant.meatGift"]).toBe(true);
      expect(runtime.choose(offer, "give-meat")).toEqual({ saved: false, reason: "no-such-choice" });
      expect(choose(talk(), "ask-market-again").next.view.nodeId).toBe("marketReminder");
    },
  );

  it("epäonnistunut tallennus säästää lihan ja jättää tinkiedun asettamatta", () => {
    const { store, talk, choose, runtime, failSave } = setup(CAMP_VICTORY, 1);
    const offer = choose(talk(), "ask-market").next;
    failSave();
    expect(runtime.choose(offer, "give-meat")).toEqual({ saved: false, reason: "save-failed" });
    expect(itemCount(store.get().player.inventory, "hare_meat")).toBe(1);
    expect(store.get().engine.flags["merchant.meatGift"]).toBeUndefined();
  });

  it("kertoo tyhjästä kantamuksesta vain tyhjällä kauppiaalla", () => {
    const { talk, choose } = setup();
    expect(choose(talk(), "ask-goods").next.view.nodeId).toBe("goods");
    expect(choose(talk("empty"), "ask-goods").next.view.nodeId).toBe("empty");
  });

  it("jokaisella vuorosanalla ja valinnalla on kolme eri muunnelmaa molemmilla kielillä", () => {
    const original = getLanguage();
    try {
      for (const language of ["fi", "en"] as const) {
        setLanguage(language);
        for (const node of Object.values(MERCHANT_DIALOGUES[0].nodes)) {
          for (const variants of [nodeVariants(node), ...node.choices.map(choiceVariants)]) {
            expect(new Set(variants.map((key) => t(key))).size, `${language}/${variants[0]}`).toBeGreaterThanOrEqual(3);
          }
        }
      }
    } finally { setLanguage(original); }
  });
});
