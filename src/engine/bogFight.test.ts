import { Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENEMY_AI } from "../combat";
import { makeActor, setState, type Actor } from "./actor";
import { newAi, updateAi } from "./ai";
import { moveActor, startAttack, updateCombatant } from "./melee";
import { g } from "./state";

// Oikea tekoäly ja lähitaistelu. Korvataan piirtäminen, äänet ja muu kohtaus.
vi.mock("../world", () => ({ groundHeight: () => 0, LAYOUT: { exits: [] }, ARENA: "clearing" }));
vi.mock("./view", () => ({ scene: { add() {} }, world: { collision: {
  moveDisc: (x: number, z: number, dx: number, dz: number) => ({ x: x + dx, z: z + dz }), firstMeleeHit: () => null,
} } }));
vi.mock("../fighter", async importOriginal => ({
  ...await importOriginal<typeof import("../fighter")>(),
  Fighter: class { constructor(readonly look: unknown) {} dropGear() { return []; } },
  SwordTrail: class {},
}));
vi.mock("./state", () => ({ DEG: Math.PI / 180, g: {}, aim: {}, fx: {}, sfx: new Proxy({}, { get: () => () => {} }) }));
vi.mock("./store", () => ({ campaignStore: () => ({ get: () => ({}) }), isCampaignVisit: () => false }));
vi.mock("../world/dreamQuest", () => ({ hasPowerRune: () => false }));
vi.mock("./dialogue", () => ({}));
vi.mock("./mercy", () => ({}));
vi.mock("./enemyBow", () => ({ updateEnemyBow: () => false, supportingArcher() {} }));
vi.mock("./arrowDefense", () => ({ newArrowDefense: () => ({}), moveArrowGuard: () => false, approachUnderBow() {} }));
vi.mock("./camera", () => ({ bearing: (a: Vector3, b: Vector3) => Math.atan2(b.x - a.x, b.z - a.z) }));
vi.mock("./effects", () => ({ emitBlood() {}, emitSparks() {} }));
vi.mock("./hud", () => ({ showMsg() {}, flash() {}, STYLE_NAME: {} }));
vi.mock("./hero", () => ({ savePlayerShield() {}, showShieldWear() {} }));
vi.mock("./enemies", () => ({ enemyDown() {}, lockTarget: () => null }));
vi.mock("./loop", () => ({ onPlayerDeath() {} }));
vi.mock("./sceneItems", () => ({}));
vi.mock("./song", () => ({ gainSongPower() {}, songState: null }));

const DT = 1 / 60;
let e: Actor;

/** Vastustaja origossa katse +z-suuntaan, sankari annetulla puolella. */
function setUp(heroZ: number, seconds = 5) {
  g.player = makeActor({ character: "hero", loadout: "sword" }, new Vector3(0, 0, heroZ), 0, 0);
  g.player.yaw = heroZ > 0 ? Math.PI : 0;
  e = makeActor({ character: "pohja", loadout: "sword_shield" }, new Vector3(), 1, 0);
  e.ai = newAi();
  g.enemies = [e];
  setState(e, "rooted");
  e.rootTime = seconds;
}

function run(seconds: number, each: () => void = () => {}) {
  for (let t = 0; t < seconds; t += DT) {
    g.gameTime += DT;
    updateAi(e, DT);
    updateCombatant(e, DT);
    each();
  }
}

describe("suohon laulettu vastustaja", () => {
  beforeEach(() => {
    Object.assign(g, { gameTime: 1, allies: [], events: [], corpses: [], prisoner: null, encounter: {} });
    vi.spyOn(Math, "random").mockReturnValue(0.01);
  });
  afterEach(() => vi.restoreAllMocks());

  it("on ensin avuton ja lyö sitten eteensä paikaltaan ja kääntymättä", () => {
    setUp(1.6);
    run(ENEMY_AI.bogHelpless - 0.05, () => expect(e.state).toBe("rooted"));
    const seen = new Set<string>();
    run(3, () => { seen.add(e.state); g.player.pos.x = 0.5; });
    expect(seen).toContain("release");
    expect(seen).toContain("rooted");
    expect(seen).not.toContain("idle");
    expect(e.pos.toArray()).toEqual([0, 0, 0]);
    expect(e.yaw).toBe(0);
    expect(g.player.hp).toBeLessThan(g.player.stats.maxHp);
    moveActor(e, new Vector3(1, 0, 0), 3, 1);
    expect(e.pos.x).toBe(0);
  });

  const strikeAt = () => {
    run(DT);
    e.ai!.decide = 9; // oma isku ei ehdi väliin
    run(ENEMY_AI.bogHelpless);
    startAttack(g.player, "slash");
    let blocked = false;
    run(0.9, () => { updateCombatant(g.player, DT); blocked ||= e.state === "block"; });
    return blocked;
  };
  it("torjuu edestä mutta ei takaa", () => {
    setUp(1.6);
    expect(strikeAt()).toBe(true);
    expect(e.hp).toBe(e.stats.maxHp);
    setUp(-1.6);
    expect(strikeAt()).toBe(false);
    expect(e.hp).toBeLessThan(e.stats.maxHp);
  });

  it("ei lyö selkänsä takana olevaa", () => {
    setUp(-1.6);
    run(4.5, () => expect(e.state).toBe("rooted"));
  });

  it("saa suon vahingon myös torjuessaan ja pääsee lopulta irti", () => {
    setUp(1.6, 2);
    e.bogDot = { perSec: 5, left: 2, acc: 0 };
    run(1.9, () => { if (e.state === "rooted") setState(e, "block"); });
    expect(e.hp).toBeLessThan(e.stats.maxHp);
    run(3, () => { g.player.pos.z = 30; });
    expect(e.rootTime).toBeLessThanOrEqual(0);
    expect(e.bogDot).toBeNull();
    expect(e.pos.length()).toBeGreaterThan(0);
  });

  it("Louhen suohon laulama sankari on avuton ja pääsee irti ajallaan", () => {
    setUp(20);
    const p = g.player;
    setState(p, "rooted");
    p.rootTime = 1;
    p.bogDot = { perSec: 5, left: 1, acc: 0 };
    for (let t = 0; t < 0.9; t += DT) updateCombatant(p, DT);
    expect(p.state).toBe("rooted");
    for (let t = 0; t < 0.2; t += DT) updateCombatant(p, DT);
    expect(p.state).toBe("idle");
    expect(p.hp).toBeLessThan(p.stats.maxHp);
    expect(p.bogDot).toBeNull();
  });

  it("laulaja jää suossa avuttomaksi", () => {
    setUp(1.6);
    e.ai!.caster = () => false;
    run(4.5, () => expect(e.state).toBe("rooted"));
  });
});
