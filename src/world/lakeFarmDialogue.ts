// Koivurannan väki (kohtaus `lakefarm`): emäntä vaihtaa hirvenvuotia suolaan, isäntä myy hirvaansarvet, ja kumpikin
// neuvoo pelaajalle yhden tuntemattoman paikan käyntiä kohti. Lapsi vaihtaa rannalta löytämänsä pronssin rieskaan.
import type { TextKey } from "../i18n";
import { LAKE_FARM_SITE_ID, MARKET_SITE_ID, SAGE_SITE_ID } from "../map/sites";
import { marketNewsIs, marketNewsNodes, marketQuestion } from "./marketNews";
import { withWake } from "./wakeDialogue";
import type { Condition, Dialogue, DialogueChoice, DialogueNode, Effect, Rule } from "./types";

type FarmLine = Extract<TextKey, `dialogue.farm.${string}`>;
type VariedLine = { [K in FarmLine]: `${K}.3` extends FarmLine ? K : never }[FarmLine];
const lines = (key: VariedLine): readonly TextKey[] => [key, `${key}.2`, `${key}.3`];

/** Suolanassakasta luvatut hirvenvuodat. Vuota ei pinoudu, joten ne noudetaan yksi kerrallaan. */
export const LAKE_FARM_HIDES = 3;
/** Hirvaansarvien hinta lihana; suolan tuoneelle yksi pala riittää. */
export const ANTLER_MEAT_PRICE = 3;

const flag = (name: string, value = true): Condition => ({ kind: "flag", flag: `lakefarm.${name}`, value });
const all = (...of: Condition[]): Condition => ({ kind: "all", of });
const not = (of: Condition): Condition => ({ kind: "not", of });
const set = (name: string, value = true): Effect => ({ kind: "setFlag", flag: `lakefarm.${name}`, value });
const unknown = (siteId: string): Condition => not({ kind: "siteKnown", siteId });
const hasMeat = (quantity: number): Condition => ({ kind: "hasTagged", tag: "meat", quantity });

const LEAVE: DialogueChoice = { id: "leave", text: lines("dialogue.farm.leave") };
const THANKS: DialogueChoice = { id: "thanks", text: lines("dialogue.farm.thanks") };

/** Ensitervehdyksen valinnat merkitsevät tapaamisen, joten seuraava puhe on jatkoa eikä sama esittely. */
const remember = (name: string, choices: readonly DialogueChoice[]): DialogueChoice[] =>
  choices.map((c) => ({ ...c, effects: [...(c.effects ?? []), set(name)] }));

// ---------- Paikkavihjeet: yksi käyntiä kohti ----------

const PLACES = [
  { id: "market", siteId: MARKET_SITE_ID, ask: "dialogue.farm.askMarket", tell: "dialogue.farm.market", when: all(unknown(MARKET_SITE_ID), marketNewsIs("folk", "open")) },
  { id: "smithy", siteId: "smithy", ask: "dialogue.farm.askSmithy", tell: "dialogue.farm.smithy", when: unknown("smithy") },
  { id: "lakeside", siteId: SAGE_SITE_ID, ask: "dialogue.farm.askLakeside", tell: "dialogue.farm.lakeside", when: unknown(SAGE_SITE_ID) },
  { id: "sagehome", siteId: "sagehome", ask: "dialogue.farm.askSagehome", tell: "dialogue.farm.sagehome", when: unknown("sagehome") },
  { id: "archerYard", siteId: "@archerYard", ask: "dialogue.farm.askFarm", tell: "dialogue.farm.archerYard", when: unknown("@archerYard") },
  // Toinen talo tulee kysyttäväksi samalla kysymyksellä vasta, kun jousineidon talo on tiedossa.
  { id: "otherYard", siteId: "@otherYard", ask: "dialogue.farm.askFarm", tell: "dialogue.farm.otherYard", when: all(not(unknown("@archerYard")), unknown("@otherYard")) },
] as const satisfies readonly { id: string; siteId: string; ask: VariedLine; tell: VariedLine; when: Condition }[];
const SOMETHING_UNKNOWN: Condition = { kind: "any", of: PLACES.map(({ siteId }) => unknown(siteId)) };

