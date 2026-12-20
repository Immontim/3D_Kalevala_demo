// Karhun leikkeen valinta tilasta ja nopeudesta. Puhdas (ei Three.js-kohtausta), jotta koko kutsuketju
// tila → leike → playClip voidaan testata oikealla AnimationMixerillä (bearClips.test.ts).
import { BEAR, type BearState } from "../hunt/bear";
import type { PlayOptions } from "./clipPlayer";

export type BearClip = { name: string } & PlayOptions;

/** Lyöntien leike, alkukohta ja nopeus: osumaruutu (karhu.py) osuu BEAR.swipeWindup- ja lowWindup-hetkeen. */
export const PAW_CLIP = {
  high: { clip: "swipe", from: 0.45, rate: 1.26 },     // osuma leikkeessä 1,08 s → 0,5 s
  low: { clip: "swipeLow", from: 0.3, rate: 1.3 },     // osuma 0,79 s → 0,38 s
} as const;
/** Liikeleikkeiden oma nopeus (m/s, karhu.py mittaus mittakaavassa 0,75). */
const WALK_CLIP_SPEED = 0.79;
const TROT_CLIP_SPEED = 3.69;
const SPRINT_CLIP_SPEED = 10.55;
/** Nopeusrajat (m/s) ja niiden hystereesi: raja ylitetään vasta marginaalin verran, ettei leike läpätä. */
const SPRINT_AT = 6, TROT_AT = 1.6, WALK_AT = 0.15, HYST = 0.35;
const LOCOMOTION = new Set(["sprint", "trot", "walk"]);

/**
 * Leike tälle ruudulle. null = pidä nykyinen. `entered` = tila vaihtui tällä ruudulla.
 * Liikeleikkeiden välillä vaihto säilyttää askelvaiheen (`syncPhase`), ei aloita alusta.
 */
export function chooseBearClip(state: BearState, speed: number, entered: boolean, current: string, force = false): BearClip | null {
  switch (state) {
    case "dead": return { name: "death", fade: 0.2, loop: false };
    case "sleep": return { name: "lie", fade: force ? 0 : 0.6 };
    case "wake": return entered ? { name: "wake", fade: 0.3, loop: false, rate: 4.0 / BEAR.wakeTime / 1.05, restart: true } : null;
    case "threat": return entered ? { name: "angryIn", fade: 0.15, loop: false, rate: 2.4 } : null;
    case "flinch": return entered ? { name: "hit", fade: 0.1, loop: false, rate: 1.6, from: 0.15, restart: true } : null;
    case "swipe":
    case "swipeLow": {
      if (!entered) return null;
      const c = PAW_CLIP[state === "swipe" ? "high" : "low"];
      return { name: c.clip, fade: 0.12, loop: false, rate: c.rate, from: c.from, restart: true };
    }
    // Rynnäkön jälkeinen liuku (0,35 s) ei vaihda juoksuleikkeisiin: karhu jarruttaa vihaisena.
    case "recover": return { name: "angry", fade: 0.3 };
    case "idle": if (speed < 0.2) return { name: "angry", fade: 0.3 }; break;
    default: break;
  }
  const h = (clip: string) => (current === clip ? -HYST : HYST);
  const sync = LOCOMOTION.has(current);
  if (speed > SPRINT_AT + h("sprint") * 2) return { name: "sprint", fade: 0.15, rate: Math.max(0.7, speed / SPRINT_CLIP_SPEED), syncPhase: sync };
  if (speed > TROT_AT + h("trot")) return { name: "trot", fade: 0.2, rate: Math.max(0.6, speed / TROT_CLIP_SPEED), syncPhase: sync };
  if (speed > WALK_AT + h("walk") * 0.3) return { name: "walk", fade: 0.25, rate: Math.max(0.6, speed / WALK_CLIP_SPEED), syncPhase: sync };
  return { name: state === "return" ? "idle" : "angry", fade: 0.3 };
}
