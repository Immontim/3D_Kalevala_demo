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
  rescueXp,
  warriorXp,
  LEAF_SPEAR_CHANCE,
  ambushRoster,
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

const emptyRolls = { fish: 0.9, bronze: 0.9, weapon: 0.9, damage: 0.9, armour: 0.9, arrows: 0.9 };
const plain: FighterLook = { character: "pohja", loadout: "sword" };

describe("väijytyksen voittosaalis", () => {
  it("arpoo kalan ja pronssin muusta saaliista riippumatta", () => {
    const find = (fish: number, bronze: number) => ambushLootFromRolls({ ...emptyRolls, fish, bronze }, "sword", false, plain, false);
    expect(find(0, 0)).toEqual([{ itemId: "dried_fish", quantity: 1 }, { itemId: "bronze_ring", quantity: 1 }]);
    expect(find(0.1, 0.05)).toEqual([{ itemId: "dried_fish", quantity: 2 }, { itemId: "bronze_spiral_clasp", quantity: 1 }]);
    expect(find(0.2, 0.1)).toEqual([{ itemId: "broken_bronze_ring_half", quantity: 1 }]);
    expect(find(0.2, 0.2)).toEqual([{ itemId: "broken_bronze_ring_quarter", quantity: 1 }]);
    expect(find(0.2, 0.3)).toEqual([]);
  });

  it("jousi on ehjä ja viisi nuolta voi jäädä myös miekkaan vaihdon jälkeen", () => {
    const rolls = { ...emptyRolls, weapon: 0, arrows: 0.199, damage: 0 };
    const arrows = { itemId: "arrow", quantity: 5 };
    expect(ambushLootFromRolls(rolls, "bow", false, plain, true)).toEqual([{ itemId: "bow", quantity: 1 }, arrows]);
    expect(ambushLootFromRolls(rolls, "sword", false, plain, true)).toEqual([{ itemId: "broken_sword", quantity: 1 }, arrows]);
    expect(ambushLootFromRolls(rolls, "sword", false, plain, false)).toEqual([{ itemId: "broken_sword", quantity: 1 }]);
    expect(ambushLootFromRolls({ ...rolls, weapon: 0.1 }, "bow", false, plain, true)).toEqual([arrows]);
    expect(ambushLootFromRolls({ ...rolls, weapon: 0.1, arrows: 0.2 }, "bow", false, plain, true)).toEqual([]);
  });

  it("arpoo kunnon vain pudonneelle lähitaisteluaseelle", () => {
    for (const weapon of ["sword", "axe", "spear"] as const) {
      const find = (damage: number) => ambushLootFromRolls({ ...emptyRolls, weapon: 0.099, damage }, weapon, false, plain, false);
      expect(find(0.666)).toEqual([{ itemId: `broken_${weapon}`, quantity: 1 }]);
      expect(find(2 / 3)).toEqual([{ itemId: weapon, quantity: 1 }]);
    }
    expect(ambushWeaponKind({ loadout: "spear" })).toBe("spear");
    expect(ambushWeaponKind({ loadout: "sword_shield", axe: "parta" })).toBe("axe");
    expect(ambushWeaponKind({ loadout: "sword", axe: "karjala" })).toBe("axe");
    expect(ambushWeaponKind({ loadout: "sword_shield" })).toBe("sword");
  });

  it("antaa samalla siemenellä ja syntyindeksillä saman saaliin eikä riipu kutsujärjestyksestä", () => {
    const first = [0, 1, 2].map((index) => ambushLoot(123456789, index, "axe", false, plain, false));
    expect([2, 0, 1].map((index) => ambushLoot(123456789, index, "axe", false, plain, false))).toEqual([first[2], first[0], first[1]]);
    expect([0, 1, 2].map((index) => ambushLoot(123456789, index, "axe", false, plain, false))).toEqual(first);
    expect(() => ambushLoot(1, -1, "sword", false, plain, false)).toThrow(RangeError);
    expect(() => ambushLoot(1, 0.5, "sword", false, plain, false)).toThrow(RangeError);
  });

  it("noudattaa suuressa siemenotoksessa pääluokkien ja alavalintojen osuuksia", () => {
    const counts = { ring: 0, clasp: 0, half: 0, quarter: 0, fishOne: 0, fishTwo: 0, weapon: 0, broken: 0, empty: 0 };
    for (let seed = 0; seed < 20_000; seed++) {
      const drops = ambushLoot(seed, seed % 3, "spear", false, { ...plain, loadout: "spear" }, false);
      if (!drops.length) counts.empty++;
      for (const loot of drops) {
        if (loot.itemId === "bronze_ring") counts.ring++;
        else if (loot.itemId === "bronze_spiral_clasp") counts.clasp++;
        else if (loot.itemId === "broken_bronze_ring_half") counts.half++;
        else if (loot.itemId === "broken_bronze_ring_quarter") counts.quarter++;
        else if (loot.itemId === "spear") counts.weapon++;
        else if (loot.itemId === "broken_spear") { counts.weapon++; counts.broken++; }
        else if (loot.quantity === 1) counts.fishOne++;
        else counts.fishTwo++;
      }
    }
    const total = 20_000;
    expect((counts.ring + counts.clasp) / total).toBeCloseTo(0.1, 1);
    expect(counts.half / total).toBeCloseTo(0.1, 1);
    expect(counts.quarter / total).toBeCloseTo(0.1, 1);
    expect((counts.fishOne + counts.fishTwo) / total).toBeCloseTo(0.2, 1);
    expect(counts.weapon / total).toBeCloseTo(0.1, 1);
    expect(counts.empty / total).toBeCloseTo(0.504, 1);
    expect(counts.broken / counts.weapon).toBeCloseTo(2 / 3, 1);
    expect(counts.ring / (counts.ring + counts.clasp)).toBeCloseTo(0.5, 1);
    expect(counts.fishOne / (counts.fishOne + counts.fishTwo)).toBeCloseTo(0.5, 1);
  });
});

