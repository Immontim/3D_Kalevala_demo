// Koiran käytös rauhallisissa kohtauksissa (omistajan toive 2026-12-11). Puhdas moduuli: ei Three.js:ää.
// `folk.ts` antaa aistit (pelaaja, emäntä, kävelevä väki, silittämään tuleva lapsi) ja soittaa leikkeen,
// jonka tämä valitsee; `world.ts` antaa reitinhaun ja kohtauskohtaisen tyylin.
//
// - companion (piha): seuraa emäntää. Kun emäntä lähtee, koira lähtee perään (ravaa, jos jää jälkeen),
//   ja kun emäntä pysähtyy, koira asettuu hänen lähelleen seisomaan tai istumaan.
// - runner (sepän piha): juoksentelee pihan vapaissa kohdissa muutaman pyrähdyksen ja istahtaa välillä.
// - loafer (ranta, markkinat): makoilee paikallaan pitkään ja kävelee välillä toiseen paikkaan.
// - Joka käynnillä arvotaan (50 %), juokseeko koira saapuvaa pelaajaa vastaan: se ravaa luo, istuu
//   viereen, antaa tassua ja palaa sitten omiin puuhiinsa.
// - Kävelevän kyläläisen ja pelaajan tieltä koira väistää; silittämään tuleva lapsi saa sen pysähtymään.

import { DOG_GAIT, gaitClip, newMove, stepAnimal, turnInPlace, type AnimalMove } from "./animalMove";
import { wrapAngle, yawToward } from "./npcTurn";
import type { Point } from "./navGrid";

export type DogPose = "seisoo" | "istuu" | "tassu";
export type DogClip = DogPose | "kavely" | "ravi";
export type DogStyle = "companion" | "runner" | "loafer";

export interface DogPlace {
  /** Reitti koiralle (viimeinen piste on määränpää), tai null. */
  path(from: Point, to: Point): Point[] | null;
  /** Mahtuuko koira seisomaan pisteessä. */
  free(x: number, z: number): boolean;
}

export interface Walker extends Point { yaw: number; moving: boolean }

export interface DogSenses {
  player: Point | null;
  /** Kenen seurassa koira kulkee (emäntä), tai null. */
  leader: Walker | null;
  /** Kävelevä väki, jonka tieltä koira väistää (ei silittämään tulevaa lasta). */
  walkers: readonly Walker[];
  /** Silittämään tuleva lapsi, tai null. */
  petter: (Point & { petting: boolean }) | null;
}

export interface DogConfig {
  style: DogStyle;
  /** Paikat, joissa koira viihtyy (portinpieli, nuotio...). */
  spots: readonly Point[];
  /** Juoksijan alue (keskipiste ja säde). */
  roam?: Point & { r: number };
  /** Juokseeko koira tällä käynnillä saapuvaa pelaajaa vastaan. */
  greet: boolean;
}

export const DOG = {
  /** Kun pelaaja on liikkunut näin paljon aloituspaikaltaan, hän on "saapunut" (alkuvalikko ei laukaise). */
  arrivedAfter: 1.0,
  greetRange: 16,
  greetDelay: [0.3, 1.1] as const,
  /** Vastaan juostessa ravi on tavallista reippaampaa (m/s). */
  greetSpeed: 2.2,
  /** Istumapaikan etäisyys pelaajasta (m). */
  greetStop: 1.2,
  greetGiveUp: 14,
  /** Istuu ensin, antaa sitten tassua (leike 6,5 s) ja istuu vielä hetken. */
  greetPawAfter: 1.4, greetAfterPaw: [1.5, 3] as const,
  /** Emännän seuraaminen: lähtöetäisyys liikkuvasta ja seisovasta, asettumisväli ja ravin hystereesi. */
  followMoving: 2.6, followStill: 3.4, near: [1.2, 2.1] as const, trotAbove: 3.0, walkBelow: 1.8,
  followDelay: [0.3, 1.4] as const,
  /** Istumasta nousu ennen liikkeelle lähtöä (s). */
  rise: 0.45,
  /** Kävelijän edessä näin lähellä (m) ja sivusuunnassa näin kapealla koira väistää. */
  yieldAhead: 2.4, yieldSide: 0.75, yieldStep: 1.1,
  /** Pelaaja seisoo näin lähellä näin kauan: koira siirtyy. */
  crowdDist: 0.9, crowdTime: 1.4,
  /** Silittämään tuleva lapsi pysäyttää koiran tältä etäisyydeltä (m). */
  petterStops: 3.0,
} as const;

