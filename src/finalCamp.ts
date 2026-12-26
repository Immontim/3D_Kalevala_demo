// Pääleirin herääminen (docs/FINAL_CAMP.md): kuka on kentällä ja milloin. Puhdas tilakone ilman Three.js:ää ja
// DOM:ia; hahmot, viestit ja äänet ovat engine/finalCamp.ts:ssä.
import { POHJA_ARCHER } from "./enemyRoster";
import type { WaveEnemy } from "./waves";

export const FINAL_CAMP = {
  /** Portti hälyttää, kun sankari on näin lähellä vahteja (m) tai osuu heihin. */
  gateRange: 16,
  /** Leiri on hereillä viimeistään näin pitkän ajan päästä hälytyksestä (pelin sekunteja). */
  wakeAfterGate: 75,
  /** Jos vahdit kaatuvat ennen sitä, kodeista tullaan tämän ajan päästä. */
  wakeAfterGuards: 6,
  /** Viimeiset soturit tulevat näin pian kovan parin kaaduttua. */
  lastAfter: 10,
  /** Viimeisten kolmas soturi tulee näin paljon muiden perässä. */
  lateAfter: 8,
  /** Hereillä oleva leiri (uusi yritys) käy päälle, kun sankari on näin lähellä. */
  awakeRange: 17,
} as const;

export type CampGroup = "gate" | "hard" | "last";

/** Sotureita on seitsemän. Luokat: ambush.ts WARRIOR_CLASSES (2–3 keskitasoa, 4–5 kovia). */
export const CAMP_GROUPS: Record<CampGroup, readonly WaveEnemy[]> = {
  gate: [
    { character: "pohja", loadout: "sword_shield", rank: 2, build: "hoikka", ringMail: false, greaves: false },
    { character: "pohja", loadout: "spear", rank: 3, ringMail: false },
  ],
  hard: [
    { character: "pohja", loadout: "sword", rank: 4, axe: "parta" },
    { character: "pohja", loadout: "sword_shield", rank: 5 },
  ],
  last: [
    { character: "pohja", loadout: "sword_shield", rank: 5 },
    { ...POHJA_ARCHER, rank: 3, helmet: false },
    // Myöhästyjä: tulee vasta `lateAfter` sekunnin päästä.
    { character: "pohja", loadout: "sword", rank: 4, axe: "parta" },
  ],
};

/** Viimeisistä heti tulevat; loput tulevat myöhästyjinä. */
export const LAST_FIRST = 2;

/** Soturit ja Kouranen (loppuruudun tilasto). */
export const TOTAL_ENEMIES = Object.values(CAMP_GROUPS).reduce((sum, group) => sum + group.length, 0) + 1;

/**
 * waiting = vahdit portilla, gate = torvi on soinut, awake = kodeista on tultu, duel = Kouranen yksin,
 * silent = kaikki ovat kaatuneet ja sisko odottaa.
 */
export type CampPhase = "waiting" | "gate" | "awake" | "duel" | "silent";
export type CampFighter = CampGroup | "kouranen";

export interface CampState {
  phase: CampPhase;
  /** Elossa olevat ryhmittäin; tulematon ryhmä on null. */
  alive: Record<CampGroup, number | null>;
  kouranen: "home" | "alive" | "down";
  wakeAt: number;
  lastAt: number;
  /** Myöhästyjän tuloaika. Hän on mukana `alive.last`-luvussa jo ennen tuloaan, joten kaksintaistelu odottaa häntä. */
  lateAt: number;
}

export type CampEffect =
  /** Torvi soi portilla. */
  | { kind: "alarm" }
  /** Kova pari ja Kouranen lähtevät kodeistaan. */
  | { kind: "wake" }
  | { kind: "last" }
  | { kind: "late" }
  /** Ryhmä kaatui: sankari saa hengähtää. */
  | { kind: "breather" }
  | { kind: "duel" }
  | { kind: "silence" };

