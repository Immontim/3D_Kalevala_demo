// Pelin oikean maailmadatan tarkistukset ja ensimmäinen dialogipolku: tietäjä ja tuohikontti.
import { questJournalEntries } from "./questJournal";
import { HOME_CLUES } from "./homeDialogue";
import { describe, expect, it } from "vitest";
import { finnishText } from "../i18n";
import { BASE_INVENTORY_CAPACITY, createCampaign, parseCampaign, sceneItemTakeMode, serializeCampaign, tryAddItem, type SceneItemDefinition } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { GENERATED_MAP_ID, generateMap } from "../map/generator";
import { newSiteInstances } from "../map/siteInstances";
import { conditionRefs, itemCount, moonRoll } from "./conditions";
import {
  ARCHER_ARROW_ASK_MAX, ARCHER_ARROW_GIFT, FISH_RUN_CHANCE, GAME_WORLD, SMITHY_MEAT_PRICE, SMITHY_SITE, SMITHY_SPEAR,
} from "./content";
import { SMITHY_INSTANCE_ID } from "../map/placement";
import { resolveInstanceId } from "./instances";
import { effectRefs } from "./effects";
import { createWorldRuntime } from "./runtime";
import { SCENE_ITEM_LABELS } from "./registry";
import { takeSceneItemWithEvents } from "./take";
import type { Condition, Effect, GameEvent } from "./types";
import { nodeVariants } from "./dialogue";
import { WORLD_MINUTES_PER_MOON } from "../map/uiState";


const PACK: SceneItemDefinition = {
  instanceId: "lakeside.sage-pack", siteId: "lakeside", itemId: "birch_bark_pack", quantity: 1, takeMode: "theft", ownerId: "tietaja",
};

/** Dialogin valinnat ilman ruoan pyytämistä (se testataan omassa osiossaan). */
function newsChoices(talk: { view: { choices: { id: string }[] } }) {
  return talk.view.choices.map((c) => c.id).filter((id) => !id.startsWith("ask-food"));
}

const healReady = { "archer.wounded": true, "song.heal.learned": true };
const sleepReady = { "sage.charmSeen": true, "offering.made": true };

function setup(flags: Record<string, boolean> = {}) {
  const generated = generateMap(1);
  const store = createCampaignStore(createCampaign({
    mapId: GENERATED_MAP_ID,
    width: generated.map.width,
    height: generated.map.height,
    ...generated.start,
    worldSeed: 1,
    siteInstances: newSiteInstances(1, generated.map, generated.start),
  }), () => true);
  store.update((s) => ({ ...s, engine: { ...s.engine, flags: { ...s.engine.flags, ...flags } } }));
  const runtime = createWorldRuntime(store, GAME_WORLD);
  return { store, runtime };
}

/** Sama kuin 3D:n otto: esineen otto ja `item.taken`-tapahtuma yhtenä store-päivityksenä. */
function takePack(store: ReturnType<typeof setup>["store"], sceneId = "lakeside") {
  let outcome = "";
  store.update((s) => {
    const r = takeSceneItemWithEvents(s, PACK, sceneId, GAME_WORLD);
    outcome = r.take.status === "taken" ? r.take.takeMode : r.take.status;
    return r.state;
  });
  return outcome;
}

describe("maailmadatan eheys", () => {
  it("jokaisella säännöllä ja dialogilla on suunnitteluaie-lause", () => {
    for (const rule of GAME_WORLD.rules) expect(rule.intent.trim().length, rule.id).toBeGreaterThan(10);
    for (const d of GAME_WORLD.dialogues) expect(d.intent.trim().length, d.id).toBeGreaterThan(10);
  });

  it("säännöt ja dialogit käyttävät vain rekisteröityjä lippuja, laskureita ja instansseja", () => {
    const flags: string[] = [], counters: string[] = [], instances: string[] = [];
    const addCond = (c?: Condition) => { if (c) { const r = conditionRefs(c); flags.push(...r.flags); counters.push(...r.counters); instances.push(...r.instances); } };
    const addFx = (e?: readonly Effect[]) => { if (e) { const r = effectRefs(e); flags.push(...r.flags); counters.push(...r.counters); instances.push(...r.instances); } };
    for (const rule of GAME_WORLD.rules) { addCond(rule.when); addFx(rule.then); }
    for (const d of GAME_WORLD.dialogues) {
      d.entries.forEach((e) => addCond(e.when));
      for (const n of Object.values(d.nodes)) n.choices.forEach((c) => { addCond(c.when); addFx(c.effects); });
    }
    flags.forEach((f) => expect(GAME_WORLD.flags[f], f).toBeDefined());
    counters.forEach((c) => expect(GAME_WORLD.counters[c], c).toBeDefined());
    instances.forEach((i) => expect(SCENE_ITEM_LABELS[i], i).toBeDefined());
  });

  it("dialogin solmut ja siirtymät ovat ehjiä ja jokaisessa solmussa on poistumistie", () => {
    for (const d of GAME_WORLD.dialogues) {
      d.entries.forEach((e) => expect(d.nodes[e.node], e.node).toBeDefined());
      expect(d.entries[d.entries.length - 1].when, "viimeinen aloitus on ehdoton").toBeUndefined();
      for (const [id, node] of Object.entries(d.nodes)) {
        expect(node.choices.length, id).toBeGreaterThan(0);
        node.choices.forEach((c) => { if (c.next) expect(d.nodes[c.next], c.next).toBeDefined(); });
        // Heräämisen puhe etenee valinta kerrallaan loppuun asti (`defeat.test.ts`); Esc sulkee senkin.
        if (!/^(wake|final)\./.test(id)) expect(node.choices.some((c) => !c.next), `${id}: sulkeva valinta`).toBe(true);
      }
    }
  });

  it("jokaisessa tilassa on avattavissa dialogi, jolla on valittavia vaihtoehtoja", () => {
    const { runtime } = setup();
    const active = runtime.startDialogue("lakeside", "tietaja");
    expect(active?.view.choices.length).toBeGreaterThan(0);
  });

  it("yhteenveto tulostuu suomeksi ja mainitsee tietäjän säännön", () => {
    const { runtime } = setup();
    const text = runtime.describe(finnishText);
    expect(text).toContain("sage.theft-noticed");
    expect(text).toContain("tuohikontti");
    expect(text).toContain("Dialogi sage.lakeside");
  });
});

