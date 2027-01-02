import { itemCount, tryRemoveItem, tryEquipItem, type CampaignState, type WeaponQuickSlots } from "../map/campaign";
import type { TextKey } from "../i18n";
import { marketNewsIs } from "./marketNews";
import type { Condition, Dialogue, DialogueChoice } from "./types";
const lines = (key: string): readonly TextKey[] => [key, key + ".2", key + ".3"] as TextKey[];
const known = (siteId: string): Condition => ({ kind: "siteKnown", siteId });
const missing = (siteId: string): Condition => ({ kind: "not", of: known(siteId) });
/** Markkinoille urho neuvoo vain, kun ne ovat käynnissä ja sana on kiirinyt pihaan asti. */
const offers = (siteId: string): Condition => siteId === "market" ? { kind: "all", of: [missing(siteId), marketNewsIs("folk", "open")] } : missing(siteId);
const eligible: Condition[] = [{ kind: "flag", flag: "urho.swordGiven", value: false }, { kind: "urhoSwordAvailable" }];
const destinations = ["sagehome", "market", "smithy"] as const;
const gifts: DialogueChoice[] = [...destinations, "thanks"].map((destination, index) => ({
  id: "give-sword-" + destination, text: lines("dialogue.urho.giveSword"), next: "gift-" + destination,
  when: { kind: "all", of: [...eligible, ...destinations.slice(0, index).map((place): Condition => ({ kind: "not", of: offers(place) })), ...(destination === "thanks" ? [] : [offers(destination)])] },
  effects: [{ kind: "giveUrhoSword" }, { kind: "setFlag", flag: "urho.swordGiven" },
    ...(destination === "thanks" ? [] : [{ kind: "revealSite" as const, siteId: destination }]),
    { kind: "setNpcState", npcId: "urho", state: "armed" }],
}));
/** Hyökkäyksen jälkeen urho puhuu ensin siitä: raunioilla tai pelastuneella pihalla. */
const RAID_ENTRIES: Dialogue["entries"] = [
  { when: { kind: "flag", flag: "farmRaid.lost" }, node: "ruins" },
  { when: { kind: "all", of: [{ kind: "flag", flag: "farmRaid.won" }, { kind: "flag", flag: "isanta.dead" }] }, node: "savedMourning" },
  { when: { kind: "flag", flag: "farmRaid.won" }, node: "saved" },
];
/** Lahjan vastineeksi vain ensimmäinen tuntematon paikka: tietäjä, markkinat, paja. */
export function withUrhoGift(dialogue: Dialogue): Dialogue {
  const leave: DialogueChoice = { id: "leave", text: "dialogue.sage.leave" };
  return { ...dialogue,
    intent: dialogue.intent + " Pelaaja voi antaa kerran tavallisen miekan; urho neuvoo yhden tuntemattoman paikan järjestyksessä metsän tietäjä, markkinat (jos ne ovat käynnissä ja tiedossa), paja.",
    entries: [...RAID_ENTRIES, { when: { kind: "flag", flag: "urho.swordGiven" }, node: "armed" }, ...dialogue.entries],
    nodes: { ...dialogue.nodes,
      greet: { ...dialogue.nodes.greet, choices: [...gifts, ...dialogue.nodes.greet.choices] },
      ruins: {
        text: lines("dialogue.urho.ruins"),
        choices: [{ id: "ask-why", text: lines("dialogue.urho.askWhy"), next: "rebuild" }, leave],
      },
      rebuild: { text: lines("dialogue.urho.rebuild"), choices: [leave] },
      saved: { text: lines("dialogue.urho.saved"), choices: [...gifts, ...dialogue.nodes.greet.choices] },
      savedMourning: { text: lines("dialogue.urho.savedMourning"), choices: [...gifts, ...dialogue.nodes.greet.choices] },
      armed: { text: lines("dialogue.urho.armed"), choices: dialogue.nodes.greet.choices },
      ...Object.fromEntries([...destinations, "thanks"].map((place) => ["gift-" + place, { text: lines("dialogue.urho.gift." + place), choices: [leave] }])),
    },
  };
}

/** Antaa vain tavallisen miekan. Sankarille jää aina tuettu lähitaisteluase. */
export function takeUrhoSword(state: CampaignState): CampaignState | null {
  const inventory = tryRemoveItem(state.player.inventory, "sword", 1);
  if (inventory) return { ...state, player: { ...state.player, inventory } };
  if (state.player.equipment.mainHand !== "sword" || state.player.mainHandRune) return null;
  const replacement = (["sky_iron_sword", "taatto_needle", "spear", "leaf_spear", "sword"] as const).find((item) => itemCount(state.player.inventory, item) > 0);
  if (!replacement) return null;
  const stripped = { ...state, player: { ...state.player, equipment: { ...state.player.equipment, mainHand: null } } };
  const equipped = tryEquipItem(stripped, replacement);
  if (equipped.status !== "equipped") return null;
  const weaponQuickSlots = equipped.state.player.weaponQuickSlots.map((item) => item === "sword" ? replacement : item) as WeaponQuickSlots;
  return { ...equipped.state, player: { ...equipped.state.player, weaponQuickSlots } };
}
