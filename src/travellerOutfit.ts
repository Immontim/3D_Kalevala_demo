// Matkaväen asu kyläläiseksi (`folkOutfit.ts`): arpoo saman mallitiedoston asuista, joita poluilla kohdattu väki käyttää.
import travellers from "../assets/matkavaki.json";
import type { FolkOutfit } from "./folkOutfit";

export type TravellerId = keyof typeof travellers.hahmot;
interface Model {
  vaihtoehdot: Record<string, string[] | undefined>;
  piilossa_oletuksena: string[];
  oletusvarit: Record<string, string>;
  asut: { varit: Record<string, string | undefined>; nauha: number; osat: Record<string, string | null | undefined> }[];
}

export const travellerOutfitCount = (id: TravellerId) => travellers.hahmot[id].asut.length;

export function travellerOutfit(id: TravellerId, index: number): FolkOutfit {
  const model = travellers.hahmot[id] as unknown as Model;
  const look = model.asut[index % model.asut.length];
  const prefix = `char_${id}_`;
  const hide = new Set(model.piilossa_oletuksena.map((name) => name.slice(prefix.length)));
  for (const [group, choice] of Object.entries(look.osat)) {
    const variants = model.vaihtoehdot[group]?.map((name) => name.slice(prefix.length));
    if (!variants) { if (choice === null) hide.add(group); continue; }
    // Tukka ja parta valitaan kirjaimella, kantamus omalla nimellään.
    const shown = choice && variants.find((name) => name === choice || name === `${group}_${choice}`);
    for (const name of variants) { if (name === shown) hide.delete(name); else hide.add(name); }
  }
  const colors = { ...model.oletusvarit, ...look.varit } as Record<string, string>;
  return { hide: [...hide], colors, ribbon: look.nauha };
}
