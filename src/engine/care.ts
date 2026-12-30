import type { TextKey } from "../i18n";
import { careLines } from "../rescueCareText";
import { rewardCare, treatment } from "../rescueCare";
import type { DialogueView } from "../world/dialogue";
import { removeTalkable } from "../interact";
import { ambushState } from "./ambush";
import type { Actor } from "./actor";
import { woundArrowCount } from "./hunt";
import { killActor } from "./melee";
import { g } from "./state";
import { campaignStore, isCampaignVisit } from "./store";

export interface CareDialogue {
  patient: Actor;
  view: DialogueView;
  hint?: TextKey;
}

export function careStart(npcId: string): CareDialogue | null {
  const who = npcId === "matkanainen_yksin" ? "matkanainen" : npcId === "pelastettu_kauppias" ? "kulkukauppias" : npcId;
  const a = g.allies.find((actor) => actor.character === who);
  if (!a || (!a.wound && !woundArrowCount(a))) return null;
  return careNode(a, npcId);
}

export function careNode(patient: Actor, npcId: string, reply?: "help" | "thanks" | "pulled"): CareDialogue {
  const w = patient.wound;
  const arrows = woundArrowCount(patient);
  const nodeId = reply ?? (!w ? "light" : w.attempts >= 2 ? "spent" : w.attempts ? "retry" : w.critical ? "critical" : "wound");
  const variants = careLines[nodeId];
  const choices: DialogueView["choices"] = [];
  const add = (id: string, text: TextKey) => choices.push({ id, text, variants: [text] });
  const learned = campaignStore().get().engine.flags["song.heal.learned"];
  if (w && w.attempts < 2 && learned) {
    add("sing", arrows > 1 ? "care.pullSingMany" : arrows ? "care.pullSing" : "care.sing");
  }
  if (arrows) add("pull", arrows > 1 ? "care.pullMany" : "care.pull");
  if (w && !learned && reply !== "help") add("help", "care.help");
  // Miehen tavallinen keskustelu on vain leskelle. Älä kuittaa solkitarjousta vahingossa.
  if (npcId !== "matkamies" || !g.allies.some((a) => a.character === "matkanainen")) add("topics", "care.topics");
  add("leave", "care.leave");
  let hint: TextKey | undefined;
  if (w && learned && w.attempts < 2) hint = w.critical && w.attempts === 1 ? "care.last" : "care.hint";
  return { patient, hint, view: { dialogueId: "care", npcId, nodeId, variants, text: variants[0], choices } };
}

export function finishCare({ patient: a, view }: CareDialogue, hits: number) {
  if (!a.wound || !g.allies.includes(a)) return "gone";
  const next = treatment(a.wound, hits);
  if (next) {
    a.wound = next;
    if (next.pose !== "dead") return "failed";
    a.hp = 0;
    removeTalkable(view.npcId);
    killActor(a);
    return "dead";
  }
  let rewarded = false;
  if (isCampaignVisit()) {
    const saved = campaignStore().update((state) => rewardCare(state, a.character, ambushState.seed));
    if (!saved.ok) return "saveFailed";
    rewarded = saved.changed;
  }
  a.hp = a.stats.maxHp;
  a.wound = undefined;
  return rewarded ? "rewarded" : "healed";
}
