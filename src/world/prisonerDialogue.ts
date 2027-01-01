import type { CampaignState } from "../map/campaign";
import { farmRaidPhase } from "../map/farmRaid";
import { prisonerTip, revealPrisonerTip } from "../map/storySites";
import type { TextKey } from "../i18n";
import type { DialogueView } from "./dialogue";
import type { Dialogue } from "./types";

type PrisonerView = DialogueView & Pick<Dialogue, "intent">;

type Line = "beg" | "askFamily" | "askCamp" | "askOrders" | "release" | "go"
  | "family" | "old" | "occupied" | "cairn" | "burn" | "strike" | "oath";

function line(id: Line) {
  const text: TextKey = `mercy.${id}`;
  const variants: TextKey[] = [text, `mercy.${id}.2`, `mercy.${id}.3`];
  return { id, text, variants };
}

/** Kysymykset kuluvat vain tässä keskustelussa. Vangin saa päästää heti tai kuultuaan vastaukset. */
export function prisonerView(): PrisonerView {
  const { text, variants } = line("beg");
  return {
    dialogueId: "prisoner", npcId: "vainolainen", nodeId: "beg", text, variants,
    intent: "Vanki kertoo Kourasesta, leiristä ja Pohjan käskyistä sen verran kuin sankari kysyy. Vala päättää kuulustelun.",
    choices: [line("askFamily"), line("askCamp"), line("askOrders"), line("release")],
  };
}

export function prisonerAnswer(state: CampaignState, view: PrisonerView, id: string) {
  if (!view.choices.some((choice) => choice.id === id)) return null;
  let reply: Line;
  let siteId: string | undefined;
  switch (id) {
    case "askFamily": reply = "family"; break;
    case "askOrders": reply = farmRaidPhase(state) === "peace" ? "burn" : "strike"; break;
    case "askCamp": {
      const tip = prisonerTip(state);
      reply = tip.reply;
      siteId = tip.siteId;
      break;
    }
    case "release": reply = "oath"; break;
    default: return null;
  }
  const { text, variants } = line(reply);
  const choices = reply === "oath" ? [line("go")] : view.choices.filter((choice) => choice.id !== id);
  return {
    view: { ...view, nodeId: reply, text, variants, choices },
    state: siteId ? revealPrisonerTip(state) : state,
    siteId,
  };
}
