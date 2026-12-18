import { describe, expect, it } from "vitest";
import { damageAfterArmour } from "./combat";
import { POHJA_GLOVE_CHANCE, withPohjaGloves } from "./enemyRoster";
import type { FighterLook } from "./fighter";
import { counterValue, createEngineState, parseEngineState } from "./world/state";
import {
  AMBUSH_COOLDOWN_COUNTER,
  ambushChance,
  ambushLoot,
  ambushLootFromRolls,
  FALLEN_TRADER_LOOT_CHANCE,
  fallenTraderLoot,
  fallenTraderLootFromRolls,
  ambushMapStep,
  ambushExitDir,
  AMBUSH_ARCHER_CHANCE,
  ambushRoster,
  RESCUE_WARRIORS,
  ambushSize,
  ambushSpawns,
  ambushWeaponKind,
  oppositeDir,
  warriorNameKey,
} from "./ambush";
import { createCampaign, isFood, tryAddItem, withoutFood } from "./map/campaign";
import { clampToWalkable, entrySpawn, sceneLayout, walkableDepth } from "./sceneLayout";

describe("väijytyksen arvonta kartalla", () => {
  const unexpectedRoll = () => { throw new Error("Tällä askeleella ei pitäisi arpoa väijytystä"); };

  it("aloittaa 1 prosentista ja kasvattaa rajaa 0,5 prosenttiyksikköä rauhallisen askeleen jälkeen", () => {
    const fresh = createEngineState();
    expect(ambushChance(fresh)).toBe(0.01);
    expect(ambushMapStep(fresh, undefined, false, () => 0.0099).encounter).toBe(true);
    const first = ambushMapStep(fresh, undefined, false, () => 0.01);
    expect(first.encounter).toBe(false);
    expect(ambushChance(first.engine)).toBe(0.015);
    const second = ambushMapStep(first.engine, undefined, false, () => 0.015);
    expect(second.encounter).toBe(false);
    expect(ambushChance(second.engine)).toBe(0.02);
  });

  it("nollaa kertymän väijytyksessä ja suojaa seuraavat neljä omaa askelta", () => {
    const missed = ambushMapStep(createEngineState(), undefined, false, () => 0.5);
    const encounter = ambushMapStep(missed.engine, undefined, false, () => 0.014);
    expect(encounter.encounter).toBe(true);
    expect(ambushChance(encounter.engine)).toBe(0.01);
    expect(counterValue(encounter.engine, AMBUSH_COOLDOWN_COUNTER)).toBe(4);
    expect(ambushMapStep(encounter.engine, undefined, true, unexpectedRoll).engine).toBe(encounter.engine);
    let engine = encounter.engine;
    for (const [index, site] of [undefined, "yard-b", undefined, undefined].entries()) {
      const step = ambushMapStep(engine, site, false, unexpectedRoll, 1);
      expect(step.encounter).toBe(false);
      engine = step.engine;
      expect(counterValue(engine, AMBUSH_COOLDOWN_COUNTER)).toBe(3 - index);
      expect(ambushChance(engine)).toBe(0.01);
    }
    expect(ambushMapStep(engine, undefined, false, () => 0.01).encounter).toBe(false);
    expect(ambushMapStep(engine, undefined, false, () => 0.0099).encounter).toBe(true);
  });

  it("kasvattaa kertymää myös 3D-paikassa käymättä arvontaan, mutta sivuuttaa paluuaskeleen", () => {
    const fresh = createEngineState();
    const siteStep = ambushMapStep(fresh, "hunt-3", false, unexpectedRoll);
    expect(siteStep.encounter).toBe(false);
    expect(ambushChance(siteStep.engine)).toBe(0.015);
    const returnStep = ambushMapStep(siteStep.engine, undefined, true, unexpectedRoll);
    expect(returnStep).toEqual({ engine: siteStep.engine, encounter: false });
    expect(returnStep.engine).toBe(siteStep.engine);
  });

  it("rajaa todennäköisyyden sataan prosenttiin ja tallentaa sen moottoriosioon", () => {
    let engine = createEngineState();
    for (let step = 0; step < 205; step++) engine = ambushMapStep(engine, "yard-b", false, unexpectedRoll).engine;
    expect(ambushChance(engine)).toBe(1);
    const loaded = parseEngineState(JSON.parse(JSON.stringify(engine)));
    expect(ambushChance(loaded)).toBe(1);
    expect(ambushMapStep(loaded, undefined, false, () => 0.99999).encounter).toBe(true);
  });

  it("säilyttää vanhan tallennuksen tauon ja aloittaa puuttuvan kertymän 1 prosentista", () => {
    const engine = parseEngineState({ version: 1, counters: { "ambush.cooldown": 3 } });
    expect(ambushChance(engine)).toBe(0.01);
    expect(counterValue(engine, AMBUSH_COOLDOWN_COUNTER)).toBe(3);
    const next = ambushMapStep(engine, undefined, false, unexpectedRoll);
    expect(next.encounter).toBe(false);
    expect(counterValue(next.engine, AMBUSH_COOLDOWN_COUNTER)).toBe(2);
  });

  it("käyttää savutestien ohitusta vain arvonnassa", () => {
    const fresh = createEngineState();
    expect(ambushMapStep(fresh, undefined, false, () => 0.5, 1).encounter).toBe(true);
    const miss = ambushMapStep(fresh, undefined, false, () => 0, 0);
    expect(miss.encounter).toBe(false);
    expect(ambushChance(miss.engine)).toBe(0.015);
  });
});