export type CampEvent =
  | { type: "tick"; now: number; gateDistance: number; provoked: boolean }
  | { type: "down"; who: CampFighter; now: number };

/** `awake` = aiempi yritys herätti jo leirin: vahteja ei ole, ja kova pari odottaa Kourasen kanssa tulilla. */
export function createCampState(start: "guarded" | "awake" | "cleared"): CampState {
  const alive = { gate: null, hard: null, last: null } as CampState["alive"];
  if (start === "cleared") return { phase: "silent", alive: { gate: 0, hard: 0, last: 0 }, kouranen: "down", wakeAt: Infinity, lastAt: Infinity, lateAt: Infinity };
  if (start === "awake") {
    return { phase: "awake", alive: { ...alive, gate: 0, hard: CAMP_GROUPS.hard.length }, kouranen: "alive", wakeAt: Infinity, lastAt: Infinity, lateAt: Infinity };
  }
  return { phase: "waiting", alive: { ...alive, gate: CAMP_GROUPS.gate.length }, kouranen: "home", wakeAt: Infinity, lastAt: Infinity, lateAt: Infinity };
}

const warriors = (state: CampState) => (state.alive.gate ?? 0) + (state.alive.hard ?? 0) + (state.alive.last ?? 0);

/** Kaksintaistelu alkaa ja hiljaisuus laskeutuu vasta, kun viimeisetkin soturit ovat tulleet ja kaatuneet. */
function settle(state: CampState, effects: CampEffect[]): { state: CampState; effects: CampEffect[] } {
  if (state.phase === "silent" || state.alive.last === null || warriors(state) > 0) return { state, effects };
  if (state.kouranen === "down") return { state: { ...state, phase: "silent" }, effects: [...effects, { kind: "silence" }] };
  if (state.phase === "duel") return { state, effects };
  return { state: { ...state, phase: "duel" }, effects: [...effects, { kind: "duel" }] };
}

export function stepCamp(state: CampState, event: CampEvent): { state: CampState; effects: CampEffect[] } {
  if (event.type === "down") {
    if (event.who === "kouranen") return settle({ ...state, kouranen: "down" }, []);
    const left = Math.max(0, (state.alive[event.who] ?? 0) - 1);
    let next: CampState = { ...state, alive: { ...state.alive, [event.who]: left } };
    if (left > 0) return { state: next, effects: [] };
    if (event.who === "gate" && next.phase !== "awake") {
      next = { ...next, phase: "gate", wakeAt: Math.min(next.wakeAt, event.now + FINAL_CAMP.wakeAfterGuards) };
    }
    if (event.who === "hard") next = { ...next, lastAt: event.now + FINAL_CAMP.lastAfter };
    return settle(next, [{ kind: "breather" }]);
  }
  const { now } = event;
  if (state.phase === "waiting") {
    if (!event.provoked && event.gateDistance > FINAL_CAMP.gateRange) return { state, effects: [] };
    return { state: { ...state, phase: "gate", wakeAt: now + FINAL_CAMP.wakeAfterGate }, effects: [{ kind: "alarm" }] };
  }
  if (state.phase === "gate" && now >= state.wakeAt) {
    return {
      state: { ...state, phase: "awake", kouranen: "alive", wakeAt: Infinity, alive: { ...state.alive, hard: CAMP_GROUPS.hard.length } },
      effects: [{ kind: "wake" }],
    };
  }
  if (state.phase === "awake" && now >= state.lateAt) return { state: { ...state, lateAt: Infinity }, effects: [{ kind: "late" }] };
  if (state.phase === "awake" && now >= state.lastAt) {
    return {
      state: { ...state, lastAt: Infinity, lateAt: now + FINAL_CAMP.lateAfter, alive: { ...state.alive, last: CAMP_GROUPS.last.length } },
      effects: [{ kind: "last" }],
    };
  }
  return { state, effects: [] };
}
