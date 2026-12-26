import { describe, expect, it } from "vitest";
import { WARRIOR_CLASSES } from "./ambush";
import { CAMP_GROUPS, FINAL_CAMP, createCampState, stepCamp, type CampEffect, type CampEvent, type CampState } from "./finalCamp";

const far = 100;
function play(start: CampState, events: CampEvent[]) {
  let state = start;
  const kinds: CampEffect["kind"][] = [];
  for (const event of events) {
    const out = stepCamp(state, event);
    state = out.state;
    kinds.push(...out.effects.map((e) => e.kind));
  }
  return { state, kinds };
}
const tick = (now: number, gateDistance = far, provoked = false): CampEvent => ({ type: "tick", now, gateDistance, provoked });
const down = (who: "gate" | "hard" | "last" | "kouranen", now: number): CampEvent => ({ type: "down", who, now });

describe("pääleirin herääminen", () => {
  it("seitsemän soturia ja Kouranen, vahdit keskitasoa ja muut kovia", () => {
    expect(Object.values(CAMP_GROUPS).flat()).toHaveLength(7);
    expect(CAMP_GROUPS.gate.map((e) => e.rank)).toEqual([2, 3]);
    expect(CAMP_GROUPS.hard.map((e) => e.rank)).toEqual([4, 5]);
    expect(CAMP_GROUPS.last.map((e) => e.rank)).toEqual([5, 3, 4]);
    expect(CAMP_GROUPS.last[0].loadout).toBe("sword_shield");
    expect(CAMP_GROUPS.last.map((e) => !!e.bowArrows)).toEqual([false, true, false]);
    for (const e of Object.values(CAMP_GROUPS).flat()) expect(WARRIOR_CLASSES[e.rank]).toBeDefined();
  });

  it("portti hälyttää vasta lähellä tai osumasta", () => {
    expect(play(createCampState("guarded"), [tick(0), tick(1, 16.5)]).kinds).toEqual([]);
    expect(play(createCampState("guarded"), [tick(1, 15.9)]).kinds).toEqual(["alarm"]);
    expect(play(createCampState("guarded"), [tick(1, far, true)]).kinds).toEqual(["alarm"]);
  });

  it("leiri herää 75 sekunnissa, vaikka vahdit seisovat", () => {
    const { state, kinds } = play(createCampState("guarded"), [tick(0, 10), tick(74.9), tick(75)]);
    expect(kinds).toEqual(["alarm", "wake"]);
    expect(state).toMatchObject({ phase: "awake", kouranen: "alive", alive: { gate: 2, hard: 2, last: null } });
  });

  it("vahtien kaaduttua leiri herää kuudessa sekunnissa, muttei myöhemmin kuin muuten", () => {
    expect(play(createCampState("guarded"), [tick(0, 10), down("gate", 20), down("gate", 30), tick(35.9), tick(36)]).kinds)
      .toEqual(["alarm", "breather", "wake"]);
    expect(play(createCampState("guarded"), [tick(0, 10), down("gate", 70), down("gate", 73), tick(75)]).kinds)
      .toEqual(["alarm", "breather", "wake"]);
  });

  it("viimeiset tulevat aina kymmenen sekuntia kovan parin jälkeen, vaikka vahti olisi vielä pystyssä", () => {
    const { state, kinds } = play(createCampState("guarded"), [
      tick(0, 10), tick(75), down("hard", 90), down("hard", 100), tick(109.9), tick(110),
    ]);
    expect(kinds).toEqual(["alarm", "wake", "breather", "last"]);
    expect(state.alive).toEqual({ gate: 2, hard: 0, last: 3 });
  });

  it("kaksintaistelu alkaa, kun soturit ovat kaatuneet, ja hiljaisuus Kourasen kaaduttua", () => {
    const { state, kinds } = play(createCampState("awake"), [
      down("hard", 10), down("hard", 12), tick(22), down("last", 25), down("last", 27), tick(29.9), tick(30), down("last", 40), tick(41), down("kouranen", 60), tick(61),
    ]);
    expect(kinds).toEqual(["breather", "last", "late", "breather", "duel", "silence"]);
    expect(state.phase).toBe("silent");
  });

  it("aiemmin kaatunut Kouranen ei jätä kaksintaistelua: hiljaisuus tulee viimeisestä soturista", () => {
    const early = play(createCampState("awake"), [down("kouranen", 5), down("hard", 10), down("hard", 12)]);
    expect(early.kinds).toEqual(["breather"]);
    const { kinds } = play(early.state, [tick(12 + FINAL_CAMP.lastAfter), down("last", 24), down("last", 26), tick(30), down("last", 40)]);
    expect(kinds).toEqual(["last", "late", "breather", "silence"]);
  });

  it("uudella yrityksellä vahteja ei ole, ja raivattu leiri on hiljaa", () => {
    expect(createCampState("awake")).toMatchObject({ phase: "awake", kouranen: "alive", alive: { gate: 0, hard: 2, last: null } });
    expect(play(createCampState("cleared"), [tick(0, 1), tick(500, 1, true)]).kinds).toEqual([]);
  });
});
