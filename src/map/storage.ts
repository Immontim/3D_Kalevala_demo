import { createCampaign, parseCampaign, serializeCampaign, type CampaignState } from "./campaign";
import { GENERATED_MAP_ID, generateMap } from "./generator";
import { ensureHuntGrounds } from "./huntGrounds";
import { completeSiteInstances, newSiteInstances } from "./siteInstances";
import { VERSION } from "../version";
import { restoreStoryKnowledge } from "../world/progress";

/** 30×30-kartta aloittaa tarkoituksella uuden tallennussukupolven. */
export const CAMPAIGN_STORE = "laulun-miekka.campaign.v12";
export const PREVIOUS_CAMPAIGN_STORE = "laulun-miekka.campaign.v11";
export const VERSION10_CAMPAIGN_STORE = "laulun-miekka.campaign.v10";
export const VERSION9_CAMPAIGN_STORE = "laulun-miekka.campaign.v9";
export const VERSION8_CAMPAIGN_STORE = "laulun-miekka.campaign.v8";
export const VERSION7_CAMPAIGN_STORE = "laulun-miekka.campaign.v7";
export const VERSION6_CAMPAIGN_STORE = "laulun-miekka.campaign.v6";
export const VERSION5_CAMPAIGN_STORE = "laulun-miekka.campaign.v5";
export const VERSION4_CAMPAIGN_STORE = "laulun-miekka.campaign.v4";
export const VERSION3_CAMPAIGN_STORE = "laulun-miekka.campaign.v3";
export const LEGACY_CAMPAIGN_STORE = "laulun-miekka.campaign.v2";
export const EARLIEST_CAMPAIGN_STORE = "laulun-miekka.campaign.v1";
/**
 * Hylätyn tallennuksen kopio. Kun tallennus on olemassa mutta ei kelpaa, sitä ei korvata hiljaa: raaka
 * teksti siirretään tänne ennen uutta matkaa, jotta vika voidaan selvittää ja matka mahdollisesti
 * palauttaa käsin. Vain viimeisin hylätty tallennus säilyy. Uudelleenaloitus ei poista tätä.
 */
export const REJECTED_CAMPAIGN_STORE = "laulun-miekka.campaign.rejected";

export interface RejectedCampaignBackup {
  rejectedAt: string;
  /** Pelin versio, joka hylkäsi tallennuksen. */
  version: string;
  store: string;
  raw: string;
}

export interface CampaignLoad {
  campaign: CampaignState;
  /** Tallennus oli olemassa mutta ei kelvannut; se kopioitiin avaimelle REJECTED_CAMPAIGN_STORE. */
  rejected: boolean;
}

export interface CampaignStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Uusi siemen sijoittelulle. Satunnaisuuden lähde on tässä, ei puhtaissa moduuleissa. */
export function randomSeed(): number {
  try {
    const value = crypto.getRandomValues(new Uint32Array(1))[0];
    if (value) return value;
  } catch { /* crypto ei käytössä: varasiemen alla */ }
  return Math.floor(Math.random() * 0xfffffffe) + 1;
}

/** Uusi matka: pihapiirit arvotaan siemenestä ja tallennetaan konkretisoituina. */
export function newCampaign(seed: number = randomSeed()): CampaignState {
  const generated = generateMap(seed);
  // Metsästysapajat arvotaan pihojen ja leirin jälkeen, jotta ne väistävät niitä.
  return ensureHuntGrounds(createCampaign({
    mapId: GENERATED_MAP_ID,
    width: generated.map.width,
    height: generated.map.height,
    ...generated.start,
    worldSeed: seed,
    siteInstances: newSiteInstances(seed, generated.map, generated.start),
  }), generated.map, generated.start, generated.map);
}

function compatible(state: CampaignState): boolean {
  return state.world.mapId === GENERATED_MAP_ID
    && state.world.width === 30
    && state.world.height === 30
    && state.world.discovered.length === 900;
}

export function loadCampaign(storage?: CampaignStorage): CampaignState {
  return loadCampaignReport(storage).campaign;
}