type Task =
  | { k: "rest"; left: number; face: Point | null }
  | { k: "go"; to: Point; run: boolean; why: "spot" | "follow" | "aside" | "near"; repath: number }
  | { k: "greet"; t: number; repath: number; to: Point }
  | { k: "greetSit"; t: number; seated: boolean; pawAt: number; until: number }
  | { k: "wait" }
  | { k: "attend"; left: number; face: Point };

const between = (rng: () => number, [a, b]: readonly [number, number]) => a + (b - a) * rng();
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

export class DogBrain {
  readonly m: AnimalMove;
  pose: DogPose = "seisoo";
  clip: DogClip = "seisoo";
  timeScale = 1;
  /** Häivytys (s) nykyiseen leikkeeseen. */
  fade = 0.5;
  task: Task;
  private t = 0;
  private poseLeft: number;
  private rising = 0;
  private playerStart: Point | null = null;
  private greeted = false;
  private greetOn: boolean;
  private greetIn = -1;
  private followIn = -1;
  private crowd = 0;
  private runsLeft = 0;
  /** Kummalle puolelle emäntää koira asettuu kulkiessa (+1 = oikealle). */
  private readonly side: number;

  constructor(x: number, z: number, yaw: number, readonly cfg: DogConfig, private readonly place: DogPlace,
    private readonly rng: () => number = Math.random) {
    this.m = newMove(x, z, yaw);
    this.greetOn = cfg.greet;
    this.side = rng() < 0.5 ? -1 : 1;
    this.poseLeft = 2 + rng() * 6;
    this.task = { k: "rest", left: 4 + rng() * 10, face: null };
  }

  get x() { return this.m.x; }
  get z() { return this.m.z; }
  get yaw() { return this.m.yaw; }
  get moving() { return this.m.path.length > 0 || this.m.speed > 0.02; }
  /** Onko koira juuri nyt pelaajan luona tervehtimässä (savutestit). */
  get greeting() { return this.task.k === "greet" || this.task.k === "greetSit"; }

  /** Onko koira jo juossut pelaajaa vastaan tällä käynnillä. */
  get hasGreeted() { return this.greeted; }

  /** Savutesteille: koira juoksee vastaan, kun pelaaja seuraavan kerran liikkuu (arvonnasta riippumatta). */
  greetNext() {
    this.greetOn = true;
    this.greeted = false;
    this.greetIn = -1;
    this.playerStart = null;
  }

  /** Pelaaja puhutteli koiraa: se istahtaa ja katsoo puhujaa hetken. */
  attend(x: number, z: number) {
    if (this.task.k === "wait" || this.task.k === "greet") return;
    this.halt();
    this.task = { k: "attend", left: 6, face: { x, z } };
  }

