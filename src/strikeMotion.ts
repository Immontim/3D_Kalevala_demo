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
  /** Jalkojen kotipaikat vartalosta (m, jalan pituus 0,84 m): nostossa takajalka kokoaa ponnistukseen. */
  feet: { windup: { front: number; rear: number }; hit: { front: number; rear: number } };
  ease: Record<StrikeStage, Record<StrikeGroup, Window>>;
  /** Palautus: käden matka välipisteeseen ja siitä valmiusasentoon. */
  toBack: Window; toGuard: Window;
}

/** Pisto (viite: "sword slash and sword stab" 2026-12-24, ruudut 92–105 ja 117–129). Etujalka on pelissä oikea. */
export const THRUST_TRACK: StrikeTrack = {
  windup: {
    yaw: -0.95, pitch: 0.02, hips: 0, crouch: 0.2, shift: -0.03, heel: 0.05,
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
  feet: { windup: { front: 0.34, rear: -0.14 }, hit: { front: 0.42, rear: -0.34 } },
  ease: {
    windup: { legs: [0, 0.8], torso: [0, 0.8], hand: [0, 0.85], blade: [0, 0.7], free: [0, 0.85] },
    release: { legs: [0, 0.75], torso: [0.05, 0.9], hand: [0.12, 1], blade: [0, 0.7], free: [0.1, 1.1] },
    recovery: { legs: [0.1, 0.9], torso: [0.1, 0.9], hand: [0, 0.95], blade: [0, 0.95], free: [0.1, 0.95] },
  },
  toBack: [0, 0.5], toGuard: [0.2, 0.95],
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

/** Yhden hahmon iskun kello. `entered` = vaihe alkoi tässä ruudussa: lähtöasento otetaan talteen. */
export class StrikeClock {
  track: StrikeTrack | null = null;
  stage: StrikeStage = "windup";
  u = 0;
  entered = false;
  private time = 0;

  set(track: StrikeTrack | null, stage: StrikeStage = "windup", time = 0, timing?: AttackTiming, strikePoint = 1, extraRecovery = 0) {
    if (!track || !timing) { this.track = null; this.entered = false; return; }
    const fresh = this.track !== track || this.stage !== stage || time < this.time;
    const u = strikeProgress(stage, time, timing, strikePoint, extraRecovery);
    this.entered ||= fresh;
    // Viritys voi pidentää nostoa kesken kaiken: asento ei silti palaa taaksepäin.
    this.u = fresh ? u : Math.max(this.u, u);
    this.track = track; this.stage = stage; this.time = time;
  }
  ease(group: StrikeGroup) { return this.track ? windowEase(this.u, this.track.ease[this.stage][group]) : 0; }
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
