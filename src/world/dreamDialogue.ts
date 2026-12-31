import type { TextKey } from "../i18n";
import { HERB_BOG_SITE_ID, MUORI_SITE_ID, SAGE_SITE_ID } from "../map/sites";
import type { Condition, DialogueChoice, DialogueNode, Effect } from "./types";

const lines = (key: string) => [key, `${key}.2`, `${key}.3`] as TextKey[];
const flag = (flag: string, value = true): Condition => ({ kind: "flag", flag, value });
const set = (flag: string, value = true): Effect => ({ kind: "setFlag", flag, value });
const all = (...of: Condition[]): Condition => ({ kind: "all", of });
const leave: DialogueChoice = { id: "leave", text: "dialogue.sage.leave" };
const canForge = all(flag("dream.learned"), { kind: "not", of: { kind: "powerRuneEquipped" } });

export const SMITH_RUNES: DialogueChoice[] = [
  { id: "ask-runes", text: "dream.askSmith", next: "runes",
    when: all(flag("dream.sage", false), flag("dream.learned", false),
      ...[SAGE_SITE_ID, MUORI_SITE_ID, HERB_BOG_SITE_ID].map((siteId): Condition => ({ kind: "siteExists", siteId }))),
    effects: [set("dream.smith"), { kind: "revealSite", siteId: SAGE_SITE_ID }] },
  { id: "ask-forge", text: "dream.askForge", next: "forge", when: canForge },
];

export const SMITH_RUNE_NODES: Record<string, DialogueNode> = {
  runes: { text: lines("dream.smith"), choices: [leave] },
  forge: { text: lines("dream.forge"), choices: [
    { id: "forge-power", text: "dream.hammer", when: canForge, next: "forged",
      effects: [{ kind: "forgePowerRune" }, set("dream.forged")] }, leave,
  ] },
  forged: { text: lines("dream.forged"), choices: [leave] },
};

// Kumpikin laulun tietäjä tuntee vanhan tiedon. Kumpikaan ei nimeä muoria.
export const ASK_DREAM: DialogueChoice = {
  id: "ask-dream", text: lines("dream.askSage"), next: "runeSage",
  when: all(flag("dream.smith"), flag("dream.asked", false), flag("dream.brewed", false)),
};
export const SAGE_RUNE_NODES: Record<string, DialogueNode> = {
  runeSage: { text: lines("dream.sage"), choices: [
    { id: "ask-brew", text: lines("dream.askBrew"), effects: [set("dream.sage")], next: "runeBrewer" }, leave,
  ] },
  runeBrewer: { text: lines("dream.brewer"), choices: [leave] },
};

const ingredients = all(flag("dream.mushrooms"), flag("dream.viper"));
const retry = all(flag("dream.brewed"), flag("dream.learned", false), flag("dream.pending", false));
export const DREAM_TOPICS: DialogueChoice[] = [
  { id: "ask-dark-dream", text: "dream.askMuori", next: "dreamTask",
    when: all(flag("dream.sage"), flag("dream.asked", false), flag("dream.brewed", false)),
    effects: [set("dream.asked"), { kind: "revealSite", siteId: HERB_BOG_SITE_ID }] },
  { id: "dream-remind", text: "dream.remind", next: "dreamTask", when: all(flag("dream.asked"), { kind: "not", of: ingredients }) },
  { id: "give-dream", text: "dream.give", next: "dreamCup", when: all(flag("dream.asked"), ingredients),
    effects: [set("dream.asked", false), set("dream.mushrooms", false), set("dream.viper", false), set("dream.brewed")] },
  { id: "retry-dream", text: "dream.retry", next: "dreamCup", when: retry },
];

export const MUORI_DREAM_NODES: Record<string, DialogueNode> = {
  dreamTask: { text: lines("dream.task"), choices: [leave] },
  dreamCup: { text: lines("dream.cup"), choices: [
    { id: "drink-dream", text: "dream.drink", when: retry, effects: [{ kind: "drinkDarkDream" }] },
    { id: "leave", text: "dream.wait" },
  ] },
};
