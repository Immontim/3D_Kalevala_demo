// Tietäjän kotipaikka metsässä (kohtaus `sagehome`): koju, pöytä, kaksi penkkiä ja käräjäkivimäki. Puhdas
// moduuli: ei Three.js:ää eikä DOM:ia. world.ts piirtää nämä, sceneLayout.ts lukee kulkualueen.
//
// Polku tulee pohjoisesta (−z). Tulijasta katsoen koju on oikealla ja mäki vasemmalla, ja ilta-aurinko
// paistaa tulijan takaa, joten tietäjän kasvot ovat valossa kummassakin paikassa.

export interface SagePlace { x: number; z: number; yaw: number }

/** Paikallinen piste (lx = esineen +x, lz = etusuunta) maailmaan. */
export function sagePoint(at: SagePlace, lx: number, lz: number): { x: number; z: number } {
  const s = Math.sin(at.yaw), c = Math.cos(at.yaw);
  return { x: at.x + lx * c + lz * s, z: at.z - lx * s + lz * c };
}

/** Kuljettava alue: ellipsi, jonka eteläpuolelle koju ja mäen takarinne nojaavat. */
export const SAGE_AREA = { x: 1.2, z: -0.6, rx: 14, rz: 11.4 } as const;
export const SAGE_EXIT = { x: SAGE_AREA.x, z: SAGE_AREA.z - SAGE_AREA.rz, width: 2.4 } as const;

// ---------- Mäki ja käräjäkivet ----------
/** Mäki: tasainen laki säteellä `top`, rinne loppuu säteellä `foot`. */
export const SAGE_HILL = { x: 7.4, z: 3.0, height: 1.8, top: 3.5, foot: 8.7 } as const;

/** Etäisyys mäen keskeltä niin, että rinteen ääriviiva on epäsäännöllinen mutta laki tasainen. */
function hillDistance(x: number, z: number): number {
  const dx = x - SAGE_HILL.x, dz = z - SAGE_HILL.z;
  const d = Math.hypot(dx, dz);
  if (d <= SAGE_HILL.top) return d;
  const a = Math.atan2(dx, dz);
  return SAGE_HILL.top + (d - SAGE_HILL.top) * (1 + 0.1 * Math.sin(2 * a + 0.7) + 0.06 * Math.sin(3 * a + 2));
}

/** Mäen osuus 0..1: 1 laella, 0 juurella ja sen ulkopuolella. */
export function sageHillMix(x: number, z: number): number {
  const t = Math.min(1, Math.max(0, (hillDistance(x, z) - SAGE_HILL.top) / (SAGE_HILL.foot - SAGE_HILL.top)));
  return 1 - t * t * (3 - 2 * t);
}

export const COURT_STONE_RADIUS = 0.45;
export interface CourtStone extends SagePlace { model: "karajakivi_a" | "karajakivi_b" | "karajakivi_c"; scale: number }

/**
 * Kuusi istuttavaa lohkaretta epätarkassa kehässä laella. Kehän aukko osuu penkiltä tulevan polun kohdalle.
 * Kulma asteina (0 = +z, 90 = +x), säde metreinä, kierto kehän suunnasta.
 */
export const COURT_STONES: readonly CourtStone[] = ([
  ["karajakivi_a", -63, 2.45, 0.2, 1.0],
  ["karajakivi_c", -7, 2.3, -0.25, 0.94],
  ["karajakivi_b", 55, 2.5, 0.4, 1.02],
  ["karajakivi_a", 114, 2.35, 2.9, 0.93],
  ["karajakivi_c", 178, 2.55, 0.15, 1.04],
  ["karajakivi_b", -127, 2.4, 3.4, 0.9],
] as const).map(([model, deg, radius, twist, scale]) => {
  const a = (deg * Math.PI) / 180;
  return { model, scale, x: SAGE_HILL.x + Math.sin(a) * radius, z: SAGE_HILL.z + Math.cos(a) * radius, yaw: a + twist };
});

/** Tietäjän laulupaikka kivien keskellä, katse kojulle ja polulle päin. */
export const SAGE_SING: SagePlace = { x: SAGE_HILL.x, z: SAGE_HILL.z, yaw: Math.atan2(-0.62, -0.78) };

/**
 * Opetuskivi: kehän takalaidan kivi, jolle pronssi lasketaan. Tietäjä seisoo sen ulkopuolella kasvot kehän keskelle,
 * joten pelaaja näkee kivien keskeltä hänen kasvonsa, kätensä ja kiven savun, ja valo tulee pelaajan takaa.
 */
