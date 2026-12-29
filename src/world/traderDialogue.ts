// Väijytyksestä pelastetun kulkukauppiaan kiitos. `engine/trader.ts` tekee hänestä puhuteltavan vasta,
// kun Pohjan soturit ovat kaatuneet, joten dialogin ei tarvitse tarkistaa taistelun tilaa.
import type { TextKey } from "../i18n";
import type { ItemId } from "../map/campaign";
import { MARKET_SITE_ID } from "../map/sites";
import { marketNewsIs, marketNewsNodes, marketQuestion } from "./marketNews";
import { askRaiders, raidWarningNode } from "./raidWarning";
import type { Condition, Dialogue, DialogueChoice, Rule } from "./types";

type TraderLine = Extract<TextKey, `dialogue.trader.${string}`>;
type VariedLine = { [K in TraderLine]: `${K}.3` extends TraderLine ? K : never }[TraderLine];
const lines = (key: VariedLine): readonly TextKey[] => [key, `${key}.2`, `${key}.3`];

const LEAVE: DialogueChoice = { id: "leave", text: lines("dialogue.trader.leave") };
const REST: DialogueChoice[] = [
  { id: "farewell", text: lines("dialogue.trader.farewell"), next: "farewell" },
  LEAVE,
];
/** Markkinat neuvotaan vain, jos pelaaja ei vielä tunne niitä. */
const TOPICS: DialogueChoice[] = [
  askRaiders(),
  ...marketQuestion({
    id: "ask-market", text: lines("dialogue.trader.askMarket"), source: "peddler",
    open: [{
      id: "ask-market", text: lines("dialogue.trader.askMarket"), next: "market",
      when: { kind: "all", of: [marketNewsIs("peddler", "open"), { kind: "not", of: { kind: "siteKnown", siteId: MARKET_SITE_ID } }] },
      effects: [{ kind: "revealSite", siteId: MARKET_SITE_ID }],
    }],
  }),
  ...REST,
];

/** Yksi kauppatavara ilmaiseksi; viisi nuolta on yksi tavara. Kehut markkinoille tulevat aina päälle (omistaja 2026-12-16). */
const gift = (id: string, text: VariedLine, itemId: ItemId, quantity: number, when?: Condition): DialogueChoice => ({
  id, text: lines(text), next: "gifted", ...(when && { when }),
  effects: [
    { kind: "giveItem", itemId, quantity },
    { kind: "setFlag", flag: "travellers.goodwill" },
    { kind: "setFlag", flag: "trader.thanked" },
  ],
});

export const TRADER_DIALOGUE: Dialogue = {
  id: "pelastettu_kauppias",
  sceneId: "ambush",
  npcId: "pelastettu_kauppias",
  intent: "Väijytyksestä pelastettu kulkukauppias antaa kontistaan yhden tavaran ilmaiseksi (viisi nuolta, ohrarieska tai kontittomalle tuohikontti) ja lupaa kehua pelaajaa, mikä auttaa tinkimisessä markkinoilla. Lopuksi voi kysyä tien markkinoille.",
  entries: [
    { when: { kind: "flag", flag: "trader.thanked", value: false }, node: "offer" },
    { node: "again" },
  ],
  nodes: {
    offer: {
      text: lines("dialogue.trader.offer"),
      choices: [
        gift("take-arrows", "dialogue.trader.arrows", "arrow", 5),
        gift("take-bread", "dialogue.trader.bread", "barley_flatbread", 1),
        gift("take-pack", "dialogue.trader.pack", "birch_bark_pack", 1, { kind: "not", of: { kind: "hasBackpack" } }),
        // Tarjous jää voimaan: esimerkiksi täyden kontin voi käydä ensin tyhjentämässä.
        { id: "later", text: lines("dialogue.trader.later") },
      ],
    },
    gifted: { text: lines("dialogue.trader.gifted"), choices: TOPICS },
    again: { text: lines("dialogue.trader.again"), choices: TOPICS },
    market: { text: lines("dialogue.trader.market"), choices: TOPICS },
    ...marketNewsNodes("peddler", REST),
    ...raidWarningNode("merchant", REST),
    farewell: { text: lines("dialogue.trader.goodbye"), choices: [LEAVE] },
  },
};

/** Lahja on kohtaamiskohtainen: seuraava pelastettu kauppias palkitsee uudelleen. */
export const TRADER_NEW_MEETING: Rule = {
  id: "trader.newMeeting",
  intent: "Jokainen uusi polkukohtaaminen on uusi tilaisuus: seuraava pelastettu kulkukauppias antaa pelaajalle uuden lahjan.",
  on: { type: "scene.entered", sceneId: "ambush" },
  when: { kind: "flag", flag: "trader.thanked" },
  then: [{ kind: "setFlag", flag: "trader.thanked", value: false }],
};
