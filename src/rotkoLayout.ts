// Rotkolaakso (kartan luolalaatta `cave-rock`): rotkon pohja, seinämoduulien ja lipan paikat, maaston korkeus
// ja kuljettava alue. Puhdas moduuli (ei Three.js:ää), jotta mitat voidaan testata. Mallit ja niiden mitat ovat
// assets-src/blender/rotko.py:ssä, suunnitelma docs/ROTKO_INTEGRATION.md:ssä.
//
// Konventio: −z = pohjoinen. Rotko kulkee etelästä (polunsuu, +z) pohjoiseen, ja sen perällä on karhun lippa,
// jonka kasvot katsovat etelään. Seinien takana on harjan korkuinen tasanko.
import { noise2 } from "./noise";
import type { SceneLayout, Vec2 } from "./sceneLayout";

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Rotkon pohjan keskilinja (x) kohdassa z: loiva mutka. */
export function rotkoCenter(z: number): number {
  return 2.4 * Math.sin(z * 0.034 + 0.4) - 1.0;
}
/** Pohjan puolileveys kohdassa z (seinän juuresta seinän juureen 10–14 m). */
export function rotkoHalfWidth(z: number): number {
  return 6.1 + 1.0 * Math.sin(z * 0.058 + 1.1) + 0.5 * Math.sin(z * 0.15 + 2.0);
}

/** Lipan kasvojen tyvilinja (z). Suoja on tästä pohjoiseen (−z) 0,5–4,5 m. */
export const ROTKO_HEAD_Z = -46;
/** Polunsuun portti etelässä. */
export const ROTKO_MOUTH_Z = 60;
/** Seinät päättyvät tähän. Rotkon suulla kallio katkeaa etelään päin katsovaan jyrkänteeseen (ROTKO_MOUTH_FACES). */
const WALLS_END_Z = 56;
const MOUTH_FACE_Z = WALLS_END_Z + 1;

/** Lippa: malli `rotko_lippa`, origo maan tasossa, kasvot etelään (+z). */
export const ROTKO_LIPPA = { x: rotkoCenter(ROTKO_HEAD_Z), z: ROTKO_HEAD_Z, yaw: 0 };

/** Lipan katon korkeus maasta (m) suojan syvyydellä `depth` (m kasvoista pohjoiseen). rotko.py lippa_profile. */
const LIPPA_CEILING: readonly [number, number][] = [
  [-0.55, 7.2], [-0.3, 6.5], [0.25, 5.7], [1.0, 4.6], [1.9, 3.6], [2.9, 2.75], [3.9, 2.0], [4.7, 1.35], [4.95, 0.8], [5.0, 0],
];
export function lippaCeiling(depth: number): number {
  if (depth <= LIPPA_CEILING[0][0]) return Infinity;
  for (let i = 1; i < LIPPA_CEILING.length; i++) {
    const [d1, h1] = LIPPA_CEILING[i];
    if (depth <= d1) {
      const [d0, h0] = LIPPA_CEILING[i - 1];
      return h0 + (h1 - h0) * (depth - d0) / (d1 - d0);
    }
  }
  return 0;
}
/** Lipan suojan puolileveys (m keskeltä), jolla katto on täysi (rotko.py: ov = smooth01(8, 4.5, |x|)). */
export const LIPPA_SHELTER_HALF = 4.5;

/** Piste lipan omissa koordinaateissa: sivulle (x) ja syvyys suojaan (pohjoiseen positiivinen). */
export function lippaLocal(x: number, z: number): { side: number; depth: number } {
  return { side: x - ROTKO_LIPPA.x, depth: ROTKO_LIPPA.z - z };
}

export type RotkoWallKey = "rotko_seina_a" | "rotko_seina_b" | "rotko_seina_c";
/** Seinämoduulien harjakorkeus ja kasvojen etureunan etäisyys origosta (rotko.py, BLENDER_HANDOFF). */
export const ROTKO_WALLS: Record<RotkoWallKey, { rim: number; front: number }> = {
  rotko_seina_a: { rim: 18, front: 0.47 },
  rotko_seina_b: { rim: 15, front: 0.24 },
  rotko_seina_c: { rim: 11, front: 0.42 },
};
const LIPPA_RIM = 12.7;

export interface RotkoWall { key: RotkoWallKey; side: -1 | 1; x: number; z: number; yaw: number; rim: number }

/** Seinät 15 m:n välein kummallekin puolelle, matalat polunsuulla ja korkeimmat keskellä. */
const WALL_PLAN: { side: -1 | 1; z: number; key: RotkoWallKey }[] = [
  ...([[48, "c"], [33, "b"], [18, "a"], [3, "b"], [-12, "a"], [-27, "a"], [-40, "b"]] as const)
    .map(([z, k]) => ({ side: -1 as const, z, key: `rotko_seina_${k}` as RotkoWallKey })),
  ...([[49, "c"], [34, "c"], [19, "b"], [4, "a"], [-11, "b"], [-26, "a"], [-39, "a"]] as const)
    .map(([z, k]) => ({ side: 1 as const, z, key: `rotko_seina_${k}` as RotkoWallKey })),
];

