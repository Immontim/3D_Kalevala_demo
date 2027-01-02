// Pelin varsinainen maailmadata: säännöt ja dialogit. Tyypitettyä dataa, ei skriptiä.
// NPC:iden repliikeillä on vähintään kolme samaa tarkoittavaa muunnelmaa (`lines`), joista näytetään yksi.
import { LAKE_FARM_SITE_ID, LOUHI_CAIRN_ID } from "../map/sites";
import { ASK_DREAM, SAGE_RUNE_NODES, SMITH_RUNE_NODES, SMITH_RUNES } from "./dreamDialogue";
import { withWake } from "./wakeDialogue";
import { HOME_DIALOGUES, HOME_RULES } from "./homeDialogue";
import { LAKE_FARM_DIALOGUES, LAKE_FARM_RULES } from "./lakeFarmDialogue";
import { MARKET_GUEST_DIALOGUES, withStayQuestion } from "./marketGuestDialogue";
import type { TextKey } from "../i18n";
import { marketTradeLineKeys, type MarketTradeSpeaker } from "../marketTradeLines";
import { COUNTERS, FLAGS } from "./registry";
import { COUPLE_DIALOGUE, COUPLE_MAN_DIALOGUE, COUPLE_NEW_MEETING, WIDOW_DIALOGUE } from "./coupleDialogue";
import { TRADER_DIALOGUE, TRADER_NEW_MEETING } from "./traderDialogue";
import {
  CURSE_CHOICES_HOME, CURSE_CHOICES_LAKESIDE, CURSE_CHOICES_STONES, curseNodesHome, curseNodesLakeside, curseNodesStones,
} from "./curseDialogue";
import { ATONEMENT_ASKED, BLOOD_ENTRY, bloodNodes } from "./bloodDialogue";
import { MERCHANT_DIALOGUES } from "./merchantDialogue";
import { withUrhoGift } from "./urhoGift";
import type { Condition, Dialogue, DialogueChoice, DialogueEntry, DialogueNode, Rule, WorldData } from "./types";

const SAGE_PACK = "lakeside.sage-pack";
/** Jousineidon haava vaatii vähintään näin monta osumaa parannuslaulun kahdeksasta säkeestä (omistaja 2026-11-22). */
export const HEAL_ARCHER_HITS = 6;
/** Voimistavan laulun oppii, kun harjoituksen kahdeksasta riimusta osuu vähintään näin monta (omistaja 2026-12-08). */
export const STRENGTH_LESSON_HITS = 4;
/** Parannusyrityksiä on näin monta; viimeisen epäonnistuessa jousineito kuolee. */
export const HEAL_ARCHER_TRIES = 3;
const ARCHER_WOUNDED: Condition = {
  kind: "all",
  of: [
    { kind: "flag", flag: "archer.wounded" },
    { kind: "flag", flag: "archer.healed", value: false },
    { kind: "flag", flag: "archer.dead", value: false },
  ],
};
const HEAL_LEARNED: Condition = { kind: "flag", flag: "song.heal.learned" };
const ARCHER_CAN_BE_HEALED: Condition = { kind: "all", of: [ARCHER_WOUNDED, HEAL_LEARNED] };
const STRENGTH_LEARNED: Condition = { kind: "flag", flag: "song.strength.learned" };
const FURY_LEARNED: Condition = { kind: "flag", flag: "song.fury.learned" };
const LOUHI_GONE: Condition = { kind: "flag", flag: "louhi.banished" };
const HAS_CHARM: Condition = { kind: "hasItem", itemId: "pohja_charm", quantity: 1 };

/** Repliikki ja sen kaksi samaa tarkoittavaa muunnelmaa: avaimet `<avain>`, `<avain>.2` ja `<avain>.3`. */
type Varied = { [K in TextKey]: `${K}.2` extends TextKey ? (`${K}.3` extends TextKey ? K : never) : never }[TextKey];
const lines = (key: Varied): readonly TextKey[] => [key, `${key}.2` as TextKey, `${key}.3` as TextKey];

/** "Ei ole tältä kuulta uutta kuultu": emännän vastaus, kun kerrottavaa ei ole. Omistaja toivoi runsaasti vaihtelua. */
const NO_NEWS: readonly TextKey[] = [
  "dialogue.emanta.noNews", "dialogue.emanta.noNews.2", "dialogue.emanta.noNews.3",
  "dialogue.emanta.noNews.4", "dialogue.emanta.noNews.5", "dialogue.emanta.noNews.6",
];

/** Emäntien pöytäruoka: varkaus, sovitus kahdella jäniksellä ja ruoan pyytäminen (omistaja 2026-11-22). */
export const APPEASE_HARES = 2;
/** Todennäköisyys, että kalaa on kuunkierrolla noussut niin hyvin, että emäntä antaa sitä pyytämättä vastalahjaa. */
export const FISH_RUN_CHANCE = 0.5;
export const SMITHY_MEAT_PRICE = 8;
/** Sepän pajan karttainstanssi (sama kuin `map/placement.ts`:n `SMITHY_INSTANCE_ID`, testattu). */
export const SMITHY_SITE = "smithy";
export const SMITHY_SPEAR = "smithy.spear";
const OLD_SMITHY_GREAVES = "smithy.greaves";

type HousewifeId = "emanta" | "emanta_b";
const HOUSEHOLD = {
  emanta: { yard: "@archerYard", name: "jousineidon talon emäntä" },
  emanta_b: { yard: "@otherYard", name: "toisen talon emäntä" },
} as const;

/** Emännän pöydältä varastaminen: emäntä huomaa sen heti ja muistaa, kunnes hänet lepytetään. */
function theftRule(npc: HousewifeId): Rule {
  return {
    id: `${npc}.theft-noticed`,
    intent: `Jos pelaaja vie ruokaa pöydältä kysymättä, ${HOUSEHOLD[npc].name} huomaa sen eikä puhu muusta ennen kuin saa kaksi jänislihaa hyvitykseksi.`,
    on: { type: "item.taken", takeMode: "theft", sceneId: "yard", ownerId: npc },
    then: [
      { kind: "setFlag", flag: `${npc}.robbed` },
      { kind: "addCounter", counter: "thefts.noticed", amount: 1 },
      { kind: "message", text: "world.emanta.theftNoticed", sub: "world.emanta.theftNoticedSub" },
    ],
  };
}

/**
 * Emännän ruokadialogin palat: varkauden jälkeinen aloitus, sovitus ja ruoan pyytäminen. Kalaa on
 * joka toisena kuunkiertona noussut hyvin (`moonChance`), jolloin emäntä antaa kalat pyytämällä;
 * muuten rieskat ja kalat saa yhdellä jänislihalla.
 */
function householdFood(npc: HousewifeId, greetChoices: DialogueChoice[]): {
  entry: DialogueEntry; greet: DialogueChoice[]; nodes: Record<string, DialogueNode>;
} {
  const bread = `${HOUSEHOLD[npc].yard}.table-flatbread`;
  const fish = `${HOUSEHOLD[npc].yard}.table-dried-fish`;
  const robbed = `${npc}.robbed`;
  const shared = `${npc}.foodShared`;
  const fishOffer: Condition = {
    kind: "all",
    of: [{ kind: "moonChance", salt: `${npc}.fish`, chance: FISH_RUN_CHANCE }, { kind: "not", of: { kind: "itemTaken", instanceId: fish } }],
  };
  const tableEmpty: Condition = { kind: "all", of: [{ kind: "itemTaken", instanceId: bread }, { kind: "itemTaken", instanceId: fish }] };
  const askFood: DialogueChoice[] = [
    {
      id: "ask-food-fish",
      text: "dialogue.emanta.askFood",
      when: { kind: "all", of: [{ kind: "flag", flag: shared, value: false }, fishOffer] },
      effects: [
        { kind: "setSceneItemTakeMode", instanceId: fish, takeMode: "allowed" },
        { kind: "message", text: "world.emanta.fishAllowed" },
      ],
      next: "foodFish",
    },
    {
      id: "ask-food-meat",
      text: "dialogue.emanta.askFood",
      when: {
        kind: "all",
        of: [{ kind: "flag", flag: shared, value: false }, { kind: "not", of: fishOffer }, { kind: "not", of: tableEmpty }],
      },
      next: "foodMeat",
    },
  ];
  const greet = [...greetChoices.slice(0, -1), ...askFood, ...greetChoices.slice(-1)];
  const leave: DialogueChoice = { id: "leave", text: "dialogue.sage.leave" };
  return {
    entry: { when: { kind: "flag", flag: robbed }, node: "robbed" },
    greet,
    nodes: {
      robbed: {
        text: lines("dialogue.emanta.robbed"),
        choices: [
          {
            id: "give-hares",
            text: "dialogue.emanta.giveHares",
            when: { kind: "hasItem", itemId: "hare_meat", quantity: APPEASE_HARES },
            effects: [
              { kind: "takeItem", itemId: "hare_meat", quantity: APPEASE_HARES },
              { kind: "setFlag", flag: robbed, value: false },
            ],
            next: "appeased",
          },
          leave,
        ],
      },
      appeased: { text: lines("dialogue.emanta.appeased"), choices: greet },
      foodFish: { text: lines("dialogue.emanta.foodFish"), choices: [leave] },
      foodMeat: {
        text: lines("dialogue.emanta.foodMeat"),
        choices: [
          {
            id: "offer-hare",
            text: "dialogue.emanta.offerHare",
            when: { kind: "hasItem", itemId: "hare_meat", quantity: 1 },
            effects: [
              { kind: "takeItem", itemId: "hare_meat", quantity: 1 },
              { kind: "setSceneItemTakeMode", instanceId: bread, takeMode: "allowed" },
              { kind: "setSceneItemTakeMode", instanceId: fish, takeMode: "allowed" },
              { kind: "setFlag", flag: shared },
              { kind: "message", text: "world.emanta.foodAllowed" },
            ],
            next: "foodTraded",
          },
          { id: "no-hare", text: "dialogue.emanta.noHare" },
        ],
      },
      foodTraded: { text: lines("dialogue.emanta.foodTraded"), choices: [leave] },
    },
  };
}

