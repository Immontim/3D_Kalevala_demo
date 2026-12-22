// Koivurannan sommittelu: väen paikat ovat vapaita ja saavutettavissa polunsuulta, ja aitaus sulkeutuu.
import { describe, expect, it } from "vitest";
import { CollisionWorld } from "./collision";
import {
  FARM_CHILD_SPOTS, FARM_COOP, FARM_DOG_SPOTS, FARM_EXIT, FARM_FIRE, FARM_FISH_RACK, FARM_FISH_TABLE, FARM_GOODS, FARM_HIDES, FARM_HOUSE,
  FARM_MASTER_SPOTS, FARM_MISTRESS_SPOTS, FARM_NET, FARM_PEN, FARM_PIGS, FARM_SAUNA, FARM_TABLE, FARM_TODDLER_SPOTS, FARM_TREES,
  FARM_TROUGH, farmLocal, penPanels,
} from "./lakeFarmLayout";
import { NavGrid } from "./navGrid";
import { sceneLayout, walkableDepth } from "./sceneLayout";

const layout = sceneLayout("lakefarm");

function obstacles() {
  const world = new CollisionWorld();
  const solid = { blocksMovement: true, blocksMelee: false };
  for (const [id, b] of [["house", FARM_HOUSE], ["sauna", FARM_SAUNA]] as const) {
    const c = farmLocal(b, 0, (b.front - b.back) / 2);
    world.add({ id, kind: "box", ...c, yaw: b.yaw, halfX: b.hx, halfZ: (b.front + b.back) / 2, ...solid });
  }
  penPanels().forEach((p, i) => world.add({ id: `pen${i}`, kind: "box", ...p, halfX: 0.69, halfZ: 0.08, ...solid }));
  for (const [id, b] of [["table", FARM_TABLE], ["fishTable", FARM_FISH_TABLE]] as const) world.add({ id, kind: "box", ...b, halfX: 1.2, halfZ: 0.42, ...solid });
  for (const [id, b] of [["rack", FARM_FISH_RACK], ["net", FARM_NET]] as const) world.add({ id, kind: "box", x: b.x, z: b.z, yaw: b.yaw, halfX: b.half + 0.1, halfZ: 0.12, ...solid });
  world.add({ id: "hides", kind: "box", ...FARM_HIDES, halfX: 1.3, halfZ: 0.25, ...solid });
  world.add({ id: "coop", kind: "box", ...FARM_COOP, halfX: 0.9, halfZ: 0.75, ...solid });
  world.add({ id: "fire", kind: "circle", ...FARM_FIRE, radius: 0.8, ...solid });
  FARM_TREES.forEach((p, i) => world.add({ id: `tree${i}`, kind: "circle", x: p.x, z: p.z, radius: 0.3, ...solid }));
  FARM_GOODS.forEach((p, i) => world.add({ id: `goods${i}`, kind: "circle", x: p.x, z: p.z, radius: 0.3, ...solid }));
  return world;
}

const SPOTS = Object.entries({ isäntä: FARM_MASTER_SPOTS, emäntä: FARM_MISTRESS_SPOTS, lapsi: FARM_CHILD_SPOTS, pikkulapsi: FARM_TODDLER_SPOTS })
  .flatMap(([who, spots]) => Object.entries(spots).map(([key, p]) => ({ id: `${who}.${key}`, ...p })))
  .concat(FARM_DOG_SPOTS.map((p, i) => ({ id: `koira.${i}`, ...p })));

describe("Koivurannan sommittelu", () => {
  const world = obstacles();
  const free = (x: number, z: number) => walkableDepth(layout, x, z) > 0.4 && world.discFree(x, z, 0.3);

  it("jokainen askarepaikka on vapaa ja saavutettavissa polunsuulta", () => {
    const grid = new NavGrid({ minX: -17, maxX: 18, minZ: -13, maxZ: 15, cell: 0.7, free });
    const from = { x: FARM_EXIT.x - Math.sin(FARM_EXIT.yaw) * 2.5, z: FARM_EXIT.z - Math.cos(FARM_EXIT.yaw) * 2.5 };
    expect(free(from.x, from.z)).toBe(true);
    for (const p of SPOTS) {
      expect(free(p.x, p.z), p.id).toBe(true);
      expect(grid.path(from, p), p.id).not.toBeNull();
    }
  });

  it("aitaus sulkeutuu, ja jokaisella sialla on oma osansa sen sisällä", () => {
    expect(penPanels()).toHaveLength(24);
    for (const [i, a] of FARM_PIGS.entries()) {
      expect(a.x0).toBeGreaterThan(FARM_PEN.x0);
      expect(a.x1).toBeLessThan(FARM_PEN.x1);
      expect(a.z0).toBeGreaterThan(FARM_PEN.z0);
      expect(a.z1).toBeLessThan(FARM_PEN.z1);
      for (const b of FARM_PIGS.slice(i + 1)) expect(a.x1 <= b.x0 || b.x1 <= a.x0 || a.z1 <= b.z0 || b.z1 <= a.z0, `${a.id}/${b.id}`).toBe(true);
    }
    expect(FARM_TROUGH.x + FARM_TROUGH.halfX).toBeLessThan(FARM_PEN.x1);
  });
});
