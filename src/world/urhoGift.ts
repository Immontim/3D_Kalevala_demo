import { itemCount, tryRemoveItem, tryEquipItem, type CampaignState, type WeaponQuickSlots } from "../map/campaign";
import type { TextKey } from "../i18n";
import type { Condition, Dialogue, DialogueChoice } from "./types";
const lines = (key: string): readonly TextKey[] => [key, key + ".2", key + ".3"] as TextKey[];
const known = (siteId: string): Condition => ({ kind: "siteKnown", siteId });
const missing = (siteId: string): Condition => ({ kind: "not", of: known(siteId) });
const eligible: Condition[] = [{ kind: "flag", flag: "urho.swordGiven", value: false }, { kind: "urhoSwordAvailable" }];
const destinations = ["sagehome", "market", "smithy"] as const;
const gifts: DialogueChoice[] = [...destinations, "thanks"].map((destination, index) => ({
  id: "give-sword-" + destination, text: lines("dialogue.urho.giveSword"), next: "gift-" + destination,
  when: { kind: "all", of: [...eligible, ...destinations.slice(0, index).map(known), ...(destination === "thanks" ? [] : [missing(destination)])] },
  effects: [{ kind: "giveUrhoSword" }, { kind: "setFlag", flag: "urho.swordGiven" },
    ...(destination === "thanks" ? [] : [{ kind: "revealSite" as const, siteId: destination }]),
    { kind: "setNpcState", npcId: "urho", state: "armed" }],
}));
/** Lahjan vastineeksi vain ensimmäinen tuntematon paikka: tietäjä, markkinat, paja. */
export function withUrhoGift(dialogue: Dialogue): Dialogue {
  const leave: DialogueChoice = { id: "leave", text: "dialogue.sage.leave" };
  return { ...dialogue,
    intent: dialogue.intent + " Pelaaja voi antaa kerran tavallisen miekan; urho neuvoo yhden tuntemattoman paikan järjestyksessä metsän tietäjä, markkinat, paja.",
    entries: [{ when: { kind: "flag", flag: "urho.swordGiven" }, node: "armed" }, ...dialogue.entries],
    nodes: { ...dialogue.nodes,
      greet: { ...dialogue.nodes.greet, choices: [...gifts, ...dialogue.nodes.greet.choices] },
      armed: { text: lines("dialogue.urho.armed"), choices: dialogue.nodes.greet.choices },
      ...Object.fromEntries([...destinations, "thanks"].map((place) => ["gift-" + place, { text: lines("dialogue.urho.gift." + place), choices: [leave] }])),
    },
  };
}

/** Antaa vain tavallisen miekan. Sankarille jää aina tuettu lähitaisteluase. */
export function takeUrhoSword(state: CampaignState): CampaignState | null {
  const inventory = tryRemoveItem(state.player.inventory, "sword", 1);
  if (inventory) return { ...state, player: { ...state.player, inventory } };
  if (state.player.equipment.mainHand !== "sword") return null;
  const replacement = (["sky_iron_sword", "spear"] as const).find((item) => itemCount(state.player.inventory, item) > 0);
  if (!replacement) return null;
  const stripped = { ...state, player: { ...state.player, equipment: { ...state.player.equipment, mainHand: null } } };
  const equipped = tryEquipItem(stripped, replacement);
  if (equipped.status !== "equipped") return null;
  const weaponQuickSlots = equipped.state.player.weaponQuickSlots.map((item) => item === "sword" ? replacement : item) as WeaponQuickSlots;
  return { ...equipped.state, player: { ...equipped.state.player, weaponQuickSlots } };
}