export const RULES: Rule[] = [
  {
    id: "smithy.spear-taken",
    intent: "Keihään noutaminen päättää sepän lihavaihdon.",
    on: { type: "item.taken", instanceId: SMITHY_SPEAR, sceneId: "smithy", ownerId: "seppa" },
    then: [
      { kind: "setFlag", flag: "smithy.exchangeOpen", value: false },
      { kind: "setFlag", flag: "smithy.exchangeAsked", value: false },
    ],
  },
  theftRule("emanta"),
  theftRule("emanta_b"),
  ...meetingRules("emanta"),
  ...meetingRules("emanta_b"),
  {
    id: "sage.theft-noticed",
    intent: "Jos pelaaja vie tietäjän tuohikontin luvatta, siitä jää näkyvä seuraus: tietäjä muistaa sen ja puhuu siitä.",
    on: { type: "item.taken", instanceId: SAGE_PACK, takeMode: "theft", sceneId: "lakeside" },
    then: [
      { kind: "setFlag", flag: "sage.robbed" },
      { kind: "setFlag", flag: "sage.forgiven", value: false },
      { kind: "addCounter", counter: "thefts.noticed", amount: 1 },
      { kind: "message", text: "world.sage.theftNoticed", sub: "world.sage.theftNoticedSub" },
    ],
  },
  {
    id: "sage.heal-learned",
    intent: "Onnistunut verenseisautuslaulun harjoitus avaa laulun, kun rannan tietäjä on saanut pyytämänsä vastikkeen.",
    on: { type: "song.performed", songId: "heal", context: "lesson", success: true, sceneId: "lakeside" },
    when: { kind: "all", of: [{ kind: "flag", flag: "sage.healPaid" }, { kind: "not", of: HEAL_LEARNED }] },
    then: [
      { kind: "setFlag", flag: "song.heal.learned" },
      { kind: "message", text: "song.lesson.healLearned", sub: "song.lesson.healLearnedSub" },
    ],
  },

  {
    id: "sagehome.heal-learned", intent: "Metsän tietäjä opettaa verenseisautuksen maksetun harjoituksen onnistuessa.",
    on: { type: "song.performed", songId: "heal", context: "lesson", success: true, sceneId: "sagehome" },
    when: { kind: "all", of: [{ kind: "flag", flag: "sagehome.healPaid" }, { kind: "not", of: HEAL_LEARNED }] },
    then: [{ kind: "setFlag", flag: "song.heal.learned" }, { kind: "message", text: "song.lesson.healLearned", sub: "song.lesson.healLearnedSub" }],
  },
  {
    id: "sage.song-learned",
    intent: "Uhrin jälkeen harjoitus opettaa Pohjolan unen. Loitsijan paikka on selvitettävä erikseen.",
    on: { type: "song.performed", songId: "sleep", context: "lesson", success: true, sceneId: "lakeside" },
    when: {
      kind: "all", of: [
        { kind: "flag", flag: "song.sleep.learned", value: false },
        { kind: "flag", flag: "sage.charmSeen" },
        { kind: "flag", flag: "offering.made" },
      ],
    },
    then: [
      { kind: "setFlag", flag: "song.sleep.learned" },
      { kind: "message", text: "song.lesson.learned", sub: "song.lesson.learnedSub" },
    ],
  },
  {
    id: "sagehome.bronze-spent",
    intent: "Kun voimistavan laulun harjoitus alkaa käräjäkivillä, kivelle laskettu pronssi on käytetty: uusi yritys vaatii uuden pronssin.",
    on: { type: "song.lessonStarted", songId: "strength", sceneId: "sagehome" },
    then: [
      { kind: "addCounter", counter: "sagehome.bronzePieces", amount: -4 },
      // Kesken jäänyt laulu on epäonnistunut yritys; onnistuminen poistaa merkinnän.
      { kind: "setFlag", flag: "sagehome.lessonFailed" },
    ],
  },
  {
    id: "sagehome.strength-learned",
    intent: "Kun harjoituslaulussa osuu vähintään neljä riimua, pelaaja oppii voimistavan laulun neljänteen laulupaikkaan.",
    on: { type: "song.performed", songId: "strength", context: "lesson", minHits: STRENGTH_LESSON_HITS, sceneId: "sagehome" },
    when: { kind: "not", of: STRENGTH_LEARNED },
    then: [
      { kind: "setFlag", flag: "song.strength.learned" },
      { kind: "setFlag", flag: "sagehome.lessonFailed", value: false },
      { kind: "message", text: "song.lesson.strengthLearned", sub: "song.lesson.strengthLearnedSub" },
    ],
  },
  {
    id: "sagehome.strength-failed",
    intent: "Jos harjoituslaulussa osuu alle neljä riimua, laulu ei tartu, ja pelaaja kuulee pronssin kuluneen.",
    on: { type: "song.performed", songId: "strength", context: "lesson", maxHits: STRENGTH_LESSON_HITS - 1, sceneId: "sagehome" },
    then: [
      { kind: "setFlag", flag: "sagehome.lessonFailed" },
      { kind: "message", text: "song.lesson.strengthFailed", sub: "song.lesson.strengthFailedSub" },
    ],
  },
  {
    id: "sagehome.fury-learned",
    intent: "Kun Louhi on karkotettu ja harjoituslaulu onnistuu, pelaaja oppii Vihan Vimman viidenteen laulupaikkaan. Opetus ei maksa mitään.",
    on: { type: "song.performed", songId: "fury", context: "lesson", success: true, sceneId: "sagehome" },
    when: { kind: "all", of: [{ kind: "flag", flag: "louhi.banished" }, { kind: "not", of: FURY_LEARNED }] },
    then: [
      { kind: "setFlag", flag: "song.fury.learned" },
      { kind: "setFlag", flag: "sagehome.furyFresh" },
      { kind: "message", text: "song.lesson.furyLearned", sub: "song.lesson.furyLearnedSub" },
    ],
  },
  {
    id: "sage.offering-awaited",
    intent: "Kun pelaaja lähtee rannalta sen jälkeen, kun tietäjä on vaatinut uhrin, tietäjä kysyy seuraavalla käynnillä, onko uhrit toimitettu.",
    on: { type: "npc.leftBehind", npcId: "tietaja", sceneId: "lakeside" },
    when: { kind: "flag", flag: "sage.offeringAsked" },
    then: [{ kind: "setFlag", flag: "sage.offeringAwaited" }],
  },
  {
    id: "campaign.victory",
    intent: "Kun sisko on vapautettu pääleiristä, kampanja on voitettu: päivät ja tutkittu kartta kirjataan loppuruutua varten.",
    on: { type: "battle.won", sceneId: "raidercamp" },
    when: { kind: "flag", flag: "campaign.won", value: false },
    then: [{ kind: "recordVictory" }],
  },
  {
    id: "player.death-counted",
    intent: "Jokainen sankarin kaatuminen taistelussa lasketaan loppuruudun tilastoon (ei rankaise muuten).",
    on: { type: "player.died" },
    then: [{ kind: "addCounter", counter: "player.deaths", amount: 1 }],
  },
  {
    id: "archer.met",
    intent: "Kun pelaaja puhuu jousineidolle, loki muistaa tapaamisen ja haavoittuneena pyydetyn avun.",
    on: { type: "npc.talked", npcId: "jousineito", sceneId: "yard" },
    then: [{ kind: "setFlag", flag: "archer.met" }],
  },
  {
    id: "archer.help-heard",
    intent: "Haavan avunpyyntö näkyy lokissa siitä lähtien, kun haavoittunut jousineito on kohdattu.",
    on: { type: "npc.talked", npcId: "jousineito", sceneId: "yard" },
    when: ARCHER_WOUNDED,
    then: [{ kind: "setFlag", flag: "archer.helpHeard" }],
  },
  {
    id: "archer.healed",
    intent: "Kun pelaaja laulaa parannuslaulun loukkaantuneen jousineidon kuuluvilla pihassa ja vähintään kuusi säettä kahdeksasta osuu, jousineito paranee ja nousee seisomaan.",
    on: { type: "song.performed", songId: "heal", context: "cast", success: true, minHits: HEAL_ARCHER_HITS, sceneId: "yard", nearNpcId: "jousineito" },
    when: ARCHER_CAN_BE_HEALED,
    then: [
      { kind: "setFlag", flag: "archer.healed" },
      { kind: "setNpcState", npcId: "jousineito", state: "healed" },
      { kind: "message", text: "world.archer.healed", sub: "world.archer.healedSub" },
    ],
  },
  {
    id: "archer.died-song",
    intent: "Kolmas liian heikko parannuslaulu ei pidätä jousineidon henkeä: hän kuolee vuoteelleen, eikä miekkaa voi enää saada.",
    on: { type: "song.performed", songId: "heal", context: "cast", maxHits: HEAL_ARCHER_HITS - 1, sceneId: "yard", nearNpcId: "jousineito" },
    when: { kind: "all", of: [ARCHER_CAN_BE_HEALED, { kind: "counter", counter: "archer.healFails", op: ">=", value: HEAL_ARCHER_TRIES - 1 }] },
    then: [
      { kind: "addCounter", counter: "archer.healFails", amount: 1 },
      { kind: "setFlag", flag: "archer.dead" },
      { kind: "setNpcState", npcId: "jousineito", state: "dead" },
      { kind: "message", text: "world.archer.died", sub: "world.archer.diedSub" },
    ],
  },
  {
    id: "archer.heal-failed-second",
    intent: "Toinen liian heikko parannuslaulu: jousineito heikkenee, ja pelaaja kuulee, että yritys on enää yksi.",
    on: { type: "song.performed", songId: "heal", context: "cast", maxHits: HEAL_ARCHER_HITS - 1, sceneId: "yard", nearNpcId: "jousineito" },
    when: { kind: "all", of: [ARCHER_CAN_BE_HEALED, { kind: "counter", counter: "archer.healFails", op: "=", value: 1 }] },
    then: [
      { kind: "addCounter", counter: "archer.healFails", amount: 1 },
      { kind: "message", text: "world.archer.songFailed", sub: "world.archer.lastTry" },
    ],
  },
  {
    id: "archer.heal-failed-first",
    intent: "Ensimmäinen liian heikko parannuslaulu (alle kuusi osumaa kahdeksasta) ei paranna jousineitoa; pelaaja kuulee, mitä haava vaatii.",
    on: { type: "song.performed", songId: "heal", context: "cast", maxHits: HEAL_ARCHER_HITS - 1, sceneId: "yard", nearNpcId: "jousineito" },
    when: { kind: "all", of: [ARCHER_CAN_BE_HEALED, { kind: "counter", counter: "archer.healFails", op: "=", value: 0 }] },
    then: [
      { kind: "addCounter", counter: "archer.healFails", amount: 1 },
      { kind: "message", text: "world.archer.songFailed", sub: "world.archer.needsHits" },
    ],
  },
  {
    id: "archer.died-left",
    intent: "Jos parannuslaulun oppinut pelaaja lähtee pihasta parantamatta jousineitoa, hän kuolee poissa ollessa.",
    on: { type: "npc.leftBehind", npcId: "jousineito", sceneId: "yard" },
    when: ARCHER_CAN_BE_HEALED,
    then: [{ kind: "setFlag", flag: "archer.dead" }],
  },
  {
    id: "louhi.banished",
    intent: "Kun pelaaja laulaa Pohjolan unen onnistuneesti kalmistolla Louhen kuuluvilla, Louhi vaipuu uneen ja poistuu, ja vainolaisten leiri paljastuu kartalle. Epäonnistunut yritys ei rankaise.",
    on: { type: "song.performed", songId: "sleep", context: "cast", success: true, sceneId: "cairnfield", nearNpcId: "louhi" },
    when: { kind: "flag", flag: "louhi.banished", value: false },
    then: [
      { kind: "setFlag", flag: "louhi.banished" },
      { kind: "revealSite", siteId: "camp" },
      { kind: "removeNpc", npcId: "louhi" },
      { kind: "message", text: "world.louhi.banished" },
    ],
  },
];

