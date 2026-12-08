import { describe, expect, it } from "vitest";
import { MOOSE, type MooseEnv, type MooseEvent, type MooseHero, herdCenter, herdMakeup, hitMoose, mooseCarcassEmpty, mooseMeatToTake, spawnHerd, takeMooseCarcass, updateHerd } from "./moose";
import { BLOOD_TRAIL, bloodSplat, nextBloodGap } from "./blood";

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
  it("tietäjän tehtäväapajalla on sarvipää myös silloin kun tavallinen arpa jättäisi sen pois", () => {
    expect(herdMakeup(seq([0.1, 0.99]))).toEqual(["cow"]);
    for (const cowRoll of [0, 0.4, 0.99]) {
      const sexes = herdMakeup(seq([cowRoll, 0.99]), true);
      const h = spawnHerd("quest", { x: 0, z: 0 }, () => 0.5, sexes);
      const bull = h.members.find((m) => m.sex === "bull")!;
      expect(bull).toBeDefined();
      while (bull.state !== "dead") hitMoose(h, bull, { x: 1, z: 1 }, () => 0.5);
      expect(bull.antlers).toBe(1);
    }
  });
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

  it("ensimmäinen hirvi aloittaa pensaan vierestä turpa pensaaseen päin", () => {
    const m = spawnHerd("m", { x: 5, z: -3 }, Math.random, ["cow"]).members[0];
    const d = Math.hypot(m.x - 5, m.z + 3);
    expect(d).toBeGreaterThan(1.2);
    expect(d).toBeLessThan(2.2);
    expect(Math.hypot(m.x + Math.sin(m.yaw) * d - 5, m.z + Math.cos(m.yaw) * d + 3)).toBeLessThan(0.01);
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
  it("lauma huomaa hiipijän myöhemmin mutta pakenee liian lähelle tultaessa", () => {
    const h = herd(1);
    const m = h.members[0];
    const heroAt = (distance: number) => ({ x: m.x, z: m.z - distance, alive: true, sneaking: true });
    const e = env();
    expect(updateHerd(h, 0.05, heroAt(23), [], e)).toEqual([]);
    expect(h.mode).toBe("calm");
    const detected = updateHerd(h, 0.05, heroAt(22), [], e);
    expect(detected).toContainEqual({ kind: "noticed", id: m.id });
    expect(updateHerd(h, 0.05, heroAt(12), [], e)).toContainEqual({ kind: "flee", reason: "near" });
  });

  it("levossa oleva yksinäinen hirvi huomaa hiipijän vasta lähempää", () => {
    const h = herd(1);
    const m = h.members[0];
    m.alone = true;
    m.state = "rest";
    m.timer = 20;
    const heroAt = (distance: number) => ({ x: m.x, z: m.z - distance, alive: true, sneaking: true });
    const e = env();
    expect(updateHerd(h, 0.05, heroAt(13), [], e)).toEqual([]);
    expect(m.state).toBe("rest");
    expect(updateHerd(h, 0.05, heroAt(12), [], e)).toContainEqual({ kind: "flee", reason: "near" });
  });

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
    const hero = { x: 0, z: -(MOOSE.sight - 3), alive: true };
    const e = env({ rng: seq([0.1, 0.5]) });
    const first = updateHerd(h, 0.05, hero, [], e);
    expect(first.some((ev) => ev.kind === "noticed")).toBe(true);
    expect(h.mode).toBe("wary");
    expect(h.timer).toBeGreaterThanOrEqual(MOOSE.wonderTime[0]);
    // Ihmettelyn aikana voi edetä lähemmäs.
    const closer = { x: 0, z: -(MOOSE.flushDistance + 9), alive: true };
    run(h, h.timer - 0.3, closer, e);
    expect(h.mode).toBe("wary");
    expect(h.members.every((m) => m.state === "wary")).toBe(true);
    const ev = run(h, 1.2, closer, e);
    expect(ev).toContainEqual({ kind: "flee", reason: "wonder" });
    expect(h.members.every((m) => m.state === "flee")).toBe(true);
    run(h, 4, closer, e);
    // Kaikki pakenevat poispäin sankarista.
    for (const m of h.members) expect(m.z).toBeGreaterThan(5);
  });

  it("ei huomaa sankaria harjun takaa (maasto peittää)", () => {
    const h = herd();
    run(h, 2, { x: 0, z: -(MOOSE.flushDistance + 3), alive: true }, env({ sees: () => false }));
    expect(h.mode).toBe("calm");
  });

  it("liian lähelle tultaessa pakenee heti ilman ihmettelyä", () => {
    const h = herd();
    const ev = updateHerd(h, 0.05, { x: 0, z: -(MOOSE.flushDistance - 3), alive: true }, [], env());
    expect(ev).toContainEqual({ kind: "flee", reason: "near" });
  });

  it("kuultu nuolen isku säikäyttää pakoon", () => {
    const h = herd();
    const hero = { x: 0, z: -28, alive: true, sneaking: true };
    const ev = updateHerd(h, 0.05, hero, [{ x: 4, z: 0, loudness: 5 }], env());
    expect(ev).toContainEqual({ kind: "flee", reason: "sound" });
  });

  it("rauhoittuu pakonsa päässä ja syö taas uudessa paikassa", () => {
    const h = herd();
    const hero = { x: 0, z: -(MOOSE.flushDistance - 3), alive: true };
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
    updateHerd(h, 0.05, { x: 0, z: -(MOOSE.sight - 3), alive: true }, [], env({ rng: seq([0.5]) }));
    expect(h.mode).toBe("wary");
    expect(h.timer).toBe(MOOSE.startleTime);
  });
});

