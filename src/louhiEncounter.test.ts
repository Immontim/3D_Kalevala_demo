import { describe, expect, it } from "vitest";
import {
  bogSongElapsed,
  chantElapsed,
  LOUHI_ENCOUNTER,
  createLouhiEncounterState,
  drumInterval,
  stepLouhiEncounter,
  type LouhiEncounterState,
} from "./louhiEncounter";

const challenge = (state = createLouhiEncounterState(), now = 10) =>
  stepLouhiEncounter(state, { type: "challenge", now });

describe("Louhen kalmistokohtaamisen tilakone", () => {
  it("haaste kutsuu tasan yhden kahden vartijan aallon", () => {
    const first = challenge();
    expect(first.state).toMatchObject({ battle: "active", guardsAlive: 2, guardsCalled: true, nextAbilityAt: 16 });
    expect(first.effects).toEqual([{ kind: "call-guards", count: 2, reason: "challenge" }]);

    const again = stepLouhiEncounter(first.state, { type: "challenge", now: 11 });
    expect(again.state).toBe(first.state);
    expect(again.effects).toEqual([]);
  });

  it("suora Pohjolan uni katkeaa deterministisesti riimulla 2 tai 3 ja kutsuu saman aallon", () => {
    const atTwo = stepLouhiEncounter(
      createLouhiEncounterState(),
      { type: "player-sleep-started", now: 1, nearLouhi: true },
      LOUHI_ENCOUNTER,
      () => 0,
    );
    expect(atTwo.state.pendingSleepInterruptBeat).toBe(2);
    expect(stepLouhiEncounter(atTwo.state, { type: "player-song-beat", songId: "sleep", beat: 1, now: 2 }).effects).toEqual([]);
    const called = stepLouhiEncounter(atTwo.state, { type: "player-song-beat", songId: "sleep", beat: 2, now: 3 });
    expect(called.effects).toEqual([
      { kind: "interrupt-player-sleep", afterBeat: 2 },
      { kind: "call-guards", count: 2, reason: "sleep" },
    ]);
    expect(called.state.pendingSleepInterruptBeat).toBeNull();

    const atThree = stepLouhiEncounter(
      createLouhiEncounterState(),
      { type: "player-sleep-started", now: 1, nearLouhi: true },
      LOUHI_ENCOUNTER,
      () => 0.999,
    );
    expect(atThree.state.pendingSleepInterruptBeat).toBe(3);
  });

  it("ei väijytä kaukaa aloitettua laulua", () => {
    const out = stepLouhiEncounter(
      createLouhiEncounterState(),
      { type: "player-sleep-started", now: 1, nearLouhi: false },
    );
    expect(out.state.pendingSleepInterruptBeat).toBeNull();
    expect(out.effects).toEqual([]);
  });

  it("rauhoittuu vasta molempien vartijoiden kaaduttua", () => {
    const active = challenge().state;
    const one = stepLouhiEncounter(active, { type: "guard-down", now: 20 });
    expect(one.state).toMatchObject({ battle: "active", guardsAlive: 1 });
    expect(one.effects).toEqual([]);

    const two = stepLouhiEncounter(one.state, { type: "guard-down", now: 21 });
    expect(two.state).toMatchObject({ battle: "cleared", guardsAlive: 0 });
    expect(two.effects).toEqual([{ kind: "battle-cleared" }]);
  });

  it("aloittaa Louhen laulun vain aktiivisessa taistelussa, kantamalla ja jäähyn jälkeen", () => {
    const active = challenge(createLouhiEncounterState(), 10).state;
    const early = stepLouhiEncounter(active, { type: "tick", now: 15.9, playerDistance: 4, playerRooted: false });
    expect(early.effects).toEqual([]);
    const far = stepLouhiEncounter(active, { type: "tick", now: 16, playerDistance: 10.1, playerRooted: false });
    expect(far.effects).toEqual([]);

    const started = stepLouhiEncounter(active, { type: "tick", now: 16, playerDistance: 10, playerRooted: false });
    expect(started.state.action).toEqual({ kind: "casting", ability: "bog-song", startedAt: 16, completesAt: 34 });
    expect(started.effects).toEqual([{ kind: "louhi-cast-started", ability: "bog-song", completesAt: 34 }]);
  });

  it("aseisku katkaisee Louhen laulun ja aloittaa jäähyn", () => {
    const active = challenge(createLouhiEncounterState(), 0).state;
    const casting = stepLouhiEncounter(active, { type: "tick", now: 6, playerDistance: 4, playerRooted: false }).state;
    const hit = stepLouhiEncounter(casting, { type: "louhi-hit", now: 9 });
    expect(hit.state.action).toEqual({ kind: "idle" });
    expect(hit.state.nextAbilityAt).toBe(29);
    expect(hit.effects).toEqual([{ kind: "louhi-cast-interrupted", ability: "bog-song", reason: "hit" }]);
  });

  it("valmis Louhen laulu tuottaa 4 sekunnin suon, 5 vahinkoa sekunnissa ja normaalin asevahingon", () => {
    const active = challenge(createLouhiEncounterState(), 0).state;
    const casting = stepLouhiEncounter(active, { type: "tick", now: 6, playerDistance: 4, playerRooted: false }).state;
    const before = stepLouhiEncounter(casting, { type: "tick", now: 23.99, playerDistance: 4, playerRooted: false });
    expect(before.effects).toEqual([]);
    const done = stepLouhiEncounter(casting, { type: "tick", now: 24, playerDistance: 4, playerRooted: false });
    expect(done.effects).toEqual([{ kind: "bog-player", seconds: 4, damagePerSecond: 5, meleeDamageMultiplier: 1 }]);
    expect(done.state).toMatchObject({ action: { kind: "idle" }, nextAbilityAt: 44 });
  });

  it("rummutuksen aika kulkee vain laulun ajan ja loppuu osumaan, valmistumiseen ja soturien kaatumiseen", () => {
    const active = challenge(createLouhiEncounterState(), 0).state;
    expect(bogSongElapsed(active, 5)).toBeNull();
    const casting = stepLouhiEncounter(active, { type: "tick", now: 6, playerDistance: 4, playerRooted: false }).state;
    expect(bogSongElapsed(casting, 6)).toBe(0);
    expect(bogSongElapsed(casting, 15)).toBe(9);
    expect(bogSongElapsed(stepLouhiEncounter(casting, { type: "louhi-hit", now: 9 }).state, 9)).toBeNull();
    expect(bogSongElapsed(stepLouhiEncounter(casting, { type: "louhi-removed", now: 9 }).state, 9)).toBeNull();
    expect(bogSongElapsed(stepLouhiEncounter({ ...casting, guardsAlive: 1 }, { type: "guard-down", now: 9 }).state, 9)).toBeNull();
    const done = stepLouhiEncounter(casting, { type: "tick", now: 24, playerDistance: 4, playerRooted: false });
    expect(bogSongElapsed(done.state, 24)).toBeNull();
  });

  it("Louhen poistuminen katkaisee laulun mutta ei poista elossa olevia vartijoita", () => {
    const active = challenge(createLouhiEncounterState(), 0).state;
    const casting = stepLouhiEncounter(active, { type: "tick", now: 6, playerDistance: 4, playerRooted: false }).state;
    const gone = stepLouhiEncounter(casting, { type: "louhi-removed", now: 7 });
    expect(gone.state).toMatchObject({ battle: "active", presence: "banished", guardsAlive: 2, action: { kind: "idle" } });
    expect(gone.effects).toEqual([{ kind: "louhi-cast-interrupted", ability: "bog-song", reason: "removed" }]);
    expect(stepLouhiEncounter(gone.state, { type: "tick", now: 99, playerDistance: 1, playerRooted: false }).effects).toEqual([]);
  });

  it("taistelun loppu katkaisee keskeneräisen laulun ennen rauhoittumista", () => {
    const active = challenge(createLouhiEncounterState(), 0).state;
    const casting = stepLouhiEncounter(active, { type: "tick", now: 6, playerDistance: 4, playerRooted: false }).state;
    const oneLeft: LouhiEncounterState = { ...casting, guardsAlive: 1 };
    const out = stepLouhiEncounter(oneLeft, { type: "guard-down", now: 8 });
    expect(out.state).toMatchObject({ battle: "cleared", action: { kind: "idle" } });
    expect(out.effects).toEqual([
      { kind: "louhi-cast-interrupted", ability: "bog-song", reason: "battle-cleared" },
      { kind: "battle-cleared" },
    ]);
  });

  it("lausahdus alkaa viiden sekunnin päästä ja tihenee 20 sekunnista 10 sekuntiin kahdessa minuutissa", () => {
    expect(drumInterval(0)).toBe(20);
    expect(drumInterval(60)).toBe(15);
    expect(drumInterval(120)).toBe(10);
    expect(drumInterval(500)).toBe(10);

    let state = challenge(createLouhiEncounterState(), 0).state;
    const tick = (gameNow: number, distance = 20) => {
      const out = stepLouhiEncounter(state, { type: "tick", now: gameNow, gameNow, playerDistance: distance, playerRooted: false }, LOUHI_ENCOUNTER, () => 0);
      state = out.state;
      return out.effects;
    };
    expect(tick(100)).toEqual([]);                       // rytmi alkaa ensimmäisestä tikistä (pelin aika)
    expect(state.nextDrumAt).toBe(105);
    expect(tick(104.9)).toEqual([]);
    expect(tick(105)).toEqual([{ kind: "chant-started", variant: 0 }]);
    expect(state.nextDrumAt).toBeCloseTo(105 + drumInterval(5));
    expect(tick(107.9)).toEqual([]);
    expect(tick(108)).toEqual([{ kind: "drum-strike" }]);   // vasara nousee 0,52 s ennen lausahduksen loppua (3,5 s)
    expect(tick(state.nextDrumAt)).toEqual([{ kind: "chant-started", variant: 0 }]);
  });

  it("rumpu käy pelin ajassa: reaaliaika ei laukaise lyöntiä laulun hidastuksessa", () => {
    let state = challenge(createLouhiEncounterState(), 0).state;
    state = stepLouhiEncounter(state, { type: "tick", now: 1, gameNow: 1, playerDistance: 20, playerRooted: false }).state;
    const slow = stepLouhiEncounter(state, { type: "tick", now: 30, gameNow: 2, playerDistance: 20, playerRooted: false });
    expect(slow.effects).toEqual([]);
  });

  it("lausahdus arvotaan kahdesta, kulkee reaaliajassa ja vaikenee soturien kaaduttua tai Louhen kadottua", () => {
    const active = { ...challenge(createLouhiEncounterState(), 0).state, battleStartedAt: 0, nextDrumAt: 5 };
    const tick = (state: LouhiEncounterState, now: number, gameNow: number, roll = 0.9) =>
      stepLouhiEncounter(state, { type: "tick", now, gameNow, playerDistance: 4, playerRooted: false }, LOUHI_ENCOUNTER, () => roll);
    expect(tick(active, 5, 5, 0.1).effects).toEqual([{ kind: "chant-started", variant: 0 }]);
    const chanting = tick(active, 5, 5);
    expect(chanting.effects).toEqual([{ kind: "chant-started", variant: 1 }]);
    expect(chantElapsed(chanting.state, 7)).toEqual({ variant: 1, elapsed: 2 });
    // Suolaulu odottaa lausahduksen ajan, vaikka sen jäähy on ohi.
    expect(tick(chanting.state, 8, 8).effects).toEqual([]);
    const struck = tick(chanting.state, 8.5, 5.3);
    expect(struck.effects).toEqual([{ kind: "drum-strike" }]);
    expect(chantElapsed(struck.state, 8.5)).toBeNull();
    expect(stepLouhiEncounter({ ...chanting.state, guardsAlive: 1 }, { type: "guard-down", now: 6 }).state.chant).toBeNull();
    expect(stepLouhiEncounter(chanting.state, { type: "louhi-removed", now: 6 }).state.chant).toBeNull();
  });

  it("suolaulu ei ala lyöntiliikkeen aikana ja valmis suolaulu lykkää seuraavaa lyöntiä", () => {
    let state = challenge(createLouhiEncounterState(), 0).state;
    state = stepLouhiEncounter(state, { type: "tick", now: 0, gameNow: 0, playerDistance: 20, playerRooted: false }).state;
    state = { ...state, chant: { variant: 0, startedAt: 1 }, nextDrumAt: 25 };
    const struck = stepLouhiEncounter(state, { type: "tick", now: 5, gameNow: 5, playerDistance: 20, playerRooted: false });
    expect(struck.effects).toEqual([{ kind: "drum-strike" }]);
    const busy = stepLouhiEncounter(struck.state, { type: "tick", now: 6, gameNow: 6, playerDistance: 4, playerRooted: false });
    expect(busy.effects).toEqual([]);
    const cast = stepLouhiEncounter(struck.state, { type: "tick", now: 6.6, gameNow: 6.6, playerDistance: 4, playerRooted: false });
    expect(cast.effects).toEqual([{ kind: "louhi-cast-started", ability: "bog-song", completesAt: 24.6 }]);
    // Lyönti erääntyy laulun aikana (25 s), mutta laulu loppuu ensin ja lyönti siirtyy kolme sekuntia sen jälkeen.
    const done = stepLouhiEncounter(cast.state, { type: "tick", now: 24.6, gameNow: 24.6, playerDistance: 4, playerRooted: false });
    expect(done.effects[0]).toMatchObject({ kind: "bog-player" });
    expect(done.state.nextDrumAt).toBeCloseTo(27.6);
  });

  it("rumpu vaikenee, kun vartijat ovat kaatuneet tai Louhi on karkotettu", () => {
    const active = challenge(createLouhiEncounterState(), 0).state;
    const cleared = stepLouhiEncounter({ ...active, guardsAlive: 1 }, { type: "guard-down", now: 1 });
    expect(cleared.state.nextDrumAt).toBe(Infinity);
    const gone = stepLouhiEncounter(active, { type: "louhi-removed", now: 1 });
    expect(stepLouhiEncounter(gone.state, { type: "tick", now: 99, gameNow: 99, playerDistance: 3, playerRooted: false }).effects).toEqual([]);
  });
});
