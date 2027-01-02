import type { TextKey } from "../i18n";
import { LOUHI_CAIRN_ID } from "../map/sites";
import { marketNewsIs, marketNewsNodes, marketQuestion } from "./marketNews";
import { askRaiders, raidWarningNode } from "./raidWarning";
import type { Condition, Dialogue, DialogueChoice } from "./types";

type MerchantLine = Extract<TextKey, `dialogue.merchant.${string}`>;
type VariedLine = { [K in MerchantLine]: `${K}.3` extends MerchantLine ? K : never }[MerchantLine];
const lines = (key: VariedLine): readonly TextKey[] => [key, `${key}.2`, `${key}.3`];

const DRUM_TIP: Condition = { kind: "merchantDrumTip" };
const LEAVE: DialogueChoice = { id: "leave", text: lines("dialogue.merchant.leave") };
const BACK: DialogueChoice = { id: "back", text: lines("dialogue.merchant.back"), next: "topics" };
const NEXT_TOPIC = [BACK, LEAVE];

/** Kauppias puhuu markkinoista vasta, kun vainolaisten leiri on voitettu. */
const TALKS_OF_MARKET: Condition = {
  kind: "all",
  of: [
    { kind: "flag", flag: "raiders.firstGiven" },
    { kind: "flag", flag: "raiders.firstOccupied" },
    { kind: "flag", flag: "raiders.defeated" },
  ],
};
const MARKET_AVAILABLE: Condition = { kind: "all", of: [TALKS_OF_MARKET, marketNewsIs("peddler", "open")] };

const HAS_MEAT: Condition = {
  kind: "any",
  of: [
    { kind: "hasItem", itemId: "hare_meat", quantity: 1 },
    { kind: "hasItem", itemId: "moose_meat", quantity: 1 },
  ],
};

function merchantDialogue(empty: boolean): Dialogue {
  return {
    id: empty ? "kulkukauppias.empty" : "kulkukauppias",
    sceneId: "ambush",
    npcId: "kulkukauppias",
    ...(empty && { place: "empty" }),
    intent: "Kulkukauppias vaihtaa tavaraa ja saattaa kertoa vanhalta kalmistolta kuulemastaan rummusta. Hän voi neuvoa lähimmän maatilan tai rantamarkkinat, kun tieto niistä on kiirinyt. Lihasta saa etua markkinoilla.",
    entries: [{ node: "topics" }],
    nodes: {
      topics: {
        text: lines("dialogue.merchant.open"),
        choices: [
          { id: "greet", text: lines("dialogue.merchant.greet"), next: "greeting" },
          {
            id: "ask-news-drum", text: lines("dialogue.merchant.askNews"), when: DRUM_TIP,
            effects: [
              { kind: "revealSite", siteId: LOUHI_CAIRN_ID },
              { kind: "setFlag", flag: "merchant.drumOnly" },
            ],
            next: "drum",
          },
          { id: "ask-news", text: lines("dialogue.merchant.askNews"), when: { kind: "not", of: DRUM_TIP }, next: "news" },
          askRaiders(),
          {
            id: "ask-farm", text: lines("dialogue.merchant.askFarm"),
            when: { kind: "merchantDirectionAvailable", destination: "farm" },
            effects: [{ kind: "revealMerchantDirection", destination: "farm" }],
            next: "farm",
          },
          ...marketQuestion({
            id: "ask-market", text: lines("dialogue.merchant.askMarket"), source: "peddler", when: TALKS_OF_MARKET,
            open: [
              {
                id: "ask-market", text: lines("dialogue.merchant.askMarket"),
                when: { kind: "all", of: [MARKET_AVAILABLE, { kind: "flag", flag: "merchant.meatGift", value: false }] },
                effects: [{ kind: "revealMerchantDirection", destination: "market" }],
                next: "market",
              },
              {
                id: "ask-market-again", text: lines("dialogue.merchant.askMarket"),
                when: { kind: "all", of: [MARKET_AVAILABLE, { kind: "flag", flag: "merchant.meatGift" }] },
                effects: [{ kind: "revealMerchantDirection", destination: "market" }],
                next: "marketReminder",
              },
            ],
          }),
          { id: "ask-goods", text: lines("dialogue.merchant.askGoods"), next: empty ? "empty" : "goods" },
          LEAVE,
        ],
      },
      greeting: { text: lines("dialogue.merchant.greeting"), choices: NEXT_TOPIC },
      drum: { text: lines("dialogue.merchant.drum"), choices: NEXT_TOPIC },
      news: { text: lines("dialogue.merchant.news"), choices: NEXT_TOPIC },
      ...raidWarningNode("merchant", NEXT_TOPIC),
      farm: { text: lines("dialogue.merchant.farm"), choices: NEXT_TOPIC },
      market: {
        text: lines("dialogue.merchant.market"),
        choices: [
          {
            id: "give-meat", text: lines("dialogue.merchant.giveMeat"),
            when: { kind: "all", of: [HAS_MEAT, { kind: "flag", flag: "merchant.meatGift", value: false }] },
            effects: [{ kind: "takeMerchantMeat" }, { kind: "setFlag", flag: "merchant.meatGift" }],
            next: "meatThanks",
          },
          { id: "decline-meat", text: lines("dialogue.merchant.declineMeat"), when: HAS_MEAT, next: "noMeatReply" },
          { id: "no-meat", text: lines("dialogue.merchant.noMeat"), when: { kind: "not", of: HAS_MEAT }, next: "noMeatReply" },
          LEAVE,
        ],
      },
      ...marketNewsNodes("peddler", NEXT_TOPIC),
      marketReminder: { text: lines("dialogue.merchant.marketReminder"), choices: NEXT_TOPIC },
      meatThanks: { text: lines("dialogue.merchant.meatThanks"), choices: NEXT_TOPIC },
      noMeatReply: { text: lines("dialogue.merchant.noMeatReply"), choices: NEXT_TOPIC },
      goods: { text: lines("dialogue.merchant.goods"), choices: NEXT_TOPIC },
      empty: { text: lines("dialogue.merchant.empty"), choices: NEXT_TOPIC },
    },
  };
}

export const MERCHANT_DIALOGUES = [merchantDialogue(false), merchantDialogue(true)];
