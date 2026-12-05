import { describe, expect, it } from "vitest";
import { createCampaign, parseCampaign, serializeCampaign, type CampaignState } from "./campaign";
import { mapCell } from "./domain";
import {
  HUNT_RULES, advanceHuntGrounds, ensureHuntGrounds, huntCycleAt, isHuntInstance, removeHuntGround,
  HEALING_ESKER_ID, huntTipAvailable, revealEsker, revealHuntTip,
} from "./huntGrounds";
import { chebyshev } from "./placement";
import { generateMap } from "./generator";
import { discoverVisibleSites, mapSiteDefinition, mapSiteDisplay } from "./sites";
import { newCampaign } from "./storage";
import { WORLD_MINUTES_PER_DAY, mapCellVisibility } from "./uiState";

const hunts = (state: CampaignState) => state.world.siteInstances.filter((site) => site.kind === "hunt");
const days = (n: number) => n * WORLD_MINUTES_PER_DAY;

/** Muut paikkainstanssit, markkina mukaan lukien. */
function otherSites(state: CampaignState, exceptId: string) {
  return state.world.siteInstances.filter((i) => i.id !== exceptId);
}

describe("hirviapajat (harju)", () => {
  it("alussa on tasan yksi erillinen hirviapaja, ei koskaan suolla; se avaa harjun", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const generated = generateMap(seed);
      const state = newCampaign(seed);
      const eskers = state.world.siteInstances.filter((site) => site.kind === "esker");
      expect(eskers).toHaveLength(1);
      for (const h of eskers) {
        expect(mapCell(generated.map, h.x, h.y)?.terrainId).not.toBe("bog");
        expect(mapSiteDefinition(h.id, [h])).toMatchObject({ sceneId: "esker", lifetime: "temporary" });
        for (const other of otherSites(state, h.id)) expect(chebyshev(h, other)).toBeGreaterThanOrEqual(HUNT_RULES.minSiteDistance);
      }
    }
  }, 15_000);

  it("tietäjä paljastaa erillisen tehtäväharjun, jonka voi pyytää uudelleen ja joka ei vanhene", () => {
    const state = newCampaign(42);
    const natural = state.world.siteInstances.find((site) => site.kind === "esker")!;
    const next = revealEsker(state, true)!;
    expect(next.world.siteInstances.filter((site) => site.kind === "esker")).toHaveLength(2);
    expect(next.world.knownSiteIds).toContain(HEALING_ESKER_ID);
    expect(revealEsker(next, true)).toEqual(next);
    const later = advanceHuntGrounds({ ...next, world: { ...next.world, worldMinutes: days(200) } });
    expect(later.world.siteInstances.some((site) => site.id === natural.id)).toBe(true);
    expect(later.world.siteInstances.some((site) => site.id === HEALING_ESKER_ID)).toBe(true);
    expect(hunts(later)).toHaveLength(HUNT_RULES.maxActive);
    const used = removeHuntGround(later, HEALING_ESKER_ID);
    const again = revealEsker(used, true)!;
    expect(again.world.siteInstances.filter((site) => site.id === HEALING_ESKER_ID)).toHaveLength(1);
    expect(again.world.knownSiteIds).toContain(HEALING_ESKER_ID);
  });

  it("tavallinen harjuvihje käyttää olemassa olevaa harjua eikä luo toista", () => {
    const state = newCampaign(20);
    const next = revealEsker(state)!;
    expect(next.world.siteInstances).toEqual(state.world.siteInstances);
    expect(next.world.knownSiteIds).toContain(state.world.siteInstances.find((site) => site.kind === "esker")!.id);
  });

  it("emännän 25 prosentin kuukausiarpa ja valinnan saatavuus täsmäävät myös ilman vanhoja apajia", () => {
    const base = newCampaign(11);
    const empty = { ...base, world: { ...base.world, siteInstances: base.world.siteInstances.filter((site) => !isHuntInstance(site)) } };
    let created = 0;
    for (let moon = 0; moon < 100; moon++) {
      const state = { ...empty, world: { ...empty.world, worldMinutes: days(moon * 28) } };
      const next = revealHuntTip(state, 0.25);
      expect(huntTipAvailable(state, 0.25)).toBe(next !== null);
      // Saatavuusvertailu kattaa jokaisen kuun; determinismin uusinta riittää joka kymmenennellä.
      if (moon % 10 === 0) expect(revealHuntTip(state, 0.25)).toEqual(next);
      if (next) {
        created++;
        expect(next.world.siteInstances.filter((site) => site.kind === "esker")).toHaveLength(1);
      }
    }
    expect(created).toBeGreaterThan(12);
    expect(created).toBeLessThan(38);
  }, 15_000);
});

