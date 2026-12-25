// Louhen kalmistokohtaamisen puhdas tilakone. Ei Three.js-, DOM- tai kampanjariippuvuuksia:
// engine-kerros muuntaa vaikutukset vihollisiksi, viesteiksi, animaatioiksi ja vahingoksi.
//
// Taistelu ja Louhen läsnäolo ovat tarkoituksella eri akseleita. Louhi voi siis myöhemmin
// liikkua, käyttää muitakin kykyjä tai poistua kesken taistelun ilman, että vartijoiden tila
// tai kohtaamisen rauhoittuminen sidotaan hänen Actor-toteutukseensa.

export type LouhiBattlePhase = "calm" | "active" | "cleared";
export type LouhiPresence = "present" | "banished";
export type LouhiAbilityId = "bog-song";

export type LouhiAction =
  | { kind: "idle" }
  | { kind: "casting"; ability: LouhiAbilityId; startedAt: number; completesAt: number };

/** Lausahdus ennen rummun lyöntiä. Reaaliaikaa kuten ääni, joten pelaajan laulun hidastus ei venytä sitä. */
export interface LouhiChant { variant: 0 | 1; startedAt: number }

export interface LouhiEncounterState {
  battle: LouhiBattlePhase;
  presence: LouhiPresence;
  guardsAlive: number;
  /** Ensimmäisen suoran Pohjolan unen riimu, jolla Louhi kutsuu vartijat (1-pohjainen). */
  pendingSleepInterruptBeat: 2 | 3 | null;
  /** Avunhuuto ja vartija-aalto voidaan laukaista vain kerran käyntiä kohti. */
  guardsCalled: boolean;
  action: LouhiAction;
  /** Reaaliaika, jonka jälkeen Louhi saa aloittaa seuraavan kyvyn. */
  nextAbilityAt: number;
  /** Pelin aika, jolloin rummutus alkoi (ensimmäinen taistelun tikki); null ennen sitä. */
  battleStartedAt: number | null;
  /** Pelin aika seuraavalle lausahdukselle, joka päättyy rummun lyöntiin; Infinity, kun rumpua ei lyödä. */
  nextDrumAt: number;
  /** Käynnissä oleva lausahdus; null, kun Louhi ei lausu. */
  chant: LouhiChant | null;
  /** Pelin aika viimeisimmälle lyönnille (suolaulu ei ala kesken lyöntiliikkeen). */
  lastDrumAt: number;
}
export interface LouhiEncounterConfig {
  guardCount: number;
  initialAbilityDelay: number;
  abilityCooldown: number;
  castRange: number;
  /** Noin kolme kertaa nykyisen kahdeksanriimuisen pelaajalaulun kesto. */
  bogCastSeconds: number;
  bogSeconds: number;
  bogDamagePerSecond: number;
  /** Louhen suossa vartijoiden asevahinko säilyy normaalina. */
  bogMeleeDamageMultiplier: number;
  /** Lausahdusten (louhi-spell-1 ja -2) kesto rummun iskuun ja vasaran noston osuus siitä (s). */
  chantSeconds: readonly [number, number];
  drumWindup: number;
  /** Ensimmäinen lausahdus taistelun alusta (pelin aikaa, s). */
  firstDrumDelay: number;
  /** Lausahdusten väli taistelun alussa ja lopussa sekä aika, jossa väli on tihentynyt lopulliseksi (s). */
  drumIntervalStart: number;
  drumIntervalEnd: number;
  drumRampSeconds: number;
  /** Lyöntiliikkeen kesto: suolaulu ei ala tämän aikana. */
  drumBusySeconds: number;
  /** Valmiin suolaulun jälkeen ensimmäinen lausahdus aikaisintaan tämän päästä (juuttunut + säe olisi varma osuma). */
  drumAfterBogSeconds: number;
}
export const LOUHI_ENCOUNTER: Readonly<LouhiEncounterConfig> = {
  guardCount: 2,
  initialAbilityDelay: 6,
  // Sankari ei pääse Louhen kantamalta: suolaulun väli pidempi kuin paikallaan seisovalla.
  abilityCooldown: 20,
  // Louhi seuraa noin kahdeksan metrin päästä (louhiMove.ts), joten kantama on hieman sitä pidempi.
  castRange: 10,
  bogCastSeconds: 18,
  bogSeconds: 4,
  bogDamagePerSecond: 5,
  bogMeleeDamageMultiplier: 1,
  chantSeconds: [3.5, 4],
  drumWindup: 0.52,
  firstDrumDelay: 5,
  drumIntervalStart: 20,
  drumIntervalEnd: 10,
  drumRampSeconds: 120,
  drumBusySeconds: 1.5,
  drumAfterBogSeconds: 3,
};

