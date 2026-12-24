// Juotava esine (`ItemDefinition.blessing`): kuluu juodessa ja antaa pitkäkestoisen siunauksen. Kylläisyys ei
// vaikuta juomiseen. Jos siunaukselle ei ole paikkaa, juoma jää talteen.
import { ITEMS, type CampaignState } from "./campaign";
import { tryAddLongEffect } from "./longEffects";

export type DrinkResult = { status: "drunk"; state: CampaignState } | { status: "effects-full" | "missing" };

export function drinkBlessing(state: CampaignState, stackIndex: number): DrinkResult {
  const { inventory } = state.player;
  const stack = inventory.stacks[stackIndex];
  const blessing = stack && ITEMS[stack.itemId].blessing;
  if (!stack || !blessing || stack.quantity < 1) return { status: "missing" };
  const blessed = tryAddLongEffect(state, blessing);
  if (!blessed) return { status: "effects-full" };
  const stacks = [...inventory.stacks];
  if (stack.quantity === 1) stacks.splice(stackIndex, 1);
  else stacks[stackIndex] = { ...stack, quantity: stack.quantity - 1 };
  return { status: "drunk", state: { ...blessed, player: { ...blessed.player, inventory: { ...inventory, stacks } } } };
}
