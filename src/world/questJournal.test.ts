import { describe, expect, it } from "vitest";
import { parseCampaign, serializeCampaign, tryAddItem, type ItemId } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { storeInHomeCache } from "../map/homeCache";
import { HEALING_ESKER_ID, removeHuntGround } from "../map/huntGrounds";
import { revealSiteOnMap } from "../map/reveal";
import { atMarket } from "../map/marketTestKit";
import { newCampaign } from "../map/storage";
import {
  identifyDrummer, markRaiderCampDefeated, markRaiderCampVisited, removeFinishedRaiderCamps, revealPrisonerTip,
} from "../map/storySites";
import { GAME_WORLD } from "./content";
import { resolveSiteId } from "./instances";
import { recordAmbushEncounter } from "./progress";
import { questJournalEntries } from "./questJournal";
import { withFlag } from "./state";
import { createWorldRuntime, type ActiveDialogue } from "./runtime";

function journey(seed = 42) {
  const store = createCampaignStore(newCampaign(seed), () => true);
  const world = createWorldRuntime(store, GAME_WORLD);
  const choose = (dialogue: ActiveDialogue | null, id: string) => {
    if (!dialogue) throw new Error("Dialogi puuttuu");
    const outcome = world.choose(dialogue, id);
    if (!outcome.saved) throw new Error(`${id}: ${outcome.reason}`);
    return outcome.next;
  };
  const talk = (scene: string, npc: string, place?: string) => {
    world.post({ type: "npc.talked", sceneId: scene, npcId: npc });
    return world.startDialogue(scene, npc, place);
  };
  const give = (itemId: ItemId, amount = 1) => store.update((state) => {
    const inventory = tryAddItem(state.player.inventory, itemId, amount);
    if (!inventory) throw new Error(`${itemId} ei mahdu`);
    return { ...state, player: { ...state.player, inventory } };
  });
  const reveal = (id: string) => store.update((state) => {
    const siteId = resolveSiteId(state, id);
    return (siteId && revealSiteOnMap(state, siteId)) || state;
  });
  const entry = (id: string) => questJournalEntries(store.get(), "fi").find((quest) => quest.id === id);
  const wound = () => { for (let i = 0; i < 3; i++) store.update(recordAmbushEncounter); };
  return { store, world, talk, choose, give, reveal, entry, wound };
}

