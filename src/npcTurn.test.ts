import { describe, expect, it } from "vitest";
import { NPC_TURN, newTurnState, requestTurn, stepLift, updateTurn, wrapAngle, yawToward } from "./npcTurn";

/** Ajaa käännöstä 60 Hz:n ruuduin, kunnes se päättyy, ja palauttaa kuluneen ajan ja suurimman nopeuden. */
function runTurn(s: ReturnType<typeof newTurnState>, distance: number | null = 1, maxSeconds = 10) {
  let t = 0, peak = 0;
  const lifts: { L: number; R: number }[] = [];
  while (s.target !== null && t < maxSeconds) {
    updateTurn(s, 1 / 60, distance);
    lifts.push(stepLift(s));
    peak = Math.max(peak, Math.abs(s.speed));
    t += 1 / 60;
  }
  return { t, peak, lifts };
}

describe("kyläläisen kääntyminen puhujaa kohti", () => {
  it("ei käännä vartaloa, kun puhuja on pään kääntöalueella", () => {
    const s = newTurnState(0);
    expect(requestTurn(s, 0, 0, Math.sin(0.5) * 2, Math.cos(0.5) * 2)).toBe(false);
    expect(s.target).toBeNull();
    expect(s.engaged).toBe(false);
  });

  it("kääntyy selän takaa puhuvaan päin ylittämättä tavoitetta", () => {
    // Tietäjä laiturilla katsoo järvelle (+z), sankari puhuu laiturin tyveltä (−z).
    const s = newTurnState(0);
    expect(requestTurn(s, 0, 0, 0.3, -2)).toBe(true);
    const want = yawToward(0, 0, 0.3, -2);
    let worst = 0;
    let t = 0;
    while (s.target !== null && t < 10) {
      updateTurn(s, 1 / 60, 2);
      worst = Math.max(worst, Math.abs(wrapAngle(s.yaw - want)) - Math.abs(wrapAngle(0 - want)));
      t += 1 / 60;
    }
    expect(s.target).toBeNull();
    expect(Math.abs(wrapAngle(s.yaw - want))).toBeLessThan(1e-6);
    expect(worst).toBeLessThanOrEqual(1e-9);      // ei mene missään vaiheessa kauemmas kuin lähtöasento
    expect(t).toBeGreaterThan(1);                   // puolikierros ei ole nykäys
    expect(t).toBeLessThan(2.2);                    // eikä pelaaja joudu odottamaan
  });

  it("kääntyy lyhyempää reittiä ja aloittaa sen puolen jalalla", () => {
    const left = newTurnState(0);
    requestTurn(left, 0, 0, 2, -0.2);                // puhuja hahmon vasemmalla (+x)
    expect(left.lead).toBe("L");
    updateTurn(left, 1 / 60, 1);
    expect(left.yaw).toBeGreaterThan(0);

    const right = newTurnState(0);
    requestTurn(right, 0, 0, -2, -0.2);
    expect(right.lead).toBe("R");
    updateTurn(right, 1 / 60, 1);
    expect(right.yaw).toBeLessThan(0);
  });

  it("toimii myös ±π-rajan yli", () => {
    const s = newTurnState(3.0);
    requestTurn(s, 0, 0, -0.5, 2);                   // tavoite noin −0,24 rad: lyhin reitti kulkee π:n yli
    const want = yawToward(0, 0, -0.5, 2);
    const { t } = runTurn(s);
    expect(Math.abs(wrapAngle(s.yaw - want))).toBeLessThan(1e-6);
    expect(t).toBeLessThan(2.2);
  });

  it("nostaa jalkoja vuorotellen eikä koskaan molempia yhtä aikaa", () => {
    const s = newTurnState(0);
    requestTurn(s, 0, 0, 0, -2);
    const { lifts } = runTurn(s);
    let switches = 0, last: "L" | "R" | null = null;
    for (const l of lifts) {
      expect(Math.min(l.L, l.R)).toBe(0);
      expect(Math.max(l.L, l.R)).toBeLessThanOrEqual(1);
      const up = l.L > 0.5 ? "L" : l.R > 0.5 ? "R" : null;
      if (up && up !== last) { switches++; last = up; }
    }
    // Puolikierros on noin π / stepAngle askelta.
    expect(switches).toBeGreaterThanOrEqual(Math.floor(Math.PI / NPC_TURN.stepAngle) - 1);
    expect(stepLift(s)).toEqual({ L: 0, R: 0 });
  });

  it("palaa kotisuuntaan vasta, kun pelaaja on ollut kaukana tarpeeksi kauan", () => {
    const s = newTurnState(0);
    requestTurn(s, 0, 0, 0, -2);
    runTurn(s, 2);
    expect(s.engaged).toBe(true);

    // Lähellä seistessä hahmo pysyy puhujaan päin.
    for (let i = 0; i < 600; i++) updateTurn(s, 1 / 60, 2);
    expect(s.target).toBeNull();
    expect(Math.abs(s.yaw)).toBeGreaterThan(3);

    // Laulaessa tai muussa toiminnassa ei palata, vaikka pelaaja olisi kaukana.
    for (let i = 0; i < 600; i++) updateTurn(s, 1 / 60, 10, false);
    expect(s.target).toBeNull();

    // Kaukana: odotusaika ja sitten paluu.
    for (let i = 0; i < Math.floor(NPC_TURN.releaseDelay * 60) - 2; i++) updateTurn(s, 1 / 60, 10);
    expect(s.target).toBeNull();
    for (let i = 0; i < 4; i++) updateTurn(s, 1 / 60, 10);
    expect(s.target).toBe(0);
    expect(s.engaged).toBe(false);
    runTurn(s, 10);
    expect(Math.abs(s.yaw)).toBeLessThan(1e-6);
  });

  it("uusi puhe kesken paluun jättää hahmon puhujaan päin", () => {
    const s = newTurnState(0);
    requestTurn(s, 0, 0, 0, -2);
    runTurn(s, 2);
    for (let i = 0; i < NPC_TURN.releaseDelay * 60 + 5; i++) updateTurn(s, 1 / 60, 10);
    expect(s.target).toBe(0);
    for (let i = 0; i < 20; i++) updateTurn(s, 1 / 60, 10);   // paluu hieman alkanut
    requestTurn(s, 0, 0, 0, -2);
    expect(s.engaged).toBe(true);
    runTurn(s, 2);
    expect(Math.abs(wrapAngle(s.yaw - Math.PI))).toBeLessThan(NPC_TURN.headReach);
    for (let i = 0; i < 120; i++) updateTurn(s, 1 / 60, 2);
    expect(s.target).toBeNull();
  });

  it("ei reagoi puhujaan, joka on hahmon kohdalla", () => {
    const s = newTurnState(1);
    expect(requestTurn(s, 0, 0, 0.01, 0.01)).toBe(false);
    expect(s.target).toBeNull();
  });
});
