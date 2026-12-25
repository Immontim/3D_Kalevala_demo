// Herääminen häviön jälkeen (`map/defeat.ts`): sama puheenvuoro liitetään muorin ja talojen emäntien dialogeihin.
// Kertomus valikoituu tallennetusta heräämisestä, ja viimeinen valinta päättää sen.
import type { TextKey } from "../i18n";
import { WAKE_STORIES } from "../map/wake";
import type { Condition, Dialogue, DialogueChoice, DialogueNode, Effect } from "./types";

const lines = (key: string): readonly TextKey[] => [`dialogue.wake.${key}`, `dialogue.wake.${key}.2`, `dialogue.wake.${key}.3`] as TextKey[];
const wake = (is: Omit<Extract<Condition, { kind: "wake" }>, "kind"> = {}): Condition => ({ kind: "wake", ...is });
const all = (...of: Condition[]): Condition => ({ kind: "all", of });
const storyNode = (story: string) => `wake.${story}`;

export function withWake(dialogue: Dialogue): Dialogue {
  const muori = dialogue.npcId === "muori";
  const stranger: Condition = { kind: "flag", flag: "muori.met", value: false };
  const met: Effect[] = muori ? [{ kind: "setFlag", flag: "muori.met" }] : [];
  // Viimeinen puheenvuoro: muorilta sydänliemi, jos sankarilla ei ollut sitä.
  const onward = (key: string, when: Condition[] = []): DialogueChoice[] => muori ? [
    { id: `${key}-broth`, text: lines(key), when: all(...when, wake({ broth: true })), next: "wake.broth" },
    { id: key, text: lines(key), when: all(...when, wake({ broth: false })), next: "wake.care" },
  ] : [{ id: key, text: lines(key), ...(when.length && { when: all(...when) }), next: "wake.farmCare" }];
  const story: DialogueChoice[] = [
    { id: "ask-lost", text: lines("askLost"), when: wake({ robbed: true, gear: true }), next: "wake.lost" },
    { id: "ask-lost-food", text: lines("askLost"), when: wake({ robbed: true, gear: false }), next: "wake.lostFood" },
    ...onward("thanks", [wake({ robbed: false })]),
  ];
  const afterLoss: DialogueChoice[] = [
    ...(muori ? [{ id: "unarmed", text: lines("unarmed"), when: wake({ needle: true }), effects: [{ kind: "digNeedle" }], next: "wake.needle" } satisfies DialogueChoice] : []),
    ...onward("thanks", muori ? [wake({ needle: false })] : []),
  ];
  const last: DialogueChoice[] = [{ id: "up", text: lines("up"), effects: [...met, { kind: "endWake" }] }];
  const nodes: Record<string, DialogueNode> = {
    ...Object.fromEntries(WAKE_STORIES.map((id) => [storyNode(id), { text: lines(id), choices: story }])),
    "wake.lost": { text: lines("lost"), choices: afterLoss },
    "wake.lostFood": { text: lines("lostFood"), choices: afterLoss },
    ...(muori ? {
      "wake.stranger": { text: lines("stranger"), choices: WAKE_STORIES.map((id) => ({
        id: `ask-who-${id}`, text: lines("askWho"), when: wake({ story: id }), next: storyNode(id),
      })) },
      "wake.needle": { text: lines("needle"), choices: onward("takeNeedle") },
      "wake.broth": { text: lines("broth"), choices: last },
      "wake.care": { text: lines("care"), choices: last },
    } : { "wake.farmCare": { text: lines("farmCare"), choices: last } }),
  };
  return {
    ...dialogue,
    intent: `${dialogue.intent} Häviön jälkeen kertoo, kuka sankarin toi ja mitä vietiin${muori ? ", antaa aseettomalle Taaton neulan ja sydänliemen, jos sitä ei ole" : ""}.`,
    entries: [
      ...(muori ? [{ when: all(wake(), stranger), node: "wake.stranger" }] : []),
      ...WAKE_STORIES.map((id) => ({ when: wake({ story: id }), node: storyNode(id) })),
      ...dialogue.entries,
    ],
    nodes: { ...dialogue.nodes, ...nodes },
  };
}
