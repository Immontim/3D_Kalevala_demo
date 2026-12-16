import { getLanguage, setLanguage, t } from "../i18n";
import { createCampaignStore } from "../map/campaignStore";
import { createWorldRuntime } from "./runtime";
import { expect, it } from "vitest";
import { createCampaign, parseCampaign, serializeCampaign, tryAddItem } from "../map/campaign";
import { newCampaign } from "../map/storage";
import { assignHealingPrices } from "./healingAssignment";
import { GAME_WORLD, SAGE_DIALOGUE, SAGE_HOME_DIALOGUE, SAGE_STONES_DIALOGUE } from "./content";
import { startDialogue, chooseDialogue } from "./dialogue";
import { postEvent } from "./engine";

it("arpoo vain ensimmäisellä tietäjäkäynnillä, molemmat järjestykset ja tallennus säilyttävät jaon", () => {
  const state = createCampaign();
  const before = postEvent(state, { type: "scene.entered", sceneId: "yard" }, GAME_WORLD).state;
  expect(before.engine.flags["healing.assigned"]).toBeUndefined();
  const shore = postEvent(state, { type: "scene.entered", sceneId: "lakeside" }, GAME_WORLD).state;
  const forest = postEvent(state, { type: "scene.entered", sceneId: "sagehome" }, GAME_WORLD).state;
  expect(shore.engine).toEqual(forest.engine);
  expect(assignHealingPrices(shore)).toBe(shore);
  expect(parseCampaign(serializeCampaign(shore))?.engine).toEqual(shore.engine);
});
it("vanhan sarvipyynnön ja maksun reitti säilyy", () => {
  for (const flag of ["sage.healAsked", "sage.healPaid"]) {
    const state = createCampaign(); state.engine.flags[flag] = true;
    expect(assignHealingPrices(state).engine.flags["healing.lakesideSalt"]).not.toBe(true);
  }
});
it("molemmat tietäjät tarjoavat opetuksen ilman haavaa ja haavapuheen vain tiedon jälkeen", () => {
  for (const dialogue of [SAGE_DIALOGUE, SAGE_HOME_DIALOGUE]) {
    const state = newCampaign(42); state.engine.flags["healing.assigned"] = true;
    let view = startDialogue(dialogue, state, GAME_WORLD);
    expect(view.choices.some(c => c.id.startsWith("ask-other-songs"))).toBe(true);
    state.engine.flags["archer.wounded"] = true;
    view = startDialogue(dialogue, state, GAME_WORLD);
    expect(view.choices.some(c => c.id.startsWith("ask-heal"))).toBe(false);
    state.engine.flags["archer.helpHeard"] = true;
    view = startDialogue(dialogue, state, GAME_WORLD);
    const choice = view.choices.find(c => c.id.startsWith("ask-heal"))!;
    expect(choice).toBeDefined();
    expect(chooseDialogue(dialogue, state, view.nodeId, choice.id, GAME_WORLD).ok).toBe(true);
  }
});
it("metsän tietäjän harjoitus avaa laulun vain hänen oman maksunsa jälkeen", () => {
  const state = createCampaign(); state.engine.flags["sage.healPaid"] = true;
  const event = { type: "song.performed" as const, songId: "heal", context: "lesson" as const, success: true, hits: 8, sceneId: "sagehome" };
  expect(postEvent(state, event, GAME_WORLD).state.engine.flags["song.heal.learned"]).toBeUndefined();
  state.engine.flags["sagehome.healPaid"] = true;
  expect(postEvent(state, event, GAME_WORLD).state.engine.flags["song.heal.learned"]).toBe(true);
});

it("suolamaksu kuluu kerran oikealle tietäjälle eikä sarvet kelpaa suolan sijaan", () => {
  for (const home of [true, false]) {
    let state = newCampaign(42);
    state.engine.flags["healing.assigned"] = true;
    if (!home) state.engine.flags["healing.lakesideSalt"] = true;
    const dialogue = home ? SAGE_HOME_DIALOGUE : SAGE_DIALOGUE;
    const view = startDialogue(dialogue, state, GAME_WORLD);
    const ask = view.choices.find(c => c.id === "ask-other-songs-salt")!;
    const request = chooseDialogue(dialogue, state, view.nodeId, ask.id, GAME_WORLD);
    if (!request.ok || !request.next) throw new Error("pyyntö epäonnistui");
    state = request.state;
    expect(chooseDialogue(dialogue, state, "saltDemand", "pay-salt", GAME_WORLD).ok).toBe(false);
    state.player.inventory = tryAddItem(state.player.inventory, "salt_pouch", 1)!;
    const payment = chooseDialogue(dialogue, state, "saltDemand", "pay-salt", GAME_WORLD);
    if (!payment.ok) throw new Error("maksu epäonnistui");
    expect(payment.state.engine.flags[home ? "sagehome.healPaid" : "sage.healPaid"]).toBe(true);
    expect(payment.state.engine.flags[home ? "sage.healPaid" : "sagehome.healPaid"]).not.toBe(true);
    expect(chooseDialogue(dialogue, payment.state, "saltDemand", "pay-salt", GAME_WORLD).ok).toBe(false);
  }
});

