// Istuutumisen ja soittimen syliin ottamisen aikajana. Puhdas moduuli (ei Three.js:ää); folkSeat.ts ratkaisee
// luut näistä arvoista. Sama kello kulkee istuutuessa eteenpäin ja noustessa taaksepäin, joten keskeytys
// kesken liikkeen (puhuttelu) kääntää vain suunnan eikä hyppäytä asentoa.

export const SEAT = {
  /** Seisomasta istumaan (s). */
  sit: 1.5,
  /** Soitin penkiltä syliin (s). */
  lap: 1.7,
  /** Ylävartalon kumarrus eteen kesken liikkeen (rad): paino pysyy jalkojen päällä. */
  lean: 0.62,
} as const;

export const SEAT_TOTAL = SEAT.sit + SEAT.lap;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export function ramp(v: number, a: number, b: number): number {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export interface SeatPhase {
  /** Asennon osuus seisomasta (0) istumaan (1). */
  sit: number;
  /** Lantion lasku ja siirtymä taakse (0..1): lantio menee taakse hieman ennen kuin laskeutuu. */
  down: number;
  back: number;
  /** Kumarrus eteen (rad). */
  lean: number;
  /** Soittimen matka penkiltä (0) syliin (1). */
  carry: number;
  /** Käsien ote soittimesta 0..1: vasen hakee sen penkiltä, oikea tulee vastaan. */
  gripL: number;
  gripR: number;
  /** Vartalon kurotus soittimen puolelle 0..1. */
  reach: number;
  /** Käsien asento reisiltä (0) kielille (1). */
  hands: number;
}

/** Tilanne kellon ajassa `t` (0 = seisoo, SEAT_TOTAL = istuu soitin sylissä). */
export function seatPhase(t: number): SeatPhase {
  const k = clamp01(t / SEAT.sit);
  const l = clamp01((t - SEAT.sit) / SEAT.lap);
  return {
    sit: ramp(k, 0, 1),
    down: ramp(k, 0.12, 0.96),
    back: ramp(k, 0, 0.85),
    lean: SEAT.lean * Math.sin(Math.PI * k) ** 1.5,
    carry: ramp(l, 0.36, 0.86),
    gripL: ramp(l, 0, 0.34) * (1 - ramp(l, 0.88, 1)),
    gripR: ramp(l, 0.46, 0.8) * (1 - ramp(l, 0.88, 1)),
    reach: ramp(l, 0, 0.34) * (1 - ramp(l, 0.4, 0.85)),
    hands: ramp(l, 0.5, 1),
  };
}

/** Kellon askel kohti istumista tai seisomista. */
export function stepSeat(t: number, dt: number, seated: boolean): number {
  return Math.min(SEAT_TOTAL, Math.max(0, t + (seated ? dt : -dt)));
}