export const RITE_STONE = COURT_STONES[2];
/** Etäisyys kiven keskeltä (m): lähin kohta, johon kävelijä mahtuu kiven törmäysympyrän viereen. */
const RITE_REACH = 0.78;
const RITE_ANGLE = Math.atan2(RITE_STONE.x - SAGE_HILL.x, RITE_STONE.z - SAGE_HILL.z);
const behindStone = (d: number): SagePlace =>
  ({ x: RITE_STONE.x + Math.sin(RITE_ANGLE) * d, z: RITE_STONE.z + Math.cos(RITE_ANGLE) * d, yaw: RITE_ANGLE + Math.PI });
export const SAGE_RITE: SagePlace = behindStone(RITE_REACH);
/** Pronssin paikka kiven laella, keskeltä tietäjän puolelle, jotta hän yltää siihen. */
export const RITE_BRONZE: SagePlace = behindStone(0.14);

/** Onko piste käräjäkivillä, eli mäen tasaisella laella. */
export function atCourtStones(x: number, z: number): boolean {
  return Math.hypot(x - SAGE_HILL.x, z - SAGE_HILL.z) <= SAGE_HILL.top;
}

// ---------- Koju, pöytä ja penkit ----------
/** Kojun etusivu osoittaa aukiolle. Pohjan puolimitat ovat `sagehome.py`:n törmäyslaatikko. */
export const SAGE_HUT = { x: -6.2, z: 6.0, yaw: Math.atan2(0.45, -1), hx: 1.4, front: 1.3, back: 1.3 } as const;
export const SAGE_TABLE: SagePlace = { ...sagePoint(SAGE_HUT, 0.3, 3.6), yaw: SAGE_HUT.yaw };
/** Pöydän penkki kojun puolella: istuja katsoo pöydän yli aukiolle. */
export const SAGE_TABLE_BENCH: SagePlace = { ...sagePoint(SAGE_HUT, 0.25, 2.9), yaw: SAGE_HUT.yaw };
/**
 * Tietäjän penkki kauempana pöydästä, istuja polunsuuhun päin. Penkin itäpää on vinossa poispäin mäeltä tulevasta
 * reitistä, joten tietäjä pääsee istumapaikalleen suoraan ilman jyrkkää mutkaa.
 */
export const SAGE_BENCH: SagePlace = { x: -1.7, z: 2.3, yaw: Math.atan2(0.3, -1) };
/** Penkin istuinpinta (m), sama kuin runolaulajan istuvissa leikkeissä. */
export const SAGE_SEAT_HEIGHT = 0.38;
/** Istujan paikka penkin keskeltä ja kanteleen paikka istujasta (penkin +x, m). */
const SIT_OFFSET = -0.42;
const KANTELE_OFFSET = 0.66;
/** Seisovan tietäjän juuri on näin paljon istuimen edessä: silloin jalkaterät ovat jo istujan jalkaterien kohdalla. */
export const SAGE_SEAT_FORWARD = 0.442;

/** Paikka, johon tietäjä kävelee ja jossa hän kääntyy selin penkkiin ennen istumista. */
export const SAGE_PLAY: SagePlace = { ...sagePoint(SAGE_BENCH, SIT_OFFSET, SAGE_SEAT_FORWARD), yaw: SAGE_BENCH.yaw };
/** Kanteleen lepopaikka penkillä, kun tietäjä on mäellä. */
export const SAGE_KANTELE: SagePlace = { ...sagePoint(SAGE_BENCH, SIT_OFFSET + KANTELE_OFFSET, 0), yaw: SAGE_BENCH.yaw };

// ---------- Polut ja puut ----------
/** Tallatut polut: polunsuulta penkille ja kojulle sekä penkiltä kivien väliin. */
export const SAGE_TRAILS: readonly (readonly { x: number; z: number }[])[] = [
  [{ x: SAGE_EXIT.x, z: SAGE_EXIT.z + 4 }, { x: 0.4, z: -4.6 }, { x: -1.6, z: -1.2 }, { x: -3.2, z: 0.9 }],
  [{ x: -1.6, z: -0.2 }, { x: 1.2, z: 1.6 }, { x: 4.0, z: 2.6 }, { x: 6.4, z: 2.9 }],
];

/** Käsin sijoitetut puut, jotka tuovat metsän kojun ja mäen kylkeen. Mukana kulkualueella muutama yksittäinen. */
export const SAGE_TREES: readonly { key: string; x: number; z: number; s: number; yaw: number }[] = [
  { key: "spruce_a", x: -9.3, z: 6.9, s: 1.15, yaw: 0.6 },
  { key: "spruce_b", x: -5.2, z: 9.4, s: 1.1, yaw: 2.4 },
  { key: "pine_b", x: -9.8, z: 1.6, s: 1.15, yaw: 4.0 },
  { key: "birch_a", x: -1.5, z: 8.0, s: 1.05, yaw: 1.2 },
  { key: "pine_a", x: -7.4, z: -5.4, s: 1.2, yaw: 5.1 },
  { key: "birch_b", x: 8.6, z: -6.6, s: 1.0, yaw: 3.3 },
];
