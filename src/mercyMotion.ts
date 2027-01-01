import { MathUtils } from "three";

/** Pelisekunteja päätöksestä. Nousun kello alkaa valan päätyttyä. */
export const MERCY_MOTION = { back: 0.78, toss: 0.85, kneel: 2.1, run: 1.2 };

export function mercyPhase(time: number, release: number | null) {
  const { smoothstep } = MathUtils;
  const t = release === null ? time : MERCY_MOTION.kneel - release;
  return {
    // Hartia käy vähän takana ennen kuin heilahdus avaa otteen.
    cast: smoothstep(time, 0.66, 0.94) - 0.23 * smoothstep(time, 0.42, 0.66),
    hands: smoothstep(time, MERCY_MOTION.toss, 1.36),
    plead: smoothstep(t, 1.44, MERCY_MOTION.kneel),
    fold: smoothstep(t, 1.08, 1.78),
    weight: smoothstep(t, 0.95, 1.19),
    right: smoothstep(t, 1.09, 1.61),
    left: smoothstep(t, 1.73, 2.08),
  };
}

/** Nilkka nousee päkiälle ja siirtyy taakse. Ratkaise polvi todellisilla luupituuksilla. */
export function kneelingLeg(a: number, b: number, ankleY: number, fold: number, step: number) {
  const { clamp, lerp } = MathUtils;
  const hip = lerp(a + b + ankleY - 0.014, 0.079 + a * Math.cos(0.39), fold);
  const lift = Math.sin(Math.PI * step);
  const z = lerp(0.034, a * Math.sin(0.39) - Math.sqrt(b * b - 0.133 ** 2), step);
  const y = hip - lerp(ankleY, 0.212, step) - 0.083 * lift;
  const d = clamp(Math.hypot(y, z), Math.abs(a - b) + 0.001, a + b - 0.001);
  const thigh = -Math.atan2(z, y) - Math.acos((a * a + d * d - b * b) / (2 * a * d));
  const shin = thigh + Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b));
  return { hip, thigh, shin, foot: step * 1.82 };
}
