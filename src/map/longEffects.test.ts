// Pitkäkestoiset efektit: kesto, paikat, tallennus ja muuntimet (Ukon siunaus, 2026-11-22).
import { describe, expect, it } from "vitest";
import { createCampaign, parseCampaign, serializeCampaign, type CampaignState } from "./campaign";
import {
  LONG_EFFECT_SLOTS,
  POHJA_BREATH_DAYS,
  UKKO_BLESSING_DAYS,
  UKKO_BLESSING_STAMINA,
  activeLongEffects,
  addCurse,
  longEffectDaysLeft,
  longEffectModifiers,
  parseLongEffects,
  tryAddLongEffect,
} from "./longEffects";
import { applyCampaignStatModifiers, applyMapToSceneTransition, createMapToSceneTransition } from "./transition";
import { WORLD_MINUTES_PER_DAY } from "./uiState";
import { hpTick } from "../combat";
import { baseStats, effectiveStats, type Modifier } from "../stats";

const at = (state: CampaignState, minutes: number): CampaignState => ({ ...state, world: { ...state.world, worldMinutes: minutes } });

describe("pitkäkestoiset efektit", () => {
  it("Ukon siunaus kestää 15 pelipäivää ja loppuu sen jälkeen", () => {
    const start = at(createCampaign(), 10);
    const blessed = tryAddLongEffect(start, "ukko_blessing")!;
    expect(activeLongEffects(blessed).map((e) => e.id)).toEqual(["ukko_blessing"]);
    expect(longEffectDaysLeft(blessed.player.effects[0], 10)).toBe(UKKO_BLESSING_DAYS);
    const almost = at(blessed, 10 + (UKKO_BLESSING_DAYS - 0.5) * WORLD_MINUTES_PER_DAY);
    expect(activeLongEffects(almost)).toHaveLength(1);
    expect(longEffectDaysLeft(almost.player.effects[0], almost.world.worldMinutes)).toBe(1);
    expect(activeLongEffects(at(blessed, 10 + UKKO_BLESSING_DAYS * WORLD_MINUTES_PER_DAY))).toEqual([]);
  });

  it("sama efekti uudelleen alkaa alusta eikä vie toista paikkaa", () => {
    const first = tryAddLongEffect(at(createCampaign(), 0), "ukko_blessing")!;
    const later = tryAddLongEffect(at(first, 5 * WORLD_MINUTES_PER_DAY), "ukko_blessing")!;
    expect(later.player.effects).toEqual([{ id: "ukko_blessing", until: (5 + UKKO_BLESSING_DAYS) * WORLD_MINUTES_PER_DAY }]);
  });

  it("paikkoja on kolme; loppuneet efektit siivotaan pois tallennuksesta", () => {
    expect(LONG_EFFECT_SLOTS).toBe(3);
    const old = { ...createCampaign(), player: { ...createCampaign().player, effects: [{ id: "ukko_blessing" as const, until: 5 }] } };
    const renewed = tryAddLongEffect(at(old, 100), "ukko_blessing")!;
    expect(renewed.player.effects).toHaveLength(1);
    expect(renewed.player.effects[0].until).toBeGreaterThan(100);
  });

  it("antaa kestävyyden ylärajaan +20 ja summautuu nälän rangaistukseen", () => {
    const blessed = tryAddLongEffect(at(createCampaign(), 0), "ukko_blessing")!;
    expect(longEffectModifiers(blessed)).toEqual([{ id: "long-effect:ukko_blessing:maxStamina", stat: "maxStamina", add: UKKO_BLESSING_STAMINA }]);
    const base = { maxHp: 100, maxStamina: 100, staminaRegen: 1, hpRegenBonus: 0, power: 10, moveSpeed: 3, damageTaken: 1, damageDealt: 1, turnSpeed: 360, reaction: 0.3 };
    const actor = { base, mods: [] as Modifier[], stats: effectiveStats(base, [], 0), hp: 100, stamina: 100 };
    applyMapToSceneTransition(actor, createMapToSceneTransition("clearing", "battle", 30));   // nälkä −20 %
    applyCampaignStatModifiers(actor, blessed);
    expect(actor.stats.maxStamina).toBe(75 * 0.8 + UKKO_BLESSING_STAMINA);
    // Idempotentti: uusi kutsu ei pinoa, ja efektin loputtua muunnin poistuu.
    applyCampaignStatModifiers(actor, blessed);
    expect(actor.stats.maxStamina).toBe(80);
    applyCampaignStatModifiers(actor, at(blessed, 99 * WORLD_MINUTES_PER_DAY));
    expect(actor.stats.maxStamina).toBe(60);
    expect(actor.stamina).toBe(60);
  });

  it("tallentuu ja latautuu; vanha tallennus ilman kenttää ja roskamerkinnät eivät kaada latausta", () => {
    const blessed = tryAddLongEffect(at(createCampaign(), 3), "ukko_blessing")!;
    expect(parseCampaign(serializeCampaign(blessed))?.player.effects).toEqual(blessed.player.effects);
    const legacy = JSON.parse(serializeCampaign(createCampaign()));
    delete legacy.player.effects;
    expect(parseCampaign(legacy)?.player.effects).toEqual([]);
    expect(parseLongEffects([{ id: "nope", until: 5 }, { id: "ukko_blessing", until: -1 }, "x", { id: "ukko_blessing", until: 9 }, { id: "ukko_blessing", until: 12 }]))
      .toEqual([{ id: "ukko_blessing", until: 9 }]);
    expect(parseLongEffects("roskaa")).toEqual([]);
  });

  it("Pohjan Heikko Henkäys: −20 % tehdystä vahingosta 20 päiväksi, uusi osuma aloittaa keston alusta", () => {
    const cursed = addCurse(at(createCampaign(), 0), "pohja_breath");
    expect(cursed.player.effects).toEqual([{ id: "pohja_breath", until: POHJA_BREATH_DAYS * WORLD_MINUTES_PER_DAY }]);
    expect(longEffectModifiers(cursed)).toEqual([{ id: "long-effect:pohja_breath:damageDealt", stat: "damageDealt", mul: 0.8 }]);
    const again = addCurse(at(cursed, 3 * WORLD_MINUTES_PER_DAY), "pohja_breath");
    expect(again.player.effects).toEqual([{ id: "pohja_breath", until: (3 + POHJA_BREATH_DAYS) * WORLD_MINUTES_PER_DAY }]);
    const base = { maxHp: 100, maxStamina: 100, staminaRegen: 1, hpRegenBonus: 0, power: 10, moveSpeed: 3, damageTaken: 1, damageDealt: 1, turnSpeed: 360, reaction: 0.3 };
    const actor = { base, mods: [] as Modifier[], stats: effectiveStats(base, [], 0), hp: 100, stamina: 100 };
    applyCampaignStatModifiers(actor, cursed);
    expect(actor.stats.damageDealt).toBeCloseTo(0.8);
    expect(actor.stats.power).toBe(10);
  });

  it("kirous tarttuu täysiinkin paikkoihin syrjäyttämällä vanhimman siunauksen", () => {
    // Tunnettuja siunauksia on vasta yksi, joten täydet paikat tehdään kolmella samalla merkinnällä.
    const crowded = at({ ...createCampaign(), player: { ...createCampaign().player, effects: [
      { id: "ukko_blessing" as const, until: 500 }, { id: "ukko_blessing" as const, until: 600 }, { id: "ukko_blessing" as const, until: 700 },
    ] } }, 0);
    const out = addCurse(crowded, "pohja_breath");
    expect(out.player.effects.map((effect) => effect.id)).toContain("pohja_breath");
    expect(activeLongEffects(out).length).toBeLessThanOrEqual(LONG_EFFECT_SLOTS);
  });

  it("sydänliemi nopeuttaa palautumista päivän ja koiran siunaus nostaa elämää kolme päivää", () => {
    const start = at(createCampaign(), 0);
    const both = tryAddLongEffect(tryAddLongEffect(start, "heart_broth")!, "dog_friend")!;
    const base = baseStats("hero"), stats = effectiveStats(base, longEffectModifiers(both), 0);
    expect(stats).toMatchObject({ hpRegenBonus: 2, staminaRegen: base.staminaRegen + 2, maxHp: base.maxHp + 10 });
    expect(hpTick(50, 100, 10, 1, stats.hpRegenBonus)).toBeCloseTo(53);
    expect(activeLongEffects(at(both, 1.01 * WORLD_MINUTES_PER_DAY)).map((e) => e.id)).toEqual(["dog_friend"]);
    expect(activeLongEffects(at(both, 3.01 * WORLD_MINUTES_PER_DAY))).toEqual([]);
  });
});