describe("tietäjä ja tuohikontti", () => {
  it("tietäjällä on dialogi vain rannalla, ei pihalla eikä hävitetyllä rannalla", () => {
    const { runtime } = setup();
    expect(runtime.startDialogue("lakeside", "tietaja")).not.toBeNull();
    expect(runtime.startDialogue("yard", "tietaja")).toBeNull();
    expect(runtime.startDialogue("lakeruin", "tietaja")).toBeNull();
  });

  it("luvallinen polku: pyyntö antaa luvan, otto ei ole varkaus eikä jätä lokia", () => {
    const { store, runtime } = setup();
    const start = runtime.startDialogue("lakeside", "tietaja")!;
    expect(start.view.nodeId).toBe("greet");
    const asked = runtime.choose(start, "ask-pack");
    expect(asked.saved).toBe(true);
    if (!asked.saved) return;
    expect(asked.next?.view.nodeId).toBe("granted");
    expect(store.get().engine.flags["sage.permission"]).toBe(true);
    expect(store.get().world.sceneItems.takeModeOverrides).toEqual([{ instanceId: PACK.instanceId, takeMode: "allowed" }]);

    expect(takePack(store)).toBe("allowed");
    const state = store.get();
    expect(state.world.sceneItems.thefts).toHaveLength(0);
    expect(state.engine.flags["sage.robbed"]).toBeUndefined();
    expect(state.player.inventory.backpack).toBe("birch_bark_pack");
    expect(runtime.startDialogue("lakeside", "tietaja")!.view.nodeId).toBe("welcome");
  });

  it.each(["birch_bark_pack", "large_birch_bark_pack"] as const)("reppu %s estää konttipuheen myös aiemman luvan jälkeen", (backpack) => {
    const cases: Record<string, boolean>[] = [{}, { "sage.permission": true }, { "song.sleep.learned": true },
      { "song.sleep.learned": true, "louhi.banished": true }, { "sage.charmSeen": true, "sage.offeringAwaited": true }];
    for (const flags of cases) {
      const { store, runtime } = setup(flags);
      store.update((s) => ({ ...s, player: { ...s.player, inventory: { ...s.player.inventory, backpack } } }));
      const { view } = runtime.startDialogue("lakeside", "tietaja")!;
      expect(view.choices.map(c => c.id)).not.toContain("ask-pack");
      expect(view.variants).not.toContain("dialogue.sage.greet");
      expect(view.nodeId).not.toBe("granted");
      expect(questJournalEntries(store.get(), "fi").map(entry => entry.id)).not.toContain("sage-pack");
    }
  });

  it("luvaton polku: otto kirjaa varkauden, asettaa lipun ja laskurin ja tietäjä muistaa sen", () => {
    const { store, runtime } = setup();
    expect(takePack(store)).toBe("theft");
    const state = store.get();
    expect(state.world.sceneItems.thefts).toHaveLength(1);        // varkausloki säilyy
    expect(state.engine.flags["sage.robbed"]).toBe(true);          // moottorin seuraus samassa tallennuksessa
    expect(state.engine.counters["thefts.noticed"]).toBe(1);
    expect(state.world.sceneItems.takenInstanceIds).toContain(PACK.instanceId);

    const talk = runtime.startDialogue("lakeside", "tietaja")!;
    expect(talk.view.nodeId).toBe("robbed");
    expect(talk.view.choices.map((c) => c.id)).toEqual(["apologize", "leave"]);
    const apology = runtime.choose(talk, "apologize");
    expect(apology.saved && apology.next?.view.nodeId).toBe("forgiven");
    expect(store.get().engine.flags["sage.robbed"]).toBeUndefined();
    expect(store.get().engine.flags["sage.forgiven"]).toBe(true);
    expect(store.get().world.sceneItems.thefts).toHaveLength(1);   // anteeksianto ei pyyhi lokia
  });

  it("varkaus hävitetyllä rannalla ei herätä tietäjän seurausta", () => {
    const { store } = setup();
    takePack(store, "lakeruin");
    expect(store.get().engine.flags["sage.robbed"]).toBeUndefined();
    expect(store.get().world.sceneItems.thefts).toHaveLength(1);
  });

  it("explain kertoo varkaussäännön tilan", () => {
    const { runtime } = setup();
    const text = runtime.explain(finnishText, "sage.theft-noticed");
    expect(text).toContain("aie:");
    expect(text).toContain("Kun esine otetaan");
  });

  it("laulun opettelu: uhrin jälkeen valinta näkyy kunnes laulu on opittu ja pyytää harjoituksen UI:lta", () => {
    const { store, runtime } = setup(sleepReady);
    const start = runtime.startDialogue("lakeside", "tietaja")!;
    expect(start.view.choices.map((c) => c.id).filter(id => !id.startsWith("ask-other-songs"))).toEqual(["ask-pack", "ask-song-taught", "leave"]);
    const intro = runtime.choose(start, "ask-song-taught");
    expect(intro.saved && intro.next?.view.nodeId).toBe("songIntro");
    if (!intro.saved || !intro.next) return;
    const ready = runtime.choose(intro.next, "ready");
    expect(ready.saved && ready.actions).toEqual([{ kind: "songLesson", songId: "sleep" }]);
    expect(ready.saved && ready.next).toBeNull();
    // Valinta ei vielä opeta: lippu tulee vasta onnistuneesta harjoituksesta.
    expect(store.get().engine.flags["song.sleep.learned"]).toBeUndefined();
  });

  it("onnistunut harjoitus antaa laulun lipulla ja viestin; epäonnistunut, taisteluyhteys ja väärä paikka eivät", () => {
    const lesson = (success: boolean, context: "lesson" | "cast" = "lesson", sceneId = "lakeside", songId = "sleep") =>
      ({ type: "song.performed", songId, context, success, hits: success ? 6 : 2, sceneId }) as const;
    for (const event of [lesson(false), lesson(true, "cast"), lesson(true, "lesson", "yard"), lesson(true, "lesson", "lakeside", "bog")]) {
      const { store, runtime } = setup(sleepReady);
      runtime.post(event);
      expect(store.get().engine.flags["song.sleep.learned"], JSON.stringify(event)).toBeUndefined();
    }
    const { store, runtime } = setup(sleepReady);
    const first = runtime.post(lesson(true));
    expect(first.saved).toBe(true);
    expect(first.result.messages).toEqual([
      { text: "song.lesson.learned", sub: "song.lesson.learnedSub" },
    ]);
    expect(store.get().engine.flags["song.sleep.learned"]).toBe(true);
    // Toinen onnistuminen ei toista viestiä.
    expect(runtime.post(lesson(true)).result.messages).toHaveLength(0);
  });

  it("opetuksen jälkeen tietäjä puhuu opetetusta laulusta, eikä opettelua enää tarjota", () => {
    const { runtime } = setup(sleepReady);
    runtime.post({ type: "song.performed", songId: "sleep", context: "lesson", success: true, hits: 7, sceneId: "lakeside" });
    const talk = runtime.startDialogue("lakeside", "tietaja")!;
    expect(talk.view.nodeId).toBe("taught");
    expect(talk.view.choices.map((c) => c.id).filter(id => !id.startsWith("ask-other-songs"))).toEqual(["ask-pack", "leave"]);   // tuohikonttia voi vielä pyytää
    const ask = runtime.choose(talk, "ask-pack");
    expect(ask.saved && ask.next?.view.choices.map((c) => c.id)).not.toContain("ask-song");
  });

  it("varas voi oppia laulun vasta anteeksiannon jälkeen, ja loukattu tietäjä ei opeta", () => {
    const { store, runtime } = setup({ "sage.charmSeen": true });
    takePack(store);                                              // luvaton otto
    const robbed = runtime.startDialogue("lakeside", "tietaja")!;
    expect(robbed.view.choices.map((c) => c.id)).toEqual(["apologize", "leave"]);   // ei ask-song
    const forgiven = runtime.choose(robbed, "apologize");
    expect(forgiven.saved && forgiven.next?.view.choices.map((c) => c.id).filter(id => !id.startsWith("ask-other-songs"))).toEqual(["ask-song", "thanks"]);
  });

});

describe("Louhen karkotus (V5)", () => {
  const cast = (over: Record<string, unknown> = {}) => ({
    type: "song.performed", songId: "sleep", context: "cast", success: true, hits: 6,
    sceneId: "cairnfield", nearNpcId: "louhi", ...over,
  }) as import("./types").GameEvent;

  it("Louhen dialogi arpoo repliikin ja vetäytymisvastauksen kolmesta muodosta", () => {
    const { runtime } = setup();
    const talk = runtime.startDialogue("cairnfield", "louhi")!;
    expect(talk.view.nodeId).toBe("greet");
    expect(talk.view.variants).toEqual([
      "dialogue.louhi.greet", "dialogue.louhi.greet.2", "dialogue.louhi.greet.3",
    ]);
    expect(talk.view.choices.map((c) => c.id)).toEqual(["retreat", "challenge"]);
    expect(talk.view.choices[0].variants).toEqual([
      "dialogue.louhi.retreat", "dialogue.louhi.retreat.2", "dialogue.louhi.retreat.3",
    ]);
    expect(talk.view.choices[1].variants).toEqual(["dialogue.louhi.challenge"]);
  });

  it("vetäytyminen pyytää kartalle paluuta ja haaste nimetyn Louhi-kohtaamisen ilman pysyvää lippua", () => {
    const retreat = setup();
    const retreatTalk = retreat.runtime.startDialogue("cairnfield", "louhi")!;
    const left = retreat.runtime.choose(retreatTalk, "retreat");
    expect(left.saved && left.actions).toEqual([{ kind: "returnToMap" }]);
    expect(retreat.store.get().engine.flags["louhi.banished"]).toBeUndefined();

    const challenge = setup();
    const challengeTalk = challenge.runtime.startDialogue("cairnfield", "louhi")!;
    const provoked = challenge.runtime.choose(challengeTalk, "challenge");
    expect(provoked.saved && provoked.actions).toEqual([{ kind: "startEncounter", encounterId: "louhi" }]);
    expect(challenge.store.get().engine.flags["louhi.banished"]).toBeUndefined();
  });

  it("onnistunut laulu Louhen kuuluvilla asettaa lipun, paljastaa leirin ja pyytää poistamaan Louhen", () => {
    const { store, runtime } = setup();
    const out = runtime.post(cast());
    expect(out.saved).toBe(true);
    expect(out.result.fired.map((f) => f.ruleId)).toEqual(["louhi.banished"]);
    expect(out.result.actions).toEqual([{ kind: "removeNpc", npcId: "louhi" }]);
    expect(out.result.messages).toEqual([
      { text: "world.louhi.banished" },
      { text: "world.siteRevealed", sub: "raiderCamp.title" },
    ]);
    const state = store.get();
    expect(state.engine.flags["louhi.banished"]).toBe(true);
    expect(state.world.knownSiteIds).toContain("camp");
    expect(state.world.worldMinutes).toBe(0);                    // 3D ei kuluta maailma-aikaa
  });

  it("epäonnistunut yritys, kaukainen laulu, väärä kohtaus tai konteksti eivät karkota eivätkä rankaise", () => {
    for (const event of [
      cast({ success: false }), cast({ nearNpcId: undefined }), cast({ nearNpcId: "tietaja" }),
      cast({ sceneId: "lakeside" }), cast({ context: "lesson" }), cast({ songId: "bog" }),
    ]) {
      const { store, runtime } = setup();
      const before = store.get();
      const out = runtime.post(event);
      expect(out.result.fired, JSON.stringify(event)).toEqual([]);
      expect(out.result.actions).toEqual([]);
      expect(store.get(), JSON.stringify(event)).toBe(before);   // tila ei muutu lainkaan
    }
  });

  it("karkotus toimii vain kerran, ja uusi yritys onnistuneen jälkeen on harmiton", () => {
    const { runtime } = setup();
    runtime.post(cast({ success: false }));                       // epäonnistuminen ensin
    expect(runtime.post(cast()).result.fired).toHaveLength(1);
    const again = runtime.post(cast());
    expect(again.result.fired).toEqual([]);
    expect(again.result.skipped[0]).toMatchObject({ ruleId: "louhi.banished", why: "condition" });
    expect(again.result.actions).toEqual([]);
  });

  it("liput ja leiri säilyvät tallennuksen läpi (sivun uudelleenlataus)", () => {
    const { store, runtime } = setup();
    runtime.post(cast());
    const reloaded = parseCampaign(serializeCampaign(store.get()))!;
    expect(reloaded.engine.flags["louhi.banished"]).toBe(true);
    expect(reloaded.world.knownSiteIds).toContain("camp");
  });

  it("säännöstä generoitu yhteenveto kertoo karkotuksen suomeksi", () => {
    const { runtime } = setup();
    const text = runtime.describe(finnishText);
    expect(text).toContain("louhi.banished");
    expect(text).toContain("poistuu kohtauksesta");
    expect(text).toContain("paljastuu kartalle");
    expect(text).toContain("Louhi käskee kalmistolle tullutta pelaajaa poistumaan");
    expect(text).toContain("(+ 2 samaa tarkoittavaa muunnelmaa)");
    expect(text).toContain("käynnistetään kohtaaminen \"louhi\"");
    expect(text).toContain("palataan heti 2D-kartalle");
  });
});