/** Pohjan reunan x kohdassa z puolella `side`. */
export function rotkoEdge(side: -1 | 1, z: number): number {
  return rotkoCenter(z) + side * rotkoHalfWidth(z);
}

export const ROTKO_WALL_PLACEMENTS: readonly RotkoWall[] = WALL_PLAN.map(({ side, z, key }) => {
  const e = 0.6;
  const tx = (rotkoEdge(side, z + e) - rotkoEdge(side, z - e)) / (2 * e);
  // Sisäänpäin osoittava normaali: kohtisuoraan reunaa vastaan, rotkon keskelle päin.
  const nl = Math.hypot(1, tx);
  const nx = -side / nl, nz = side * tx / nl;
  const { front, rim } = ROTKO_WALLS[key];
  const ex = rotkoEdge(side, z);
  return { key, side, x: ex - nx * front, z: z - nz * front, yaw: Math.atan2(nx, nz), rim };
});

/** Harjan korkeus seinän takana puolella `side` kohdassa z (seinämoduulien harjojen välillä lineaarisesti). */
function rimHeight(side: -1 | 1, z: number): number {
  const walls = ROTKO_WALL_PLACEMENTS.filter((w) => w.side === side).sort((a, b) => a.z - b.z);
  if (z <= walls[0].z) return walls[0].rim;
  for (let i = 1; i < walls.length; i++) {
    if (z <= walls[i].z) {
      const a = walls[i - 1], b = walls[i];
      return a.rim + (b.rim - a.rim) * (z - a.z) / (b.z - a.z);
    }
  }
  return walls[walls.length - 1].rim;
}

/** Pohjan korkeus: nousee loivasti polunsuulta lipalle päin (noin 2,6 m). */
export function rotkoFloor(z: number): number {
  return 2.6 * smooth(ROTKO_MOUTH_Z + 6, ROTKO_HEAD_Z + 4, z);
}

/**
 * Maaston korkeus. Pohja on lähes tasainen, ja seinän juuresta 1,8 m taaksepäin maa nousee jyrkästi harjan
 * korkeuteen (piiloon seinämallin taakse). Lipan takana maa nousee vasta takaseinän (5 m) takana.
 */
export function rotkoHeight(x: number, z: number): number {
  const floor = rotkoFloor(Math.max(z, ROTKO_HEAD_Z - 6)) + (noise2(x * 0.35 + 3, z * 0.35) - 0.5) * 0.25;
  const side: -1 | 1 = x < rotkoCenter(z) ? -1 : 1;
  const out = Math.abs(x - rotkoCenter(z)) - rotkoHalfWidth(z);
  let rise = smooth(1.8, 4.2, out) * (rimHeight(side, z) - 0.5) + smooth(4.2, 7, out) * 0.5;
  // Rotkon suun jyrkänteen eteläpuolella maa on metsän tasossa; kasvojen takana tasanko.
  rise *= smooth(MOUTH_FACE_Z - 1.8, MOUTH_FACE_Z - 4.2, z);
  const { side: ls, depth } = lippaLocal(x, z);
  if (depth > -1.5) {
    // Lipan alue: suojassa pohja jatkuu, takaseinän takana maa nousee lipan harjalle.
    if (Math.abs(ls) < 9) rise = Math.max(rise, smooth(5.8, 7.0, depth) * (LIPPA_RIM - 0.4));
    else rise = Math.max(rise, smooth(1.6, 4.0, depth) * (rimHeight(side, z) - 0.5));
  }
  return floor + rise + smooth(3, 12, out) * (noise2(x * 0.07 + 1, z * 0.07) - 0.5) * 3;
}

/** Rotkon suun jyrkänteet: kaksi matalaa seinämoduulia kummallakin puolella kasvot etelään (+z). */
export const ROTKO_MOUTH_FACES: readonly RotkoWall[] = ([-1, 1] as const).flatMap((side) => [8, 24].map((d, i) => {
  const key: RotkoWallKey = i === 0 ? "rotko_seina_c" : "rotko_seina_b";
  const { front, rim } = ROTKO_WALLS[key];
  return { key, side, x: rotkoEdge(side, MOUTH_FACE_Z) + side * d, z: MOUTH_FACE_Z - front, yaw: 0, rim };
}));