describe("väijytyksen poistumissuunta", () => {
  it("takaisin vievä polunsuu palaa lähtöruutuun, eteenpäin vievä jättää kohderuutuun", () => {
    expect(oppositeDir("n")).toBe("s");
    expect(oppositeDir("w")).toBe("e");
    expect(ambushExitDir("back", "n")).toBe("s");
    expect(ambushExitDir("back", "e")).toBe("w");
    expect(ambushExitDir("forward", "n")).toBeNull();
  });
});

describe("väijytyksen voittosaalis", () => {
  it("jakaa pääarvonnan täsmälleen rajoilla 10/10/10/20/10/40", () => {
    expect(ambushLootFromRolls(0, 0, "sword")).toEqual({ itemId: "bronze_ring", quantity: 1 });
    expect(ambushLootFromRolls(0.099999, 0.5, "sword")).toEqual({ itemId: "bronze_spiral_clasp", quantity: 1 });
    expect(ambushLootFromRolls(0.1, 0, "sword")).toEqual({ itemId: "broken_bronze_ring_half", quantity: 1 });
    expect(ambushLootFromRolls(0.199999, 1, "sword")).toEqual({ itemId: "broken_bronze_ring_half", quantity: 1 });
    expect(ambushLootFromRolls(0.2, 0, "sword")).toEqual({ itemId: "broken_bronze_ring_quarter", quantity: 1 });
    expect(ambushLootFromRolls(0.299999, 1, "sword")).toEqual({ itemId: "broken_bronze_ring_quarter", quantity: 1 });
    expect(ambushLootFromRolls(0.3, 0, "sword")).toEqual({ itemId: "dried_fish", quantity: 1 });
    expect(ambushLootFromRolls(0.499999, 0.5, "sword")).toEqual({ itemId: "dried_fish", quantity: 2 });
    expect(ambushLootFromRolls(0.5, 0.5, "sword")).toEqual({ itemId: "sword", quantity: 1 });
    expect(ambushLootFromRolls(0.599999, 0.5, "sword")).toEqual({ itemId: "sword", quantity: 1 });
    expect(ambushLootFromRolls(0.6, 0, "sword")).toBeNull();
    expect(ambushLootFromRolls(0.999999, 1, "sword")).toBeNull();
  });

  it("jakaa kokonaisen esineen ja kalamäärän toisen arvon puolivälissä", () => {
    expect(ambushLootFromRolls(0.05, 0.499999, "sword")?.itemId).toBe("bronze_ring");
    expect(ambushLootFromRolls(0.05, 0.5, "sword")?.itemId).toBe("bronze_spiral_clasp");
    expect(ambushLootFromRolls(0.4, 0.499999, "sword")?.quantity).toBe(1);
    expect(ambushLootFromRolls(0.4, 0.5, "sword")?.quantity).toBe(2);
  });

  it("ase on kaatuneen soturin oma, ja kolmannes nostetuista aseista on rikki", () => {
    expect(ambushLootFromRolls(0.55, 0, "sword")?.itemId).toBe("broken_sword");
    expect(ambushLootFromRolls(0.55, 0.333, "axe")?.itemId).toBe("broken_axe");
    expect(ambushLootFromRolls(0.55, 0.2, "spear")?.itemId).toBe("broken_spear");
    expect(ambushLootFromRolls(0.55, 1 / 3, "sword")?.itemId).toBe("sword");
    expect(ambushLootFromRolls(0.55, 0.9, "axe")?.itemId).toBe("axe");
    expect(ambushLootFromRolls(0.55, 0.9, "spear")?.itemId).toBe("spear");
    expect(ambushWeaponKind({ loadout: "spear" })).toBe("spear");
    expect(ambushWeaponKind({ loadout: "sword_shield", axe: "parta" })).toBe("axe");
    expect(ambushWeaponKind({ loadout: "sword", axe: "karjala" })).toBe("axe");
    expect(ambushWeaponKind({ loadout: "sword_shield" })).toBe("sword");
  });

  it("antaa samalla siemenellä ja syntyindeksillä saman saaliin eikä riipu kutsujärjestyksestä", () => {
    const first = [0, 1, 2].map((index) => ambushLoot(123456789, index, "axe"));
    expect([2, 0, 1].map((index) => ambushLoot(123456789, index, "axe"))).toEqual([first[2], first[0], first[1]]);
    expect([0, 1, 2].map((index) => ambushLoot(123456789, index, "axe"))).toEqual(first);
    expect(() => ambushLoot(1, -1, "sword")).toThrow(RangeError);
    expect(() => ambushLoot(1, 0.5, "sword")).toThrow(RangeError);
  });

  it("noudattaa suuressa siemenotoksessa pääluokkien ja alavalintojen osuuksia", () => {
    const counts = { ring: 0, clasp: 0, half: 0, quarter: 0, fishOne: 0, fishTwo: 0, weapon: 0, broken: 0, empty: 0 };
    for (let seed = 0; seed < 20_000; seed++) {
      const loot = ambushLoot(seed, seed % 3, "spear");
      if (!loot) counts.empty++;
      else if (loot.itemId === "bronze_ring") counts.ring++;
      else if (loot.itemId === "bronze_spiral_clasp") counts.clasp++;
      else if (loot.itemId === "broken_bronze_ring_half") counts.half++;
      else if (loot.itemId === "broken_bronze_ring_quarter") counts.quarter++;
      else if (loot.itemId === "spear") counts.weapon++;
      else if (loot.itemId === "broken_spear") { counts.weapon++; counts.broken++; }
      else if (loot.quantity === 1) counts.fishOne++;
      else counts.fishTwo++;
    }
    const total = 20_000;
    expect((counts.ring + counts.clasp) / total).toBeCloseTo(0.1, 1);
    expect(counts.half / total).toBeCloseTo(0.1, 1);
    expect(counts.quarter / total).toBeCloseTo(0.1, 1);
    expect((counts.fishOne + counts.fishTwo) / total).toBeCloseTo(0.2, 1);
    expect(counts.weapon / total).toBeCloseTo(0.1, 1);
    expect(counts.empty / total).toBeCloseTo(0.4, 1);
    expect(counts.broken / counts.weapon).toBeCloseTo(1 / 3, 1);
    expect(counts.ring / (counts.ring + counts.clasp)).toBeCloseTo(0.5, 1);
    expect(counts.fishOne / (counts.fishOne + counts.fishTwo)).toBeCloseTo(0.5, 1);
  });
});

