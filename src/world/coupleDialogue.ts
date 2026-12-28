// Matkalaisparin kiitos, kun Pohjan soturit ovat kaatuneet. `engine/couple.ts` tekee naisesta
// puhuteltavan vasta silloin, joten dialogin ei tarvitse tarkistaa taistelun tilaa.
import type { TextKey } from "../i18n";
import { MARKET_SITE_ID } from "../map/sites";
import { marketNewsIs, marketNewsNodes, marketQuestion } from "./marketNews";
import { askRaiders, raidWarningNode } from "./raidWarning";
import type { Condition, Dialogue, DialogueChoice, Rule } from "./types";

type CoupleLine = Extract<TextKey, `dialogue.couple.${string}`>;
type VariedLine = { [K in CoupleLine]: `${K}.3` extends CoupleLine ? K : never }[CoupleLine];
const lines = (key: VariedLine): readonly TextKey[] => [key, `${key}.2`, `${key}.3`];

const KNOWS_MARKET = marketNewsIs("couple", "open");
const unknown = (siteId: string, also?: Condition): Condition => {
  const condition: Condition = { kind: "not", of: { kind: "siteKnown", siteId } };
  return also ? { kind: "all", of: [also, condition] } : condition;
};
const tip = (id: string, text: VariedLine, siteId: string, next: string, also?: Condition): DialogueChoice => ({
  id, text: lines(text), next,
  when: unknown(siteId, also),
  effects: [{ kind: "revealSite", siteId }],
});

const LEAVE: DialogueChoice = { id: "leave", text: lines("dialogue.couple.leave") };
/** Markkinat kysytään ennen pajaa (omistaja 2026-12-16). Tunnettua paikkaa ei kysytä. */
const REST: DialogueChoice[] = [
  tip("ask-smithy", "dialogue.couple.askSmithy", "smithy", "smithy"),
  { id: "farewell", text: lines("dialogue.couple.farewell"), next: "farewell" },
  LEAVE,
];
const TOPICS: DialogueChoice[] = [
  askRaiders(),
  ...marketQuestion({
    id: "ask-market", text: lines("dialogue.couple.askMarket"), source: "couple",
    open: [tip("ask-market", "dialogue.couple.askMarket", MARKET_SITE_ID, "market", KNOWS_MARKET)],
  }),
  ...REST,
];

export const COUPLE_DIALOGUE: Dialogue = {
  id: "matkanainen",
  sceneId: "ambush",
  npcId: "matkanainen",
  intent: "Pelastettu nuori nainen kehuu sankaria ja tarjoaa pronssisolkeaan. Pelaaja ottaa soljen tai kieltäytyy, jolloin hyvä maine auttaa tinkimisessä markkinoilla. Lopuksi voi kysyä tien markkinoille ja pajalle.",
  entries: [
    { when: { kind: "flag", flag: "couple.thanked", value: false }, node: "offer" },
    { node: "again" },
  ],
  nodes: {
    offer: {
      text: lines("dialogue.couple.offer"),
      choices: [
        {
          id: "take-clasp", text: lines("dialogue.couple.take"), next: "taken",
          effects: [{ kind: "giveItem", itemId: "bronze_spiral_clasp", quantity: 1 }, { kind: "setFlag", flag: "couple.thanked" }],
        },
        {
          id: "decline-clasp", text: lines("dialogue.couple.decline"), next: "declined",
          effects: [{ kind: "setFlag", flag: "travellers.goodwill" }, { kind: "setFlag", flag: "couple.thanked" }],
        },
        // Tarjous jää voimaan: esimerkiksi täyden kontin voi käydä ensin tyhjentämässä.
        { id: "later", text: lines("dialogue.couple.later") },
      ],
    },
    taken: { text: lines("dialogue.couple.taken"), choices: TOPICS },
    declined: { text: lines("dialogue.couple.declined"), choices: TOPICS },
    again: { text: lines("dialogue.couple.again"), choices: TOPICS },
    market: { text: lines("dialogue.couple.market"), choices: TOPICS },
    smithy: { text: lines("dialogue.couple.smithy"), choices: TOPICS },
    ...marketNewsNodes("couple", REST),
    ...raidWarningNode("couple", REST),
    farewell: { text: lines("dialogue.couple.goodbye"), choices: [LEAVE] },
  },
};

