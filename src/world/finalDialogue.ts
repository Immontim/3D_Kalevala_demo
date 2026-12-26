// Loppukohtaus muorin pihalla siskon pelastuksen jälkeen (docs/FINAL_CAMP.md). Sama puhe ei toistu: lipun
// poistaa engine/homecoming.ts, kun ruutu pimenee.
import type { TextKey } from "../i18n";
import type { Dialogue, DialogueChoice, DialogueNode, Effect } from "./types";

const node = (key: TextKey, choice: TextKey, next?: string, effects?: Effect[]): DialogueNode => ({
  text: key, choices: [{ id: next ?? "rest", text: choice, ...(next && { next }), ...(effects && { effects }) } satisfies DialogueChoice],
});

export function withHomecoming(dialogue: Dialogue): Dialogue {
  return {
    ...dialogue,
    intent: `${dialogue.intent} Siskon pelastuksen jälkeen ottaa molemmat vastaan ja kertoo keittäneensä kahdelle.`,
    entries: [{ when: { kind: "flag", flag: "final.homecoming" }, node: "final.muori" }, ...dialogue.entries],
    nodes: {
      ...dialogue.nodes,
      "final.muori": node("dialogue.final.muori", "dialogue.final.askTwo", "final.sister"),
      "final.sister": node("dialogue.final.sister", "dialogue.final.tellMother", "final.mother"),
      "final.mother": node("dialogue.final.mother", "dialogue.final.sisterSpeaks", "final.end"),
      "final.end": node("dialogue.final.end", "dialogue.final.rest", undefined, [{ kind: "setFlag", flag: "muori.met" }]),
    },
  };
}
