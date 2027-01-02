import { ambushLoot, ambushWeaponKind } from "../ambush";
import type { Actor } from "./actor";

/** Antautuessa ase kirjataan jo ennen kuin soturi heittää sen maahan. */
export function warriorLoot(actor: Actor, seed: number, index: number) {
  const look = actor.fighter.look;
  const bow = actor.ai?.bow;
  const weapon = actor.mercy?.weapon ?? actor.archerAtFall ?? (bow?.active ? "bow" : ambushWeaponKind(look));
  return ambushLoot(seed, index, weapon, !!actor.shield && actor.shieldHp > 0, look,
    !!actor.archerAtFall || !!bow || weapon === "bow");
}