/** Uhrikalmiston kuppikivelle vietävä lihamäärä (omistaja 2026-11-22). */
export const OFFERING_MEAT = 2;
const SLEEP_LEARNED: Condition = { kind: "flag", flag: "song.sleep.learned" };
const NOT_LEARNED: Condition = { kind: "not", of: SLEEP_LEARNED };
const OFFERING_MADE: Condition = { kind: "flag", flag: "offering.made" };
const OFFERING_ASKED: Condition = { kind: "flag", flag: "sage.offeringAsked" };
const CHARM_SEEN: Condition = { kind: "flag", flag: "sage.charmSeen" };
const HAS_ANTLERS: Condition = { kind: "hasItem", itemId: "moose_antlers", quantity: 1 };
const CAIRN_KNOWN: Condition = { kind: "siteKnown", siteId: LOUHI_CAIRN_ID };
const KNOWS_LOUHI: Condition = {
  kind: "all", of: [CAIRN_KNOWN, { kind: "flag", flag: "merchant.drumOnly", value: false }],
};
// Vanhassa tallennuksessa noitakalun näyttänyt kuuli jo laulun nimen.
const BEFORE_OFFERING: Condition = { kind: "all", of: [
  CHARM_SEEN, NOT_LEARNED, { kind: "not", of: OFFERING_ASKED }, { kind: "not", of: OFFERING_MADE },
] };
const NEEDS_ADVICE: Condition = { kind: "flag", flag: "sage.advicePending" };
const ASK_ADVICE: DialogueChoice[] = [
  {
    id: "tell-louhi", text: lines("dialogue.sage.tellLouhi"),
    when: { kind: "all", of: [BEFORE_OFFERING, NEEDS_ADVICE, KNOWS_LOUHI] },
    effects: [{ kind: "setFlag", flag: "sage.advicePending", value: false }],
    next: "sleepLouhi",
  },
  {
    id: "ask-spell", text: lines("dialogue.sage.askSpell"),
    when: { kind: "all", of: [BEFORE_OFFERING, NEEDS_ADVICE, { kind: "not", of: KNOWS_LOUHI }] },
    effects: [{ kind: "setFlag", flag: "sage.advicePending", value: false }],
    next: "sleepSpell",
  },
];
// Uhripaikka on eri kalmisto kuin loitsijan asuinpaikka.
const ASK_SONG: DialogueChoice[] = [
  {
    id: "ask-song",
    text: "dialogue.sage.askSong",
    when: { kind: "all", of: [BEFORE_OFFERING, { kind: "not", of: NEEDS_ADVICE }] },
    effects: [
      { kind: "setFlag", flag: "sage.offeringAsked" },
      { kind: "revealSite", siteId: "cairn-b" },
    ],
    next: "offeringDemand",
  },
  { id: "ask-song-taught", text: "dialogue.sage.askSong", when: { kind: "all", of: [CHARM_SEEN, NOT_LEARNED, OFFERING_MADE] }, next: "songIntro" },
];
const GIVE_CHARM: DialogueChoice = {
  id: "give-charm", text: lines("dialogue.sage.giveCharm"),
  when: HAS_CHARM,
  effects: [
    { kind: "takeItem", itemId: "pohja_charm", quantity: 1 },
    { kind: "setFlag", flag: "sage.charmSeen" },
    { kind: "setFlag", flag: "sage.advicePending" },
  ],
  next: "charm",
};
const healingKnown: Condition = { kind: "all", of: [ARCHER_WOUNDED, { kind: "any", of: [
  { kind: "flag", flag: "archer.helpHeard" }, { kind: "flag", flag: "emanta.healerDirected" },
] }] };
function healingChoices(home = false): DialogueChoice[] {
  const paid: Condition = { kind: "flag", flag: home ? "sagehome.healPaid" : "sage.healPaid" };
  const salt: Condition = { kind: "flag", flag: "healing.lakesideSalt", value: !home };
  return [true, false].flatMap((urgent) => [true, false].flatMap((isPaid) => [true, false].flatMap((isSalt) => (isPaid || isSalt ? [false] : [true, false]).map((hunt): DialogueChoice => ({
    id: `${urgent ? "ask-heal" : "ask-other-songs"}${isSalt ? "-salt" : ""}${isPaid ? "-paid" : ""}${hunt ? "-find-bull" : ""}`,
    text: lines(urgent ? "dialogue.sage.askHeal" : "dialogue.sage.askOtherSongs"),
    when: { kind: "all", of: [{ kind: "not", of: HEAL_LEARNED }, urgent ? healingKnown : { kind: "not", of: healingKnown },
      isPaid ? paid : { kind: "not", of: paid }, isSalt ? salt : { kind: "not", of: salt },
      ...(isPaid || isSalt ? [] : [hunt ? { kind: "not" as const, of: HAS_ANTLERS } : HAS_ANTLERS])] },
    effects: [{ kind: "setFlag", flag: home ? "sagehome.healAsked" : "sage.healAsked" },
      ...(!isPaid ? (isSalt ? [] : hunt ? [{ kind: "revealEsker" as const, guaranteedBull: true }] : []) : [])],
    next: isPaid ? "healIntro" : isSalt ? "saltDemand" : hunt ? "healHunt" : "healDemand",
  })))));
}
/** Sarvet voi myös ostaa: tietäjä neuvoo Koivurantaan, kunnes pelaaja tuntee talon. */
const ASK_ANTLER_SELLER: DialogueChoice = {
  id: "ask-antler-seller", text: lines("dialogue.sage.askAntlerSeller"),
  when: { kind: "all", of: [{ kind: "not", of: HAS_ANTLERS }, { kind: "not", of: { kind: "siteKnown", siteId: LAKE_FARM_SITE_ID } }] },
  effects: [{ kind: "revealSite", siteId: LAKE_FARM_SITE_ID }], next: "antlerSeller",
};
function healingNodes(home = false): Record<string, DialogueNode> {
  const paid = home ? "sagehome.healPaid" : "sage.healPaid";
  const notPaid: Condition = { kind: "flag", flag: paid, value: false };
  return {
    healDemand: { text: lines("dialogue.sage.healDemand"), choices: [
      { id: "pay-antlers", text: lines("dialogue.sage.payAntlers"), when: { kind: "all", of: [HAS_ANTLERS, notPaid] },
        effects: [{ kind: "takeItem", itemId: "moose_antlers", quantity: 1 }, { kind: "setFlag", flag: paid }], next: "healIntro" },
      { id: "ask-bull", text: lines("dialogue.sage.askBull"), when: { kind: "all", of: [{ kind: "not", of: HAS_ANTLERS }, notPaid] },
        effects: [{ kind: "revealEsker", guaranteedBull: true }], next: "bull" }, ASK_ANTLER_SELLER, LEAVE,
    ] },
    bull: { text: lines("dialogue.sage.bull"), choices: [ASK_ANTLER_SELLER, LEAVE] },
    healHunt: { text: lines("dialogue.sage.healHunt"), choices: [ASK_ANTLER_SELLER, LEAVE] },
    antlerSeller: { text: lines("dialogue.sage.antlerSeller"), choices: [LEAVE] },
    saltDemand: { text: lines("dialogue.sage.saltDemand"), choices: [
      { id: "pay-salt", text: lines("dialogue.sage.paySalt"), when: { kind: "all", of: [{ kind: "hasItem", itemId: "salt_pouch", quantity: 1 }, notPaid] },
        effects: [{ kind: "takeItem", itemId: "salt_pouch", quantity: 1 }, { kind: "setFlag", flag: paid }], next: "healIntro" },
      { id: "ask-salt-market", text: lines("dialogue.sage.askSaltMarket"), next: "saltMarket" }, LEAVE,
    ] },
    saltMarket: { text: lines("dialogue.sage.saltMarket"), choices: [LEAVE] },
    healIntro: { text: lines("dialogue.sage.healIntro"), choices: [
      { id: "ready-heal", text: lines("dialogue.sage.readyHeal"), when: { kind: "flag", flag: paid }, effects: [{ kind: "startSongLesson", songId: "heal" }] }, LEAVE,
    ] },
  };
}
/** Tietäjältä pyydettävä apu: parannuslaulu ja kirouksen poisto. */
const ASK_HELP = [ASK_DREAM, ...healingChoices(), ...CURSE_CHOICES_LAKESIDE];
const SAGE_QUEST_CHOICES = [GIVE_CHARM, ...ASK_ADVICE, ...ASK_SONG, ...ASK_HELP];
const LEAVE: DialogueChoice = { id: "leave", text: "dialogue.sage.leave" };
const LESSON_CHOICES: DialogueChoice[] = [
  { id: "ready", text: "dialogue.sage.ready", effects: [{ kind: "startSongLesson", songId: "sleep" }] },
  { id: "leave", text: "dialogue.sage.leave" },
];
const NO_BACKPACK: Condition = { kind: "not", of: { kind: "hasBackpack" } };
const PACK_FREE: Condition = {
  kind: "all", of: [NO_BACKPACK, { kind: "flag", flag: "sage.permission", value: false }, { kind: "not", of: { kind: "itemTaken", instanceId: SAGE_PACK } }],
};
const ASK_PACK: DialogueChoice = {
  id: "ask-pack", when: PACK_FREE,
  text: "dialogue.sage.askPack",
  effects: [
    { kind: "setFlag", flag: "sage.permission" },
    { kind: "setSceneItemTakeMode", instanceId: SAGE_PACK, takeMode: "allowed" },
  ],
  next: "granted",
};

const AFTER_SLEEP = [ASK_PACK, GIVE_CHARM, ...ASK_HELP, LEAVE];