describe("väijyjien joukko", () => {
  const seeds = Array.from({ length: 3000 }, (_, i) => i * 7919 + 13);
  it("1–3 soturia, enintään yksi kilpi ja yksi keihäs, keihäsmiehellä ei kilpeä", () => {
    for (const seed of seeds) {
      const roster = ambushRoster(seed);
      expect(roster.length).toBeGreaterThanOrEqual(1);
      expect(roster.length).toBeLessThanOrEqual(3);
      expect(roster.filter((l) => l.loadout === "sword_shield").length).toBeLessThanOrEqual(1);
      expect(roster.filter((l) => l.loadout === "spear").length).toBeLessThanOrEqual(1);
      for (const l of roster) {
        expect(l.character).toBe("pohja");
        if (l.loadout === "spear") expect(l.axe).toBeUndefined();
        if (l.build) expect(l.tunic).toBeDefined();
        else expect(l.ringMail && l.greaves && l.helmet).toBe(true);
      }
    }
  });
  it("pelastuskohtauksessa on aina kaksi Pohjan soturia eikä koskaan nuorta urhoa", () => {
    for (const seed of seeds) {
      const couple = ambushRoster(seed, { size: RESCUE_WARRIORS });
      const trader = ambushRoster(seed, { size: RESCUE_WARRIORS, archers: false });
      expect(couple.map((l) => l.character)).toEqual(["pohja", "pohja"]);
      expect(trader.map((l) => l.character)).toEqual(["pohja", "pohja"]);
      expect(trader.some((l) => l.bowArrows)).toBe(false);
    }
  });
  it("vain kahden ja kolmen joukossa voi olla yksi panssaripaidaton jousimies tukena", () => {
    const groups = [0, 0, 0, 0];
    const withArcher = [0, 0, 0, 0];
    for (const seed of seeds) {
      const roster = ambushRoster(seed);
      const archers = roster.filter((member) => member.bowArrows !== undefined);
      groups[roster.length]++;
      if (roster.length === 1) expect(archers).toHaveLength(0);
      expect(archers.length).toBeLessThanOrEqual(1);
      if (archers.length === 0) continue;
      withArcher[roster.length]++;
      expect(archers[0]).toBe(roster.at(-1));
      expect(archers[0]).toMatchObject({ loadout: "sword", ringMail: false, bowArrows: 4 });
      expect(archers[0].build).toBeDefined();
      expect(archers[0].axe).toBeUndefined();
      expect(warriorNameKey(archers[0])).toBe("enemy.pohjaBow");
      expect(ambushWeaponKind(archers[0])).toBe("sword");
    }
    for (const size of [2, 3]) {
      expect(withArcher[size] / groups[size]).toBeCloseTo(AMBUSH_ARCHER_CHANCE, 1);
    }
  });
  it("noin kolmanneksella sotureista on hansikkaat, molempia värejä; ne vähentävät vahinkoa 5 %", () => {
    const all = seeds.flatMap((s) => ambushRoster(s));
    const gloved = all.filter((l) => l.gloves);
    expect(all.every((l) => l.gloves === null || l.gloves === "brown" || l.gloves === "black")).toBe(true);
    expect(gloved.length / all.length).toBeCloseTo(POHJA_GLOVE_CHANCE, 1);
    for (const colour of ["brown", "black"]) expect(gloved.some((l) => l.gloves === colour)).toBe(true);
    expect(gloved.some((l) => l.bowArrows)).toBe(true);
    expect(damageAfterArmour(100, { ringMail: false, greaves: false, gloves: !!gloved[0].gloves })).toBeCloseTo(95);
    // Jo päätettyä ei arvota uudelleen, eikä arvonta koske muita kuin Pohjan sotureita.
    expect(withPohjaGloves({ character: "pohja", loadout: "sword", gloves: null }, () => 0).gloves).toBeNull();
    expect(withPohjaGloves({ character: "urho", loadout: "spear" } as FighterLook, () => 0).gloves).toBeUndefined();
    expect(withPohjaGloves({ character: "pohja", loadout: "sword" } as FighterLook, () => 0).gloves).toBe("brown");
    expect(withPohjaGloves({ character: "pohja", loadout: "sword" } as FighterLook, () => 0.9).gloves).toBeNull();
  });
  it("sama siemen antaa saman joukon", () => {
    expect(ambushRoster(123456)).toEqual(ambushRoster(123456));
  });
  it("koko valikoima on käytössä: kaikki vartalot, nutut ja aseet esiintyvät", () => {
    const all = seeds.flatMap((s) => ambushRoster(s));
    for (const build of [undefined, "tanakka", "hoikka"]) expect(all.some((l) => l.build === build)).toBe(true);
    for (const tunic of ["vaalea", "tumma"]) expect(all.some((l) => l.tunic === tunic)).toBe(true);
    for (const axe of ["parta", "karjala"]) expect(all.some((l) => l.axe === axe)).toBe(true);
    expect(all.some((l) => l.loadout === "spear")).toBe(true);
    expect(all.some((l) => l.loadout === "sword" && !l.axe)).toBe(true);
    expect(all.some((l) => l.loadout === "sword_shield" && l.axe)).toBe(true);
  });
  it("koko 45 / 35 / 20 %", () => {
    expect(ambushSize(0)).toBe(1);
    expect(ambushSize(0.449)).toBe(1);
    expect(ambushSize(0.45)).toBe(2);
    expect(ambushSize(0.799)).toBe(2);
    expect(ambushSize(0.8)).toBe(3);
    const counts = [0, 0, 0];
    for (const seed of seeds) counts[ambushRoster(seed).length - 1]++;
    expect(counts[0] / seeds.length).toBeCloseTo(0.45, 1);
    expect(counts[2] / seeds.length).toBeCloseTo(0.2, 1);
  });
  it("nimet aseen ja kilven mukaan", () => {
    expect(warriorNameKey({ character: "pohja", loadout: "sword_shield", axe: "parta" })).toBe("enemy.pohjaAxeShield");
    expect(warriorNameKey({ character: "pohja", loadout: "sword", axe: "karjala" })).toBe("enemy.pohjaAxe");
    expect(warriorNameKey({ character: "pohja", loadout: "spear" })).toBe("enemy.pohjaSpear");
    expect(warriorNameKey({ character: "pohja", loadout: "sword" })).toBe("enemy.pohja");
  });
});

