// Kotiranta ja muori: uuden matkan alku. Pihan jäljet ovat esineitä, joita tutkitaan samalla dialogilla kuin
// leirin nuotiota. Muori on vapaaehtoinen: pääjuoni alkaa emännästä, vaikka hänen luonaan ei kävisi.
import type { TextKey } from "../i18n";
import { HERB_BOG_SITE_ID, MUORI_SITE_ID } from "../map/sites";
import { BROTH_MEAT, FRESH_PLANT_FLAG } from "./herbNeeds";
import type { Condition, Dialogue, DialogueChoice, DialogueNode, Effect, Rule } from "./types";

/** Repliikki ja sen kaksi muunnelmaa. */
const lines = (key: string): readonly TextKey[] => [key, `${key}.2`, `${key}.3`] as TextKey[];
const flag = (id: string): Effect => ({ kind: "setFlag", flag: id });

/** Kotirannan tutkittavat kohteet; sama tunniste on `folk.<id>`-nimessä. */
export const HOME_CLUES = ["isa", "nuolet", "nokimerkki", "jaljet", "puumerkki", "lovipuu"] as const;
export type HomeClue = typeof HOME_CLUES[number];

const TURN_AWAY: DialogueChoice = { id: "leave", text: "dialogue.home.leave" };

function clue(npcId: HomeClue, intent: string, nodes: Record<string, DialogueNode>, entries?: Dialogue["entries"]): Dialogue {
  return { id: `${npcId}.home`, sceneId: "home", npcId, intent, entries: entries ?? [{ node: Object.keys(nodes)[0] }], nodes };
}

/** Yhden vaiheen tutkiminen: havainto, tarkempi katse ja siitä jäävä lippu. */
function examined(npcId: HomeClue, intent: string, seen: string, texts: { at: TextKey; look: TextKey; found: TextKey }): Dialogue {
  return clue(npcId, intent, {
    at: { text: texts.at, choices: [{ id: "examine", text: texts.look, effects: [flag(seen)], next: "found" }, TURN_AWAY] },
    found: { text: texts.found, choices: [TURN_AWAY] },
  });
}

/** Isän kätkö: esineet otetaan saalisikkunasta, ja ottamatta jäänyt odottaa paluuta. */
export const HOME_CACHE_FLAG = "home.cacheTaken";
export const HOME_CACHE = {
  key: "home:cache",
  items: [{ itemId: "broken_bronze_ring_half", quantity: 1 }, { itemId: "bronze_spiral_clasp", quantity: 1 }],
} as const;
const CACHE_TAKEN = { kind: "flag", flag: HOME_CACHE_FLAG } as const;

const CLUE_DIALOGUES: readonly Dialogue[] = [
  clue("isa", "Kaatunut isä viittansa alla: haavat ovat edessä ja äiti on ehtinyt peittää hänet. Pelaaja voi sanoa hyvästit.", {
    at: { text: "dialogue.home.father", choices: [
      { id: "examine", text: "dialogue.home.fatherLook", next: "wounds" },
      { id: "farewell", text: "dialogue.home.fatherFarewell", next: "farewell" }, TURN_AWAY,
    ] },
    wounds: { text: "dialogue.home.fatherWounds", choices: [{ id: "farewell", text: "dialogue.home.fatherFarewell", next: "farewell" }, TURN_AWAY] },
    farewell: { text: "dialogue.home.farewell", choices: [TURN_AWAY] },
  }),
  examined("nuolet", "Seinän nuolet on sidottu hylkeen jänteellä: ne eivät ole täältä päin. Tutkittuaan ne pelaaja voi kysyä niistä muorilta.", "home.arrowsSeen",
    { at: "dialogue.home.arrows", look: "dialogue.home.arrowsLook", found: "dialogue.home.arrowsNorth" }),
  examined("nokimerkki", "Ovenpielen nokimerkki on piirretty palon jälkeen. Sen tekijää ei kerrota. Tutkittuaan sen pelaaja voi kysyä siitä muorilta.", "home.markSeen",
    { at: "dialogue.home.mark", look: "dialogue.home.markLook", found: "dialogue.home.markStays" }),
  examined("jaljet", "Jäljet rantaan kertovat, että äiti ja sisko vietiin veneellä elossa.", "home.tracksSeen",
    { at: "dialogue.home.tracks", look: "dialogue.home.tracksLook", found: "dialogue.home.tracksShore" }),
  clue("puumerkki", "Talon puumerkki ovenpielessä vihjaa etsimään samaa merkkiä muualta.", {
    at: { text: "dialogue.home.ownMark", choices: [TURN_AWAY] },
  }),
  clue("lovipuu", "Lovetun kuusen juurella on isän kätkö: puolikas pronssirengas ja solki. Kätkö avautuu saalisikkunaan.", {
    at: { text: "dialogue.home.tree", choices: [{
      id: "dig", text: "dialogue.home.treeDig", effects: [{ kind: "openHomeCache" }],
    }, TURN_AWAY] },
    empty: { text: "dialogue.home.treeEmpty", choices: [TURN_AWAY] },
  }, [{ when: CACHE_TAKEN, node: "empty" }, { node: "at" }]),
];