export const SAGE_DIALOGUE: Dialogue = {
  id: "sage.lakeside",
  sceneId: "lakeside",
  npcId: "tietaja",
  intent: "Tietäjä opettaa Pohjolan unen saatuaan noitakalun ja lihauhrin jälkeen. Verenseisautuslaulun vastikkeeksi hän pyytää pelikohtaisen arvonnan mukaan joko sarvet tai suolaa ja neuvoo niiden hankintaan. Tuohikonttia saa pyytää vain ilman reppua. Kirotun hän vapauttaa suolanassakkaa vastaan. Verenhimoiselle hän neuvoo ensin sovitusuhrin.",
  entries: [
    { when: { kind: "flag", flag: "sage.robbed" }, node: "robbed" },
    BLOOD_ENTRY,
    { when: { kind: "all", of: [LOUHI_GONE, SLEEP_LEARNED] }, node: "louhiGone" },
    { when: { kind: "all", of: [SLEEP_LEARNED, KNOWS_LOUHI] }, node: "taughtKnown" },
    { when: { kind: "all", of: [SLEEP_LEARNED, CAIRN_KNOWN] }, node: "taughtDrum" },
    { when: SLEEP_LEARNED, node: "taught" },
    {
      when: { kind: "all", of: [CHARM_SEEN, { kind: "flag", flag: "sage.offeringAwaited" }, { kind: "flag", flag: "sage.offeringConfirmed", value: false }] },
      node: "askOffering",
    },
    { when: { kind: "flag", flag: "sage.forgiven" }, node: "forgiven" },
    {
      when: { kind: "all", of: [NO_BACKPACK, { kind: "flag", flag: "sage.permission" }, { kind: "not", of: { kind: "itemTaken", instanceId: SAGE_PACK } }] },
      node: "granted",
    },
    { when: PACK_FREE, node: "greet" },
    { node: "welcome" },
  ],
  nodes: {
    greet: {
      text: lines("dialogue.sage.greet"),
      choices: [ASK_PACK, ...SAGE_QUEST_CHOICES, LEAVE],
    },
    granted: { text: lines("dialogue.sage.granted"), choices: [...SAGE_QUEST_CHOICES, { id: "thanks", text: "dialogue.sage.thanks" }] },
    welcome: { text: lines("dialogue.sage.welcome"), choices: [...SAGE_QUEST_CHOICES, LEAVE] },
    charm: { text: lines("dialogue.sage.charm"), choices: [...SAGE_QUEST_CHOICES, LEAVE] },
    sleepLouhi: { text: lines("dialogue.sage.sleepLouhi"), choices: [...ASK_SONG, LEAVE] },
    sleepSpell: { text: lines("dialogue.sage.sleepSpell"), choices: [...ASK_SONG, LEAVE] },
    ...SAGE_RUNE_NODES,
    ...healingNodes(),
    ...curseNodesLakeside(LEAVE),
    ...bloodNodes(LEAVE),
    songIntro: { text: lines("dialogue.sage.songIntro"), choices: LESSON_CHOICES },
    offeringDemand: { text: lines("dialogue.sage.offeringDemand"), choices: [{ id: "leave", text: "dialogue.sage.willDo" }] },
    askOffering: {
      text: lines("dialogue.sage.askOffering"),
      choices: [
        {
          id: "offering-done",
          text: "dialogue.sage.offeringDone",
          when: OFFERING_MADE,
          effects: [{ kind: "setFlag", flag: "sage.offeringConfirmed" }],
          next: "offeringThanks",
        },
        { id: "offering-not-yet", text: "dialogue.sage.offeringNotYet", when: { kind: "not", of: OFFERING_MADE }, next: "offeringPending" },
        ASK_PACK,
        GIVE_CHARM,
        ...ASK_HELP,
        { id: "leave", text: "dialogue.sage.leave" },
      ],
    },
    offeringThanks: { text: lines("dialogue.sage.offeringThanks"), choices: LESSON_CHOICES },
    offeringPending: { text: lines("dialogue.sage.offeringPending"), choices: [...ASK_HELP, LEAVE] },
    taught: { text: lines("dialogue.sage.taught"), choices: AFTER_SLEEP },
    taughtDrum: { text: lines("dialogue.sage.taughtDrum"), choices: AFTER_SLEEP },
    taughtKnown: { text: lines("dialogue.sage.taughtKnown"), choices: AFTER_SLEEP },
    louhiGone: {
      text: lines("dialogue.sage.louhiGone"),
      choices: [
        {
          id: "ask-fury", text: lines("dialogue.sage.askFury"), when: { kind: "not", of: FURY_LEARNED },
          effects: [{ kind: "setFlag", flag: "sage.furyTold" }, { kind: "revealSite", siteId: "sagehome" }],
          next: "furyHint",
        },
        ASK_PACK,
        GIVE_CHARM,
        ...ASK_HELP,
        LEAVE,
      ],
    },
    furyHint: { text: lines("dialogue.sage.furyHint"), choices: [LEAVE] },
    robbed: {
      text: lines("dialogue.sage.robbed"),
      choices: [
        {
          id: "apologize",
          text: "dialogue.sage.apologize",
          effects: [
            { kind: "setFlag", flag: "sage.robbed", value: false },
            { kind: "setFlag", flag: "sage.forgiven" },
          ],
          next: "forgiven",
        },
        { id: "leave", text: "dialogue.sage.leave" },
      ],
    },
    forgiven: { text: lines("dialogue.sage.forgiven"), choices: [...SAGE_QUEST_CHOICES, { id: "thanks", text: "dialogue.sage.thanks" }] },
  },
};

/** Nuolipyynnön raja: neito auttaa vain, kun nuolia on enintään näin monta (omistaja 2026-11-29). */
export const ARCHER_ARROW_ASK_MAX = 5;
/** Neidon kerran antamat nuolet. */
export const ARCHER_ARROW_GIFT = 5;
const ARCHER_HEALTHY: Condition = {
  kind: "all", of: [
    { kind: "not", of: ARCHER_WOUNDED },
    { kind: "flag", flag: "archer.healed", value: false },
    { kind: "flag", flag: "archer.dead", value: false },
  ],
};

/** Terve tai parannettu neito antaa kerran nuolia ja neuvoo tarvittaessa pajan paikan. */
const ARCHER_ARROW_TALK: DialogueChoice[] = [
  {
    id: "ask-arrows",
    text: lines("dialogue.archer.askArrows"),
    when: {
      kind: "all",
      of: [
        { kind: "flag", flag: "archer.arrowsGiven", value: false },
        { kind: "not", of: { kind: "hasItem", itemId: "arrow", quantity: ARCHER_ARROW_ASK_MAX + 1 } },
      ],
    },
    effects: [
      { kind: "giveItem", itemId: "arrow", quantity: ARCHER_ARROW_GIFT },
      { kind: "setFlag", flag: "archer.arrowsGiven" },
      { kind: "message", text: "world.archer.arrows", sub: "world.archer.arrowsSub" },
    ],
    next: "arrows",
  },
  {
    id: "ask-smithy",
    text: lines("dialogue.archer.askSmithy"),
    when: {
      kind: "all",
      of: [
        { kind: "any", of: [ARCHER_HEALTHY, { kind: "flag", flag: "archer.arrowsGiven" }] },
        { kind: "flag", flag: "archer.toldSmithy", value: false },
        { kind: "not", of: { kind: "siteKnown", siteId: SMITHY_SITE } },
      ],
    },
    effects: [
      { kind: "setFlag", flag: "archer.toldSmithy" },
      { kind: "revealSite", siteId: SMITHY_SITE },
    ],
    next: "smithy",
  },
  {
    id: "talk-more",
    text: lines("dialogue.archer.talkMore"),
    when: {
      kind: "all",
      of: [{ kind: "flag", flag: "archer.arrowsGiven" }, { kind: "flag", flag: "archer.toldFletcher", value: false }],
    },
    next: "fletcherOffer",
  },
];
const ARCHER_ESKER: DialogueChoice = {
  id: "ask-esker", text: lines("dialogue.archer.askEsker"),
  when: { kind: "all", of: [ARCHER_HEALTHY, { kind: "flag", flag: "archer.toldEsker", value: false }] },
  effects: [{ kind: "revealEsker" }, { kind: "setFlag", flag: "archer.toldEsker" }],
  next: "esker",
};
const ASK_SMITHY_WOUNDED: DialogueChoice = {
  id: "send-word", text: lines("dialogue.archer.sendWord"),
  when: { kind: "all", of: [
    { kind: "flag", flag: "smithy.salliToldArcherYard" },
    { kind: "flag", flag: "archer.wordSent", value: false },
  ] },
  effects: [{ kind: "revealSite", siteId: SMITHY_SITE }, { kind: "setFlag", flag: "archer.wordSent" }],
  next: "sendWord",
};
const ARCHER_WOUNDED_CHOICES = [ASK_SMITHY_WOUNDED, LEAVE];
const ARCHER_SOCIAL_CHOICES = [...ARCHER_ARROW_TALK, ARCHER_ESKER, LEAVE];

/**
 * Haavan saatuaan neito tarvitsee parannuslaulua (6/8 osumaa, kolme yritystä).
 * Parannuttuaan hän antaa taivaanrautamiekan.
 */
export const ARCHER_DIALOGUE: Dialogue = {
  id: "archer.yard",
  sceneId: "yard",
  npcId: "jousineito",
  intent: "Terve neito kehuu taitojaan, neuvoo pajan ja hirviapajan sekä antaa kerran nuolia. Haavoittuneena hän pyytää apua ja voi lähettää terveiset kisällille, jos pelaaja on kysynyt hänestä kisälliltä. Parannettuna hän antaa taivaanrautamiekan ja puhuu taas arkisista asioista.",
  entries: [
    { when: { kind: "flag", flag: "archer.gaveSword" }, node: "after" },
    { when: { kind: "flag", flag: "archer.healed" }, node: "reward" },
    { when: { kind: "all", of: [ARCHER_CAN_BE_HEALED, { kind: "counter", counter: "archer.healFails", op: ">=", value: 1 }] }, node: "fading" },
    { when: ARCHER_CAN_BE_HEALED, node: "healUrgent" },
    { when: ARCHER_WOUNDED, node: "wounded" },
    { node: "healthy" },
  ],
  nodes: {
    healthy: { text: lines("dialogue.archer.healthy"), choices: ARCHER_SOCIAL_CHOICES },
    wounded: {
      text: lines("dialogue.archer.wounded"),
      choices: ARCHER_WOUNDED_CHOICES,
    },
    healUrgent: { text: lines("dialogue.archer.healUrgent"), choices: ARCHER_WOUNDED_CHOICES },
    fading: {
      text: lines("dialogue.archer.fading"),
      choices: ARCHER_WOUNDED_CHOICES,
    },
    sendWord: { text: lines("dialogue.archer.wordForSmith"), choices: [LEAVE] },
    reward: {
      text: lines("dialogue.archer.reward"),
      choices: [
        {
          id: "take",
          text: "dialogue.archer.take",
          effects: [
            { kind: "giveItem", itemId: "sky_iron_sword", quantity: 1 },
            { kind: "setFlag", flag: "archer.gaveSword" },
            { kind: "message", text: "world.archer.sword", sub: "world.archer.swordSub" },
          ],
        },
        { id: "leave", text: "dialogue.sage.leave" },
      ],
    },
    after: { text: lines("dialogue.archer.after"), choices: ARCHER_SOCIAL_CHOICES },
    arrows: { text: lines("dialogue.archer.arrows"), choices: ARCHER_SOCIAL_CHOICES },
    smithy: { text: lines("dialogue.archer.smithy"), choices: ARCHER_SOCIAL_CHOICES },
    esker: { text: lines("dialogue.archer.esker"), choices: ARCHER_SOCIAL_CHOICES },
    fletcherOffer: {
      text: lines("dialogue.archer.fletcherOffer"),
      choices: [
        {
          id: "hear-fletcher",
          text: lines("dialogue.archer.hearFletcher"),
          effects: [{ kind: "setFlag", flag: "archer.toldFletcher" }],
          next: "fletcher",
        },
        { id: "leave", text: lines("dialogue.archer.notNow") },
      ],
    },
    fletcher: { text: lines("dialogue.archer.fletcher"), choices: ARCHER_SOCIAL_CHOICES },
  },
};

