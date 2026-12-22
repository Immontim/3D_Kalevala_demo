// Kotiranta ja muori: uuden matkan alku. Pihan jäljet ovat esineitä, joita tutkitaan samalla dialogilla kuin
// leirin nuotiota. Muori on vapaaehtoinen: pääjuoni alkaa emännästä, vaikka hänen luonaan ei kävisi.
import type { TextKey } from "../i18n";
import { MUORI_SITE_ID } from "../map/sites";
import type { Dialogue, DialogueChoice, DialogueNode, Effect, Rule } from "./types";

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

const CACHE_TAKEN = { kind: "flag", flag: "home.cacheTaken" } as const;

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
  clue("lovipuu", "Lovetun männyn juurella on isän kätkö: puolikas pronssirengas ja solki. Kätkön saa kerran.", {
    at: { text: "dialogue.home.tree", choices: [{
      id: "dig", text: "dialogue.home.treeDig", next: "cache",
      effects: [
        { kind: "giveItem", itemId: "broken_bronze_ring_half", quantity: 1 },
        { kind: "giveItem", itemId: "bronze_spiral_clasp", quantity: 1 },
        flag("home.cacheTaken"),
      ],
    }, TURN_AWAY] },
    cache: { text: "dialogue.home.treeCache", choices: [TURN_AWAY] },
    empty: { text: "dialogue.home.treeEmpty", choices: [TURN_AWAY] },
  }, [{ when: CACHE_TAKEN, node: "empty" }, { node: "at" }]),
];

const LEAVE: DialogueChoice = { id: "leave", text: lines("dialogue.muori.leave") };
const TOPICS: DialogueChoice[] = [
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
];
const answer = (key: string): DialogueNode => ({ text: lines(key), choices: [...TOPICS, LEAVE] });

export const MUORI_DIALOGUE: Dialogue = {
  id: "muori.muori",
  sceneId: "muori",
  npcId: "muori",
  intent: "Äidin täti, erakkona elävä rohtomuori. Tunnistaa nuolet pohjoisiksi, pelästyy nokimerkkiä nimeämättä sen tekijää ja neuvoo lähimpään taloon.",
  entries: [{ when: { kind: "flag", flag: "muori.met" }, node: "greet" }, { node: "first" }],
  nodes: {
    first: { text: lines("dialogue.muori.first"), choices: [...TOPICS, LEAVE].map((choice) => ({ ...choice, effects: [...(choice.effects ?? []), flag("muori.met")] })) },
    greet: answer("dialogue.muori.greet"),
    family: answer("dialogue.muori.family"),
    arrows: answer("dialogue.muori.arrows"),
    mark: answer("dialogue.muori.mark"),
    where: answer("dialogue.muori.where"),
  },
};

export const HOME_DIALOGUES: readonly Dialogue[] = [...CLUE_DIALOGUES, MUORI_DIALOGUE];

export const HOME_RULES: readonly Rule[] = [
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
