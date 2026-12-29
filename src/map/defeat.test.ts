import { describe, expect, it } from "vitest";
import { WEAPONS } from "../combat";
import { offerableItems } from "../marketTrade";
import { startDialogue, chooseDialogue } from "../world/dialogue";
import { GAME_WORLD } from "../world/content";
import { withFlag } from "../world/state";
import { combatLoadout, offHandCondition, parseCampaign, serializeCampaign, tryAddItem, type CampaignState, type ItemId } from "./campaign";
import { applyDefeat, carriedStolenGear, reclaimStolenGear, rescuers, robHero, RECOVERY_DAYS, wakeScene, wakeSite, withoutWake } from "./defeat";
import { storeInHomeCache } from "./homeCache";
import { MUORI_SITE_ID } from "./sites";
import { newCampaign } from "./storage";
import { WORLD_MINUTES_PER_DAY } from "./uiState";
import { WAKE_STORIES } from "./wake";

function hero(items: [ItemId, number][] = [], flags: string[] = ["muori.met"]): CampaignState {
  let state = newCampaign(7);
  let inventory = { ...state.player.inventory, stacks: [] as typeof state.player.inventory.stacks };
  for (const [id, n] of items) inventory = tryAddItem(inventory, id, n)!;
  for (const id of flags) state = { ...state, engine: withFlag(state.engine, id, true) };
  return { ...state, player: { ...state.player, inventory } };
}
const has = (state: CampaignState, id: ItemId) => state.player.inventory.stacks.some(({ itemId }) => itemId === id);
const roundTrip = (state: CampaignState) => parseCampaign(serializeCampaign(state));

describe("ryöstö", () => {
  it("vie kaikki ruoat ja pronssit, mutta ei suolaa tai sydänlientä", () => {
    const { state } = robHero(hero([["dried_fish", 2], ["bronze_ring", 1], ["bronze_spiral_clasp", 1], ["broken_bronze_ring_quarter", 1], ["salt_pouch", 1], ["heart_broth", 1]]), 0);
    for (const id of ["dried_fish", "bronze_ring", "bronze_spiral_clasp", "broken_bronze_ring_quarter"] as const) expect(has(state, id), id).toBe(false);
    for (const id of ["salt_pouch", "heart_broth"] as const) expect(has(state, id), id).toBe(true);
  });

  it("vie kädessä olleen kilven ja yhden arvotun varusteen, ei kenkiä", () => {
    const start = hero();
    start.player.equipment = { head: "iron_helmet", torso: "ring_mail", hands: null, legs: null, feet: "leather_shoes", mainHand: "sword", offHand: "round_shield" };
    for (const [roll, slot] of [[0, "head"], [0.5, "torso"], [0.99, "mainHand"]] as const) {
      const { state, stolen } = robHero(start, roll);
      expect(stolen).toHaveLength(2);
      expect(state.player.equipment.offHand).toBeNull();
      expect(state.player.equipment.feet).toBe("leather_shoes");
      expect(state.player.equipment[slot]).not.toBe(start.player.equipment[slot]);
    }
  });

  it("aseeton saa neulan, ja varamiekka otetaan käteen ennen sitä", () => {
    const start = hero();
    start.player.equipment = { ...start.player.equipment, head: null, torso: null, hands: null, legs: null, offHand: null, mainHand: "spear" };
    const bare = robHero(start, 0);
    expect(bare.needle).toBe(true);
    expect(bare.state.player.equipment.mainHand).toBe("taatto_needle");
    expect(bare.state.player.weaponQuickSlots).toContain("taatto_needle");
    expect(combatLoadout(bare.state.player.equipment)).toBe("sword");
    start.player.inventory = tryAddItem(start.player.inventory, "sword", 1)!;
    const spare = robHero(start, 0);
    expect(spare.needle).toBe(false);
    expect(spare.state.player.equipment.mainHand).toBe("sword");
    expect(has(spare.state, "sword")).toBe(false);
  });

  it("neulaa ei voi viedä, myydä eikä jättää kätköön", () => {
    const start = hero([["taatto_needle", 1]]);
    start.player.equipment = { ...start.player.equipment, head: null, torso: null, hands: null, legs: null, offHand: null, mainHand: "sword" };
    for (let i = 0; i < 10; i++) {
      const { state } = robHero(start, i / 10);
      expect(state.player.equipment.mainHand === "taatto_needle" || has(state, "taatto_needle")).toBe(true);
    }
    start.player.inventory.stacks = [{ itemId: "taatto_needle", quantity: 1 }];
    expect(storeInHomeCache(start, 0)).toBeNull();
    expect(offerableItems(start)).toEqual([]);
  });

  it("neulan etu on puolet taivaanraudasta ilman nopeutta", () => {
    expect(WEAPONS.taatto_needle.damage - 1).toBeCloseTo((WEAPONS.sky_iron_sword.damage - 1) / 2);
    expect(WEAPONS.taatto_needle.slowness).toBe(WEAPONS.sword.slowness);
  });
});

