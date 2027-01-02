import { describe, expect, it } from "vitest";
import { WEAPONS } from "./combat";
import { blockSound, hitSound, swingSound } from "./combatSounds";

describe("taistelun äänien valinta", () => {
  it("keihäällä torjuminen kuulostaa puulta aseesta riippumatta", () => {
    for (const { id } of Object.values(WEAPONS)) expect(blockSound(id, "spear")).not.toBe("metal");
    expect(blockSound("sword", "spear")).toBe("metalOnWood");
    expect(blockSound("staff", "spear")).toBe("wood");
    expect(blockSound(null, "spear")).toBe("wood");
  });

  it("terät kalahtavat toisiinsa, myös kirves miekkaan", () => {
    expect(blockSound("sword", "axe")).toBe("metal");
    expect(blockSound("axe", "sword")).toBe("metal");
    expect(blockSound("dagger", "sky_iron_sword")).toBe("metal");
    expect(blockSound("spear", "sword")).toBe("metalOnWood");
    expect(blockSound("leaf_spear", "sword")).toBe("metalOnWood");
  });

  it("osuma erottaa viillon, piston ja tylpän iskun", () => {
    expect(hitSound("sword", "slash")).toBe("cut");
    expect(hitSound("spear", "thrust")).toBe("stab");
    expect(hitSound("staff", "thrust")).toBe("blunt");
    expect(hitSound("sword", "bash")).toBe("blunt");
  });

  it("huitaisun ääni seuraa asetta", () => {
    expect(swingSound("sword", "slash")).toBe("blade");
    expect(swingSound("spear", "thrust")).toBe("thrust");
    expect(swingSound("leaf_spear", "thrust")).toBe("thrust");
    expect(swingSound("axe", "overhead")).toBe("axe");
    expect(swingSound("sword", "bash")).toBe("axe");
  });
});
