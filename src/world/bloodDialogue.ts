// Tietäjien puhe sankarille, joka on surmannut armoa anoneita: korpi kuiskii teoista, ja tietäjä neuvoo
// sovitusuhrin kalmiston kuppikivelle (omistaja 2027-01-02). Yhteinen rannan ja metsän tietäjälle.
import type { TextKey } from "../i18n";
import { OFFERING_CAIRN_ID } from "../map/sites";
import { BLOODSTAINED } from "./reputation";
import type { Condition, DialogueChoice, DialogueEntry, DialogueNode } from "./types";

type Line = "sense" | "ask" | "atone" | "refuse";
const lines = (key: Line): readonly TextKey[] =>
  [`dialogue.blood.${key}`, `dialogue.blood.${key}.2`, `dialogue.blood.${key}.3`];

export const ATONEMENT_ASKED: Condition = { kind: "flag", flag: "blood.atonementAsked" };

/** Tietäjä ottaa asian puheeksi itse, kunnes sankari on kysynyt neuvon. */
export const BLOOD_ENTRY: DialogueEntry = {
  when: { kind: "all", of: [BLOODSTAINED, { kind: "not", of: ATONEMENT_ASKED }] },
  node: "bloodSense",
};

export function bloodNodes(leave: DialogueChoice): Record<string, DialogueNode> {
  return {
    bloodSense: { text: lines("sense"), choices: [
      { id: "ask-atonement", text: lines("ask"),
        effects: [{ kind: "setFlag", flag: "blood.atonementAsked" }, { kind: "revealSite", siteId: OFFERING_CAIRN_ID }],
        next: "bloodAtone" }, leave,
    ] },
    bloodAtone: { text: lines("atone"), choices: [leave] },
    bloodRefuse: { text: lines("refuse"), choices: [leave] },
  };
}
