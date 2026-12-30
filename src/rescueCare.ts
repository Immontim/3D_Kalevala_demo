import type { CampaignState } from "./map/campaign";
import { rewardOnce } from "./progression";
import { COUNTERS } from "./world/registry";
import { withCounterAdded } from "./world/state";
import { HEAL_ARCHER_HITS } from "./world/content";

export interface Wound {
  pose: "sit" | "lie" | "dead";
  attempts: number;
  critical: boolean;
}

export function assessWound(hp: number, max: number, current?: Wound): Wound | undefined {
  if (hp <= 0 || hp >= max * 0.75) return undefined;
  const pose = hp < max * 0.25 ? "lie" : "sit";
  const critical = hp < max * 0.5;
  return current?.pose === pose && current.critical === critical ? current
    : { pose, critical, attempts: current?.attempts ?? 0 };
}

export function treatment(wound: Wound, hits: number): Wound | undefined {
  if (wound.attempts >= 2 || wound.pose === "dead") return wound;
  if (hits >= HEAL_ARCHER_HITS) return undefined;
  const attempts = wound.attempts + 1;
  return { ...wound, attempts, pose: attempts === 2 && wound.critical ? "dead" : wound.pose };
}

// Sama kohtaaminen voi latautua uudelleen. Pihan puolustajat ovat aina samat ihmiset.
export function rewardCare(state: CampaignState, who: string, seed: number): CampaignState {
  const site = who === "urho" || who === "isanta" ? "farm" : seed;
  const next = rewardOnce(state, `care:${site}:${who}`, 5);
  if (next === state) return state;
  const engine = withCounterAdded(next.engine, "healer.praise", 10, COUNTERS["healer.praise"].max);
  return { ...next, engine };
}