const SONG_UNKNOWN: Condition = { kind: "flag", flag: "song.bog.unknown" };
const HERBS_ASKED: Condition = { kind: "flag", flag: "muori.herbsAsked" };
const HERBS_GIVEN: Condition = { kind: "flag", flag: "muori.herbsGiven" };
const HERBS_FOUND: Condition = { kind: "all", of: [{ kind: "flag", flag: "herbs.viper" }, { kind: "flag", flag: "herbs.marshTea" }] };
const all = (...of: Condition[]): Condition => ({ kind: "all", of });
const not = (of: Condition): Condition => ({ kind: "not", of });
const DEFEATED: Condition = { kind: "flag", flag: "raiders.defeated" };
/** Ensimmäisen käynnin lähtö: muori pyytää palaamaan, jos sankari joutuu taistelemaan Pohjan sotureita vastaan. */
const URGE: Condition = all({ kind: "flag", flag: "muori.returnUrged", value: false }, not(DEFEATED));
const LEAVE: DialogueChoice[] = [
  { id: "farewell", text: lines("dialogue.muori.leave"), when: URGE, effects: [flag("muori.returnUrged")], next: "urge" },
  { id: "leave", text: lines("dialogue.muori.leave"), when: not(URGE) },
];
/** Sydänliemi: tuore suopursu ja kaksi lihaa kerran kuunkierrossa, kun vihjeleirin soturit on voitettu. */
const BROTH_ASKED: Condition = { kind: "flag", flag: "muori.brothAsked" };
const BROTH_MADE: Condition = { kind: "flag", flag: "muori.brothMade" };
const BROTH_THIS_MOON: Condition = { kind: "sameMoon", counter: "muori.brothMoon" };
const BROTH_READY: Condition = all({ kind: "flag", flag: FRESH_PLANT_FLAG }, { kind: "hasTagged", tag: "meat", quantity: BROTH_MEAT });
const BROTH_OFFERED: Condition = all({ kind: "flag", flag: "muori.met" }, DEFEATED, not(BROTH_ASKED), not(BROTH_MADE), { kind: "siteExists", siteId: HERB_BOG_SITE_ID });
const START_BROTH: Effect[] = [flag("muori.brothAsked"), { kind: "revealSite", siteId: HERB_BOG_SITE_ID }];
const BROTH_TOPICS: DialogueChoice[] = [
  { id: "give-broth", text: lines("dialogue.muori.giveBroth"), when: all(BROTH_ASKED, BROTH_READY), next: "brothMade",
    effects: [
      { kind: "takeTagged", tag: "meat", quantity: BROTH_MEAT }, { kind: "giveItem", itemId: "heart_broth", quantity: 1 },
      { kind: "setFlag", flag: FRESH_PLANT_FLAG, value: false }, { kind: "setFlag", flag: "muori.brothAsked", value: false },
      flag("muori.brothMade"), { kind: "markMoon", counter: "muori.brothMoon" },
    ] },
  { id: "ask-broth-needs", text: lines("dialogue.muori.askBrothNeeds"), when: all(BROTH_ASKED, not(BROTH_READY)), next: "brothNeeds" },
  { id: "ask-broth", text: lines("dialogue.muori.askBroth"), when: all(BROTH_MADE, not(BROTH_ASKED), not(BROTH_THIS_MOON)),
    effects: START_BROTH, next: "brothTask" },
  { id: "ask-broth-soon", text: lines("dialogue.muori.askBroth"), when: all(BROTH_MADE, not(BROTH_ASKED), BROTH_THIS_MOON), next: "brothTooSoon" },
];
/** Suolaulu niille, joiden taustaan se ei kuulu: pyyntö, rohdot ja ilmainen harjoitus, kunnes laulu onnistuu. */
const PRACTICE: DialogueChoice = {
  id: "practice", text: lines("dialogue.muori.practice"), when: all(SONG_UNKNOWN, HERBS_GIVEN),
  effects: [{ kind: "startSongLesson", songId: "bog" }],
};
const SONG_TOPICS: DialogueChoice[] = [
  PRACTICE,
  { id: "give-herbs", text: lines("dialogue.muori.giveHerbs"), when: all(SONG_UNKNOWN, HERBS_ASKED, HERBS_FOUND, not(HERBS_GIVEN)),
    effects: [flag("muori.herbsGiven"), { kind: "setFlag", flag: "herbs.viper", value: false }, { kind: "setFlag", flag: "herbs.marshTea", value: false }], next: "teach" },
];
const ASK_SONG: DialogueChoice[] = [
  { id: "ask-song", text: lines("dialogue.muori.askSong"), when: all(SONG_UNKNOWN, not(HERBS_ASKED)),
    effects: [flag("muori.herbsAsked"), { kind: "revealSite", siteId: HERB_BOG_SITE_ID }], next: "song" },
  { id: "ask-herbs", text: lines("dialogue.muori.askHerbs"), when: all(SONG_UNKNOWN, HERBS_ASKED, not(HERBS_FOUND), not(HERBS_GIVEN)), next: "herbs" },
];
const TOPICS: DialogueChoice[] = [
  ...SONG_TOPICS,
  ...BROTH_TOPICS,
  { id: "ask-family", text: lines("dialogue.muori.askFamily"), when: { kind: "flag", flag: "muori.familyAsked", value: false },
    effects: [flag("muori.familyAsked")], next: "family" },
  { id: "ask-arrows", text: lines("dialogue.muori.askArrows"), next: "arrows",
    when: { kind: "all", of: [{ kind: "flag", flag: "home.arrowsSeen" }, { kind: "flag", flag: "muori.arrowsAsked", value: false }] },
    effects: [flag("muori.arrowsAsked")] },
  { id: "ask-mark", text: lines("dialogue.muori.askMark"), next: "mark",
    when: { kind: "all", of: [{ kind: "flag", flag: "home.markSeen" }, { kind: "flag", flag: "muori.markAsked", value: false }] },
    effects: [flag("muori.markAsked")] },
  { id: "ask-where", text: lines("dialogue.muori.askWhere"),
    effects: [{ kind: "revealSite", siteId: "@nearestYard" }, flag("muori.farmDirected")], next: "where" },
  ...ASK_SONG,
];
const answer = (key: string): DialogueNode => ({ text: lines(key), choices: [...TOPICS, ...LEAVE] });

