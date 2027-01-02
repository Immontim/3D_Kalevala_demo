// Sankarin maineet: mistä teoista ne kertyvät ja mitä niistä seuraa. Käyttöohje: docs/REPUTATION.md.
// Puhdas moduuli. Kohtaukset kirjaavat teon (`recordDeed`) ja lukevat seurauksen nimetyllä funktiolla.
// Maineita ei näytetä pelaajalle lukuina: ne kuuluvat vain puheessa (omistaja 2027-01-02).
import type { CampaignState } from "../map/campaign";
import { COUNTERS } from "./registry";
import { counterValue, withCounterAdded } from "./state";
import type { Condition } from "./types";

/** Laskurien tunnisteet ovat tallennuksissa, joten niitä ei nimetä uudelleen. */
export const REPUTATION = {
  /** Soturimaine: toisten puolustaminen ja voitetut taistelut. */
  warrior: "warrior.praise",
  /** Verenhimo: tarpeeton väkivalta. */
  bloodthirst: "bloodthirst.praise",
  /** Laupeus: hoito ja armo. */
  mercy: "healer.praise",
  /** Erämaine: metsästys. */
  hunter: "hunter.praise",
} as const;
export type Reputation = keyof typeof REPUTATION;

/** Jokainen maineeseen vaikuttava teko yhdessä paikassa. */
export const DEEDS = {
  ambushWon: { warrior: 2 },
  travellerRescued: { warrior: 5 },
  raidersDefeated: { warrior: 10 },
  louhiBanished: { warrior: 10 },
  farmSaved: { warrior: 15 },
  mainCampWon: { warrior: 20 },
  prisonerExecuted: { bloodthirst: 10 },
  prisonerSpared: { mercy: 5 },
  woundedHealed: { mercy: 10 },
  hareHunted: { hunter: 1 },
  boarHunted: { hunter: 3 },
  mooseHunted: { hunter: 5 },
  bearSlain: { hunter: 15 },
  /** Sovitusuhri pyyhkii koko verenhimon (yläraja 100). */
  bloodAtoned: { bloodthirst: -100 },
} satisfies Record<string, Partial<Record<Reputation, number>>>;
export type Deed = keyof typeof DEEDS;

/** Kertaluonteiset juoniteot: maine tulee samassa tallennuksessa, jossa lippu nousee. */
export const STORY_DEEDS: Record<string, Deed> = {
  "raiders.defeated": "raidersDefeated",
  "louhi.banished": "louhiBanished",
  "farmRaid.won": "farmSaved",
  "camp.cleared": "mainCampWon",
  "archer.healed": "woundedHealed",
  "rotko.bearSlain": "bearSlain",
};

export function reputation(state: Pick<CampaignState, "engine">, of: Reputation): number {
  return counterValue(state.engine, REPUTATION[of]);
}

/** Kirjaa teon. Kutsu saman `update`n sisällä kuin teon muu palkkio, jotta ne tallentuvat yhdessä. */
export function recordDeed(state: CampaignState, deed: Deed, times = 1): CampaignState {
  let { engine } = state;
  for (const [of, amount] of Object.entries(DEEDS[deed]) as [Reputation, number][]) {
    const counter = REPUTATION[of];
    engine = withCounterAdded(engine, counter, amount * times, COUNTERS[counter].max);
  }
  return engine === state.engine ? state : { ...state, engine };
}

export function recordStoryDeeds(previous: CampaignState, next: CampaignState): CampaignState {
  const before = previous.engine.flags, now = next.engine.flags;
  if (before === now) return next;
  for (const [flag, deed] of Object.entries(STORY_DEEDS)) {
    if (now[flag] && !before[flag]) next = recordDeed(next, deed);
  }
  return next;
}

// ---------- Seuraukset ----------

/** Prosenttiyksiköt viimeisen vainolaisen antautumiseen: 0–20. */
export function surrenderBonus(state: CampaignState): number {
  return Math.min(20, reputation(state, "warrior") / 2);
}

/** Lisä tinkimisen todennäköisyyteen: −0,20…+0,10. Verenhimo syö soturimainetta. */
export function haggleBonus(state: CampaignState): number {
  const balance = (reputation(state, "warrior") - reputation(state, "bloodthirst")) / 200;
  return Math.max(-0.2, Math.min(0.1, balance));
}

/** Tästä alkaen tietäjät eivät poista kirousta ja neuvovat sovitusuhrin. Viisi surmattua antautujaa. */
export const BLOODSTAINED_AT = 50;
/** Dialogien ehto. Väinämöinen ei käytä tätä. */
export const BLOODSTAINED: Condition = {
  kind: "counter", counter: REPUTATION.bloodthirst, op: ">=", value: BLOODSTAINED_AT,
};