  update(dt: number, s: DogSenses) {
    this.t += dt;
    this.watchArrival(s);
    if (this.rising > 0) this.rising -= dt;

    // Silittämään tuleva lapsi pysäyttää koiran, paitsi kun se on juoksemassa pelaajaa vastaan.
    const petterNear = s.petter && (s.petter.petting || dist(s.petter, this.m) < DOG.petterStops);
    if (petterNear && this.task.k !== "greet" && this.task.k !== "wait") {
      this.halt();
      this.task = { k: "wait" };
    }
    if (this.task.k === "wait" && !petterNear) this.rest(this.cfg.style === "runner" ? 1 + this.rng() * 2 : 3 + this.rng() * 5, null);

    this.considerGreeting(dt, s);
    this.considerYield(dt, s);
    this.considerFollow(dt, s);

    const task = this.task;
    switch (task.k) {
      case "rest": {
        task.left -= dt;
        this.restPose(dt, task.face);
        if (task.left <= 0) this.next(s);
        break;
      }
      case "wait":
        this.setPose("seisoo");
        break;
      case "attend":
        task.left -= dt;
        if (this.face(task.face, dt)) this.setPose("istuu");
        if (task.left <= 0) this.rest(2 + this.rng() * 3, null);
        break;
      case "greetSit": {
        if (!task.seated) {
          // Ensin käännytään pelaajaan päin seisten, sitten istutaan.
          if (!s.player || this.face(s.player, dt)) task.seated = true;
          break;
        }
        task.t += dt;
        if (s.player && dist(s.player, this.m) > 4.5) task.until = Math.min(task.until, task.t + 1);
        this.setPose(task.t >= task.pawAt && task.t < task.pawAt + 6.45 ? "tassu" : "istuu");
        if (task.t >= task.until) this.rest(1 + this.rng() * 2, null);
        break;
      }
      case "greet": {
        task.t += dt;
        task.repath -= dt;
        if (!s.player || task.t > DOG.greetGiveUp) { this.rest(2, null); break; }
        const near = dist(s.player, this.m);
        if (near < DOG.greetStop + 0.25 || (!this.m.path.length && this.m.speed < 0.05 && near < 2.4)) {
          this.halt();
          this.task = { k: "greetSit", t: 0, seated: false, pawAt: DOG.greetPawAfter, until: DOG.greetPawAfter + 6.45 + between(this.rng, DOG.greetAfterPaw) };
          break;
        }
        if (task.repath <= 0) {
          task.repath = 0.35;
          const to = this.besidePlayer(s.player);
          if (dist(to, task.to) > 0.3 || !this.m.path.length) {
            if (this.route(to)) task.to = to;
            else if (!this.m.path.length) { this.rest(2, null); break; }
          }
        }
        this.m.want = DOG.greetSpeed;
        break;
      }
      case "go": {
        task.repath -= dt;
        const still = !this.m.path.length && this.m.speed < 0.02 && this.rising <= 0;
        if (task.why === "follow" && s.leader) {
          const d = dist(s.leader, this.m);
          task.run = task.run ? d > DOG.walkBelow : d > DOG.trotAbove;
          // Kävelevän emännän perässä paikka päivittyy; seisovan luona pidetään kerran valittu paikka.
          const off = dist(task.to, s.leader);
          if ((task.repath <= 0 || still) && (s.leader.moving || off > DOG.near[1] + 0.4 || off < DOG.near[0] - 0.3)) {
            task.repath = 0.5;
            const to = this.followSpot(s.leader);
            if (to && (dist(to, task.to) > 0.6 || still) && dist(to, this.m) > 0.4 && this.route(to)) task.to = to;
          }
          if (still && !this.m.path.length && !s.leader.moving) this.rest(6 + this.rng() * 12, s.leader);
          else if (still && !this.m.path.length) break;
        } else if (still) {
          this.finishGo(task.why, s);
          break;
        }
        this.m.want = task.run ? DOG_GAIT.trot! : DOG_GAIT.walk;
        break;
      }
    }

    const ahead = this.playerAhead(s);
    if (this.rising <= 0) stepAnimal(this.m, dt, DOG_GAIT, ahead);
    this.output();
  }

  // ---------- päätökset ----------

  private watchArrival(s: DogSenses) {
    if (!s.player) return;
    this.playerStart ??= { x: s.player.x, z: s.player.z };
  }

  private considerGreeting(dt: number, s: DogSenses) {
    if (!this.greetOn || this.greeted || !s.player || !this.playerStart) return;
    if (this.task.k === "wait" || this.task.k === "attend") return;
    if (dist(s.player, this.playerStart) < DOG.arrivedAfter || dist(s.player, this.m) > DOG.greetRange) return;
    if (this.greetIn < 0) { this.greetIn = between(this.rng, DOG.greetDelay); return; }
    this.greetIn -= dt;
    if (this.greetIn > 0) return;
    this.greeted = true;
    if (dist(s.player, this.m) < DOG.greetStop + 0.4) {
      this.halt();
      this.task = { k: "greetSit", t: 0, seated: false, pawAt: DOG.greetPawAfter, until: DOG.greetPawAfter + 6.45 + between(this.rng, DOG.greetAfterPaw) };
      return;
    }
    const to = this.besidePlayer(s.player);
    if (!this.route(to)) return;
    this.task = { k: "greet", t: 0, repath: 0.35, to };
  }