describe("jousineito, emäntä ja nuori urho (V6)", () => {
  const heal = (over: Record<string, unknown> = {}) => ({
    type: "song.performed", songId: "heal", context: "cast", success: true, hits: 6,
    sceneId: "yard", nearNpcId: "jousineito", ...over,
  }) as import("./types").GameEvent;

  it("onnistunut parannuslaulu jousineidon kuuluvilla parantaa hänet ja pyytää 3D:tä nostamaan hänet seisomaan", () => {
    const { store, runtime } = setup(healReady);
    const out = runtime.post(heal());
    expect(out.result.fired.map((f) => f.ruleId)).toEqual(["archer.healed"]);
    expect(out.result.actions).toEqual([{ kind: "npcState", npcId: "jousineito", state: "healed" }]);
    expect(out.result.messages).toHaveLength(1);
    expect(store.get().engine.flags["archer.healed"]).toBe(true);
    expect(store.get().player.inventory.stacks.some((s) => s.itemId === "sky_iron_sword")).toBe(false);   // miekka vasta dialogissa
  });

  it("epäonnistunut (6 osumaa mutta ei onnistunut), kaukainen tai väärän kohtauksen parannus ei tee mitään; toistuva ei tee mitään", () => {
    for (const event of [heal({ success: false }), heal({ nearNpcId: undefined }), heal({ nearNpcId: "emanta" }), heal({ sceneId: "lakeside" }), heal({ context: "lesson" })]) {
      const { store, runtime } = setup(healReady);
      const before = store.get();
      expect(runtime.post(event).result.fired, JSON.stringify(event)).toEqual([]);
      expect(store.get()).toBe(before);
    }
    const { runtime } = setup(healReady);
    runtime.post(heal());
    expect(runtime.post(heal()).result.fired).toEqual([]);
  });

  it("jousineito antaa taivaanrautamiekan vain parannettuna, vain kerran ja vain laulamalla", () => {
    const { store, runtime } = setup(healReady);
    const wounded = runtime.startDialogue("yard", "jousineito")!;
    expect(wounded.view.nodeId).toBe("healUrgent");
    expect(wounded.view.choices.map((c) => c.id)).toEqual(["leave"]);
    runtime.post(heal());
    const reward = runtime.startDialogue("yard", "jousineito")!;
    expect(reward.view.nodeId).toBe("reward");
    const take = runtime.choose(reward, "take");
    expect(take.saved && take.messages).toHaveLength(1);
    const state = store.get();
    expect(state.player.inventory.stacks.some((s) => s.itemId === "sky_iron_sword")).toBe(true);
    expect(state.engine.flags["archer.gaveSword"]).toBe(true);
    expect(runtime.startDialogue("yard", "jousineito")!.view.nodeId).toBe("after");   // ei toista kertaa
  });

  describe("nuoliketju parannetulla jousineidolla", () => {
    const ids = (talk: { view: { choices: { id: string }[] } }) => talk.view.choices.map((c) => c.id);
    /** Onnistunut valinta (muuten testi kaatuu tähän). */
    const ok = <T extends { saved: boolean }>(out: T): Extract<T, { saved: true }> => {
      expect(out.saved).toBe(true);
      return out as Extract<T, { saved: true }>;
    };
    const setArrows = (store: ReturnType<typeof setup>["store"], count: number) => store.update((s) => {
      const stacks = s.player.inventory.stacks.filter((st) => st.itemId !== "arrow");
      return { ...s, player: { ...s.player, inventory: { ...s.player.inventory, stacks: count ? [...stacks, { itemId: "arrow" as const, quantity: count }] : stacks } } };
    });
    const healed = () => {
      const ctx = setup(healReady);
      ctx.runtime.post(heal());
      ctx.runtime.choose(ctx.runtime.startDialogue("yard", "jousineito")!, "take");
      return ctx;
    };

    it("nuolia voi pyytää vain, kun niitä on enintään viisi, ja vain kerran", () => {
      const { store, runtime } = healed();
      setArrows(store, ARCHER_ARROW_ASK_MAX + 1);
      expect(ids(runtime.startDialogue("yard", "jousineito")!)).not.toContain("ask-arrows");
      setArrows(store, ARCHER_ARROW_ASK_MAX);
      const talk = runtime.startDialogue("yard", "jousineito")!;
      expect(talk.view.nodeId).toBe("after");
      const asked = ok(runtime.choose(talk, "ask-arrows"));
      expect(asked.saved).toBe(true);
      expect(asked.messages[0]).toEqual({ text: "world.archer.arrows", sub: "world.archer.arrowsSub" });
      expect(itemCount(store.get(), "arrow")).toBe(ARCHER_ARROW_ASK_MAX + ARCHER_ARROW_GIFT);
      expect(store.get().engine.flags["archer.arrowsGiven"]).toBe(true);
      expect(asked.next?.view.nodeId).toBe("arrows");
      setArrows(store, 0);
      expect(ids(runtime.startDialogue("yard", "jousineito")!)).not.toContain("ask-arrows");
    });

    it("nuolien jälkeen neito kertoo tuntemattoman pajan paikan ja lopuksi pikkusällin sulituksesta", () => {
      const { store, runtime } = healed();
      expect(SMITHY_SITE).toBe(SMITHY_INSTANCE_ID);
      setArrows(store, 2);
      const before = runtime.startDialogue("yard", "jousineito")!;
      expect(ids(before)).not.toContain("ask-smithy");
      expect(ids(before)).not.toContain("talk-more");
      const arrows = ok(runtime.choose(before, "ask-arrows")).next!;
      expect(ids(arrows)).toEqual(["ask-smithy", "talk-more", "leave"]);
      expect(store.get().world.knownSiteIds).not.toContain(SMITHY_SITE);
      const smithy = ok(runtime.choose(arrows, "ask-smithy"));
      expect(store.get().world.knownSiteIds).toContain(SMITHY_SITE);
      expect(smithy.next?.view.nodeId).toBe("smithy");
      expect(ids(smithy.next!)).toEqual(["talk-more", "leave"]);
      const offer = ok(runtime.choose(smithy.next!, "talk-more")).next!;
      expect(offer.view.nodeId).toBe("fletcherOffer");
      expect(ids(offer)).toEqual(["hear-fletcher", "leave"]);
      const fletcher = ok(runtime.choose(offer, "hear-fletcher")).next!;
      expect(fletcher.view.nodeId).toBe("fletcher");
      expect(store.get().engine.flags["archer.toldFletcher"]).toBe(true);
      expect(ids(fletcher)).toEqual(["leave"]);
      expect(ids(runtime.startDialogue("yard", "jousineito")!)).toEqual(["leave"]);
    });

    it("jo tunnettua pajaa ei kerrota uudelleen", () => {
      const { store, runtime } = healed();
      store.update((s) => ({ ...s, world: { ...s.world, knownSiteIds: [...s.world.knownSiteIds, SMITHY_SITE] } }));
      setArrows(store, 1);
      const arrows = ok(runtime.choose(runtime.startDialogue("yard", "jousineito")!, "ask-arrows")).next!;
      expect(ids(arrows)).toEqual(["talk-more", "leave"]);
    });
  });

  it("täysi inventaario ei hävitä miekkaa: valinta epäonnistuu ja sen voi toistaa", () => {
    const { store, runtime } = setup(healReady);
    store.update((s) => ({
      ...s,
      player: { ...s.player, inventory: { ...s.player.inventory, stacks: Array.from({ length: BASE_INVENTORY_CAPACITY }, () => ({ itemId: "dried_fish" as const, quantity: 1 })) } },
    }));
    runtime.post(heal());
    const reward = runtime.startDialogue("yard", "jousineito")!;
    const failed = runtime.choose(reward, "take");
    expect(failed.saved).toBe(false);
    expect(store.get().engine.flags["archer.gaveSword"]).toBeUndefined();
    expect(runtime.startDialogue("yard", "jousineito")!.view.nodeId).toBe("reward");
  });

  for (const [first, second] of [["emanta", "emanta_b"], ["emanta_b", "emanta"]] as const) {
    it(`huhu on yksi emäntien kesken: ${first} kertoo sen ensin, ${second} ei toista`, () => {
      const { store, runtime } = setup();
      const talk = runtime.startDialogue("yard", first)!;
      expect(newsChoices(talk)).toEqual(["ask-news", "leave"]);
      const asked = runtime.choose(talk, "ask-news");
      expect(asked.saved && asked.next?.view.nodeId).toBe("rumor");
      expect(store.get().engine.flags["rumor.heard"]).toBe(true);
      expect(store.get().world.knownSiteIds).not.toContain("lakeside");
      expect(asked.saved && asked.next?.view.choices.map((c) => c.id)).toContain("ask-first-camp");
      for (const npc of [first, second]) {
        const again = runtime.startDialogue("yard", npc)!;
        expect(newsChoices(again)).not.toContain("ask-news");
        expect(newsChoices(again)).toContain("ask-first-camp");
      }
    });
  }

  it("emäntä tervehtii ensikertalaista, tuttua ja neidon parantajaa eri tavoin", () => {
    const { store, runtime } = setup({ "archer.wounded": true });
    const greet = (npc: "emanta" | "emanta_b") => {
      runtime.post({ type: "npc.talked", npcId: npc, sceneId: "yard" });   // kuten 3D:n puhe
      return runtime.startDialogue("yard", npc)!.view.nodeId;
    };
    const leave = () => { for (const npcId of ["emanta", "emanta_b", "jousineito"]) runtime.post({ type: "npc.leftBehind", npcId, sceneId: "yard" }); };
    // Ensimmäisellä käynnillä haavoittunut neito on paikalla.
    expect(greet("emanta")).toBe("greetWounded");
    expect(greet("emanta")).toBe("greetWounded");                         // sama käynti: yhä ensitapaaminen
    expect(greet("emanta_b")).toBe("greet");
    store.update((s) => ({ ...s, engine: { ...s.engine, flags: { ...s.engine.flags, ...healReady } } }));
    expect(greet("emanta")).toBe("greetUrgent");
    runtime.post(heal());
    expect(greet("emanta")).toBe("greet");
    leave();
    expect(greet("emanta")).toBe("greetHealer");
    expect(greet("emanta_b")).toBe("greetAgain");                          // toisen talon emännällä ei neitoa
    // Emäntä, jota ei puhuteltu, ei muista.
    const other = setup();
    other.runtime.post({ type: "npc.leftBehind", npcId: "emanta_b", sceneId: "yard" });
    expect(other.runtime.startDialogue("yard", "emanta_b")!.view.nodeId).toBe("greet");
    // Kuollut neito: tuttu tervehdys ilman parantajaa.
    const dead = setup(healReady);
    dead.runtime.post({ type: "npc.talked", npcId: "emanta", sceneId: "yard" });
    dead.runtime.post({ type: "npc.leftBehind", npcId: "jousineito", sceneId: "yard" });
    dead.runtime.post({ type: "npc.leftBehind", npcId: "emanta", sceneId: "yard" });
    expect(dead.store.get().engine.flags["archer.dead"]).toBe(true);
    expect(dead.runtime.startDialogue("yard", "emanta")!.view.nodeId).toBe("greetAgain");
    expect(store.get().engine.flags["emanta.met"]).toBe(true);
  });

  it("nuorella urholla on dialogi pihassa, mutta tietäjällä ei enää ole (yksi tietäjä, rannalla)", () => {
    const { runtime } = setup();
    expect(runtime.startDialogue("yard", "urho")?.view.nodeId).toBe("greet");
    expect(runtime.startDialogue("yard", "urho")?.view.choices.map((c) => c.id)).toEqual(["leave"]);
    expect(runtime.startDialogue("yard", "tietaja")).toBeNull();
  });

  it("opetuksen jälkeen loitsija on vielä etsittävä", () => {
    const { store, runtime } = setup(sleepReady);
    runtime.post({ type: "song.performed", songId: "sleep", context: "lesson", success: true, hits: 7, sceneId: "lakeside" });
    expect(store.get().world.knownSiteIds).not.toContain("cairnfield");
  });
});