describe("tehtäväloki", () => {
  it("opittu laulu ei paljasta nimeä eikä paikkaa ennen myöhemmin saatua kauppiaan vihjettä", () => {
    const { store, entry, talk, choose } = journey();
    store.update(s => ({ ...s, engine: withFlag(s.engine, "song.sleep.learned", true) }));
    expect(entry("sleep-of-pohjola")?.site).toBeUndefined();
    for (let minute = 0; minute < 32; minute++) {
      store.update(s => ({ ...s, world: { ...s.world, worldMinutes: minute } }));
      const trader = talk("ambush", "kulkukauppias")!;
      if (!trader.view.choices.some(c => c.id === "ask-news-drum")) continue;
      choose(trader, "ask-news-drum");
      break;
    }
    expect(entry("sleep-of-pohjola")?.text).not.toContain("Louh");
    expect(entry("sleep-of-pohjola")?.site?.id).toBe("cairnfield");
  });

  it("kävellen löytynyt kalmisto antaa sankarille tiedon jo ennen noitakalun näyttämistä", () => {
    const { talk, choose, give, reveal, entry } = journey();
    reveal("cairnfield");
    give("pohja_charm");
    const charm = choose(talk("lakeside", "tietaja"), "give-charm")!;
    expect(charm.view.choices.map(c => c.id)).toContain("tell-louhi");
    expect(charm.view.choices.map(c => c.id)).not.toContain("ask-spell");
    expect(entry("sleep-of-pohjola")?.text).toContain("Louhi");
    const advice = choose(charm, "tell-louhi")!;
    expect(advice.view.nodeId).toBe("sleepLouhi");
    expect(choose(advice, "ask-song")?.view.nodeId).toBe("offeringDemand");
  });

  it("vanki voi neuvoa jo ennen noitakalua", () => {
    const { store, entry, talk, choose, give } = journey();
    store.update(state => revealPrisonerTip(markRaiderCampDefeated(state))!);
    expect(entry("cairn-tip")?.text).toContain("Louhi");
    give("pohja_charm");
    const charm = choose(talk("lakeside", "tietaja"), "give-charm")!;
    expect(charm.view.choices.map(c => c.id)).toContain("tell-louhi");
  });

  it("rumpu neuvoo paikan ennen laulua, vanki tai käynti tunnistaa loitsijan myös tallennuksen jälkeen", () => {
    const { store, world, talk, choose, entry, give } = journey();
    const merchant = (place?: string) => talk("ambush", "kulkukauppias", place)!;
    const news = () => merchant().view.choices.find(c => c.id.startsWith("ask-news"))!.id;
    const replies = new Set<string>();
    for (let minute = 0; minute < 32; minute++) {
      store.update(s => ({ ...s, world: { ...s.world, worldMinutes: minute } }));
      const reply = news();
      replies.add(reply);
      expect(news()).toBe(reply);
      if (reply === "ask-news") {
        expect(choose(merchant(), reply)?.view.nodeId).toBe("news");
        expect(entry("cairn-tip")).toBeUndefined();
      } else if (replies.size === 2) break;
    }
    expect(replies).toEqual(new Set(["ask-news", "ask-news-drum"]));
    expect(merchant("empty").view.choices.map(c => c.id)).toContain("ask-news-drum");
    expect(choose(merchant(), "ask-news-drum")?.view.nodeId).toBe("drum");
    expect(news()).toBe("ask-news");
    expect(entry("cairn-tip")?.site?.id).toBe("cairnfield");
    expect(entry("cairn-tip")?.text).not.toContain("Louh");
    expect(store.get().engine.flags["sage.charmSeen"]).toBeUndefined();
    give("pohja_charm");
    const charm = choose(talk("lakeside", "tietaja"), "give-charm")!;
    expect(charm.view.choices.map(c => c.id)).not.toContain("tell-louhi");
    choose(choose(charm, "ask-spell"), "ask-song");
    give("hare_meat", 2);
    choose(talk("cairnfield", "uhrikivi"), "offer");
    world.post({ type: "song.performed", context: "lesson", success: true, hits: 8, sceneId: "lakeside", songId: "sleep" });
    expect(entry("cairn-tip")).toBeUndefined();
    expect(entry("sleep-of-pohjola")?.site?.id).toBe("cairnfield");
    expect(talk("lakeside", "tietaja")?.view.nodeId).toBe("taughtDrum");
    const saved = parseCampaign(serializeCampaign(store.get()))!;
    const text = (s: typeof saved) => questJournalEntries(s, "fi").find(q => q.id === "sleep-of-pohjola")!.text;
    expect(text(saved)).toContain("rummun");
    expect(questJournalEntries(saved, "en").find(q => q.id === "sleep-of-pohjola")?.text).not.toContain("Louhi");
    expect(text(saved)).not.toMatch(/Louh/);
    expect(text(identifyDrummer(saved))).toContain("Louhi");
    const roundTrip = parseCampaign(serializeCampaign(identifyDrummer(saved)))!;
    expect(roundTrip.engine.flags["merchant.drumOnly"]).toBeUndefined();
    expect(text(revealPrisonerTip(markRaiderCampDefeated(saved))!)).toContain("Louhi");
  });

  it("päivittää uhripyynnön aidosta dialogista ja vanhasta tallenteesta ilman lokitietuetta", () => {
    const { store, world, talk, choose, give, reveal, entry } = journey();
    reveal("lakeside");
    give("pohja_charm");
    give("hare_meat", 2);
    expect(questJournalEntries(store.get(), "fi")).toEqual([]);
    const charm = choose(talk("lakeside", "tietaja"), "give-charm");
    expect(charm?.view.choices.map(c => c.id)).not.toContain("ask-song");
    expect(entry("sleep-of-pohjola")?.text).not.toMatch(/Louh|Pohjolan uni/);
    const advice = choose(charm, "ask-spell");
    expect(advice?.view.nodeId).toBe("sleepSpell");
    expect(talk("lakeside", "tietaja")?.view.choices.map(c => c.id)).toContain("ask-song");
    expect(entry("sleep-of-pohjola")?.text).toContain("Pohjolan uni");
    choose(advice, "ask-song");
    expect(entry("sleep-of-pohjola")).toMatchObject({ text: expect.stringContaining("Manalle menneille"), site: { id: "cairn-b" } });
    const loaded = parseCampaign(serializeCampaign(store.get()))!;
    expect(questJournalEntries(loaded, "en")).toEqual([expect.objectContaining({ text: expect.stringContaining("lakeside sage"), site: { ...entry("sleep-of-pohjola")!.site } })]);
    choose(talk("cairnfield", "uhrikivi"), "offer");
    expect(entry("sleep-of-pohjola")?.site?.id).toBe("lakeside");
    world.post({ type: "song.performed", context: "lesson", success: true, hits: 8, sceneId: "lakeside", songId: "sleep" });
    expect(entry("sleep-of-pohjola")?.text).toContain("Etsi Pohjolan");
    expect(entry("sleep-of-pohjola")?.text).not.toMatch(/Louh|kalmisto/);
    expect(entry("sleep-of-pohjola")?.site).toBeUndefined();
    expect(talk("lakeside", "tietaja")?.view.nodeId).toBe("taught");
    expect(store.get().world.knownSiteIds).not.toContain("cairnfield");
    reveal("cairnfield");
    expect(entry("sleep-of-pohjola")?.site?.id).toBe("cairnfield");
    expect(talk("lakeside", "tietaja")?.view.nodeId).toBe("taughtKnown");
    world.post({ type: "song.performed", context: "cast", success: true, hits: 8, sceneId: "cairnfield", songId: "sleep", nearNpcId: "louhi" });
    expect(entry("sleep-of-pohjola")?.site?.id).toBe("camp");
    expect(entry("fury-song")?.site?.id).toBe("lakeside");
    store.update((state) => ({ ...state, engine: withFlag(state.engine, "sage.furyTold", true) }));
    expect(entry("fury-song")?.text).toContain("Käräjäkivien");
    store.update((state) => ({ ...state, engine: withFlag(state.engine, "camp.awake", true) }));
    expect(entry("sleep-of-pohjola")?.text).toContain("hereillä");
    world.post({ type: "battle.won", sceneId: "raidercamp", wave: 5 });
    expect(entry("sleep-of-pohjola")).toBeUndefined();
    expect(entry("fury-song")).toBeUndefined();
    expect(entry("find-family")?.text).toContain("Pohjolaan");
  });

  it("muistuttaa kotitalon kätköön jätetystä noitakalusta", () => {
    const { store, give, entry } = journey();
    give("pohja_charm");
    store.update((state) => storeInHomeCache(state, state.player.inventory.stacks.findIndex(({ itemId }) => itemId === "pohja_charm"))!);
    expect(entry("sleep-of-pohjola")?.text).toContain("kotitalon kätköön");
  });

  it("ei paljasta haavaa etukäteen eikä linkitä käytettyä urosapajaa", () => {
    const { store, world, wound, talk, choose, give, reveal, entry } = journey();
    wound();
    expect(entry("archer-wound")).toBeUndefined();
    reveal("@archerYard");
    talk("yard", "jousineito");
    expect(entry("archer-wound")?.site?.id).toBe(resolveSiteId(store.get(), "@archerYard"));
    choose(talk("yard", "emanta"), "ask-healer");
    expect(entry("archer-wound")?.site?.id).toBe("lakeside");
    choose(talk("lakeside", "tietaja"), "ask-heal-find-bull");
    expect(entry("healing-lakeside")?.site?.id).toBe(HEALING_ESKER_ID);
    store.update((state) => removeHuntGround(state, HEALING_ESKER_ID));
    expect(entry("healing-lakeside")?.site?.id).toBe("lakeside");
    give("moose_antlers");
    choose(choose(talk("lakeside", "tietaja"), "ask-heal"), "pay-antlers");
    world.post({ type: "song.performed", context: "lesson", success: true, hits: 8, sceneId: "lakeside", songId: "heal" });
    expect(entry("archer-wound")?.site?.id).toBe(resolveSiteId(store.get(), "@archerYard"));
    world.post({ type: "npc.leftBehind", sceneId: "yard", npcId: "jousineito" });
    expect(entry("archer-wound")).toBeUndefined();
  });

  it("näyttää kummankin tietäjän vastikkeen ja kohteen myös ilman haavatietoa ja tallennuksesta", () => {
    const { store, entry, give, reveal } = journey();
    store.update((state) => atMarket(state));
    reveal("lakeside"); reveal("sagehome"); reveal("market");
    store.update((state) => ({ ...state, engine: { ...state.engine, flags: { ...state.engine.flags,
      "healing.assigned": true, "healing.lakesideSalt": true, "sage.healAsked": true, "sagehome.healAsked": true,
    } } }));
    expect(entry("archer-wound")).toBeUndefined();
    expect(entry("healing-lakeside")).toMatchObject({ text: expect.stringContaining("suolaa"), site: { id: "market" } });
    expect(entry("healing-stones")).toMatchObject({ text: expect.stringContaining("hirvaansarvet"), site: { id: "sagehome" } });
    give("salt_pouch");
    expect(entry("healing-lakeside")?.site?.id).toBe("lakeside");
    store.update((state) => ({ ...state, engine: { ...state.engine, flags: { ...state.engine.flags, "sagehome.healPaid": true } } }));
    expect(entry("healing-stones")?.text).toContain("Opettele");
    const loaded = parseCampaign(serializeCampaign(store.get()))!;
    const entries = questJournalEntries(loaded, "en");
    expect(entries.find((q) => q.id === "healing-stones")?.text).toContain("gathering stones");
    store.update((state) => ({ ...state, engine: { ...state.engine, flags: { ...state.engine.flags, "song.heal.learned": true, "archer.wounded": true } } }));
    expect(entry("archer-wound")).toBeUndefined();
    expect(entry("healing-lakeside")).toBeUndefined();
    expect(entry("healing-stones")).toBeUndefined();
  });

  it("vaihtaa poistetun tyhjän leirin kohteen ensin emäntään ja sitten naapuritaloon", () => {
    const { store, talk, choose, reveal, entry } = journey(42);
    reveal("@archerYard");
    choose(choose(talk("yard", "emanta"), "ask-news"), "ask-first-camp");
    expect(entry("raider-trail")?.site?.id).toBe("raider-first");
    // Testaa tyhjän leirin haara riippumatta siemenen leiriarvasta.
    store.update((state) => ({ ...state, engine: { ...state.engine, flags: { ...state.engine.flags, "raiders.firstOccupied": false } } }));
    store.update((state) => removeFinishedRaiderCamps(markRaiderCampVisited(state, "raider-first")));
    expect(entry("raider-trail")?.site?.id).toBe(resolveSiteId(store.get(), "@archerYard"));
    choose(talk("yard", "emanta"), "ask-empty-camp");
    expect(entry("raider-trail")?.site?.id).toBe(resolveSiteId(store.get(), "@otherYard"));
  });

  it("kirjaa jousineidon viestin vain pyynnöstä ja sulkee sen kisällille vietäessä", () => {
    const { wound, talk, choose, entry } = journey();
    choose(talk("smithy", "salli"), "ask-sweetheart");
    expect(entry("visit-archer")?.site?.archer).toBe(true);
    wound();
    const archer = talk("yard", "jousineito");
    expect(entry("visit-archer")).toBeUndefined();
    expect(entry("archers-word")).toBeUndefined();
    choose(archer, "send-word");
    expect(entry("archers-word")?.site?.id).toBe("smithy");
    choose(talk("smithy", "salli"), "deliver-word");
    expect(entry("archers-word")).toBeUndefined();
    expect(talk("smithy", "salli")?.view.choices.map((choice) => choice.id)).not.toContain("deliver-word");
  });

  it("lisää pronssipyynnön vasta keskustelussa ja piilottaa tuntemattoman kohdeikonin", () => {
    const { talk, choose, reveal, world, entry } = journey();
    expect(entry("strength-song")).toBeUndefined();
    choose(talk("sagehome", "runolaulaja", "stones"), "ask-strength");
    expect(entry("strength-song")).toMatchObject({ text: expect.stringContaining("pronssia") });
    expect(entry("strength-song")).not.toHaveProperty("site");
    reveal("sagehome");
    expect(entry("strength-song")?.site?.id).toBe("sagehome");
    world.post({ type: "song.performed", context: "lesson", success: true, hits: 8, sceneId: "sagehome", songId: "strength" });
    expect(entry("strength-song")).toBeUndefined();
  });

  it("opastaa hakemaan vanhassa tallenteessa maksetut säärisuojat suoraan sepältä", () => {
    const { store, entry, talk, choose } = journey();
    store.update((s) => ({
      ...s,
      engine: { ...s.engine, flags: { ...s.engine.flags, "smithy.exchangeOpen": true } },
      world: { ...s.world, sceneItems: { ...s.world.sceneItems, takenInstanceIds: ["smithy.spear"] } },
    }));
    expect(entry("smiths-exchange")?.text).toContain("Säärisuojat");
    choose(talk("smithy", "seppa"), "collect-greaves");
    expect(entry("smiths-exchange")).toBeUndefined();
  });

  it("päivittää sepän pyynnön maksetuksi vaihdoksi ja sulkee sen, kun tavara otetaan", () => {
    const { talk, choose, reveal, give, world, entry } = journey();
    reveal("smithy");
    expect(entry("smiths-exchange")).toBeUndefined();
    expect(talk("smithy", "seppa")?.view.nodeId).toBe("greet");
    expect(entry("smiths-exchange")).toMatchObject({ text: expect.stringContaining("kahdeksan lihaa"), site: { id: "smithy" } });
    give("hare_meat", 8);
    choose(talk("smithy", "seppa"), "trade-meat");
    expect(entry("smiths-exchange")?.text).toContain("Ota keihäs");
    world.post({ type: "item.taken", sceneId: "smithy", siteId: "smithy", ownerId: "seppa", instanceId: "smithy.spear", itemId: "spear", takeMode: "allowed" });
    expect(entry("smiths-exchange")).toBeUndefined();
  });
});