describe("metsäpolun kohtaus", () => {
  const layout = sceneLayout("ambush");
  it("soikea aukio polun suuntaan ja polunsuu kummassakin päässä", () => {
    expect(layout.exits.map((e) => e.id)).toEqual(["back", "forward"]);
    expect(walkableDepth(layout, 0, 13)).toBeGreaterThan(0);
    expect(walkableDepth(layout, 0, -13)).toBeGreaterThan(0);
    expect(walkableDepth(layout, 8, 0)).toBeGreaterThan(0);
    expect(walkableDepth(layout, 10.5, 0)).toBeGreaterThan(0);
    expect(walkableDepth(layout, 12, 0)).toBeLessThan(0);
    // Aloituskohdassa (z 13,5) aukio on yhä noin 16 m leveä.
    expect(walkableDepth(layout, 7.5, 13.5)).toBeGreaterThan(0);
  });
  it("sankari saapuu takaa (+z) ja katsoo polkua pitkin eteen", () => {
    const s = entrySpawn(layout);
    expect(s.z).toBeGreaterThan(9);
    expect(Math.abs(s.yaw)).toBeCloseTo(Math.PI, 5);
  });
  it("väijyjät ovat kuljettavalla alueella edessä, eri paikoissa", () => {
    for (const count of [1, 2, 3]) {
      const spots = ambushSpawns(count, 99);
      expect(spots).toHaveLength(count);
      for (const p of spots) {
        expect(p.z).toBeLessThan(0);
        const c = clampToWalkable(layout, p.x, p.z, 0.6);
        expect(Math.hypot(c.x - p.x, c.z - p.z)).toBeLessThan(1e-6);
      }
      expect(new Set(spots.map((p) => `${p.x},${p.z}`)).size).toBe(count);
    }
  });
});