export const MUORI_DIALOGUE: Dialogue = {
  id: "muori.muori",
  sceneId: "muori",
  npcId: "muori",
  intent: "Äidin täti, erakkona elävä rohtomuori. Tunnistaa nuolet pohjoisiksi, pelästyy nokimerkkiä nimeämättä sen tekijää ja neuvoo lähimpään taloon. Pyytää palaamaan Tuonen töiden jälkeen ja keittää silloin kerran kuussa sydänliemen tuoreesta suopursusta ja kahdesta lihasta.",
  entries: [
    { when: BROTH_OFFERED, node: "brothOffer" },
    { when: all(SONG_UNKNOWN, HERBS_GIVEN, { kind: "flag", flag: "muori.lessonFailed" }), node: "again" },
    { when: all(SONG_UNKNOWN, HERBS_GIVEN), node: "teach" },
    { when: { kind: "flag", flag: "muori.songTaught" }, node: "taught" },
    { when: { kind: "flag", flag: "muori.met" }, node: "greet" }, { node: "first" },
  ],
  nodes: {
    first: { text: lines("dialogue.muori.first"), choices: [...TOPICS, ...LEAVE].map((choice) => ({ ...choice, effects: [...(choice.effects ?? []), flag("muori.met")] })) },
    greet: answer("dialogue.muori.greet"),
    urge: { text: lines("dialogue.muori.urge"), choices: [{ id: "leave", text: lines("dialogue.muori.promise") }] },
    brothOffer: { text: lines("dialogue.muori.brothOffer"), choices: [
      { id: "accept-broth", text: lines("dialogue.muori.acceptBroth"), effects: START_BROTH, next: "brothTask" }, ...TOPICS, ...LEAVE,
    ] },
    brothTask: answer("dialogue.muori.brothTask"),
    brothNeeds: answer("dialogue.muori.brothNeeds"),
    brothMade: answer("dialogue.muori.brothMade"),
    brothTooSoon: answer("dialogue.muori.brothTooSoon"),
    family: answer("dialogue.muori.family"),
    arrows: answer("dialogue.muori.arrows"),
    mark: answer("dialogue.muori.mark"),
    where: answer("dialogue.muori.where"),
    song: answer("dialogue.muori.song"),
    herbs: answer("dialogue.muori.herbs"),
    teach: answer("dialogue.muori.teach"),
    again: answer("dialogue.muori.again"),
    // Kehu kuullaan kerran heti opetuksen jälkeen.
    taught: { text: lines("dialogue.muori.taught"), choices: [...TOPICS, ...LEAVE].map((choice) => ({ ...choice, effects: [...(choice.effects ?? []), { kind: "setFlag", flag: "muori.songTaught", value: false }] })) },
  },
};