describe("jousineidon parannus: 6/8 osumaa ja kolme yritystä (2026-11-22)", () => {
  const heal = (hits: number, over: Record<string, unknown> = {}) => ({
    type: "song.performed", songId: "heal", context: "cast", success: hits >= 4, hits,
    sceneId: "yard", nearNpcId: "jousineito", ...over,
  }) as GameEvent;
  const fired = (out: { result: { fired: { ruleId: string }[] } }) => out.result.fired.map((f) => f.ruleId);

  it("viisi osumaa ei riitä: yritys kirjataan, pelaaja kuulee vaatimuksen ja neito sanoo laulun ei tepsineen", () => {
    const { store, runtime } = setup(healReady);
    const out = runtime.post(heal(5));
    expect(fired(out)).toEqual(["archer.heal-failed-first"]);
    expect(out.result.messages[0]).toEqual({ text: "world.archer.songFailed", sub: "world.archer.needsHits" });
    expect(store.get().engine.counters["archer.healFails"]).toBe(1);
    expect(store.get().engine.flags["archer.healed"]).toBeUndefined();
    expect(runtime.startDialogue("yard", "jousineito")!.view.nodeId).toBe("fading");
  });

  it("kuusi osumaa parantaa myös kahden epäonnistumisen jälkeen", () => {
    const { store, runtime } = setup(healReady);
    runtime.post(heal(2));
    const second = runtime.post(heal(0, { success: false }));
    expect(fired(second)).toEqual(["archer.heal-failed-second"]);
    expect(second.result.messages[0].sub).toBe("world.archer.lastTry");
    expect(fired(runtime.post(heal(6)))).toEqual(["archer.healed"]);
    expect(store.get().engine.flags["archer.dead"]).toBeUndefined();
  });

  it("kolmas epäonnistuminen tappaa neidon vuoteelle; sen jälkeen laulu ei tee mitään", () => {
    const { store, runtime } = setup(healReady);
    runtime.post(heal(5));
    runtime.post(heal(4));
    const third = runtime.post(heal(3));
    expect(fired(third)).toEqual(["archer.died-song"]);
    expect(third.result.actions).toEqual([{ kind: "npcState", npcId: "jousineito", state: "dead" }]);
    expect(store.get().engine.flags["archer.dead"]).toBe(true);
    expect(store.get().engine.counters["archer.healFails"]).toBe(3);
    expect(fired(runtime.post(heal(8)))).toEqual([]);
    expect(fired(runtime.post(heal(1)))).toEqual([]);
  });

  it("pihasta lähtö tappaa neidon vain, jos hän on haavoittunut ja pelaaja osaa parannuslaulun", () => {
    const leave = { type: "npc.leftBehind", npcId: "jousineito", sceneId: "yard" } as const;
    const { store, runtime } = setup(healReady);
    expect(fired(runtime.post({ type: "npc.leftBehind", npcId: "emanta", sceneId: "yard" }))).toEqual([]);
    expect(fired(runtime.post(leave))).toEqual(["archer.died-left"]);
    expect(store.get().engine.flags["archer.dead"]).toBe(true);

    const stillWounded = setup({ "archer.wounded": true });
    expect(fired(stillWounded.runtime.post(leave))).toEqual([]);
    expect(stillWounded.store.get().engine.flags["archer.dead"]).toBeUndefined();

    const healed = setup(healReady);
    healed.runtime.post(heal(7));
    expect(fired(healed.runtime.post(leave))).toEqual([]);
    expect(healed.store.get().engine.flags["archer.dead"]).toBeUndefined();
  });

  it("emäntä kertoo kuolleesta neidosta: ei ollut laulajaa eikä rohtojen sitojaa", () => {
    const { runtime } = setup(healReady);
    expect(runtime.startDialogue("yard", "emanta")!.view.choices.some((c) => c.id === "ask-maiden")).toBe(false);
    runtime.post({ type: "npc.leftBehind", npcId: "jousineito", sceneId: "yard" });
    const talk = runtime.startDialogue("yard", "emanta")!;
    expect(newsChoices(talk)).toEqual(["ask-news", "ask-maiden", "leave"]);
    const told = runtime.choose(talk, "ask-maiden");
    expect(told.saved && told.next?.view.nodeId).toBe("maidenDied");
  });
});

