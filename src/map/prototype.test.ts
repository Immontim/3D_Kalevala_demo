import { describe, expect, it } from "vitest";
import { TERRAIN_IDS, mapCell, mapCellTravel } from "./domain";
import { BRIDGE_POSITION, PROTOTYPE_MAP, RIVER_ROUTE } from "./prototype";
import { EAST, WEST, riverConnections } from "./tiles";

/** Käsin sommiteltu 20×20-kartta säilyy vain generaattorin visuaalisena vertailuaineistona. */
describe("vanha vertailukartta", () => {
  it("sisältää kaikki maastot mutta ei enää pelin kiinteitä paikkoja", () => {
    expect(PROTOTYPE_MAP).toMatchObject({ width: 20, height: 20 });
    expect(PROTOTYPE_MAP.cells).toHaveLength(400);
    expect(new Set(PROTOTYPE_MAP.cells.map((cell) => cell.terrainId))).toEqual(new Set(TERRAIN_IDS));
    expect(PROTOTYPE_MAP.cells.every((cell) => cell.siteId === undefined)).toBe(true);
  });

  it("säilyttää käsin sommitellun yhtenäisen joen laatutavoitteena", () => {
    for (let index = 0; index < RIVER_ROUTE.length; index++) {
      const [x, y] = RIVER_ROUTE[index];
      expect(mapCell(PROTOTYPE_MAP, x, y)?.terrainId).toBe("river");
      if (index > 0) {
        const [px, py] = RIVER_ROUTE[index - 1];
        expect(Math.abs(x - px) + Math.abs(y - py)).toBe(1);
      }
    }
  });

  it("säilyttää yhden käyttökelpoisen sillan vertailua varten", () => {
    expect(PROTOTYPE_MAP.cells.filter((cell) => cell.crossingId === "bridge")).toHaveLength(1);
    expect(riverConnections(PROTOTYPE_MAP, BRIDGE_POSITION.x, BRIDGE_POSITION.y)).toBe(EAST | WEST);
    expect(mapCellTravel(mapCell(PROTOTYPE_MAP, BRIDGE_POSITION.x, BRIDGE_POSITION.y)!)).toMatchObject({ passable: true });
  });
});
