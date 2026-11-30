// Kyläläisen kääntyminen puhujaa kohti (omistajan toive 2026-11-29: tietäjän kasvojen eteen ei
// laiturilla päässyt). Puhdas moduuli: ei Three.js:ää eikä DOM:ia. `folk.ts` lukee tästä vartalon
// suunnan ja pikkuaskelten vaiheen ja asettaa luut niiden mukaan.
//
// Suuntakulma on sama kuin `folk.ts`:ssä: yaw = atan2(dx, dz), eli 0 katsoo +z-suuntaan ja positiivinen
// kierto kääntää hahmoa sen omalle vasemmalle (+x).

export const NPC_TURN = {
  /** Kulma (rad), jonka pää kattaa yksin. Tätä suuremmassa kulmassa koko vartalo kääntyy puhujaan. */
  headReach: 0.9,
  /** Kääntymisen huippunopeus (rad/s). Puolikierros kestää noin 1,5 s. */
  rate: 2.6,
  /** Kiihdytys ja jarrutus (rad/s²): käännös alkaa ja päättyy pehmeästi. */
  accel: 8,
  /** Kulma (rad), jonka yksi pikkuaskel kattaa. */
  stepAngle: 0.6,
  /** Kun pelaaja on ollut tätä kauempana (m)… */
  releaseDistance: 3.5,
  /** …näin kauan (s), hahmo palaa alkuperäiseen suuntaansa. */
  releaseDelay: 2.5,
} as const;

export interface TurnState {
  /** Vartalon nykyinen suunta (rad). */
  yaw: number;
  /** Alkuperäinen suunta, johon hahmo palaa keskustelun jälkeen. */
  home: number;
  /** Tavoitesuunta tai null, kun hahmo ei käänny. */
  target: number | null;
  /** Nykyinen kulmanopeus (rad/s, etumerkillinen). */
  speed: number;
  /** Tämän käännöksen aikana kertynyt kulma (rad), josta askelvaihe luetaan. */
  stepped: number;
  /** Ensimmäisen askeleen jalka: kääntyessä vasemmalle (yaw kasvaa) vasen jalka aloittaa. */
  lead: "L" | "R";
  /** Onko vartalo käännetty puhujaan (ja palaa siis myöhemmin kotisuuntaansa). */
  engaged: boolean;
  /** Aika (s), jonka pelaaja on ollut yhtäjaksoisesti kaukana. */
  away: number;
}

/** Kulma välille (−π, π]. */
export function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Suunta pisteestä toiseen samassa kulmakäytännössä kuin hahmon juuren yaw. */
export function yawToward(fromX: number, fromZ: number, toX: number, toZ: number): number {
  return Math.atan2(toX - fromX, toZ - fromZ);
}

export function newTurnState(yaw: number): TurnState {
  return { yaw, home: yaw, target: null, speed: 0, stepped: 0, lead: "L", engaged: false, away: 0 };
}

function startTurn(s: TurnState, target: number) {
  const diff = wrapAngle(target - s.yaw);
  s.target = target;
  s.stepped = 0;
  s.lead = diff >= 0 ? "L" : "R";
  // Suunnanvaihto kesken käännöksen alkaa levosta, jotta askel ei näytä nykäisyltä.
  if (Math.sign(s.speed) !== Math.sign(diff)) s.speed = 0;
}

/**
 * Hahmolle puhutaan kohdasta (x, z). Jos puhuja on pään kääntöalueen ulkopuolella, vartalo
 * kääntyy suoraan häntä kohti. Palauttaa true, jos käännös alkoi.
 */
export function requestTurn(s: TurnState, selfX: number, selfZ: number, x: number, z: number): boolean {
  if (Math.hypot(x - selfX, z - selfZ) < 0.05) return false;
  const want = yawToward(selfX, selfZ, x, z);
  s.away = 0;
  // Mitataan suunnasta, johon hahmo on jo kääntymässä, ettei sama puhe käynnistä käännöstä uudelleen.
  const facing = s.target ?? s.yaw;
  if (Math.abs(wrapAngle(want - facing)) <= NPC_TURN.headReach) {
    if (s.target !== null && !s.engaged) {
      // Kesken paluuta kotisuuntaan: jäädään puhujaan päin siihen asti, mihin on jo käännytty.
      s.engaged = true;
      if (Math.abs(wrapAngle(want - s.yaw)) > NPC_TURN.headReach) startTurn(s, want);
      else { s.target = null; s.speed = 0; }
    }
    return false;
  }
  s.engaged = true;
  startTurn(s, want);
  return true;
}

/**
 * Kääntyy suuntaan `yaw` pikkuaskelin myös pienellä kulmalla ja tekee siitä uuden kotisuunnan
 * (kävelevä kyläläinen asettuu asemalleen). Ei muuta puhuttelun tilaa.
 */
export function faceYaw(s: TurnState, yaw: number) {
  s.home = yaw;
  if (Math.abs(wrapAngle(yaw - s.yaw)) > 0.02) startTurn(s, yaw);
}

/** Merkitsee hahmon puhutelluksi ilman käännöstä; paluu alkaa, kun pelaaja on lähtenyt. */
export function engageTurn(s: TurnState) {
  s.engaged = true;
  s.away = 0;
}

/**
 * Etenee yhden ruudun. `focusDistance` = pelaajan etäisyys (m) tai null, kun pelaajaa ei ole;
 * `mayRelease` = saako hahmo nyt palata kotisuuntaansa (vain levossa, ei laulaessa).
 */
export function updateTurn(s: TurnState, dt: number, focusDistance: number | null, mayRelease = true) {
  if (s.engaged && s.target === null) {
    const far = focusDistance === null || focusDistance > NPC_TURN.releaseDistance;
    s.away = far && mayRelease ? s.away + dt : 0;
    if (s.away >= NPC_TURN.releaseDelay) {
      s.engaged = false;
      s.away = 0;
      if (Math.abs(wrapAngle(s.home - s.yaw)) > 0.01) startTurn(s, s.home);
    }
  }
  if (s.target === null) return;

  const diff = wrapAngle(s.target - s.yaw);
  const dir = Math.sign(diff) || 1;
  // Jarrutusmatka rajoittaa nopeutta, joten hahmo pysähtyy tavoitteeseen ylittämättä sitä.
  const want = dir * Math.min(NPC_TURN.rate, Math.sqrt(2 * NPC_TURN.accel * Math.abs(diff)));
  const dv = NPC_TURN.accel * dt;
  s.speed += clamp(want - s.speed, -dv, dv);
  let move = s.speed * dt;
  if (Math.abs(diff) < 0.004 || Math.sign(move) === dir && Math.abs(move) >= Math.abs(diff)) {
    move = diff;
    s.target = null;
    s.speed = 0;
  }
  s.yaw = wrapAngle(s.yaw + move);
  s.stepped += Math.abs(move);
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Pikkuaskelten jalannosto 0..1 kummallekin jalalle. Askeleet vuorottelevat: jokainen kattaa
 * `stepAngle`n verran käännöstä, ja jalka nousee ja laskeutuu sen aikana. Paikallaan molemmat ovat 0.
 */
export function stepLift(s: TurnState): { L: number; R: number } {
  if (s.target === null) return { L: 0, R: 0 };
  const phase = s.stepped / NPC_TURN.stepAngle;
  const k = Math.floor(phase);
  const lift = Math.sin(Math.PI * (phase - k));
  const leadStep = k % 2 === 0;
  const left = (s.lead === "L") === leadStep;
  return left ? { L: lift, R: 0 } : { L: 0, R: lift };
}
