import { describe, expect, it } from "vitest";
import { CAMPAIGN_SCHEMA_VERSION, serializeCampaign } from "./campaign";
import { GENERATED_MAP_ID } from "./generator";
import {
  CAMPAIGN_STORE, PREVIOUS_CAMPAIGN_STORE, REJECTED_CAMPAIGN_STORE,
  clearCampaign, loadCampaign, loadCampaignReport, newCampaign, saveCampaign, type CampaignStorage,
} from "./storage";

function memoryStorage(initial?: string): CampaignStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(CAMPAIGN_STORE, initial);
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
  };
}

describe("30×30-kampanjan selainvarasto", () => {
  it("tallentaa ja palauttaa nykyisen karttasukupolven muuttumatta", () => {
    const storage = memoryStorage();
    const state = newCampaign(123);
    state.world.worldMinutes = 95;
    state.player.satiety = 86;
    expect(saveCampaign(state, storage)).toBe(true);
    expect(loadCampaign(storage)).toEqual(state);
  });

  it("luo puuttuvalle tallennukselle uuden generoidun 30×30-matkan", () => {
    const state = loadCampaign(memoryStorage());
    expect(state.schemaVersion).toBe(CAMPAIGN_SCHEMA_VERSION);
    expect(state.world).toMatchObject({ mapId: GENERATED_MAP_ID, width: 30, height: 30 });
    expect(state.world.discovered).toHaveLength(900);
  });

  it("hylkää vioittuneen nykyisen tallennuksen, varmuuskopioi sen ja aloittaa uuden", () => {
    const storage = memoryStorage("{not-json");
    const original = console.error;
    console.error = () => undefined;
    try {
      const report = loadCampaignReport(storage);
      expect(report.rejected).toBe(true);
      expect(report.campaign.world.mapId).toBe(GENERATED_MAP_ID);
    } finally {
      console.error = original;
    }
    expect(JSON.parse(storage.data.get(REJECTED_CAMPAIGN_STORE)!)).toMatchObject({ store: CAMPAIGN_STORE, raw: "{not-json" });
  });

  it("ei migroi vanhaa avainta vaan pakottaa uuden matkan", () => {
    const storage = memoryStorage();
    const old = newCampaign(7);
    old.world.worldMinutes = 999;
    old.player.xp = 100;
    old.player.attributes.strength = 2;
    storage.data.set("laulun-miekka.campaign.v13", serializeCampaign(old));
    const original = console.error;
    console.error = () => undefined;
    let report;
    try { report = loadCampaignReport(storage); } finally { console.error = original; }
    expect(report!.rejected).toBe(false);
    expect(report!.campaign.player).toMatchObject({ xp: 0, attributes: { strength: 1, resilience: 1, will: 1 } });
    expect(report!.campaign.world.worldMinutes).toBe(0);
    expect(report!.campaign.world.worldSeed).not.toBe(7);
    expect(storage.data.has(REJECTED_CAMPAIGN_STORE)).toBe(false);
  });

  it("hylkää myös vääränkokoisen nykyisen kartan", () => {
    const storage = memoryStorage();
    const wrong = newCampaign(11);
    wrong.world.mapId = "old-map";
    wrong.world.width = 10;
    wrong.world.height = 10;
    wrong.world.x = 2;
    wrong.world.y = 2;
    wrong.world.discovered = Array<boolean>(100).fill(false);
    storage.data.set(CAMPAIGN_STORE, serializeCampaign(wrong));
    const original = console.error;
    console.error = () => undefined;
    try { expect(loadCampaign(storage).world.mapId).toBe(GENERATED_MAP_ID); } finally { console.error = original; }
  });

  it("täydentää nykyisestä tallennuksesta puuttuvat pysyvät paikat saman siemenen mukaan", () => {
    const storage = memoryStorage();
    const state = newCampaign(31);
    state.world.siteInstances = state.world.siteInstances.filter(({ id }) => id !== "smithy");
    storage.data.set(CAMPAIGN_STORE, serializeCampaign(state));
    const loaded = loadCampaign(storage);
    expect(loaded.world.worldSeed).toBe(31);
    expect(loaded.world.siteInstances.some(({ id }) => id === "smithy")).toBe(true);
  });

  it("säilyttää hylätyn tallennuksen varmuuskopion uudelleenaloituksessa", () => {
    const storage = memoryStorage("saved");
    storage.data.set(REJECTED_CAMPAIGN_STORE, "backup");
    storage.data.set(PREVIOUS_CAMPAIGN_STORE, "old");
    clearCampaign(storage);
    expect(storage.data.has(CAMPAIGN_STORE)).toBe(false);
    expect(storage.data.has(PREVIOUS_CAMPAIGN_STORE)).toBe(false);
    expect(storage.data.get(REJECTED_CAMPAIGN_STORE)).toBe("backup");
  });

  it("ilmoittaa tallennuskiellosta ilman poikkeusta", () => {
    const blocked: CampaignStorage = {
      getItem: () => null,
      setItem: () => { throw new DOMException("blocked", "SecurityError"); },
      removeItem: () => undefined,
    };
    expect(saveCampaign(newCampaign(1), blocked)).toBe(false);
  });
});
