// Kirousten poisto tietäjien luona: maksu, voimattomuus ilman ainetta, siunausten säilyminen ja eleen ajoitus.
import { describe, expect, it } from "vitest";
import { tryTakeHalfRing } from "../bronzeRing";
import { createCampaign, itemCount, tryAddItem, type ItemId } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { activeLongEffects, addCurse, tryAddLongEffect } from "../map/longEffects";
import { STAFF_TAP, STAFF_TAP_TOTAL, staffLift, staffTaps } from "../staffTap";
import { GAME_WORLD } from "./content";
import { createWorldRuntime } from "./runtime";

const RING: ItemId = "bronze_ring", HALF: ItemId = "broken_bronze_ring_half", QUARTER: ItemId = "broken_bronze_ring_quarter";

function setup(items: ItemId[], cursed = true) {
  const store = createCampaignStore(createCampaign(), () => true);
  store.update((s) => {
    let inventory = { ...s.player.inventory, stacks: [] as typeof s.player.inventory.stacks };
    for (const id of items) inventory = tryAddItem(inventory, id, 1)!;
    const blessed = tryAddLongEffect({ ...s, player: { ...s.player, inventory } }, "ukko_blessing")!;
    return cursed ? addCurse(blessed, "pohja_breath") : blessed;
  });
  const runtime = createWorldRuntime(store, GAME_WORLD);
  const talk = (who: "lake" | "home" | "stones") => who === "lake"
    ? runtime.startDialogue("lakeside", "tietaja")!
    : runtime.startDialogue("sagehome", "runolaulaja", who === "stones" ? "stones" : null)!;
  const choose = (active: ReturnType<typeof talk>, id: string) => {
    const out = runtime.choose(active, id);
    if (!out.saved) throw new Error(out.reason);
    return out;
  };
  const effects = () => activeLongEffects(store.get()).map(({ id }) => id);
  const count = (id: ItemId) => itemCount(store.get().player.inventory, id);
  return { store, talk, choose, effects, count };
}
const ids = (a: { view: { choices: { id: string }[] } }) => a.view.choices.map((c) => c.id);

describe("kirousten poisto", () => {
  it("vain kirottu voi pyytää apua", () => {
    const s = setup(["salt_pouch", HALF], false);
    for (const who of ["lake", "home", "stones"] as const) expect(ids(s.talk(who)).join()).not.toContain("curse");
  });

  it("rannan tietäjä ottaa yhden suolanassakan, ja siunaus säilyy", () => {
    const s = setup(["salt_pouch", "salt_pouch"]);
    const demand = s.choose(s.talk("lake"), "ask-lift-curse").next!;
    expect(s.effects()).toEqual(["ukko_blessing", "pohja_breath"]);
    const paid = s.choose(demand, "pay-curse-salt");
    expect(paid.actions).toEqual([{ kind: "cursesLifted", count: 1, bronze: [] }]);
    expect(paid.next?.view.nodeId).toBe("curseLifted");
    expect(s.count("salt_pouch")).toBe(1);
    expect(s.effects()).toEqual(["ukko_blessing"]);
    expect(ids(s.talk("lake")).join()).not.toContain("curse");
  });

  it("käräjäkivillä kuluu puoli rengasta, muualla tietäjä pyytää kiville", () => {
    const s = setup([HALF]);
    const follow = s.choose(s.talk("home"), "ask-lift-curse").next!;
    expect([follow.view.nodeId, ids(follow)]).toEqual(["curseFollow", ["follow", "leave"]]);
    const paid = s.choose(s.choose(s.talk("stones"), "ask-lift-curse").next!, "pay-curse-bronze");
    expect(paid.actions).toEqual([{ kind: "cursesLifted", count: 1, bronze: ["half"] }]);
    expect(s.count(HALF)).toBe(0);
    expect(s.effects()).toEqual(["ukko_blessing"]);
  });

  it("ilman ainetta tietäjä on voimaton, eikä toisen tietäjän aine kelpaa", () => {
    for (const [who, item, node] of [["lake", HALF, "curseNoSalt"], ["home", "salt_pouch", "curseNoBronze"], ["stones", QUARTER, "curseNoBronze"]] as const) {
      const s = setup([item]);
      const answer = s.choose(s.talk(who), "ask-lift-curse-empty").next!;
      expect([answer.view.nodeId, ids(answer)]).toEqual([node, ["leave"]]);
      expect(s.effects()).toContain("pohja_breath");
      expect(s.count(item)).toBe(1);
    }
  });

  it("kirousten poisto on tarjolla tietäjän kaikissa tavallisissa puheen aluissa", () => {
    for (const id of ["sage.lakeside", "runolaulaja.sagehome", "runolaulaja.sagehome.stones"]) {
      const dialogue = GAME_WORLD.dialogues.find((d) => d.id === id)!;
      for (const { node } of dialogue.entries) {
        if (["robbed", "furyTaught", "bloodSense"].includes(node)) continue;   // ensin anteeksipyyntö tai sovitus; kiitos laulusta vain kerran
        expect(dialogue.nodes[node].choices.map((c) => c.id), `${id}/${node}`).toContain("ask-lift-curse");
      }
    }
  });

  it("neljännekset menevät ennen puolikasta, ja ehyestä renkaasta puolet jää pelaajalle", () => {
    const pay = (...items: ItemId[]) => {
      const taken = tryTakeHalfRing({ backpack: null, stacks: items.map((itemId) => ({ itemId, quantity: 1 })) });
      return taken && [taken.pieces, taken.inventory.stacks.map((x) => x.itemId)];
    };
    expect(pay(RING, HALF, QUARTER, QUARTER)).toEqual([["quarter", "quarter"], [RING, HALF]]);
    expect(pay(RING, HALF, QUARTER)).toEqual([["half"], [RING, QUARTER]]);
    expect(pay(RING)).toEqual([["half"], [HALF]]);
    expect(pay(QUARTER)).toBeNull();
  });
});

describe("sauvan kopautukset", () => {
  it("sauva käy maassa kolmesti täsmälleen äänen hetkellä", () => {
    let taps = 0;
    for (let t = 0; t <= STAFF_TAP_TOTAL; t += 1 / 240) {
      if (staffTaps(t) > taps) { taps++; expect(staffLift(t)).toBe(0); expect(staffLift(t - 0.03)).toBeGreaterThan(0.03); }
    }
    expect(taps).toBe(3);
    expect(staffLift(STAFF_TAP.raise)).toBeCloseTo(STAFF_TAP.lift);
  });
});
