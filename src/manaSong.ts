// Louhen manan laulu (omistaja 2026-12-23): kun Pohjan urhot ovat kaatuneet, Louhi levittää kätensä ja laulaa
// pelaajaa Manan majoille. Puhdas tilakone ilman Three.js:ää ja DOM:ia; vaikutukset ovat engine/louhi.ts:ssä.
//
// Pohjolan unen osaava saa vastata laululla (kaksinlaulu), ja Louhen riimut tulevat hänen riimujensa sekaan.
// Muuten, tai jos kaksinlaulu epäonnistuu, Louhen säkeet laskeutuvat ruudulla ja pelaajan on paettava polulle.
import { verbatim, type VerbatimText } from "./i18n";

export const MANA_SONG = {
  /** Tauko viimeisen soturin kaatumisesta laulun alkuun (pelin sekunteja). */
  delay: 0.9,
  /** Käsien hidas levitys; sama kuin louhi.glb:n leikkeen `levitys` pituus. */
  spread: 2.8,
  /** Yhden säkeen kesto. Koko laulu on noin 17 s: kaukaisimmasta nurkasta juoksee polulle noin 8 sekunnissa. */
  verseSeconds: 1.8,
  /** Louhen riimut Pohjolan unen seassa. */
  rivalRunes: 4,
} as const;

/** Kalevala 1849 (vapaa käyttää), tarkistettu Wikiaineistosta: manaus 17. runosta, loppu 14. runosta. */
export const MANA_VERSES: readonly VerbatimText[] = [
  verbatim("Et siellä sijoa saane,", "fi", "Kalevala, runo 17"),
  verbatim("niin tuonne sinun manoan", "fi", "Kalevala, runo 17"),
  verbatim("Tuonen mustahan jokehen,", "fi", "Kalevala, runo 17"),
  verbatim("Manalan ikipurohon,", "fi", "Kalevala, runo 17"),
  verbatim("jost' et pääse päivinäsi,", "fi", "Kalevala, runo 17"),
  verbatim("selviä sinä ikänä.", "fi", "Kalevala, runo 17"),
  verbatim("Viru siinä se ikäsi", "fi", "Kalevala, runo 14"),
  verbatim("jousinesi, nuolinesi!", "fi", "Kalevala, runo 14"),
];

/** waiting = tauko, spreading = kädet nousevat, duel = pelaaja vastaa laululla, singing = säkeet laskeutuvat, done = ohi. */
export type ManaPhase = "waiting" | "spreading" | "duel" | "singing" | "done";
export interface ManaState {
  phase: ManaPhase;
  /** Vaiheen kulunut aika (pelin sekunteja: hidastuu laulussa, seisoo tauolla ja laulun valinnassa). */
  clock: number;
  verses: number;
  /** Kaksinlaulu on jo hävitty: uutta yritystä ei saa tämän laulun aikana. */
  duelLost: boolean;
}
export type ManaEffect =
  | { kind: "spread-arms" }
  | { kind: "open-duel" }
  | { kind: "verse"; index: number }
  | { kind: "player-falls" };

export interface ManaTick {
  dt: number;
  /** Pelaaja voi aloittaa laulun: ei juuttunut suohon eikä laula jo muuta. */
  ready: boolean;
  knowsSleep: boolean;
  /** Pelaaja on jo polunsuussa ja ruutu häipyy: laulu ei enää ehdi kaataa. */
  escaping: boolean;
}

export function createManaState(): ManaState {
  return { phase: "waiting", clock: 0, verses: 0, duelLost: false };
}

function sing(state: ManaState): { state: ManaState; effects: ManaEffect[] } {
  return { state: { ...state, phase: "singing", clock: 0, verses: 1 }, effects: [{ kind: "verse", index: 0 }] };
}

export function stepMana(state: ManaState, tick: ManaTick): { state: ManaState; effects: ManaEffect[] } {
  const next = { ...state, clock: state.clock + tick.dt };
  switch (state.phase) {
    case "waiting":
      // Suossa oleva pelaaja ei pääsisi pakoon: laulu alkaa vasta, kun hän on irti.
      if (next.clock < MANA_SONG.delay || !tick.ready) return { state: next, effects: [] };
      return { state: { ...next, phase: "spreading", clock: 0 }, effects: [{ kind: "spread-arms" }] };
    case "spreading":
      if (next.clock < MANA_SONG.spread || !tick.ready) return { state: next, effects: [] };
      if (tick.knowsSleep && !state.duelLost) return { state: { ...next, phase: "duel", clock: 0 }, effects: [{ kind: "open-duel" }] };
      return sing(next);
    case "singing": {
      if (next.clock < next.verses * MANA_SONG.verseSeconds) return { state: next, effects: [] };
      if (next.verses < MANA_VERSES.length) {
        return { state: { ...next, verses: next.verses + 1 }, effects: [{ kind: "verse", index: next.verses }] };
      }
      if (tick.escaping) return { state: next, effects: [] };
      return { state: { ...next, phase: "done" }, effects: [{ kind: "player-falls" }] };
    }
    default:
      return { state, effects: [] };
  }
}

/** Pohjolan uni ei tepsinyt: Louhen laulu jatkuu, ja jäljelle jää pako. */
export function loseManaDuel(state: ManaState): { state: ManaState; effects: ManaEffect[] } {
  if (state.phase === "done") return { state, effects: [] };
  return sing({ ...state, duelLost: true });
}

/** Laulun eteneminen 0..1 säkeiden aikana (ruudun tummuminen). */
export function manaProgress(state: ManaState): number {
  if (state.phase === "done") return 1;
  return state.phase === "singing" ? Math.min(1, state.clock / (MANA_VERSES.length * MANA_SONG.verseSeconds)) : 0;
}
