import { describe, expect, it } from "vitest";
import { baseStats } from "../stats";
import { SCENE_IDS } from "../app/route";
import { initCampaignStore, newlyKnownSceneSiteIds } from "../engine/store";
import { createCampaign } from "./campaign";
import { allocatePoints, gainXp } from "../progression";
import { addCurse } from "./longEffects";
import {
  SCENE_RETURN_STORAGE_KEY,
  applyCampaignStatModifiers,
  applyMapToSceneTransition,
  campaignSatiety,
  consumeSceneReturn,
  parseSceneReturn,
  createSceneReturn,
  createMapToSceneTransition,
  saveSceneReturn,
  satietyPenalty,
} from "./transition";

function actor() {
  const base = baseStats("hero");
  return { base, mods: [], stats: { ...base }, hp: base.maxHp, stamina: base.maxStamina };
}

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

describe("2D- ja 3D-kohtauksen siirtymä", () => {
  it("pitää poikkeuksellisen pienet säätöarvot pelattavina myös nääntyneenä", () => {
    const hero = actor();
    hero.base.maxHp = 10;
    hero.base.maxStamina = 10;
    applyMapToSceneTransition(hero, createMapToSceneTransition("clearing", "battle", 0));
    applyCampaignStatModifiers(hero, createCampaign());
    expect(hero.stats).toMatchObject({ maxHp: 1, maxStamina: 1 });
  });

  it("ei rankaise ystävällisessä kohtauksessa kylläisyydestä riippumatta", () => {
    expect(satietyPenalty(0, "friendly")).toBe(0);
    expect(createMapToSceneTransition("yard", "friendly", 0)).toMatchObject({
      maxHpPenalty: 0,
      maxStaminaPenalty: 0,
    });
    expect(createMapToSceneTransition("lakeside", "friendly", 0)).toMatchObject({
      scene: "lakeside",
      maxHpPenalty: 0,
      maxStaminaPenalty: 0,
    });
  });

  it("käyttää taistelun rajatapauksissa arvoja 50, 49 ja 0 oikein", () => {
    expect(satietyPenalty(50, "battle")).toBe(0);
    expect(satietyPenalty(49, "battle")).toBe(20);
    expect(satietyPenalty(1, "battle")).toBe(20);
    expect(satietyPenalty(0, "battle")).toBe(40);
  });

  it("alentaa sekä nykyiset että enimmäisarvot ja on idempotentti", () => {
    const hero = actor();
    const entry = createMapToSceneTransition("clearing", "battle", 20);
    applyMapToSceneTransition(hero, entry);
    applyMapToSceneTransition(hero, entry);
    expect(hero.stats.maxHp).toBe(80);
    expect(hero.stats.maxStamina).toBe(80);
    expect(hero.hp).toBe(80);
    expect(hero.stamina).toBe(80);
    expect(hero.mods).toHaveLength(2);
  });

  it("lukitsee nääntyneen arvot 40 prosenttia alemmas", () => {
    const hero = actor();
    applyMapToSceneTransition(hero, createMapToSceneTransition("homestead", "battle", 0));
    expect(hero.stats.maxHp).toBe(60);
    expect(hero.stats.maxStamina).toBe(60);
  });

  it("laskee nälän tason ja sitkeyden päälle, säilyttää haavat ja antaa nousun vain kerran", () => {
    const hero = actor();
    const start = createCampaign();
    applyMapToSceneTransition(hero, createMapToSceneTransition("ambush", "battle", 30));
    applyCampaignStatModifiers(hero, start);
    expect(hero.stats).toMatchObject({ maxHp: 64, maxStamina: 60 });
    hero.hp = 34;
    hero.stamina = 10;
    const advanced = allocatePoints(gainXp(start, 3240), { strength: 0, resilience: 7, will: 0 });
    applyCampaignStatModifiers(hero, advanced);
    applyCampaignStatModifiers(hero, advanced);
    expect(hero.stats).toMatchObject({ maxHp: 118, maxStamina: 88 });
    expect(hero.stats.staminaRegen).toBeCloseTo(1.28);
    expect(hero.hp).toBe(88);
    expect(hero.stamina).toBe(38);
  });

  it("yhdistää aseiden vahingon kiroukseen kerran ja soveltaa nälän voimakerrointa vain lähitaisteluun", () => {
    const hero = actor();
    const state = allocatePoints(gainXp(createCampaign(), 3240), { strength: 7, resilience: 0, will: 0 });
    state.player.satiety = 0;
    const cursed = addCurse(state, "pohja_breath");
    applyCampaignStatModifiers(hero, cursed);
    applyCampaignStatModifiers(hero, cursed);
    expect(hero.stats.damageDealt).toBeCloseTo(1.28 * 0.8);
    expect(hero.stats.power).toBe(12);
  });

  it("luo tyhjän, tyypitetyn paluukuorman tulevia palkintoja varten", () => {
    expect(createSceneReturn("clearing")).toEqual({
      schemaVersion: 1,
      scene: "clearing",
      rewards: [],
    });
  });

  it("ohittaa edellisen matkan 3D-paluun uusilla XP-rajoilla", () => {
    const storage = memoryStorage();
    storage.setItem("laulun-miekka.scene-return.v2", JSON.stringify(createSceneReturn("clearing")));
    expect(consumeSceneReturn(storage)).toBeNull();
  });

  it("kuljettaa tyhjän paluukuorman sivunlatauksen yli ja kuluttaa sen kerran", () => {
    const storage = memoryStorage();
    const payload = createSceneReturn("clearing");
    expect(saveSceneReturn(payload, storage)).toBe(true);
    expect(consumeSceneReturn(storage)).toEqual(payload);
    expect(consumeSceneReturn(storage)).toBeNull();
  });

  it("hylkää ja kuluttaa rikkinäisen paluukuorman", () => {
    const storage = memoryStorage();
    storage.setItem(SCENE_RETURN_STORAGE_KEY, "{rikki");
    expect(consumeSceneReturn(storage)).toBeNull();
    expect(consumeSceneReturn(storage)).toBeNull();
  });

  it("hylkää väärän skeeman ja epäkelvon palkinnon", () => {
    const wrongSchema = memoryStorage();
    wrongSchema.setItem(SCENE_RETURN_STORAGE_KEY, JSON.stringify({
      schemaVersion: 2, scene: "clearing", rewards: [],
    }));
    expect(consumeSceneReturn(wrongSchema)).toBeNull();

    const badReward = memoryStorage();
    badReward.setItem(SCENE_RETURN_STORAGE_KEY, JSON.stringify({
      schemaVersion: 1, scene: "clearing", rewards: [{ itemId: "food", quantity: 0 }],
    }));
    expect(consumeSceneReturn(badReward)).toBeNull();
  });

  it("lukee uuden kylläisyyden ja muuntaa vanhan hunger-kentän", () => {
    expect(campaignSatiety({ satiety: 72 })).toBe(72);
    expect(campaignSatiety({ hunger: 28 })).toBe(72);
    expect(campaignSatiety({})).toBe(100);
  });
});