describe("häviö", () => {
  const rolls = [0, 0] as const;

  it("tallentuu yhtenä muutoksena: paikka, kolme päivää, ruoka ja sydänliemi", () => {
    const start = hero();
    start.player.satiety = 5;
    const next = applyDefeat(start, { cause: "path", rolls })!;
    const muori = start.world.siteInstances.find(({ id }) => id === MUORI_SITE_ID)!;
    expect([next.world.x, next.world.y]).toEqual([muori.x, muori.y]);
    expect(next.world.worldMinutes - start.world.worldMinutes).toBeCloseTo(RECOVERY_DAYS * WORLD_MINUTES_PER_DAY);
    expect(next.player.satiety).toBe(60);
    expect(has(next, "heart_broth")).toBe(true);
    expect(next.player.xp).toBe(start.player.xp);
    expect(wakeScene(next)).toEqual({ scene: "muori", site: MUORI_SITE_ID });
    const loaded = roundTrip(next)!;
    expect(loaded.wake).toEqual(next.wake);
    expect(loaded.stolenGear).toEqual(next.stolenGear);
    expect(withoutWake(loaded).wake).toBeUndefined();
  });

  it("toinen sydänliemi ei tule edellisen päälle", () => {
    const next = applyDefeat(hero([["heart_broth", 1]]), { cause: "path", rolls })!;
    expect(next.wake!.broth).toBe(false);
  });

  it("eläin ei ryöstä", () => {
    const start = hero([["moose_meat", 2], ["bronze_ring", 1]]);
    const next = applyDefeat(start, { cause: "beast", rolls })!;
    expect(has(next, "moose_meat") && has(next, "bronze_ring")).toBe(true);
    expect(next.player.equipment).toEqual(start.player.equipment);
    expect(next.stolenGear).toBeUndefined();
  });

  it("tuojat riippuvat tarinasta ja paikasta", () => {
    expect(rescuers(hero(), "path")).toEqual(["merchant", "hunters"]);
    const all = hero([], ["urho.swordGiven", "archer.healed"]);
    expect(rescuers(all, "path")).toEqual(["merchant", "hunters", "urho", "archer"]);
    expect(rescuers(all, "path", "trader")).toEqual(["trader"]);
    expect(rescuers(all, "louhi")).toEqual(["hunters", "archer"]);
    expect(rescuers(all, "final")).toEqual(["hunters"]);
    expect(rescuers(hero([], ["archer.healed", "archer.dead"]), "louhi")).toEqual(["hunters"]);
  });

  it("jokaisella syyllä ja tuojalla on kertomus", () => {
    const all = hero([], ["muori.met", "urho.swordGiven", "archer.healed"]);
    const seen = new Set<string>();
    for (const cause of ["path", "camp", "louhi", "final", "beast", "viper", "farm"] as const) {
      for (const companion of [null, "trader", "couple"] as const) {
        for (let i = 0; i < 8; i++) seen.add(applyDefeat(all, { cause, companion, rolls: [0, i / 8] })!.wake!.story);
      }
    }
    expect([...seen].sort()).toEqual([...WAKE_STORIES].sort());
  });

  it("ilman tavattua muoria herätään löydetyssä talossa, eikä viimeistä asetta viedä", () => {
    const start = hero([], []);
    const farm = start.world.siteInstances.find(({ kind }) => kind === "yard")!;
    expect(wakeSite(start)!.id).toBe(MUORI_SITE_ID);   // ei taloakaan: muori löytää
    start.world.knownSiteIds = [...start.world.knownSiteIds, farm.id];
    start.player.equipment = { ...start.player.equipment, head: null, torso: null, hands: null, legs: null, offHand: null, mainHand: "sword" };
    const next = applyDefeat(start, { cause: "path", rolls: [0.99, 0] })!;
    expect(next.wake).toMatchObject({ siteId: farm.id, needle: false, broth: false, lost: [] });
    expect(next.player.equipment.mainHand).toBe("sword");
  });

  it("vanhan tallennuksen ilman muoria vie talolle, joka paljastuu", () => {
    const start = hero([], []);
    start.world.siteInstances = start.world.siteInstances.filter(({ id }) => id !== MUORI_SITE_ID);
    start.world.knownSiteIds = [];
    const next = applyDefeat(start, { cause: "path", rolls })!;
    expect(next.world.knownSiteIds).toContain(next.wake!.siteId);
    expect(["yard", "lakefarm"]).toContain(wakeScene(next)!.scene);
  });
});

