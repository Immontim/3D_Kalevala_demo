// Halonhakkuun ajoitus (urho pihalla). Puhdas moduuli: `folk.ts` lukee tästä kirveen kulman ja
// vartalon kumarruksen ja ratkaisee kädet käänteiskinematiikalla, `yardChores.ts` halkaisee halon
// iskun hetkellä ja nostaa uuden pölkylle kumarruksen lopussa.
//
// Kirveen pää kulkee kaarta olkapäiden yläpuolisen pisteen ympäri: kulma 0 = suoraan ylös,
// positiivinen = eteen ja alas. Kierros: nosto, tauko ylhäällä, nopea isku, irrotus, lasku,
// kumarrus uuden halon nostamiseksi pölkylle.

export const CHOP = {
  /** Kirves alhaalla valmiina (rad). */
  low: 1.95,
  /** Kirves pään takana. */
  top: -0.5,
  /** Iskukulma: terä halon päällä (lasketaan `folk.ts`:ssä pölkyn korkeudesta). */
  strike: 2.12,
  raise: 0.9, hold: 0.22, swing: 0.2, stuck: 0.45, lower: 0.55, bend: 1.1,
  /** Uusi halo ilmestyy pölkylle tässä kohdassa kumarrusta (osuus 0..1). */
  placeAt: 0.55,
} as const;

/** Yhden halon kierroksen kesto (s). */
export const CHOP_PERIOD = CHOP.raise + CHOP.hold + CHOP.swing + CHOP.stuck + CHOP.lower + CHOP.bend;
/** Iskun hetki kierroksen alusta (s). */
export const CHOP_STRIKE_AT = CHOP.raise + CHOP.hold + CHOP.swing;
/** Uuden halon hetki kierroksen alusta (s). */
export const CHOP_PLACE_AT = CHOP_PERIOD - CHOP.bend + CHOP.bend * CHOP.placeAt;

const ease = (u: number) => u * u * (3 - 2 * u);

export interface ChopPose {
  /** Kirveen kulma kaarella (rad). */
  angle: number;
  /** Ylävartalon kallistus eteen (rad, negatiivinen = taakse). */
  lean: number;
  /** Kumarrus uutta haloa varten 0..1: vasen käsi irtoaa varresta ja laskee halon pölkylle. */
  bend: number;
}

export function chopPose(time: number): ChopPose {
  let t = ((time % CHOP_PERIOD) + CHOP_PERIOD) % CHOP_PERIOD;
  const leanAt = (angle: number) => {
    // Ylhäällä nojataan hieman taakse, iskussa eteen.
    const k = (angle - CHOP.top) / (CHOP.strike - CHOP.top);
    return -0.1 + k * 0.42;
  };
  if (t < CHOP.raise) {
    const a = CHOP.low + (CHOP.top - CHOP.low) * ease(t / CHOP.raise);
    return { angle: a, lean: leanAt(a), bend: 0 };
  }
  t -= CHOP.raise;
  if (t < CHOP.hold) return { angle: CHOP.top, lean: leanAt(CHOP.top), bend: 0 };
  t -= CHOP.hold;
  if (t < CHOP.swing) {
    // Kiihtyvä isku: hidas alku, nopea loppu.
    const u = t / CHOP.swing;
    const a = CHOP.top + (CHOP.strike - CHOP.top) * u * u;
    return { angle: a, lean: leanAt(a), bend: 0 };
  }
  t -= CHOP.swing;
  if (t < CHOP.stuck) return { angle: CHOP.strike, lean: leanAt(CHOP.strike), bend: 0 };
  t -= CHOP.stuck;
  if (t < CHOP.lower) {
    const a = CHOP.strike + (CHOP.low - CHOP.strike) * ease(t / CHOP.lower);
    return { angle: a, lean: leanAt(a), bend: 0 };
  }
  t -= CHOP.lower;
  const u = t / CHOP.bend;
  return { angle: CHOP.low, lean: leanAt(CHOP.low), bend: Math.sin(Math.PI * u) };
}
