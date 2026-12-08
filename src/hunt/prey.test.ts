import { describe, expect, it } from "vitest";
import { SPECIES, type PreyEnv, killPrey, meatToTake, perceives, spawnPrey, updatePrey } from "./prey";

const free: PreyEnv = { rng: () => 0.5, move: (x, z, dx, dz) => ({ x: x + dx, z: z + dz }) };
const hare = SPECIES.hare;

function run(p: ReturnType<typeof spawnPrey>, seconds: number, stimuli: Parameters<typeof updatePrey>[2], env = free) {
  const events: string[] = [];
  for (let t = 0; t < seconds; t += 0.05) {
    const e = updatePrey(p, 0.05, typeof stimuli === "function" ? (stimuli as () => never)() : stimuli, env);
    if (e) events.push(e);
  }
  return events;
}

describe("jäniksen havainnot", () => {
  it("näkee sankarin 12 metristä mutta ei kauempaa", () => {
    const p = spawnPrey("h", "hare", 0, 0);
    expect(perceives(hare, p, { kind: "sight", x: 0, z: 11.9 })).toBe(true);
    expect(perceives(hare, p, { kind: "sight", x: 0, z: 12.5 })).toBe(false);
  });

  it("kuulee äänen äänen kantaman sisällä", () => {
    const p = spawnPrey("h", "hare", 0, 0);
    expect(perceives(hare, p, { kind: "sound", x: 4, z: 0, loudness: 5 })).toBe(true);
    expect(perceives(hare, p, { kind: "sound", x: 6, z: 0, loudness: 5 })).toBe(false);
  });

  it("kapea näkökenttä (tulevat lajit) ei näe selän taakse", () => {
    const def = { ...hare, senses: { ...hare.senses, sight: { range: 20, fovDeg: 180 } } };
    const p = spawnPrey("h", "hare", 0, 0, 0);
    expect(perceives(def, p, { kind: "sight", x: 0, z: 5 })).toBe(true);
    expect(perceives(def, p, { kind: "sight", x: 0, z: -5 })).toBe(false);
  });
});

