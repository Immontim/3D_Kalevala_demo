// Pohjolan tietäjän tuli: palava juova nuotiosta sankarin paikkaan (docs/FINAL_CAMP.md). Puhdas geometria ja ajat;
// liekit, savu ja osumat taistelijoihin ovat engine/kouranen.ts:ssä.
import type { Vec2 } from "./sceneLayout";

export const FIRE_RUN = {
  /** Varoitus: maa mustuu ja savuaa ennen kuin tuli lähtee nuotiosta (pelin sekunteja). */
  warn: 1.5,
  /** Tulirintaman nopeus (m/s) ja juovan puolikas leveys (m). */
  speed: 17,
  halfWidth: 0.85,
  /** Juova jatkuu sankarin paikan yli tämän verran, eikä ylitä enimmäispituutta. */
  overshoot: 1.6,
  maxLength: 19,
  /** Nuotion oma kehä: juova alkaa kivien ulkopuolelta. */
  pit: 0.9,
  /** Liekit jäävät hetkeksi palamaan juovaan. */
  burn: 0.9,
  /** Vahinko sankariin ja soturiin; nostettu kilpi puolittaa. Haarniska ei auta tuleen. Soturin vahinko puolitettiin (45):
   * heitä sai juoksutettua tuleen liian helposti (omistaja 2026-12-26). */
  heroDamage: 30,
  warriorDamage: 22.5,
  shield: 0.5,
  /** Käytetty nuotio hiipuu ja syttyy uudelleen tässä ajassa. */
  pitRest: 8,
  /** Soturi huomaa juovan vasta näin paljon ennen tulen lähtöä: juuri ja juuri ehtii pois. */
  warriorNotice: 0.45,
} as const;

export interface FirePit extends Vec2 { id: string; readyAt: number }
export interface FireRun {
  pit: string;
  from: Vec2;
  /** Yksikkösuunta ja pituus. */
  dir: Vec2;
  length: number;
}

/** Lähin valmis nuotio, josta juova ulottuu kohteeseen; null, jos kaikki lepäävät tai ovat liian kaukana. */
export function pickPit(pits: readonly FirePit[], target: Vec2, now: number): FirePit | null {
  let best: FirePit | null = null, bestD: number = FIRE_RUN.maxLength;
  for (const pit of pits) {
    const d = Math.hypot(target.x - pit.x, target.z - pit.z);
    if (now < pit.readyAt || d < FIRE_RUN.pit + 0.6 || d > bestD) continue;
    best = pit;
    bestD = d;
  }
  return best;
}

/** Juova nuotiosta kohteen loitsun alun paikan läpi: paikaltaan siirtynyt ei ole enää sen tiellä. */
export function planFireRun(pit: FirePit, target: Vec2): FireRun {
  const dx = target.x - pit.x, dz = target.z - pit.z;
  const d = Math.max(0.01, Math.hypot(dx, dz));
  const dir = { x: dx / d, z: dz / d };
  return {
    pit: pit.id, dir,
    from: { x: pit.x + dir.x * FIRE_RUN.pit, z: pit.z + dir.z * FIRE_RUN.pit },
    length: Math.min(FIRE_RUN.maxLength, d + FIRE_RUN.overshoot) - FIRE_RUN.pit,
  };
}

/** Pisteen paikka juovalla: matka alusta ja etäisyys keskiviivasta (positiivinen = suunnan oikealla puolella). */
export function runCoords(run: FireRun, p: Vec2): { along: number; side: number } {
  const x = p.x - run.from.x, z = p.z - run.from.z;
  return { along: x * run.dir.x + z * run.dir.z, side: x * run.dir.z - z * run.dir.x };
}

/** Onko kiekko juovalla (tuli osuu siihen, kun rintama ehtii kohdalle). */
export function inFireRun(run: FireRun, p: Vec2, radius: number): boolean {
  const { along, side } = runCoords(run, p);
  return along > -radius && along < run.length + radius && Math.abs(side) < FIRE_RUN.halfWidth + radius * 0.6;
}

/** Tulirintaman matka loitsun ajassa `clock`; 0 varoituksen aikana. */
export function fireFront(run: FireRun, clock: number): number {
  return Math.max(0, Math.min(run.length, (clock - FIRE_RUN.warn) * FIRE_RUN.speed));
}

/** Loitsu on ohi, kun rintama on perillä ja liekit ovat palaneet loppuun. */
export function fireDone(run: FireRun, clock: number): boolean {
  return clock >= FIRE_RUN.warn + run.length / FIRE_RUN.speed + FIRE_RUN.burn;
}

/** Nuotion voima 0..1: käytetty nuotio himmenee nopeasti ja roihahtaa takaisin lepoajan lopussa. */
export function pitStrength(readyAt: number, now: number): number {
  const left = readyAt - now;
  if (left <= 0) return 1;
  const used = FIRE_RUN.pitRest - left;
  return Math.max(0.05, Math.min(1, used < 0.6 ? 1 - used / 0.6 : left < 1.2 ? 1 - left / 1.2 : 0));
}

/** Kilpi suojaa vain nostettuna ja tulen tulosuuntaan päin. */
export function shieldFacesFire(run: FireRun, yaw: number): boolean {
  return -(Math.sin(yaw) * run.dir.x + Math.cos(yaw) * run.dir.z) > 0.35;
}
