// Possun käytös aitauksessa (omistajan toive 2026-12-11: ei enää jatkuvaa kehää). Puhdas moduuli.
// Possu tonkii maata, seisoo hetken ja kävelee välillä lyhyen matkan toiseen kohtaan. Aitaus annetaan
// `world.ts`:stä tarkistuksina: missä possun keskikohta saa olla ja mihin kärsä saa ulottua.

import { PIG_GAIT, gaitClip, newMove, stepAnimal, type AnimalMove } from "./animalMove";
import { yawToward } from "./npcTurn";
import type { Point } from "./navGrid";

export type PigClip = "seisoo" | "tonkii" | "kavely";

export interface PigPen {
  /** Keskikohta, jonka ympäriltä uusi paikka arvotaan, ja arvontasäde. */
  center: Point;
  r: number;
  /** Saako possun keskikohta olla pisteessä. */
  inside(x: number, z: number): boolean;
  /** Saako kärsä olla pisteessä (aitauksen sisällä, ei kaukalossa). */
  snoutOk(x: number, z: number): boolean;
}

export const PIG = {
  /** Kärsän etäisyys keskikohdasta (m). */
  snout: 0.3,
  root: [8, 20] as const,
  stand: [4, 10] as const,
  step: [0.5, 1.6] as const,
} as const;

const between = (rng: () => number, [a, b]: readonly [number, number]) => a + (b - a) * rng();

export class PigBrain {
  readonly m: AnimalMove;
  clip: PigClip = "tonkii";
  timeScale = 1;
  fade = 0.6;
  private doing: "root" | "stand" | "walk" = "root";
  private left: number;

  constructor(x: number, z: number, yaw: number, private readonly pen: PigPen, private readonly rng: () => number = Math.random) {
    this.m = newMove(x, z, yaw);
    this.left = rng() * PIG.root[1];
  }

  get state() { return this.doing; }

  update(dt: number) {
    if (this.doing === "walk") {
      this.m.want = PIG_GAIT.walk;
      if (stepAnimal(this.m, dt, PIG_GAIT) === "arrived" || !this.m.path.length) this.settle(this.rng() < 0.75 ? "root" : "stand");
    } else {
      stepAnimal(this.m, dt, PIG_GAIT);
      this.left -= dt;
      if (this.left <= 0) {
        const walkChance = this.doing === "root" ? 0.6 : 0.3;
        if (this.rng() >= walkChance || !this.walk()) this.settle(this.doing === "root" ? "stand" : "root");
      }
    }
    const g = gaitClip(this.m, PIG_GAIT, this.clip);
    if (g) { this.clip = "kavely"; this.timeScale = g.timeScale; this.fade = 0.4; }
    else { this.clip = this.doing === "root" ? "tonkii" : "seisoo"; this.timeScale = 1; this.fade = 0.6; }
  }

  private settle(what: "root" | "stand") {
    this.doing = what;
    this.m.path = [];
    this.left = between(this.rng, what === "root" ? PIG.root : PIG.stand);
  }

  /** Arpoo uuden kohdan lähistöltä: suora matka pysyy aitauksessa ja kärsä ylettyy perillä maahan. */
  private walk(): boolean {
    const { center, r } = this.pen;
    for (let i = 0; i < 24; i++) {
      const a = this.rng() * Math.PI * 2, d = Math.sqrt(this.rng()) * r;
      const to = { x: center.x + Math.sin(a) * d, z: center.z + Math.cos(a) * d };
      const len = Math.hypot(to.x - this.m.x, to.z - this.m.z);
      if (len < PIG.step[0] || len > PIG.step[1] || !this.clear(this.m, to)) continue;
      const yaw = yawToward(this.m.x, this.m.z, to.x, to.z);
      if (!this.pen.snoutOk(to.x + Math.sin(yaw) * PIG.snout, to.z + Math.cos(yaw) * PIG.snout)) continue;
      this.m.path = [to];
      this.doing = "walk";
      return true;
    }
    return false;
  }

  private clear(a: Point, b: Point): boolean {
    for (let k = 1; k <= 8; k++) {
      const t = k / 8;
      if (!this.pen.inside(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
    }
    return true;
  }
}
