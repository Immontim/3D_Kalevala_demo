import { CatmullRomCurve3, MathUtils, Vector3 } from "three";
import { AMBUSH_ESKER_PATH } from "./ambushLandscape";
import { isWideAmbushTerrain, type AmbushVariant } from "./ambushTerrain";
import { wideLand } from "./ambushWide";
import type { SceneId } from "./app/route";
import { ESKER_PATHS } from "./esker";
import { HERB_TRAIL } from "./herbBogLayout";
import { MARKET_SQUARE } from "./marketLayout";
import { noise2 } from "./noise";
import { SAGE_TRAILS } from "./sageHomeLayout";
import { CAMP_GATE } from "./raiderCampLayout";
import { ROTKO_HEAD_Z, rotkoCenter } from "./rotkoLayout";
import { AMBUSH_RZ, sceneLayout, type SceneExit, type Vec2 } from "./sceneLayout";

export const MARKET_TRAIL_BOULDER = { x: -8.4, z: -11.7, scale: 2.4, yaw: 0.9 };

function exitPoint(exit: SceneExit, forward: number, sideways = 0): Vec2 {
  const dx = Math.sin(exit.yaw), dz = Math.cos(exit.yaw);
  return { x: exit.x + dx * forward + dz * sideways, z: exit.z + dz * forward - dx * sideways };
}

/** Mutkitteleva polku tiheänä murtoviivana: pisteiden väliin lisätään sivuttaista kohinaa. */
function wigglePath(points: Vec2[], seed: number): Vec2[] {
  const out: Vec2[] = [];
  let along = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(len / 2));
    const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
    for (let s = 0; s < steps; s++) {
      const k = s / steps;
      const w = (noise2(along * 0.06 + seed, seed) - 0.5) * 5 * MathUtils.clamp((along - 6) / 10, 0, 1);
      out.push({ x: a.x + (b.x - a.x) * k + nx * w, z: a.z + (b.z - a.z) * k + nz * w });
      along += len / steps;
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

function curve(points: Vec2[], segments: number): Vec2[] {
  return new CatmullRomCurve3(points.map(({ x, z }) => new Vector3(x, 0, z)))
    .getPoints(segments).map(({ x, z }) => ({ x, z }));
}

/** Apajan rajalla ura seuraa poistumiskäytävää ja kaartaa sitten metsän puolelle. */
function forestExit(exit: SceneExit, bend: number): Vec2[] {
  return curve([
    exitPoint(exit, -6), exitPoint(exit, 0), exitPoint(exit, 7),
    exitPoint(exit, 17, bend * 0.35), exitPoint(exit, 29, bend),
  ], 20);
}

/** `ambush`: väijytyksen maasto (vanha totuusarvo = harju). */
export function sceneTrails(scene: SceneId, ambush: AmbushVariant | boolean = false): readonly (readonly Vec2[])[] {
  const variant = typeof ambush === "boolean" ? null : ambush;
  const ambushOnEsker = ambush === true || variant?.terrain === "esker";
  if (scene === "ambush" && variant && isWideAmbushTerrain(variant.terrain)) {
    // Polku seuraa jo valmiiksi kaartuvaa harjun lakea tai rantaa: ei lisäheiluntaa kapealla laella.
    return [wideLand(variant.terrain, variant.side).path];
  }
  const exits = sceneLayout(scene).exits;
  const [north, east, south] = exits;
  if (scene === "esker") {
    const [ridge, branch] = ESKER_PATHS;
    return [
      [
        ...forestExit(north, 7).reverse(),
        ...wigglePath([exitPoint(north, -6), ...ridge.slice(1, -1), exitPoint(south, -6)], 3.1).slice(1),
        ...forestExit(south, -6).slice(1),
      ],
      [...wigglePath([...branch.slice(0, -1), exitPoint(east, -6)], 5.4), ...forestExit(east, -7).slice(1)],
    ];
  }
  if (scene === "wilds") {
    return [
      [
        ...forestExit(north, -8).reverse(),
        ...wigglePath([exitPoint(north, -6), { x: 8, z: -60 }, { x: 2, z: -34 }, { x: -2, z: -18 }], 1.3).slice(1),
      ],
      [
        ...forestExit(east, 9).reverse(),
        ...wigglePath([exitPoint(east, -6), { x: 60, z: 12 }, { x: 34, z: 6 }, { x: 20, z: 3 }], 4.1).slice(1),
      ],
      [
        ...forestExit(south, 6).reverse(),
        ...wigglePath([exitPoint(south, -6), { x: -28, z: 60 }, { x: -16, z: 36 }, { x: -10, z: 22 }], 7.7).slice(1),
      ],
      // Paloaukealle haarautuva polku.
      wigglePath([{ x: 18, z: -16 }, { x: 34, z: -28 }, { x: 46, z: -36 }], 2.9),
    ];
  }
  if (scene === "market") {
    const [exit] = exits;
    return [curve([
      MARKET_SQUARE, { x: -5.8, z: -8.1 }, exitPoint(exit, -5),
      exitPoint(exit, 2), exitPoint(exit, 12, -0.5),
      exitPoint(exit, 24, 2.5), exitPoint(exit, 42, 10), exitPoint(exit, 67, 14),
    ], 56)];
  }
  if (scene === "ambush" && ambushOnEsker) return [AMBUSH_ESKER_PATH];
  if (scene === "raidercamp") {
    // Yksi polku metsästä murroksen aukon läpi päänuotiolle.
    const [exit] = exits;
    return [curve([
      { x: 0.8, z: -0.6 }, { x: 1.2, z: 4 }, CAMP_GATE, { x: 0.9, z: 16 }, exitPoint(exit, -4), exitPoint(exit, 3),
      exitPoint(exit, 16, 2), exitPoint(exit, 40, -4), exitPoint(exit, 66, -2),
    ], 60)];
  }
  if (scene === "herbbog") return [curve([...HERB_TRAIL], 40)];
  if (scene === "rotko") {
    // Kuivunut puronuoma mutkittelee rotkon pohjaa pitkin polunsuulta lipan eteen.
    const pts: Vec2[] = [];
    for (let z = 118; z >= ROTKO_HEAD_Z + 3; z -= 6) pts.push({ x: rotkoCenter(z) + 1.5 * Math.sin(z * 0.11 + 0.7), z });
    return [curve(pts, 90)];
  }
  return [
    ...(scene === "ambush" ? [[
      { x: 0, z: AMBUSH_RZ + 2 }, { x: 0.6, z: 11 }, { x: -0.8, z: 3 },
      { x: 0.7, z: -5 }, { x: -0.4, z: -12 }, { x: 0, z: -AMBUSH_RZ - 2 },
    ]] : []),
    ...(scene === "sagehome" ? SAGE_TRAILS : []),
    ...exits.map((exit, i) => wigglePath([exitPoint(exit, -4), exitPoint(exit, 70)], 3.3 + i)),
  ];
}
