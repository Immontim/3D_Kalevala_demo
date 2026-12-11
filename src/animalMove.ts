// Nelijalkaisen eläimen kulku reittiä pitkin (koira, possu). Puhdas moduuli: ei Three.js:ää.
// `folk.ts` soittaa leikkeen, jonka `gaitClip` valitsee, nopeudella `speed / leikkeen nopeus`, joten
// tassut eivät liu'u (leikkeet ovat paikallaan tehtyjä silmukoita, BLENDER_HANDOFF).
//
// Toisin kuin kyläläinen eläin ei kävele sivuttain: suuri kulmaero käännetään ensin paikallaan,
// ja mutkassa vauhti hidastuu kulmaeron mukaan.

import { wrapAngle, yawToward } from "./npcTurn";
import { pathLength, type Point } from "./navGrid";

export interface AnimalGait {
  /** Kävely- ja ravileikkeen maanopeus (m/s); ilman ravia eläin vain kävelee. */
  walk: number;
  trot?: number;
  /** Kääntymisnopeus liikkeessä ja paikallaan (rad/s). */
  turnRate: number;
  spinRate: number;
  /** Kiihdytys (m/s²); jarrutus on kaksinkertainen. */
  accel: number;
  /** Kulmaero (rad), jota suurempi käännetään ensin paikallaan. */
  spinFrom: number;
  /** Kävelyleikkeen toistonopeus paikallaan käännyttäessä. */
  spinClip: number;
}

/** Koira (`koira.glb`): kävely 0,72 m/s, ravi 1,78 m/s. */
export const DOG_GAIT: AnimalGait = { walk: 0.72, trot: 1.78, turnRate: 4.5, spinRate: 3.2, accel: 3.2, spinFrom: 1.1, spinClip: 0.75 };
/** Possu (`possu.glb`): vanha `kavely` vastaa noin 0,2 m/s. */
export const PIG_GAIT: AnimalGait = { walk: 0.2, turnRate: 1.1, spinRate: 0.9, accel: 0.5, spinFrom: 1.4, spinClip: 0.9 };

export interface AnimalMove extends Point {
  yaw: number;
  speed: number;
  /** Jäljellä olevat reittipisteet; viimeinen on määränpää. */
  path: Point[];
  /** Tavoitenopeus (m/s). */
  want: number;
  /** Kääntyykö eläin juuri nyt paikallaan (askeltaa kävelyleikkeellä). */
  spinning: boolean;
}

export function newMove(x: number, z: number, yaw: number): AnimalMove {
  return { x, z, yaw, speed: 0, path: [], want: 0, spinning: false };
}

/**
 * Etenee yhden ruudun. `blocked` = joku on edessä: eläin jarruttaa ja odottaa. Palauttaa "arrived"
 * sillä ruudulla, jolla määränpää saavutetaan.
 */
export function stepAnimal(m: AnimalMove, dt: number, gait: AnimalGait, blocked = false): "idle" | "moving" | "arrived" {
  m.spinning = false;
  if (!m.path.length) {
    m.speed = Math.max(0, m.speed - gait.accel * 2 * dt);
    return "idle";
  }
  // Välipisteen voi ohittaa vähän ennen: eläin kaartaa mutkan eikä pysähdy kulmaan.
  while (m.path.length > 1 && Math.hypot(m.path[0].x - m.x, m.path[0].z - m.z) < 0.3) m.path.shift();
  const target = m.path[0];
  const err = wrapAngle(yawToward(m.x, m.z, target.x, target.z) - m.yaw);
  const spin = Math.abs(err) > gait.spinFrom && m.speed < 0.25;
  const rate = spin || m.speed < 0.2 ? gait.spinRate : gait.turnRate;
  m.yaw = wrapAngle(m.yaw + Math.sign(err) * Math.min(Math.abs(err), rate * dt));
  const align = Math.max(0, Math.cos(Math.min(Math.PI / 2, Math.abs(err))));
  let want = spin ? 0 : m.want * (0.2 + 0.8 * align * align);
  want = Math.min(want, Math.sqrt(2 * gait.accel * pathLength(m, m.path)) + 0.04);
  if (blocked) want = 0;
  const dv = gait.accel * dt;
  m.speed += Math.min(dv, Math.max(-dv * 2, want - m.speed));
  m.speed = Math.max(0, m.speed);
  m.spinning = spin && m.speed < 0.05 && Math.abs(err) > 0.05;
  let step = m.speed * dt;
  while (step > 0 && m.path.length) {
    const p = m.path[0];
    const d = Math.hypot(p.x - m.x, p.z - m.z);
    if (d <= step) {
      m.x = p.x; m.z = p.z;
      step -= d;
      m.path.shift();
    } else {
      m.x += (p.x - m.x) / d * step;
      m.z += (p.z - m.z) / d * step;
      step = 0;
    }
  }
  if (!m.path.length) { m.speed = 0; return "arrived"; }
  return "moving";
}

/** Kääntyy paikallaan kohti suuntaa `yaw`. Palauttaa true, kun suunta on saavutettu. */
export function turnInPlace(m: AnimalMove, yaw: number, dt: number, gait: AnimalGait): boolean {
  const err = wrapAngle(yaw - m.yaw);
  m.spinning = Math.abs(err) > 0.05;
  m.yaw = wrapAngle(m.yaw + Math.sign(err) * Math.min(Math.abs(err), gait.spinRate * dt));
  return !m.spinning;
}

/** Liikkeen leike ja sen toistonopeus. Ravin ja kävelyn raja on hystereesillä, jotta leike ei välky. */
export function gaitClip(m: AnimalMove, gait: AnimalGait, current: string): { clip: "kavely" | "ravi"; timeScale: number } | null {
  if (m.spinning) return { clip: "kavely", timeScale: gait.spinClip };
  if (m.speed < 0.02) return null;
  const trot = gait.trot && m.speed > (current === "ravi" ? 0.85 * gait.walk + 0.3 : gait.walk + 0.35);
  if (trot) return { clip: "ravi", timeScale: Math.max(0.55, m.speed / gait.trot!) };
  return { clip: "kavely", timeScale: Math.max(0.35, m.speed / gait.walk) };
}