describe("huhun jälkeen kumpi tahansa emäntä neuvoo metsästysapajan kerran kuussa", () => {
  function withHunts(ids: string[]) {
    const ctx = setup();
    ctx.store.update((s) => ({
      ...s,
      engine: { ...s.engine, flags: { ...s.engine.flags, "rumor.heard": true } },
      world: {
        ...s.world,
        siteInstances: [
          ...s.world.siteInstances,
          ...ids.map((id, i) => ({ id, kind: "hunt" as const, x: 2 + i * 14, y: 2 + i * 14, archer: false })),
        ],
      },
    }));
    return ctx;
  }
  const ask = (runtime: ReturnType<typeof setup>["runtime"]) => {
    const talk = runtime.startDialogue("yard", "emanta_b")!;
    const choice = talk.view.choices.find((c) => c.id.startsWith("ask-news"))!;
    const out = runtime.choose(talk, choice.id);
    if (!out.saved) throw new Error("valinta epäonnistui");
    return out;
  };

  it("paljastaa sankaria lähimmän tuntemattoman apajan ja muistaa kuun", () => {
    const { store, runtime } = withHunts(["hunt-a", "hunt-b"]);
    const hero = { x: store.get().world.x, y: store.get().world.y };
    const near = [{ id: "hunt-a", x: 2, y: 2 }, { id: "hunt-b", x: 16, y: 16 }]
      .sort((a, b) => Math.max(Math.abs(a.x - hero.x), Math.abs(a.y - hero.y)) - Math.max(Math.abs(b.x - hero.x), Math.abs(b.y - hero.y)))[0].id;
    const out = ask(runtime);
    expect(out.next?.view.nodeId).toBe("huntTip");
    expect(out.messages).toEqual([{ text: "world.siteRevealed", sub: "world.site.hunt" }]);
    expect(store.get().world.knownSiteIds).toContain(near);
    expect(store.get().engine.counters["emanta.huntTipMoon"]).toBe(1);
    // Samalla kuulla ei uutta, vaikka toinen apaja on vielä tuntematon.
    expect(ask(runtime).next?.view.nodeId).toBe("noNews");
    // Tällä siemenellä seuraavan kuun vinkki on uusi harju.
    store.update((s) => ({ ...s, world: { ...s.world, worldMinutes: s.world.worldMinutes + WORLD_MINUTES_PER_MOON } }));
    const ridgeTip = ask(runtime);
    expect(ridgeTip.next?.view.nodeId).toBe("huntTip");
    expect(ridgeTip.messages).toEqual([{ text: "world.siteRevealed", sub: "world.site.esker" }]);
    const esker = store.get().world.siteInstances.find((site) => site.kind === "esker");
    expect(esker).toBeDefined();
    expect(store.get().world.knownSiteIds).toContain(esker?.id);
    expect(ask(runtime).next?.view.nodeId).toBe("noNews");
    // Kun harju on jo olemassa, seuraava vinkki paljastaa jäljellä olevan jänisapajan.
    store.update((s) => ({ ...s, world: { ...s.world, worldMinutes: s.world.worldMinutes + WORLD_MINUTES_PER_MOON } }));
    expect(ask(runtime).next?.view.nodeId).toBe("huntTip");
    expect(store.get().world.knownSiteIds).toEqual(expect.arrayContaining(["hunt-a", "hunt-b"]));
    // Kaikki tiedossa: ei uutta, vaikka kuu vaihtuu.
    store.update((s) => ({ ...s, world: { ...s.world, worldMinutes: s.world.worldMinutes + WORLD_MINUTES_PER_MOON } }));
    expect(ask(runtime).next?.view.nodeId).toBe("noNews");
  });

  it("ilman apajia vastaus on aina, ettei tältä kuulta ole uutta", () => {
    const { store, runtime } = setup();
    store.update((s) => ({
      ...s,
      engine: { ...s.engine, flags: { ...s.engine.flags, "rumor.heard": true } },
      world: { ...s.world, siteInstances: s.world.siteInstances.filter((i) => i.kind !== "hunt") },
    }));
    expect(ask(runtime).next?.view.nodeId).toBe("noNews");
  });
});

