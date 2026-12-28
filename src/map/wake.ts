// Herääminen häviön jälkeen: tallennettu tieto siitä, kuka sankarin toi, minne ja mitä häneltä vietiin.
// Tallennetaan samassa päivityksessä kuin menetykset, joten sivun lataus ei voi viedä tavaroita kahdesti
// eikä jättää heräämistä väliin.
import type { ItemId } from "./campaign";

/** Missä sankari kaatui: polku, vainolaisten vihjeleiri, Louhen kalmisto, lopputaistelu, eläin, kalman kyy tai palava maatila. */
export type DefeatCause = "path" | "camp" | "louhi" | "final" | "beast" | "viper" | "farm";
/** Kuka sankarin toi. `trader` ja `couple` ovat pelastuskohtauksesta selvinneet matkalaiset. */
export type Rescuer = "merchant" | "hunters" | "urho" | "archer" | "trader" | "couple" | "muori";

/** Heräämisen kertomukset: sama tunniste on dialogin solmu ja tekstiavaimen osa (`wake.story.<id>`). */
export const WAKE_STORIES = [
  "pathMerchant", "pathHunters", "pathUrho", "pathArcher", "pathTrader", "pathCouple",
  "campHunters", "campUrho", "campArcher", "louhiHunters", "louhiArcher", "finalHunters", "beastHunters", "viperMuori", "farmHunters",
] as const;
export type WakeStory = typeof WAKE_STORIES[number];

export interface WakeState {
  story: WakeStory;
  /** Karttapaikka, jossa sankari herää: muorin asumus tai talo. */
  siteId: string;
  /** Viedyt varusteet näytettäväksi (ruoat ja pronssi eivät ole listalla). */
  lost: ItemId[];
  /** Ryöstettiinkö sankari (eläin ei ryöstä). */
  robbed: boolean;
  /** Antaako kertoja Taaton neulan. Ase on jo varusteissa, mutta näkyy vasta, kun se ojennetaan. */
  needle: boolean;
  /** Saiko sankari sydänlientä. */
  broth: boolean;
}

export function parseWake(value: unknown, isItem: (id: unknown) => id is ItemId): WakeState | null {
  if (typeof value !== "object" || value === null) return null;
  const { story, siteId, lost, robbed, needle, broth } = value as Record<string, unknown>;
  if (!(WAKE_STORIES as readonly unknown[]).includes(story) || typeof siteId !== "string" || siteId.length > 80) return null;
  return {
    story: story as WakeStory, siteId, lost: Array.isArray(lost) ? lost.filter(isItem).slice(0, 8) : [],
    robbed: robbed === true, needle: needle === true, broth: broth === true,
  };
}
