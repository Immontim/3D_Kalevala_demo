// Tietäjän kotipaikka: sommittelu, kulku penkin ja käräjäkivien väliä, istuutumisen aikajana ja puhuttelu.
import { describe, expect, it } from "vitest";
import { CollisionWorld } from "./collision";
import { Routine, type FolkActivity, type FolkBody, type Station } from "./folkRoutine";
import { NavGrid } from "./navGrid";
import {
  COURT_STONES, COURT_STONE_RADIUS, RITE_STONE, SAGE_BENCH, SAGE_HILL, SAGE_HUT, SAGE_KANTELE, SAGE_PLAY, SAGE_RITE, SAGE_SING,
  SAGE_TABLE, SAGE_TABLE_BENCH, SAGE_TREES, atCourtStones, sageHillMix,
} from "./sageHomeLayout";
import { sceneLayout, walkableDepth } from "./sceneLayout";
import { riteStations } from "./sageRite";
import { SEAT, SEAT_TOTAL, seatPhase, stepSeat } from "./seatMotion";

const layout = sceneLayout("sagehome");
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

function obstacles() {
  const world = new CollisionWorld();
  const solid = { blocksMovement: true, blocksMelee: false };
  COURT_STONES.forEach((s, i) => world.add({ id: `stone${i}`, kind: "circle", x: s.x, z: s.z, radius: COURT_STONE_RADIUS * s.scale, ...solid }));
  SAGE_TREES.forEach((s, i) => world.add({ id: `tree${i}`, kind: "circle", x: s.x, z: s.z, radius: 0.4, ...solid }));
  for (const [id, b] of [["bench", SAGE_BENCH], ["tableBench", SAGE_TABLE_BENCH]] as const) {
    world.add({ id, kind: "box", x: b.x, z: b.z, yaw: b.yaw, halfX: 0.85, halfZ: 0.14, ...solid });
  }
  world.add({ id: "table", kind: "box", ...SAGE_TABLE, halfX: 0.68, halfZ: 0.32, ...solid });
  world.add({ id: "hut", kind: "box", x: SAGE_HUT.x, z: SAGE_HUT.z, yaw: SAGE_HUT.yaw, halfX: SAGE_HUT.hx, halfZ: SAGE_HUT.front, ...solid });
  return world;
}

describe("tietäjän kotipaikan sommittelu", () => {
  it("mäen laella on kuusi erillistä kiveä, ja laki on tasainen", () => {
    expect(COURT_STONES).toHaveLength(6);
    for (const s of COURT_STONES) {
      expect(dist(s, SAGE_HILL) + COURT_STONE_RADIUS).toBeLessThan(SAGE_HILL.top);
      expect(sageHillMix(s.x, s.z)).toBe(1);
      expect(walkableDepth(layout, s.x, s.z)).toBeGreaterThan(1.5);
      // Sankari (säde 0,5 m) mahtuu kivien välistä.
      for (const o of COURT_STONES) if (o !== s) expect(dist(s, o)).toBeGreaterThan(2 * COURT_STONE_RADIUS + 1.05);
    }
    expect(sageHillMix(SAGE_HUT.x, SAGE_HUT.z)).toBe(0);
    expect(sageHillMix(SAGE_BENCH.x, SAGE_BENCH.z)).toBe(0);
  });

  it("rinne on käveltävä", () => {
    for (let a = 0; a < Math.PI * 2; a += 0.1) {
      for (let r = 0; r < 12; r += 0.2) {
        const at = (d: number) => SAGE_HILL.height * sageHillMix(SAGE_HILL.x + Math.sin(a) * d, SAGE_HILL.z + Math.cos(a) * d);
        expect(Math.abs(at(r + 0.1) - at(r)) / 0.1).toBeLessThan(0.65);
      }
    }
  });

  it("tietäjän penkki on kauempana pöydästä kuin pöydän oma penkki, ja kantele mahtuu penkille", () => {
    expect(dist(SAGE_TABLE_BENCH, SAGE_TABLE)).toBeLessThan(0.9);
    expect(dist(SAGE_BENCH, SAGE_TABLE)).toBeGreaterThan(2.5);
    expect(dist(SAGE_KANTELE, SAGE_BENCH) + 0.32).toBeLessThan(0.85);
  });

  it("penkiltä kiville ja takaisin pääsee esteittä", () => {
    const world = obstacles();
    const free = (x: number, z: number) => walkableDepth(layout, x, z) > 0.4 && world.discFree(x, z, 0.3);
    expect(free(SAGE_PLAY.x, SAGE_PLAY.z)).toBe(true);
    expect(free(SAGE_SING.x, SAGE_SING.z)).toBe(true);
    const grid = new NavGrid({ minX: -12, maxX: 15, minZ: -11, maxZ: 10, cell: 0.7, free });
    for (const [from, to] of [[SAGE_PLAY, SAGE_SING], [SAGE_SING, SAGE_PLAY], [SAGE_SING, SAGE_RITE], [SAGE_RITE, SAGE_SING]]) {
      const path = grid.path(from, to);
      expect(path).not.toBeNull();
      let at: { x: number; z: number } = from;
      for (const p of path!) { expect(grid.segmentFree(at, p)).toBe(true); at = p; }
      expect(at).toEqual({ x: to.x, z: to.z });
    }
  });
});