/** Rummun lyöntiväli taistelun kestettyä `elapsed` sekuntia: 20 s → 10 s tasaisesti `drumRampSeconds`issa. */
export function drumInterval(elapsed: number, config: Readonly<LouhiEncounterConfig> = LOUHI_ENCOUNTER): number {
  const k = Math.min(1, Math.max(0, elapsed / config.drumRampSeconds));
  return config.drumIntervalStart + (config.drumIntervalEnd - config.drumIntervalStart) * k;
}

/** Suolaulun kulunut aika (s) rummutusta varten; null, kun Louhi ei laula. */
export function bogSongElapsed(state: Pick<LouhiEncounterState, "action">, now: number): number | null {
  return state.action.kind === "casting" ? Math.max(0, now - state.action.startedAt) : null;
}

/** Lausahduksen numero ja kulunut aika (s) ääntä varten; null, kun Louhi ei lausu. */
export function chantElapsed(state: Pick<LouhiEncounterState, "chant">, now: number): { variant: 0 | 1; elapsed: number } | null {
  return state.chant && { variant: state.chant.variant, elapsed: Math.max(0, now - state.chant.startedAt) };
}

export type LouhiEncounterEvent =
  | { type: "challenge"; now: number }
  | { type: "player-sleep-started"; now: number; nearLouhi: boolean }
  | { type: "player-song-beat"; songId: string; beat: number; now: number }
  | { type: "guard-down"; now: number }
  /** `gameNow` = pelin aika (hidastuu laulussa, pysähtyy dialogissa); oletus `now`. Rumpu käy pelin ajassa. */
  | { type: "tick"; now: number; gameNow?: number; playerDistance: number; playerRooted: boolean }
  | { type: "louhi-hit"; now: number }
  | { type: "louhi-removed"; now: number };

export type LouhiEncounterEffect =
  | { kind: "call-guards"; count: number; reason: "challenge" | "sleep" }
  | { kind: "interrupt-player-sleep"; afterBeat: 2 | 3 }
  | { kind: "louhi-cast-started"; ability: LouhiAbilityId; completesAt: number }
  | { kind: "louhi-cast-interrupted"; ability: LouhiAbilityId; reason: "hit" | "removed" | "battle-cleared" }
  | {
      kind: "bog-player";
      seconds: number;
      damagePerSecond: number;
      meleeDamageMultiplier: number;
    }
  | { kind: "battle-cleared" }
  /** Louhi aloittaa lausahduksen; ääni soi `chantElapsed`in tahdissa. */
  | { kind: "chant-started"; variant: 0 | 1 }
  /** Louhi lyö rumpua: engine soittaa lyöntiliikkeen ja lähettää noitasäkeen osumahetkellä. */
  | { kind: "drum-strike" };

export interface LouhiEncounterStep {
  state: LouhiEncounterState;
  effects: LouhiEncounterEffect[];
}

export function createLouhiEncounterState(presence: LouhiPresence = "present"): LouhiEncounterState {
  return {
    battle: "calm",
    presence,
    guardsAlive: 0,
    pendingSleepInterruptBeat: null,
    guardsCalled: false,
    action: { kind: "idle" },
    nextAbilityAt: Infinity,
    battleStartedAt: null,
    nextDrumAt: Infinity,
    chant: null,
    lastDrumAt: -Infinity,
  };
}

function beginBattle(
  state: LouhiEncounterState,
  reason: "challenge" | "sleep",
  now: number,
  config: Readonly<LouhiEncounterConfig>,
): LouhiEncounterStep {
  if (state.battle !== "calm" || state.guardsCalled || state.presence !== "present") return { state, effects: [] };
  return {
    state: {
      ...state,
      battle: "active",
      guardsAlive: config.guardCount,
      guardsCalled: true,
      pendingSleepInterruptBeat: null,
      nextAbilityAt: now + config.initialAbilityDelay,
    },
    effects: [{ kind: "call-guards", count: config.guardCount, reason }],
  };
}

function cancelCast(
  state: LouhiEncounterState,
  reason: "hit" | "removed" | "battle-cleared",
  now: number,
  config: Readonly<LouhiEncounterConfig>,
): LouhiEncounterStep {
  if (state.action.kind !== "casting") return { state, effects: [] };
  const ability = state.action.ability;
  return {
    state: { ...state, action: { kind: "idle" }, nextAbilityAt: now + config.abilityCooldown },
    effects: [{ kind: "louhi-cast-interrupted", ability, reason }],
  };
}

/**
 * Etenee kohtaamista yhdellä tapahtumalla. `now` on aina reaaliaikaa: pelaajan laulun
 * bullet time ei siten venytä Louhen omaa laulua. RNG injektoidaan, jotta 2./3. riimun
 * valinta on toistettavissa testeissä.
 */
