// Kotitalon kätkö: kuuden paikan pysyvä säilö, jonka sisältö tallentuu kampanjaan (`CampaignState.homeCache`).
// Kätkössä olevat tavarat eivät ole mukana missään, mikä koskee inventaariota (kaupat, häviön menetykset).
import { inventoryCapacity, itemCondition, ITEMS, type CampaignState, type ItemStack } from "./campaign";

export const HOME_CACHE_SLOTS = 6;
/** Isän jättämät esineet: kätkön sisältö, kunnes pelaaja siirtää jotain ensimmäisen kerran. */
export const HOME_CACHE_FIND: readonly ItemStack[] = [
  { itemId: "broken_bronze_ring_half", quantity: 1 }, { itemId: "bronze_spiral_clasp", quantity: 1 },
];
/** Vanha lippu (v10.12.05 asti): kätkö on tyhjennetty. */
const EMPTIED_FLAG = "home.cacheTaken";

/** Kätkön tavarat. Vanhassa tallennuksessa sisältöä ei ole: jo otetut isän esineet eivät palaa. */
export function homeCacheStacks(state: CampaignState): readonly ItemStack[] {
  if (state.homeCache) return state.homeCache;
  if (state.engine.flags[EMPTIED_FLAG] === true) return [];
  const taken = state.world.sceneItems.takenInstanceIds;
  return HOME_CACHE_FIND.filter((_, i) => !taken.includes(`home:cache:loot:${i}`));
}

/** Isän esineet ovat vielä koskematta: kätkön kuvaus kertoo niistä. */
export const homeCacheUntouched = (state: CampaignState) =>
  !state.homeCache && homeCacheStacks(state).length === HOME_CACHE_FIND.length;

/** Siirtää pinosta niin paljon kuin mahtuu: ensin vajaisiin pinoihin, sitten vapaaseen paikkaan. null = mitään ei mahdu. */
export function transferStack(
  from: readonly ItemStack[], index: number, to: readonly ItemStack[], capacity: number,
): { from: ItemStack[]; to: ItemStack[] } | null {
  const source = from[index];
  if (!source) return null;
  const { stackMax } = ITEMS[source.itemId];
  let left = source.quantity;
  const target = to.map((stack) => {
    if (left === 0 || stack.itemId !== source.itemId || itemCondition(stack) !== itemCondition(source)) return { ...stack };
    const add = Math.max(0, Math.min(left, stackMax - stack.quantity));
    left -= add;
    return { ...stack, quantity: stack.quantity + add };
  });
  if (left > 0 && target.length < capacity) {
    target.push({ ...source, quantity: left });
    left = 0;
  }
  if (left === source.quantity) return null;
  const rest = from.map((stack) => ({ ...stack }));
  if (left === 0) rest.splice(index, 1);
  else rest[index].quantity = left;
  return { from: rest, to: target };
}

/** Tavarapino kätköön. null = kätkö on täynnä. */
export function storeInHomeCache(state: CampaignState, stackIndex: number): CampaignState | null {
  const { inventory } = state.player;
  const stack = inventory.stacks[stackIndex];
  if (stack && ITEMS[stack.itemId].heirloom) return null;
  const moved = transferStack(inventory.stacks, stackIndex, homeCacheStacks(state), HOME_CACHE_SLOTS);
  return moved && { ...state, homeCache: moved.to, player: { ...state.player, inventory: { ...inventory, stacks: moved.from } } };
}

/** Kätkön pino sankarille. null = tavarat eivät mahdu mukaan. */
export function takeFromHomeCache(state: CampaignState, stackIndex: number): CampaignState | null {
  const { inventory } = state.player;
  const moved = transferStack(homeCacheStacks(state), stackIndex, inventory.stacks, inventoryCapacity(inventory));
  return moved && { ...state, homeCache: moved.from, player: { ...state.player, inventory: { ...inventory, stacks: moved.to } } };
}