describe("poistumissuunta paluukuoressa", () => {
  it("hyväksyy sepän pajan paluun kartalle", () => {
    expect(parseSceneReturn({ schemaVersion: 1, scene: "smithy", rewards: [], exitDir: "s" }))
      .toEqual({ schemaVersion: 1, scene: "smithy", rewards: [], exitDir: "s" });
  });

  it("hyväksyy jokaisen reitin kohtauksen, myös väijytyksen (paon suunta ei saa pudota)", () => {
    for (const scene of SCENE_IDS) expect(parseSceneReturn({ schemaVersion: 1, scene, rewards: [] })?.scene).toBe(scene);
    expect(parseSceneReturn({ schemaVersion: 1, scene: "ambush", rewards: [], exitDir: "s" })?.exitDir).toBe("s");
    expect(parseSceneReturn({ schemaVersion: 1, scene: "nowhere", rewards: [] })).toBeNull();
  });

  it("säilyttää kelvollisen exitDirin ja pudottaa tuntemattoman", () => {
    expect(createSceneReturn("wilds", { exitDir: "e" })).toEqual({ schemaVersion: 1, scene: "wilds", rewards: [], exitDir: "e" });
    expect(parseSceneReturn({ schemaVersion: 1, scene: "wilds", rewards: [], exitDir: "n" })?.exitDir).toBe("n");
    const bad = parseSceneReturn({ schemaVersion: 1, scene: "wilds", rewards: [], exitDir: "up" });
    expect(bad).toEqual({ schemaVersion: 1, scene: "wilds", rewards: [] });
  });
  it("kulkee tallennuksen läpi", () => {
    const storage = memoryStorage();
    saveSceneReturn(createSceneReturn("yard", { exitDir: "s" }), storage);
    expect(consumeSceneReturn(storage)?.exitDir).toBe("s");
  });
});

