import { describe, expect, it } from "vitest";
import {
  ROTKO_BOULDERS, ROTKO_CACHE, ROTKO_CACHE_STONE, ROTKO_DEN, ROTKO_FLOOR_SPRUCES, ROTKO_HEAD_Z, ROTKO_LIPPA,
  ROTKO_MOUTH_Z, ROTKO_WALL_PLACEMENTS, ROTKO_WALLS, lippaCeiling, rotkoCenter, rotkoEdge, rotkoFloor, rotkoHeight, rotkoLayout,
} from "./rotkoLayout";
import { entrySpawn, walkableDepth } from "./sceneLayout";

const layout = rotkoLayout();

describe("rotkolaakso", () => {
  it("saapuminen on etelän polunsuulla ja katse rotkoon päin", () => {
    const spawn = entrySpawn(layout);
    expect(walkableDepth(layout, spawn.x, spawn.z)).toBeGreaterThan(0.5);
    expect(spawn.z).toBeGreaterThan(ROTKO_MOUTH_Z - 6);
    expect(Math.cos(spawn.yaw)).toBeLessThan(-0.9);       // katse pohjoiseen (−z)
  });

  it("seinien kasvot ovat kuljettavan alueen ulkopuolella noin metrin päässä", () => {
    for (const w of ROTKO_WALL_PLACEMENTS) {
      const face = { x: w.x + Math.sin(w.yaw) * ROTKO_WALLS[w.key].front, z: w.z + Math.cos(w.yaw) * ROTKO_WALLS[w.key].front };
      const depth = walkableDepth(layout, face.x, face.z);
      if (w.z < ROTKO_HEAD_Z + 4) continue;                // perällä seinä jatkuu lipan taakse
      expect(depth, `${w.key} ${w.z}`).toBeLessThan(-0.6);
      expect(depth, `${w.key} ${w.z}`).toBeGreaterThan(-1.6);
      expect(Math.sign(Math.sin(w.yaw)), "kasvot rotkoon päin").toBe(-w.side);
    }
  });

  it("pohja on kulkukelpoinen koko matkalta, ja seinien takana maa nousee harjalle", () => {
    for (let z = ROTKO_HEAD_Z + 1; z < ROTKO_MOUTH_Z - 4; z += 3) {
      expect(walkableDepth(layout, rotkoCenter(z), z), `z ${z}`).toBeGreaterThan(3);
      expect(Math.abs(rotkoHeight(rotkoCenter(z), z) - rotkoFloor(z))).toBeLessThan(0.3);
    }
    for (const w of ROTKO_WALL_PLACEMENTS) {
      const x = rotkoEdge(w.side, w.z) + w.side * 6;
      expect(rotkoHeight(x, w.z) - rotkoFloor(w.z), `${w.key} ${w.z}`).toBeGreaterThan(w.rim - 4);
    }
  });

  it("lipan alla on suoja: pesä ja kätkö ovat kuljettavalla alueella ja katto riittää karhulle", () => {
    expect(walkableDepth(layout, ROTKO_DEN.x, ROTKO_DEN.z)).toBeGreaterThan(0.7);
    expect(walkableDepth(layout, ROTKO_CACHE.x, ROTKO_CACHE.z)).toBeGreaterThan(0.2);
    expect(Math.hypot(ROTKO_CACHE.x - ROTKO_CACHE_STONE.x, ROTKO_CACHE.z - ROTKO_CACHE_STONE.z)).toBeGreaterThan(1.6 * ROTKO_CACHE_STONE.scale);
    expect(lippaCeiling(ROTKO_LIPPA.z - ROTKO_DEN.z)).toBeGreaterThan(2.3);
    expect(lippaCeiling(4)).toBeGreaterThan(1.8);
    expect(lippaCeiling(4)).toBeLessThan(2.1);
    expect(lippaCeiling(-1)).toBe(Infinity);
    // Suojan maa ei nouse katon läpi.
    for (let d = 0.5; d <= 4.3; d += 0.5) {
      expect(rotkoHeight(ROTKO_LIPPA.x, ROTKO_LIPPA.z - d) - rotkoFloor(ROTKO_LIPPA.z - d)).toBeLessThan(0.3);
    }
  });

  it("lohkareet ja pohjan aarniokuuset ovat rotkon pohjalla, eivät seinän sisällä", () => {
    for (const p of [...ROTKO_BOULDERS, ...ROTKO_FLOOR_SPRUCES]) {
      expect(walkableDepth(layout, p.x, p.z), `${p.key} ${p.z}`).toBeGreaterThan(-1);
    }
  });
});
