// Louhen paikka taistelussa: noin kahdeksan metriä sankarista, omien soturien takana (omistaja 2026-12-23).
// Puhdas geometria ilman Three.js:ää; askeleet ja esteet hoitaa engine/louhi.ts.
export interface Spot { x: number; z: number }

export const LOUHI_POST = {
  /** Tavoite-etäisyys sankarista (m). */
  distance: 8,
  /** Lyhin etäisyys, johon ahtaassa paikassa tyydytään. */
  minDistance: 5,
  /** Yhden metrin vaje etäisyydessä maksaa yhtä paljon kuin tämän verran sivussa (rad) soturien takaa. */
  shortCost: 0.35,
  /** Kiertäessään sankaria Louhi suuntaa tämän verran edemmäs kehällä (rad). */
  orbitStep: 0.4,
} as const;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const at = (p: Spot, angle: number, r: number): Spot => ({ x: p.x + Math.sin(angle) * r, z: p.z + Math.cos(angle) * r });

/**
 * Suunta sankarista soturien taakse. Jos soturit ovat sankarin eri puolilla (keskikohta lähes hänen kohdallaan),
 * suojaa ei ole kummallakaan puolella, ja Louhi pysyy omalla puolellaan.
 */
export function coverAngle(player: Spot, guards: readonly Spot[], louhi: Spot): number {
  const own = Math.atan2(louhi.x - player.x, louhi.z - player.z);
  if (!guards.length) return own;
  let x = 0, z = 0;
  for (const s of guards) {
    const dx = s.x - player.x, dz = s.z - player.z, d = Math.max(0.01, Math.hypot(dx, dz));
    x += dx / d;
    z += dz / d;
  }
  return Math.hypot(x, z) / guards.length < 0.35 ? own : Math.atan2(x, z);
}

/** Paras vapaa paikka: soturien takana kahdeksan metrin päässä, tai lähin sitä vastaava, johon mahtuu. */
export function louhiPost(player: Spot, guards: readonly Spot[], louhi: Spot, free: (x: number, z: number) => boolean): Spot | null {
  const cover = coverAngle(player, guards, louhi);
  let best: Spot | null = null, bestCost = Infinity;
  for (let i = 0; i < 24; i++) {
    const off = Math.ceil(i / 2) * (Math.PI / 12) * (i % 2 ? 1 : -1);
    for (let r = LOUHI_POST.distance; r >= LOUHI_POST.minDistance; r -= 0.5) {
      const p = at(player, cover + off, r);
      if (!free(p.x, p.z)) continue;
      const walk = Math.hypot(p.x - louhi.x, p.z - louhi.z);
      const cost = Math.abs(off) + (LOUHI_POST.distance - r) * LOUHI_POST.shortCost + walk * 0.02;
      if (cost < bestCost) { best = p; bestCost = cost; }
      break; // lyhyempi etäisyys samassa suunnassa on aina huonompi
    }
  }
  return best;
}

/** Seuraava välipiste kohti paikkaa: sankaria kierretään kehällä, ei kävellä hänen ohitseen. */
export function orbitPoint(player: Spot, louhi: Spot, goal: Spot): Spot {
  const a = Math.atan2(louhi.x - player.x, louhi.z - player.z);
  const turn = wrap(Math.atan2(goal.x - player.x, goal.z - player.z) - a);
  if (Math.abs(turn) <= LOUHI_POST.orbitStep) return goal;
  const r = Math.max(Math.hypot(louhi.x - player.x, louhi.z - player.z), Math.hypot(goal.x - player.x, goal.z - player.z));
  return at(player, a + Math.sign(turn) * LOUHI_POST.orbitStep, Math.min(LOUHI_POST.distance, r));
}

/**
 * Vartalon suunta kävellessä: eteenpäin menosuuntaan, tai takaperin, jos eteenpäin kävely kääntäisi selän
 * sankarille. `direction` −1 = kävelyleike takaperin.
 */
export function walkFacing(move: number, toPlayer: number): { yaw: number; direction: 1 | -1 } {
  return Math.abs(wrap(move - toPlayer)) <= 1.75 ? { yaw: move, direction: 1 } : { yaw: wrap(move + Math.PI), direction: -1 };
}
