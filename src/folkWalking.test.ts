// Kävelevän väen (v08.14) yhteiset testit: liikkuvat esteet, reitinhaku esteen reunalle, rutiinin
// käytös tukitussa tilanteessa, hakkuun ajoitus ja asemalle kääntyminen.
import { describe, expect, it } from "vitest";
import { CollisionWorld } from "./collision";
import { NavGrid } from "./navGrid";
import { Routine, type FolkActivity, type FolkBody, type Station } from "./folkRoutine";
import { CHOP, CHOP_PERIOD, CHOP_PLACE_AT, CHOP_STRIKE_AT, chopPose } from "./chopMotion";
import { faceYaw, newTurnState, updateTurn, wrapAngle } from "./npcTurn";

describe("liikkuva este (kävelevä kyläläinen)", () => {
  it("estää liikkeen siellä, missä hahmo on nyt, ja ohitettavissa reitinhaussa", () => {
    const world = new CollisionWorld();
    const body = world.addDynamic({ id: "folk:emanta", kind: "circle", x: 0, z: 0, radius: 0.35, blocksMovement: true, blocksMelee: false });
    expect(world.moveDisc(-2, 0, 3, 0, 0.5, "stop").hit?.id).toBe("folk:emanta");
    body.x = 5; body.z = 5;                                   // hahmo käveli muualle
    expect(world.moveDisc(-2, 0, 3, 0, 0.5, "stop").hit).toBeNull();
    expect(world.depenetrateDisc(5.2, 5, 0.5).hit?.id).toBe("folk:emanta");
    expect(world.discFree(5.2, 5, 0.3)).toBe(false);
    expect(world.discFree(5.2, 5, 0.3, (c) => c.id === "folk:emanta")).toBe(true);
    expect(world.disable("folk:emanta")).toBe(true);
    expect(world.discFree(5.2, 5, 0.3)).toBe(true);
  });
});

describe("reitti esteen reunalle", () => {
  it("löytää hakkuupaikan, jonka turvaväli osuu pölkkyyn", () => {
    // Pölkky r 0,55 origossa, hahmon turvaväli 0,3: alle 0,85 m:n päässä ei ole "vapaata".
    const free = (x: number, z: number) => Math.hypot(x, z) > 0.85 && Math.abs(x) < 8 && Math.abs(z) < 8;
    const grid = new NavGrid({ minX: -8, maxX: 8, minZ: -8, maxZ: 8, cell: 0.7, free });
    const path = grid.path({ x: 0, z: -6 }, { x: 0, z: 0.8 });
    expect(path).not.toBeNull();
    expect(path![path!.length - 1]).toEqual({ x: 0, z: 0.8 });
  });
});

class StuckBody implements FolkBody {
  x = 0; z = 0; moving = false; engaged = false;
  activity: FolkActivity = "idle";
  events: string[] = [];
  goTo() { return false; }
  halt() {}
  face() {}
  act(a: FolkActivity) { this.activity = a; }
  event(n: string) { this.events.push(n); }
}

describe("rutiini, kun reittiä ei ole", () => {
  it("ei aloita seuraavan aseman työtä väärässä paikassa", () => {
    const st = (key: string, x: number, extra: Partial<Station> = {}): Station => ({
      key, x, z: 0, face: null, weight: 1, dwell: [1, 1], activity: "idle", ...extra,
    });
    const r = new Routine([st("fire", 0), st("block", 5, { activity: "chop", onArrive: "takeAxe" })], "fire", () => 0.5);
    const b = new StuckBody();
    r.begin(b);
    for (let t = 0; t < 10; t += 0.1) r.update(0.1, b);
    expect(r.key).toBe("fire");
    expect(b.activity).toBe("idle");
    expect(b.events).not.toContain("takeAxe");
  });
});

describe("halonhakkuun ajoitus", () => {
  it("isku osuu iskukulmaan, uusi halo tulee kumarruksessa ja kierros on jatkuva", () => {
    expect(chopPose(CHOP_STRIKE_AT).angle).toBeCloseTo(CHOP.strike, 6);
    expect(chopPose(CHOP_STRIKE_AT - CHOP.swing - 0.01).angle).toBeCloseTo(CHOP.top, 6);
    expect(chopPose(CHOP_PLACE_AT).bend).toBeGreaterThan(0.9);
    expect(chopPose(CHOP_STRIKE_AT).bend).toBe(0);
    const a = chopPose(CHOP_PERIOD - 1e-4), b = chopPose(0);
    expect(a.angle).toBeCloseTo(b.angle, 3);
    expect(a.bend).toBeCloseTo(0, 2);
    for (let t = 0; t < CHOP_PERIOD; t += 0.01) {
      const p = chopPose(t);
      expect(p.angle).toBeGreaterThanOrEqual(CHOP.top - 1e-9);
      expect(p.angle).toBeLessThanOrEqual(CHOP.strike + 1e-9);
    }
  });
});

describe("asemalle kääntyminen", () => {
  it("kääntyy pienenkin kulman ja tekee siitä kotisuunnan", () => {
    const s = newTurnState(0);
    faceYaw(s, 0.4);
    expect(s.home).toBe(0.4);
    for (let i = 0; i < 120; i++) updateTurn(s, 1 / 60, 1);
    expect(Math.abs(wrapAngle(s.yaw - 0.4))).toBeLessThan(1e-6);
    expect(s.engaged).toBe(false);
  });
});