describe("laulun opetus käräjäkivillä", () => {
  it("tietäjä seisoo opetuskiven takana kasvot kehän keskelle, yhä kivillä", () => {
    expect(dist(SAGE_RITE, SAGE_HILL)).toBeGreaterThan(dist(RITE_STONE, SAGE_HILL));
    expect(atCourtStones(SAGE_RITE.x, SAGE_RITE.z)).toBe(true);
    expect(atCourtStones(SAGE_SING.x, SAGE_SING.z)).toBe(true);
    expect(atCourtStones(SAGE_PLAY.x, SAGE_PLAY.z)).toBe(false);
    const ahead = { x: SAGE_RITE.x + Math.sin(SAGE_RITE.yaw), z: SAGE_RITE.z + Math.cos(SAGE_RITE.yaw) };
    expect(dist(ahead, RITE_STONE)).toBeLessThan(0.3);
  });

  it("käsky vie pronssin kivelle puhuttelun keskeltä, ja kädet pysyvät kiven yllä, kunnes laulu päättyy", () => {
    const events: string[] = [];
    const body = {
      x: SAGE_SING.x, z: SAGE_SING.z, moving: false, engaged: true, activity: "idle" as FolkActivity,
      goTo(x: number, z: number) { this.x = x; this.z = z; return true; },
      halt() {}, face() {}, act(a: FolkActivity) { this.activity = a; }, event(n: string) { events.push(n); },
      release() { this.engaged = false; },
    };
    const sing: Station = { key: "sing", x: SAGE_SING.x, z: SAGE_SING.z, face: null, weight: 1, dwell: [5, 5], activity: "singHips" };
    const r = new Routine([sing, ...riteStations(2.2)], "sing", () => 0.5);
    expect(r.send(body, "puuttuu")).toBe(false);
    expect(r.send(body, "bring")).toBe(true);
    expect(body.engaged).toBe(false);
    for (let i = 0; i < 25; i++) r.update(0.1, body);
    expect(body.activity).toBe("lay");
    expect(events).toEqual([]);
    for (let i = 0; i < 100; i++) r.update(0.1, body);
    expect(events).toEqual(["layBronze", "bless"]);
    expect(body.activity).toBe("bless");
    // Laulun jälkeen tietäjä puhuu kiven luona ja palaa omaan lauluunsa vasta, kun pelaaja on lähtenyt.
    r.settle(body, "sing");
    body.engaged = false;               // kauempana seisova pelaaja lukee vielä loppusanoja
    r.update(5, body);
    expect(body.activity).toBe("idle");
    expect(body.x).toBe(SAGE_RITE.x);
    r.resume();
    body.engaged = true;
    r.update(1, body);
    expect(body.activity).toBe("idle");
    body.engaged = false;
    r.update(0.1, body);
    r.update(0.1, body);
    expect(body.activity).toBe("singHips");
  });
});

describe("istuutuminen", () => {
  it("alkaa seisten ja päättyy soitin sylissä, käsien ote irronneena", () => {
    expect(seatPhase(0)).toMatchObject({ sit: 0, down: 0, back: 0, carry: 0, gripL: 0, gripR: 0, hands: 0 });
    expect(seatPhase(SEAT_TOTAL)).toMatchObject({ sit: 1, down: 1, back: 1, carry: 1, gripL: 0, gripR: 0, hands: 1 });
    expect(seatPhase(SEAT_TOTAL).lean).toBeCloseTo(0);
  });

  it("soitin liikkuu vain istuvan vasemman käden otteessa", () => {
    for (let t = 0; t <= SEAT_TOTAL; t += 0.01) {
      const p = seatPhase(t);
      if (p.carry > 0 && p.carry < 1) { expect(p.sit).toBe(1); expect(p.gripL).toBe(1); }
      if (t < SEAT.sit) expect(p.carry).toBe(0);
    }
  });

  it("kääntyy kesken liikkeen ilman hyppyä", () => {
    let t = 0;
    for (let i = 0; i < 60; i++) t = stepSeat(t, 1 / 60, true);
    const turned = stepSeat(t, 1 / 60, false);
    expect(Math.abs(seatPhase(turned).sit - seatPhase(t).sit)).toBeLessThan(0.03);
    for (let i = 0; i < 90; i++) t = stepSeat(t, 1 / 60, false);
    expect(t).toBe(0);
  });
});

describe("tietäjän puhuttelu", () => {
  class Body implements FolkBody {
    x = 0; z = 0; moving = false; engaged = false;
    activity: FolkActivity = "idle";
    goTo() { this.moving = true; return true; }
    halt() { this.moving = false; }
    face() {}
    act(a: FolkActivity) { this.activity = a; }
    event() {}
    release() { this.engaged = false; }
  }
  const station = (key: string, x: number, extra: Partial<Station>): Station => ({ key, x, z: 0, face: null, weight: 1, dwell: [5, 5], activity: "idle", ...extra });

  it("soittaja jää istumaan kuuntelemaan, ja laulaja laskee kätensä", () => {
    for (const [start, held, after] of [["play", "listen", "play"], ["sing", "idle", "singHips"]] as const) {
      const r = new Routine([
        station("play", 0, { activity: "play", hold: "listen" }), station("sing", 5, { activity: "singHips" }),
      ], start, () => 0.5);
      const b = new Body();
      r.begin(b);
      b.engaged = true;
      r.onTalk(b, 1, 1);
      r.update(10, b);
      expect(b.activity).toBe(held);
      expect(b.moving).toBe(false);
      b.engaged = false;
      r.update(0.1, b);
      expect(b.activity).toBe(after);
    }
  });

});
