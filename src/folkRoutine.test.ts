import { describe, expect, it } from "vitest";
import { Routine, type FolkActivity, type FolkBody, type Station } from "./folkRoutine";

/** Testivartalo: kävely kestää `walkTime` sekuntia, puhuttelu on lippu. */
class FakeBody implements FolkBody {
  x = 0; z = 0;
  moving = false;
  engaged = false;
  activity: FolkActivity = "idle";
  events: string[] = [];
  facing: { x: number; z: number } | null = null;
  private left = 0;
  private goal = { x: 0, z: 0 };
  constructor(private walkTime = 2) {}
  goTo(x: number, z: number) { this.goal = { x, z }; this.moving = true; this.left = this.walkTime; return true; }
  halt() { this.moving = false; }
  face(x: number, z: number) { this.facing = { x, z }; }
  act(a: FolkActivity) { this.activity = a; }
  event(name: string) { this.events.push(name); }
  release() { this.engaged = false; }
  tick(dt: number) {
    if (!this.moving) return;
    this.left -= dt;
    if (this.left <= 0) { this.moving = false; this.x = this.goal.x; this.z = this.goal.z; }
  }
}

const st = (key: string, x: number, extra: Partial<Station> = {}): Station => ({
  key, x, z: 0, face: { x, z: 1 }, weight: 1, dwell: [3, 3], activity: "idle", ...extra,
});

function run(r: Routine, b: FakeBody, seconds: number) {
  for (let t = 0; t < seconds; t += 0.1) { r.update(0.1, b); b.tick(0.1); }
}

describe("kyläläisen päivärutiini", () => {
  it("kiertää asemia, tekee aseman työn ja laukaisee tapahtumat", () => {
    const stations = [
      st("block", 0, { activity: "chop", onArrive: "takeAxe", onLeave: "dropAxe" }),
      st("fire", 5),
    ];
    const r = new Routine(stations, "block", () => 0.99);
    const b = new FakeBody();
    r.begin(b);
    expect(b.activity).toBe("chop");
    expect(b.events).toEqual(["takeAxe"]);
    run(r, b, 3.2);                      // alkuviipymä 0,99 · 3 s
    expect(b.events).toEqual(["takeAxe", "dropAxe"]);
    expect(b.moving).toBe(true);
    expect(b.activity).toBe("idle");
    run(r, b, 2.2);
    expect(r.key).toBe("fire");
    expect(b.x).toBe(5);
    expect(b.facing).toEqual({ x: 5, z: 1 });
  });

  it("noudattaa pakollista ketjua (ota → vie → palaa)", () => {
    const stations = [
      st("tub", 0, { activity: "quench", next: "take" }),
      st("take", 0.5, { activity: "bend", weight: 0, next: "table", onLeave: "take" }),
      st("table", 6, { activity: "bend", weight: 0, next: "tub", onLeave: "drop" }),
    ];
    const r = new Routine(stations, "tub", () => 0.5);
    const b = new FakeBody(1);
    r.begin(b);
    const seen: string[] = [];
    for (let t = 0; t < 30; t += 0.1) {
      r.update(0.1, b); b.tick(0.1);
      if (seen[seen.length - 1] !== r.key) seen.push(r.key);
    }
    expect(seen.slice(0, 4)).toEqual(["tub", "take", "table", "tub"]);
    expect(b.events.slice(0, 2)).toEqual(["take", "drop"]);
  });

  it("puhuttelu pysäyttää kävelyn ja jatkaa matkaa, kun pelaaja lähtee", () => {
    const r = new Routine([st("a", 0), st("b", 8)], "a", () => 0);
    const b = new FakeBody(4);
    r.begin(b);
    run(r, b, 0.2);
    expect(b.moving).toBe(true);
    b.engaged = true;
    expect(r.onTalk(b, 1, 1)).toBe(false);    // kääntyy paikallaan
    expect(b.moving).toBe(false);
    run(r, b, 5);
    expect(b.moving).toBe(false);
    b.engaged = false;
    run(r, b, 0.2);
    expect(b.moving).toBe(true);
    run(r, b, 5);
    expect(r.key).toBe("b");
  });

  it("ei lähde kesken iskun: viipymä jatkuu, kunnes työ on kohdassa, josta voi lähteä", () => {
    const r = new Routine([st("block", 0, { activity: "chop", onLeave: "dropAxe", dwell: [1, 1] }), st("x", 4)], "block", () => 0.5);
    const b = Object.assign(new FakeBody(), { busy: true });
    r.begin(b);
    run(r, b, 3);
    expect(b.events).not.toContain("dropAxe");
    b.busy = false;
    run(r, b, 0.2);
    expect(b.events).toContain("dropAxe");
    expect(b.moving).toBe(true);
  });

  it("puhuttelu keskeyttää työn ja palauttaa sen", () => {
    const r = new Routine([st("anvil", 0, { activity: "chop", dwell: [10, 10] }), st("x", 4)], "anvil", () => 0.5);
    const b = new FakeBody();
    r.begin(b);
    run(r, b, 1);
    b.engaged = true;
    expect(r.onTalk(b, 0, -2)).toBe(false);
    expect(b.activity).toBe("idle");
    run(r, b, 20);
    expect(r.key).toBe("anvil");                // viipymä ei kulunut puheen aikana
    b.engaged = false;
    run(r, b, 0.2);
    expect(b.activity).toBe("chop");
  });

  it("seppä kävelee puhuteltaessa pöydälle, näyttää tavaroita ja palaa alasimelle", () => {
    const aim = { x: 5, z: 2, y: 0.8 };
    const r = new Routine(
      [st("anvil", 0, { activity: "hammer", dwell: [60, 60] }), st("table", 5, { activity: "present", aim, weight: 0 })],
      "anvil", () => 0.5, { station: "table", activity: "present", aim },
    );
    const b = new FakeBody(2);
    r.begin(b);
    b.engaged = true;
    expect(r.onTalk(b, 3, -3)).toBe(true);
    expect(b.activity).toBe("idle");
    expect(b.moving).toBe(true);
    run(r, b, 2.5);
    expect(b.x).toBe(5);
    expect(b.activity).toBe("present");
    expect(b.facing).toEqual({ x: 3, z: -3 });
    b.engaged = false;
    run(r, b, 0.2);
    expect(b.moving).toBe(true);
    run(r, b, 2.5);
    expect(b.x).toBe(0);
    expect(b.activity).toBe("hammer");
  });

  it("liikkuva asema: reitti päivittyy matkalla, kun kohde siirtyy", () => {
    const target = { x: 6, z: 0 };
    const pet: Station = {
      key: "dog", weight: 1, dwell: [3, 3], activity: "pet", live: true, face: null,
      get x() { return target.x; }, get z() { return target.z; },
    };
    const r = new Routine([st("home", 0), pet], "home", () => 0);
    const b = new FakeBody(3);
    const goals: number[] = [];
    const goTo = b.goTo.bind(b);
    b.goTo = (x: number, z: number) => { goals.push(x); return goTo(x, z); };
    r.begin(b);
    run(r, b, 1);                       // alkuviipymä 0 s: lähtee heti
    expect(goals).toEqual([6]);
    target.x = 9;                        // koira juoksi kauemmas
    run(r, b, 0.6);
    expect(goals).toEqual([6, 9]);
    run(r, b, 4);
    expect(r.key).toBe("dog");
    expect(b.x).toBe(9);
    expect(b.activity).toBe("pet");
  });
});
