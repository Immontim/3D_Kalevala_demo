import { describe, expect, it } from "vitest";
import { createCampaign } from "./map/campaign";
import { assessWound, rewardCare, treatment } from "./rescueCare";
import { parseEngineState } from "./world/state";

describe("pelastettujen hoito", () => {
  it("käyttää kunkin omaa enimmäisterveyttä ja tarkkoja rajoja", () => {
    expect(assessWound(0, 80)).toBeUndefined();
    expect(assessWound(60, 80)).toBeUndefined();
    expect(assessWound(59.9, 80)?.pose).toBe("sit");
    expect(assessWound(20, 80)?.pose).toBe("sit");
    expect(assessWound(19.9, 80)?.pose).toBe("lie");
  });

  it("viimeinen nuoli voi pahentaa haavaa nollaamatta yrityksiä", () => {
    const first = treatment(assessWound(40, 80)!, 5)!;
    const worse = assessWound(10, 80, first)!;
    expect(worse).toEqual({ pose: "lie", critical: true, attempts: 1 });
    expect(treatment(worse, 6)).toBeUndefined();
  });

  it.each([10, 39.9, 40, 55])("kahdesti epäonnistunut, HP %s / 80", (hp) => {
    const original = assessWound(hp, 80)!;
    const first = treatment(original, 5)!;
    expect(first.attempts).toBe(1);
    expect(first.pose).not.toBe("dead");
    const final = treatment(first, 0)!;
    expect(final.pose).toBe(hp < 40 ? "dead" : "sit");
    expect(treatment(final, 8)).toBe(final);
    expect(original.attempts).toBe(0);
  });

  it("palkitsee kummankin erikseen ja uuden parin uudelleen", () => {
    const start = createCampaign();
    const man = rewardCare(start, "matkamies", 0);
    const both = rewardCare(man, "matkanainen", 0);
    expect(rewardCare(both, "matkamies", 0)).toBe(both);
    const next = rewardCare(both, "matkamies", 7);
    expect(next.player.xp - start.player.xp).toBe(15);
    expect(next.engine.counters["healer.praise"]).toBe(30);
    expect(parseEngineState(next.engine)).toEqual(next.engine);
    expect(next.engine.flags).toEqual(start.engine.flags);
  });

  it("pihan palkkio ei riipu väijytyssiemenestä", () => {
    const farm = rewardCare(createCampaign(), "isanta", 42);
    expect(rewardCare(farm, "isanta", 99)).toBe(farm);
    expect(rewardCare(farm, "urho", 42).engine.counters["healer.praise"]).toBe(20);
  });
});