  private considerYield(dt: number, s: DogSenses) {
    const k = this.task.k;
    if (k !== "rest" && k !== "greetSit" && k !== "attend") return;
    for (const w of s.walkers) {
      if (!w.moving) continue;
      const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw);
      const dx = this.m.x - w.x, dz = this.m.z - w.z;
      const along = dx * fx + dz * fz, lateral = dx * fz - dz * fx;
      if (along <= 0 || along > DOG.yieldAhead || Math.abs(lateral) > DOG.yieldSide) continue;
      // Sivuun kulkusuunnasta poispäin; jos koira on keskellä, puoli arvotaan.
      const sign = Math.abs(lateral) > 0.1 ? Math.sign(lateral) : this.rng() < 0.5 ? -1 : 1;
      if (this.stepAside(fz * sign, -fx * sign, along < 1.4)) return;
    }
    // Pelaaja seisoo koiran päällä: koira siirtyy hänestä poispäin.
    const close = s.player && dist(s.player, this.m) < (k === "greetSit" ? 0.75 : DOG.crowdDist);
    this.crowd = close ? this.crowd + dt : 0;
    if (close && this.crowd > DOG.crowdTime) {
      const d = Math.max(0.05, dist(s.player!, this.m));
      this.crowd = 0;
      this.stepAside((this.m.x - s.player!.x) / d, (this.m.z - s.player!.z) / d, false);
    }
  }

  private considerFollow(dt: number, s: DogSenses) {
    if (this.cfg.style !== "companion" || !s.leader || this.task.k !== "rest") { this.followIn = -1; return; }
    const d = dist(s.leader, this.m);
    if (d < (s.leader.moving ? DOG.followMoving : DOG.followStill)) { this.followIn = -1; return; }
    if (this.followIn < 0) { this.followIn = between(this.rng, DOG.followDelay); return; }
    this.followIn -= dt;
    if (this.followIn > 0) return;
    this.followIn = -1;
    const to = this.followSpot(s.leader);
    if (to && this.route(to)) this.task = { k: "go", to, run: d > DOG.trotAbove, why: "follow", repath: 0.5 };
  }

  /** Lepo päättyi: mitä seuraavaksi. */
  private next(s: DogSenses) {
    const style = this.cfg.style === "companion" && !s.leader ? "loafer" : this.cfg.style;
    if (style === "companion") {
      // Useimmiten koira vain vaihtaa asentoa emännän luona, välillä siirtyy vähän.
      if (this.rng() < 0.3 && s.leader) {
        const to = this.followSpot(s.leader);
        if (to && this.route(to)) { this.task = { k: "go", to, run: false, why: "near", repath: 9 }; return; }
      }
      this.rest(8 + this.rng() * 14, s.leader);
      return;
    }
    if (style === "runner") {
      if (this.runsLeft <= 0) {
        this.runsLeft = 3 + Math.floor(this.rng() * 4);
        const left = 5 + this.rng() * 8;
        this.rest(left, null);
        this.setPose("istuu");
        this.poseLeft = left;
        return;
      }
      this.runsLeft--;
      const to = this.roamSpot();
      if (to && this.route(to)) { this.task = { k: "go", to, run: true, why: "spot", repath: 9 }; return; }
      this.rest(2, null);
      return;
    }
    // Loikoilija: toiseen tuttuun paikkaan kävellen.
    const options = this.cfg.spots.filter((p) => dist(p, this.m) > 1.5);
    const to = options[Math.floor(this.rng() * options.length)];
    if (to && this.route(to)) { this.task = { k: "go", to, run: false, why: "spot", repath: 9 }; return; }
    this.rest(15 + this.rng() * 20, null);
  }

  /** Perillä: juoksija pysähtyy hetkeksi, loikoilija pitkäksi aikaa, muut asettuvat emännän luo. */
  private finishGo(why: "spot" | "follow" | "aside" | "near", s: DogSenses) {
    const style = this.cfg.style;
    const face = why === "near" ? s.leader : null;
    if (style === "runner" && why !== "near") this.rest(0.8 + this.rng() * 2.5, null);
    else if (style === "loafer" && why === "spot") this.rest(15 + this.rng() * 25, null);
    else this.rest(6 + this.rng() * 12, face);
  }

  // ---------- paikat ----------

  /** Paikka pelaajan vieressä koiran tulosuunnan puolella, hieman sivussa. */
  private besidePlayer(p: Point): Point {
    const base = yawToward(p.x, p.z, this.m.x, this.m.z);
    for (const off of [0.45 * this.side, -0.45 * this.side, 0, 0.9 * this.side, -0.9 * this.side]) {
      const a = base + off;
      const q = { x: p.x + Math.sin(a) * DOG.greetStop, z: p.z + Math.cos(a) * DOG.greetStop };
      if (this.place.free(q.x, q.z)) return q;
    }
    return { x: p.x + Math.sin(base) * DOG.greetStop, z: p.z + Math.cos(base) * DOG.greetStop };
  }

  /** Paikka emännän lähellä: kävellessä vähän takana sivussa, seistessä hänen ympärillään koiran puolella. */
  private followSpot(l: Walker): Point | null {
    if (l.moving) {
      const fx = Math.sin(l.yaw), fz = Math.cos(l.yaw);
      for (const side of [this.side, -this.side, 0]) {
        const q = { x: l.x - fx * 1.3 + fz * 0.6 * side, z: l.z - fz * 1.3 - fx * 0.6 * side };
        if (this.place.free(q.x, q.z)) return q;
      }
      return null;
    }
    const base = yawToward(l.x, l.z, this.m.x, this.m.z);
    for (let i = 0; i < 10; i++) {
      const a = base + (this.rng() - 0.5) * (i < 5 ? 1.4 : Math.PI * 2);
      const r = between(this.rng, DOG.near);
      const q = { x: l.x + Math.sin(a) * r, z: l.z + Math.cos(a) * r };
      if (this.place.free(q.x, q.z)) return q;
    }
    return null;
  }

  private roamSpot(): Point | null {
    const area = this.cfg.roam;
    for (let i = 0; i < 16 && area; i++) {
      const a = this.rng() * Math.PI * 2, r = Math.sqrt(this.rng()) * area.r;
      const q = { x: area.x + Math.sin(a) * r, z: area.z + Math.cos(a) * r };
      const d = dist(q, this.m);
      if (d > 3 && d < 9 && this.place.free(q.x, q.z)) return q;
    }
    const spots = this.cfg.spots.filter((p) => dist(p, this.m) > 2);
    return spots[Math.floor(this.rng() * spots.length)] ?? null;
  }

  private stepAside(dx: number, dz: number, run: boolean): boolean {
    for (const k of [1, -1]) {
      for (const len of [DOG.yieldStep, DOG.yieldStep * 1.5]) {
        const q = { x: this.m.x + dx * k * len, z: this.m.z + dz * k * len };
        if (!this.place.free(q.x, q.z) || !this.route(q)) continue;
        this.task = { k: "go", to: q, run, why: "aside", repath: 9 };
        return true;
      }
    }
    return false;
  }

  // ---------- liike ja asento ----------

  private route(to: Point): boolean {
    if (dist(to, this.m) < 0.1) return false;
    const path = this.place.path({ x: this.m.x, z: this.m.z }, to);
    if (!path) return false;
    this.m.path = path;
    // Istuva koira nousee ensin seisomaan.
    if (this.pose !== "seisoo") { this.setPose("seisoo"); this.rising = DOG.rise; }
    return true;
  }

  private halt() {
    this.m.path = [];
  }

  private rest(left: number, face: Point | null) {
    this.halt();
    this.task = { k: "rest", left, face: face ? { x: face.x, z: face.z } : null };
    this.poseLeft = Math.min(this.poseLeft, 3 + this.rng() * 5);
  }

  /** Kääntyy pisteeseen päin, jos kulma on iso; palauttaa true, kun suunta on kohdallaan. */
  private face(p: Point, dt: number): boolean {
    if (this.moving) return false;
    const want = yawToward(this.m.x, this.m.z, p.x, p.z);
    if (Math.abs(wrapAngle(want - this.m.yaw)) < 0.45) return true;
    if (this.pose !== "seisoo") { this.setPose("seisoo"); this.rising = DOG.rise; return false; }
    if (this.rising > 0) return false;
    return turnInPlace(this.m, want, dt, DOG_GAIT);
  }

  /** Levossa asento vaihtuu: seisoo, istuu, joskus tassu. Juoksija seisoo enimmäkseen. */
  private restPose(dt: number, face: Point | null) {
    if (face && !this.face(face, dt)) return;
    this.poseLeft -= dt;
    if (this.poseLeft > 0) return;
    const r = this.rng();
    if (this.pose === "tassu") { this.setPose("istuu"); this.poseLeft = 4 + r * 8; return; }
    if (this.pose === "istuu") {
      if (r < 0.25) { this.setPose("tassu"); this.poseLeft = 6.45; return; }
      this.setPose("seisoo");
      this.poseLeft = 4 + r * 6;
      return;
    }
    this.setPose("istuu");
    this.poseLeft = this.cfg.style === "runner" ? 5 + r * 6 : 9 + r * 12;
  }

  private setPose(pose: DogPose) {
    this.pose = pose;
  }

  /** Pelaaja suoraan edessä kulkusuunnassa: koira odottaa. */
  private playerAhead(s: DogSenses): boolean {
    if (!s.player || !this.m.path.length || this.task.k === "greet") return false;
    const fx = Math.sin(this.m.yaw), fz = Math.cos(this.m.yaw);
    const dx = s.player.x - this.m.x, dz = s.player.z - this.m.z;
    const along = dx * fx + dz * fz;
    return along > 0 && along < 0.95 && Math.abs(dx * fz - dz * fx) < 0.5;
  }

  private output() {
    const g = gaitClip(this.m, DOG_GAIT, this.clip);
    if (g && this.rising <= 0) {
      this.clip = g.clip;
      this.timeScale = g.timeScale;
      this.fade = 0.25;
      return;
    }
    this.fade = this.clip === "kavely" || this.clip === "ravi" ? 0.3 : 0.55;
    this.clip = this.pose;
    this.timeScale = 1;
  }
}
