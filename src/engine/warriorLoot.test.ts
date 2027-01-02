import { expect, it } from "vitest";
import type { Actor } from "./actor";
import { warriorLoot } from "./warriorLoot";

it("jousimiehen viimeinen ase ja nuoliarvonta säilyvät jousimallin purkamisen jälkeen", () => {
  const actor = { fighter: { look: { loadout: "sword" } }, ai: { bow: null } } as unknown as Actor;
  const items = (weapon: "bow" | "sword") => {
    actor.archerAtFall = weapon;
    return Array.from({ length: 500 }, (_, seed) => warriorLoot(actor, seed, 0).map(x => x.itemId));
  };
  const ranged = items("bow");
  const melee = items("sword");
  expect(ranged.flat()).toContain("bow");
  expect(ranged.flat()).not.toContain("sword");
  expect(ranged.flat()).not.toContain("broken_sword");
  expect(melee.flat()).not.toContain("bow");
  expect(melee.flat()).toContain("sword");
  expect(melee.flat()).toContain("broken_sword");
  expect(melee.flat()).toContain("arrow");
  expect(ranged.map(row => row.includes("arrow"))).toEqual(melee.map(row => row.includes("arrow")));
});
