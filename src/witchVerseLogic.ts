// Noitasäe: Louhen rummusta lähtevä riimunauha (omistaja 2026-12-14). Puhdas liike- ja osumalogiikka
// ilman Three.js:ää; ulkoasu ja vaikutukset ovat engine/witchVerse.ts:ssä.
//
// Nauha on pystysuora kaari, jonka taso on kohtisuorassa kulkusuuntaan: kohti tuleva pelaaja näkee riimut.
// Se kulkee kävelyvauhtia ja kääntyy hitaasti kohti pelaajaa vain niin kauan kuin lähestyy (suuntakulma alle
// 90°); ohi mentyään se jatkaa suoraan eikä kierrä takaisin.

export const WITCH_VERSE = {
  /** Kulkunopeus (m/s), kävelyvauhti. */
  speed: 1.25,
  /** Suurin kääntymisnopeus kohti pelaajaa (rad/s, noin 24°/s). */
  turnRate: 0.42,
  /** Kaaren puolileveys (m) ja syvyys kulkusuunnassa (m). */
  halfWidth: 0.95,
  depth: 0.3,
  /** Kaaren laki ja päät maasta (m): pään korkeus. */
  apex: 1.68,
  endHeight: 0.38,
  /** Nauhan korkeus (m). */
  band: 0.27,
  /** Pisin matka ennen haihtumista (m). */
  maxRange: 16,
  /** Avautuminen rummusta ja haihtuminen (s). */
  unfurlSeconds: 0.55,
  fadeSeconds: 0.75,
  /** Pelaajaan: vahinko ohi haarniskan ja kilven, ei horjutusta eikä iskun keskeytystä. */
  playerDamage: 20,
  /** Vihollissoturiin: parannus. */
  enemyHeal: 20,
  /** Lähtöpiste Louhen edessä (m). */
  spawnAhead: 0.7,
  /** Soturiin osuminen alkaa vasta tämän matkan jälkeen (Louhen viereen tullut vartija ei niele säettä heti). */
  enemyGrace: 1.2,
} as const;

export interface VerseMotion {
  x: number;
  z: number;
  /** Kulkusuunta: 0 = +z, π/2 = +x (sama kuin hahmojen yaw). */
  yaw: number;
  travelled: number;
  /** Ohjautuu vielä kohti pelaajaa. */
  homing: boolean;
}

export function createVerse(x: number, z: number, yaw: number): VerseMotion {
  return { x, z, yaw, travelled: 0, homing: true };
}

function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Etenee dt sekuntia. Ohjautuu kohti `target`ia rajoitetulla nopeudella, kunnes kohde on jäänyt sivulle tai taakse. */
export function stepVerse(v: VerseMotion, target: { x: number; z: number } | null, dt: number, cfg = WITCH_VERSE): VerseMotion {
  let yaw = v.yaw;
  let homing = v.homing;
  if (target && homing) {
    const want = Math.atan2(target.x - v.x, target.z - v.z);
    const diff = wrap(want - yaw);
    if (Math.abs(diff) >= Math.PI / 2) homing = false;
    else {
      const turn = cfg.turnRate * dt;
      yaw = wrap(yaw + Math.max(-turn, Math.min(turn, diff)));
    }
  }
  const step = cfg.speed * dt;
  return { x: v.x + Math.sin(yaw) * step, z: v.z + Math.cos(yaw) * step, yaw, travelled: v.travelled + step, homing };
}

/**
 * Pyyhkäisyosuma: kaari kulki pisteestä `from` pisteeseen `to` suuntaan `yaw`. Palauttaa osuman kohdan 0..1
 * (aikaisin kosketus) ympyrään `c` (säde r), tai null. Kaari on janana kulkusuuntaa vastaan kohtisuorassa.
 */
export function verseSweepHit(
  from: { x: number; z: number },
  to: { x: number; z: number },
  yaw: number,
  c: { x: number; z: number; r: number },
  cfg = WITCH_VERSE,
): number | null {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const ahead = (p: { x: number; z: number }) => (c.x - p.x) * fx + (c.z - p.z) * fz;
  const side = (p: { x: number; z: number }) => (c.x - p.x) * fz - (c.z - p.z) * fx;
  const reach = c.r + cfg.depth / 2;
  const a0 = ahead(from), a1 = ahead(to);
  // Sivusuunta muuttuu askeleen aikana vain vähän; käytä lähempää (pahin tapaus).
  const lat = Math.min(Math.abs(side(from)), Math.abs(side(to)));
  if (lat > cfg.halfWidth + c.r) return null;
  if (a0 < -reach && a1 < -reach) return null;     // jo ohi
  if (a0 > reach && a1 > reach) return null;       // ei vielä perillä
  if (Math.abs(a0) <= reach) return 0;
  return Math.min(1, Math.max(0, (a0 - reach) / (a0 - a1)));
}

/** Kaaren keskiviivan korkeus sivuttaisessa kohdassa s (−1 … 1): paraabeli päistä lakeen. */
export function arcHeight(s: number, cfg = WITCH_VERSE): number {
  return cfg.endHeight + (cfg.apex - cfg.endHeight) * (1 - s * s);
}
