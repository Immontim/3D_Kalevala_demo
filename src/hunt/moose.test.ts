import { describe, expect, it } from "vitest";
import { MOOSE, type MooseEnv, type MooseEvent, type MooseHero, herdCenter, herdMakeup, hitMoose, mooseCarcassEmpty, mooseMeatToTake, spawnHerd, takeMooseCarcass, updateHerd } from "./moose";

function seq(values: number[]) { let i = 0; return () => values[i++ % values.length]; }
const SHRUBS = [{ x: 3, z: 2 }, { x: -4, z: 5 }, { x: 6, z: -5 }, { x: -2, z: -7 }];
function env(over: Partial<MooseEnv> = {}): MooseEnv {
  return {
    rng: seq([0.31, 0.72, 0.14, 0.58, 0.9, 0.43, 0.05, 0.66]),
    move: (x, z, dx, dz) => ({ x: x + dx, z: z + dz }),
    sees: () => true,
    browse: () => SHRUBS,
    ...over,
  };
}
function run(h: ReturnType<typeof spawnHerd>, seconds: number, hero: MooseHero | null, e = env(), dt = 0.05) {
  const events: MooseEvent[] = [];
  for (let t = 0; t < seconds; t += dt) events.push(...updateHerd(h, dt, hero, [], e));
  return events;
}
const herd = (n = 3) => spawnHerd("moose", { x: 0, z: 0 }, seq([0.4, 0.2, 0.7, 0.9, 0.1, 0.6]), Array(n).fill("cow"));

describe("hirvilauman koko", () => {
  it("1–3 lehmää ja 0–1 sarvipää", () => {
    for (const r of [[0, 0.9], [0.5, 0.1], [0.99, 0.2], [0.34, 0.6]]) {
      const sexes = herdMakeup(seq(r));
      const cows = sexes.filter((s) => s === "cow").length, bulls = sexes.length - cows;
      expect(cows).toBeGreaterThanOrEqual(1);
      expect(cows).toBeLessThanOrEqual(3);
      expect(bulls).toBeLessThanOrEqual(1);
    }
    expect(herdMakeup(seq([0.99, 0.1]))).toEqual(["cow", "cow", "cow", "bull"]);
  });

  it("jokainen kaatuu 3–5 osumalla", () => {
    const h = spawnHerd("m", { x: 0, z: 0 }, Math.random, ["cow", "cow", "cow", "bull"]);
    for (const m of h.members) {
      expect(m.arrowsToKill).toBeGreaterThanOrEqual(3);
      expect(m.arrowsToKill).toBeLessThanOrEqual(5);
    }
  });
});