describe("3D-käynnillä paljastuneet karttapaikat", () => {
  it("vie tehtävälokin kohteen kertaluontoisesti kartalle yhdessä uusien paikkojen kanssa", () => {
    const storage = memoryStorage();
    const payload = createSceneReturn("lakeside", { focusSiteId: "cairn-b", revealedSiteIds: ["cairn-b"] });
    expect(saveSceneReturn(payload, storage)).toBe(true);
    expect(consumeSceneReturn(storage)).toEqual({
      schemaVersion: 1, scene: "lakeside", rewards: [], focusSiteId: "cairn-b", revealedSiteIds: ["cairn-b"],
    });
    expect(consumeSceneReturn(storage)).toBeNull();
    expect(parseSceneReturn({ ...payload, focusSiteId: "../cairn-b" })).not.toHaveProperty("focusSiteId");
  });
  it("vie kartalle vain onnistuneesti tallennetut uudet paikat ja kuluttaa vihjeen kerran", () => {
    let canSave = false;
    const store = initCampaignStore(createCampaign({ knownSiteIds: ["yard"] }), () => canSave);
    const reveal = (id: string) => store.update((state) => ({
      ...state, world: { ...state.world, knownSiteIds: [...state.world.knownSiteIds, id] },
    }));
    expect(reveal("lakeside").ok).toBe(false);
    canSave = true;
    reveal("smithy");
    reveal("cairn-b");

    const storage = memoryStorage();
    saveSceneReturn(createSceneReturn("yard", { exitDir: "e", revealedSiteIds: newlyKnownSceneSiteIds() }), storage);
    expect(consumeSceneReturn(storage)).toEqual({
      schemaVersion: 1, scene: "yard", rewards: [], exitDir: "e", revealedSiteIds: ["smithy", "cairn-b"],
    });
    expect(consumeSceneReturn(storage)).toBeNull();

    initCampaignStore(store.get(), () => true);
    expect(newlyKnownSceneSiteIds()).toEqual([]);
  });

  it("pudottaa epäkelvot ja toistuvat tunnisteet samalla kun palkinnot ja polunsuun suunta säilyvät", () => {
    const rewards = [{ itemId: "food", quantity: 1 }];
    expect(parseSceneReturn({
      schemaVersion: 1, scene: "yard", rewards, exitDir: "e",
      revealedSiteIds: ["smithy", "", 4, "smithy", "cairn-b", "a".repeat(81)],
    })).toEqual({
      schemaVersion: 1, scene: "yard", rewards, exitDir: "e", revealedSiteIds: ["smithy", "cairn-b"],
    });
    expect(parseSceneReturn({ schemaVersion: 1, scene: "yard", rewards, revealedSiteIds: "smithy" }))
      .toEqual({ schemaVersion: 1, scene: "yard", rewards });
  });
});
