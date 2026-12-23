import { describe, expect, it } from "vitest";
import { LOUHI_POST, coverAngle, louhiPost, orbitPoint, walkFacing } from "./louhiMove";
import { sceneLayout, walkableDepth } from "./sceneLayout";

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const open = () => true;

describe("Louhen paikka soturien takana", () => {
  it("avoimella 8 m päässä sankarista, soturit välissä", () => {
    const player = { x: 0, z: 0 };
    const post = louhiPost(player, [{ x: 2, z: 1 }, { x: 2, z: -1 }], { x: -5, z: 5 }, open)!;
    expect(dist(post, player)).toBeCloseTo(LOUHI_POST.distance);
    expect(post.x).toBeGreaterThan(7.5);
  });
  it("eri puolilla olevat soturit eivät saa Louhea vaihtamaan puolta", () => {
    expect(coverAngle({ x: 0, z: 0 }, [{ x: 2, z: 0 }, { x: -2, z: 0 }], { x: 0, z: 6 })).toBeCloseTo(0);
  });
  it("kalmistolla paikka löytyy kaikkialta ja pysyy vähintään viidessä metrissä", () => {
    const layout = sceneLayout("cairnfield");
    const free = (x: number, z: number) => walkableDepth(layout, x, z) > 0.4;
    for (let x = -10; x <= 10; x += 2) for (let z = -10; z <= 10; z += 2) {
      if (!free(x, z)) continue;
      for (const g of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) {
        const post = louhiPost({ x, z }, [{ x: x + g[0], z: z + g[1] }], { x: 0, z: 0 }, free);
        expect(post).not.toBeNull();
        expect(free(post!.x, post!.z)).toBe(true);
        expect(dist(post!, { x, z })).toBeGreaterThanOrEqual(LOUHI_POST.minDistance - 1e-6);
      }
    }
  });
  it("vastakkaiselle puolelle kierretään, ei kävellä sankarin yli", () => {
    const player = { x: 0, z: 0 }, goal = { x: -8, z: 0.5 };
    let louhi = { x: 8, z: 0 }, nearest = Infinity;
    for (let i = 0; i < 400 && dist(louhi, goal) > 0.2; i++) {
      const p = orbitPoint(player, louhi, goal), d = dist(p, louhi);
      louhi = { x: louhi.x + ((p.x - louhi.x) / d) * 0.1, z: louhi.z + ((p.z - louhi.z) / d) * 0.1 };
      nearest = Math.min(nearest, dist(louhi, player));
    }
    expect(dist(louhi, goal)).toBeLessThan(0.3);
    expect(nearest).toBeGreaterThan(7);
  });
  it("perääntyy takaperin kasvot sankariin", () => {
    expect(walkFacing(Math.PI, 0).direction).toBe(-1);
    expect(Math.abs(walkFacing(Math.PI, 0).yaw)).toBeCloseTo(0);
    expect(walkFacing(Math.PI / 2, 0)).toEqual({ yaw: Math.PI / 2, direction: 1 });
  });
});