const ASK_PLACES: DialogueChoice[] = [
  { id: "ask-places", text: lines("dialogue.farm.askPlaces"), when: all(SOMETHING_UNKNOWN, flag("tipGiven", false)), next: "places" },
  { id: "ask-places-again", text: lines("dialogue.farm.askPlaces"), when: all(SOMETHING_UNKNOWN, flag("tipGiven")), next: "oneTip" },
];
const [ASK_MARKET, ...ASK_OTHERS] = PLACES.map((p): DialogueChoice => ({
  id: `ask-${p.id}`, text: lines(p.ask), when: all(p.when, flag("tipGiven", false)),
  effects: [{ kind: "revealSite", siteId: p.siteId }, set("tipGiven")], next: `place-${p.id}`,
}));
const PLACE_NODES: Record<string, DialogueNode> = {
  places: {
    text: lines("dialogue.farm.places"),
    choices: [
      ...marketQuestion({ id: "ask-market", text: lines("dialogue.farm.askMarket"), source: "folk", when: flag("tipGiven", false), open: [ASK_MARKET] }),
      ...ASK_OTHERS,
      LEAVE,
    ],
  },
  // "Ei markkinoita nyt" ei ole paikkavihje: pelaaja saa vielä kysyä toista paikkaa.
  ...marketNewsNodes("farm", [...ASK_OTHERS, LEAVE]),
  oneTip: { text: lines("dialogue.farm.oneTip"), choices: [LEAVE] },
  ...Object.fromEntries(PLACES.map((p) => [`place-${p.id}`, { text: lines(p.tell), choices: [THANKS] }])),
};

// ---------- Emäntä ----------

const HAS_SALT: Condition = { kind: "hasItem", itemId: "salt_pouch", quantity: 1 };
const hidesTaken = (op: "<" | "=", value: number): Condition => ({ kind: "counter", counter: "lakefarm.hidesTaken", op, value });
const takeHide = (last: boolean): DialogueChoice => ({
  id: last ? "take-last-hide" : "take-hide", text: lines("dialogue.farm.takeHide"),
  when: all(flag("saltPaid"), last ? hidesTaken("=", LAKE_FARM_HIDES - 1) : hidesTaken("<", LAKE_FARM_HIDES - 1)),
  effects: [{ kind: "giveItem", itemId: "moose_hide", quantity: 1 }, { kind: "addCounter", counter: "lakefarm.hidesTaken", amount: 1 }],
  next: last ? "hidesDone" : "hides",
});
const HIDES = [takeHide(false), takeHide(true)];
const SALT: DialogueChoice[] = [
  {
    id: "pay-salt", text: lines("dialogue.farm.paySalt"), when: all(flag("saltPaid", false), HAS_SALT),
    effects: [{ kind: "takeItem", itemId: "salt_pouch", quantity: 1 }, set("saltPaid")], next: "paid",
  },
  // Suolan myyjän neuvominen kuuluu tehtävään, joten se ei kuluta käynnin paikkavihjettä.
  ...marketQuestion({
    id: "ask-salt", text: lines("dialogue.farm.askSalt"), source: "folk", when: all(flag("saltPaid", false), not(HAS_SALT)),
    open: [{
      id: "ask-salt", text: lines("dialogue.farm.askSalt"),
      when: all(flag("saltPaid", false), not(HAS_SALT), { kind: "any", of: [marketNewsIs("folk", "open"), { kind: "siteKnown", siteId: MARKET_SITE_ID }] }),
      effects: [{ kind: "revealSite", siteId: MARKET_SITE_ID }], next: "saltMarket",
    }],
  }),
];
const MISTRESS_TOPICS = [...SALT, ...HIDES, ...ASK_PLACES, LEAVE];

