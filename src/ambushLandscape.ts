import { eskerHeight, ridgeX } from "./esker";
import { noise2 } from "./noise";
import { AMBUSH_RZ, SCENE_LAYOUTS, ambushRim, type SceneLayout, type Vec2 } from "./sceneLayout";
import { isWideAmbushTerrain, type AmbushVariant } from "./ambushTerrain";
import { wideLand } from "./ambushWide";

export const AMBUSH_ESKER_RELIEF = 0.64;

/** Loiva laki kaartuu väijytyksen molempien polunsuiden (x = 0) läpi. */
function ambushEskerTrailX(z: number): number {
  return 0.95 * Math.sin(z * Math.PI / AMBUSH_RZ);
}

/** Muunna väijytyspiste hirviapajan harjuprofiilin koordinaatteihin. */
export function ambushEskerSourceX(x: number, z: number): number {
  return x + ridgeX(z) - ambushEskerTrailX(z);
}

export const AMBUSH_ESKER_PATH = Array.from({ length: 41 }, (_, i) => {
  const z = (20 - i) * AMBUSH_RZ / 4;
  return { x: ambushEskerTrailX(z), z };
});

export function ambushEskerHeight(x: number, z: number): number {
  return eskerHeight(ambushEskerSourceX(x, z), z) * AMBUSH_ESKER_RELIEF;
}

/** Metsälinjan länsipuolella matala, repalereunainen suoniitty, jonka keskusta on puuton. */
export function ambushBogMix(x: number, z: number): number {
  const edge = Math.hypot((x + 25) / 24, z / 48) + (noise2(x * 0.06 + 2, z * 0.06) - 0.5) * 0.16;
  const t = Math.min(1, Math.max(0, (edge - 0.68) / 0.29));
  return 1 - t * t * (3 - 2 * t);
}

/**
 * Suopolun laajennus länteen (v09.23): avoimen suon kuljettava alue jatkuu noin 28 m:iin, ja raja kulkee
 * tummavetisten suonsilmien kautta. Itäpuoli ja polunsuut ovat ennallaan.
 */
export const AMBUSH_BOG_WEST = 28;
function bogWestX(z: number): number {
  const t = Math.min(1, Math.abs(z) / AMBUSH_RZ);
  return -Math.pow(1 - Math.pow(t, 2.5), 1 / 2.5) * AMBUSH_BOG_WEST * (1 + (noise2(z * 0.13 + 4, 1.7) - 0.5) * 0.12);
}

/** Suonsilmät: rajan silmät ovat reunalla (keskipiste reunaviivalla), kauempana suolla lisää silmiä näkymäksi. */
export const AMBUSH_BOG_POOLS: readonly { x: number; z: number; r: number }[] = [
  ...([[12.8, 1.7], [7.4, 2.4], [1.8, 2.8], [-4.0, 2.2], [-9.4, 2.6], [-13.6, 1.8]] as const)
    .map(([z, r]) => ({ x: bogWestX(z), z, r })),
  { x: -36, z: 6, r: 3.2 }, { x: -41, z: -11, r: 2.4 }, { x: -33, z: -21, r: 2.0 }, { x: -43, z: 15, r: 2.7 },
  { x: -31, z: 24, r: 1.6 },
];

/** Suonsilmän painuma 0..1 (1 = silmän keskusta). */
export function ambushBogPool(x: number, z: number, pools: readonly { x: number; z: number; r: number }[] = AMBUSH_BOG_POOLS): number {
  let p = 0;
  for (const pool of pools) {
    const d = Math.hypot(x - pool.x, z - pool.z) / pool.r;
    if (d < 1.15) p = Math.max(p, 1 - smoothT(d, 0.7, 1.1));
  }
  return p;
}
const smoothT = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function bogLayout(): SceneLayout {
  const base = SCENE_LAYOUTS.ambush;
  const bounds: Vec2[] = [];
  for (let i = 0; i < 64; i++) {
    const p = ambushRim((i / 64) * Math.PI * 2);
    bounds.push(p.x < 0 ? { x: bogWestX(p.z), z: p.z } : p);
  }
  return { ...base, bounds };
}

/** Väijytyksen kuljettava alue ja polunsuut maaston mukaan. */
export function ambushLayout(variant: AmbushVariant): SceneLayout {
  if (variant.terrain === "bog") return bogLayout();
  if (isWideAmbushTerrain(variant.terrain)) return wideLand(variant.terrain, variant.side).layout;
  return SCENE_LAYOUTS.ambush;
}