export function stepLouhiEncounter(
  state: LouhiEncounterState,
  event: LouhiEncounterEvent,
  config: Readonly<LouhiEncounterConfig> = LOUHI_ENCOUNTER,
  rng: () => number = Math.random,
): LouhiEncounterStep {
  switch (event.type) {
    case "challenge":
      return beginBattle(state, "challenge", event.now, config);

    case "player-sleep-started": {
      if (
        !event.nearLouhi || state.battle !== "calm" || state.presence !== "present"
        || state.guardsCalled || state.pendingSleepInterruptBeat !== null
      ) return { state, effects: [] };
      const beat: 2 | 3 = rng() < 0.5 ? 2 : 3;
      return { state: { ...state, pendingSleepInterruptBeat: beat }, effects: [] };
    }

    case "player-song-beat": {
      const beat = state.pendingSleepInterruptBeat;
      if (event.songId !== "sleep" || beat === null || event.beat < beat) return { state, effects: [] };
      const started = beginBattle(state, "sleep", event.now, config);
      if (started.effects.length === 0) return started;
      return {
        state: started.state,
        effects: [{ kind: "interrupt-player-sleep", afterBeat: beat }, ...started.effects],
      };
    }

    case "guard-down": {
      if (state.battle !== "active" || state.guardsAlive <= 0) return { state, effects: [] };
      const guardsAlive = state.guardsAlive - 1;
      if (guardsAlive > 0) return { state: { ...state, guardsAlive }, effects: [] };
      const cancelled = cancelCast({ ...state, guardsAlive: 0 }, "battle-cleared", event.now, config);
      return {
        state: { ...cancelled.state, battle: "cleared", nextAbilityAt: Infinity, nextDrumAt: Infinity, chant: null },
        effects: [...cancelled.effects, { kind: "battle-cleared" }],
      };
    }

    case "tick": {
      const gameNow = event.gameNow ?? event.now;
      if (state.action.kind === "casting") {
        if (event.now < state.action.completesAt) return { state, effects: [] };
        return {
          state: {
            ...state,
            action: { kind: "idle" },
            nextAbilityAt: event.now + config.abilityCooldown,
            nextDrumAt: Math.max(state.nextDrumAt, gameNow + config.drumAfterBogSeconds),
          },
          effects: [{
            kind: "bog-player",
            seconds: config.bogSeconds,
            damagePerSecond: config.bogDamagePerSecond,
            meleeDamageMultiplier: config.bogMeleeDamageMultiplier,
          }],
        };
      }
      if (state.battle !== "active" || state.presence !== "present") return { state, effects: [] };
      // Rumpu: ensimmäinen tikki aloittaa rytmin; lyönti ja suolaulun aloitus eivät osu samaan hetkeen.
      if (state.battleStartedAt === null) {
        state = { ...state, battleStartedAt: gameNow, nextDrumAt: gameNow + config.firstDrumDelay };
      }
      if (state.chant) {
        // Vasara nousee lausahduksen lopussa, jotta isku osuu heti viimeisen sanan perään.
        if (event.now < state.chant.startedAt + config.chantSeconds[state.chant.variant] - config.drumWindup) return { state, effects: [] };
        return { state: { ...state, chant: null, lastDrumAt: gameNow }, effects: [{ kind: "drum-strike" }] };
      }
      if (gameNow >= state.nextDrumAt) {
        const elapsed = gameNow - (state.battleStartedAt ?? gameNow);
        const variant = rng() < 0.5 ? 0 : 1;
        return {
          state: { ...state, chant: { variant, startedAt: event.now }, nextDrumAt: gameNow + drumInterval(elapsed, config) },
          effects: [{ kind: "chant-started", variant }],
        };
      }
      if (
        event.playerRooted || event.playerDistance > config.castRange || event.now < state.nextAbilityAt
        || gameNow < state.lastDrumAt + config.drumBusySeconds
      ) return { state, effects: [] };
      const completesAt = event.now + config.bogCastSeconds;
      return {
        state: { ...state, action: { kind: "casting", ability: "bog-song", startedAt: event.now, completesAt } },
        effects: [{ kind: "louhi-cast-started", ability: "bog-song", completesAt }],
      };
    }

    case "louhi-hit":
      return cancelCast(state, "hit", event.now, config);

    case "louhi-removed": {
      if (state.presence === "banished") return { state, effects: [] };
      const cancelled = cancelCast(state, "removed", event.now, config);
      return {
        state: {
          ...cancelled.state,
          presence: "banished",
          pendingSleepInterruptBeat: null,
          nextAbilityAt: Infinity,
          nextDrumAt: Infinity,
          chant: null,
        },
        effects: cancelled.effects,
      };
    }
  }
}

