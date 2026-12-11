import { describe, expect, it } from "vitest";
import { DOG, DogBrain, type DogConfig, type DogPlace, type DogSenses, type Walker } from "./dogLife";
import { DOG_GAIT } from "./animalMove";
import { PIG, PigBrain, type PigPen } from "./pigLife";
import { PIG_GAIT } from "./animalMove";

/** Avoin kenttä: kaikki vapaata, reitti suoraan. */
const open: DogPlace = { path: (_from, to) => [{ x: to.x, z: to.z }], free: () => true };

/** Toistettava satunnaislukujono. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const cfg = (over: Partial<DogConfig> = {}): DogConfig => ({ style: "companion", spots: [{ x: 0, z: 0 }], greet: false, ...over });
const senses = (over: Partial<DogSenses> = {}): DogSenses => ({ player: null, leader: null, walkers: [], petter: null, ...over });
const dt = 1 / 30;

describe("koira seuraa emäntää", () => {
  it("lähtee kävelevän emännän perään, pysyy lähellä ja asettuu tämän viereen, kun hän pysähtyy", () => {
    const dog = new DogBrain(0, 0, 0, cfg(), open, seeded(3));
    const leader: Walker = { x: 1.5, z: 0, yaw: Math.PI / 2, moving: true };
    let farthest = 0;
    for (let t = 0; t < 14; t += dt) {
      leader.x += 1.1 * dt;                                   // emäntä kävelee itään 1,1 m/s
      dog.update(dt, senses({ leader }));
      if (t > 4) farthest = Math.max(farthest, Math.hypot(dog.x - leader.x, dog.z - leader.z));
    }
    expect(farthest).toBeLessThan(4.5);
    leader.moving = false;
    for (let t = 0; t < 12; t += dt) dog.update(dt, senses({ leader }));
    const d = Math.hypot(dog.x - leader.x, dog.z - leader.z);
    expect(d).toBeGreaterThan(DOG.near[0] - 0.35);
    expect(d).toBeLessThan(DOG.near[1] + 0.5);
    expect(dog.moving).toBe(false);
    expect(["seisoo", "istuu", "tassu"]).toContain(dog.clip);
  });

  it("ravaa, kun jää jälkeen, ja leikkeen nopeus vastaa maanopeutta (tassut eivät liu'u)", () => {
    const dog = new DogBrain(0, 0, 0, cfg(), open, seeded(5));
    const leader: Walker = { x: 0, z: 8, yaw: 0, moving: true };
    let trotted = false;
    for (let t = 0; t < 6; t += dt) {
      leader.z += 1.1 * dt;
      dog.update(dt, senses({ leader }));
      if (dog.clip === "ravi") {
        trotted = true;
        expect(dog.timeScale * DOG_GAIT.trot!).toBeCloseTo(Math.max(dog.m.speed, 0.55 * DOG_GAIT.trot!), 5);
      }
      if (dog.clip === "kavely" && !dog.m.spinning && dog.m.speed > 0.3) {
        expect(dog.timeScale * DOG_GAIT.walk).toBeCloseTo(dog.m.speed, 5);
      }
    }
    expect(trotted).toBe(true);
  });
});

describe("koira juoksee saapuvaa pelaajaa vastaan", () => {
  const run = (greet: boolean, seconds: number, moveFrom = 0.5) => {
    const dog = new DogBrain(0, 0, 0, cfg({ style: "runner", greet, roam: { x: 0, z: 0, r: 4 } }), open, seeded(11));
    const player = { x: 0, z: 13 };
    const seen = new Set<string>();
    let closest = Infinity;
    for (let t = 0; t < seconds; t += dt) {
      if (t > moveFrom && t < moveFrom + 1) player.z -= 2 * dt;       // pelaaja astuu kohtaukseen
      dog.update(dt, senses({ player }));
      seen.add(dog.clip);
      closest = Math.min(closest, Math.hypot(dog.x - player.x, dog.z - player.z));
    }
    return { dog, seen, closest };
  };

  it("ravaa viereen, istuu ja antaa tassua", () => {
    const { seen, closest } = run(true, 14);
    expect(closest).toBeLessThan(DOG.greetStop + 0.4);
    expect(closest).toBeGreaterThan(0.8);                  // ei pelaajan päälle
    expect(seen.has("ravi")).toBe(true);
    expect(seen.has("istuu")).toBe(true);
    expect(seen.has("tassu")).toBe(true);
  });

  it("palaa omiin puuhiinsa tervehdyksen jälkeen", () => {
    const { dog } = run(true, 30);
    expect(dog.greeting).toBe(false);
  });

  it("ei juokse vastaan, jos tämän käynnin arvonta sanoi ei, eikä ennen kuin pelaaja liikkuu", () => {
    expect(run(false, 14).closest).toBeGreaterThan(5);
    expect(run(true, 10, 99).closest).toBeGreaterThan(5);
  });
});

describe("koira ja muut", () => {
  it("pysähtyy, kun lapsi tulee silittämään, ja jää seisomaan silityksen ajaksi", () => {
    const dog = new DogBrain(0, 0, 0, cfg({ style: "runner", roam: { x: 0, z: 0, r: 8 } }), open, seeded(7));
    for (let t = 0; t < 30 && !(dog.m.speed > 1); t += dt) dog.update(dt, senses());
    expect(dog.m.speed).toBeGreaterThan(1);
    const petter = { x: dog.x + 2, z: dog.z, petting: false };
    const at = { x: dog.x, z: dog.z };
    for (let t = 0; t < 1.5; t += dt) dog.update(dt, senses({ petter }));
    expect(dog.moving).toBe(false);
    expect(Math.hypot(dog.x - at.x, dog.z - at.z)).toBeLessThan(0.2);   // pysähtyy siihen paikkaan
    petter.petting = true;
    for (let t = 0; t < 10; t += dt) dog.update(dt, senses({ petter }));
    expect(dog.clip).toBe("seisoo");
    expect(dog.moving).toBe(false);
  });

  it("väistää kävelijän tieltä", () => {
    const dog = new DogBrain(0, 0, 0, cfg({ style: "loafer" }), open, seeded(9));
    const walker: Walker = { x: 0, z: -4, yaw: 0, moving: true };
    for (let t = 0; t < 4; t += dt) {
      walker.z += 1.1 * dt;
      dog.update(dt, senses({ walkers: [walker] }));
    }
    expect(Math.abs(dog.x)).toBeGreaterThan(0.75);
  });

  it("puhuteltu koira istahtaa ja katsoo puhujaa", () => {
    const dog = new DogBrain(0, 0, 0, cfg({ style: "loafer" }), open, seeded(2));
    dog.attend(0, -3);
    for (let t = 0; t < 3; t += dt) dog.update(dt, senses({ player: { x: 0, z: -3 } }));
    expect(dog.clip).toBe("istuu");
    expect(Math.abs(Math.abs(dog.yaw) - Math.PI)).toBeLessThan(0.46);
  });
});

describe("possu aitauksessa", () => {
  // Aitaus 2,2 × 3 m, kaukalo nurkassa.
  const pen: PigPen = {
    center: { x: 0, z: 0 }, r: 1.5,
    inside: (x, z) => Math.abs(x) < 1.1 && Math.abs(z) < 1.5 && !(x > 0.3 && z > 1.0),
    snoutOk: (x, z) => Math.abs(x) < 1.4 && Math.abs(z) < 1.8 && !(x > 0.5 && z > 1.3),
  };

  it("tonkii, seisoo ja kävelee välillä pysyen aitauksessa; ei kierrä kehää", () => {
    const pig = new PigBrain(0, 0, 0, pen, seeded(4));
    const seen = new Map<string, number>();
    let walked = 0, px = pig.m.x, pz = pig.m.z;
    for (let t = 0; t < 600; t += dt) {
      pig.update(dt);
      seen.set(pig.clip, (seen.get(pig.clip) ?? 0) + dt);
      expect(pen.inside(pig.m.x, pig.m.z)).toBe(true);
      expect(pig.m.speed).toBeLessThanOrEqual(PIG_GAIT.walk + 1e-9);
      if (pig.clip === "kavely" && !pig.m.spinning && pig.m.speed > 0.35 * PIG_GAIT.walk) expect(pig.timeScale * PIG_GAIT.walk).toBeCloseTo(pig.m.speed, 5);
      if (pig.clip === "tonkii") {
        expect(pen.snoutOk(pig.m.x + Math.sin(pig.m.yaw) * PIG.snout, pig.m.z + Math.cos(pig.m.yaw) * PIG.snout)).toBe(true);
      }
      walked += Math.hypot(pig.m.x - px, pig.m.z - pz);
      px = pig.m.x; pz = pig.m.z;
    }
    expect(seen.get("tonkii")!).toBeGreaterThan(200);
    expect(seen.get("seisoo")!).toBeGreaterThan(30);
    expect(seen.get("kavely")!).toBeGreaterThan(20);
    // Vanha kehä kulki 0,3 m/s koko ajan (180 m kymmenessä minuutissa); nyt possu enimmäkseen seisoo.
    expect(walked).toBeLessThan(40);
  });
});
