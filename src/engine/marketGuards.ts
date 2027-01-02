import { Fighter, POSES, type FighterLook } from "../fighter";
import { MARKET_GUARDS } from "../marketLayout";
import { groundHeight, marketState } from "../world";
import { turnToward } from "../combat";
import { bearing } from "./camera";
import { DEG, g } from "./state";
import { scene } from "./view";

// Talojen miehet markkinoiden vartiossa (omistaja 2027-01-02). Ei taistelijoita: ei elämää, tekoälyä eikä osumia.
// Esteet ja puhuttelu lisätään world.ts:ssä, vuoropuhelu on world/marketGuestDialogue.ts:ssä.
const LOOKS: Record<(typeof MARKET_GUARDS)[number]["id"], FighterLook> = {
  vartija: {
    character: "keihassoturi", loadout: "sword_shield", leafSpear: true, gloves: "brown", greaves: true,
    spearman: { outfit: "panssari", hair: "sidottu" },
  },
  vartija_b: {
    character: "keihassoturi", loadout: "sword_shield", leafSpear: true,
    spearman: { outfit: "tunika", hair: "pitka", tint: { wool: 0x7d8a5c, hair: 0x6a4a30 } },
  },
};
/** Näin läheltä (m) tuleva saa vartijan kääntymään; muuten katse on polulle. */
const NOTICE = 3.2, TURN = 110 * DEG;
const guards: { fighter: Fighter; post: (typeof MARKET_GUARDS)[number] }[] = [];

export function spawnMarketGuards() {
  if (!marketState.guards || guards.length) return;
  for (const post of MARKET_GUARDS) {
    const fighter = new Fighter(LOOKS[post.id]);
    fighter.root.position.set(post.x, groundHeight(post.x, post.z), post.z);
    fighter.root.rotation.y = post.yaw;
    fighter.setEquipmentCarry(true, true, false);
    fighter.setPost(true);
    scene.add(fighter.root);
    guards.push({ fighter, post });
  }
}

/** Saa todellisen ajan myös keskustelun aikana, jotta vartija kääntyy puhujaan. */
export function updateMarketGuards(dt: number) {
  for (const { fighter, post } of guards) {
    const { root } = fighter, near = Math.hypot(g.player.pos.x - post.x, g.player.pos.z - post.z) < NOTICE;
    root.rotation.y = turnToward(root.rotation.y, near ? bearing(root.position, g.player.pos) : post.yaw, TURN * dt);
    fighter.animate(POSES.guard, 8, dt, 0);
  }
}