describe("sepän pajan dialogit ja lihavaihto", () => {
  type Store = ReturnType<typeof setup>["store"];
  const spear: SceneItemDefinition = {
    instanceId: SMITHY_SPEAR, siteId: "smithy", itemId: "spear", quantity: 1, takeMode: "theft", ownerId: "seppa",
  };
  const ids = (talk: { view: { choices: { id: string }[] } }) => talk.view.choices.map((c) => c.id);
  // Jousi ja nuolet pois, jotta 16 lihaa (neljä pinoa) mahtuu kuuteen peruspaikkaan rieskojen kanssa.
  const giveMeat = (store: Store, hare: number, boar = 0) => store.update((s) => {
    let inventory = { ...s.player.inventory, stacks: s.player.inventory.stacks.filter((st) => st.itemId !== "bow" && st.itemId !== "arrow") };
    if (hare) inventory = tryAddItem(inventory, "hare_meat", hare)!;
    if (boar) inventory = tryAddItem(inventory, "boar_meat", boar)!;
    return { ...s, player: { ...s.player, inventory } };
  });
  const smith = (runtime: ReturnType<typeof setup>["runtime"]) => runtime.startDialogue("smithy", "seppa")!;
  const trade = (runtime: ReturnType<typeof setup>["runtime"]) => runtime.choose(smith(runtime), "trade-meat");
  const leave = (runtime: ReturnType<typeof setup>["runtime"]) =>
    runtime.post({ type: "npc.leftBehind", npcId: "seppa", sceneId: "smithy" });
  function take(store: Store, item: SceneItemDefinition) {
    let out: ReturnType<typeof takeSceneItemWithEvents> | null = null;
    store.update((s) => { const r = takeSceneItemWithEvents(s, item, "smithy", GAME_WORLD); out = r; return r.state; });
    return out!;
  }

  it("vaihtovalinta vaatii yhteensä kahdeksan lihaa ja ottaa tasan kahdeksan atomisesti", () => {
    const seven = setup();
    giveMeat(seven.store, 4, 3);
    expect(ids(smith(seven.runtime))).not.toContain("trade-meat");

    expect(ids(smith(seven.runtime))).not.toContain("trade-leaf");
    const eight = setup();
    giveMeat(eight.store, 4, 4);
    expect(ids(smith(eight.runtime))).toContain("trade-meat");
    expect(trade(eight.runtime).saved).toBe(true);
    expect(itemCount(eight.store.get(), "hare_meat") + itemCount(eight.store.get(), "boar_meat")).toBe(0);

    const sixteen = setup();
    giveMeat(sixteen.store, 8, 8);
    expect(trade(sixteen.runtime).saved).toBe(true);
    expect(itemCount(sixteen.store.get(), "hare_meat") + itemCount(sixteen.store.get(), "boar_meat")).toBe(8);
    expect(smith(sixteen.runtime).view.nodeId).toBe("collectSpear");
  });

  it("lehtikeihäs odottaa telineessä paluuseen asti ja sulkee pitkän keihään kaupan", () => {
    const { store, runtime } = setup();
    giveMeat(store, 8, 8);
    const offer = smith(runtime);
    expect(runtime.choose(offer, "trade-leaf").saved).toBe(true);
    expect(runtime.choose(offer, "trade-meat").saved).toBe(false);
    expect(itemCount(store.get(), "hare_meat") + itemCount(store.get(), "boar_meat")).toBe(8);
    leave(runtime);
    runtime.post({ type: "scene.entered", sceneId: "smithy" });
    expect(smith(runtime).view.nodeId).toBe("collectSpear");
    const before = itemCount(store.get(), "spear");
    expect(take(store, spear).take).toMatchObject({ status: "taken", takeMode: "allowed" });
    expect(itemCount(store.get(), "leaf_spear")).toBe(1);
    expect(itemCount(store.get(), "spear")).toBe(before);
    expect(smith(runtime).view.nodeId).toBe("soldOut");
  });

  it("liha avaa vain keihään, eikä seppä tee toista vaihtoa myöhemmälläkään käynnillä", () => {
    const { store, runtime } = setup();
    giveMeat(store, SMITHY_MEAT_PRICE, SMITHY_MEAT_PRICE);
    expect(sceneItemTakeMode(store.get(), spear)).toBe("theft");
    const offer = smith(runtime);
    expect(runtime.choose(offer, "trade-meat").saved).toBe(true);
    expect(runtime.choose(offer, "trade-meat").saved).toBe(false);
    expect(store.get().world.sceneItems.takeModeOverrides).toEqual([{ instanceId: SMITHY_SPEAR, takeMode: "allowed" }]);
    leave(runtime);
    runtime.post({ type: "scene.entered", sceneId: "smithy" });
    expect(smith(runtime).view.nodeId).toBe("collectSpear");
    expect(take(store, spear).take).toMatchObject({ status: "taken", takeMode: "allowed" });
    expect(runtime.choose(offer, "trade-meat").saved).toBe(false);
    expect(store.get().engine.flags["smithy.exchangeOpen"]).toBeUndefined();
    expect(smith(runtime).view.nodeId).toBe("soldOut");
    leave(runtime);
    store.update((s) => ({ ...s, world: { ...s.world, worldMinutes: 2 * WORLD_MINUTES_PER_MOON } }));
    expect(smith(runtime).view.nodeId).toBe("soldOut");
    expect(ids(smith(runtime))).toEqual(["ask-runes", "leave"]);
  });

  it("keihään varastaminen sulkee kaupan eikä oikeuta vanhaan noutoon", () => {
    const { store, runtime } = setup();
    expect(take(store, spear).take).toMatchObject({ status: "taken", takeMode: "theft" });
    expect(smith(runtime).view.nodeId).toBe("soldOut");
  });

  it("vanhan tallenteen maksetut säärisuojat saa sepältä kerran, vaikka tavaratila olisi ensin täynnä", () => {
    const { store, runtime } = setup({ "smithy.exchangeOpen": true, "smithy.tradeMade": true });
    const old = parseCampaign(serializeCampaign(store.get()))!;
    old.world.sceneItems.takenInstanceIds = [SMITHY_SPEAR];
    old.world.sceneItems.takeModeOverrides = [{ instanceId: "smithy.greaves", takeMode: "allowed" }];
    old.player.inventory = tryAddItem(old.player.inventory, "sword", 3)!;
    store.update(() => parseCampaign(serializeCampaign(old))!);
    expect(smith(runtime).view.nodeId).toBe("oldGreaves");
    expect(runtime.choose(smith(runtime), "collect-greaves").saved).toBe(false);
    expect(store.get().engine.flags["smithy.exchangeOpen"]).toBe(true);
    store.update((s) => ({ ...s, player: { ...s.player, inventory: createCampaign().player.inventory } }));
    expect(runtime.choose(smith(runtime), "collect-greaves").saved).toBe(true);
    expect(itemCount(store.get(), "iron_greaves")).toBe(1);
    expect(smith(runtime).view.nodeId).toBe("soldOut");
  });

  it("pikkusälli kysyy koirasta vain työasetelmassa", () => {
    const { runtime } = setup();
    expect(ids(runtime.startDialogue("smithy", "pikkusalli")!)).toContain("ask-dog");
    expect(ids(runtime.startDialogue("smithy", "pikkusalli-koira")!)).not.toContain("ask-dog");
  });

  it("pikkusällin tervehdys kertoo juoksentelevasta koirasta, kun koira ei ole hänen vierellään", () => {
    const { runtime } = setup();
    expect(runtime.startDialogue("smithy", "pikkusalli-koira")!.view.text).toBe("dialogue.smithy.child.greetDog");
    const away = runtime.startDialogue("smithy", "pikkusalli-koira", "dogAway")!;
    expect(away.view.text).toBe("dialogue.smithy.child.greetDogAway");
    expect(ids(away)).not.toContain("ask-dog");
  });

  it("sälli paljastaa jousineidon satunnaistetun maatilan vain kerran", () => {
    const { store, runtime } = setup();
    const archerYard = store.get().world.siteInstances.find((site) => site.kind === "yard" && site.archer)!.id;
    const first = runtime.startDialogue("smithy", "salli")!;
    expect(ids(first)).toContain("ask-sweetheart");
    const told = runtime.choose(first, "ask-sweetheart");
    expect(told.saved && told.next?.view.nodeId).toBe("sweetheart");
    expect(told.saved && told.messages).toEqual([{ text: "world.siteRevealed", sub: "world.site.archerYard" }]);
    expect(store.get().world.knownSiteIds).toContain(archerYard);
    expect(store.get().engine.flags["smithy.salliToldArcherYard"]).toBe(true);
    expect(ids(runtime.startDialogue("smithy", "salli")!)).not.toContain("ask-sweetheart");
  });

  it("sanan voi viedä vasta jousineidosta kysymisen jälkeen, vaikka hänen pihansa oli jo tiedossa", () => {
    const { store, runtime } = setup({ "archer.wounded": true });
    const archerYard = store.get().world.siteInstances.find((site) => site.kind === "yard" && site.archer)!.id;
    store.update((s) => ({ ...s, world: { ...s.world, knownSiteIds: [...s.world.knownSiteIds, archerYard] } }));
    const maiden = () => runtime.startDialogue("yard", "jousineito")!;
    const apprentice = runtime.startDialogue("smithy", "salli")!;
    expect(ids(maiden())).not.toContain("send-word");
    expect(runtime.choose(apprentice, "ask-craft").saved).toBe(true);
    expect(ids(maiden())).not.toContain("send-word");
    const asked = runtime.choose(apprentice, "ask-sweetheart");
    expect(asked.saved && asked.messages).toEqual([]);
    expect(ids(maiden())).toContain("send-word");
  });
});

describe("repliikkien muunnelmat", () => {
  it("jokaisella NPC:n repliikillä on vähintään kolme erilaista muunnelmaa (englanninkieliset avaimet tarkistaa tyyppi)", () => {
    for (const d of GAME_WORLD.dialogues) {
      // Tyhjän leirin nuotio ei ole hahmo: kerran nähtävä teksti on omistajan antama (2026-12-07).
      if (d.npcId === "leirinuotio") continue;
      // Kotirannan jäljet ovat esineitä, joita tutkitaan yleensä kerran.
      if ((HOME_CLUES as readonly string[]).includes(d.npcId) || d.npcId === "rovio") continue;
      for (const [id, node] of Object.entries(d.nodes)) {
        if (id.startsWith("final.")) continue;   // loppukohtaus nähdään kerran matkassa
        const variants = nodeVariants(node);
        expect(variants.length, `${d.id}/${id}`).toBeGreaterThanOrEqual(3);
        expect(new Set(variants.map((k) => finnishText(k))).size, `${d.id}/${id} FI`).toBe(variants.length);
      }
    }
  });

  it("ei uutta -vastauksella on runsaasti vaihtelua (omistajan toive)", () => {
    const node = GAME_WORLD.dialogues.find((d) => d.npcId === "emanta_b")!.nodes.noNews;
    expect(nodeVariants(node).length).toBeGreaterThanOrEqual(6);
  });
});