/** Kysymys uutisista: sama sanamuoto molemmille emännille. */
const ASK_NEWS_TEXT: TextKey = "dialogue.emanta.askNews";

/** Emännät neuvovat yhteensä yhden apajan kuussa. */
const HUNT_TIP_AVAILABLE: Condition = {
  kind: "all",
  of: [{ kind: "unknownHuntGround", eskerChance: 0.25 }, { kind: "not", of: { kind: "sameMoon", counter: "emanta.huntTipMoon" } }],
};
const RUMOR_TOLD: Condition = { kind: "flag", flag: "rumor.heard" };
const FIRST_RAIDER_TIP: Condition = { kind: "flag", flag: "raiders.firstGiven" };
function raiderTipChoice(npcId: HousewifeId | "urho", second: boolean, afterRumor = false): DialogueChoice {
  return {
    id: second ? "ask-second-camp" : "ask-first-camp",
    text: lines(second ? "dialogue.raiders.askSecond" : "dialogue.raiders.askFirst"),
    when: {
      kind: "all",
      of: [
        ...(afterRumor ? [RUMOR_TOLD] : []),
        second ? FIRST_RAIDER_TIP : { kind: "not", of: FIRST_RAIDER_TIP },
        { kind: "raiderTipAvailable", npcId },
      ],
    },
    effects: [{ kind: "revealRaiderCamp", npcId }],
    next: second ? "secondCamp" : "firstCamp",
  };
}

/**
 * Emännän tapaaminen muistetaan käynnin yli: puhe merkitsee `<npc>.greeted`, ja kun sankari lähtee
 * pihasta (`npc.leftBehind`), emäntä on tavattu (`<npc>.met`). Saman käynnin uusi puhe on yhä ensitapaaminen.
 */
function meetingRules(npc: HousewifeId): Rule[] {
  return [
    {
      id: `${npc}.greeted`,
      intent: `Kun pelaaja puhuu ${HOUSEHOLD[npc].name.replace("emäntä", "emännälle")}, siitä jää merkintä tätä käyntiä varten.`,
      on: { type: "npc.talked", npcId: npc, sceneId: "yard" },
      then: [{ kind: "setFlag", flag: `${npc}.greeted` }],
    },
    {
      id: `${npc}.met`,
      intent: `Kun pelaaja lähtee pihasta puhuttuaan emännälle, ${HOUSEHOLD[npc].name} muistaa hänet seuraavalla käynnillä ("taas tapaamme").`,
      on: { type: "npc.leftBehind", npcId: npc, sceneId: "yard" },
      when: { kind: "flag", flag: `${npc}.greeted` },
      then: [{ kind: "setFlag", flag: `${npc}.met` }],
    },
  ];
}

/**
 * Emäntä (`emanta` jousineidon talossa, `emanta_b` toisessa). Kumpi tahansa kertoo huhun vainolaisista,
 * jos sitä ei ole vielä kuultu (yksi huhu emäntien kesken); sen jälkeen kumpi tahansa neuvoo kerran
 * kuunkierrossa apajan. Tervehdys riippuu tapaamisesta ja jousineidosta. Jousineidon talon emäntä
 * kertoo kuolleesta neidosta. Ruoka ja varkaus: `householdFood`.
 */
function housewifeDialogue(npc: HousewifeId): Dialogue {
  const archerHouse = npc === "emanta";
  const met: Condition = { kind: "flag", flag: `${npc}.met` };
  const firstCamp = raiderTipChoice(npc, false);
  const secondCamp = raiderTipChoice(npc, true);
  /** Tyhjän leirin jälkeen vihjeen antaja neuvoo kysymään toisen talon väeltä. */
  const emptyCampChoice = (id: string, next: string, also: [flag: string, value: boolean][]): DialogueChoice => ({
    id, text: lines("dialogue.raiders.askEmpty"), next,
    when: {
      kind: "all", of: [
        { kind: "flag", flag: "raiders.emptyVisited" },
        { kind: "flag", flag: "raiders.firstOccupied", value: false },
        { kind: "flag", flag: "raiders.firstFromPrisoner", value: false },
        { kind: "flag", flag: "raiders.secondGiven", value: false },
        { kind: "flag", flag: "raiders.firstFromArcher", value: archerHouse },
        ...also.map(([flag, value]): Condition => ({ kind: "flag", flag, value })),
      ],
    },
    effects: [
      { kind: "revealSite", siteId: archerHouse ? "@otherYard" : "@archerYard" },
      { kind: "setFlag", flag: "raiders.neighborSent" },
    ],
  });
  const food = householdFood(npc, [
    {
      id: "ask-news",
      text: ASK_NEWS_TEXT,
      when: { kind: "not", of: RUMOR_TOLD },
      effects: [{ kind: "setFlag", flag: "rumor.heard" }],
      next: "rumor",
    },
    raiderTipChoice(npc, false, true),
    secondCamp,
    ...(archerHouse
      ? [emptyCampChoice("ask-empty-camp", "emptyCamp", [["farmRaid.lost", false], ["urho.dead", false]]),
        emptyCampChoice("ask-empty-camp-refugee", "neighborHere", [["farmRaid.lost", true]]),
        emptyCampChoice("ask-empty-camp-alone", "neighborAlone", [["farmRaid.lost", false], ["urho.dead", true]])]
      : [emptyCampChoice("ask-empty-camp", "emptyCamp", [])]),
    {
      id: "show-charm", text: lines("dialogue.emanta.showCharm"),
      when: HAS_CHARM,
      effects: [{ kind: "revealSite", siteId: "lakeside" }, { kind: "setFlag", flag: `${npc}.charmDirected` }],
      next: "charm",
    },
    {
      id: "ask-news-tip",
      text: ASK_NEWS_TEXT,
      when: { kind: "all", of: [RUMOR_TOLD, HUNT_TIP_AVAILABLE] },
      effects: [
        { kind: "revealHuntGround", eskerChance: 0.25 },
        { kind: "markMoon", counter: "emanta.huntTipMoon" },
      ],
      next: "huntTip",
    },
    { id: "ask-news-none", text: ASK_NEWS_TEXT, when: { kind: "all", of: [RUMOR_TOLD, { kind: "not", of: HUNT_TIP_AVAILABLE }] }, next: "noNews" },
    ...(archerHouse ? [
      { id: "ask-maiden", text: "dialogue.emanta.askMaiden" as TextKey, when: { kind: "flag", flag: "archer.dead" } as Condition, next: "maidenDied" },
      {
        id: "ask-healer", text: lines("dialogue.emanta.askHealer"),
        when: { kind: "all", of: [ARCHER_WOUNDED, { kind: "not", of: HEAL_LEARNED }] } as Condition,
        effects: [
          { kind: "revealSite" as const, siteId: "lakeside" },
          { kind: "setFlag" as const, flag: "emanta.healerDirected" },
        ],
        next: "healer",
      },
    ] : []),
    { id: "leave", text: "dialogue.sage.leave" },
  ]);
  /** Toisen talon emäntä hyökkäyksen jälkeen: pelastetulla pihalla tai pakolaisena jousineidon talossa. */
  const LOST: Condition = { kind: "flag", flag: "farmRaid.lost" };
  const WON: Condition = { kind: "flag", flag: "farmRaid.won" };
  const refugeeChoices = food.greet.filter(({ id }) => !id.startsWith("ask-food") && !id.startsWith("ask-news"));
  const leave: DialogueChoice[] = [{ id: "leave", text: "dialogue.sage.leave" }];
  return {
    id: `${npc}.yard`,
    sceneId: "yard",
    npcId: npc,
    intent: "Emäntä kertoo vainolaishuhun ja neuvoo leirille, jos hänellä on tuore havainto. Noitakalun näyttäminen avaa tien tietäjälle. Jousineidon kotitalon emäntä neuvoo tietäjälle myös haavan vuoksi.",
    entries: [
      food.entry,
      ...(archerHouse ? [] : [
        { when: LOST, node: "refugee" },
        { when: { kind: "all", of: [WON, { kind: "any", of: [{ kind: "flag", flag: "urho.dead" }, { kind: "flag", flag: "isanta.dead" }] }] } as Condition, node: "raidMourned" },
        { when: WON, node: "raidSaved" },
      ]),
      ...(archerHouse ? [{ when: { kind: "all", of: [met, { kind: "flag", flag: "archer.healed" }] } as Condition, node: "greetHealer" }] : []),
      ...(archerHouse ? [{ when: ARCHER_CAN_BE_HEALED, node: "greetUrgent" }] : []),
      ...(archerHouse ? [{ when: ARCHER_WOUNDED, node: "greetWounded" }] : []),
      { when: met, node: "greetAgain" },
      { node: "greet" },
    ],
    nodes: {
      greet: { text: lines("dialogue.emanta.greet"), choices: food.greet },
      greetAgain: { text: lines("dialogue.emanta.greetAgain"), choices: food.greet },
      ...(archerHouse ? {
        greetWounded: { text: lines("dialogue.emanta.greetWounded"), choices: food.greet },
        greetUrgent: { text: lines("dialogue.emanta.greetUrgent"), choices: food.greet },
        greetHealer: { text: lines("dialogue.emanta.greetHealer"), choices: food.greet },
        maidenDied: { text: lines("dialogue.emanta.maidenDied"), choices: leave },
        healer: { text: lines("dialogue.emanta.healer"), choices: leave },
        // Naapuritaloon neuvotaan sen mukaan, onko taloa tai urhoa enää.
        neighborHere: { text: lines("dialogue.raiders.neighborHere"), choices: leave },
        neighborAlone: { text: lines("dialogue.raiders.neighborAlone"), choices: leave },
      } : {
        refugee: {
          text: lines("dialogue.emanta.refugee"),
          choices: [
            { id: "ask-raid-urho", text: lines("dialogue.emanta.askRaid"), when: { kind: "flag", flag: "urho.dead", value: false }, next: "raidUrhoLives" },
            { id: "ask-raid", text: lines("dialogue.emanta.askRaid"), when: { kind: "flag", flag: "urho.dead" }, next: "raidBothDied" },
            ...refugeeChoices,
          ],
        },
        raidUrhoLives: { text: lines("dialogue.emanta.raidUrhoLives"), choices: refugeeChoices },
        raidBothDied: { text: lines("dialogue.emanta.raidBothDied"), choices: refugeeChoices },
        raidSaved: { text: lines("dialogue.emanta.raidSaved"), choices: food.greet },
        raidMourned: { text: lines("dialogue.emanta.raidMourned"), choices: food.greet },
      }),
      ...food.nodes,
      rumor: { text: lines("dialogue.emanta.rumor"), choices: [firstCamp, secondCamp, LEAVE] },
      firstCamp: { text: lines("dialogue.raiders.firstCamp"), choices: leave },
      secondCamp: { text: lines("dialogue.raiders.secondCamp"), choices: leave },
      emptyCamp: { text: lines(archerHouse ? "dialogue.raiders.askNeighborUrho" : "dialogue.raiders.askNeighbor"), choices: leave },
      charm: { text: lines("dialogue.emanta.charm"), choices: leave },
      huntTip: { text: lines("dialogue.emanta.huntTip"), choices: leave },
      noNews: { text: NO_NEWS, choices: leave },
    },
  };
}

