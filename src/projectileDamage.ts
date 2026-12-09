// Taistelunuolen säädöt. Riistan osumat käyttävät lajikohtaisia arvoja.
export const ARROW_COMBAT = {
  damageToHero: 18,
  damageToEnemies: 27,
  minimumDrawScale: 0.35,
  shieldWear: 1,
};

/** Vahinko ennen panssaria ja hahmokohtaisia vaikutuksia. */
export function arrowDamage(heroTarget: boolean, draw: number): number {
  const full = heroTarget ? ARROW_COMBAT.damageToHero : ARROW_COMBAT.damageToEnemies;
  const power = Math.max(0, Math.min(1, draw));
  return full * (ARROW_COMBAT.minimumDrawScale + (1 - ARROW_COMBAT.minimumDrawScale) * power);
}
