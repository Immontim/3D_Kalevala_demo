import { describe, expect, it } from "vitest";
import { parseCampaign, serializeCampaign, type CampaignState } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { shouldShowIntro } from "../map/journeyIntro";
import { HOME_SITE_ID, MUORI_SITE_ID } from "../map/sites";
import { newCampaign } from "../map/storage";
import { visitSite } from "../progression";
import { GAME_WORLD } from "./content";
import { resolveSiteId } from "./instances";
import { questJournalEntries } from "./questJournal";
import { createWorldRuntime, type ActiveDialogue } from "./runtime";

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

  it("kätkön saa kerran", () => {
    const { store, world, choose } = journey();
    const cache = choose(world.startDialogue("home", "lovipuu"), "dig");
    expect(choices(cache)).toEqual(["leave"]);
    for (const item of ["broken_bronze_ring_half", "bronze_spiral_clasp"] as const) {
      expect(JSON.stringify(store.get().player.inventory).split(`"${item}"`)).toHaveLength(2);
    }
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
});
