// Kaatuvan hahmon makuupaikka. Laskenta tehdään kerran kuolinhetkellä, ei joka ruutu: valitaan
// makuuasento, pieni kierto ja tarvittaessa pieni siirto niin, ettei ruumis jää kiven, puun tai
// muun esteen sisään. Moduulissa ei ole Three.js-riippuvuutta, jotta sen voi testata.

/** Makuuasennon tiedot, joita sijoitus tarvitsee (fighter.ts:n FallenPose). */
export interface FallOption {
  /** true = vatsallaan (pää eteen), false = selällään (pää taakse). */
  prone: boolean;
  /** Vartalon kierto pystyakselin ympäri kaatuessa (rad). */
  bodyYaw: number;
}

/** Mahtuuko kiekko pisteeseen (törmäysmaailman discFree). */
export type DiscFree = (x: number, z: number, radius: number) => boolean;

export interface FallPlan {
  /** Valitun asennon indeksi `options`-taulukossa. */
  pose: number;
  /** Hahmon uusi suunta (rad); hahmo kiertyy siihen kaatuessaan. */
  yaw: number;
  /** Makuupaikka (jalkojen kohta); hahmo valuu siihen kaatuessaan. */
  x: number;
  z: number;
  /** false = mikään vaihtoehto ei mahtunut, ja palautettu on alkuperäinen kaatuminen. */
  fits: boolean;
}

/**
 * Maassa makaavan vartalon jalanjälki: kiekkoja pään suuntaisella linjalla jaloista alkaen.
 * `along` = etäisyys jaloista pään suuntaan, `side` = sivuttain (kädet levällään).
 * Mitattu pelissä makuuasennoista (v08.16.01): jalat 0,1–0,45 m ja sivulle ±0,45 m, pää 1,4–1,8 m,
 * ranteet 1,1–1,85 m ja sivulle enintään 0,7 m. Kiekot peittävät nämä noin 0,1 m:n varalla.
 */
export const CORPSE_FOOTPRINT: readonly { along: number; side: number; r: number }[] = [
  { along: 1.3, side: 0, r: 0.3 },     // vartalo ensin: useimmiten juuri se osuu
  { along: 1.7, side: 0, r: 0.3 },     // pää ja pään yli nostettu käsi
  { along: 0.85, side: 0, r: 0.32 },   // lantio ja reidet
  { along: 0.3, side: 0.3, r: 0.28 },  // jalat
  { along: 0.3, side: -0.3, r: 0.28 },
  { along: 1.1, side: 0.5, r: 0.3 },   // kädet levällään
  { along: 1.1, side: -0.5, r: 0.3 },
  { along: 1.45, side: 0.5, r: 0.3 },
  { along: 1.45, side: -0.5, r: 0.3 },
  { along: 1.8, side: 0.5, r: 0.3 },
  { along: 1.8, side: -0.5, r: 0.3 },
];

export const CORPSE_FALL = {
  /** Kierrot alkuperäisestä suunnasta (rad); pieni kierto ei erotu kaatumisesta. */
  turns: [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6],
  /** Siirroissa kokeillaan harvempia kiertoja, jotta pahinkin tapaus pysyy kevyenä. */
  shiftTurns: [0, 0.8, -0.8, 1.6, -1.6],
  /** Siirtoetäisyydet (m) kahdeksaan suuntaan, jos paikallaan ei mahdu. */
  shifts: [0.35, 0.7, 1.05],
  /** Jalkojen kohdan vapaa säde siirretyssä paikassa (m). */
  rootRadius: 0.4,
  /** Hinta sille, että kaatuminen menee toiseen suuntaan kuin lyönti antaisi (vrt. kierto radiaaneina). */
  otherSideCost: 0.6,
  /** Siirron hinta metriä kohti. */
  shiftCost: 2,
};

/** Pään suunta maailmassa (rad, sama kulma kuin hahmon yaw: suunta = (sin, cos)). */
export function headAngle(yaw: number, option: FallOption) {
  return yaw + option.bodyYaw + (option.prone ? 0 : Math.PI);
}

/** Mahtuuko vartalo makaamaan, kun jalat ovat pisteessä (x, z) ja pää kulmassa `angle`. */
export function bodyFits(x: number, z: number, angle: number, free: DiscFree): boolean {
  const fx = Math.sin(angle), fz = Math.cos(angle);
  // Sivusuunta: suunta kierrettynä 90°.
  const sx = fz, sz = -fx;
  for (const d of CORPSE_FOOTPRINT) {
    if (!free(x + fx * d.along + sx * d.side, z + fz * d.along + sz * d.side, d.r)) return false;
  }
  return true;
}

interface Candidate { pose: number; turn: number; dx: number; dz: number; cost: number; }

/**
 * Valitsee kaatumisen: ensin lyönnin antamat asennot (`preferred`, järjestyksessä) ilman kiertoa,
 * sitten pienet kierrot ja toinen kaatumissuunta, ja vasta jos mikään ei mahdu paikallaan, pieni siirto.
 * Halvin mahtuva vaihtoehto voittaa. Pahimmassa tapauksessa (umpeen ympäröity) noin tuhat kiekkotestiä,
 * tavallisesti yksi kuusi kiekkoa.
 */
export function planFall(
  x: number, z: number, yaw: number,
  options: readonly FallOption[], preferred: readonly number[], free: DiscFree,
): FallPlan {
  const first = preferred[0] ?? 0;
  const pref = new Set(preferred);
  const side = (pose: number) => (pref.has(pose) ? preferred.indexOf(pose) * 0.01 : CORPSE_FALL.otherSideCost);
  const inPlace: Candidate[] = [];
  for (const turn of CORPSE_FALL.turns) {
    for (let pose = 0; pose < options.length; pose++) {
      inPlace.push({ pose, turn, dx: 0, dz: 0, cost: Math.abs(turn) + side(pose) });
    }
  }
  inPlace.sort((a, b) => a.cost - b.cost);
  for (const c of inPlace) {
    if (bodyFits(x, z, headAngle(yaw + c.turn, options[c.pose]), free)) return { pose: c.pose, yaw: yaw + c.turn, x, z, fits: true };
  }
  const shifted: Candidate[] = [];
  for (const dist of CORPSE_FALL.shifts) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const dx = Math.sin(a) * dist, dz = Math.cos(a) * dist;
      for (const turn of CORPSE_FALL.shiftTurns) {
        for (let pose = 0; pose < options.length; pose++) {
          shifted.push({ pose, turn, dx, dz, cost: dist * CORPSE_FALL.shiftCost + Math.abs(turn) + side(pose) });
        }
      }
    }
  }
  shifted.sort((a, b) => a.cost - b.cost);
  for (const c of shifted) {
    const px = x + c.dx, pz = z + c.dz;
    if (!free(px, pz, CORPSE_FALL.rootRadius)) continue;
    if (bodyFits(px, pz, headAngle(yaw + c.turn, options[c.pose]), free)) return { pose: c.pose, yaw: yaw + c.turn, x: px, z: pz, fits: true };
  }
  return { pose: first, yaw, x, z, fits: false };
}
