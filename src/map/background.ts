// Sankarin tausta: valitaan kerran ennen uutta matkaa. Tausta antaa yhden ominaisuuspisteen, joka ei kuulu
// tasonnousujen pisteisiin, sekä alkuvarusteet tai suolaulun. Puhdas moduuli.
import type { HeroBackground } from "../progression";
import { BOG_SONG_UNKNOWN_FLAG } from "../songLogic";
import { setPlayerGender, type CampaignState, type PlayerGender } from "./campaign";
import { HERB_BOG_SITE_ID, HOME_SITE_ID } from "./sites";

export const HERO_BACKGROUNDS = ["sage", "warrior", "hunter"] as const satisfies readonly HeroBackground[];

/** Kysytäänkö taustaa: vain uudella matkalla, ennen kuin sankari on astunut kotirantaan. Ilman yrttisuota
 *  suolaulua ei voisi oppia, joten silloin taustaa ei kysytä ja sankari osaa laulun. */
export function needsBackground({ player, world, engine }: CampaignState): boolean {
  return player.background === undefined && engine.flags["home.arrived"] !== true
    && world.worldMinutes === 0 && [HOME_SITE_ID, HERB_BOG_SITE_ID].every((id) => world.siteInstances.some((site) => site.id === id));
}

/** Ottaa taustan käyttöön. Jo valittu tausta ei vaihdu. */
export function applyBackground(state: CampaignState, background: HeroBackground, gender: PlayerGender): CampaignState {
  if (!needsBackground(state)) return state;
  const next = setPlayerGender(state, gender);
  const { player } = next;
  const { attributes, equipment, inventory } = player;
  if (background === "sage") {
    return { ...next, player: { ...player, background, attributes: { ...attributes, will: attributes.will + 1 } } };
  }
  const engine = { ...next.engine, flags: { ...next.engine.flags, [BOG_SONG_UNKNOWN_FLAG]: true } };
  if (background === "warrior") {
    return { ...next, engine, player: {
      ...player, background,
      attributes: { ...attributes, strength: attributes.strength + 1 },
      equipment: { ...equipment, head: "iron_helmet" },
    } };
  }
  return { ...next, engine, player: {
    ...player, background,
    attributes: { ...attributes, resilience: attributes.resilience + 1 },
    equipment: { ...equipment, mainHand: "spear", offHand: null, feet: "hunter_shoes" },
    inventory: { ...inventory, stacks: [...inventory.stacks, { itemId: "sword", quantity: 1 }] },
    weaponQuickSlots: ["spear", "sword", null, null, "bow"],
  } };
}
