import { describe, expect, it } from "vitest";
import { MOOSE } from "../hunt/moose";
import { HUNTER_SNEAK_SIGHT_SCALE, sneakSightScale } from "../hunt/senses";
import { allocatePoints, gainXp, heroStats } from "../progression";
import { songSlots } from "../songLogic";
import { attributeRows } from "../ui/heroProgress";
import { HERO_BACKGROUNDS, applyBackground, needsBackground } from "./background";
import { combatLoadout, parseCampaign, serializeCampaign } from "./campaign";
import { newCampaign } from "./storage";

describe("sankarin tausta", () => {
  it("valitaan kerran uuden matkan alussa ja säilyy tallennuksessa", () => {
    for (const background of HERO_BACKGROUNDS) {
      const state = applyBackground(newCampaign(42), background, "female");
      expect(needsBackground(state)).toBe(false);
      expect(state.player).toMatchObject({ background, gender: "female" });
      expect(parseCampaign(serializeCampaign(state))).toEqual(state);
      expect(applyBackground(state, "sage", "male")).toBe(state);
      expect(combatLoadout(state.player.equipment)).not.toBeNull();
    }
  });

  it("näkyy pelaajalle yhtenä pisteenä valitussa ominaisuudessa, muut ovat nollassa", () => {
    const shown = (background: (typeof HERO_BACKGROUNDS)[number]) =>
      attributeRows(applyBackground(newCampaign(42), background, "male").player).map(({ level }) => level);
    expect(shown("warrior")).toEqual([1, 0, 0]);
    expect(shown("hunter")).toEqual([0, 1, 0]);
    expect(shown("sage")).toEqual([0, 0, 1]);
  });

  it("nolla pistettä ei anna mitään etua, ja tausta vahvistaa vain omaa ominaisuuttaan", () => {
    const neutral = { hp: 80, hpMultiplier: 1, weaponMultiplier: 1, regenMultiplier: 1, songGainMultiplier: 1, songEffectMultiplier: 1, initialSongPower: 0 };
    const stats = (background: (typeof HERO_BACKGROUNDS)[number]) => heroStats(applyBackground(newCampaign(42), background, "male").player);
    expect(heroStats(newCampaign(42).player)).toMatchObject(neutral);
    expect(stats("warrior")).toMatchObject({ ...neutral, weaponMultiplier: 1.04 });
    expect(stats("hunter")).toMatchObject({ ...neutral, hp: 82, hpMultiplier: 1.03, regenMultiplier: 1.04 });
    expect(stats("sage")).toMatchObject({ ...neutral, songGainMultiplier: 1.08, songEffectMultiplier: 1.04, initialSongPower: 5 });
  });

  it("piste ei kuulu tasonnousun pisteisiin", () => {
    let state = applyBackground(newCampaign(42), "warrior", "male");
    expect(heroStats(state.player)).toMatchObject({ freePoints: 0, weaponMultiplier: 1.04 });
    state = gainXp(state, 200);
    expect(heroStats(state.player).freePoints).toBe(1);
    state = allocatePoints(state, { strength: 1, resilience: 0, will: 0 });
    expect(heroStats(state.player).freePoints).toBe(0);
    expect(parseCampaign(serializeCampaign(state))).toEqual(state);
    // Ylimääräinen piste ilman taustaa ei kelpaa.
    const { background: _, ...rest } = state.player;
    expect(parseCampaign(JSON.stringify({ ...state, player: rest }))).toBeNull();
  });

  it("vain tietäjän opissa on suolaulu valmiina, ja ennen taustoja alkanut matka säilyttää sen", () => {
    const slots = (background: typeof HERO_BACKGROUNDS[number]) => songSlots(applyBackground(newCampaign(1), background, "male").engine.flags);
    expect(slots("sage")[0]).toBe("bog");
    expect(slots("warrior")).toEqual([null, null, null, null, null]);
    expect(slots("hunter")[0]).toBeNull();
    expect(songSlots(newCampaign(1).engine.flags)[0]).toBe("bog");
    // Myöhemmin opittu laulu ei vie suolaulun paikkaa.
    expect(songSlots({ "song.bog.unknown": true, "song.heal.learned": true })).toEqual([null, "heal", null, null, null]);
  });

  it("metsästäjä pääsee hiipien lähemmäs, ja tossut tekevät muutoksen", () => {
    const { equipment, weaponQuickSlots, inventory } = applyBackground(newCampaign(3), "hunter", "male").player;
    expect(equipment).toMatchObject({ mainHand: "spear", offHand: null, feet: "hunter_shoes" });
    expect(weaponQuickSlots).toEqual(["spear", "sword", null, null, "bow"]);
    expect(inventory.stacks.map(({ itemId }) => itemId)).toContain("sword");
    expect(HUNTER_SNEAK_SIGHT_SCALE).toBe(0.55);
    expect(MOOSE.sight * sneakSightScale("hunter")).toBeLessThan(MOOSE.sight * sneakSightScale(true));
    expect(sneakSightScale(false)).toBe(1);
  });
});