/** Kuljettava alue: pohja seinien juuresta 1 m sisään, lipan suoja ja polunsuu etelässä. */
export function rotkoLayout(): SceneLayout {
  const inset = 1.0;
  const left: Vec2[] = [], right: Vec2[] = [];
  for (let z = ROTKO_MOUTH_Z; z >= ROTKO_HEAD_Z - 0.6; z -= 2) {
    const zz = Math.max(z, ROTKO_HEAD_Z + 0.8);
    left.push({ x: rotkoEdge(-1, zz) + inset, z: zz });
    right.push({ x: rotkoEdge(1, zz) - inset, z: zz });
  }
  const cx = ROTKO_LIPPA.x, back = ROTKO_LIPPA.z - 4.3, sh = LIPPA_SHELTER_HALF - 0.3;
  const notch: Vec2[] = [
    { x: cx - sh - 0.8, z: ROTKO_HEAD_Z + 0.4 }, { x: cx - sh, z: ROTKO_HEAD_Z - 1.5 }, { x: cx - sh + 0.6, z: back },
    { x: cx + sh - 0.6, z: back }, { x: cx + sh, z: ROTKO_HEAD_Z - 1.5 }, { x: cx + sh + 0.8, z: ROTKO_HEAD_Z + 0.4 },
  ];
  const bounds = [...left, ...notch, ...right.reverse()];
  const mouth = rotkoCenter(ROTKO_MOUTH_Z);
  return {
    bounds,
    arena: { x: rotkoCenter(-30), z: -30, radius: 6 },
    exits: [{ id: "south", x: mouth, z: ROTKO_MOUTH_Z, yaw: 0, width: 4, mapDir: "s" }],
  };
}

/** Karhun pesä lipan alla ja kätkö sen takaosassa ison lohkareen takana. */
export const ROTKO_DEN = { x: ROTKO_LIPPA.x + 0.8, z: ROTKO_HEAD_Z - 2.4, yaw: 2.6 };
export const ROTKO_CACHE = { x: ROTKO_LIPPA.x - 3.2, z: ROTKO_HEAD_Z - 3.9 };
/** Kätkön peittävä lohkare (lohkare_b) suojan länsilaidalla. */
export const ROTKO_CACHE_STONE = { key: "lohkare_b", x: ROTKO_LIPPA.x - 2.5, z: ROTKO_HEAD_Z - 2.2, yaw: 0.5, scale: 0.75 };

/** Pohjan siirtolohkareet: malli, paikka, kierto, mittakaava (törmäys world.ts:n PROP_COLLIDERS). */
export const ROTKO_BOULDERS: readonly { key: string; x: number; z: number; yaw: number; scale: number }[] = [
  { key: "lohkare_c", x: rotkoEdge(-1, 57) + 1.2, z: 58.5, yaw: 0.4, scale: 1.1 },
  { key: "lohkare_b", x: rotkoEdge(1, 58) - 0.8, z: 57.5, yaw: 1.9, scale: 1.0 },
  { key: "lohkare_a", x: rotkoCenter(41) + 2.6, z: 41, yaw: 0.7, scale: 1.0 },
  { key: "lohkare_d", x: rotkoEdge(-1, 30) + 2.4, z: 30, yaw: 2.2, scale: 1.0 },
  { key: "lohkare_c", x: rotkoEdge(1, 12) - 3.0, z: 12, yaw: 4.1, scale: 0.9 },
  { key: "lohkare_a", x: rotkoEdge(-1, 4) + 1.9, z: 4, yaw: 1.2, scale: 1.3 },
  { key: "lohkare_b", x: rotkoCenter(-8) - 1.4, z: -8, yaw: 3.0, scale: 0.8 },
  { key: "lohkare_d", x: rotkoEdge(1, -20) - 2.0, z: -20, yaw: 0.3, scale: 1.2 },
  { key: "lohkare_a", x: rotkoEdge(-1, -33) + 2.2, z: -33, yaw: 5.1, scale: 0.9 },
  ROTKO_CACHE_STONE,
];

/** Louhikot seinän juurella: origo seinän juuressa, louhikko ulottuu 5 m eteen (rotko.py build_louhikko). */
export const ROTKO_SCREES: readonly { side: -1 | 1; z: number }[] = [
  { side: -1, z: 24 }, { side: 1, z: 2 }, { side: -1, z: -19 }, { side: 1, z: -32 },
];

/** Aarniokuuset rotkon pohjalla (kuljettavan alueen laidoilla). */
export const ROTKO_FLOOR_SPRUCES: readonly { key: "aarniokuusi_a" | "aarniokuusi_b"; x: number; z: number; scale: number }[] = [
  { key: "aarniokuusi_a", x: rotkoEdge(1, 46) - 2.4, z: 46, scale: 0.95 },
  { key: "aarniokuusi_b", x: rotkoEdge(-1, 37) + 2.2, z: 37, scale: 0.9 },
  { key: "aarniokuusi_a", x: rotkoEdge(1, 26) - 2.6, z: 26, scale: 0.85 },
  { key: "aarniokuusi_b", x: rotkoEdge(-1, 10) + 2.5, z: 10, scale: 1.0 },
  { key: "aarniokuusi_a", x: rotkoEdge(1, -4) - 2.3, z: -4, scale: 0.9 },
  { key: "aarniokuusi_b", x: rotkoEdge(-1, -24) + 2.8, z: -24, scale: 0.85 },
];