describe("hirvien käytös", () => {
  it("syö pensaista ja siirtyy kotipaikan lähellä, kun ketään ei näy", () => {
    const h = herd();
    const seen = new Set<string>();
    for (let t = 0; t < 120; t += 0.1) { updateHerd(h, 0.1, null, [], env()); for (const m of h.members) seen.add(m.state); }
    expect(seen.has("browse")).toBe(true);
    expect(seen.has("walk")).toBe(true);
    expect(seen.has("flee")).toBe(false);
    for (const m of h.members) expect(Math.hypot(m.x, m.z)).toBeLessThan(MOOSE.herdRadius + 3);
  });

  it("huomaa sankarin kaukaa, ihmettelee ja lähtee sitten koko laumana pakoon", () => {
    const h = herd();
    const hero = { x: 0, z: -45, alive: true };
    const e = env({ rng: seq([0.1, 0.5]) });
    const first = updateHerd(h, 0.05, hero, [], e);
    expect(first.some((ev) => ev.kind === "noticed")).toBe(true);
    expect(h.mode).toBe("wary");
    expect(h.timer).toBeGreaterThanOrEqual(MOOSE.wonderTime[0]);
    // Ihmettelyn aikana voi edetä lähemmäs.
    run(h, h.timer - 0.3, { x: 0, z: -30, alive: true }, e);
    expect(h.mode).toBe("wary");
    expect(h.members.every((m) => m.state === "wary")).toBe(true);
    const ev = run(h, 0.5, { x: 0, z: -30, alive: true }, e);
    expect(ev).toContainEqual({ kind: "flee", reason: "wonder" });
    expect(h.members.every((m) => m.state === "flee")).toBe(true);
    run(h, 3, { x: 0, z: -30, alive: true }, e);
    // Kaikki pakenevat poispäin sankarista.
    for (const m of h.members) expect(m.z).toBeGreaterThan(5);
  });

  it("ei huomaa sankaria harjun takaa (maasto peittää)", () => {
    const h = herd();
    run(h, 2, { x: 0, z: -30, alive: true }, env({ sees: () => false }));
    expect(h.mode).toBe("calm");
  });

  it("liian lähelle tultaessa pakenee heti ilman ihmettelyä", () => {
    const h = herd();
    const ev = updateHerd(h, 0.05, { x: 0, z: -15, alive: true }, [], env());
    expect(ev).toContainEqual({ kind: "flee", reason: "near" });
  });

  it("kuultu nuolen isku säikäyttää pakoon", () => {
    const h = herd();
    const ev = updateHerd(h, 0.05, null, [{ x: 4, z: 0, loudness: 5 }], env());
    expect(ev.some((e) => e.kind === "flee")).toBe(true);
  });

  it("rauhoittuu pakonsa päässä ja syö taas uudessa paikassa", () => {
    const h = herd();
    const hero = { x: 0, z: -15, alive: true };
    updateHerd(h, 0.05, hero, [], env());
    const ev = run(h, MOOSE.fleeMaxTime + MOOSE.settleTime[1] + 4, hero);
    expect(ev).toContainEqual({ kind: "calm" });
    expect(h.mode).toBe("calm");
    expect(Math.hypot(herdCenter(h).x - hero.x, herdCenter(h).z - hero.z)).toBeGreaterThan(MOOSE.safeDistance - 5);
    expect(h.members.some((m) => m.state === "browse" || m.state === "walk")).toBe(true);
  });

  it("osuma ajaa lauman pakoon, haavoittunut vuotaa verta ja kaatuu arvotulla osumamäärällä", () => {
    const h = herd(2);
    const m = h.members[0];
    m.arrowsToKill = 4;
    const from = { x: 0, z: -40 };
    const first = hitMoose(h, m, from, () => 0.5);
    expect(first.result).toBe("hurt");
    expect(h.mode).toBe("flee");
    const ev = run(h, 8, null);
    const blood = ev.filter((e) => e.kind === "blood") as { x: number; z: number }[];
    expect(blood.length).toBeGreaterThan(2);
    for (let i = 1; i < blood.length; i++) expect(Math.hypot(blood[i].x - blood[i - 1].x, blood[i].z - blood[i - 1].z)).toBeGreaterThan(MOOSE.bloodGap[0] - 0.5);
    // Vain haavoittunut vuotaa: tipat ovat sen reitillä.
    const healthy = h.members[1];
    expect(healthy.hits).toBe(0);
    expect(hitMoose(h, m, from).result).toBe("hurt");
    expect(hitMoose(h, m, from).result).toBe("hurt");
    expect(hitMoose(h, m, from, () => 0).result).toBe("dead");
    expect(m.state).toBe("dead");
    expect(m.meat).toBe(MOOSE.meat.cow[0]);
    expect(hitMoose(h, m, from).result).toBe("none");
  });

  it("kaadettu hirvi ei liiku, ja ruhosta otetaan mahtuva määrä", () => {
    const h = herd(2);
    const m = h.members[0];
    m.arrowsToKill = 1;
    hitMoose(h, m, { x: 0, z: -40 }, () => 0.99);
    expect(m.meat).toBe(MOOSE.meat.cow[1]);
    const at = { x: m.x, z: m.z };
    run(h, 5, null);
    expect({ x: m.x, z: m.z }).toEqual(at);
    expect(mooseMeatToTake(m, (n) => n <= 4)).toBe(4);
    expect(mooseMeatToTake(m, () => false)).toBe(0);
  });

  it("sarvipäästä saa aina sarvet, lehmästä ei; nahka 70 %:lla", () => {
    let hides = 0;
    const N = 400;
    for (let i = 0; i < N; i++) {
      const h = spawnHerd("m", { x: 0, z: 0 }, Math.random, ["cow", "bull"]);
      for (const m of h.members) {
        m.arrowsToKill = 1;
        hitMoose(h, m, { x: 0, z: -40 });
        expect(m.antlers).toBe(m.sex === "bull" ? 1 : 0);
        hides += m.hide;
      }
    }
    expect(hides / (2 * N)).toBeGreaterThan(0.62);
    expect(hides / (2 * N)).toBeLessThan(0.78);
    const h = spawnHerd("m", { x: 0, z: 0 }, Math.random, ["bull"]);
    h.members[0].arrowsToKill = 1;
    hitMoose(h, h.members[0], { x: 0, z: -40 }, () => 0.1);
    expect(h.members[0].hide).toBe(1);
  });

  it("ruhosta otetaan liha, sarvet ja nahka; mahtumaton jää ruhoon", () => {
    const h = spawnHerd("m", { x: 0, z: 0 }, Math.random, ["bull"]);
    const m = h.members[0];
    m.arrowsToKill = 1;
    hitMoose(h, m, { x: 0, z: -40 }, () => 0.1);
    expect([m.meat, m.antlers, m.hide]).toEqual([MOOSE.meat.bull[0], 1, 1]);
    // Inventaario lukulistana: tilaa 10 lihalle ja yhdelle muulle esineelle.
    type Inv = { items: string[]; room: number };
    const add = (inv: Inv, itemId: string, n: number): Inv | null => {
      const need = itemId === "moose_meat" ? 1 : n;
      return inv.room >= need ? { items: [...inv.items, `${itemId}x${n}`], room: inv.room - need } : null;
    };
    const plan = takeMooseCarcass(m, { items: [], room: 2 }, add)!;
    expect(plan.taken).toEqual([{ itemId: "moose_meat", count: m.meat }, { itemId: "moose_antlers", count: 1 }]);
    m.meat = 0; m.antlers = 0;
    expect(mooseCarcassEmpty(m)).toBe(false);
    expect(takeMooseCarcass(m, { items: [], room: 0 }, add)).toBeNull();
    expect(takeMooseCarcass(m, { items: [], room: 1 }, add)!.taken).toEqual([{ itemId: "moose_hide", count: 1 }]);
  });

  it("jo paennut lauma ihmettelee harvemmin", () => {
    const h = herd();
    h.spooked = 1;
    updateHerd(h, 0.05, { x: 0, z: -45, alive: true }, [], env({ rng: seq([0.5]) }));
    expect(h.mode).toBe("wary");
    expect(h.timer).toBe(MOOSE.startleTime);
  });
});