export const LAKE_FARM_MISTRESS_DIALOGUE: Dialogue = withWake({
  id: "lakefarm.mistress", sceneId: "lakefarm", npcId: "rantaemanta",
  intent: "Koivurannan emäntä lupaa suolanassakasta kolme hirvenvuotaa, jotka saa noutaa yksi kerrallaan. Hän neuvoo suolan myyjän ja yhden tuntemattoman paikan käyntiä kohti. Ruokavarkauden jälkeen hän puhuu muusta vasta lihapalan saatuaan.",
  entries: [
    { when: flag("robbed"), node: "robbed" },
    { when: all(flag("saltPaid"), hidesTaken("<", LAKE_FARM_HIDES)), node: "hides" },
    { when: flag("saltPaid"), node: "friend" },
    { when: flag("mistressMet"), node: "waiting" },
    { node: "first" },
  ],
  nodes: {
    first: { text: lines("dialogue.farm.mistress.first"), choices: remember("mistressMet", MISTRESS_TOPICS) },
    waiting: { text: lines("dialogue.farm.mistress.waiting"), choices: MISTRESS_TOPICS },
    saltMarket: { text: lines("dialogue.farm.saltMarket"), choices: [THANKS] },
    paid: { text: lines("dialogue.farm.mistress.paid"), choices: [...HIDES, LEAVE] },
    hides: { text: lines("dialogue.farm.mistress.hides"), choices: MISTRESS_TOPICS },
    hidesDone: { text: lines("dialogue.farm.mistress.hidesDone"), choices: [...ASK_PLACES, LEAVE] },
    friend: { text: lines("dialogue.farm.mistress.friend"), choices: [...ASK_PLACES, LEAVE] },
    robbed: {
      text: lines("dialogue.farm.mistress.robbed"),
      choices: [
        { id: "pay-meat", text: lines("dialogue.farm.payMeat"), when: hasMeat(1), effects: [{ kind: "takeTagged", tag: "meat", quantity: 1 }, set("robbed", false)], next: "forgiven" },
        LEAVE,
      ],
    },
    forgiven: { text: lines("dialogue.farm.mistress.forgiven"), choices: MISTRESS_TOPICS },
    ...PLACE_NODES,
  },
});

// ---------- Isäntä ----------

const NOT_SOLD = flag("antlersSold", false);
const GIVE_ANTLERS: Effect[] = [{ kind: "giveItem", itemId: "moose_antlers", quantity: 1 }, set("antlersSold")];
const BRONZE: Condition = { kind: "hasItem", itemId: "broken_bronze_ring_quarter", quantity: 1 };
const BUY_ANTLERS: DialogueChoice[] = [
  {
    id: "pay-one-meat", text: lines("dialogue.farm.payAntlersOneMeat"), when: all(NOT_SOLD, flag("saltPaid"), hasMeat(1)),
    effects: [{ kind: "takeTagged", tag: "meat", quantity: 1 }, ...GIVE_ANTLERS], next: "sold",
  },
  {
    id: "pay-meat", text: lines("dialogue.farm.payAntlersMeat"), when: all(NOT_SOLD, flag("saltPaid", false), hasMeat(ANTLER_MEAT_PRICE)),
    effects: [{ kind: "takeTagged", tag: "meat", quantity: ANTLER_MEAT_PRICE }, ...GIVE_ANTLERS], next: "sold",
  },
  {
    id: "pay-bronze", text: lines("dialogue.farm.payAntlersBronze"), when: all(NOT_SOLD, BRONZE),
    effects: [{ kind: "takeItem", itemId: "broken_bronze_ring_quarter", quantity: 1 }, ...GIVE_ANTLERS], next: "sold",
  },
  LEAVE,
];
const askAntlers = (friend: boolean): DialogueChoice => ({
  id: friend ? "ask-antlers-friend" : "ask-antlers", text: lines("dialogue.farm.askAntlers"), when: all(NOT_SOLD, flag("saltPaid", friend)),
  effects: [set("antlersAsked")], next: friend ? "antlersFriend" : "antlers",
});
const MASTER_TOPICS = [askAntlers(false), askAntlers(true), ...ASK_PLACES, LEAVE];

export const LAKE_FARM_MASTER_DIALOGUE: Dialogue = {
  id: "lakefarm.master", sceneId: "lakefarm", npcId: "rantaisanta",
  intent: "Koivurannan isäntä myy kerran hirvaansarvensa pronssirenkaan neljänneksestä tai kolmesta lihapalasta; suolan tuoneelle riittää yksi lihapala. Hän neuvoo yhden tuntemattoman paikan käyntiä kohti.",
  entries: [{ when: flag("masterMet"), node: "again" }, { node: "first" }],
  nodes: {
    first: { text: lines("dialogue.farm.master.first"), choices: remember("masterMet", MASTER_TOPICS) },
    again: { text: lines("dialogue.farm.master.again"), choices: MASTER_TOPICS },
    antlers: { text: lines("dialogue.farm.master.antlers"), choices: BUY_ANTLERS },
    antlersFriend: { text: lines("dialogue.farm.master.antlersFriend"), choices: BUY_ANTLERS },
    sold: { text: lines("dialogue.farm.master.sold"), choices: [THANKS] },
    ...PLACE_NODES,
  },
};