describe("metsästysapajat uudella matkalla", () => {
  it("200 siementä: 2–4 apajaa, kelvollisessa maastossa eikä toisen paikan vieressä", () => {
    const counts = new Set<number>();
    for (let seed = 1; seed <= 200; seed++) {
      const state = newCampaign(seed);
      const generated = generateMap(seed);
      const list = hunts(state);
      counts.add(list.length);
      expect(list.length).toBeGreaterThanOrEqual(HUNT_RULES.initial[0]);
      expect(list.length).toBeLessThanOrEqual(HUNT_RULES.initial[1]);
      expect(state.world.huntCycle).toBe(0);
      for (const h of list) {
        const cell = mapCell(generated.map, h.x, h.y)!;
        expect(HUNT_RULES.terrains).toContain(cell.terrainId);
        expect(cell.siteId).toBeUndefined();
        expect(chebyshev(h, generated.start)).toBeGreaterThanOrEqual(HUNT_RULES.minHeroDistance);
        for (const other of otherSites(state, h.id)) expect(chebyshev(h, other)).toBeGreaterThanOrEqual(HUNT_RULES.minSiteDistance);
      }
    }
    expect([...counts].sort()).toEqual([2, 3, 4]);
  }, 15_000);

  it("apajat eivät ole tunnettuja eivätkä näy alussa", () => {
    const state = newCampaign(42);
    for (const h of hunts(state)) {
      expect(state.world.knownSiteIds).not.toContain(h.id);
      const display = mapSiteDisplay(h.id, { active: true, known: false, cellVisibility: "remembered" }, state.world.siteInstances);
      expect(display).toBe("hidden");
    }
  });

  it("apaja avaa erämaan ja säilyy tallennuksen läpi", () => {
    const state = newCampaign(9);
    const h = hunts(state)[0];
    expect(mapSiteDefinition(h.id, state.world.siteInstances)?.sceneId).toBe("wilds");
    const loaded = parseCampaign(serializeCampaign(state))!;
    expect(hunts(loaded)).toEqual(hunts(state));
    expect(loaded.world.huntCycle).toBe(0);
  });

  it("vanha tallennus saa alkuapajat kerran, ilman kuluneiden jaksojen ryöppyä", () => {
    const old = { ...createCampaign({ worldSeed: 77 }), world: { ...createCampaign({ worldSeed: 77 }).world, worldMinutes: days(65) } };
    const done = ensureHuntGrounds(old);
    expect(hunts(done).length).toBeGreaterThanOrEqual(HUNT_RULES.initial[0]);
    expect(hunts(done).length).toBeLessThanOrEqual(HUNT_RULES.initial[1]);
    expect(done.world.huntCycle).toBe(3);
    expect(ensureHuntGrounds(done)).toBe(done);
    expect(advanceHuntGrounds(done)).toBe(done);
  });
});

describe("apajan löytäminen", () => {
  it("tutkitullakin alueella apaja paljastuu vasta viereisestä ruudusta, myös viistoon", () => {
    const state = newCampaign(5);
    const map = generateMap(5).map;
    const h = hunts(state)[0];
    const far = { x: h.x + 2, y: h.y };
    expect(discoverVisibleSites(map, [], far, state.world.siteInstances)).not.toContain(h.id);
    expect(mapSiteDisplay(h.id, { active: true, known: false, cellVisibility: mapCellVisibility(true, far, h) }, state.world.siteInstances)).toBe("hidden");
    const diagonal = { x: h.x + 1, y: h.y + 1 };
    expect(discoverVisibleSites(map, [], diagonal, state.world.siteInstances)).toContain(h.id);
    expect(mapSiteDisplay(h.id, { active: true, known: false, cellVisibility: mapCellVisibility(true, diagonal, h) }, state.world.siteInstances)).toBe("normal");
  });
});