describe("emäntien pöytäruoka: varkaus, sovitus ja pyytäminen (2026-11-22)", () => {
  type Npc = "emanta" | "emanta_b";
  type Store = ReturnType<typeof setup>["store"];
  const yardOf = (store: Store, npc: Npc) =>
    store.get().world.siteInstances.find((i) => i.kind === "yard" && i.archer === (npc === "emanta"))!.id;
  const table = (store: Store, npc: Npc, what: "bread" | "fish"): SceneItemDefinition => {
    const yard = yardOf(store, npc);
    return what === "bread"
      ? { instanceId: `${yard}.table-flatbread`, siteId: yard, itemId: "barley_flatbread", quantity: 3, takeMode: "theft", ownerId: npc }
      : { instanceId: `${yard}.table-dried-fish`, siteId: yard, itemId: "dried_fish", quantity: 3, takeMode: "theft", ownerId: npc };
  };
  function take(store: Store, item: SceneItemDefinition) {
    let out: ReturnType<typeof takeSceneItemWithEvents> | null = null;
    store.update((s) => { const r = takeSceneItemWithEvents(s, item, "yard", GAME_WORLD); out = r; return r.state; });
    return out!;
  }
  function addHares(store: Store, n: number) {
    store.update((s) => ({ ...s, player: { ...s.player, inventory: tryAddItem(s.player.inventory, "hare_meat", n)! } }));
  }
  /** Siirtää ajan kuunkiertoon, jolla emännän kala-arpa osuu (`fish`) tai ei osu. */
  function moonWhere(store: Store, npc: Npc, fish: boolean) {
    for (let i = 0; i < 64; i++) {
      const s = { ...store.get(), world: { ...store.get().world, worldMinutes: i * WORLD_MINUTES_PER_MOON + 60 } };
      if ((moonRoll(s, `${npc}.fish`) < FISH_RUN_CHANCE) === fish) { store.update(() => s); return; }
    }
    throw new Error("sopivaa kuuta ei löytynyt");
  }
  const ids = (talk: { view: { choices: { id: string }[] } }) => talk.view.choices.map((c) => c.id);

  it("roolitunniste osoittaa oikean talon pöytään", () => {
    const { store } = setup();
    expect(resolveInstanceId(store.get(), "@archerYard.table-flatbread")).toBe(`${yardOf(store, "emanta")}.table-flatbread`);
    expect(resolveInstanceId(store.get(), "@otherYard.table-dried-fish")).toBe(`${yardOf(store, "emanta_b")}.table-dried-fish`);
    expect(yardOf(store, "emanta")).not.toBe(yardOf(store, "emanta_b"));
    expect(resolveInstanceId(store.get(), "lakeside.sage-pack")).toBe("lakeside.sage-pack");
  });

  it("kala-arpa vaihtelee kuunkierroittain, mutta pysyy kuun sisällä samana", () => {
    const { store } = setup();
    const at = (minutes: number) => moonRoll({ ...store.get(), world: { ...store.get().world, worldMinutes: minutes } }, "emanta.fish");
    expect(at(60)).toBe(at(WORLD_MINUTES_PER_MOON - 60));
    const hits = Array.from({ length: 200 }, (_, i) => at(i * WORLD_MINUTES_PER_MOON + 60) < FISH_RUN_CHANCE).filter(Boolean).length;
    expect(hits).toBeGreaterThan(70);
    expect(hits).toBeLessThan(130);
    // Emäntien arvat eivät korreloi: lähes samanlaiset suolat eivät anna samaa tulosta.
    const atB = (minutes: number) => moonRoll({ ...store.get(), world: { ...store.get().world, worldMinutes: minutes } }, "emanta_b.fish");
    const agree = Array.from({ length: 200 }, (_, i) => i * WORLD_MINUTES_PER_MOON + 60)
      .filter((m) => (at(m) < FISH_RUN_CHANCE) === (atB(m) < FISH_RUN_CHANCE)).length;
    expect(agree).toBeGreaterThan(70);
    expect(agree).toBeLessThan(130);
  });

  for (const npc of ["emanta", "emanta_b"] as const) {
    it(`${npc}: varkaus näkyy heti samalla käynnillä, ja kaksi jänistä lepyttää`, () => {
      const { store, runtime } = setup();
      const other: Npc = npc === "emanta" ? "emanta_b" : "emanta";
      const r = take(store, table(store, npc, "bread"));
      expect(r.take.status === "taken" && r.take.takeMode).toBe("theft");
      expect(r.post?.messages[0].text).toBe("world.emanta.theftNoticed");
      expect(store.get().engine.counters["thefts.noticed"]).toBe(1);
      // Ilman jäniksiä vain lähteminen; toinen emäntä ei tiedä mitään.
      const angry = runtime.startDialogue("yard", npc)!;
      expect(angry.view.nodeId).toBe("robbed");
      expect(ids(angry)).toEqual(["leave"]);
      expect(runtime.startDialogue("yard", other)!.view.nodeId).toMatch(/^greet/);
      // Yksi jänis ei riitä.
      addHares(store, 1);
      expect(ids(runtime.startDialogue("yard", npc)!)).toEqual(["leave"]);
      addHares(store, 1);
      const pay = runtime.startDialogue("yard", npc)!;
      expect(ids(pay)).toEqual(["give-hares", "leave"]);
      const paid = runtime.choose(pay, "give-hares");
      expect(paid.saved && paid.next?.view.nodeId).toBe("appeased");
      expect(itemCount(store.get(), "hare_meat")).toBe(0);
      expect(runtime.startDialogue("yard", npc)!.view.nodeId).toMatch(/^greet/);
      // Uusi varkaus suututtaa uudelleen.
      take(store, table(store, npc, "fish"));
      expect(runtime.startDialogue("yard", npc)!.view.nodeId).toBe("robbed");
    });
  }

  it("kalaonnen kuulla emäntä antaa kalat pyytämällä, rieskat jäävät varastettaviksi", () => {
    const { store, runtime } = setup();
    moonWhere(store, "emanta", true);
    const talk = runtime.startDialogue("yard", "emanta")!;
    expect(ids(talk)).toContain("ask-food-fish");
    expect(ids(talk)).not.toContain("ask-food-meat");
    const out = runtime.choose(talk, "ask-food-fish");
    expect(out.saved && out.next?.view.nodeId).toBe("foodFish");
    expect(out.saved && out.messages[0].text).toBe("world.emanta.fishAllowed");
    expect(sceneItemTakeMode(store.get(), table(store, "emanta", "fish"))).toBe("allowed");
    expect(sceneItemTakeMode(store.get(), table(store, "emanta", "bread"))).toBe("theft");
    const fish = take(store, table(store, "emanta", "fish"));
    expect(fish.take.status === "taken" && fish.take.takeMode).toBe("allowed");
    expect(store.get().engine.flags["emanta.robbed"]).toBeUndefined();
    // Kalat viety: rieskoista pitää nyt tarjota jänistä.
    expect(ids(runtime.startDialogue("yard", "emanta")!)).toContain("ask-food-meat");
  });

  it("lihapulan kuulla yksi jänis antaa luvan ottaa sekä rieskat että kalat", () => {
    const { store, runtime } = setup();
    moonWhere(store, "emanta_b", false);
    const talk = runtime.startDialogue("yard", "emanta_b")!;
    expect(ids(talk)).toContain("ask-food-meat");
    const meat = runtime.choose(talk, "ask-food-meat");
    if (!meat.saved || !meat.next) throw new Error("valinta epäonnistui");
    expect(meat.next.view.nodeId).toBe("foodMeat");
    expect(ids(meat.next)).toEqual(["no-hare"]);          // ei jänistä: ei tarjousta
    addHares(store, 3);
    const again = runtime.choose(runtime.startDialogue("yard", "emanta_b")!, "ask-food-meat");
    if (!again.saved || !again.next) throw new Error("valinta epäonnistui");
    expect(ids(again.next)).toEqual(["offer-hare", "no-hare"]);
    const traded = runtime.choose(again.next, "offer-hare");
    expect(traded.saved && traded.next?.view.nodeId).toBe("foodTraded");
    expect(itemCount(store.get(), "hare_meat")).toBe(2);
    expect(sceneItemTakeMode(store.get(), table(store, "emanta_b", "bread"))).toBe("allowed");
    expect(sceneItemTakeMode(store.get(), table(store, "emanta_b", "fish"))).toBe("allowed");
    expect(ids(runtime.startDialogue("yard", "emanta_b")!).some((id) => id.startsWith("ask-food"))).toBe(false);
    take(store, table(store, "emanta_b", "bread"));
    take(store, table(store, "emanta_b", "fish"));
    expect(store.get().engine.flags["emanta_b.robbed"]).toBeUndefined();
    // Toisen talon lupa ei koske jousineidon taloa.
    expect(sceneItemTakeMode(store.get(), table(store, "emanta", "bread"))).toBe("theft");
  });

  it("tyhjästä pöydästä ei voi pyytää", () => {
    const { store, runtime } = setup();
    moonWhere(store, "emanta", false);
    take(store, table(store, "emanta", "bread"));
    take(store, table(store, "emanta", "fish"));
    addHares(store, 2);
    runtime.choose(runtime.startDialogue("yard", "emanta")!, "give-hares");
    expect(ids(runtime.startDialogue("yard", "emanta")!).some((id) => id.startsWith("ask-food"))).toBe(false);
  });
});

