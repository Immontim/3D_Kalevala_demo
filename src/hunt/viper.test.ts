import { describe, expect, it } from "vitest";
import { VIPER, killViper, spawnViper, updateViper, viperDangerous, type ViperEvent, type ViperHero } from "./viper";

function run(v: ReturnType<typeof spawnViper>, hero: ViperHero, seconds: number) {
  const events: ViperEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...updateViper(v, 1 / 60, hero));
  return events;
}
const at = (z: number, hittable = true): ViperHero => ({ x: 0, z, alive: true, hittable });

describe("kalman kyy", () => {
  it("makaa rauhassa, sihisee läheltä ja rauhoittuu, kun sankari poistuu", () => {
    const v = spawnViper({ x: 0, z: 0 }, 0);
    expect(run(v, at(VIPER.warnRange + 1), 2)).toEqual([]);
    expect(run(v, at(3), 4)).toEqual(["hiss"]);
    expect(viperDangerous(v)).toBe(true);
    run(v, at(VIPER.calmRange + 1), 0.1);
    expect(v.state).toBe("rest");
  });

  it("iskee vain aivan vierestä, ja ennakkoele antaa ajan perääntyä tai väistää", () => {
    const v = spawnViper({ x: 0, z: 0 }, 0);
    expect(run(v, at(1.3), 1.4)).toEqual(["hiss", "windup", "bite"]);
    const away = spawnViper({ x: 0, z: 0 }, 0);
    run(away, at(1.3), 0.5);
    expect(away.state).toBe("windup");
    expect(run(away, at(2.4), 1)).toEqual(["miss"]);
    expect(run(spawnViper({ x: 0, z: 0 }, 0), at(1.3, false), 1.4)).toContain("miss");
  });

  it("kaatuu yhdellä osumalla eikä tee sen jälkeen mitään", () => {
    const v = spawnViper({ x: 0, z: 0 });
    expect(killViper(v)).toBe(true);
    expect(killViper(v)).toBe(false);
    expect(run(v, at(1), 3)).toEqual([]);
    expect(viperDangerous(v)).toBe(false);
  });
});
