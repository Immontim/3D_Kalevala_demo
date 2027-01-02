// Iskun rata vaiheittain: nosto → osuma → saatto → palautus. Vaihe tulee pelin iskukellosta, joten kevyt, raskas ja
// vihollisen hitaampi isku kulkevat samaa rataa. Nivelryhmät lähtevät porrastetusti: jalat ja lantio, vartalo,
// käsi, terä. Jokainen vaihe alkaa siitä asennosta, joka hahmolla on, joten mikään vaihto ei napsahda.
// Puhdas moduuli, ei pelitilaa. Koordinaatit: +z eteen, +y ylös, oikea käsi -x; kulmat radiaaneina.
import type { AttackTiming } from "./combat";

export type StrikeGroup = "legs" | "torso" | "hand" | "blade" | "free";
export type StrikeStage = "windup" | "release" | "recovery";
type Window = readonly [from: number, to: number];

/** Yksi avainasento. Käsi ja kyynärpään suunta oikeasta olkapäästä hahmon koordinaatistossa. */
export interface StrikeKey {
  /** Hartioiden kierto (+ = miekkakäden hartia eteen), kumarrus, lantion kierto ja polvien jousto. */
  yaw: number; pitch: number; hips: number; crouch: number;
  /** Lantion siirto eteen (m, jalan pituus 0,84 m) ja takajalan kantapään nousu. */
  shift: number; heel: number;
  /** Ranne: paikka käsivarren pituuksina, terän suunta (yaw + = vasemmalle) ja kyynärpään napa. */
  wrist: readonly [number, number, number];
  blade: { yaw: number; pitch: number };
  pole: readonly [number, number, number];
  /** Vapaa vasen käsi ilman kilpeä. */
  free: { lShX: number; lShZ: number; lEl: number };
}

export interface StrikeTrack {
  windup: StrikeKey;
  hit: StrikeKey;
  /** Palautuksen välipiste: terä ja kyynärpää palaavat ennen vartaloa. */
  back: Pick<StrikeKey, "wrist" | "blade" | "pole">;
  /** Käden radan kaari vaiheen puolivälissä (käsivarren pituuksina): nostossa kyljen ohi, iskussa vyötäröltä. */
  bow: { windup: readonly [number, number, number]; release: readonly [number, number, number] };
  /** Kilven kanssa hartiat ja lantio kiertyvät osumassa vain tämän osuuden. */
  shieldTurn: number;
  /** Jalkojen kotipaikat vartalosta (m, jalan pituus 0,84 m). Nostossa sama haara kuin valmiudessa: jalat pysyvät
   *  maassa ja paino siirtyy lantiolla. Osumassa etujalka on niin lähellä valmiuden paikkaa, ettei se astu uudelleen. */
  feet: { windup: { front: number; rear: number }; hit: { front: number; rear: number } };
  ease: Record<StrikeStage, Record<StrikeGroup, Window>>;
  /** Palautus: käden matka välipisteeseen ja siitä valmiusasentoon. */
  toBack: Window; toGuard: Window;
  /** Takajalka ponnistaa paikallaan, kunnes se jää näin kauas vartalosta (osuus jalan pituudesta), ja vetäytyy sitten perään. */
  rearReach: number;
  /** Sivallus: isku pyyhkäisee osuman läpi saattoon asti eikä pysähdy avainasentoon. */
  swing?: StrikeSwing;
}

/** Aikapisteet osumahetken yksiköissä (0 = iskun alku, 1 = osuma): lähtö, osuma-asento ja saaton loppu. */
export type SwingKnots = readonly [start: number, hit: number, end: number];
export interface StrikeSwing {
  /** Saaton loppu. Isku jatkaa siihen palautuksen alkuun asti. */
  through: StrikeKey;
  /** Käsi kulkee kaarta olkapään ympäri; `reach` = käden ojentuminen erikseen, ennen kuin terä tulee eteen. */
  at: Record<StrikeGroup | "reach", SwingKnots>;
}

/** Ranne kaarella olkapään ympäri: suunta (astetta, + = vasemmalle), korkeus (astetta) ja ojennus (0..1). */
const onArc = (side: number, up: number, reach: number): readonly [number, number, number] => {
  const a = side * Math.PI / 180, e = up * Math.PI / 180;
  return [Math.sin(a) * Math.cos(e) * reach, Math.sin(e) * reach, Math.cos(a) * Math.cos(e) * reach];
};
const deg = (yaw: number, pitch: number) => ({ yaw: yaw * Math.PI / 180, pitch: pitch * Math.PI / 180 });