describe("väijyjien joukko", () => {
  const seeds = Array.from({ length: 3000 }, (_, i) => i * 7919 + 13);
  it("2–3 soturia, enintään yksi kilpi ja yksi keihäs, keihäsmiehellä ei kilpeä", () => {
    for (const seed of seeds) {
      const roster = ambushRoster(seed, 8);
      expect(roster.length).toBeGreaterThanOrEqual(2);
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
      const couple = ambushRoster(seed, 8, "couple");
      const trader = ambushRoster(seed, 8, "trader");
      expect(couple.map((l) => l.character)).toEqual(["pohja", "pohja"]);
      expect(trader.map((l) => l.character)).toEqual(["pohja", "pohja"]);
      expect(trader.some((l) => l.bowArrows)).toBe(false);
    }
  });
  it("joukossa voi olla yksi panssaripaidaton jousimies tukena", () => {
    const groups = [0, 0, 0, 0];
    const withArcher = [0, 0, 0, 0];
    for (const seed of seeds) {
      const roster = ambushRoster(seed, 8);
      const archers = roster.filter((member) => member.bowArrows !== undefined);
      groups[roster.length]++;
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
      expect(withArcher[size] / groups[size]).toBeCloseTo(0.35, 1);
    }
  });
  it("noin kolmanneksella sotureista on hansikkaat, molempia värejä; ne vähentävät vahinkoa 5 %", () => {
    const all = seeds.flatMap((s) => ambushRoster(s, 8));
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
    expect(ambushRoster(123456, 8)).toEqual(ambushRoster(123456, 8));
  });
  it("koko valikoima on käytössä: kaikki vartalot, nutut ja aseet esiintyvät", () => {
    const all = seeds.flatMap((s) => ambushRoster(s, 8));
    for (const build of [undefined, "tanakka", "hoikka"]) expect(all.some((l) => l.build === build)).toBe(true);
    for (const tunic of ["vaalea", "tumma"]) expect(all.some((l) => l.tunic === tunic)).toBe(true);
    for (const axe of ["parta", "karjala"]) expect(all.some((l) => l.axe === axe)).toBe(true);
    expect(all.some((l) => l.loadout === "spear")).toBe(true);
    expect(all.some((l) => l.loadout === "sword" && !l.axe)).toBe(true);
    expect(all.some((l) => l.loadout === "sword_shield" && l.axe)).toBe(true);
  });
  it("arpoo 10 000 siemenellä tason mukaiset ryhmät ja varusteet", () => {
    const expected = [
      [0, 0, 0, 0, 0, 0],
      [0, 15, 10, 0, 0, 15],
      [0, 25, 20, 10, 0, 25],
      [0, 35, 25, 15, 10, 40],
      [10, 40, 30, 20, 15, 50],
      [15, 45, 35, 25, 20, 60],
      [20, 50, 40, 30, 30, 70],
      [20, 55, 45, 35, 35, 75],
    ];
    for (let level = 1; level <= 8; level++) {
      let triples = 0, shields = 0, spears = 0, bows = 0, mail = 0, helmets = 0, count = 0;
      let invalid = 0;
      for (let seed = 0; seed < 10000; seed++) {
        const roster = ambushRoster(seed, level);
        if (roster.length < 2) invalid++;
        if (roster.length === 3) {
          triples++;
          if (!roster.some((member) => member.rank <= 2)) invalid++;
        }
        if (level <= 2 && roster.length === 2 && !roster.some(m => m.rank === 0)) invalid++;
        if (roster.filter(m => m.rank === 5).length > 1) invalid++;
        if (level < 7 && roster.filter((member) => member.rank >= 4).length > 1) invalid++;
        if (roster.filter((member) => member.ringMail).length > 1) invalid++;
        for (const member of roster) {
          count++;
          if (member.helmet) helmets++;
          if (member.loadout === "sword_shield") shields++;
          if (member.loadout === "spear") spears++;
          if (member.bowArrows) bows++;
          if (member.ringMail) mail++;
          if (level === 1 && (member.greaves || member.gloves || member.rank > 1)) invalid++;
        }
      }
      expect(invalid).toBe(0);
      const measured = [triples / 100, shields / 100, spears / 100,
        bows / 100, mail / 100, helmets * 100 / count];
      measured.forEach((value, i) => expect(Math.abs(value - expected[level - 1][i])).toBeLessThan(2));
    }
  });

  it("pelastettavilla on aina kaksi tason mukaista ahdistajaa", () => {
    const pairs = ["00", "01", "12", "13", "23", "24", "34", "34"];
    for (let level = 1; level <= 8; level++) {
      const allowed = new Set([pairs[level - 1]]);
      if (level >= 3) allowed.add(pairs[level - 2]);
      if (level === 8) allowed.add("35");
      let invalid = 0;
      for (const kind of ["trader", "couple"] as const) {
        for (let seed = 0; seed < 10000; seed++) {
          const roster = ambushRoster(seed, level, kind);
          if (!allowed.has(roster.map((m) => m.rank).join(""))) invalid++;
          if ((kind === "trader" || level < 5) && roster.some((m) => m.bowArrows)) invalid++;
          if (level === 2 && (roster.filter(m => m.axe).length > 1 || roster.some(m => m.helmet || m.gloves || m.loadout !== "sword"))) invalid++;
          if (level === 3 && roster.filter(m => m.helmet || m.loadout !== "sword").length > 1) invalid++;
          if (level === 4 && roster.filter(m => m.loadout !== "sword").length > 1) invalid++;
          if (level === 1 && roster.some((m) => m.axe || m.helmet || m.gloves || m.ringMail || m.loadout !== "sword")) invalid++;
        }
      }
      expect(invalid).toBe(0);
    }
  });

  it("palkitsee kaadot luokan ja varusteiden mukaan sekä kaikki pelastuneet", () => {
    const base = ambushRoster(1, 1)[0];
    expect(warriorXp(base)).toBe(30);
    expect(warriorXp({ ...base, loadout: "spear" })).toBe(40);
    expect(warriorXp({ ...base, ringMail: true })).toBe(50);
    expect(warriorXp({ ...base, rank: 5, ringMail: true })).toBe(65);
    expect(rescueXp(true, 0)).toBe(40);
    expect([0, 1, 2].map((n) => rescueXp(false, n))).toEqual([0, 20, 40]);
  });

  it("vain puettu suoja voi olla saalista ja kilven saalisosuus säilyy", () => {
    const look: FighterLook = { character: "pohja", loadout: "sword", helmet: true, gloves: "black", greaves: true, ringMail: true };
    const drops = Array.from({ length: 100 }, (_, i) =>
      ambushLootFromRolls({ ...emptyRolls, armour: (i + 0.5) / 100 }, "sword", true, { ...look, loadout: "sword_shield" }, false),
    ).flat().map((entry) => entry.itemId);
    expect(drops).toHaveLength(47);
    expect(drops.filter((id) => id === "round_shield")).toHaveLength(10);
    expect(drops.filter((id) => id === "iron_helmet")).toHaveLength(12);
    expect(drops.filter((id) => id === "leather_gloves_black")).toHaveLength(12);
    expect(drops.filter((id) => id === "iron_greaves")).toHaveLength(8);
    expect(drops.filter((id) => id === "ring_mail")).toHaveLength(5);
    for (const armour of [0, 0.1, 0.22, 0.34, 0.42]) {
      expect(ambushLootFromRolls({ ...emptyRolls, armour }, "sword", false, plain, false)).toEqual([]);
    }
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

describe("lehtikeihäs Pohjan sotureilla", () => {
  it("korvaa osan miekoista, ei muiden aseita, eikä sitä ole ensimmäisellä tasolla", () => {
    let leaf = 0, plain = 0;
    for (let seed = 0; seed < 3000; seed++) {
      for (const w of ambushRoster(seed, 1)) expect(w.leafSpear).toBeUndefined();
      for (const w of ambushRoster(seed, 6)) {
        if (w.leafSpear) { expect(w.axe ?? w.bowArrows).toBeUndefined(); expect(w.loadout).not.toBe("spear"); leaf++; }
        else if (!w.axe && !w.bowArrows && w.loadout !== "spear") plain++;
      }
    }
    expect(leaf / (leaf + plain)).toBeCloseTo(LEAF_SPEAR_CHANCE, 1);
  });

  it("nimetään ja ryöstetään omana aseenaan", () => {
    const look = { character: "pohja", loadout: "sword_shield", leafSpear: true } as const;
    expect(warriorNameKey(look)).toBe("enemy.pohjaLeafShield");
    expect(ambushWeaponKind(look)).toBe("leaf_spear");
    expect(ambushLootFromRolls({ ...emptyRolls, weapon: 0, damage: 0.9 }, "leaf_spear", true, look, false)).toEqual([{ itemId: "leaf_spear", quantity: 1 }]);
    expect(ambushLootFromRolls({ ...emptyRolls, weapon: 0, damage: 0.1 }, "leaf_spear", true, look, false)).toEqual([{ itemId: "broken_spear", quantity: 1 }]);
  });
});