it("verenseisautuksen kysymys säilyy pronssia odottaessa ja epäonnistuneen voimalaulun jälkeen", () => {
  for (const [dialogue, node, bronze, failed] of [
    [SAGE_HOME_DIALOGUE, "bronzeWaiting", true, false],
    [SAGE_STONES_DIALOGUE, "offered", true, false],
    [SAGE_STONES_DIALOGUE, "failed", false, true],
  ] as const) {
    const state = newCampaign(42);
    if (bronze) state.engine.counters["sagehome.bronzePieces"] = 4;
    if (failed) state.engine.flags["sagehome.lessonFailed"] = true;
    let view = startDialogue(dialogue, state, GAME_WORLD);
    expect(view.nodeId).toBe(node);
    expect(view.choices.some(c => c.id.startsWith("ask-other-songs"))).toBe(true);
    state.engine.flags["archer.wounded"] = true;
    state.engine.flags["archer.helpHeard"] = true;
    view = startDialogue(dialogue, state, GAME_WORLD);
    expect(view.choices.some(c => c.id.startsWith("ask-heal"))).toBe(true);
  }
});
it("opetusviesti ei paljasta jousineidon haavaa ilman haavatietoa kummallakaan kielellä", () => {
  const previous = getLanguage();
  try {
    for (const language of ["fi", "en"] as const) {
      setLanguage(language);
      for (const home of [true, false]) {
        const state = newCampaign(42);
        state.engine.flags[home ? "sagehome.healPaid" : "sage.healPaid"] = true;
        const result = postEvent(state, { type: "song.performed", context: "lesson", songId: "heal", success: true, hits: 8, sceneId: home ? "sagehome" : "lakeside" }, GAME_WORLD);
        expect(result.state.engine.flags["song.heal.learned"]).toBe(true);
        expect(result.messages).toHaveLength(1);
        const text = result.messages.flatMap(m => [t(m.text), m.sub ? t(m.sub) : ""]).join(" ");
        expect(text).not.toMatch(/neito|vuode|maiden|archer|bed/i);
      }
    }
  } finally { setLanguage(previous); }
});
it("eri kampanjasiemenillä esiintyy kumpikin hintajako ja jako säilyy käyntijärjestyksestä riippumatta", () => {
  const variants = new Set<boolean>();
  for (let seed = 0; seed < 32; seed++) {
    const state = createCampaign(); state.world.worldSeed = seed;
    const first = postEvent(state, { type: "scene.entered", sceneId: "lakeside" }, GAME_WORLD).state;
    const second = postEvent(state, { type: "scene.entered", sceneId: "sagehome" }, GAME_WORLD).state;
    expect(first.engine.flags).toEqual(second.engine.flags);
    variants.add(!!first.engine.flags["healing.lakesideSalt"]);
    expect(assignHealingPrices(first)).toBe(first);
  }
  expect(variants).toEqual(new Set([true, false]));
});
it("epäonnistunut tallennus ei ota arvontaa käyttöön ja uusi käyntiyritys tallentaa saman jaon", () => {
  const initial = createCampaign();
  let allowSave = false, writes = 0;
  const store = createCampaignStore(initial, () => { writes++; return allowSave; });
  const runtime = createWorldRuntime(store, GAME_WORLD);
  const failed = runtime.post({ type: "scene.entered", sceneId: "sagehome" });
  expect(failed.saved).toBe(false);
  expect(writes).toBe(1);
  expect(store.get()).toBe(initial);
  expect(store.get().engine.flags["healing.assigned"]).toBeUndefined();
  allowSave = true;
  const retry = runtime.post({ type: "scene.entered", sceneId: "lakeside" });
  expect(retry.saved).toBe(true);
  expect(store.get().engine.flags["healing.assigned"]).toBe(true);
  expect(store.get().engine.flags).toEqual(failed.result.state.engine.flags);
});
