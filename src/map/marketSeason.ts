// Rantamarkkinoiden aikataulu, uutisten leviäminen ja satunnaiset kävijät. Kaikki johdetaan matkan siemenestä ja
// maailma-ajasta, joten sama matka antaa aina saman aikataulun. Vain markkinan paikka tallennetaan (`marketSite.ts`).
import { rngStream } from "./placement";
import { totalDays } from "./uiState";

/** Omistajan päätökset 2026-12-22. Luvut ovat pelipäiviä, molemmat rajat mukaan lukien. */
export const MARKET_SEASON = {
  /** Ensimmäinen markkina: päiviä matkan alusta. */
  firstOpen: [15, 20],
  open: [25, 30],
  pause: [20, 25],
  /** Päiviä markkinan alusta siihen, että hahmo osaa neuvoa sinne. */
  news: {
    /** Kulkukauppiaat, myös väijytyksestä pelastettu. */
    peddler: [4, 6],
    couple: [10, 12],
    /** Talojen väki: Koivuranta ja miekkalahjan saanut urho. */
    folk: [15, 17],
  },
} as const;

export type MarketNewsSource = keyof typeof MARKET_SEASON.news;
/** Mitä hahmo osaa sanoa markkinoista: auki, auki mutta ei kuultu, tai arvio seuraavista. */
export type MarketNews = "open" | "unheard" | "halfMoon" | "fullMoon";

export interface MarketRound {
  /** Monesko markkina (0 = matkan ensimmäinen). */
  round: number;
  /** Ensimmäinen markkinapäivä ja ensimmäinen päivä, jona markkina on jo poissa (kuluneita päiviä matkan alusta). */
  openDay: number;
  closeDay: number;
  /** Päivä, josta alkaen uutinen on kiirinyt. */
  newsDay: Record<MarketNewsSource, number>;
}

const roundsBySeed = new Map<number, MarketRound[]>();

function roundsUntil(seed: number, day: number): MarketRound[] {
  let rounds = roundsBySeed.get(seed);
  if (!rounds) {
    if (roundsBySeed.size > 64) roundsBySeed.clear();
    roundsBySeed.set(seed, rounds = []);
  }
  while (rounds.length === 0 || rounds[rounds.length - 1].closeDay <= day) {
    const round = rounds.length;
    const random = rngStream(seed, `market-season:${round}`);
    const roll = ([min, max]: readonly [number, number]) => min + Math.floor(random() * (max - min + 1));
    const openDay = round === 0 ? roll(MARKET_SEASON.firstOpen) : rounds[round - 1].closeDay + roll(MARKET_SEASON.pause);
    const closeDay = openDay + roll(MARKET_SEASON.open);
    const { peddler, couple, folk } = MARKET_SEASON.news;
    rounds.push({ round, openDay, closeDay, newsDay: {
      peddler: openDay + roll(peddler), couple: openDay + roll(couple), folk: openDay + roll(folk),
    } });
  }
  return rounds;
}

export interface MarketNow extends MarketRound {
  day: number;
  open: boolean;
}

/** Käynnissä oleva markkina tai tauolla seuraava. */
export function marketAt(seed: number, worldMinutes: number): MarketNow {
  const day = totalDays(worldMinutes) - 1;
  const current = roundsUntil(seed, day).find((round) => day < round.closeDay)!;
  return { ...current, day, open: day >= current.openDay };
}

interface Journey { world: { worldSeed: number; worldMinutes: number; siteInstances: readonly { kind: string }[] } }

export function marketNews({ world }: Journey, source: MarketNewsSource): MarketNews {
  const now = marketAt(world.worldSeed, world.worldMinutes);
  if (now.open) return now.day >= now.newsDay[source] && world.siteInstances.some(({ kind }) => kind === "market") ? "open" : "unheard";
  // Kuunkierto on 28 päivää: puhuja valitsee sen arvion, joka osuu lähemmäs.
  return now.openDay - now.day <= 21 ? "halfMoon" : "fullMoon";
}

/** Montako päivää kauppaväki vielä viipyy: 1 = tämä päivä on viimeinen. */
export function marketDaysLeft({ world }: Journey): number {
  const now = marketAt(world.worldSeed, world.worldMinutes);
  return Math.min(MARKET_SEASON.open[1], now.closeDay - now.day);
}

/** Arpa 0–1, joka pysyy samana koko markkinan ajan. */
export function marketRoll({ world }: Journey, salt: string): number {
  const { round } = marketAt(world.worldSeed, world.worldMinutes);
  return rngStream(world.worldSeed, `market-roll:${round}:${salt}`)();
}

/** Markkina laskurin arvona: ensimmäinen on 1, jotta 0 tarkoittaa "ei koskaan". */
export function marketMark({ world }: Journey): number {
  return marketAt(world.worldSeed, world.worldMinutes).round + 1;
}

export const MARKET_GUEST_CHANCE = {
  twoPeddlers: 0.05, onePeddler: 0.25,
  apprentice: 0.5,
  coupleBoth: 0.1, coupleMan: 0.25, coupleWoman: 0.25,
} as const;

export interface MarketGuests {
  peddlers: 0 | 1 | 2;
  apprentice: boolean;
  man: boolean;
  woman: boolean;
  /** Kävijöiden asujen siemen. */
  lookSeed: number;
}

/** Markkinan satunnaiset kävijät: samat koko markkinan ajan, seuraavalla kerralla uudet. */
export function marketGuests(seed: number, round: number): MarketGuests {
  const random = rngStream(seed, `market-guests:${round}`);
  const chance = MARKET_GUEST_CHANCE;
  const peddler = random(), apprentice = random() < chance.apprentice, couple = random();
  const both = couple < chance.coupleBoth;
  const man = couple < chance.coupleBoth + chance.coupleMan;
  return {
    peddlers: peddler < chance.twoPeddlers ? 2 : peddler < chance.twoPeddlers + chance.onePeddler ? 1 : 0,
    apprentice,
    man,
    woman: both || (!man && couple < chance.coupleBoth + chance.coupleMan + chance.coupleWoman),
    lookSeed: Math.floor(random() * 4294967296),
  };
}