export const HOUSEWIFE_DIALOGUE = withWake(housewifeDialogue("emanta"));
export const HOUSEWIFE_B_DIALOGUE = withWake(housewifeDialogue("emanta_b"));

/** Nuori urho voi kertoa tuoreen havainnon, jos ensimmäinen leiri oli tyhjä. */
export const YOUNG_WARRIOR_DIALOGUE: Dialogue = withUrhoGift({
  id: "urho.yard",
  sceneId: "yard",
  npcId: "urho",
  intent: "Nuori urho voi paljastaa vainolaisten toisen leirin, jos ensimmäinen vihje tuli jousineidon talosta ja leiri oli tyhjä.",
  entries: [{ node: "greet" }],
  nodes: {
    greet: { text: lines("dialogue.urho.greet"), choices: [raiderTipChoice("urho", true), LEAVE] },
    secondCamp: { text: lines("dialogue.raiders.urhoCamp"), choices: [LEAVE] },
  },
});

/** Vanha isäntä on pihalla joka toisella käynnillä ja puolustaa taloa keihäällään (`engine/farmRaid.ts`). */
const ISANTA_LEAVE: DialogueChoice = { id: "leave", text: lines("dialogue.isanta.leave") };
const ISANTA_TOPICS: DialogueChoice[] = [
  { id: "ask-farm", text: lines("dialogue.isanta.askFarm"), next: "farm" },
  { id: "ask-raiders", text: lines("dialogue.isanta.askRaiders"), when: { kind: "flag", flag: "urho.swordGiven", value: false }, next: "raiders" },
  { id: "ask-raiders-armed", text: lines("dialogue.isanta.askRaiders"), when: { kind: "flag", flag: "urho.swordGiven" }, next: "raidersArmed" },
  ISANTA_LEAVE,
];
const ISANTA_SAVED: DialogueChoice[] = [ISANTA_TOPICS[0], ISANTA_LEAVE];
export const OLD_FARMER_DIALOGUE: Dialogue = {
  id: "isanta.yard",
  sceneId: "yard",
  npcId: "isanta",
  intent: "Vanha isäntä kertoo talostaan ja vainolaisista. Hän vihjaa, että miekka nuoren urhon kädessä auttaisi puolustamaan pihaa. Pelastetun talon isäntä kiittää tai suree urhoa.",
  entries: [
    { when: { kind: "all", of: [{ kind: "flag", flag: "farmRaid.won" }, { kind: "flag", flag: "urho.dead" }] }, node: "mourning" },
    { when: { kind: "flag", flag: "farmRaid.won" }, node: "saved" },
    { node: "greet" },
  ],
  nodes: {
    greet: { text: lines("dialogue.isanta.greet"), choices: ISANTA_TOPICS },
    farm: { text: lines("dialogue.isanta.farm"), choices: [ISANTA_LEAVE] },
    raiders: { text: lines("dialogue.isanta.raiders"), choices: [ISANTA_LEAVE] },
    raidersArmed: { text: lines("dialogue.isanta.raidersArmed"), choices: [ISANTA_LEAVE] },
    saved: { text: lines("dialogue.isanta.saved"), choices: ISANTA_SAVED },
    mourning: { text: lines("dialogue.isanta.mourning"), choices: ISANTA_SAVED },
  },
};

const SMITHY_SOLD_OUT: Condition = { kind: "itemTaken", instanceId: SMITHY_SPEAR };
const SPEAR_FOR_SALE: Condition = {
  kind: "all",
  of: [
    { kind: "not", of: SMITHY_SOLD_OUT },
    { kind: "flag", flag: "smithy.exchangeOpen", value: false },
  ],
};
// Vanha tallenne voi sisältää toisen maksetun vaihdon. Seppä luovuttaa puuttuvan parin itse.
const OLD_GREAVES_DUE: Condition = {
  kind: "all",
  of: [
    SMITHY_SOLD_OUT,
    { kind: "flag", flag: "smithy.exchangeOpen" },
    { kind: "not", of: { kind: "itemTaken", instanceId: OLD_SMITHY_GREAVES } },
  ],
};

const SMITHY_EXCHANGE_OFFERED: Rule = {
  id: "smithy.exchange-offered",
  intent: "Kun seppä tarjoaa lihavaihtoa, pelaaja voi palata myöhemmin lihan kanssa.",
  on: { type: "npc.talked", npcId: "seppa", sceneId: "smithy" },
  when: SPEAR_FOR_SALE,
  then: [{ kind: "setFlag", flag: "smithy.exchangeAsked" }],
};

function spearTrade(leaf: boolean): DialogueChoice {
  return {
    id: leaf ? "trade-leaf" : "trade-meat",
    text: leaf ? lines("dialogue.smithy.smith.offerLeaf") : lines("dialogue.smithy.smith.offerMeat"),
    when: { kind: "all", of: [SPEAR_FOR_SALE, { kind: "hasTagged", tag: "meat", quantity: SMITHY_MEAT_PRICE }] },
    effects: [
      { kind: "takeTagged", tag: "meat", quantity: SMITHY_MEAT_PRICE },
      { kind: "setFlag", flag: "smithy.leafSpear", value: leaf },
      { kind: "setSceneItemTakeMode", instanceId: SMITHY_SPEAR, takeMode: "allowed" },
      { kind: "setFlag", flag: "smithy.exchangeOpen" },
      { kind: "setFlag", flag: "smithy.tradeMade" },
      { kind: "message", text: "world.smithy.tradeOpened", sub: "world.smithy.tradeOpenedSub" },
    ],
    next: "traded",
  };
}

export const SMITH_DIALOGUE: Dialogue = {
  id: "seppa.smithy",
  sceneId: "smithy",
  npcId: "seppa",
  intent: "Kalevalan seppä vaihtaa kahdeksan annosta lihaa pitkään keihääseen tai yhden käden lehtikeihääseen, jonka pelaaja noutaa telineestä. Hän ohjaa riimuista kiinnostuneen tietäjälle ja antaa oppineen takoa voimariimun kädessään olevaan aseeseen.",
  entries: [
    { when: OLD_GREAVES_DUE, node: "oldGreaves" },
    { when: SMITHY_SOLD_OUT, node: "soldOut" },
    { when: { kind: "flag", flag: "smithy.exchangeOpen" }, node: "collectSpear" },
    { node: "greet" },
  ],
  nodes: {
    ...SMITH_RUNE_NODES,
    greet: {
      text: lines("dialogue.smithy.smith.request"),
      choices: [
        spearTrade(false), spearTrade(true),
        ...SMITH_RUNES, LEAVE,
      ],
    },
    traded: { text: lines("dialogue.smithy.smith.traded"), choices: [{ id: "leave", text: "dialogue.sage.leave" }] },
    collectSpear: { text: lines("dialogue.smithy.smith.collectSpear"), choices: [...SMITH_RUNES, LEAVE] },
    oldGreaves: {
      text: lines("dialogue.smithy.smith.oldGreaves"),
      choices: [
        {
          id: "collect-greaves",
          text: lines("dialogue.smithy.smith.collectGreaves"),
          when: OLD_GREAVES_DUE,
          effects: [
            { kind: "giveItem", itemId: "iron_greaves", quantity: 1 },
            { kind: "setFlag", flag: "smithy.exchangeOpen", value: false },
            { kind: "setFlag", flag: "smithy.exchangeAsked", value: false },
          ],
        },
        ...SMITH_RUNES, LEAVE,
      ],
    },
    soldOut: { text: lines("dialogue.smithy.smith.soldOut"), choices: [...SMITH_RUNES, LEAVE] },
  },
};

/** `dogAway`: kauppapäivänä koira juoksentelee pihalla eikä ole lapsen vierellä (`world.ts` `dialoguePlace`). */
function smithyChildDialogue(npcId: "pikkusalli" | "pikkusalli-koira", dogAbsent: boolean, dogAway = false): Dialogue {
  const returnChoices: DialogueChoice[] = [
    { id: "ask-another", text: "dialogue.smithy.askAnother", next: "greet" },
    { id: "leave", text: "dialogue.sage.leave" },
  ];
  return {
    id: `${npcId}.smithy${dogAway ? ".dogAway" : ""}`,
    sceneId: "smithy",
    npcId,
    ...(dogAway ? { place: "dogAway" } : {}),
    intent: `Pikkusälli kertoo pajatyöstään ja oppimisestaan${dogAbsent ? " sekä sisällä olevasta koirasta"
      : dogAway ? "; koira juoksentelee pihalla" : "; koira on hänen vierellään"}.`,
    entries: [{ node: "greet" }],
    nodes: {
      greet: {
        text: dogAbsent ? lines("dialogue.smithy.child.greetWork")
          : lines(dogAway ? "dialogue.smithy.child.greetDogAway" : "dialogue.smithy.child.greetDog"),
        choices: [
          ...(dogAbsent ? [{ id: "ask-dog", text: "dialogue.smithy.child.askDog" as TextKey, next: "dog" }] : []),
          { id: "ask-water", text: "dialogue.smithy.child.askWater", next: "water" },
          { id: "ask-learning", text: "dialogue.smithy.child.askLearning", next: "learning" },
          { id: "leave", text: "dialogue.sage.leave" },
        ],
      },
      ...(dogAbsent ? { dog: { text: lines("dialogue.smithy.child.dog"), choices: returnChoices } } : {}),
      water: { text: lines("dialogue.smithy.child.water"), choices: returnChoices },
      learning: { text: lines("dialogue.smithy.child.learning"), choices: returnChoices },
    },
  };
}

