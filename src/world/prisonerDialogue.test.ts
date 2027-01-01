import { describe, expect, it } from "vitest";
import { initCampaignStore, newlyKnownSceneSiteIds, repeatSiteHint, worldRuntime } from "../engine/store";
import { parseCampaign, serializeCampaign, type CampaignState } from "../map/campaign";
import { newCampaign } from "../map/storage";
import {
  markRaiderCampDefeated, markRaiderCampVisited, raiderCampOccupied, removeFinishedRaiderCamps, revealRaiderCamp,
} from "../map/storySites";
import { MERCY_FI, MERCY_EN } from "../mercyText";
import { prisonerAnswer, prisonerView } from "./prisonerDialogue";
import { questJournalEntries } from "./questJournal";

const camp = (s: CampaignState) => prisonerAnswer(s, prisonerView(), "askCamp")!;
const journal = (s: CampaignState) => questJournalEntries(s, "fi").find((q) => q.id === "raider-trail");
const leave = (s: CampaignState, id: string) => removeFinishedRaiderCamps(markRaiderCampVisited(s, id));

describe("vainolaisen kuulustelu", () => {
  it("sallii heti valan tai kaikki kysymykset kerran ja jättää valan viimeiseksi", () => {
    const state = newCampaign(42);
    let view = prisonerView();
    for (const id of ["askFamily", "askOrders", "askCamp"]) {
      const release = prisonerAnswer(state, view, "release")!;
      expect(release.view.nodeId).toBe("oath");
      expect(release.view.choices.map((choice) => choice.id)).toEqual(["go"]);
      expect(release.state).toBe(state);
      expect(prisonerAnswer(state, release.view, "askFamily")).toBeNull();
      expect(view.variants).toHaveLength(3);
      for (const choice of view.choices) expect(choice.variants).toHaveLength(3);
      view = prisonerAnswer(state, view, id)!.view;
      expect(prisonerAnswer(state, view, id)).toBeNull();
    }
    expect(view.choices.map((choice) => choice.id)).toEqual(["release"]);
    for (const dictionary of [MERCY_FI, MERCY_EN]) {
      for (const key of ["family", "old", "occupied", "cairn", "burn", "strike", "release", "oath"] as const) {
        expect(new Set([dictionary[`mercy.${key}`], dictionary[`mercy.${key}.2`], dictionary[`mercy.${key}.3`]]).size).toBe(3);
      }
    }
  });

  it("kertoo Kourasesta sekä käskyistä maatilan hyökkäyksen vaiheen mukaan", () => {
    const state = newCampaign(5);
    const ask = (id: string) => prisonerAnswer(state, prisonerView(), id)!.view.nodeId;
    expect(ask("askFamily")).toBe("family");
    expect(ask("askOrders")).toBe("burn");
    for (const flag of ["begun", "won", "lost"]) {
      state.engine.flags = { [`farmRaid.${flag}`]: true };
      expect(ask("askOrders")).toBe("strike");
    }
  });

  it("neuvoo ensin tyhjän ja vasta sen käynnin jälkeen täyden leirin, myös tallennuksen yli", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const first = camp(newCampaign(seed));
      expect(first.view.nodeId).toBe("old");
      const old = parseCampaign(serializeCampaign(first.state!))!;
      expect(raiderCampOccupied(old, "raider-first")).toBe(false);
      expect(journal(old)?.site?.id).toBe("raider-first");
      expect(camp(old).state).toBe(old);
      const second = camp(leave(old, "raider-first"));
      expect(second.view.nodeId).toBe("occupied");
      const full = parseCampaign(serializeCampaign(second.state!))!;
      expect(raiderCampOccupied(full, "raider-second")).toBe(true);
      expect(journal(full)?.site?.id).toBe("raider-second");
      expect(journal(full)?.text).toContain("Vanki");
      expect(camp(full).state).toBe(full);
      expect(full.world.siteInstances.filter((site) => site.kind === "raiderCamp")).toHaveLength(1);
    }
  });

  it("tyhjän leirin jälkeen toista vankia ei tarvita, vaikka emäntien huhua ei olisi kuultu", () => {
    const old = camp(newCampaign(62)).state!;
    const store = initCampaignStore(leave(old, "raider-first"), () => true);
    expect(store.get().engine.flags["rumor.heard"]).toBeUndefined();
    const runtime = worldRuntime();
    const talk = runtime.startDialogue("yard", "emanta")!;
    expect(runtime.choose(talk, "ask-second-camp").saved).toBe(true);
    expect(raiderCampOccupied(store.get(), "raider-second")).toBe(true);
    expect(camp(store.get()).state).toBe(store.get());
  });

  it("ei muuta emännän jo osoittamaa miehitettyä leiriä tyhjäksi", () => {
    const state = newCampaign(34);
    state.engine.flags["rumor.heard"] = true;
    const full = revealRaiderCamp(state, "emanta")!;
    full.engine.flags["raiders.firstOccupied"] = true;
    const tip = camp(full);
    expect(tip.view.nodeId).toBe("old");
    const both = parseCampaign(serializeCampaign(tip.state!))!;
    expect(raiderCampOccupied(both, tip.siteId!)).toBe(false);
    expect(raiderCampOccupied(both, "raider-first")).toBe(true);
    const after = leave(both, tip.siteId!);
    expect(journal(after)?.site?.id).toBe("raider-first");
    expect(camp(after).siteId).toBe("raider-first");
    expect(camp(after).state).toBe(after);
  });

  it("korostaa juuri Louhen kalmiston myös uudestaan ilman tunnettujen paikkojen kahdentamista", () => {
    const won = markRaiderCampDefeated(newCampaign(77));
    const first = camp(won);
    expect(first.view.nodeId).toBe("cairn");
    expect(first.siteId).toBe("cairnfield");
    expect(first.state!.world.knownSiteIds).toContain("cairnfield");
    initCampaignStore(first.state!, () => true);
    expect(newlyKnownSceneSiteIds()).toEqual([]);
    const again = camp(first.state!);
    expect(again.state).toBe(first.state);
    repeatSiteHint(again.siteId!);
    repeatSiteHint(again.siteId!);
    expect(newlyKnownSceneSiteIds()).toEqual(["cairnfield"]);
  });
});
