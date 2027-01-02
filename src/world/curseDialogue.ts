// Kirousten poisto kummankin tietäjän luona: valinta näkyy vain kirotulle. Yksi maksu vie kaikki kiroukset.
// Ilman ainetta tietäjä on voimaton ja lohduttaa, että kirot kuluvat kulkiessa (omistaja 2026-12-25).
import type { TextKey } from "../i18n";
import { BLOODSTAINED } from "./reputation";
import type { Condition, DialogueChoice, DialogueNode } from "./types";

type Line = "ask" | "saltDemand" | "paySalt" | "noSalt" | "saltDone" | "follow" | "bronzeDemand" | "payBronze" | "noBronze" | "bronzeDone";
const lines = (key: Line): readonly TextKey[] =>
  [`dialogue.curse.${key}`, `dialogue.curse.${key}.2`, `dialogue.curse.${key}.3`];

const CURSED: Condition = { kind: "cursed" };
/** Verenhimoisen kirousta tietäjät eivät poista ennen sovitusuhria (omistaja 2027-01-02). */
const CLEAN: Condition = { kind: "not", of: BLOODSTAINED };
const HAS_SALT: Condition = { kind: "hasItem", itemId: "salt_pouch", quantity: 1 };
const HAS_HALF_RING: Condition = { kind: "hasHalfBronzeRing" };

function ask(material: Condition, withIt: string, without: string): DialogueChoice[] {
  return [
    { id: "ask-lift-curse", text: lines("ask"), when: { kind: "all", of: [CURSED, CLEAN, material] }, next: withIt },
    { id: "ask-lift-curse-empty", text: lines("ask"), when: { kind: "all", of: [CURSED, CLEAN, { kind: "not", of: material }] }, next: without },
    { id: "ask-lift-curse-stained", text: lines("ask"), when: { kind: "all", of: [CURSED, BLOODSTAINED] }, next: "bloodRefuse" },
  ];
}

export const CURSE_CHOICES_LAKESIDE = ask(HAS_SALT, "curseDemand", "curseNoSalt");
export const CURSE_CHOICES_STONES = ask(HAS_HALF_RING, "curseDemand", "curseNoBronze");
/** Muualla kuin kivillä metsän tietäjä pyytää seuraamaan, jos pronssia on; turhaan hän ei mäelle vie. */
export const CURSE_CHOICES_HOME = ask(HAS_HALF_RING, "curseFollow", "curseNoBronze");

export function curseNodesLakeside(leave: DialogueChoice): Record<string, DialogueNode> {
  return {
    curseDemand: { text: lines("saltDemand"), choices: [
      { id: "pay-curse-salt", text: lines("paySalt"), when: { kind: "all", of: [CURSED, HAS_SALT] },
        effects: [{ kind: "takeItem", itemId: "salt_pouch", quantity: 1 }, { kind: "liftCurses" }], next: "curseLifted" }, leave,
    ] },
    curseNoSalt: { text: lines("noSalt"), choices: [leave] },
    curseLifted: { text: lines("saltDone"), choices: [leave] },
  };
}

export function curseNodesStones(leave: DialogueChoice, notNow: DialogueChoice): Record<string, DialogueNode> {
  return {
    curseDemand: { text: lines("bronzeDemand"), choices: [
      { id: "pay-curse-bronze", text: lines("payBronze"), when: { kind: "all", of: [CURSED, HAS_HALF_RING] },
        effects: [{ kind: "takeHalfBronzeRing" }, { kind: "liftCurses" }], next: "curseLifted" }, notNow,
    ] },
    curseNoBronze: { text: lines("noBronze"), choices: [leave] },
    curseLifted: { text: lines("bronzeDone"), choices: [leave] },
  };
}

export function curseNodesHome(follow: DialogueChoice, leave: DialogueChoice, notNow: DialogueChoice): Record<string, DialogueNode> {
  return {
    curseFollow: { text: lines("follow"), choices: [follow, notNow] },
    curseNoBronze: { text: lines("noBronze"), choices: [leave] },
  };
}
