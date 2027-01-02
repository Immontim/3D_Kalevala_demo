import { describe, expect, it } from "vitest";
import { entrySpawn, sceneLayout, walkableDepth } from "./sceneLayout";
import {
  MARKET_FIRE, MARKET_GOODS, MARKET_GUARDS, MARKET_GUEST_PEOPLE, MARKET_PEOPLE, MARKET_SQUARE, MARKET_STALLS, SHIP, SHIP_CARGO,
  localPoint, marketShoreZ, shipGround, shipLocal, shipPoint, toLocalPoint,
} from "./marketLayout";
import { MARKET_TRAIL_BOULDER } from "./sceneTrails";

const WATER_LEVEL = -0.42;
const layout = sceneLayout("market");

describe("rantamarkkinoiden sijoittelu", () => {
  it("muuntaa paikalliset pisteet edestakaisin", () => {
    const p = localPoint(MARKET_STALLS[0], 1.2, -0.7);
    const [lx, lz] = toLocalPoint(MARKET_STALLS[0], p.x, p.z);
    expect(lx).toBeCloseTo(1.2, 9);
    expect(lz).toBeCloseTo(-0.7, 9);
    const q = shipPoint(0.8, 3.1);
    const back = shipLocal(q.x, q.z);
    expect(back.u).toBeCloseTo(0.8, 9);
    expect(back.s).toBeCloseTo(3.1, 9);
  });

  it("vetää laivan keula edellä rantaan: keula maalla, perä vesirajan takana", () => {
    const bow = shipPoint(0, -SHIP.bow), stern = shipPoint(0, SHIP.stern);
    expect(bow.z).toBeLessThan(marketShoreZ(bow.x));
    // Vesiraja on noin 2,6 m rantaviivasta järvelle päin.
    expect(stern.z).toBeGreaterThan(marketShoreZ(stern.x) + 2.6);
    expect(shipGround(-SHIP.bow)).toBeGreaterThan(WATER_LEVEL);
    expect(shipGround(SHIP.stern)).toBeLessThan(WATER_LEVEL - 0.3);
  });

  it("pitää kojut erillään toisistaan, laivasta ja tulesta", () => {
    for (const [i, a] of MARKET_STALLS.entries()) {
      for (const b of MARKET_STALLS.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.clear + b.clear - 0.6);
      const { u, s } = shipLocal(a.x, a.z);
      expect(Math.abs(u) > 2.4 + a.clear || s < -SHIP.bow - 0.6 - a.clear).toBe(true);
      expect(Math.hypot(a.x - MARKET_FIRE.x, a.z - MARKET_FIRE.z)).toBeGreaterThan(a.clear + 2);
    }
  });

  it("kääntää kojujen etusivut torille päin", () => {
    for (const s of MARKET_STALLS) {
      const [, lz] = toLocalPoint(s, MARKET_SQUARE.x, MARKET_SQUARE.z);
      expect(lz).toBeGreaterThan(0);
    }
  });

  it("sijoittaa tavarat ja lastin kuljettavalle maalle rantaviivan pohjoispuolelle", () => {
    for (const g of [...MARKET_GOODS, ...SHIP_CARGO]) {
      expect(walkableDepth(layout, g.x, g.z)).toBeGreaterThan(1);
      expect(g.z).toBeLessThan(marketShoreZ(g.x));
    }
  });

  it("pitää väen asemat kuljettavalla alueella ja reitinhaun ruudukossa", () => {
    for (const p of [...MARKET_PEOPLE, ...MARKET_GUEST_PEOPLE]) {
      expect(p.spots.some((s) => s.key === p.start)).toBe(true);
      for (const s of p.spots) {
        expect(walkableDepth(layout, s.x, s.z)).toBeGreaterThan(0.4);
        expect(s.x).toBeGreaterThan(-24);
        expect(s.x).toBeLessThan(24);
        expect(s.z).toBeGreaterThan(-21);
        expect(s.z).toBeLessThan(12);
        // Ei laivan rungon päälle.
        const { u, s: along } = shipLocal(s.x, s.z);
        expect(Math.abs(u) > 1.7 || along < -SHIP.bow - 0.5).toBe(true);
      }
    }
  });

  it("pitää satunnaisten kävijöiden paikat erillään muiden paikoista ja kojuista", () => {
    const all = [...MARKET_PEOPLE, ...MARKET_GUEST_PEOPLE].flatMap((p) => p.spots.map((s) => ({ ...s, id: p.id })));
    for (const p of MARKET_GUEST_PEOPLE) for (const s of p.spots) {
      for (const other of all) if (other.id !== p.id) expect(Math.hypot(s.x - other.x, s.z - other.z), `${p.id}.${s.key} / ${other.id}.${other.key}`).toBeGreaterThan(0.85);
      expect(Math.hypot(s.x - MARKET_FIRE.x, s.z - MARKET_FIRE.z)).toBeGreaterThan(1.4);
    }
  });

  it("pitää vartijat polun laidoilla irti väestä, kojuista, tulesta ja lohkareesta", () => {
    const all = [...MARKET_PEOPLE, ...MARKET_GUEST_PEOPLE].flatMap((p) => p.spots), spawn = entrySpawn(layout);
    for (const guard of MARKET_GUARDS) {
      const from = (p: { x: number; z: number }) => Math.hypot(guard.x - p.x, guard.z - p.z);
      expect(walkableDepth(layout, guard.x, guard.z)).toBeGreaterThan(1);
      for (const s of all) expect(from(s)).toBeGreaterThan(1.5);
      for (const s of MARKET_STALLS) expect(from(s)).toBeGreaterThan(s.clear + 0.5);
      expect(from(MARKET_FIRE)).toBeGreaterThan(2);
      expect(from(MARKET_TRAIL_BOULDER)).toBeGreaterThan(3);
      expect(from(spawn)).toBeGreaterThan(2); expect(from(spawn)).toBeLessThan(7);
    }
  });

  it("antaa polulta tulevalle näkymän torille", () => {
    const spawn = entrySpawn(layout);
    expect(walkableDepth(layout, spawn.x, spawn.z)).toBeGreaterThan(0.4);
    const toSquare = Math.atan2(MARKET_SQUARE.x - spawn.x, MARKET_SQUARE.z - spawn.z);
    const off = Math.abs(Math.atan2(Math.sin(toSquare - spawn.yaw), Math.cos(toSquare - spawn.yaw)));
    expect(off).toBeLessThan(Math.PI / 4);
  });
});