describe("ruoat väijytyksessä kaatuneelta", () => {
  it("vie kaikki ruoat ja jättää muut tavarat", () => {
    expect(isFood("barley_flatbread") && isFood("dried_fish") && isFood("hare_meat") && isFood("boar_meat")).toBe(true);
    expect(isFood("sword")).toBe(false);
    let inv = createCampaign().player.inventory;
    inv = tryAddItem(inv, "hare_meat", 2)!;
    inv = tryAddItem(inv, "dried_fish", 1)!;
    inv = tryAddItem(inv, "spear", 1)!;
    const after = withoutFood(inv);
    expect(after.stacks.some((s) => isFood(s.itemId))).toBe(false);
    expect(after.stacks.find((s) => s.itemId === "spear")?.quantity).toBe(1);
    expect(after.backpack).toBe(inv.backpack);
  });
});

describe("kaatuneen kulkukauppiaan kontti", () => {
  it("kolmasosassa on yksi kontin tavara, muuten kontti on tyhjä", () => {
    expect(FALLEN_TRADER_LOOT_CHANCE).toBeCloseTo(1 / 3);
    expect(fallenTraderLootFromRolls(FALLEN_TRADER_LOOT_CHANCE, 0)).toBeNull();
    expect(fallenTraderLootFromRolls(0.99, 0.5)).toBeNull();
    expect([0, 0.4, 0.99].map((detail) => fallenTraderLootFromRolls(0.1, detail))).toEqual([
      { itemId: "arrow", quantity: 5 },
      { itemId: "barley_flatbread", quantity: 1 },
      { itemId: "birch_bark_pack", quantity: 1 },
    ]);
  });

  it("saalis tulee väijytyssiemenestä ja osuus on noin kolmasosa", () => {
    expect(fallenTraderLoot(424242)).toEqual(fallenTraderLoot(424242));
    const seeds = Array.from({ length: 3000 }, (_, i) => Math.imul(i + 1, 2654435761) >>> 0);
    const found = seeds.map(fallenTraderLoot).filter((loot) => loot !== null);
    expect(found.length / seeds.length).toBeGreaterThan(0.29);
    expect(found.length / seeds.length).toBeLessThan(0.38);
    expect(new Set(found.map((loot) => loot.itemId)).size).toBe(3);
  });
});