describe("apajien uusiutuminen", () => {
  it("20 päivän välein syntyy yksi uusi apaja, joka ei ole tunnettu eikä sankarin vieressä", () => {
    let state = newCampaign(3);
    const before = hunts(state).length;
    state = { ...state, world: { ...state.world, worldMinutes: days(19.9) } };
    expect(advanceHuntGrounds(state)).toBe(state);
    state = { ...state, world: { ...state.world, worldMinutes: days(20) } };
    const after = advanceHuntGrounds(state);
    expect(hunts(after).length).toBe(Math.min(before + 1, HUNT_RULES.maxActive));
    expect(after.world.huntCycle).toBe(1);
    const fresh = hunts(after).find((h) => h.id === "hunt-c1")!;
    expect(fresh).toBeDefined();
    expect(after.world.knownSiteIds).not.toContain(fresh.id);
    expect(chebyshev(fresh, { x: after.world.x, y: after.world.y })).toBeGreaterThanOrEqual(HUNT_RULES.minHeroDistance);
    for (const other of otherSites(after, fresh.id)) expect(chebyshev(fresh, other)).toBeGreaterThanOrEqual(HUNT_RULES.minSiteDistance);
  });

  it("neljän apajan kartalla vanhin väistyy uuden tieltä", () => {
    let state = newCampaign(11);
    // Täytetään neljään ajamalla jaksoja.
    for (let d = 20; hunts(state).length < HUNT_RULES.maxActive; d += 20) {
      state = advanceHuntGrounds({ ...state, world: { ...state.world, worldMinutes: days(d) } });
    }
    const oldest = hunts(state)[0];
    state = { ...state, world: { ...state.world, knownSiteIds: [...state.world.knownSiteIds, oldest.id] } };
    const cycle = state.world.huntCycle;
    const next = advanceHuntGrounds({ ...state, world: { ...state.world, worldMinutes: days((cycle + 1) * 20) } });
    expect(hunts(next).length).toBe(HUNT_RULES.maxActive);
    expect(hunts(next).some((h) => h.id === oldest.id)).toBe(false);
    expect(next.world.knownSiteIds).not.toContain(oldest.id);
    expect(hunts(next).at(-1)!.id).toBe(`hunt-c${cycle + 1}`);
  });

  it("vanhan tallennuksen yli neljä apajaa rajataan heti vanhimmat poistamalla", () => {
    const base = newCampaign(11);
    let state = base;
    for (let cycle = 1; cycle <= 6; cycle++) {
      state = advanceHuntGrounds({ ...state, world: { ...state.world, worldMinutes: days(cycle * 20) } });
    }
    const legacyHunts = [
      { id: "hunt-legacy-1", kind: "hunt" as const, x: 0, y: 0, archer: false },
      { id: "hunt-legacy-2", kind: "hunt" as const, x: 1, y: 0, archer: false },
      ...hunts(state),
    ];
    const legacy = {
      ...state,
      world: {
        ...state.world,
        siteInstances: [...state.world.siteInstances.filter((i) => !isHuntInstance(i)), ...legacyHunts],
        knownSiteIds: [...state.world.knownSiteIds, "hunt-legacy-1", "hunt-legacy-2"],
      },
    };

    const capped = advanceHuntGrounds(legacy);
    expect(hunts(capped)).toEqual(legacyHunts.slice(-HUNT_RULES.maxActive));
    expect(capped.world.knownSiteIds).not.toContain("hunt-legacy-1");
    expect(capped.world.knownSiteIds).not.toContain("hunt-legacy-2");
    expect(capped.world.huntCycle).toBe(legacy.world.huntCycle);
  });

  it("jakson laskenta: päivät 0–19 jakso 0, päivä 20 jakso 1", () => {
    expect(huntCycleAt(0)).toBe(0);
    expect(huntCycleAt(days(19.99))).toBe(0);
    expect(huntCycleAt(days(20))).toBe(1);
    expect(huntCycleAt(days(41))).toBe(2);
  });
});

describe("kertakäyttö", () => {
  it("apajalle meneminen poistaa sen kartalta ja pelaajan tiedosta", () => {
    let state = newCampaign(8);
    const h = hunts(state)[0];
    state = { ...state, world: { ...state.world, knownSiteIds: [h.id] } };
    const used = removeHuntGround(state, h.id);
    expect(used.world.siteInstances.some((i) => i.id === h.id)).toBe(false);
    expect(used.world.knownSiteIds).toEqual([]);
    expect(used.world.siteInstances.filter((i) => !isHuntInstance(i))).toEqual(state.world.siteInstances.filter((i) => !isHuntInstance(i)));
    // Pihaa tai leiriä ei voi poistaa tällä.
    expect(removeHuntGround(used, "yard")).toBe(used);
  });
});