describe("kuppikivi: Ukon muistaminen kerran kuussa molemmilla kalmistoilla (2026-11-22)", () => {
  const talk = (runtime: ReturnType<typeof setup>["runtime"]) => runtime.startDialogue("cairnfield", "kuppikivi")!;

  it("muistaminen antaa Ukon siunauksen ja kirjaa kuun; saman kuun aikana kivi vaikenee", () => {
    const { store, runtime } = setup();
    const first = talk(runtime);
    expect(first.view.nodeId).toBe("stone");
    expect(first.view.choices.map((c) => c.id)).toEqual(["remember-ukko", "leave"]);
    const out = runtime.choose(first, "remember-ukko");
    if (!out.saved) throw new Error("valinta epäonnistui");
    expect(out.next?.view.nodeId).toBe("blessed");
    expect(out.messages[0].text).toBe("world.ukko.blessed");
    expect(store.get().player.effects.map((e) => e.id)).toEqual(["ukko_blessing"]);
    expect(store.get().engine.counters["ukko.rememberedMoon"]).toBe(1);

    // Sama kuu (myös toisella kalmistolla, sama kohtaus ja kivi): vain tyhjä muistelu.
    const again = talk(runtime);
    expect(again.view.nodeId).toBe("silent");
    expect(again.view.choices.map((c) => c.id)).toEqual(["recall", "leave"]);
    const before = store.get();
    const recall = runtime.choose(again, "recall");
    expect(recall.saved && recall.next).toBeNull();
    expect(store.get().player.effects).toEqual(before.player.effects);

    // Uusi kuu: muistaminen on taas tarjolla.
    store.update((s) => ({ ...s, world: { ...s.world, worldMinutes: s.world.worldMinutes + WORLD_MINUTES_PER_MOON } }));
    expect(talk(runtime).view.nodeId).toBe("stone");
  });

  it("muistaminen ei vaadi lihaa eikä ota esineitä", () => {
    const { store, runtime } = setup();
    const before = store.get().player.inventory;
    runtime.choose(talk(runtime), "remember-ukko");
    expect(store.get().player.inventory).toEqual(before);
  });

  it("yhteenveto kertoo siunauksen suomeksi", () => {
    const { runtime } = setup();
    expect(runtime.describe(finnishText)).toContain("Ukon siunaus");
  });
});

describe("tietäjän uhri ennen laulua ja uhrikalmisto (2026-11-22)", () => {
  const sage = (runtime: ReturnType<typeof setup>["runtime"]) => runtime.startDialogue("lakeside", "tietaja")!;
  const stone = (runtime: ReturnType<typeof setup>["runtime"], id = "uhrikivi") => runtime.startDialogue("cairnfield", id)!;
  const giveMeat = (store: ReturnType<typeof setup>["store"], n: number) =>
    store.update((s) => ({ ...s, player: { ...s.player, inventory: tryAddItem(s.player.inventory, "hare_meat", n)! } }));
  const leaveShore = (runtime: ReturnType<typeof setup>["runtime"]) =>
    runtime.post({ type: "npc.leftBehind", npcId: "tietaja", sceneId: "lakeside" });

  it("laulun pyyntö vaatii ensin uhrin ja paljastaa toisen kalmiston, ei Louhen kalmistoa", () => {
    const { store, runtime } = setup({ "sage.charmSeen": true });
    const out = runtime.choose(sage(runtime), "ask-song");
    if (!out.saved) throw new Error("valinta epäonnistui");
    expect(out.next?.view.nodeId).toBe("offeringDemand");
    expect(out.actions).toEqual([]);                                  // ei opetusta vielä
    expect(out.messages).toEqual([{ text: "world.siteRevealed", sub: "world.site.offeringCairn" }]);
    expect(store.get().world.knownSiteIds).toContain("cairn-b");
    expect(store.get().world.knownSiteIds).not.toContain("cairnfield");
    // Samalla käynnillä laulua ei tarjota uudelleen eikä kysellä uhreista.
    const again = sage(runtime);
    expect(again.view.nodeId).toBe("greet");
    expect(again.view.choices.map((c) => c.id).filter(id => !id.startsWith("ask-other-songs"))).toEqual(["ask-pack", "leave"]);
  });

  it("seuraavalla käynnillä tietäjä kysyy uhreista; ilman uhria vastaus on, ettei apajaa ole löytynyt", () => {
    const { runtime } = setup({ "sage.charmSeen": true });
    runtime.choose(sage(runtime), "ask-song");
    leaveShore(runtime);
    const ask = sage(runtime);
    expect(ask.view.nodeId).toBe("askOffering");
    expect(ask.view.choices.map((c) => c.id).filter(id => !id.startsWith("ask-other-songs"))).toEqual(["offering-not-yet", "ask-pack", "leave"]);
    const out = runtime.choose(ask, "offering-not-yet");
    expect(out.saved && out.next?.view.nodeId).toBe("offeringPending");
  });

  it("uhrivalinta näkyy vain uhrikivellä ja vain kahdella lihalla; uhri vie lihat eikä anna siunausta", () => {
    const { store, runtime } = setup({ "sage.charmSeen": true });
    expect(stone(runtime).view.choices.map((c) => c.id)).toEqual(["remember-ukko", "leave"]);
    runtime.choose(sage(runtime), "ask-song");
    giveMeat(store, 1);
    expect(stone(runtime).view.choices.map((c) => c.id)).not.toContain("offer");
    giveMeat(store, 2);
    expect(stone(runtime, "kuppikivi").view.choices.map((c) => c.id)).not.toContain("offer");   // Louhen kalmisto
    const talk = stone(runtime);
    expect(talk.view.choices.map((c) => c.id)).toEqual(["offer", "remember-ukko", "leave"]);
    const out = runtime.choose(talk, "offer");
    if (!out.saved) throw new Error("valinta epäonnistui");
    expect(out.next?.view.nodeId).toBe("offered");
    expect(itemCount(store.get(), "hare_meat")).toBe(1);
    expect(store.get().engine.flags["offering.made"]).toBe(true);
    expect(store.get().player.effects).toEqual([]);
    expect(store.get().engine.counters["ukko.rememberedMoon"]).toBeUndefined();   // siunauksen voi yhä ottaa
    expect(stone(runtime).view.choices.map((c) => c.id)).toEqual(["remember-ukko", "leave"]);   // uhri vain kerran
  });

  it("uhrin voi antaa myös saman kuun siunauksen jälkeen", () => {
    const { store, runtime } = setup({ "sage.charmSeen": true });
    runtime.choose(sage(runtime), "ask-song");
    runtime.choose(stone(runtime, "kuppikivi"), "remember-ukko");
    giveMeat(store, 2);
    const silent = stone(runtime);
    expect(silent.view.nodeId).toBe("silent");
    expect(silent.view.choices.map((c) => c.id)).toEqual(["offer", "recall", "leave"]);
  });

  it("uhrin jälkeen tietäjä kuulee, että uhrit on toimitettu, ja opettaa laulun", () => {
    const { store, runtime } = setup({ "sage.charmSeen": true });
    runtime.choose(sage(runtime), "ask-song");
    leaveShore(runtime);
    giveMeat(store, 2);
    runtime.choose(stone(runtime), "offer");
    const ask = sage(runtime);
    expect(ask.view.choices.map((c) => c.id).filter(id => !id.startsWith("ask-other-songs"))).toEqual(["offering-done", "ask-pack", "leave"]);
    const done = runtime.choose(ask, "offering-done");
    if (!done.saved || !done.next) throw new Error("valinta epäonnistui");
    expect(done.next.view.nodeId).toBe("offeringThanks");
    const ready = runtime.choose(done.next, "ready");
    expect(ready.saved && ready.actions).toEqual([{ kind: "songLesson", songId: "sleep" }]);
    // Epäonnistuneen harjoituksen jälkeen tietäjä ei kysele uhreista uudelleen vaan opettaa pyydettäessä.
    leaveShore(runtime);
    const after = sage(runtime);
    expect(after.view.nodeId).toBe("greet");
    expect(after.view.choices.map((c) => c.id)).toContain("ask-song-taught");
  });

  it("lihaa ei voi uhrata ennen tietäjän pyyntöä", () => {
    const { store, runtime } = setup({ "sage.charmSeen": true });
    giveMeat(store, 2);
    expect(stone(runtime).view.choices.map((c) => c.id)).not.toContain("offer");
    expect(itemCount(store.get(), "hare_meat")).toBe(2);
    expect(sage(runtime).view.choices.map((c) => c.id)).toContain("ask-song");
  });
});