export const SMITHY_CHILD_DIALOGUE = smithyChildDialogue("pikkusalli", true);
export const SMITHY_CHILD_DOG_DIALOGUE = smithyChildDialogue("pikkusalli-koira", false);
export const SMITHY_CHILD_DOG_AWAY_DIALOGUE = smithyChildDialogue("pikkusalli-koira", false, true);

/** Aikuinen sälli: maatilahuhu on kertakäyttöinen, pajatyöstä voi kysellä aina. */
export const SMITHY_APPRENTICE_DIALOGUE: Dialogue = {
  id: "salli.smithy",
  sceneId: "smithy",
  npcId: "salli",
  intent: "Sepän kisälliltä voi kysyä kerran jousineidosta ja hänelle voi viedä tämän viestin. Kisälli kertoo myös sepäntyön oppimisesta.",
  entries: [{ node: "greet" }],
  nodes: {
    greet: {
      text: lines("dialogue.smithy.apprentice.greet"),
      choices: [
        {
          id: "deliver-word",
          text: lines("dialogue.smithy.apprentice.deliverWord"),
          when: { kind: "all", of: [
            { kind: "flag", flag: "archer.wordSent" },
            { kind: "flag", flag: "archer.wordDelivered", value: false },
          ] },
          effects: [{ kind: "setFlag", flag: "archer.wordDelivered" }],
          next: "wordReceived",
        },
        {
          id: "ask-sweetheart",
          text: "dialogue.smithy.apprentice.askSweetheart",
          when: { kind: "flag", flag: "smithy.salliToldArcherYard", value: false },
          effects: [
            { kind: "setFlag", flag: "smithy.salliToldArcherYard" },
            { kind: "revealSite", siteId: "@archerYard" },
          ],
          next: "sweetheart",
        },
        { id: "ask-craft", text: "dialogue.smithy.apprentice.askCraft", next: "craft" },
        { id: "leave", text: "dialogue.sage.leave" },
      ],
    },
    sweetheart: {
      text: lines("dialogue.smithy.apprentice.sweetheart"),
      choices: [
        { id: "ask-another", text: "dialogue.smithy.askAnother", next: "greet" },
        { id: "leave", text: "dialogue.sage.leave" },
      ],
    },
    wordReceived: {
      text: lines("dialogue.smithy.apprentice.wordReceived"),
      choices: [{ id: "leave", text: "dialogue.sage.leave" }],
    },
    craft: {
      text: lines("dialogue.smithy.apprentice.craft"),
      choices: [
        { id: "ask-another", text: "dialogue.smithy.askAnother", next: "greet" },
        { id: "leave", text: "dialogue.sage.leave" },
      ],
    },
  },
};

/**
 * Louhen kalmisto: pelaaja voi vetäytyä suoraan kartalle tai haastaa Louhen, jolloin 3D käynnistää
 * paikallisen yhteenoton. Valinnat eivät muuta kampanjatilaa: paluu tai kuolema nollaa keskeneräisen
 * kohtaamisen, ja pysyvä eteneminen syntyy vasta Louhen onnistuneesta karkotuksesta.
 */
export const LOUHI_DIALOGUE: Dialogue = {
  id: "louhi.cairnfield",
  sceneId: "cairnfield",
  npcId: "louhi",
  intent: "Louhi käskee kalmistolle tullutta pelaajaa poistumaan; pelaaja voi vetäytyä heti kartalle tai haastaa Louhen, jolloin Louhi kutsuu Pohjan urhot yhteenottoon.",
  entries: [{ node: "greet" }],
  nodes: {
    greet: {
      text: lines("dialogue.louhi.greet"),
      choices: [
        { id: "retreat", text: lines("dialogue.louhi.retreat"), effects: [{ kind: "returnToMap" }] },
        { id: "challenge", text: "dialogue.louhi.challenge", effects: [{ kind: "startEncounter", encounterId: "louhi" }] },
      ],
    },
  },
};

/**
 * Kuppikivi kummallakin kalmistolla (sama kohtaus `cairnfield`): Louhen kalmistolla `kuppikivi`, toisella
 * kalmistolla `uhrikivi`. Ukon muistaminen antaa Ukon siunauksen (+20 kestävyyden yläraja 15 päiväksi)
 * kerran kuunkierrossa yhteensä molemmilla kivillä (omistaja 2026-11-22); saman kuun aikana kivi vain
 * vaikenee, ja tarjolla on tyhjä muistelu. Uhrikivellä voi lisäksi uhrata kaksi lihaa (mitä tahansa
 * lihaa), mikä avaa tietäjän laulunopetuksen eikä anna buffia. Kummallakin kivellä voi antaa tietäjän
 * neuvoman sovitusuhrin: pronssia renkaan verran ja kaksi lihaa.
 */
function cupstoneDialogue(npcId: "kuppikivi" | "uhrikivi"): Dialogue {
  const offering = npcId === "uhrikivi";
  const offer: DialogueChoice[] = offering ? [{
    id: "offer",
    text: "dialogue.cupstone.offer",
    when: { kind: "all", of: [OFFERING_ASKED, { kind: "hasTagged", tag: "meat", quantity: OFFERING_MEAT }, { kind: "not", of: OFFERING_MADE }] },
    effects: [
      { kind: "takeTagged", tag: "meat", quantity: OFFERING_MEAT },
      { kind: "setFlag", flag: "offering.made" },
      { kind: "message", text: "world.offering.made", sub: "world.offering.madeSub" },
    ],
    next: "offered",
  }] : [];
  const atone: DialogueChoice = {
    id: "atone",
    text: "dialogue.cupstone.atone",
    when: { kind: "all", of: [ATONEMENT_ASKED, { kind: "hasBronzeRing" }, { kind: "hasTagged", tag: "meat", quantity: OFFERING_MEAT }] },
    effects: [
      { kind: "takeBronzeRing" },
      { kind: "takeTagged", tag: "meat", quantity: OFFERING_MEAT },
      { kind: "recordDeed", deed: "bloodAtoned" },
      { kind: "setFlag", flag: "blood.atonementAsked", value: false },
      { kind: "message", text: "world.blood.atoned", sub: "world.blood.atonedSub" },
    ],
    next: "atoned",
  };
  const leave: DialogueChoice = { id: "leave", text: "dialogue.cupstone.leave" };
  return {
    id: `${npcId}.cairnfield`,
    sceneId: "cairnfield",
    npcId,
    intent: offering
      ? "Vasta tietäjän unilaulupyynnön jälkeen toisella kalmistolla voi uhrata kaksi lihaa Ukolle ja Manalle menneille; uhri avaa unen opetuksen. Ennen pyyntöäkin voi muistaa Ukkoa: siunaus kerran kuunkierrossa yhteensä kummallakin kivellä."
      : "Kuppikivellä pelaaja voi muistaa Ukkoa, Tapiota ja Otavan tähtiä; siitä saa Ukon siunauksen (kestävyyden yläraja +20, 15 päivää) kerran kuunkierrossa, yhteensä kummallakin kalmistolla. Saman kuun aikana kivi on vaiti eikä muistelu tee mitään.",
    entries: [
      { when: { kind: "sameMoon", counter: "ukko.rememberedMoon" }, node: "silent" },
      { node: "stone" },
    ],
    nodes: {
      stone: {
        text: lines("dialogue.cupstone.stone"),
        choices: [
          ...offer,
          atone,
          {
            id: "remember-ukko",
            text: "dialogue.cupstone.remember",
            effects: [
              { kind: "addLongEffect", effectId: "ukko_blessing" },
              { kind: "markMoon", counter: "ukko.rememberedMoon" },
              { kind: "message", text: "world.ukko.blessed", sub: "world.ukko.blessedSub" },
            ],
            next: "blessed",
          },
          leave,
        ],
      },
      blessed: { text: lines("dialogue.cupstone.blessed"), choices: [leave] },
      silent: {
        text: lines("dialogue.cupstone.silent"),
        choices: [...offer, atone, { id: "recall", text: "dialogue.cupstone.recall" }, leave],
      },
      atoned: { text: lines("dialogue.cupstone.atoned"), choices: [leave] },
      ...(offering ? { offered: { text: lines("dialogue.cupstone.offered"), choices: [leave] } } : {}),
    },
  };
}

export const CUPSTONE_DIALOGUE = cupstoneDialogue("kuppikivi");
export const OFFERING_STONE_DIALOGUE = cupstoneDialogue("uhrikivi");

/** Vainolaisten tyhjän vihjeleirin nuotio. Puhuteltava vain tyhjässä leirissä (`engine/raiderCamp.ts`). */
export const COLD_CAMPFIRE_DIALOGUE: Dialogue = {
  id: "leirinuotio.clearing",
  sceneId: "clearing",
  npcId: "leirinuotio",
  intent: "Tyhjän vainolaisleirin sammuneen nuotion voi tutkia: kylmät kekäleet kertovat, että vainolaiset ovat lähteneet jo aikaa sitten. Ei muuta tilaa.",
  entries: [{ node: "fire" }],
  nodes: {
    fire: {
      text: "dialogue.campfire.fire",
      choices: [
        { id: "examine", text: "dialogue.campfire.examine", next: "cold" },
        { id: "leave", text: "dialogue.campfire.leave" },
      ],
    },
    cold: { text: "dialogue.campfire.cold", choices: [{ id: "leave", text: "dialogue.campfire.leave" }] },
  },
};

/** Toinen tietäjä kojullaan. Toistaiseksi pelkkä tervehdys; juoni ja laulunopetus lisätään myöhemmin. */
const BRONZE_WAITING: Condition = { kind: "counter", counter: "sagehome.bronzePieces", op: ">", value: 0 };
const HAS_BRONZE: Condition = { kind: "hasBronzeRing" };
const NOT_NOW: DialogueChoice = { id: "leave", text: lines("dialogue.sagehome.notNow") };
const FOLLOW: DialogueChoice = {
  id: "follow", text: lines("dialogue.sagehome.followYes"),
  effects: [{ kind: "setNpcState", npcId: "runolaulaja", state: "leadToStones" }],
};