describe("viety varuste väijytyksessä", () => {
  it("odottaa sotureilla, kunnes se otetaan takaisin", () => {
    const start = hero();
    start.player.equipment = { ...start.player.equipment, offHand: "round_shield" };
    start.player.offHandCondition = 0.5;
    const next = robHero(start, 0).state;
    const shield = carriedStolenGear(next, 0)!;
    expect(shield).toMatchObject({ itemId: "round_shield" });
    expect(shield.condition).toBe(offHandCondition(start));
    expect(reclaimStolenGear(next, shield).stolenGear ?? []).not.toContainEqual(shield);
    expect(carriedStolenGear(next, 7)).toBeNull();
  });
});

describe("heräämisen puhe", () => {
  function talkThrough(state: CampaignState, npcId: string) {
    const dialogue = GAME_WORLD.dialogues.find((d) => d.npcId === npcId && d.entries.length > WAKE_STORIES.length)!;
    let view = startDialogue(dialogue, state, GAME_WORLD);
    const path = [view.nodeId], actions: string[] = [];
    for (let i = 0; i < 8 && state.wake; i++) {
      expect(view.choices.length, view.nodeId).toBe(1);
      const out = chooseDialogue(dialogue, state, view.nodeId, view.choices[0].id, GAME_WORLD);
      if (!out.ok) throw new Error(out.reason);
      state = out.state;
      actions.push(...out.actions.map(({ kind }) => kind));
      if (!out.next) break;
      view = out.next;
      path.push(view.nodeId);
    }
    return { state, path, actions };
  }

  it("etenee kertomuksesta neulaan ja sydänliemeen ja päättää heräämisen", () => {
    const start = hero();
    start.player.equipment = { ...start.player.equipment, head: null, torso: null, hands: null, legs: null, offHand: null, mainHand: "sword" };
    const { state, path, actions } = talkThrough(applyDefeat(start, { cause: "path", rolls: [0, 0] })!, "muori");
    expect(path).toEqual(["wake.pathMerchant", "wake.lost", "wake.needle", "wake.broth"]);
    expect(actions).toEqual(["digNeedle"]);
    expect(state.wake).toBeUndefined();
  });

  it("tuntematon muori esittelee itsensä ja on sen jälkeen tavattu", () => {
    const { state, path } = talkThrough(applyDefeat(hero([], []), { cause: "beast", rolls: [0, 0] })!, "muori");
    expect(path).toEqual(["wake.stranger", "wake.beastHunters", "wake.broth"]);
    expect(state.engine.flags["muori.met"]).toBe(true);
  });

  it("talojen emännät puhuvat heräämisen loppuun", () => {
    for (const npc of ["emanta", "emanta_b", "rantaemanta"]) {
      const start = hero([], []);
      const farm = start.world.siteInstances.find(({ kind }) => kind === "yard")!;
      start.world.knownSiteIds = [farm.id];
      const { state, path } = talkThrough(applyDefeat(start, { cause: "camp", rolls: [0, 0] })!, npc);
      expect(path.at(-1), npc).toBe("wake.farmCare");
      expect(state.wake).toBeUndefined();
    }
  });
});