// ---------- Lapset ----------

export const LAKE_FARM_CHILD_DIALOGUE: Dialogue = {
  id: "lakefarm.child", sceneId: "lakefarm", npcId: "talonlapsi",
  intent: "Koivurannan vanhempi lapsi vaihtaa kerran rannalta löytämänsä pronssirenkaan neljänneksen rieskaan. Pala kelpaa isännälle sarvien hinnaksi.",
  entries: [{ when: flag("bronzeTraded"), node: "greet" }, { node: "find" }],
  nodes: {
    find: {
      text: lines("dialogue.farm.child.find"),
      choices: [
        {
          id: "trade-bread", text: lines("dialogue.farm.tradeBread"),
          when: all(flag("bronzeTraded", false), { kind: "hasItem", itemId: "barley_flatbread", quantity: 1 }),
          effects: [
            { kind: "takeItem", itemId: "barley_flatbread", quantity: 1 },
            { kind: "giveItem", itemId: "broken_bronze_ring_quarter", quantity: 1 }, set("bronzeTraded"),
          ],
          next: "traded",
        },
        { id: "keep-it", text: lines("dialogue.farm.keepIt") },
      ],
    },
    traded: { text: lines("dialogue.farm.child.traded"), choices: [LEAVE] },
    greet: { text: lines("dialogue.farm.child.greet"), choices: [LEAVE] },
  },
};

export const LAKE_FARM_TODDLER_DIALOGUE: Dialogue = {
  id: "lakefarm.toddler", sceneId: "lakefarm", npcId: "talonlapsi_b",
  intent: "Koivurannan nuorempi lapsi kertoo sikojen nimet. Ei vaikuta mihinkään.",
  entries: [{ node: "greet" }],
  nodes: {
    greet: { text: lines("dialogue.farm.toddler.greet"), choices: [{ id: "ask-pigs", text: lines("dialogue.farm.askPigs"), next: "pigs" }, LEAVE] },
    pigs: { text: lines("dialogue.farm.toddler.pigs"), choices: [LEAVE] },
  },
};

export const LAKE_FARM_DIALOGUES: Dialogue[] = [
  LAKE_FARM_MISTRESS_DIALOGUE, LAKE_FARM_MASTER_DIALOGUE, LAKE_FARM_CHILD_DIALOGUE, LAKE_FARM_TODDLER_DIALOGUE,
];

export const LAKE_FARM_RULES: Rule[] = [
  {
    id: "lakefarm.new-visit",
    intent: "Koivurannan väki neuvoo jokaisella käynnillä yhden uuden paikan, ei kaikkia kerralla.",
    on: { type: "scene.entered", sceneId: "lakefarm" },
    when: flag("tipGiven"),
    then: [set("tipGiven", false)],
  },
  {
    id: "lakefarm.salt-asked",
    intent: "Kun emäntä kertoo suolapulasta, tehtävä tulee lokiin.",
    on: { type: "npc.talked", npcId: "rantaemanta", sceneId: "lakefarm" },
    // Varkaudesta suuttunut emäntä ei puhu suolasta, joten silloin mitään ei vielä pyydetty.
    when: all(flag("saltAsked", false), flag("saltPaid", false), flag("robbed", false)),
    then: [set("saltAsked")],
  },
  {
    id: "lakefarm.theft-noticed",
    intent: "Jos pelaaja vie ruokaa Koivurannan pöydiltä kysymättä, emäntä huomaa sen ja haluaa lihapalan hyvitykseksi.",
    on: { type: "item.taken", takeMode: "theft", sceneId: LAKE_FARM_SITE_ID, ownerId: "rantaemanta" },
    then: [
      set("robbed"),
      { kind: "addCounter", counter: "thefts.noticed", amount: 1 },
      { kind: "message", text: "world.farm.theftNoticed", sub: "world.farm.theftNoticedSub" },
    ],
  },
];
