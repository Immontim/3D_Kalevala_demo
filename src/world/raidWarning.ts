import type { TextKey } from "../i18n";
import type { Condition, DialogueChoice } from "./types";

/** Matkalaiset varoittavat maatiloista, kunnes pieni vihuleiri on hajotettu tai hyökkäys on jo alkanut. */
export const RAID_WARNING: Condition = {
  kind: "all",
  of: (["raiders.defeated", "farmRaid.begun", "farmRaid.lost"] as const).map((flag) => ({ kind: "flag", flag, value: false })),
};
const varied = (key: "ask" | "merchant" | "couple" | "man"): readonly TextKey[] => {
  const base = `dialogue.raidWarning.${key}` as const;
  return [base, `${base}.2`, `${base}.3`];
};
export const askRaiders = (effects?: DialogueChoice["effects"]): DialogueChoice => ({
  id: "ask-raiders", text: varied("ask"), when: RAID_WARNING, next: "raidWarning", ...(effects && { effects }),
});
export const raidWarningNode = (who: "merchant" | "couple" | "man", choices: DialogueChoice[]) => ({ raidWarning: { text: varied(who), choices } });