/** Pisto (viite: "sword slash and sword stab" 2026-12-24, ruudut 92–105 ja 117–129). Etujalka on pelissä oikea. */
export const THRUST_TRACK: StrikeTrack = {
  windup: {
    yaw: -0.95, pitch: 0.02, hips: 0, crouch: 0.2, shift: -0.08, heel: 0.05,
    wrist: [-0.28, -0.5, -0.42], blade: { yaw: 0.12, pitch: -0.1 }, pole: [-0.5, 0.1, -1],
    free: { lShX: -0.75, lShZ: 0.85, lEl: -0.45 },
  },
  hit: {
    yaw: 1, pitch: 0.34, hips: 0.65, crouch: 0.2, shift: 0.06, heel: 0.6,
    wrist: [0.13, 0.02, 0.99], blade: { yaw: 0.06, pitch: 0.06 }, pole: [-0.6, -1, 0],
    free: { lShX: 0.3, lShZ: 0.95, lEl: -0.25 },
  },
  back: { wrist: [0.1, -0.5, 0.55], blade: { yaw: 0.02, pitch: 0.42 }, pole: [-0.5, -1, -0.3] },
  bow: { windup: [-0.12, 0, 0], release: [-0.06, -0.24, 0] },
  shieldTurn: 0.65,
  feet: { windup: { front: 0.31, rear: -0.29 }, hit: { front: 0.37, rear: -0.34 } },
  ease: {
    windup: { legs: [0, 0.8], torso: [0, 0.8], hand: [0, 0.85], blade: [0, 0.7], free: [0, 0.85] },
    release: { legs: [0, 0.75], torso: [0.05, 0.9], hand: [0.12, 1], blade: [0, 0.7], free: [0.1, 1.1] },
    recovery: { legs: [0.1, 0.9], torso: [0.1, 0.9], hand: [0, 0.95], blade: [0, 0.95], free: [0.1, 0.95] },
  },
  toBack: [0, 0.5], toGuard: [0.2, 0.95],
  rearReach: 1.3,
};

/**
 * Sivallus oikealta vasemmalle (viite: sama video, vartalo ja jalat ruuduista 16–35 ja 55–66). Videon miekkakäsi on
 * hylätty: käsi kiertää laajan kaaren olkapään ympäri, ja sen ojennus on piston ruudusta 104.
 */
export const SLASH_TRACK: StrikeTrack = {
  windup: {
    yaw: -1.1, pitch: 0.02, hips: 0, crouch: 0.2, shift: -0.08, heel: 0.05,
    wrist: onArc(-108, -14, 0.86), blade: deg(-128, 8), pole: [0, -1, -0.35],
    free: { lShX: -0.75, lShZ: 0.75, lEl: -0.5 },
  },
  hit: {
    yaw: 0.55, pitch: 0.24, hips: 0.55, crouch: 0.2, shift: 0.05, heel: 0.55,
    wrist: onArc(6, -8, 0.99), blade: deg(-8, 0), pole: [0.2, -1, 0],
    free: { lShX: 0.2, lShZ: 0.9, lEl: -0.45 },
  },
  back: { wrist: [0.12, -0.5, 0.6], blade: { yaw: 0.15, pitch: 0.45 }, pole: [-0.3, -1, -0.3] },
  bow: { windup: [-0.2, 0.02, 0], release: [0, 0, 0] },
  shieldTurn: 0.65,
  feet: { windup: { front: 0.31, rear: -0.29 }, hit: { front: 0.37, rear: -0.34 } },
  ease: {
    windup: { legs: [0, 0.8], torso: [0, 0.85], hand: [0, 0.9], blade: [0, 0.9], free: [0, 0.85] },
    release: { legs: [0, 0.75], torso: [0, 0.9], hand: [0, 1], blade: [0, 1], free: [0.1, 1.1] },
    recovery: { legs: [0.15, 0.9], torso: [0.12, 0.9], hand: [0, 0.95], blade: [0, 0.95], free: [0.12, 0.95] },
  },
  toBack: [0.08, 0.65], toGuard: [0.35, 1],
  rearReach: 1.3,
  swing: {
    through: {
      yaw: 0.95, pitch: 0.24, hips: 0.65, crouch: 0.2, shift: 0.05, heel: 0.55,
      wrist: onArc(56, -8, 0.95), blade: deg(80, 6), pole: [0.1, -1, 0],
      free: { lShX: 0.35, lShZ: 0.95, lEl: -0.4 },
    },
    at: { legs: [0, 0.75, 1.5], torso: [0, 0.88, 1.8], hand: [0.02, 0.94, 1.9], reach: [0, 0.75, 2.2], blade: [0.06, 1, 2], free: [0.05, 1, 1.9] },
  },
};

/**
 * Lehtikeihään pisto yläotteesta (viite: "Kalevala 1h spear strike" 2027-01-02, ruudut 17–33 ja 65–78). Etujalka on vasen.
 * `wrist` on tässä otteen paikka ja `blade` kärjen suunta. Verrokin kämmen kääntyy iskussa puoli kierrosta (ruudut 30–32 ja
 * 67–69), mikä on mahdotonta irrottamatta otetta. Siksi ote pysyy samana, kyynärvarsi jää viistoon ja isku on lyhyempi.
 */
