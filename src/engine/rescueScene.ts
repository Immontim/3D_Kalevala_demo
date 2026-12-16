// Pelastuskohtausten (matkalaispari, kulkukauppias) yhteinen sommittelu: ahdistettu on polun
// keskivaiheilla, Pohjan soturit tulevat polun toisesta päästä ja sankari toisesta.
import * as THREE from "three";
import { isWideAmbushTerrain, parseAmbushSite } from "../ambushTerrain";
import { wideLand } from "../ambushWide";
import { sceneTrails } from "../sceneTrails";
import { g } from "./state";

/** Ahdistettu huomaa sankarin aikaisintaan näin pitkän ajan päästä (s), jotta polunsuun vihje ei peitä avunhuutoa. */
const NOTICE_DELAY = 2.2;

export interface RescueScene {
  seed: number;
  /** Ahdistetun paikka polulla. */
  meetZ: number;
  /** Soturien tulopaikka polun etupäässä. */
  warriorZ: number;
  /** Etäisyys ahdistetusta, jolla sankari "näkyy" (m). */
  noticeRange: number;
  path: readonly { x: number; z: number }[];
}

export function rescueSceneFor(site: string | null): RescueScene {
  const parsed = parseAmbushSite(site);
  const variant = { terrain: parsed?.terrain ?? "forest", side: parsed?.side ?? "r" } as const;
  const path = sceneTrails("ambush", variant)[0].slice().sort((a, b) => a.z - b.z);
  const seed = parsed?.seed ?? 0;
  // Pienillä polkumaastoilla (metsä, harju, suo) sankari tulee +z-päästä noin z = 15:ssä.
  if (!isWideAmbushTerrain(variant.terrain)) return { seed, path, meetZ: -1, warriorZ: -13, noticeRange: 20 };
  // Laajalla maastolla ahdistettu on kohtaamispisteessä ja soturit tulevat sen takaa.
  const { meet } = wideLand(variant.terrain, variant.side);
  return { seed, path, meetZ: meet.z, warriorZ: meet.z - 15, noticeRange: 34 };
}

export function rescuePathX({ path }: RescueScene, z: number) {
  const right = path.findIndex((point) => point.z > z);
  if (right < 0) return path[path.length - 1].x;
  if (right === 0) return path[0].x;
  const a = path[right - 1], b = path[right];
  return THREE.MathUtils.lerp(a.x, b.x, (z - a.z) / (b.z - a.z));
}

/** Soturien lähtöpaikat polun etupäässä: kärki polulla, toinen sen vierellä tai takana. */
export function rescueWarriorSpots(scene: RescueScene): { x: number; z: number }[] {
  const at = (dz: number, dx: number) => ({ x: rescuePathX(scene, scene.warriorZ + dz) + dx, z: scene.warriorZ + dz });
  return [at(0, 0), at(-1.4, -1.4), at(-1.2, 1.4), at(-3, 0.4)];
}

/** Sankari on näkyvissä, tai jokin muu (osuma, tulitus) on jo herättänyt soturit. */
export function rescueNoticed(scene: RescueScene, at: { x: number; z: number }, waited: number) {
  const near = Math.hypot(g.player.pos.x - at.x, g.player.pos.z - at.z) <= scene.noticeRange;
  return (near && waited >= NOTICE_DELAY) || g.enemies.some((enemy) => enemy.ai?.lurk === 0);
}
