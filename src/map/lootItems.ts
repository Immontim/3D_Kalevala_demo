import type { ItemStack, SceneItemDefinition } from "./campaign";

/** Automaattinen otto ja käsin poimiminen käyttävät aina samoja tunnisteita. */
export function lootItemDefinitions(key: string, loot: ItemStack | readonly ItemStack[] | null): SceneItemDefinition[] {
  const many = Array.isArray(loot);
  const entries: readonly ItemStack[] = !loot ? [] : many ? loot : [loot as ItemStack];
  return entries.map((entry, i) => ({
    instanceId: many ? `${key}:loot:${i}` : `${key}:loot`,
    siteId: key,
    itemId: entry.itemId,
    quantity: entry.quantity,
    ...(entry.condition !== undefined && { condition: entry.condition }),
    ...(entry.rune && { rune: entry.rune }),
    takeMode: "allowed",
  }));
}
