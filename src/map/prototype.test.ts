import { describe, expect, it } from "vitest";
import { parseAppRoute, sceneUrl } from "../app/route";
import { sceneLayout } from "../sceneLayout";
import { parseCampaign, serializeCampaign } from "./campaign";
import { TERRAIN_IDS, createWorldMapState, mapCell, mapCellTravel, moveOnMap } from "./domain";
import {
  CAIRNFIELD_POSITION,
  BRIDGE_POSITION,
  LAKESIDE_POSITION,
  PROTOTYPE_MAP,
  PROTOTYPE_START,
  RIVER_ROUTE,
  YARD_POSITION,
} from "./prototype";
import { completeSiteInstances } from "./siteInstances";
import { MARKET_POSITION, MARKET_SITE_ID, discoverVisibleSites, mapSiteDefinition, sceneForMapSite, siteIdAt } from "./sites";
import { newCampaign } from "./storage";
import { EAST, WEST, riverConnections } from "./tiles";

describe("prototyyppikartta", () => {
  it("sisältää 20 × 20 ruutua ja kaikki seitsemän maastoa", () => {
    expect(PROTOTYPE_MAP.cells).toHaveLength(400);
    const terrains = new Set(PROTOTYPE_MAP.cells.map((cell) => cell.terrainId));
    expect([...terrains].sort()).toEqual([...TERRAIN_IDS].sort());
  });

  it("käyttää jokaiselle kiinteälle karttapaikalle rekisteröityä määritelmää", () => {
    for (const cell of PROTOTYPE_MAP.cells) {
      if (cell.siteId) expect(mapSiteDefinition(cell.siteId)).toBeDefined();
    }
  });

  it("kaivertaa yhtenäisen joen järvestä ulkoveteen osumatta paikkoihin", () => {
    const occupied = new Set<string>();
    for (const [index, [x, y]] of RIVER_ROUTE.entries()) {
      expect(mapCell(PROTOTYPE_MAP, x, y)?.terrainId).toBe("river");
      expect(occupied.has(`${x},${y}`)).toBe(false);
      occupied.add(`${x},${y}`);
      if (index > 0) {
        const [previousX, previousY] = RIVER_ROUTE[index - 1];
        expect(Math.abs(x - previousX) + Math.abs(y - previousY)).toBe(1);
      }
    }
    for (const position of [PROTOTYPE_START, YARD_POSITION, LAKESIDE_POSITION, CAIRNFIELD_POSITION]) {
      expect(occupied.has(`${position.x},${position.y}`)).toBe(false);
    }
    const [firstX, firstY] = RIVER_ROUTE[0];
    const [lastX, lastY] = RIVER_ROUTE.at(-1)!;
    expect(mapCell(PROTOTYPE_MAP, firstX, firstY - 1)?.terrainId).toBe("water");
    expect(mapCell(PROTOTYPE_MAP, lastX + 1, lastY)?.terrainId).toBe("water");
  });

  it("säilyttää kaikki pakolliset paikat saavutettavina aloituksesta", () => {
    const targets = new Set([YARD_POSITION, LAKESIDE_POSITION, CAIRNFIELD_POSITION, MARKET_POSITION]
      .map(({ x, y }) => `${x},${y}`));
    const visited = new Set([`${PROTOTYPE_START.x},${PROTOTYPE_START.y}`]);
    const queue: { x: number; y: number }[] = [{ ...PROTOTYPE_START }];
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = current.x + dx, y = current.y + dy;
        const key = `${x},${y}`;
        const cell = mapCell(PROTOTYPE_MAP, x, y);
        if (cell && mapCellTravel(cell).passable && !visited.has(key)) {
          visited.add(key);
          queue.push({ x, y });
        }
      }
    }
    for (const target of targets) expect(visited.has(target)).toBe(true);
  });

  it("sijoittaa yhden sillan vaakasuoraan jokiosuuteen", () => {
    const bridges = PROTOTYPE_MAP.cells.filter((cell) => cell.crossingId === "bridge");
    expect(bridges).toHaveLength(1);
    expect(mapCell(PROTOTYPE_MAP, BRIDGE_POSITION.x, BRIDGE_POSITION.y)).toMatchObject({
      terrainId: "river",
      crossingId: "bridge",
    });
    expect(RIVER_ROUTE).toContainEqual([BRIDGE_POSITION.x, BRIDGE_POSITION.y]);
    expect(riverConnections(PROTOTYPE_MAP, BRIDGE_POSITION.x, BRIDGE_POSITION.y)).toBe(EAST | WEST);
    expect(mapCellTravel(mapCell(PROTOTYPE_MAP, BRIDGE_POSITION.x, BRIDGE_POSITION.y - 1)!).passable).toBe(true);
    expect(mapCellTravel(mapCell(PROTOTYPE_MAP, BRIDGE_POSITION.x, BRIDGE_POSITION.y + 1)!).passable).toBe(true);
    for (const [x, y] of RIVER_ROUTE) {
      const cell = mapCell(PROTOTYPE_MAP, x, y)!;
      expect(mapCellTravel(cell).passable).toBe(x === BRIDGE_POSITION.x && y === BRIDGE_POSITION.y);
    }
  });

  it("aloitusruutu on kuljettava, ja kartassa ei ole kiinteää pihaa (pihat ovat kampanjan instansseja)", () => {
    expect(mapCell(PROTOTYPE_MAP, PROTOTYPE_START.x, PROTOTYPE_START.y)?.terrainId).not.toBe("water");
    expect(PROTOTYPE_MAP.cells.some((cell) => cell.siteId === "yard")).toBe(false);
    expect(mapCellTravel(mapCell(PROTOTYPE_MAP, YARD_POSITION.x, YARD_POSITION.y)!).passable).toBe(true);
  });

  it("vanhan tallennuksen tietäjän mökin paikka on rantaruutu, ja uusi mökki on arvottu", () => {
    const cell = mapCell(PROTOTYPE_MAP, LAKESIDE_POSITION.x, LAKESIDE_POSITION.y);
    expect(PROTOTYPE_MAP.cells.some((c) => c.siteId === "lakeside")).toBe(false);
    expect(cell?.terrainId).not.toBe("water");
    const neighbours = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => mapCell(PROTOTYPE_MAP, LAKESIDE_POSITION.x + dx, LAKESIDE_POSITION.y + dy)?.terrainId);
    expect(neighbours).toContain("water");
  });

  it("rantamarkkinoille pääsee kartan länsirannalla ja 3D-polku palauttaa kuljettavaan pohjoisruutuun", () => {
    const { x, y } = MARKET_POSITION;
    expect(x).toBe(1);
    expect(mapCell(PROTOTYPE_MAP, x - 1, y)?.terrainId).toBe("water");
    const approaching = createWorldMapState(PROTOTYPE_MAP, { x, y: y - 1 });
    const arrival = moveOnMap(PROTOTYPE_MAP, approaching, "down");
    expect(arrival.moved).toBe(true);
    const site = siteIdAt(PROTOTYPE_MAP, [], arrival.state.x, arrival.state.y);
    expect(site).toBe(MARKET_SITE_ID);
    expect(discoverVisibleSites(PROTOTYPE_MAP, [], approaching)).toContain(MARKET_SITE_ID);
    expect(sceneForMapSite(site)).toBe("market");
    expect(parseAppRoute(sceneUrl("http://localhost/", "market", true, site))).toMatchObject({
      mode: "scene", scene: "market", returnToMap: true, site: MARKET_SITE_ID,
    });
    expect(sceneLayout("market").exits[0].mapDir).toBe("n");
    expect(moveOnMap(PROTOTYPE_MAP, arrival.state, "up").state).toMatchObject({ x, y: y - 1 });
  });

  it("kiinteä rantamarkkina tulee myös tallennettuun matkaan siirtämättä sen paikkoja", () => {
    const state = newCampaign(42);
    const legacyApaja = { id: "hunt-a9", kind: "hunt" as const, x: MARKET_POSITION.x + 1, y: MARKET_POSITION.y, archer: false };
    const saved = {
      ...state,
      world: { ...state.world, siteInstances: [...state.world.siteInstances, legacyApaja], knownSiteIds: [legacyApaja.id] },
    };
    const loaded = completeSiteInstances(parseCampaign(serializeCampaign(saved))!, 1);
    expect(loaded.world.siteInstances).toEqual(saved.world.siteInstances);
    expect(loaded.world.knownSiteIds).toEqual(saved.world.knownSiteIds);
    expect(siteIdAt(PROTOTYPE_MAP, loaded.world.siteInstances, legacyApaja.x, legacyApaja.y)).toBe(legacyApaja.id);
    expect(siteIdAt(PROTOTYPE_MAP, loaded.world.siteInstances, MARKET_POSITION.x, MARKET_POSITION.y)).toBe(MARKET_SITE_ID);
  });

  it("vanhan tallennuksen kalmiston paikka on vaaran kallio järven vieressä", () => {
    const cell = mapCell(PROTOTYPE_MAP, CAIRNFIELD_POSITION.x, CAIRNFIELD_POSITION.y);
    expect(cell?.terrainId).toBe("rock");
    const neighbours = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => mapCell(PROTOTYPE_MAP, CAIRNFIELD_POSITION.x + dx, CAIRNFIELD_POSITION.y + dy)?.terrainId);
    expect(neighbours).toContain("water");
  });

});
