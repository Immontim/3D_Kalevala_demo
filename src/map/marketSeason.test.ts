import { describe, expect, it } from "vitest";
import { numberWord } from "../numberWords";
import { parseCampaign, serializeCampaign, type CampaignState } from "./campaign";
import { generateMap } from "./generator";
import { advanceHuntGrounds } from "./huntGrounds";
import { journeyFeature, marketReserve } from "./journeyFeature";
import { MARKET_SEASON, marketAt, marketDaysLeft, marketGuests, marketNews, marketRoll } from "./marketSeason";
import { MARKET_MOVE, advanceMarket } from "./marketSite";
import { atDay, atMarket } from "./marketTestKit";
import { chebyshev, isSeaShoreCell } from "./placement";
import { revealSiteOnMap } from "./reveal";
import { newCampaign } from "./storage";
import { sellerStock } from "../marketTradeStock";
import { WORLD_MINUTES_PER_DAY } from "./uiState";

const within = (value: number, [min, max]: readonly [number, number]) => value >= min && value <= max;
const marketOf = (state: CampaignState) => state.world.siteInstances.find(({ kind }) => kind === "market");

describe("rantamarkkinan aikataulu", () => {
  it("aukeaa, kestää ja pitää tauon omistajan rajoissa", () => {
    const seen = { firstOpen: new Set<number>(), open: new Set<number>(), pause: new Set<number>() };
    for (let seed = 1; seed <= 300; seed++) {
      let closed = 0;
      for (let round = 0; round < 6; round++) {
        const now = marketAt(seed, closed * WORLD_MINUTES_PER_DAY);
        expect(now.round).toBe(round);
        const pause = now.openDay - closed, length = now.closeDay - now.openDay;
        seen[round === 0 ? "firstOpen" : "pause"].add(pause);
        seen.open.add(length);
        for (const source of ["peddler", "couple", "folk"] as const) {
          expect(within(now.newsDay[source] - now.openDay, MARKET_SEASON.news[source])).toBe(true);
        }
        expect(marketAt(seed, now.openDay * WORLD_MINUTES_PER_DAY).open).toBe(true);
        expect(marketAt(seed, (now.openDay - 0.01) * WORLD_MINUTES_PER_DAY).open).toBe(false);
        closed = now.closeDay;
      }
    }
    for (const key of ["firstOpen", "open", "pause"] as const) {
      expect([Math.min(...seen[key]), Math.max(...seen[key])]).toEqual([...MARKET_SEASON[key]]);
    }
  });

  it("levittää tiedon ensin kauppiaille, sitten pareille ja viimeisenä taloihin", () => {
    const state = newCampaign(42);
    const news = (at: CampaignState) => (["peddler", "couple", "folk"] as const).map((source) => marketNews(at, source));
    expect(news(atMarket(state, (r) => r.openDay))).toEqual(["unheard", "unheard", "unheard"]);
    expect(news(atMarket(state, (r) => r.newsDay.peddler))).toEqual(["open", "unheard", "unheard"]);
    expect(news(atMarket(state, (r) => r.newsDay.couple))).toEqual(["open", "open", "unheard"]);
    expect(news(atMarket(state))).toEqual(["open", "open", "open"]);
  });

  it("arvioi tauolla lähemmän vaihtoehdon: puoli kuunkiertoa tai kokonainen", () => {
    const state = newCampaign(42);
    const { closeDay } = marketAt(42, 0);
    const next = marketAt(42, closeDay * WORLD_MINUTES_PER_DAY).openDay;
    for (let day = closeDay; day < next; day++) {
      const left = next - day;
      expect(marketNews(atDay(state, day), "peddler")).toBe(Math.abs(left - 14) <= Math.abs(left - 28) ? "halfMoon" : "fullMoon");
    }
  });

  it("laskee jäljellä olevat päivät päivälleen", () => {
    const state = newCampaign(42);
    expect(marketDaysLeft(atMarket(state, (r) => r.closeDay - 1))).toBe(1);
    expect(marketDaysLeft(atMarket(state, (r) => r.closeDay - 7.5))).toBe(8);
    expect([2, 10, 11, 20, 23, 30].map((n) => numberWord(n, "fi"))).toEqual(["kaksi", "kymmenen", "yksitoista", "kaksikymmentä", "kaksikymmentäkolme", "kolmekymmentä"]);
    expect([2, 12, 20, 23].map((n) => numberWord(n, "en"))).toEqual(["two", "twelve", "twenty", "twenty-three"]);
  });
});

