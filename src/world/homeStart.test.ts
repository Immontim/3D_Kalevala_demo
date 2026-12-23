import { describe, expect, it } from "vitest";
import { parseCampaign, serializeCampaign, tryTakeSceneItem, type CampaignState } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { shouldShowIntro } from "../map/journeyIntro";
import { applyBackground, type HERO_BACKGROUNDS } from "../map/background";
import { HERB_BOG_SITE_ID, HOME_SITE_ID, MUORI_SITE_ID, sceneForMapSite } from "../map/sites";
import { newCampaign } from "../map/storage";
import { visitSite } from "../progression";
import { songSlots } from "../songLogic";
import { GAME_WORLD } from "./content";
import { HOME_CACHE, HOME_CACHE_FLAG } from "./homeDialogue";
import { resolveSiteId } from "./instances";
import { questJournalEntries } from "./questJournal";
import { createWorldRuntime, type ActiveDialogue } from "./runtime";
import { withFlag } from "./state";

function journey(state: CampaignState = newCampaign(42)) {
  const store = createCampaignStore(state, () => true);
  const world = createWorldRuntime(store, GAME_WORLD);
  const choose = (dialogue: ActiveDialogue | null, id: string) => {
    const outcome = world.choose(dialogue!, id);
    if (!outcome.saved) throw new Error(`${id}: ${outcome.reason}`);
    return outcome.next;
  };
  const enter = (sceneId: "home" | "muori") => world.post({ type: "scene.entered", sceneId });
  const leave = (sceneId: "home" | "muori", npcId: string) => world.post({ type: "npc.leftBehind", sceneId, npcId });
  const known = (id: string) => store.get().world.knownSiteIds.includes(id);
  const has = (flag: string) => store.get().engine.flags[flag] === true;
  const quests = () => questJournalEntries(store.get(), "fi").map(({ id }) => id);
  return { store, world, choose, enter, leave, known, has, quests };
}
const choices = (dialogue: ActiveDialogue | null) => dialogue!.view.choices.map(({ id }) => id);

/** Matka, joka alkoi ennen kotirantaa. */
function oldJourney(): CampaignState {
  const fresh = newCampaign(42);
  return { ...fresh, world: { ...fresh.world, siteInstances: fresh.world.siteInstances.filter(({ kind }) => kind !== "home" && kind !== "muori") } };
}