// Neliön muotoinen 200 × 200 m:n alue kuten harju: syvyys = matka lähimpään reunaan.
const HALF = 100;
function boxEnv(over: Partial<MooseEnv> = {}): MooseEnv {
  let seed = 7;
  return env({
    rng: () => ((seed = (seed * 16807) % 2147483647) / 2147483647),
    depth: (x, z) => HALF - Math.max(Math.abs(x), Math.abs(z)),
    move: (x, z, dx, dz, r) => ({ x: Math.max(-HALF + r, Math.min(HALF - r, x + dx)), z: Math.max(-HALF + r, Math.min(HALF - r, z + dz)) }),
    browse: (x, z) => SHRUBS.map((s) => ({ x: s.x + x, z: s.z + z })),
    ...over,
  });
}

describe("hirvenaisti ja pako", () => {
  it("huomaa sankarin vasta noin 30 metristä: lähemmäs pääsee kuin ennen, mutta ei jäniksen etäisyydelle", () => {
    expect(MOOSE.sight).toBeLessThan(40);
    expect(MOOSE.sight).toBeGreaterThan(18);
    const h = herd();
    run(h, 2, { x: 0, z: -(MOOSE.sight + 5), alive: true });
    expect(h.mode).toBe("calm");
    updateHerd(h, 0.05, { x: 0, z: -(MOOSE.sight - 4), alive: true }, [], env());
    expect(h.mode).toBe("wary");
  });

  it("nurkkaan ajettu lauma ei nuole reunaa vaan juoksee sankarin ohi avoimeen maastoon", () => {
    // Lauma koillisnurkassa, sankari lounaasta: suoraan poispäin on vain reuna.
    const h = spawnHerd("m", { x: 80, z: 80 }, seq([0.4, 0.2, 0.7, 0.9, 0.1, 0.6]), ["cow", "cow", "cow"]);
    const e = boxEnv();
    const hero = { x: 73, z: 73, alive: true };
    updateHerd(h, 0.05, hero, [], e);
    expect(h.mode).toBe("flee");
    let minDepth = Infinity;
    for (let t = 0; t < 12; t += 0.05) {
      updateHerd(h, 0.05, hero, [], e);
      for (const m of h.members) minDepth = Math.min(minDepth, e.depth!(m.x, m.z));
    }
    // Ei painu reunatiheikköön (reunasta alle 4 m) ja päätyy reilusti alueen sisään.
    expect(minDepth).toBeGreaterThan(8);
    const c = herdCenter(h);
    expect(e.depth!(c.x, c.z)).toBeGreaterThan(MOOSE.edgeMargin);
    expect(Math.hypot(c.x - hero.x, c.z - hero.z)).toBeGreaterThan(30);
  });

  it("pakeneva hirvi kääntyy kaarella eikä pyöri paikallaan", () => {
    const h = spawnHerd("m", { x: 60, z: 0 }, seq([0.4, 0.2, 0.7]), ["cow", "bull"]);
    const e = boxEnv();
    const hero = { x: 40, z: 0, alive: true };
    updateHerd(h, 0.05, { x: 60, z: -8, alive: true }, [], e);
    const prev = h.members.map((m) => m.yaw);
    let maxRate = 0;
    for (let t = 0; t < 15; t += 0.05) {
      updateHerd(h, 0.05, hero, [], e);
      h.members.forEach((m, i) => {
        maxRate = Math.max(maxRate, Math.abs(Math.atan2(Math.sin(m.yaw - prev[i]), Math.cos(m.yaw - prev[i]))) / 0.05);
        prev[i] = m.yaw;
      });
    }
    expect(maxRate).toBeLessThanOrEqual(MOOSE.turnRate.trot * MOOSE.turnSpread[1] * 1.8 + 1e-6);
  });

  it("paniikki talttuu nopeasti", () => {
    const h = herd();
    const hero = { x: 0, z: -(MOOSE.flushDistance - 3), alive: true };
    updateHerd(h, 0.05, hero, [], boxEnv());
    const ev = run(h, MOOSE.fleeMaxTime + 0.2, hero, boxEnv());
    expect(ev).toContainEqual({ kind: "calm" });
    expect(MOOSE.fleeMaxTime).toBeLessThanOrEqual(15);
  });

  it("haavoittunut hyytyy ennen muita ja jää lepäämään, terveet jatkavat laumana", () => {
    const h = spawnHerd("m", { x: 0, z: 0 }, seq([0.4, 0.2, 0.7, 0.9, 0.1, 0.6]), ["cow", "cow", "cow"]);
    const e = boxEnv();
    const m = h.members[0];
    m.arrowsToKill = 5;
    hitMoose(h, m, { x: 0, z: -25 }, () => 0.5);
    const start = { x: m.x, z: m.z };
    for (let t = 0; t < MOOSE.woundedRun[1] + MOOSE.splitWalk[1] + 1; t += 0.05) updateHerd(h, 0.05, null, [], e);
    expect(m.state).toBe("rest");
    const others = h.members.slice(1);
    expect(others.every((o) => o.state !== "rest")).toBe(true);
    const run1 = Math.hypot(m.x - start.x, m.z - start.z);
    const c = herdCenter({ ...h, members: others });
    expect(Math.hypot(c.x - start.x, c.z - start.z)).toBeGreaterThan(run1);
    // Lepo kestää ja tiputtaa verta harvakseltaan.
    const ev = run(h, 15, null, e);
    expect(m.state).toBe("rest");
    expect(ev.filter((x) => x.kind === "blood").length).toBeGreaterThanOrEqual(1);
    // Jää selvästi omilleen: kääntyi sivuun, eikä palaa laumaan levon jälkeenkään.
    expect(m.alone).toBe(true);
    const herdNow = herdCenter(h);
    expect(Math.hypot(m.x - herdNow.x, m.z - herdNow.z)).toBeGreaterThan(15);
    run(h, MOOSE.restTime[1] + 40, null, e);
    expect(m.alone).toBe(true);
    const later = herdCenter(h);
    expect(Math.hypot(m.x - later.x, m.z - later.z)).toBeGreaterThan(25);
  });

  it("laumasta jäänyt lepäävä haavoittunut huomaa sankarin vasta läheltä ja pakenee yksin", () => {
    const h = spawnHerd("m", { x: 0, z: 0 }, seq([0.4, 0.2]), ["cow", "cow"]);
    const [m, other] = h.members;
    m.hits = 1;
    m.alone = true;
    m.state = "rest";
    m.timer = 60;
    other.x = 70;
    updateHerd(h, 0.05, { x: 0, z: -(MOOSE.restSight + 4), alive: true }, [], env());
    expect(m.state).toBe("rest");
    updateHerd(h, 0.05, { x: 0, z: -(MOOSE.restSight - 3), alive: true }, [], env());
    expect(m.state).toBe("flee");
    // Kaukana syövä lauma ei lähde mukaan.
    expect(h.mode).toBe("calm");
    expect(other.state).not.toBe("flee");
  });

  it("lauma on yksilöitä: päät nousevat ja pako alkaa peräkkäin, ja ravitahti vaihtelee", () => {
    let seed = 5;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const h = spawnHerd("m", { x: 0, z: 0 }, rng, ["cow", "cow", "cow", "bull"]);
    const e = boxEnv();
    const hero = { x: 0, z: -(MOOSE.sight - 2), alive: true };
    const waryAt = new Map<string, number>(), fleeAt = new Map<string, number>();
    for (let t = 0; t < 12; t += 0.05) {
      updateHerd(h, 0.05, hero, [], e);
      for (const m of h.members) {
        if (m.state === "wary" && !waryAt.has(m.id)) waryAt.set(m.id, t);
        if (m.state === "flee" && !fleeAt.has(m.id)) fleeAt.set(m.id, t);
      }
      if (fleeAt.size === 4) break;
    }
    const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
    expect(new Set([...waryAt.values()].map((x) => x.toFixed(2))).size).toBeGreaterThan(2);
    expect(spread([...waryAt.values()])).toBeGreaterThan(0.3);
    expect(fleeAt.size).toBe(4);
    expect(spread([...fleeAt.values()])).toBeGreaterThan(0.1);
    expect(spread([...fleeAt.values()])).toBeLessThan(1.2);
    run(h, 3, hero, e);
    const speeds = h.members.map((m) => m.speed.toFixed(2));
    expect(new Set(speeds).size).toBeGreaterThan(1);
  });
});

describe("verijälki", () => {
  it("tippakohtien väli vaihtelee, ja välillä jälki katkeaa pidemmäksi", () => {
    let seed = 3;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const gaps = Array.from({ length: 2000 }, () => nextBloodGap(rng));
    const long = gaps.filter((g) => g > BLOOD_TRAIL.gap[1]).length / gaps.length;
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(BLOOD_TRAIL.gap[0]);
    expect(long).toBeGreaterThan(0.08);
    expect(long).toBeLessThan(0.2);
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    expect(mean).toBeGreaterThan(2.5);
    expect(mean).toBeLessThan(4.2);
  });

  it("tippakohdassa on välillä yksi tippa, välillä useampi", () => {
    let seed = 11;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const sizes = Array.from({ length: 400 }, () => bloodSplat(rng, 0).length);
    expect(sizes.filter((n) => n === 1).length).toBeGreaterThan(100);
    expect(sizes.filter((n) => n >= 2).length).toBeGreaterThan(150);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(7);
    for (const s of bloodSplat(rng, 1)) expect(Math.hypot(s.dx, s.dz)).toBeLessThan(1);
  });
});