describe("rantamarkkinan paikka", () => {
  it("vaihtuu joka kerralla ja pysyy kaukana muista 3D-paikoista", () => {
    let moves = 0, distance = 0, shortest = Infinity;
    for (let seed = 1; seed <= 60; seed++) {
      const { map, start } = generateMap(seed);
      let state = newCampaign(seed);
      const others = (s: CampaignState) => s.world.siteInstances.filter(({ kind }) => kind !== "market");
      const feature = journeyFeature(seed, map, state.world.siteInstances);
      expect(marketOf(state)).toBeUndefined();
      let last: { x: number; y: number } | undefined, day = 0;
      for (let round = 0; round < 6; round++) {
        const now = marketAt(seed, day * WORLD_MINUTES_PER_DAY);
        state = advanceMarket(advanceHuntGrounds(atDay(state, now.openDay), map, start));
        const site = marketOf(state)!;
        expect(site, `siemen ${seed}, markkina ${round}`).toBeDefined();
        expect(isSeaShoreCell(map, site.x, site.y)).toBe(true);
        for (const other of others(state)) expect(chebyshev(site, other), `${seed}/${round} ${other.id}`).toBeGreaterThanOrEqual(MARKET_MOVE.minOtherDistance);
        if (feature?.kind === "cave-rock") for (const part of feature.parts) expect(chebyshev(site, part)).toBeGreaterThanOrEqual(3);
        expect(journeyFeature(seed, map, state.world.siteInstances)).toEqual(feature);
        expect(chebyshev(site, state.world)).toBeGreaterThanOrEqual(2);
        expect(state.world.knownSiteIds).not.toContain("market");
        if (last) { const d = chebyshev(site, last); moves++; distance += d; shortest = Math.min(shortest, d); }
        last = { x: site.x, y: site.y };
        // Sama markkina ei liiku kesken kaiken, ja se säilyy tallennuksessa.
        state = revealSiteOnMap(parseCampaign(serializeCampaign(state))!, "market")!;
        const during = advanceMarket(atDay(state, now.closeDay - 0.5));
        expect(marketOf(during)).toEqual(site);
        state = advanceMarket(atDay(state, now.closeDay));
        expect(marketOf(state)).toBeUndefined();
        expect(state.world.knownSiteIds).not.toContain("market");
        day = now.closeDay;
      }
    }
    expect(shortest).toBeGreaterThanOrEqual(2);
    expect(distance / moves).toBeGreaterThan(8);
  }, 30_000);

  it("jättää vanhan tallennuksen markkinan paikalleen, jos se olisi nyt auki, ja muuten poistaa sen", () => {
    const old = (day: number): CampaignState => {
      const state = atDay(newCampaign(31), day);
      return { ...state, world: { ...state.world, market: null, knownSiteIds: ["market"], siteInstances: [...state.world.siteInstances, marketReserve(31)] } };
    };
    const { openDay } = marketAt(31, 0);
    const kept = advanceMarket(old(openDay + 2));
    expect(marketOf(kept)).toEqual(marketReserve(31));
    expect(kept.world.knownSiteIds).toEqual(["market"]);
    const gone = advanceMarket(old(3));
    expect(marketOf(gone)).toBeUndefined();
    expect(gone.world.knownSiteIds).toEqual([]);
    expect(marketOf(advanceMarket(atDay(gone, openDay)))).not.toEqual(marketReserve(31));
  });

  it("lukee vioittuneen markkinatiedon tyhjänä", () => {
    const raw = JSON.parse(serializeCampaign(newCampaign(31)));
    raw.world.market = { round: "x", x: 900, y: 1 };
    expect(parseCampaign(JSON.stringify(raw))!.world.market).toBeNull();
  });
});

describe("markkinan vaihtelu", () => {
  it("arpoo kävijät omistajan todennäköisyyksillä", () => {
    const rounds = 20_000;
    const seen = { one: 0, two: 0, apprentice: 0, man: 0, woman: 0, both: 0 };
    for (let i = 0; i < rounds; i++) {
      const guests = marketGuests(i, i % 5);
      if (guests.peddlers === 1) seen.one++;
      if (guests.peddlers === 2) seen.two++;
      if (guests.apprentice) seen.apprentice++;
      if (guests.man && guests.woman) seen.both++;
      else if (guests.man) seen.man++;
      else if (guests.woman) seen.woman++;
    }
    const expected = { one: 0.25, two: 0.05, apprentice: 0.5, man: 0.25, woman: 0.25, both: 0.1 };
    for (const [key, chance] of Object.entries(expected)) expect(seen[key as keyof typeof seen] / rounds, key).toBeCloseTo(chance, 1.7);
    expect(marketGuests(7, 2)).toEqual(marketGuests(7, 2));
  });

  it("tuo uudet tavarat ja uuden arvan seuraavalle markkinalle", () => {
    const first = atMarket(newCampaign(42));
    const second = advanceMarket(atDay(first, marketAt(42, marketAt(42, 0).closeDay * WORLD_MINUTES_PER_DAY).openDay));
    expect(marketRoll(first, "tusk")).not.toBe(marketRoll(second, "tusk"));
    const emptied = { ...first, marketStock: { trader: { cycle: 0, items: {} } } };
    expect(sellerStock(emptied, "trader").salt_pouch ?? 0).toBe(0);
    expect(sellerStock({ ...second, marketStock: emptied.marketStock }, "trader").salt_pouch).toBeGreaterThan(0);
  });
});
