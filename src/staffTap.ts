// Tietäjän kolme kopautusta sauvalla maahan. Puhdas aikajana: sauvan korkeus maasta ja osumahetket, joita sekä
// hahmon käsi (`folk.ts`) että ääni (`engine/curseRite.ts`) lukevat samasta ajasta.
export const STAFF_TAP = { count: 3, period: 0.85, raise: 0.46, strike: 0.6, lift: 0.2 } as const;
/** Koko eleen kesto: viimeisen kopautuksen jälkeen sauva lepää hetken maassa. */
export const STAFF_TAP_TOTAL = STAFF_TAP.count * STAFF_TAP.period + 0.35;

/** Sauvan kärjen korkeus maasta (m): rauhallinen nosto, nopea isku ja lyhyt lepo maassa. */
export function staffLift(t: number): number {
  if (t <= 0 || t >= STAFF_TAP.count * STAFF_TAP.period) return 0;
  const k = t % STAFF_TAP.period;
  if (k >= STAFF_TAP.strike) return 0;
  if (k < STAFF_TAP.raise) return STAFF_TAP.lift * (0.5 - 0.5 * Math.cos(Math.PI * k / STAFF_TAP.raise));
  const fall = (k - STAFF_TAP.raise) / (STAFF_TAP.strike - STAFF_TAP.raise);
  return STAFF_TAP.lift * (1 - fall * fall);
}

/** Montako kertaa sauva on osunut maahan hetkeen `t` mennessä. */
export function staffTaps(t: number): number {
  return Math.min(STAFF_TAP.count, Math.max(0, Math.floor((t - STAFF_TAP.strike) / STAFF_TAP.period) + 1));
}
