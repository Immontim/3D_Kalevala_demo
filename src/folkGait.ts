// Kyläläisen kävely: reitin seuraaminen ja askelrytmi. Puhdas moduuli (ei Three.js:ää). `folk.ts`
// lukee tästä hahmon paikan, suunnan ja jalkojen vaiheen ja ratkaisee luut niiden mukaan.
//
// Askelkäyrä on sama kuin taistelijoiden kävelyssä (`fighter.ts` GAIT): maassa oleva jalka liikkuu
// vartaloon nähden tasaisesti taaksepäin täsmälleen hahmon nopeudella, joten se ei liu'u maata pitkin.
// Arvot on kopioitu tänne, koska `fighter.ts` lataa malleja jo tuotaessa eikä sovi puhtaaseen moduuliin.

import { wrapAngle, yawToward } from "./npcTurn";
import { pathLength, type Point } from "./navGrid";

export const FOLK_GAIT = {
  /** Kävely- ja juoksunopeus (m/s). Kyläläinen kävelee rauhallisemmin kuin sankari. */
  walkSpeed: 1.1, runSpeed: 2.6,
  /** Kiihdytys ja jarrutus (m/s²). */
  accel: 2.4,
  /** Suunnan kääntönopeus kävellessä (rad/s). */
  turnRate: 4.2,
  /** Askelsyklin pituus (m) = stepBase + stepPerSpeed · nopeus, enintään stepMax (miehen jalalla). */
  stepBase: 0.36, stepPerSpeed: 0.2, stepMax: 0.68,
  /** Maassaolon osuus: kävellessä yli puolet, juostessa alle. */
  duty: 0.6, dutyRun: 0.4,
  /** Jalan nosto heilahduksessa (m) ja nousun huipun siirto heilahduksen alkuun. */
  liftBase: 0.07, liftPerSpeed: 0.03, liftSkew: 0.75,
  /** Nopeus, jolla askellus alkaa ja on täysi (m/s). */
  startSpeed: 0.15, fullSpeed: 0.7,
  /** Käsien heilahdus olalta kävellessä ja juostessa (rad). */
  armSwing: 0.28, armSwingRun: 0.55,
  /** Pelaaja tai toinen kyläläinen edessä alle tämän (m): hahmo pysähtyy odottamaan. */
  blockAhead: 1.1,
} as const;

/** Askelkäyrä: maassa jalka kulkee edestä (+0,5) taakse (−0,5), heilahduksessa takaa eteen. */
export function footCycle(phase: number, duty: number): { along: number; up: number } {
  const ph = ((phase % 1) + 1) % 1;
  if (ph < duty) return { along: 0.5 - ph / duty, up: 0 };
  // Heilahdus: alku- ja loppunopeus vastaavat maassaoloa, jotta jalka ei nykäise (Hermite-käyrä).
  const u = (ph - duty) / (1 - duty), m = Math.max(-1, -(1 - duty) / duty);
  const u2 = u * u, u3 = u2 * u;
  const along = (2 * u3 - 3 * u2 + 1) * -0.5 + (u3 - 2 * u2 + u) * m + (-2 * u3 + 3 * u2) * 0.5 + (u3 - u2) * m;
  return { along, up: Math.sin(Math.PI * Math.pow(u, FOLK_GAIT.liftSkew)) };
}

export interface GaitState {
  /** Askelsyklin vaihe 0..1 (vasen jalka; oikea puoli sykliä myöhemmin). */
  phase: number;
  stepLen: number;
  duty: number;
  /** Askelluksen voimakkuus 0..1 nopeuden mukaan. */
  weight: number;
}

export function newGait(phase = Math.random()): GaitState {
  return { phase, stepLen: FOLK_GAIT.stepBase, duty: FOLK_GAIT.duty, weight: 0 };
}

const smooth = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** `legScale` = jalan pituus suhteessa aikuiseen mieheen (lapsella pienempi, jolloin askel lyhenee). */
export function advanceGait(g: GaitState, speed: number, dt: number, legScale = 1) {
  const G = FOLK_GAIT;
  g.stepLen = Math.min(G.stepMax, G.stepBase + G.stepPerSpeed * speed) * legScale;
  g.duty = G.duty + (G.dutyRun - G.duty) * smooth(speed, G.walkSpeed, G.runSpeed);
  g.weight = smooth(speed, G.startSpeed, G.fullSpeed);
  // Maassaolon aikana vartalo kulkee täsmälleen askelsyklin pituuden: ei liukumista.
  g.phase = (g.phase + dt * g.duty * speed / g.stepLen) % 1;
}

export interface MoveState {
  x: number; z: number; yaw: number;
  speed: number;
  /** Jäljellä olevat reittipisteet; viimeinen on määränpää. */
  path: Point[];
  run: boolean;
  /** Kävelyvauhdin kerroin (vanha tietäjä kulkee verkkaisemmin). */
  pace: number;
  /** Kauanko hahmo on odottanut tiellä olevaa (s). */
  waited: number;
}

export function newMove(x: number, z: number, yaw: number, pace = 1): MoveState {
  return { x, z, yaw, speed: 0, path: [], run: false, pace, waited: 0 };
}

/**
 * Etenee reittiä pitkin yhden ruudun. `blocked` = joku seisoo edessä: hahmo jarruttaa ja odottaa.
 * Palauttaa "arrived" sillä ruudulla, jolla määränpää saavutetaan, muuten "moving" tai "idle".
 */
export function stepMove(s: MoveState, dt: number, blocked = false): "moving" | "arrived" | "idle" {
  const G = FOLK_GAIT;
  if (!s.path.length) {
    s.speed = Math.max(0, s.speed - G.accel * 2 * dt);
    return "idle";
  }
  const target = s.path[0];
  const heading = yawToward(s.x, s.z, target.x, target.z);
  const err = wrapAngle(heading - s.yaw);
  const turn = Math.min(Math.abs(err), G.turnRate * dt) * Math.sign(err);
  s.yaw = wrapAngle(s.yaw + turn);
  // Jyrkässä mutkassa hidastetaan, jotta vartalo ehtii kääntyä eikä hahmo kävele sivuttain.
  const align = Math.max(0, Math.cos(Math.min(Math.PI / 2, Math.abs(err))));
  const remaining = pathLength(s, s.path);
  let want = (s.run ? G.runSpeed : G.walkSpeed) * s.pace * (0.25 + 0.75 * align * align);
  want = Math.min(want, Math.sqrt(2 * G.accel * remaining) + 0.05);
  if (blocked) { want = 0; s.waited += dt; } else s.waited = 0;
  const dv = G.accel * dt;
  s.speed += Math.min(dv, Math.max(-dv * 2, want - s.speed));
  let step = s.speed * dt;
  while (step > 0 && s.path.length) {
    const p = s.path[0];
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    if (d <= step) {
      s.x = p.x; s.z = p.z;
      step -= d;
      s.path.shift();
    } else {
      s.x += (p.x - s.x) / d * step;
      s.z += (p.z - s.z) / d * step;
      step = 0;
    }
  }
  if (!s.path.length) { s.speed = 0; return "arrived"; }
  return "moving";
}
