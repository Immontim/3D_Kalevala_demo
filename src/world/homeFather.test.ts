import { describe, expect, it } from "vitest";
import { parseCampaign, serializeCampaign, type CampaignState } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { FATHER_STATES, FATHER_WAITS_MINUTES, fatherState, withFatherState } from "../map/homeFather";
import { activeLongEffects } from "../map/longEffects";
import { newCampaign } from "../map/storage";
import { WORLD_MINUTES_PER_DAY } from "../map/uiState";
import { SONGS, SONG_UNLOCK_FLAG } from "../songLogic";
import { GAME_WORLD } from "./content";
import { questJournalEntries } from "./questJournal";
import { createWorldRuntime, type ActiveDialogue } from "./runtime";

function journey(state: CampaignState = newCampaign(42)) {
  const store = createCampaignStore(state, () => true);
  const world = createWorldRuntime(store, GAME_WORLD);
  const choose = (dialogue: ActiveDialogue | null, id: string) => {
    const outcome = world.choose(dialogue!, id);
    if (!outcome.saved) throw new Error(`${id}: ${outcome.reason}`);
    return outcome;
  };
  return {
    store, world, choose,
    muori: () => world.startDialogue("muori", "muori"),
    father: () => world.startDialogue("home", "isa"),
    has: (flag: string) => store.get().engine.flags[flag] === true,
    state: () => fatherState(store.get()),
    leaveHome: () => world.post({ type: "npc.leftBehind", sceneId: "home", npcId: "isa" }),
    sing: () => world.post({ type: "song.performed", songId: "burial", context: "lesson", success: true, hits: 0, sceneId: "home" }),
    wait: (minutes: number) => store.update((s) => ({ ...s, world: { ...s.world, worldMinutes: s.world.worldMinutes + minutes } })),
    quest: () => questJournalEntries(store.get(), "fi").some(({ id }) => id === "father-rest"),
  };
}
const choices = (dialogue: ActiveDialogue | null) => dialogue!.view.choices.map(({ id }) => id);

describe("isän saatto kotirannassa", () => {
  it("roviota ei voi koota ennen kuin muori on neuvonut menot", () => {
    const { choose, muori, father, leaveHome, quest } = journey();
    expect(choices(father())).not.toContain("burial");
    leaveHome();
    expect(choices(father())).not.toContain("burial");
    const urged = choose(muori(), "ask-father").next;
    expect(urged?.view.nodeId).toBe("burial");
    expect(choose(urged, "ask-come").next?.view.nodeId).toBe("refuse");
    expect(choices(father())).toContain("burial");
    expect(choose(father(), "burial").actions).toEqual([{ kind: "startEncounter", encounterId: "burial" }]);
    expect(quest()).toBe(true);
  });

  it("jos isästä ei puhuta, muori kehottaa lähtiessä kerran, ja lähteä saa silti", () => {
    const { choose, muori, leaveHome, has } = journey();
    leaveHome();
    const urge = choose(muori(), "farewell-father").next;
    expect(urge?.view.nodeId).toBe("burialUrge");
    expect(has("muori.burialUrged")).toBe(true);
    const back = choose(urge, "farewell").next;
    expect(back?.view.nodeId).toBe("urge");
    expect(choose(back, "leave").next).toBeNull();
    expect(choices(muori())).toEqual(["ask-burial", "ask-family", "ask-where", "leave"]);
  });

  it("saatto hautaa isän pysyvästi ja antaa Tuonen rauhan kerran", () => {
    const { store, choose, muori, father, leaveHome, sing, wait, state, quest } = journey();
    leaveHome();
    choose(muori(), "ask-father");
    const xp = store.get().player.xp;
    sing();
    expect(state()).toBe("buried");
    expect(store.get().player.xp).toBe(xp + 15);
    expect(activeLongEffects(store.get()).map(({ id }) => id)).toEqual(["tuoni_peace"]);
    expect(quest()).toBe(false);
    expect(father()?.view.nodeId).toBe("grave");
    expect(parseCampaign(serializeCampaign(store.get()))).toEqual(store.get());
    choose(muori(), "tell-buried");
    expect(choices(muori())).not.toContain("tell-buried");
    wait(FATHER_WAITS_MINUTES * 5);
    leaveHome();
    expect(state()).toBe("buried");
    expect(activeLongEffects(store.get())).toEqual([]);
  });

  it("täydet siunauspaikat eivät estä hautaamista, ja siitä varoitetaan ennen sytytystä", () => {
    const { store, world, sing, state } = journey();
    expect(world.startDialogue("home", "rovio")?.view.nodeId).toBe("at");
    store.update((s) => ({ ...s, player: { ...s.player, effects: (["ukko_blessing", "pohja_breath", "dog_friend"] as const).map((id) => ({ id, until: 1e9 })) } }));
    expect(world.startDialogue("home", "rovio")?.view.nodeId).toBe("crowded");
    sing();
    expect(state()).toBe("buried");
    expect(activeLongEffects(store.get()).map(({ id }) => id)).not.toContain("tuoni_peace");
  });

  it("neljän vuorokauden jälkeen metsä on vienyt isän: riekaleet näkyvät yhden käynnin, kivet jäävät", () => {
    const { choose, muori, father, leaveHome, wait, state, has, quest } = journey();
    leaveHome();
    choose(muori(), "ask-father");
    wait(4 * WORLD_MINUTES_PER_DAY - 0.01);
    expect(state()).toBe("covered");
    expect(father()?.view.nodeId).toBe("at");
    wait(0.02);
    expect(state()).toBe("taken");
    expect(quest()).toBe(false);
    expect(choose(muori(), "ask-late").next?.view.nodeId).toBe("burialLate");
    expect(father()?.view.nodeId).toBe("taken");
    expect(choose(father(), "examine").next?.view.nodeId).toBe("takenFound");
    expect(state()).toBe("taken");   // saman käynnin ajan, myös sivun uudelleenlatauksessa
    leaveHome();
    expect(has("home.fatherGone")).toBe(true);
    expect(state()).toBe("scattered");
    expect(father()?.view.nodeId).toBe("scattered");
    expect(choose(muori(), "tell-gone").next?.view.nodeId).toBe("goneHeard");
    expect(choices(muori())).not.toContain("tell-gone");
  });

  it("vanhassa tallennuksessa neljä yötä alkavat seuraavasta käynnistä", () => {
    const old = newCampaign(42);
    const { world, wait, state } = journey({ ...old, engine: { ...old.engine, flags: { "home.arrived": true, "home.left": true } }, world: { ...old.world, worldMinutes: 500 } });
    expect(state()).toBe("covered");
    world.post({ type: "scene.entered", sceneId: "yard" });
    wait(FATHER_WAITS_MINUTES / 2);
    world.post({ type: "scene.entered", sceneId: "muori" });
    expect(state()).toBe("covered");
    wait(FATHER_WAITS_MINUTES / 2);
    expect(state()).toBe("taken");
  });

  it("saattolaulu ei tule laulupaikkoihin, ja savutestin tilat vastaavat nimeään", () => {
    expect(SONG_UNLOCK_FLAG.burial).toBeUndefined();
    expect(SONGS.burial.verses).toHaveLength(8);
    for (const father of FATHER_STATES) expect(fatherState(withFatherState(newCampaign(42), father))).toBe(father);
  });
});
