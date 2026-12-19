import { describe, expect, it } from "vitest";
import { BEAR, bearDangerous, damageBear, spawnBear, updateBear, type Bear, type BearEnv, type BearEvent, type BearHero } from "./bear";

const env: BearEnv = { rng: () => 0.5, escapeZ: 100, move: (x, z, dx, dz) => ({ x: x + dx, z: z + dz }) };
const hero = (x: number, z: number, over: Partial<BearHero> = {}): BearHero => ({ x, z, alive: true, hittable: true, ...over });

function run(b: Bear, h: BearHero, seconds: number, e: BearEnv = env, dt = 1 / 60): BearEvent[] {
  const out: BearEvent[] = [];
  for (let t = 0; t < seconds; t += dt) out.push(...updateBear(b, dt, h, e));
  return out;
}

describe("rotkon karhu", () => {
  it("nukkuu, kunnes sankari tulee lähelle; hiipivä pääsee lähemmäs", () => {
    const b = spawnBear({ x: 0, z: 0, yaw: 0 });
    expect(run(b, hero(0, BEAR.wakeRange + 1), 2)).toEqual([]);
    expect(b.state).toBe("sleep");
    expect(bearDangerous(b)).toBe(false);
    run(b, hero(0, BEAR.wakeRangeSneak + 1, { sneaking: true }), 2);
    expect(b.state).toBe("sleep");
    expect(run(b, hero(0, BEAR.wakeRange - 1), 0.1).map((e) => e.kind)).toContain("woke");
    expect(bearDangerous(b)).toBe(true);
  });

  it("herättyään varoittaa ja ryntää kaukana olevaan; rynnäkkö osuu suoraan edessä seisovaan", () => {
    const b = spawnBear({ x: 0, z: 0, yaw: 0 });
    const kinds = run(b, hero(0, 10), BEAR.wakeTime + BEAR.threatTime + 1.5).map((e) => e.kind);
    expect(kinds).toEqual(expect.arrayContaining(["woke", "threat", "charge", "contact"]));
    expect(kinds.indexOf("threat")).toBeLessThan(kinds.indexOf("charge"));
  });

  it("väistävään sankariin rynnäkkö ei osu", () => {
    const b = spawnBear({ x: 0, z: 0, yaw: 0 });
    const kinds = run(b, hero(0, 10, { hittable: false }), BEAR.wakeTime + BEAR.threatTime + 1.5).map((e) => e.kind);
    expect(kinds).toContain("charge");
    expect(kinds).not.toContain("contact");
  });

  it("lähellä edessä lyö käpälällä valmistelun jälkeen; ulottumattomiin ehtinyt välttää iskun", () => {
    const b = spawnBear({ x: 0, z: 0, yaw: 0 });
    b.state = "idle";
    b.chargeReadyAt = 1e9;
    const near = hero(0, 1.8);
    const start = run(b, near, 0.05);
    expect(start).toContainEqual({ kind: "pawStart", paw: "high" });
    expect(run(b, near, BEAR.swipeWindup - 0.06)).toEqual([]);
    expect(run(b, near, 0.1).map((e) => e.kind)).toContain("paw");
    run(b, near, BEAR.swipeTime);
    expect(b.state).toBe("idle");
    // Uusi lyönti; sankari peruuttaa valmistelun aikana ulottumattomiin.
    for (let i = 0; i < 200 && b.state === "idle"; i++) updateBear(b, 1 / 60, near, env);
    expect(["swipe", "swipeLow"]).toContain(b.state as string);
    expect(run(b, hero(0, 4), 0.6).map((e) => e.kind)).toContain("whiff");
  });

  it("kevyt isku ei horjuta, raskas horjuttaa levossa; elämä riittää 12 miekaniskuun", () => {
    const b = spawnBear({ x: 0, z: 0, yaw: 0 });
    b.state = "idle";
    expect(damageBear(b, 1, false)).toBe("hurt");
    expect(b.state).toBe("idle");
    expect(damageBear(b, 1.5, true)).toBe("hurt");
    expect(b.state).toBe("flinch");
    for (let i = 0; i < 9; i++) damageBear(b, 1, false);
    expect(b.state).not.toBe("dead");
    expect(damageBear(b, 1, false)).toBe("dead");
    expect(b.hp).toBe(0);
    expect(updateBear(b, 0.1, hero(0, 1), env)).toEqual([]);
  });

  it("osuma herättää nukkuvan", () => {
    const b = spawnBear({ x: 0, z: 0, yaw: 0 });
    damageBear(b, 0.6, true);
    expect(b.state).toBe("wake");
  });

  it("luovuttaa, kun sankari pakenee kauas tai polunsuulle, ja palaa nukkumaan pesäänsä", () => {
    const b = spawnBear({ x: 0, z: 0, yaw: 0 });
    b.state = "idle";
    b.chargeReadyAt = 1e9;
    b.x = 10;
    const stuck: BearEnv = { ...env, move: (x, z) => ({ x, z }) };
    expect(run(b, hero(0, BEAR.leash + 5), BEAR.giveUpTime + 0.2, stuck).map((e) => e.kind)).toContain("giveUp");
    expect(b.state).toBe("return");
    expect(bearDangerous(b)).toBe(false);

    const c = spawnBear({ x: 0, z: 0, yaw: 0 });
    c.state = "approach";
    c.x = 0; c.z = 20;
    expect(run(c, hero(0, 30), 0.1, { ...env, escapeZ: 25 }).map((e) => e.kind)).toContain("giveUp");
    expect(run(c, hero(0, 200), 60).map((e) => e.kind)).toContain("home");
    expect(c.state).toBe("sleep");
    expect(Math.hypot(c.x, c.z)).toBeLessThan(BEAR.homeRadius);
  });
});
