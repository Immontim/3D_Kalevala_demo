import { Vector3 } from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeAttack } from "../combat";
import { createCampaign } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { battleTally } from "../map/battleTally";
import { makeActor } from "./actor";
import { ambush, ambushCorpsePickables, configureAmbush } from "./ambush";
import { resolveActorArrow, type ActorArrowHit } from "./arrowCombat";
import { killActor, resolveStrike } from "./melee";
import { approachPrisoner, checkMorale } from "./mercy";
import { grantPrisonerLoot } from "./mercyLoot";
import { g } from "./state";

// Oikea väijytys, soturit, lähitaistelu, nuolivahinko ja kampanjakirjaus.
// Korvataan piirtäminen, äänet, syötteet ja sivullisten liikkeet.
vi.mock("../world", () => ({ groundHeight: () => 0, LAYOUT: { exits: [] }, ARENA: "ambush" }));
vi.mock("./view", () => ({ scene: { add() {} }, world: { collision: { discFree: () => true, depenetrateDisc: (x: number, z: number) => ({ x, z }) } } }));
vi.mock("../fighter", async importOriginal => ({
  ...await importOriginal<typeof import("../fighter")>(),
  Fighter: class { constructor(readonly look: unknown) {} dropGear() { return []; } },
  SwordTrail: class {},
}));
vi.mock("./state", () => ({ g: {}, aim: {}, fx: {}, sfx: { pain() {}, stopBowDraw() {}, arrowImpact() {}, strikeHit() {} } }));
vi.mock("./store", () => ({ campaignStore: () => store, isCampaignVisit: () => true }));
vi.mock("./dom", () => ({ $: () => ({ textContent: "" }) }));
vi.mock("./dialogue", () => ({ talkToPrisoner: (fn: () => void) => { release = fn; return true; } }));
vi.mock("./mercyLoot", () => ({ grantPrisonerLoot: vi.fn(), registerExecutionLoot() {}, updateGearCover() {} }));
vi.mock("./ai", () => ({ newAi: () => ({}) }));
vi.mock("./enemyBow", () => ({}));
vi.mock("./effects", () => ({ emitBlood() {} }));
vi.mock("./hud", () => ({ showMsg() {} }));
vi.mock("./hero", () => ({}));
vi.mock("./loop", () => ({}));
vi.mock("./sceneItems", () => ({}));
vi.mock("./song", () => ({ gainSongPower() {} }));
vi.mock("./trader", () => ({
  configureTrader: () => true, setTraderWarriorWake() {}, spawnTrader() {}, traderCanThank: () => !pair,
}));
vi.mock("./couple", () => ({
  configureCouple: () => pair, coupleActive: () => pair, coupleSurvivors: () => pair ? 2 : 0,
  coupleCanThank: () => pair, coupleWomanAlive: () => pair, startCouple() {}, setCoupleWarriorWake() {},
}));

let store: ReturnType<typeof createCampaignStore>, release: () => void, pair: boolean;
function lastEnemy(couple = false) {
  pair = couple;
  configureAmbush(pair ? "couple-7-n" : "trader-19-n");
  ambush.start();
  g.playerEngaged = true;
  const [last, ...others] = g.enemies;
  for (const other of others) killActor(other);
  last.pos.set(0, 0, 1);
  last.hp = last.base.maxHp / 2;
  return last;
}
describe("armo pelastusväijytyksessä", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store = createCampaignStore(createCampaign(), () => true);
    Object.assign(g, { encounter: ambush, enemies: [], allies: [], corpses: [], departing: [], events: [],
      gameTime: 1, prisoner: null, player: makeActor({ character: "hero", loadout: "sword" }, new Vector3(), 0, 0) });
  });

  it("sivustakatsoja ei saa antautumista eikä pelastusta", () => {
    lastEnemy();
    g.playerEngaged = false;
    checkMorale(() => 0);
    expect(g.prisoner).toBeNull();
    expect(battleTally(store.get()).traders).toBe(0);
  });

  it.each(["pisto", "sivallus", "nuoli"])("%s surmaa yhdestä, pelastus ja saalis ratkeavat vain kerran", kind => {
    const a = lastEnemy();
    const before = battleTally(store.get()).total;
    const xp = store.get().player.xp;
    checkMorale(() => 0);
    expect(g.enemies).toHaveLength(0);
    expect(ambush.peaceful).toBe(true);
    expect(battleTally(store.get())).toMatchObject({ traders: 1, total: before });
    expect(store.get().player.xp).toBe(xp + 40);
    expect(ambushCorpsePickables()).toHaveLength(before);
    if (kind === "nuoli") resolveActorArrow(g.player, { actor: a, kind: "body" } as ActorArrowHit, 0, new Vector3(), 0);
    else {
      g.player.attack = makeAttack(g.player.weapon, kind === "pisto" ? "thrust" : "slash", "light");
      resolveStrike(g.player, a);
    }
    killActor(a);
    expect(a.state).toBe("dead");
    expect(g.prisoner).toBeNull();
    expect(battleTally(store.get())).toMatchObject({ traders: 1, total: before + 1 });
    expect(store.get().engine.counters["bloodthirst.praise"]).toBe(10);
    // Voitettu väijytys 2 ja pelastettu kauppias 5, eikä surma lisää niitä.
    expect(store.get().engine.counters["warrior.praise"]).toBe(7);
    expect(ambushCorpsePickables()).toHaveLength(before + 1);
  });

  it("pari pelastuu, puhe suojaa ja vala luovuttaa varusteet kerran", () => {
    const a = lastEnemy(true);
    checkMorale(() => 0);
    const from = { x: 0, z: 0, yaw: 0 };
    expect(approachPrisoner(from)).toBe(false);
    a.mercy!.time = 3;
    expect(approachPrisoner(from)).toBe(true);
    resolveStrike(g.player, a);
    resolveActorArrow(g.player, { actor: a } as ActorArrowHit, 1, new Vector3(), 1);
    killActor(a);
    expect(a.state).toBe("idle");
    release();
    release();
    expect(grantPrisonerLoot).toHaveBeenCalledOnce();
    expect(g.departing).toEqual([a]);
    expect(battleTally(store.get()).travellers).toBe(2);
    expect(store.get().engine.counters["bloodthirst.praise"]).toBeUndefined();
    expect(store.get().engine.counters).toMatchObject({ "warrior.praise": 12, "healer.praise": 5 });
  });
});
