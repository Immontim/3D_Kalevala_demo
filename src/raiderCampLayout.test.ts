import { describe, expect, it } from "vitest";
import { FINAL_CAMP } from "./finalCamp";
import { FIRE_RUN } from "./kouranenFire";
import {
  AWAKE_SPOTS, BARRICADES, CAMP_ARENA, CAMP_FIRES, CAMP_GATE, CAMP_HOUSES, CAMP_PROPS, GUARD_SPOTS, KOURANEN_SPOT, PRISON, houseDoor, houseOf,
} from "./raiderCampLayout";
import { SCENE_LAYOUTS, entrySpawn, walkableDepth } from "./sceneLayout";

const layout = SCENE_LAYOUTS.raidercamp;
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const solids = [
  ...CAMP_HOUSES.map((h) => ({ x: h.x, z: h.z, r: h.r })), ...CAMP_FIRES.map((f) => ({ x: f.x, z: f.z, r: f.r })), { ...PRISON, r: 1.6 },
];

describe("pääleirin asettelu", () => {
  it("sankari tulee polulta hälytysrajan takaa ja näkee vahdit aukossa", () => {
    const spawn = entrySpawn(layout);
    expect(Math.min(...GUARD_SPOTS.map((g) => dist(g, spawn)))).toBeGreaterThan(FINAL_CAMP.gateRange);
    expect(dist(entrySpawn(layout), CAMP_GATE)).toBeLessThan(20);
  });

  it("murroksen aukko on kuljettava ja muuten kiinni", () => {
    for (const b of BARRICADES) expect(Math.abs(b.x - CAMP_GATE.x) - 1.8).toBeGreaterThan(1.0);
    expect(walkableDepth(layout, CAMP_GATE.x, CAMP_GATE.z)).toBeGreaterThan(2);
  });

  it("kaikki paikat ovat alueella, vapaita ja erillään", () => {
    const spots = [...GUARD_SPOTS, ...AWAKE_SPOTS, KOURANEN_SPOT, ...CAMP_HOUSES.flatMap((h) => Object.values(houseDoor(h)))];
    for (const p of spots) {
      expect(walkableDepth(layout, p.x, p.z), JSON.stringify(p)).toBeGreaterThan(0.6);
      for (const s of solids) expect(dist(p, s), JSON.stringify([p, s])).toBeGreaterThan(s.r + 0.45);
    }
    for (const p of CAMP_PROPS) {
      expect(walkableDepth(layout, p.x, p.z), p.key).toBeGreaterThan(-1);
      for (const s of solids) expect(dist(p, s), JSON.stringify([p, s])).toBeGreaterThan(s.r + 0.3);
    }
    solids.forEach((a, i) => solids.slice(i + 1).forEach((b) => expect(dist(a, b)).toBeGreaterThan(a.r + b.r + 1.2)));
  });

  it("jokaisella tulijalla on koti", () => {
    for (const who of [0, 1, 2, 3, "kouranen"] as const) expect(houseOf(who).home).toContain(who);
  });

  it("jostakin tulesta ylettyy kaikkialle taistelupaikalla ja portille", () => {
    const points = Array.from({ length: 16 }, (_, i) => ({
      x: CAMP_ARENA.x + Math.sin(i * Math.PI / 8) * CAMP_ARENA.radius, z: CAMP_ARENA.z + Math.cos(i * Math.PI / 8) * CAMP_ARENA.radius,
    }));
    for (const p of [...points, CAMP_GATE]) expect(Math.min(...CAMP_FIRES.map((f) => dist(f, p)))).toBeLessThan(FIRE_RUN.maxLength);
  });
});