describe("jäniksen tilat", () => {
  it("hiipien pääsee lähemmäs ennen tarkkailua ja pakoa", () => {
    const p = spawnPrey("h", "hare", 0, 0);
    const step = (z: number) => updatePrey(p, 0.05, [{ kind: "sight", x: 0, z, sneaking: true }], free);
    expect(step(13)).toBeNull();
    expect(p.state).toBe("graze");
    expect(step(10)).toBeNull();
    expect(p.state).toBe("watch");
    expect(step(8.3)).toBe("startled");
    run(p, hare.alertTime + 0.1, [{ kind: "sight", x: 0, z: 13, sneaking: true }]);
    expect(p.state).toBe("flee");
  });

  it("laiduntaa ja loikkii kotipaikan lähellä, kun ketään ei näy", () => {
    const p = spawnPrey("h", "hare", 0, 0);
    const seen = new Set<string>();
    for (let t = 0; t < 30; t += 0.05) { updatePrey(p, 0.05, [], free); seen.add(p.state); }
    expect(seen.has("graze")).toBe(true);
    expect(seen.has("hop")).toBe(true);
    expect(seen.has("flee")).toBe(false);
    expect(Math.hypot(p.x, p.z)).toBeLessThan(hare.homeRadius + hare.hopDistance[1] + 0.1);
  });

  it("säikähtää, jähmettyy hetkeksi ja pakenee poispäin sankarista", () => {
    const p = spawnPrey("h", "hare", 0, 0);
    const hero = { kind: "sight" as const, x: 0, z: -10 };
    expect(updatePrey(p, 0.05, [hero], free)).toBe("startled");
    expect(p.state).toBe("alert");
    run(p, hare.alertTime + 0.1, [hero]);
    expect(p.state).toBe("flee");
    run(p, 1, [hero]);
    expect(p.z).toBeGreaterThan(3);
    expect(p.speed).toBeGreaterThan(hare.fleeSpeed * 0.9);
  });

  it("havaintorajan takana näkyvä sankari saa jäniksen tarkkailemaan, ei pakenemaan", () => {
    const p = spawnPrey("h", "hare", 0, 0, Math.PI);
    const hero = { kind: "sight" as const, x: 0, z: 15 };
    expect(updatePrey(p, 0.05, [hero], free)).toBeNull();
    expect(p.state).toBe("watch");
    expect(p.yaw).toBeCloseTo(0);
    run(p, 10, [hero]);
    expect(p.state).toBe("watch");
    expect(p.x).toBe(0);
    expect(p.z).toBe(0);
    // Lähemmäs tultaessa säikähtää ja pakenee kuten ennenkin.
    expect(updatePrey(p, 0.05, [{ kind: "sight", x: 0, z: 11 }], free)).toBe("startled");
    run(p, hare.alertTime + 0.1, []);
    expect(p.state).toBe("flee");
  });

  it("sankarin poistuttua tarkkailu päättyy ja laidunnus jatkuu", () => {
    const p = spawnPrey("h", "hare", 0, 0);
    updatePrey(p, 0.05, [{ kind: "sight", x: 0, z: 15 }], free);
    run(p, hare.watch.time[1] + 0.2, [{ kind: "sight", x: 0, z: 40 }]);
    expect(["graze", "hop"]).toContain(p.state);
  });

  it("istuu välillä itsekseen tarkkailemassa laidunnuksen lomassa", () => {
    const p = spawnPrey("h", "hare", 0, 0);
    const seen = new Set<string>();
    const env: PreyEnv = { ...free, rng: () => 0.1 };
    for (let t = 0; t < 20; t += 0.05) { updatePrey(p, 0.05, [], env); seen.add(p.state); }
    expect(seen.has("watch")).toBe(true);
    expect(seen.has("flee")).toBe(false);
  });

  it("pakenee nuolen iskun äänestä", () => {
    const p = spawnPrey("h", "hare", 0, 0);
    updatePrey(p, 0.05, [
      { kind: "sight", x: 0, z: 10, sneaking: true },
      { kind: "sound", x: 2, z: 0, loudness: 5 },
    ], free);
    expect(p.state).toBe("alert");
    run(p, 0.6, []);
    expect(p.state).toBe("flee");
    expect(p.x).toBeLessThan(0);
  });

  it("rauhoittuu turvaetäisyydellä ja jatkaa laiduntamista uudessa paikassa", () => {
    const p = spawnPrey("h", "hare", 0, 0);
    updatePrey(p, 0.05, [{ kind: "sight", x: 0, z: -10 }], free);
    run(p, 8, []);
    expect(["graze", "hop"]).toContain(p.state);
    expect(Math.hypot(p.home.x, p.home.z)).toBeGreaterThan(10);
  });

  it("este edessä kääntää pakosuuntaa eikä jänis jää paikalleen", () => {
    // Seinä z = 2: liike sen yli estyy.
    const wall: PreyEnv = { rng: () => 0.3, move: (x, z, dx, dz) => ({ x: x + dx, z: Math.min(2, z + dz) }) };
    const p = spawnPrey("h", "hare", 0, 0);
    updatePrey(p, 0.05, [{ kind: "sight", x: 0, z: -10 }], wall);
    run(p, 2, [], wall);
    expect(Math.abs(p.x)).toBeGreaterThan(2);
  });

  it("kaadetusta jäniksestä saa 1–3 lihapalaa", () => {
    const seen = new Set<number>();
    for (const r of [0, 0.2, 0.34, 0.5, 0.67, 0.8, 0.999]) {
      const p = spawnPrey("h", "hare", 0, 0);
      killPrey(p, () => r);
      seen.add(p.meat);
    }
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it("täyteen inventaarioon otetaan vain mahtuva määrä", () => {
    const p = spawnPrey("h", "hare", 0, 0);
    killPrey(p, () => 0.99);
    expect(p.meat).toBe(3);
    expect(meatToTake(p, (n) => n <= 2)).toBe(2);
    expect(meatToTake(p, () => false)).toBe(0);
    expect(meatToTake(p, () => true)).toBe(3);
  });

  it("kaadettu jänis ei enää liiku eikä säikähdä", () => {
    const p = spawnPrey("h", "hare", 0, 0);
    killPrey(p);
    expect(updatePrey(p, 0.05, [{ kind: "sight", x: 0, z: 1 }], free)).toBeNull();
    run(p, 2, [{ kind: "sight", x: 0, z: 1 }]);
    expect(p.state).toBe("dead");
    expect(p.x).toBe(0);
    expect(p.z).toBe(0);
  });
});