describe("uuden matkan alku kotirannassa", () => {
  it("matka alkaa kotirannan ruudusta, ja alustus näkyy kunnes sankari on astunut rantaan", () => {
    const { store, enter, quests } = journey();
    const home = store.get().world.siteInstances.find(({ id }) => id === HOME_SITE_ID)!;
    expect(store.get().world).toMatchObject({ x: home.x, y: home.y });
    expect(shouldShowIntro(store.get())).toBe(true);
    expect(quests()).not.toContain("find-family");
    enter("home");
    expect(shouldShowIntro(store.get())).toBe(false);
    expect(quests()).toContain("find-family");
    expect(visitSite(store.get(), "home", HOME_SITE_ID)).toBe(store.get());
  });

  it("kodista lähtö paljastaa muorin, vaikka mitään ei olisi tutkittu", () => {
    const { enter, leave, known, quests } = journey();
    enter("home");
    expect(known(MUORI_SITE_ID)).toBe(false);
    leave("home", "isa");
    expect(known(MUORI_SITE_ID)).toBe(true);
    expect(quests()).toContain("old-aunt");
  });

  it("kätkö avautuu saalisikkunaan ja on tyhjä vasta, kun kaikki on otettu", () => {
    const { store, world } = journey();
    const before = store.get().player.inventory;
    const dig = world.choose(world.startDialogue("home", "lovipuu")!, "dig");
    expect(dig.saved && dig.actions).toEqual([{ kind: "openHomeCache" }]);
    expect(dig.saved && dig.next).toBeNull();
    expect(store.get().player.inventory).toEqual(before);
    HOME_CACHE.items.forEach((item, i) => store.update((state) => tryTakeSceneItem(state, {
      instanceId: `${HOME_CACHE.key}:loot:${i}`, siteId: HOME_CACHE.key, ...item, takeMode: "allowed",
    }).state));
    for (const { itemId } of HOME_CACHE.items) expect(JSON.stringify(store.get().player.inventory).split(`"${itemId}"`)).toHaveLength(2);
    expect(parseCampaign(serializeCampaign(store.get()))).toEqual(store.get());
    expect(choices(world.startDialogue("home", "lovipuu"))).toEqual(["dig", "leave"]);
    store.update((state) => ({ ...state, engine: withFlag(state.engine, HOME_CACHE_FLAG, true) }));
    expect(choices(world.startDialogue("home", "lovipuu"))).toEqual(["leave"]);
  });

  it("muorilta voi kysyä vain nähdyistä jäljistä, ja hän neuvoo lähimpään vanhaan taloon", () => {
    const { store, world, choose, leave, known, quests } = journey();
    leave("home", "isa");
    expect(choices(world.startDialogue("muori", "muori"))).toEqual(["ask-family", "ask-where", "leave"]);
    choose(world.startDialogue("home", "nuolet"), "examine");
    choose(world.startDialogue("home", "nokimerkki"), "examine");
    let talk: ActiveDialogue | null = world.startDialogue("muori", "muori");
    for (const id of ["ask-family", "ask-arrows", "ask-mark"]) talk = choose(talk, id);
    expect(choices(talk)).toEqual(["ask-where", "leave"]);
    const yard = resolveSiteId(store.get(), "@nearestYard")!;
    expect(store.get().world.siteInstances.find(({ id }) => id === yard)!.kind).toBe("yard");
    choose(talk, "ask-where");
    expect(known(yard)).toBe(true);
    expect(quests()).toContain("old-aunt");
  });

  it("pääjuoni alkaa emännästä ilman muoria, ja perheen etsintä jää lokiin", () => {
    const { store, world, enter, choose, has, quests } = journey();
    enter("home");
    const yard = store.get().world.siteInstances.find(({ kind }) => kind === "yard")!;
    const npc = yard.archer ? "emanta" : "emanta_b";
    world.post({ type: "npc.talked", sceneId: "yard", npcId: npc });
    const talk = world.startDialogue("yard", npc, yard.id);
    expect(talk).not.toBeNull();
    choose(talk, "ask-news");
    expect(has("rumor.heard")).toBe(true);
    expect(quests()).toContain("find-family");
    expect(quests()).not.toContain("old-aunt");
  });

  it("ennen kotirantaa alkanut matka jatkuu ennallaan", () => {
    const old = oldJourney();
    const loaded = parseCampaign(serializeCampaign(old))!;
    expect(loaded.world.siteInstances).toEqual(old.world.siteInstances);
    expect(shouldShowIntro(loaded)).toBe(false);
    const { quests } = journey(loaded);
    expect(quests()).not.toContain("find-family");
    expect(resolveSiteId(loaded, "@nearestYard")).toBeNull();
  });

  const started = (background: typeof HERO_BACKGROUNDS[number]) => journey(applyBackground(newCampaign(42), background, "male"));
  const collect = (store: ReturnType<typeof started>["store"], flag: string) =>
    store.update((state) => ({ ...state, engine: withFlag(state.engine, flag, true) }));

  it.each(["warrior", "hunter"] as const)("muori opettaa suolaulun rohdoista, ja uusinta on ilmainen (%s)", (background) => {
    const { store, world, choose, known, has, quests } = started(background);
    const lesson = (success: boolean) =>
      world.post({ type: "song.performed", songId: "bog", context: "lesson", success, hits: success ? 6 : 1, sceneId: "muori" });
    const site = () => sceneForMapSite(HERB_BOG_SITE_ID, store.get().world.siteInstances, store.get().engine.flags);
    expect(songSlots(store.get().engine.flags)[0]).toBeNull();
    expect(site()).toBeNull();
    choose(world.startDialogue("muori", "muori"), "ask-song");
    expect(known(HERB_BOG_SITE_ID)).toBe(true);
    expect(site()).toBe("herbbog");
    expect(quests()).toContain("swamp-song");
    collect(store, "herbs.viper");
    expect(choices(world.startDialogue("muori", "muori"))).not.toContain("give-herbs");
    collect(store, "herbs.marshTea");
    const teach = choose(world.startDialogue("muori", "muori"), "give-herbs");
    expect(choices(teach)).toContain("practice");
    lesson(false);
    expect(has("song.bog.unknown")).toBe(true);
    expect(choices(world.startDialogue("muori", "muori"))).toContain("practice");
    expect(parseCampaign(serializeCampaign(store.get()))).toEqual(store.get());
    lesson(true);
    expect(songSlots(store.get().engine.flags)[0]).toBe("bog");
    expect(quests()).not.toContain("swamp-song");
    expect(choices(world.startDialogue("muori", "muori"))).toEqual(["ask-family", "ask-where", "leave"]);
  });

  it("tietäjän opin saaneelle muori ei tarjoa laulua", () => {
    const { world } = started("sage");
    expect(choices(world.startDialogue("muori", "muori"))).toEqual(["ask-family", "ask-where", "leave"]);
  });
});