export const HOME_DIALOGUES: readonly Dialogue[] = [...CLUE_DIALOGUES, MUORI_DIALOGUE];

export const HOME_RULES: readonly Rule[] = [
  {
    id: "muori.song-learned",
    intent: "Kun muori on saanut rohdot ja harjoitus onnistuu, suolaulu tulee ensimmäiseen laulupaikkaan.",
    on: { type: "song.performed", songId: "bog", context: "lesson", success: true, sceneId: "muori" },
    when: all(SONG_UNKNOWN, HERBS_GIVEN),
    then: [
      { kind: "setFlag", flag: "song.bog.unknown", value: false }, flag("muori.songTaught"),
      { kind: "message", text: "song.lesson.bogLearned", sub: "song.lesson.bogLearnedSub" },
    ],
  },
  {
    id: "muori.song-failed",
    intent: "Epäonnistunut suolaulun harjoitus: muori rohkaisee ja uusinta on ilmainen.",
    on: { type: "song.performed", songId: "bog", context: "lesson", success: false, sceneId: "muori" },
    when: all(SONG_UNKNOWN, HERBS_GIVEN),
    then: [flag("muori.lessonFailed")],
  },
  {
    id: "home-arrived",
    intent: "Kun sankari astuu ensimmäisen kerran kotirantaan, matkan alustus on nähty eikä sitä näytetä uudelleen.",
    on: { type: "scene.entered", sceneId: "home" },
    then: [flag("home.arrived")],
  },
  {
    id: "home-left",
    intent: "Kun sankari lähtee kotirannasta ensimmäisen kerran, hän muistaa äidin tädin, ja muorin asumus paljastuu kartalle.",
    on: { type: "npc.leftBehind", npcId: "isa", sceneId: "home" },
    when: { kind: "flag", flag: "home.left", value: false },
    then: [{ kind: "revealSite", siteId: MUORI_SITE_ID }, flag("home.left")],
  },
];