export const LEAF_TRACK: StrikeTrack = {
  windup: {
    yaw: -1, pitch: -0.02, hips: -0.65, crouch: 0.18, shift: -0.09, heel: 0.05,
    wrist: [-0.38, 0.54, -0.2], blade: { yaw: 0.14, pitch: -0.1 }, pole: [-1, -0.4, -0.4],
    free: { lShX: -1.15, lShZ: 0.2, lEl: -0.5 },
  },
  hit: {
    yaw: 0.6, pitch: 0.24, hips: 0.3, crouch: 0.1, shift: 0.1, heel: 0.65,
    wrist: [0.14, 0.55, 0.7], blade: { yaw: 0.02, pitch: -0.31 }, pole: [-1, -0.55, 0.1],
    free: { lShX: 0.1, lShZ: 0.6, lEl: -1.1 },
  },
  back: { wrist: [-0.15, 0.55, 0.35], blade: { yaw: 0.08, pitch: -0.16 }, pole: [-1, -0.45, -0.1] },
  bow: { windup: [0, 0.03, 0], release: [0, 0.06, 0] },
  shieldTurn: 0.9,
  feet: { windup: { front: 0.3, rear: -0.3 }, hit: { front: 0.36, rear: -0.34 } },
  ease: {
    windup: { legs: [0, 0.8], torso: [0, 0.85], hand: [0, 0.85], blade: [0, 0.8], free: [0, 0.85] },
    release: { legs: [0, 0.75], torso: [0.02, 0.88], hand: [0.12, 1], blade: [0.1, 1], free: [0.05, 1] },
    recovery: { legs: [0.1, 0.9], torso: [0.08, 0.9], hand: [0, 0.95], blade: [0, 0.95], free: [0.1, 0.95] },
  },
  toBack: [0, 0.55], toGuard: [0.3, 0.98],
  rearReach: 1.3,
};

/** Vaiheen eteneminen: nosto ja palautus 0..1, isku 0..1 osumahetkeen ja yli 1 saatossa. */
export function strikeProgress(stage: StrikeStage, time: number, timing: AttackTiming, strikePoint: number, extraRecovery = 0): number {
  if (stage === "windup") return clamp01(time / Math.max(1e-6, timing.windup));
  const inRelease = Math.max(0, time - timing.windup);
  if (stage === "release") return inRelease / Math.max(1e-6, timing.release * strikePoint);
  return clamp01((inRelease - timing.release) / Math.max(1e-6, timing.recovery + extraRecovery));
}

/** Nivelryhmän osuus vaiheen matkasta: pehmeä lähtö ja pysähdys omassa aikaikkunassaan. */
export function windowEase(u: number, [from, to]: Window): number {
  const t = clamp01((u - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/**
 * Arvo iskussa, joka kulkee osuma-asennon läpi pysähtymättä: a → b osumassa → c saaton lopussa. Vauhti kiihtyy
 * osumaan asti ja jarruttaa vasta sen jälkeen. Jos suunta vaihtuu osumassa, arvo pysähtyy siinä.
 */
export function swingThrough(u: number, [t0, t1, t2]: SwingKnots, a: number, b: number, c: number): number {
  const before = (b - a) / (t1 - t0), after = (c - b) / (t2 - t1);
  const pass = before * after > 0 ? Math.sign(before) * Math.min(Math.abs(before) * 1.6, Math.abs(after) * 3) : 0;
  if (u <= t1) {
    const w = t1 - t0, t = clamp01((u - t0) / w);
    return a + (b - a) * t * t * (3 - 2 * t) + pass * w * t * t * (t - 1);
  }
  const w = t2 - t1, t = clamp01((u - t1) / w);
  return b + (c - b) * t * t * (3 - 2 * t) + pass * w * t * (1 - t) * (1 - t);
}

/** Yhden hahmon iskun kello. `entered` = vaihe alkoi tässä ruudussa: lähtöasento otetaan talteen. */
export class StrikeClock {
  track: StrikeTrack | null = null;
  stage: StrikeStage = "windup";
  u = 0;
  entered = false;
  /** Pyyhkäisy (track.swing) on käynnissä, ja sen kello: jatkuu iskusta palautukseen katkeamatta. */
  swinging = false;
  sweep = 0;
  private time = 0;

  set(track: StrikeTrack | null, stage: StrikeStage = "windup", time = 0, timing?: AttackTiming, strikePoint = 1, extraRecovery = 0) {
    if (!track || !timing) { this.track = null; this.entered = this.swinging = false; return; }
    const fresh = this.track !== track || this.stage !== stage || time < this.time;
    const u = strikeProgress(stage, time, timing, strikePoint, extraRecovery);
    // Pyyhkäisy jatkuu samaa rataa palautuksen alkuun: uutta lähtöasentoa ei oteta.
    const carry = fresh && this.swinging && stage === "recovery" && this.stage === "release" && this.track === track && time >= this.time;
    if (fresh) this.swinging = !!track.swing && (stage === "release" || carry);
    this.entered ||= fresh && !carry;
    this.sweep = this.swinging ? Math.max(0, time - timing.windup) / Math.max(1e-6, timing.release * strikePoint) : 0;
    // Viritys voi pidentää nostoa kesken kaiken: asento ei silti palaa taaksepäin.
    this.u = fresh ? u : Math.max(this.u, u);
    this.track = track; this.stage = stage; this.time = time;
  }
  ease(group: StrikeGroup) { return this.track ? windowEase(this.u, this.track.ease[this.stage][group]) : 0; }
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
