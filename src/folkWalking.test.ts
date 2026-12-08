// Kävelevän väen (v08.14) yhteiset testit: liikkuvat esteet, reitinhaku esteen reunalle, rutiinin
// käytös tukitussa tilanteessa, hakkuun ajoitus ja asemalle kääntyminen.
import { describe, expect, it } from "vitest";
import { CollisionWorld } from "./collision";
import { NavGrid } from "./navGrid";
import { Routine, type FolkActivity, type FolkBody, type Station } from "./folkRoutine";
import { AXE_EDGE, CHOP, CHOP_PERIOD, CHOP_PLACE_AT, CHOP_STRIKE_AT, CHOP_TOP_AT, LOG, axeAxes, axeLodged, chopPose } from "./chopMotion";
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
  release() {}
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

describe("halonhakkuun liike", () => {
  const target = { x: 0, top: 0.82, log: LOG.h, z: 0.85 };
  const at = (t: number) => chopPose(t, target);
  /** Terän keskikohta hahmon kehyksessä. */
  const edge = (t: number) => {
    const p = at(t), a = axeAxes(p);
    return { y: p.y + a.haft.y * AXE_EDGE.along + a.blade.y * AXE_EDGE.out, z: p.z + a.haft.z * AXE_EDGE.along + a.blade.z * AXE_EDGE.out };
  };

  it("terä osuu halon päähän iskun hetkellä ja jää pölkkyyn", () => {
    expect(edge(CHOP_STRIKE_AT).y).toBeCloseTo(target.top, 6);
    expect(edge(CHOP_STRIKE_AT).z).toBeCloseTo(target.z, 6);
    expect(edge(0).y).toBeCloseTo(target.top - target.log - CHOP.bite, 6);
    expect(axeLodged(0)).toBe(true);
    expect(axeLodged(CHOP_TOP_AT)).toBe(false);
  });

  it("ylhäällä kädet ovat pään päällä ja kirves yli 45° takaviistossa", () => {
    for (const t of [CHOP_TOP_AT, CHOP_TOP_AT + CHOP.hold]) {
      expect(at(t).y).toBeGreaterThan(1.8);
      expect(at(t).haft).toBeLessThan(-Math.PI / 4);
      expect(at(t).haft).toBeGreaterThan(-Math.PI / 2);
    }
  });

  it("iskussa kädet johtavat ja terä jää jälkeen; molemmat kädet ovat varrella noston lopusta pölkkyyn", () => {
    const start = CHOP_TOP_AT + CHOP.hold, mid = at(start + CHOP.swing * 0.6);
    const hands = (at(start).y - mid.y) / (at(start).y - at(CHOP_STRIKE_AT).y);
    const haft = (mid.haft - CHOP.top) / (CHOP.contact - CHOP.top);
    expect(hands).toBeGreaterThan(haft);
    for (let t = CHOP_TOP_AT - 0.6; t < CHOP_PERIOD; t += 0.01) expect(at(t).left).toBeCloseTo(1, 6);
  });

  it("uusi halo tulee kumarruksessa, ja kierros jatkuu ilman hyppäystä", () => {
    expect(at(CHOP_PLACE_AT).bend).toBeCloseTo(1, 6);
    expect(at(CHOP_PLACE_AT).left).toBeCloseTo(0, 6);
    const a = at(CHOP_PERIOD - 1e-6), b = at(0);
    for (const k of Object.keys(b) as (keyof typeof b)[]) expect(a[k]).toBeCloseTo(b[k], 3);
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