/** Mies jäi kaatuneena polulle: sama solki ja maine, mutta suruun sopivat repliikit (omistaja 2026-12-18). */
export const WIDOW_DIALOGUE: Dialogue = {
  id: "matkanainen_yksin",
  sceneId: "ambush",
  npcId: "matkanainen_yksin",
  intent: "Pelastettu nuori nainen, jonka mies kaatui väijytyksessä, kiittää sankaria ja tarjoaa pronssisolkeaan. Pelaaja ottaa soljen tai kieltäytyy, jolloin hyvä maine auttaa tinkimisessä markkinoilla. Lopuksi voi kysyä tien markkinoille ja pajalle.",
  entries: [
    { when: { kind: "flag", flag: "couple.thanked", value: false }, node: "offer" },
    { node: "again" },
  ],
  nodes: {
    ...COUPLE_DIALOGUE.nodes,
    offer: { ...COUPLE_DIALOGUE.nodes.offer, text: lines("dialogue.couple.offerAlone") },
    taken: { text: lines("dialogue.couple.takenAlone"), choices: TOPICS },
    declined: { text: lines("dialogue.couple.declinedAlone"), choices: TOPICS },
    again: { text: lines("dialogue.couple.againAlone"), choices: TOPICS },
  },
};

type ManLine = Extract<TextKey, `dialogue.coupleMan.${string}`>;
type ManVaried = { [K in ManLine]: `${K}.3` extends ManLine ? K : never }[ManLine];
const manLines = (key: ManVaried): readonly TextKey[] => [key, `${key}.2`, `${key}.3`];
/** Miehen kanssa puhuminen kuittaa kohtaamisen kiitetyksi; palkkiota hän ei tarjoa. */
const THANKED = { kind: "setFlag", flag: "couple.thanked" } as const;
const manTip = (id: string, text: ManVaried, siteId: string, next: string, also?: Condition): DialogueChoice => ({
  id, text: manLines(text), next,
  when: unknown(siteId, also),
  effects: [{ kind: "revealSite", siteId }, THANKED],
});
/** Pelaaja puhuttelee yksin jäänyttä miestä yksikössä. */
const MAN_LEAVE: DialogueChoice = { id: "leave", text: manLines("dialogue.coupleMan.leave"), effects: [THANKED] };
const MAN_REST: DialogueChoice[] = [
  manTip("ask-smithy", "dialogue.coupleMan.askSmithy", "smithy", "smithy"),
  { id: "farewell", text: manLines("dialogue.coupleMan.farewell"), next: "farewell", effects: [THANKED] },
  MAN_LEAVE,
];
const MAN_TOPICS: DialogueChoice[] = [
  askRaiders([THANKED]),
  ...marketQuestion({
    id: "ask-market", text: manLines("dialogue.coupleMan.askMarket"), source: "couple", always: [THANKED],
    open: [manTip("ask-market", "dialogue.coupleMan.askMarket", MARKET_SITE_ID, "market", KNOWS_MARKET)],
  }),
  ...MAN_REST,
];

/** Nainen kaatui ja mies jäi: hän kiittää lyhyesti ilman palkkiota ja neuvoo tien (omistaja 2026-12-18). */
export const COUPLE_MAN_DIALOGUE: Dialogue = {
  id: "matkamies",
  sceneId: "ambush",
  npcId: "matkamies",
  intent: "Pelastettu nuori mies, jonka nainen kaatui väijytyksessä, kiittää sankaria lyhyesti eikä tarjoa palkkiota. Häneltä voi kysyä tien markkinoille ja pajalle.",
  entries: [
    { when: { kind: "flag", flag: "couple.thanked", value: false }, node: "thanks" },
    { node: "again" },
  ],
  nodes: {
    thanks: { text: manLines("dialogue.coupleMan.thanks"), choices: MAN_TOPICS },
    again: { text: manLines("dialogue.coupleMan.again"), choices: MAN_TOPICS },
    market: { text: manLines("dialogue.coupleMan.market"), choices: MAN_TOPICS },
    smithy: { text: manLines("dialogue.coupleMan.smithy"), choices: MAN_TOPICS },
    ...marketNewsNodes("couple", MAN_REST),
    ...raidWarningNode("man", MAN_REST),
    farewell: { text: manLines("dialogue.coupleMan.goodbye"), choices: [MAN_LEAVE] },
  },
};

/** Palkinto on kohtaamiskohtainen: seuraava pari tarjoaa solkeaan uudelleen. */
export const COUPLE_NEW_MEETING: Rule = {
  id: "couple.newMeeting",
  intent: "Jokainen uusi polkukohtaaminen on uusi tilaisuus: seuraava pelastettu matkalaispari kiittää ja palkitsee pelaajan omasta puolestaan.",
  on: { type: "scene.entered", sceneId: "ambush" },
  when: { kind: "flag", flag: "couple.thanked" },
  then: [{ kind: "setFlag", flag: "couple.thanked", value: false }],
};
