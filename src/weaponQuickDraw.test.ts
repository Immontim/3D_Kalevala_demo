import { describe, expect, it } from "vitest";
import { assignWeaponQuickSlot, createCampaign, type CampaignState } from "./map/campaign";
import { BOW_SLOT, weaponQuickDraw } from "./weaponQuickDraw";

describe("3D-aseen pikavalinta", () => {
  it("ottaa aseen esiin ja laittaa sen pois samasta paikasta", () => {
    const campaign = assignWeaponQuickSlot(createCampaign(), 1, "sword");
    expect(weaponQuickDraw(campaign, 0, null)).toBe("melee");
    expect(weaponQuickDraw(campaign, 0, 0)).toBe("stow");
    expect(weaponQuickDraw(campaign, 1, 0)).toBe("melee");
    expect(weaponQuickDraw(campaign, 1, 1)).toBe("stow");
  });

  it("ohittaa tyhjän paikan ja paikan, jonka asetta sankari ei omista", () => {
    const campaign = createCampaign();
    expect(weaponQuickDraw(campaign, 3, 0)).toBeNull();
    const stale: CampaignState = {
      ...campaign,
      player: { ...campaign.player, weaponQuickSlots: ["sword", null, null, "spear", "bow"] },
    };
    expect(weaponQuickDraw(stale, 3, 0)).toBeNull();
  });

  it("vaihtaa jousen ja lähitaisteluaseen välillä sekä tarkistaa jousen omistuksen", () => {
    const campaign = createCampaign();
    expect(weaponQuickDraw(campaign, BOW_SLOT, 0)).toBe("bow");
    expect(weaponQuickDraw(campaign, BOW_SLOT, BOW_SLOT)).toBe("stow");
    expect(weaponQuickDraw(campaign, 0, BOW_SLOT)).toBe("melee");
    const inventory = { ...campaign.player.inventory, stacks: campaign.player.inventory.stacks.filter((s) => s.itemId !== "bow") };
    const withoutBow = { ...campaign, player: { ...campaign.player, inventory } };
    expect(weaponQuickDraw(withoutBow, BOW_SLOT, 0)).toBeNull();
  });
});