function backupRejected(target: CampaignStorage, store: string, raw: string): boolean {
  const backup: RejectedCampaignBackup = { rejectedAt: new Date().toISOString(), version: VERSION, store, raw };
  // Näkyy kehittäjälle konsolissa; pelaajalle kartta kertoo viestillä (map.saveRejected).
  console.error(`Tallennus ${store} ei kelvannut (${VERSION}). Raaka tallennus kopioitiin avaimelle ${REJECTED_CAMPAIGN_STORE}.`);
  try {
    target.setItem(REJECTED_CAMPAIGN_STORE, JSON.stringify(backup));
    return true;
  } catch {
    return false;
  }
}

/** Lataa kampanjan ja kertoo, hylättiinkö olemassa oleva tallennus (se kopioidaan ensin talteen). */
export function loadCampaignReport(storage?: CampaignStorage): CampaignLoad {
  try {
    const target = storage ?? localStorage;
    const stores = [CAMPAIGN_STORE, PREVIOUS_CAMPAIGN_STORE, VERSION10_CAMPAIGN_STORE, VERSION9_CAMPAIGN_STORE, VERSION8_CAMPAIGN_STORE, VERSION7_CAMPAIGN_STORE, VERSION6_CAMPAIGN_STORE, VERSION5_CAMPAIGN_STORE, VERSION4_CAMPAIGN_STORE, VERSION3_CAMPAIGN_STORE, LEGACY_CAMPAIGN_STORE, EARLIEST_CAMPAIGN_STORE];
    const raw = target.getItem(CAMPAIGN_STORE);
    const parsed = parseCampaign(raw);
    if (parsed && compatible(parsed)) {
      const campaign = completeSiteInstances(restoreStoryKnowledge(parsed), randomSeed());
      if (campaign !== parsed) {
        try { target.setItem(CAMPAIGN_STORE, serializeCampaign(campaign)); } catch { /* jatketaan muistissa */ }
      }
      return { campaign, rejected: false };
    }

    // 30×30-sukupolvi katkaisee tallennusyhteensopivuuden tarkoituksella. Uusin löydetty
    // vanha tai vioittunut tallennus varmuuskopioidaan, mutta sitä ei koskaan migroida.
    const rejectedStore = raw !== null ? CAMPAIGN_STORE : stores.slice(1).find((store) => target.getItem(store) !== null);
    const rejectedRaw = rejectedStore ? target.getItem(rejectedStore) : null;
    const rejected = rejectedStore !== undefined && rejectedRaw !== null
      ? backupRejected(target, rejectedStore, rejectedRaw)
      : false;
    return { campaign: newCampaign(), rejected };
  } catch {
    return { campaign: newCampaign(), rejected: false };
  }
}

export function saveCampaign(state: CampaignState, storage?: CampaignStorage): boolean {
  try {
    (storage ?? localStorage).setItem(CAMPAIGN_STORE, serializeCampaign(state));
    return true;
  } catch {
    return false;
  }
}

export function clearCampaign(storage?: CampaignStorage): boolean {
  try {
    const target = storage ?? localStorage;
    target.removeItem(CAMPAIGN_STORE);
    target.removeItem(PREVIOUS_CAMPAIGN_STORE);
    target.removeItem(VERSION10_CAMPAIGN_STORE);
    target.removeItem(VERSION9_CAMPAIGN_STORE);
    target.removeItem(VERSION8_CAMPAIGN_STORE);
    target.removeItem(VERSION7_CAMPAIGN_STORE);
    target.removeItem(VERSION6_CAMPAIGN_STORE);
    target.removeItem(VERSION5_CAMPAIGN_STORE);
    target.removeItem(VERSION4_CAMPAIGN_STORE);
    target.removeItem(VERSION3_CAMPAIGN_STORE);
    target.removeItem(LEGACY_CAMPAIGN_STORE);
    target.removeItem(EARLIEST_CAMPAIGN_STORE);
    return true;
  } catch {
    return false;
  }
}