/** Vihan Vimma opetetaan missä tahansa tietäjän luona, ilman pronssia: Louhen karkottanut on sen jo ansainnut. */
const ASK_FURY: DialogueChoice = {
  id: "ask-fury", text: lines("dialogue.sagehome.askFury"),
  when: { kind: "all", of: [LOUHI_GONE, { kind: "not", of: FURY_LEARNED }] },
  next: "fury",
};
const FURY_NODES: Record<string, DialogueNode> = {
  fury: {
    text: lines("dialogue.sagehome.fury"),
    choices: [{ id: "ready-fury", text: lines("dialogue.sagehome.readyFury"), effects: [{ kind: "startSongLesson", songId: "fury" }] }, NOT_NOW],
  },
  furyTaught: {
    text: lines("dialogue.sagehome.furyTaught"),
    choices: [{ ...NOT_NOW, id: "thanks", text: lines("dialogue.sagehome.furyThanks"), effects: [{ kind: "setFlag", flag: "sagehome.furyFresh", value: false }] }],
  },
};
const FURY_FRESH = { when: { kind: "flag", flag: "sagehome.furyFresh" }, node: "furyTaught" } as const;

/** Metsän tietäjä muualla kuin kivillä: laulusta puhutaan vasta käräjäkivillä, joten hän pyytää seuraamaan. */
export const SAGE_HOME_DIALOGUE: Dialogue = {
  id: "runolaulaja.sagehome",
  sceneId: "sagehome",
  npcId: "runolaulaja",
  intent: "Metsän tietäjä tervehtii kulkijaa. Kun häneltä kysyy voimistavaa laulua muualla kuin käräjäkivillä, hän pyytää seuraamaan ja lähtee kiville. Verenhimoiselle hän neuvoo ensin sovitusuhrin.",
  entries: [
    FURY_FRESH,
    BLOOD_ENTRY,
    { when: STRENGTH_LEARNED, node: "learned" },
    { when: BRONZE_WAITING, node: "bronzeWaiting" },
    { node: "greet" },
  ],
  nodes: {
    ...SAGE_RUNE_NODES,
    ...healingNodes(true),
    ...FURY_NODES,
    ...curseNodesHome(FOLLOW, LEAVE, NOT_NOW),
    ...bloodNodes(LEAVE),
    greet: {
      text: lines("dialogue.sagehome.greet"),
      choices: [{
        id: "ask-strength", text: lines("dialogue.sagehome.ask"),
        effects: [{ kind: "setFlag", flag: "sagehome.stonesDirected" }], next: "follow",
      }, ASK_FURY, ASK_DREAM, ...healingChoices(true), ...CURSE_CHOICES_HOME, LEAVE],
    },
    follow: { text: lines("dialogue.sagehome.follow"), choices: [FOLLOW, NOT_NOW] },
    bronzeWaiting: { text: lines("dialogue.sagehome.bronzeWaiting"), choices: [FOLLOW, ASK_FURY, ASK_DREAM, ...healingChoices(true), ...CURSE_CHOICES_HOME, NOT_NOW] },
    learned: { text: lines("dialogue.sagehome.learned"), choices: [ASK_FURY, ASK_DREAM, ...healingChoices(true), ...CURSE_CHOICES_HOME, LEAVE] },
  },
};

export const SAGE_LEADING_DIALOGUE: Dialogue = {
  id: "runolaulaja.sagehome.leading",
  sceneId: "sagehome",
  npcId: "runolaulaja",
  place: "leading",
  intent: "Kiville opastava tietäjä kehottaa vain seuraamaan ja jatkaa matkaansa.",
  entries: [{ node: "leading" }],
  nodes: { leading: { text: lines("dialogue.sagehome.leading"), choices: [FOLLOW, NOT_NOW] } },
};

const GIVE_BRONZE: DialogueChoice = {
  id: "give-bronze", text: lines("dialogue.sagehome.give"), when: HAS_BRONZE,
  effects: [
    { kind: "takeBronzeRing", counter: "sagehome.bronzePieces" },
    { kind: "setFlag", flag: "sagehome.lessonFailed", value: false },
  ],
  next: "offered",
};
const NO_BRONZE: DialogueChoice = {
  id: "no-bronze", text: lines("dialogue.sagehome.lack"), when: { kind: "not", of: HAS_BRONZE }, next: "noBronze",
};
const WHY_BRONZE: DialogueChoice = { id: "why-bronze", text: lines("dialogue.sagehome.askWhy"), next: "why" };

/**
 * Metsän tietäjä käräjäkivillä. Pronssi on Ukon ja laulajan voimaa, ei maksu tietäjälle, ja se kuluu laulussa,
 * oppi pelaaja tai ei (omistaja 2026-12-08). Annettu pronssi odottaa, kunnes laulu alkaa.
 */
export const SAGE_STONES_DIALOGUE: Dialogue = {
  id: "runolaulaja.sagehome.stones",
  sceneId: "sagehome",
  npcId: "runolaulaja",
  place: "stones",
  intent: "Käräjäkivillä tietäjä opettaa voimistavan laulun, kun pelaaja antaa pronssia täyden rannerenkaan verran. Pronssi kuluu joka yrityksessä. Kirotun hän vapauttaa puolen renkaan pronssilla. Louhen karkotuksen jälkeen hän opettaa Vihan Vimman ilman maksua.",
  entries: [
    FURY_FRESH,
    BLOOD_ENTRY,
    { when: STRENGTH_LEARNED, node: "taught" },
    { when: BRONZE_WAITING, node: "offered" },
    { when: { kind: "flag", flag: "sagehome.lessonFailed" }, node: "failed" },
    { node: "greet" },
  ],
  nodes: {
    ...SAGE_RUNE_NODES,
    ...healingNodes(true),
    ...FURY_NODES,
    ...curseNodesStones(LEAVE, NOT_NOW),
    ...bloodNodes(LEAVE),
    greet: {
      text: lines("dialogue.sagehome.greetStones"),
      choices: [{
        id: "ask-strength", text: lines("dialogue.sagehome.ask"),
        effects: [{ kind: "setFlag", flag: "sagehome.bronzeAsked" }], next: "demand",
      }, ASK_FURY, ASK_DREAM, ...healingChoices(true), ...CURSE_CHOICES_STONES, LEAVE],
    },
    demand: { text: lines("dialogue.sagehome.demand"), choices: [GIVE_BRONZE, NO_BRONZE, WHY_BRONZE, NOT_NOW] },
    why: { text: lines("dialogue.sagehome.why"), choices: [GIVE_BRONZE, NO_BRONZE, NOT_NOW] },
    noBronze: { text: lines("dialogue.sagehome.noBronze"), choices: [LEAVE] },
    offered: {
      text: lines("dialogue.sagehome.offered"),
      choices: [{ id: "ready-strength", text: lines("dialogue.sagehome.ready"), effects: [{ kind: "startSongLesson", songId: "strength" }] }, ASK_FURY, ASK_DREAM, ...healingChoices(true), ...CURSE_CHOICES_STONES, NOT_NOW],
    },
    failed: { text: lines("dialogue.sagehome.failed"), choices: [GIVE_BRONZE, NO_BRONZE, WHY_BRONZE, ASK_FURY, ASK_DREAM, ...healingChoices(true), ...CURSE_CHOICES_STONES, NOT_NOW] },
    taught: { text: lines("dialogue.sagehome.taught"), choices: [ASK_FURY, ASK_DREAM, ...healingChoices(true), ...CURSE_CHOICES_STONES, LEAVE] },
  },
};

function marketGreeting(npcId: string, speaker: MarketTradeSpeaker, intent: string): Dialogue {
  return {
    id: `${npcId}.market`,
    sceneId: "market",
    npcId,
    intent,
    entries: [{ node: "greet" }],
    nodes: { greet: { text: marketTradeLineKeys(speaker, "greet"), choices: [{ id: "leave", text: "dialogue.sage.leave" }] } },
  };
}

export const MARKET_DIALOGUES: readonly Dialogue[] = [
  withStayQuestion(marketGreeting("kauppias", "trader", "Vierasmaalainen kauppias tarjoaa meritse tuomaansa suolaa."), "trader"),
  withStayQuestion(marketGreeting("seppa_markkina", "smith", "Vierasmaalainen seppä esittelee rengaspaitaa, säärisuojia, kilpiä ja nuolia."), "smith"),
  marketGreeting("emanta_markkina", "housewife", "Emäntä esittelee kaloja ja rieskoja."),
  marketGreeting("nainen_arki", "maid", "Nuori nainen esittelee ruskeita ja mustia nahkahansikkaita sekä kahta erikokoista tuohikonttia."),
  marketGreeting("urho", "urho", "Nuori urho katselee tavaroita ja kauppalaivaa."),
  marketGreeting("salli_markkina", "apprentice", "Sepän sälli kiertelee kojuja vapaapäivänä."),
  ...MARKET_GUEST_DIALOGUES,
];

export const GAME_WORLD: WorldData = {
  flags: FLAGS,
  counters: COUNTERS,
  rules: [...RULES, SMITHY_EXCHANGE_OFFERED, COUPLE_NEW_MEETING, TRADER_NEW_MEETING, ...LAKE_FARM_RULES, ...HOME_RULES],
  dialogues: [
    SAGE_DIALOGUE, ARCHER_DIALOGUE, HOUSEWIFE_DIALOGUE, HOUSEWIFE_B_DIALOGUE, YOUNG_WARRIOR_DIALOGUE, OLD_FARMER_DIALOGUE,
    SMITH_DIALOGUE, SMITHY_CHILD_DIALOGUE, SMITHY_CHILD_DOG_DIALOGUE, SMITHY_CHILD_DOG_AWAY_DIALOGUE, SMITHY_APPRENTICE_DIALOGUE,
    LOUHI_DIALOGUE, CUPSTONE_DIALOGUE, OFFERING_STONE_DIALOGUE, COLD_CAMPFIRE_DIALOGUE, SAGE_HOME_DIALOGUE, SAGE_LEADING_DIALOGUE, SAGE_STONES_DIALOGUE,
    ...MARKET_DIALOGUES,
    ...MERCHANT_DIALOGUES,
    COUPLE_DIALOGUE,
    WIDOW_DIALOGUE,
    COUPLE_MAN_DIALOGUE,
    TRADER_DIALOGUE,
    ...LAKE_FARM_DIALOGUES,
    ...HOME_DIALOGUES,
  ],
};
