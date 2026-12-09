// Kilvettömän soturin suojalähestyminen. Kohtaus tarkistaa törmäykset ja maaston korkeuden.
import type { Vec2 } from "./sceneLayout";

export const COVER_APPROACH = { reach: 5.2, progress: 0.65, padding: 0.28 };

export interface CoverObstacle extends Vec2 { radius: number; id: string }

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

/** Valitse lähimmistä suojista piste, joka vie lähemmäs pelaajaa ja on saavutettavissa esteen takaa. */
export function coverApproach(
  enemy: Vec2,
  player: Vec2,
  radius: number,
  obstacles: readonly CoverObstacle[],
  routeClear: (to: Vec2) => boolean,
  covers: (to: Vec2, obstacle: CoverObstacle) => boolean,
): Vec2 | null {
  const startDistance = distance(enemy, player);
  let best: Vec2 | null = null;
  let bestScore = Infinity;
  for (const obstacle of obstacles) {
    const away = distance(obstacle, player);
    if (away <= 0.01 || away >= startDistance) continue;

    const dx = (obstacle.x - player.x) / away;
    const dz = (obstacle.z - player.z) / away;
    const gap = obstacle.radius + radius + COVER_APPROACH.padding;
    for (const side of [0, -0.75, 0.75]) {
      const offset = obstacle.radius * side;
      const to = { x: obstacle.x + dx * gap - dz * offset, z: obstacle.z + dz * gap + dx * offset };
      const length = distance(enemy, to);
      const progress = startDistance - distance(to, player);
      if (length > COVER_APPROACH.reach || progress < COVER_APPROACH.progress || length > progress + 2.8) continue;

      const score = length - progress * 0.9 + Math.abs(side) * 0.15;
      if (score >= bestScore || !covers(to, obstacle) || !routeClear(to)) continue;
      best = to;
      bestScore = score;
    }
  }
  return best;
}
