// Matkalaisparin kiitos, kun Pohjan soturit ovat kaatuneet. `engine/couple.ts` tekee naisesta
// puhuteltavan vasta silloin, joten dialogin ei tarvitse tarkistaa taistelun tilaa.
import type { TextKey } from "../i18n";
import { MARKET_SITE_ID } from "../map/sites";
import type { Dialogue, DialogueChoice, Rule } from "./types";

type CoupleLine = Extract<TextKey, `dialogue.couple.${string}`>;
type VariedLine = { [K in CoupleLine]: `${K}.3` extends CoupleLine ? K : never }[CoupleLine];
const lines = (key: VariedLine): readonly TextKey[] => [key, `${key}.2`, `${key}.3`];

const tip = (id: string, text: VariedLine, siteId: string, next: string): DialogueChoice => ({
  id, text: lines(text), next,
  when: { kind: "not", of: { kind: "siteKnown", siteId } },
  effects: [{ kind: "revealSite", siteId }],
});

const LEAVE: DialogueChoice = { id: "leave", text: lines("dialogue.couple.leave") };
/** Markkinat kysytään ennen pajaa (omistaja 2026-12-16). Tunnettua paikkaa ei kysytä. */
const TOPICS: DialogueChoice[] = [
  tip("ask-market", "dialogue.couple.askMarket", MARKET_SITE_ID, "market"),
  tip("ask-smithy", "dialogue.couple.askSmithy", "smithy", "smithy"),
  { id: "farewell", text: lines("dialogue.couple.farewell"), next: "farewell" },
  LEAVE,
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
    farewell: { text: lines("dialogue.couple.goodbye"), choices: [LEAVE] },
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
