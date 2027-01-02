// Markkinoiden satunnaiset kävijät: kulkukauppiaat ja matkalaiset ovat tavallisia ostajia, eivät poluilla kohdattuja tuttuja.
import type { TextKey } from "../i18n";
import type { ItemId } from "../map/campaign";
import type { Condition, Dialogue, DialogueChoice } from "./types";

type GuestLine = Extract<TextKey, `dialogue.guest.${string}`>;
type VariedLine = { [K in GuestLine]: `${K}.3` extends GuestLine ? K : never }[GuestLine];
const lines = (key: VariedLine): readonly TextKey[] => [key, `${key}.2`, `${key}.3`];

const guest = (npcId: string, voice: "peddler" | "man", answer: "packing" | "wants", intent: string): Dialogue => {
  const leave: DialogueChoice = { id: "leave", text: lines(`dialogue.guest.${voice}.leave`) };
  return {
    id: `${npcId}.guest`, sceneId: "market", npcId, intent, entries: [{ node: "greet" }],
    nodes: {
      greet: { text: lines(`dialogue.guest.${voice}.greet`), choices: [{ id: "ask", text: lines(`dialogue.guest.${voice}.ask`), next: "answer" }, leave] },
      answer: { text: lines(`dialogue.guest.${voice}.${answer}` as VariedLine), choices: [leave] },
    },
  };
};

/** Talojen miehet vartiossa vainolaisten hyökkäyksen jälkeen (`marketLayout.ts` MARKET_GUARDS). Toistaiseksi vain yksi kysymys. */
const GUARD_LEAVE: DialogueChoice = { id: "leave", text: lines("dialogue.guest.guard.leave") };
const guard = (npcId: string, voice: "guard" | "guardB"): Dialogue => ({
  id: `${npcId}.guest`, sceneId: "market", npcId, entries: [{ node: "greet" }],
  intent: "Talon mies vartioi markkinoita, koska vainolaiset ovat hyökänneet maatilalle. Kertoo vain, miksi on täällä.",
  nodes: {
    greet: { text: lines(`dialogue.guest.${voice}.greet`), choices: [{ id: "ask", text: lines("dialogue.guest.guard.ask"), next: "answer" }, GUARD_LEAVE] },
    answer: { text: lines(`dialogue.guest.${voice}.why`), choices: [GUARD_LEAVE] },
  },
});

/** Yksi hammas markkinaa kohti; suostuminen arvotaan markkinakohtaisesti. */
const TUSK_SOLD = "market.tuskSold";
const WANTS_TUSK: Condition = { kind: "marketChance", salt: "tusk", chance: 0.5 };
const has = (itemId: ItemId): Condition => ({ kind: "hasItem", itemId, quantity: 1 });
const CAN_OFFER: Condition[] = [
  { kind: "any", of: [has("boar_tusk"), has("large_boar_tusk")] },
  { kind: "not", of: { kind: "sameMarket", counter: TUSK_SOLD } },
];
const LEAVE_WOMAN: DialogueChoice = { id: "leave", text: lines("dialogue.guest.woman.leave") };
const giveTusk = (itemId: "boar_tusk" | "large_boar_tusk", text: VariedLine): DialogueChoice => ({
  id: `give-${itemId}`, text: lines(text), when: has(itemId), next: "tuskThanks",
  effects: [
    { kind: "takeItem", itemId, quantity: 1 }, { kind: "giveItem", itemId: "broken_bronze_ring_quarter", quantity: 1 },
    { kind: "markMarket", counter: TUSK_SOLD },
  ],
});

const WOMAN: Dialogue = {
  id: "markkinanainen.guest", sceneId: "market", npcId: "markkinanainen",
  intent: "Markkinoilla käyvä nuori nainen ostaa joka toisilla markkinoilla yhden villisian torahampaan taikakaluksi ja maksaa neljänneksen pronssirenkaasta.",
  entries: [{ node: "greet" }],
  nodes: {
    greet: {
      text: lines("dialogue.guest.woman.greet"),
      choices: [
        { id: "ask-tusk", text: lines("dialogue.guest.woman.askTusk"), when: { kind: "all", of: [...CAN_OFFER, WANTS_TUSK] }, next: "tuskYes" },
        { id: "ask-tusk-refused", text: lines("dialogue.guest.woman.askTusk"), when: { kind: "all", of: [...CAN_OFFER, { kind: "not", of: WANTS_TUSK }] }, next: "tuskNo" },
        LEAVE_WOMAN,
      ],
    },
    tuskYes: {
      text: lines("dialogue.guest.woman.tuskYes"),
      choices: [
        giveTusk("boar_tusk", "dialogue.guest.woman.giveTusk"),
        giveTusk("large_boar_tusk", "dialogue.guest.woman.giveLargeTusk"),
        { id: "keep-tusk", text: lines("dialogue.guest.woman.keepTusk") },
      ],
    },
    tuskNo: { text: lines("dialogue.guest.woman.tuskNo"), choices: [LEAVE_WOMAN] },
    tuskThanks: { text: lines("dialogue.guest.woman.tuskThanks"), choices: [LEAVE_WOMAN] },
  },
};

const PEDDLER_INTENT = "Kulkukauppias on markkinoilla ostajana: hän vasta täyttää konttiaan eikä myy mitään.";
export const MARKET_GUEST_DIALOGUES: readonly Dialogue[] = [
  guest("markkinakauppias", "peddler", "packing", PEDDLER_INTENT),
  guest("markkinakauppias_b", "peddler", "packing", PEDDLER_INTENT),
  guest("markkinamies", "man", "wants", "Nuori mies kiertelee markkinoilla ostajana. Ei vaikuta mihinkään."),
  WOMAN,
  guard("vartija", "guard"),
  guard("vartija_b", "guardB"),
];

/** Vierasmaan kauppias ja seppä tietävät päivälleen, milloin laiva lähtee. */
export function withStayQuestion(dialogue: Dialogue, voice: "trader" | "smith"): Dialogue {
  const three = (key: "ask" | "back" | "trader" | "traderLast" | "smith" | "smithLast"): readonly TextKey[] =>
    [`dialogue.stay.${key}`, `dialogue.stay.${key}.2`, `dialogue.stay.${key}.3`];
  const { greet } = dialogue.nodes;
  const lastDay: Condition = { kind: "marketLastDay" };
  const back: DialogueChoice = { id: "back", text: three("back"), next: "greet" };
  const leave = greet.choices[greet.choices.length - 1];
  return {
    ...dialogue,
    intent: `${dialogue.intent} Häneltä voi kysyä, montako päivää markkinat vielä kestävät.`,
    nodes: {
      greet: { ...greet, choices: [
        { id: "ask-stay", text: three("ask"), when: { kind: "not", of: lastDay }, next: "stay" },
        { id: "ask-stay-last", text: three("ask"), when: lastDay, next: "stayLast" },
        ...greet.choices,
      ] },
      stay: { text: three(voice), choices: [back, leave] },
      stayLast: { text: three(`${voice}Last`), choices: [back, leave] },
    },
  };
}
