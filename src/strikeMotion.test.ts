import { Quaternion, Vector3 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Fighter, POSES, type FighterLook } from "./fighter";
import { COMBAT, STRIKES, type AttackTiming } from "./combat";
import { LEAF_TRACK, SLASH_TRACK, StrikeClock, THRUST_TRACK, strikeProgress, swingThrough, windowEase } from "./strikeMotion";

// Pelin GLB-mallit samoine luineen ja mesheineen, tekstuurit jätetään lataamatta Node-testissä.
vi.mock("three/examples/jsm/loaders/GLTFLoader.js", async (importOriginal) => {
  const { GLTFLoader } = await importOriginal<typeof import("three/examples/jsm/loaders/GLTFLoader.js")>();
  const fsModule = "node:fs/promises";
  const { readFile } = await import(fsModule) as { readFile(path: URL): Promise<Uint8Array> };
  class LocalLoader extends GLTFLoader {
    override async loadAsync(url: string) {
      const file = url.split("?")[0].split("/").at(-1)!;
      const bytes = await readFile(new URL(`../assets/${file}`, import.meta.url));
      const jsonLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(12, true);
      const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
      gltf.materials = gltf.materials?.map(({ name }: { name: string }) => ({ name }));
      delete gltf.images;
      delete gltf.textures;
      const json = new TextEncoder().encode(JSON.stringify(gltf));
      const padded = Math.ceil(json.length / 4) * 4;
      const binary = bytes.subarray(20 + jsonLength);
      const out = new Uint8Array(20 + padded + binary.length).fill(32);
      out.set(bytes.subarray(0, 20));
      new DataView(out.buffer).setUint32(8, out.length, true);
      new DataView(out.buffer).setUint32(12, padded, true);
      out.set(json, 20);
      out.set(binary, 20 + padded);
      return this.parseAsync(out.buffer, "");
    }
  }
  return { GLTFLoader: LocalLoader };
});

const fighters: Fighter[] = [];
afterEach(() => { for (const f of fighters.splice(0)) f.dispose(); });
async function ready(look: FighterLook, make: new (look: FighterLook) => Fighter = Fighter) {
  const fighter = new make(look);
  fighters.push(fighter);
  await vi.waitFor(() => expect(fighter.root.getObjectByName("projectile-chest")).toBeTruthy(), { timeout: 20000 });
  fighter.root.updateMatrixWorld(true);
  return fighter;
}

/** Iskun kulku pelin tahdissa: valmius, isku ja paluu. `stop` keskeyttää iskun annettuun asentoon hetkellä t. */
function thrust(f: Fighter, timing: AttackTiming, lunge: number, stop?: { t: number; pose: keyof typeof POSES; rate: number }, kind: "thrust" | "slash" = "thrust") {
  const v = (n: string) => f.root.worldToLocal(f.root.getObjectByName(n)!.getWorldPosition(new Vector3()));
  const total = timing.windup + timing.release + timing.recovery, out = [] as ReturnType<typeof shot>[];
  const hitAt = timing.release * COMBAT.strikePoint;
  let moved = 0;
  function shot(t: number, stage: string) {
    f.root.updateMatrixWorld(true);
    const tip = f.root.worldToLocal(f.bladeTip.getWorldPosition(new Vector3())), base = f.root.worldToLocal(f.bladeBase.getWorldPosition(new Vector3()));
    const sh = v("upper_arm_R"), el = v("forearm_R"), ha = v("hand_R"), blade = tip.clone().sub(base).normalize();
    const feet = f.feetDebug()!;
    return {
      gaze: new Vector3(0, 0, 1).applyQuaternion((f as unknown as { bones: Map<string, { world: import("three").Quaternion }> }).bones.get("head")!.world),
      t, stage, tip, base, ha, blade, hips: v("hips"), chest: v("chest"), ball: sole(f, "L")[0], toe: sole(f, "R")[0], pitch: feet.pitch, footR: v("foot_R"), footL: v("foot_L"),
      elbow: 180 - el.clone().sub(sh).angleTo(ha.clone().sub(el)) * 180 / Math.PI,
      wrist: blade.angleTo(ha.clone().sub(el)) * 180 / Math.PI,
      grip: f.root.worldToLocal(f.bladeBase.parent!.getWorldPosition(new Vector3())).distanceTo(ha),
    };
  }
  f.setFoeDistance(2);
  for (let i = 0; i < 60; i++) { f.setStrike(null); f.animate(POSES.guard, 8, 1 / 60, 0); }
  out.push(shot(0, "guard"));
  for (let i = 1; i / 60 < total + 0.4; i++) {
    const t = i / 60, r = t - timing.windup;
    const stage = stop && t >= stop.t ? "stop" : r < 0 ? "windup" : r < timing.release ? "release" : t < total ? "recovery" : "guard";
    if (stage === "release") {
      const u = Math.min(1, r / hitAt), done = (1 - (1 - u) ** 2) * lunge;
      f.root.position.z += done - moved; moved = done;
    }
    if (stage === "windup" || stage === "release" || stage === "recovery") f.setStrike(kind, stage, t, timing);
    else f.setStrike(null);
    const [pose, rate] = stage === "windup" ? [POSES[`${kind}Windup`], 7 / timing.windup] : stage === "release" ? [POSES[`${kind}Strike`], 3.2 / hitAt]
      : stage === "stop" ? [POSES[stop!.pose], stop!.rate] : [POSES.guard, 6];
    f.animate(pose as (typeof POSES)[string], rate as number, 1 / 60, 0);
    out.push(shot(t, stage));
  }
  return { out, hit: out.find((o) => o.t >= timing.windup + hitAt - 1e-6)! };
}
/** Jalkapohjan päkiä ja kantapää maailmassa. */
function sole(f: Fighter, side: "L" | "R") {
  const inner = f as unknown as { footRestY: number; bones: Map<string, { canon: import("three").Quaternion }> };
  const bone = f.root.getObjectByName(`foot_${side}`)!, q = inner.bones.get(`foot_${side}`)!.canon.clone().invert(), size = bone.getWorldScale(new Vector3()).x;
  return [0.13, -0.05].map((z) => bone.localToWorld(new Vector3(0, -inner.footRestY, z).applyQuaternion(q).divideScalar(size)));
}
const step = (a: Vector3[]) => Math.max(...a.slice(1).map((p, i) => p.distanceTo(a[i])));
const HERO = { character: "hero", loadout: "sword", heroGear2: true, heroBody2: true, heroFace2: true } as const;
const LIGHT = STRIKES.thrust.light, SLOW = { windup: 0.51, release: 0.2, recovery: 0.41 };
const BODIES: [string, FighterLook][] = [
  ["mies", HERO], ["mies ja kilpi", { ...HERO, loadout: "sword_shield", heroShield2: true }], ["nainen", { character: "hero", female: true, loadout: "sword" }],
  ["urho", { character: "urho", loadout: "sword" }], ["hoikka", { character: "pohja", build: "hoikka", loadout: "sword" }],
  ["tanakka", { character: "pohja", build: "tanakka", loadout: "sword_shield" }],
];

describe("iskun rata", () => {
  it("laskee vaiheen iskun omasta ajoituksesta", () => {
    for (const timing of [LIGHT.timing, STRIKES.thrust.heavy.timing, SLOW]) {
      expect(strikeProgress("windup", timing.windup, timing, 0.7)).toBe(1);
      expect(strikeProgress("release", timing.windup + timing.release * 0.7, timing, 0.7)).toBeCloseTo(1);
      expect(strikeProgress("recovery", timing.windup + timing.release + timing.recovery, timing, 0.7)).toBeCloseTo(1);
    }
    expect([windowEase(0.1, [0.25, 0.75]), windowEase(0.5, [0.25, 0.75]), windowEase(1.4, [0.25, 0.75])]).toEqual([0, 0.5, 1]);
  });

  it("ei palaa taaksepäin, kun viritys pidentää nostoa, ja alkaa alusta uudessa iskussa", () => {
    const c = new StrikeClock();
    c.set(THRUST_TRACK, "windup", 0.2, LIGHT.timing);
    expect(c.entered).toBe(true); c.entered = false;
    const u = c.u;
    c.set(THRUST_TRACK, "windup", 0.21, STRIKES.thrust.heavy.timing);
    expect(c.u).toBe(u); expect(c.entered).toBe(false);
    c.set(THRUST_TRACK, "windup", 0.01, LIGHT.timing);
    expect(c.entered).toBe(true); expect(c.u).toBeLessThan(0.1);
  });
});

describe("pisto", () => {
  it.each(BODIES)("ojentaa käden ja terän maaliin osumahetkellä: %s", async (_name, look) => {
    for (const [timing, lunge] of [[LIGHT.timing, LIGHT.lunge], [SLOW, LIGHT.lunge]] as const) {
      const f = await ready(look), { out, hit } = thrust(f, timing, lunge);
      const deg = 180 / Math.PI;
      expect(hit.elbow).toBeGreaterThan(160);
      expect(hit.wrist).toBeLessThan(15);
      expect(Math.asin(hit.blade.y) * deg).toBeGreaterThan(-5); expect(Math.asin(hit.blade.y) * deg).toBeLessThan(10);
      expect(Math.abs(Math.atan2(hit.blade.x, hit.blade.z)) * deg).toBeLessThan(8);
      expect(Math.abs(hit.tip.x)).toBeLessThan(0.15);
      expect(hit.tip.z).toBeGreaterThan(1.45);
      // Takajalan päkiä ponnistaa paikallaan, lantio siirtyy jalkojen välissä eteen ja etujalka on maassa.
      const chamber = out.filter((o) => o.stage === "windup").at(-1)!;
      const between = (o: typeof hit) => o.hips.z - (o.footL.z + o.footR.z) / 2;
      expect(between(hit) - between(chamber)).toBeGreaterThan(0.08);
      expect(hit.pitch.L).toBeGreaterThan(30);
      const push = out.filter((o) => o.stage === "release");
      expect(step(push.map((o) => o.ball.clone().setY(0)))).toBeLessThan(0.012);
      for (const o of push) expect(o.ball.y).toBeLessThan(0.02);
      expect(hit.toe.y).toBeLessThan(0.02);
      // Kärki pysyy vyötärön ja hartian välissä keskilinjan tuntumassa koko työnnön, eikä terä leikkaa vartaloa.
      for (const o of out.filter((o) => o.stage === "release")) { expect(o.tip.y).toBeGreaterThan(0.75); expect(Math.abs(o.tip.x)).toBeLessThan(0.35); }
      for (const o of out.filter((o) => o.stage !== "guard")) for (let k = 0; k <= 1; k += 0.1) {
        const p = o.base.clone().lerp(o.tip, k);
        if (p.y > o.hips.y && p.y < o.chest.y) expect(Math.hypot(p.x - o.hips.x, p.z - o.hips.z)).toBeGreaterThan(0.15);
      }
      expect(Math.max(...out.map((o) => o.grip)) - Math.min(...out.map((o) => o.grip))).toBeLessThan(0.002);
      expect(Math.max(...out.slice(1).map((o, i) => Math.abs(o.hips.y - out[i].hips.y)))).toBeLessThan(0.04);
      expect(step(out.map((o) => o.ha))).toBeLessThan(0.35);
      // Paluu päättyy tavalliseen valmiuteen.
      expect(out.at(-1)!.tip.distanceTo(out[0].tip)).toBeLessThan(0.12);
    }
  }, 30000);

  it("jatkuu ehjänä, kun isku keskeytyy missä tahansa vaiheessa", async () => {
    const f = await ready(HERO);
    const full = step(thrust(f, LIGHT.timing, LIGHT.lunge).out.map((o) => o.ha));
    for (const pose of ["guard", "block", "stagger"] as const) for (const t of [0.05, 0.15, 0.3, 0.36, 0.45, 0.55, 0.7]) {
      const { out } = thrust(f, LIGHT.timing, LIGHT.lunge, { t, pose, rate: 14 });
      expect(step(out.filter((o, i) => o.stage === "stop" || out[i + 1]?.stage === "stop").map((o) => o.ha))).toBeLessThan(full);
    }
  }, 30000);

  it("lähtee nykyisestä asennosta myös osumapysäytyksen ruudussa ja ketjuuntuu palautuksesta", async () => {
    const f = await ready(HERO), { out } = thrust(f, LIGHT.timing, LIGHT.lunge, { t: 0.6, pose: "guard", rate: 8 });
    const hand = () => { f.root.updateMatrixWorld(true); return f.root.worldToLocal(f.root.getObjectByName("hand_R")!.getWorldPosition(new Vector3())); };
    expect(out.length).toBeGreaterThan(30);
    f.setStrike("thrust", "recovery", 0.6, LIGHT.timing); f.animate(POSES.guard, 6, 1 / 60, 0);
    let was = hand();
    for (let i = 0; i < 12; i++) {
      f.setStrike("thrust", "windup", Math.max(0, i - 2) / 60, LIGHT.timing); f.animate(POSES.thrustWindup, 25, i < 3 ? 0 : 1 / 60, 0);
      const now = hand();
      expect(now.distanceTo(was)).toBeLessThan(i < 3 ? 0.01 : 0.2);
      was = now;
    }
  }, 30000);

  it("käyttää rataa vain miekan pistossa ja miekan ja kirveen sivalluksessa", async () => {
    const urho = { character: "urho", loadout: "sword" } as const, axe = { character: "pohja", build: "tanakka", loadout: "sword", axe: "parta" } as const;
    for (const [look, kind, track] of [[HERO, "slash", SLASH_TRACK], [axe, "slash", SLASH_TRACK], [HERO, "overhead", null], [HERO, "bash", null], [axe, "thrust", null], [axe, "overhead", null],
      [{ character: "pohja", build: "hoikka", loadout: "spear" }, "thrust", null], [{ ...urho, dagger: true }, "thrust", null], [{ ...urho, dagger: true }, "slash", null]] as [FighterLook, "slash", unknown][]) {
      const f = await ready(look);
      f.setStrike(kind, "windup", 0.1, LIGHT.timing);
      expect((f as unknown as { strike: StrikeClock }).strike.track).toBe(track);
    }
  }, 30000);
});

const LEAF_BODIES: [string, FighterLook][] = [
  ["keihässoturi, panssari ja kilpi", { character: "keihassoturi", loadout: "sword_shield", leafSpear: true, gloves: "brown", spearman: { outfit: "panssari" } }],
  ["keihässoturi, tunika", { character: "keihassoturi", loadout: "sword", leafSpear: true }],
  ...(["tanakka", "hoikka", undefined] as const).map((build): [string, FighterLook] => [`Pohja ${build ?? "vanha"}`, { character: "pohja", build, loadout: "sword_shield", leafSpear: true }]),
  ["urho", { character: "urho", loadout: "sword", leafSpear: true }],
  ["mies", { ...HERO, loadout: "sword_shield", heroShield2: true, leafSpear: true }],
  ["nainen", { character: "hero", female: true, loadout: "sword_shield", leafSpear: true }],
];
describe("lehtikeihään pisto yläotteesta", () => {
  it.each(LEAF_BODIES)("pitää saman otteen valmiudesta osumaan ja takaisin: %s", async (_name, look) => {
    const f = await ready(look), hand = f.root.getObjectByName("hand_R")!;
    const inner = f as unknown as { strike: StrikeClock; bones: Map<string, { world: Quaternion }> };
    f.setStrike("thrust", "windup", 0.1, LIGHT.timing);
    expect(inner.strike.track).toBe(LEAF_TRACK);
    // Varren paikka ja kaikki kierrot nyrkin omassa koordinaatistossa joka ruudussa.
    const grips: { base: Vector3; tip: Vector3; turn: Quaternion; wrist: number }[] = [], animate = f.animate.bind(f);
    f.animate = (...args: Parameters<Fighter["animate"]>) => {
      animate(...args);
      f.root.updateMatrixWorld(true);
      const local = (o: import("three").Object3D) => hand.worldToLocal(o.getWorldPosition(new Vector3())).multiplyScalar(hand.getWorldScale(new Vector3()).x);
      const down = (bone: string) => new Vector3(0, -1, 0).applyQuaternion(inner.bones.get(bone)!.world);
      grips.push({
        base: local(f.bladeBase), tip: local(f.bladeTip), wrist: down("hand_R").angleTo(down("forearm_R")) * 180 / Math.PI,
        turn: hand.getWorldQuaternion(new Quaternion()).invert().multiply(f.bladeBase.getWorldQuaternion(new Quaternion())),
      });
    };
    const { out, hit } = thrust(f, LIGHT.timing, 0.3);
    const settled = grips.slice(60);
    for (const { base, tip, turn, wrist } of settled) {
      expect(base.distanceTo(settled[0].base)).toBeLessThan(0.001);
      expect(tip.distanceTo(settled[0].tip)).toBeLessThan(0.001);
      expect(turn.angleTo(settled[0].turn) * 180 / Math.PI).toBeLessThan(0.5);
      expect(wrist).toBeLessThan(60);
    }
    // Yläote: nyrkin otekanavan peukalopuoli osoittaa varren perään.
    const back = f.bladeBase.parent!.getWorldDirection(new Vector3());
    expect(back.z).toBeLessThan(-0.8);
    expect(hit.elbow).toBeGreaterThan(100); expect(hit.elbow).toBeLessThan(150);
    expect(hit.tip.z).toBeGreaterThan(1.5);
    expect(Math.abs(hit.tip.x)).toBeLessThan(0.15);
    expect(hit.tip.y).toBeGreaterThan(hit.hips.y + 0.1);
    // Vasen jalka johtaa, oikean päkiä ponnistaa paikallaan.
    expect(hit.footL.z - hit.footR.z).toBeGreaterThan(0.5);
    const push = out.filter((o) => o.stage === "release");
    expect(step(push.map((o) => o.toe.clone().setY(0)))).toBeLessThan(0.02);
    expect(hit.pitch.R).toBeGreaterThan(20);
    expect(step(out.map((o) => o.ha))).toBeLessThan(0.35);
    // Varsi kulkee koko ajan pään ohi, ei sen läpi.
    for (const o of out) {
      const d = o.blade, head = o.chest.clone().setY(o.chest.y + 0.36), to = head.sub(o.tip);
      expect(to.addScaledVector(d, -to.dot(d)).length()).toBeGreaterThan(0.1);
    }
    expect(out.at(-1)!.tip.distanceTo(out[0].tip)).toBeLessThan(0.12);
  }, 30000);

  it("vartiossa keihään perä on maassa ja kärki ylhäällä", async () => {
    const f = await ready({ character: "keihassoturi", loadout: "sword_shield", leafSpear: true });
    f.setPost(true);
    for (let i = 0; i < 120; i++) f.animate(POSES.guard, 8, 1 / 60, 0);
    f.root.updateMatrixWorld(true);
    const model = (f as unknown as { weaponModel: import("three").Object3D }).weaponModel;
    const butt = model.localToWorld(new Vector3(0, 0, -0.705)), tip = model.localToWorld(new Vector3(0, 0, 1.035));
    expect(Math.abs(butt.y)).toBeLessThan(0.03);
    expect(tip.y).toBeGreaterThan(1.68);
  }, 30000);
});

const SLASH = STRIKES.slash.light, AXE = { character: "pohja", build: "hoikka", loadout: "sword_shield", axe: "parta" } as const;
const DEG = 180 / Math.PI, yawOf = (v: Vector3) => Math.atan2(v.x, v.z) * DEG;
describe("sivallus", () => {
  it("kulkee osuma-asennon läpi pysähtymättä ja jarruttaa vasta sen jälkeen", () => {
    const at = (u: number) => swingThrough(u, [0, 1, 2], -100, 0, 60), v = (u: number) => at(u + 0.01) - at(u);
    expect([at(-1), at(0), at(1), at(2), at(5)]).toEqual([-100, -100, 0, 60, 60]);
    for (let u = 0; u < 2; u += 0.01) expect(v(u)).toBeGreaterThanOrEqual(-1e-9);
    expect(v(0.99)).toBeCloseTo(v(1), 1);
    expect(v(1)).toBeGreaterThan(v(0.05)); expect(v(1)).toBeGreaterThan(v(1.9));
  });

  it.each([...BODIES, ["kirves", AXE]] as typeof BODIES)("vie terän laajassa kaaressa edestä särmä edellä: %s", async (name, look) => {
    for (const [timing, lunge] of [[SLASH.timing, SLASH.lunge], [{ windup: 0.6, release: 0.2, recovery: 0.44 }, SLASH.lunge]] as const) {
      const f = await ready(look), { out, hit } = thrust(f, timing, lunge, undefined, "slash");
      const swing = out.filter((o) => o.stage === "release"), chamber = out.filter((o) => o.stage === "windup").at(-1)!, axe = name === "kirves";
      expect(Math.abs(yawOf(hit.blade))).toBeLessThan(25);
      expect(hit.elbow).toBeGreaterThan(axe ? 150 : 155);
      expect(hit.tip.z).toBeGreaterThan(axe ? 1.2 : 1.35);
      // Kaari: vähintään 90° oikealta 60° vasemmalle, ja se jatkuu palautuksen alkuun.
      expect(yawOf(chamber.blade)).toBeLessThan(-90);
      const tail = out.filter((o) => o.stage === "recovery");
      expect(Math.max(...tail.map((o) => yawOf(o.blade)))).toBeGreaterThan(name.includes("kilpi") || axe || name === "tanakka" ? 55 : 60);
      // Etusektorissa ja saatossa terä on vaakasuorassa rinnan korkeudella eikä kärki painu.
      for (const o of [...swing, ...tail]) if (Math.abs(yawOf(o.blade)) < 60 || o.stage === "release") {
        expect(Math.asin(o.blade.y) * DEG).toBeGreaterThan(-6);
        expect(o.tip.y).toBeGreaterThan(o.hips.y);
      }
      // Kyynärpää on auki ennen kuin terä tulee eteen, ja käsi kiertää kaukana vartalosta.
      const front = swing.find((o) => yawOf(o.blade) > -60)!;
      expect(front.elbow).toBeGreaterThan(150);
      for (const o of swing.filter((o) => o.t <= hit.t)) expect(Math.hypot(o.ha.x - o.hips.x, o.ha.z - o.hips.z)).toBeGreaterThan(0.45);
      // Vauhti kasvaa osumaan asti ja jarruttaa vasta sen jälkeen.
      const speed = out.map((o, i) => i ? o.tip.distanceTo(out[i - 1].tip) : 0), k = out.indexOf(hit);
      expect(Math.max(...speed.slice(k - 2, k + 1))).toBeGreaterThan(Math.max(...speed) * 0.85);
      expect(speed[k + 4]).toBeLessThan(speed[k] * 0.75);
      expect(Math.max(...speed)).toBeLessThan(0.75);
      // Jalat, lantio ja ote kuten pistossa.
      expect(step(swing.map((o) => o.ball.clone().setY(0)))).toBeLessThan(0.012);
      expect(hit.pitch.L).toBeGreaterThan(30);
      expect(hit.toe.y).toBeLessThan(0.02);
      expect(Math.max(...out.slice(1).map((o, i) => Math.abs(o.hips.y - out[i].hips.y)))).toBeLessThan(0.04);
      for (const o of out.filter((o) => o.stage !== "guard")) for (let q = 0; q <= 1; q += 0.1) {
        const p = o.base.clone().lerp(o.tip, q);
        if (p.y > o.hips.y - 0.4 && p.y < o.chest.y + 0.5) expect(Math.hypot(p.x - o.hips.x, p.z - o.hips.z)).toBeGreaterThan(0.15);
      }
      expect(out.at(-1)!.tip.distanceTo(out[0].tip)).toBeLessThan(0.12);
    }
  }, 30000);

  it.each([["miekka", HERO, "x"], ["kirves", AXE, "y"]] as [string, FighterLook, "x" | "y"][])("johtaa särmällä: %s", async (_name, look, edge) => {
    const f = await ready(look), blade = f.bladeBase.parent!;
    f.setFoeDistance(2);
    for (let i = 0; i < 60; i++) { f.setStrike(null); f.animate(POSES.guard, 8, 1 / 60, 0); }
    const { windup, release } = SLASH.timing;
    let was: Vector3 | null = null;
    for (let t = 1 / 60; t < windup + release; t += 1 / 60) {
      f.setStrike("slash", t < windup ? "windup" : "release", t, SLASH.timing);
      f.animate(t < windup ? POSES.slashWindup : POSES.slashStrike, 22, 1 / 60, 0);
      f.root.updateMatrixWorld(true);
      const tip = f.bladeTip.getWorldPosition(new Vector3());
      if (was && t > windup + 0.03) expect(Math.abs(tip.clone().sub(was).normalize().dot(new Vector3(+(edge === "x"), +(edge === "y"), 0).transformDirection(blade.matrixWorld)))).toBeGreaterThan(0.97);
      was = tip;
    }
  }, 30000);
});

describe("iskujen yhteiset ehdot", () => {
  const KINDS = [["thrust", LIGHT], ["slash", SLASH]] as const;
  it("pitää molemmat jalat maassa ja paikallaan noston ajan", async () => {
    for (const [, look] of BODIES) for (const [kind, s] of KINDS) {
      const f = await ready(look), up = thrust(f, s.timing, s.lunge, undefined, kind).out.filter((o) => o.stage === "windup");
      for (const o of up) for (const p of ["ball", "toe"] as const) { expect(o[p].distanceTo(up[0][p])).toBeLessThan(0.01); expect(o[p].y).toBeLessThan(0.018); }
      expect(up.at(-1)!.footR.z - up.at(-1)!.footL.z).toBeGreaterThan(0.46);
    }
  }, 60000);

  it("pitää ponnistavan päkiän maassa osumaan asti myös raskaan iskun pitkässä syöksyssä", async () => {
    for (const [name, look] of [...BODIES, ["kirves", AXE]] as typeof BODIES) for (const kind of ["thrust", "slash"] as const) {
      if (name === "kirves" && kind === "thrust") continue;
      const s = STRIKES[kind].heavy, f = await ready(look), { out, hit } = thrust(f, s.timing, s.lunge, undefined, kind), push = out.filter((o) => o.stage === "release");
      expect(step(push.map((o) => o.ball.clone().setY(0))), `${name} ${kind}`).toBeLessThan(0.012);
      for (const o of push) expect(o.ball.y, `${name} ${kind}`).toBeLessThan(0.02);
      expect(Math.max(...out.slice(1).map((o, i) => Math.abs(o.hips.y - out[i].hips.y)))).toBeLessThan(0.0405);
      // Katse pysyy vastustajassa, vaikka vartalo nojaa syöksyyn.
      expect(Math.abs(Math.asin(hit.gaze.y)) * DEG, `${name} ${kind} katse`).toBeLessThan(9);
      expect(hit.elbow).toBeGreaterThan(155);
      expect(hit.tip.z).toBeGreaterThan(name === "kirves" ? 1.3 : 1.4);
      expect(Math.abs(yawOf(hit.blade))).toBeLessThan(25);
    }
  }, 60000);

  it("ei nykäise jalkoja, kun torjunta tai horjahdus katkaisee iskun missä tahansa ruudussa", async () => {
    type Foot = { x: number; z: number; swing: number | null };
    for (const [kind, w] of [["thrust", "light"], ["thrust", "heavy"], ["slash", "light"], ["slash", "heavy"]] as const) {
      const s = STRIKES[kind][w], T = s.timing, first = Math.ceil(T.windup * 60), last = Math.ceil((T.windup + T.release) * 60) + 1;
      for (const pose of ["block", "stagger", "guard"] as const) for (let cut = first; cut <= last; cut++) {
        const f = await ready(HERO), feet = (f as unknown as { combatStep: Record<"front" | "rear", Foot> }).combatStep;
        f.setFoeDistance(2);
        for (let i = 0; i < 40; i++) { f.setStrike(null); f.animate(POSES.guard, 8, 1 / 60, 0); }
        const at = () => { f.root.updateMatrixWorld(true); return { R: sole(f, "R"), L: sole(f, "L"), up: { R: feet.front.swing !== null, L: feet.rear.swing !== null } }; };
        let was = at(), moved = 0, left = f.root.worldToLocal(f.root.getObjectByName("hand_L")!.getWorldPosition(new Vector3()));
        const v = { R: new Vector3(), L: new Vector3() };
        for (let i = 1; i < cut + 50; i++) {
          const t = i / 60, on = i < cut, stage = t < T.windup ? "windup" : t < T.windup + T.release ? "release" : "recovery";
          if (on && stage === "release") {
            const u = Math.min(1, (t - T.windup) / (T.release * COMBAT.strikePoint)), done = (1 - (1 - u) ** 2) * s.lunge;
            f.root.position.z += done - moved; moved = done;
          }
          if (on) f.setStrike(kind, stage, t, T); else f.setStrike(null);
          f.animate(!on ? POSES[pose] : stage === "windup" ? POSES[`${kind}Windup`] : stage === "release" ? POSES[`${kind}Strike`] : POSES.guard, on ? 23 : pose === "guard" ? 10 : 14, 1 / 60, 0);
          const now = at(), hand = f.root.worldToLocal(f.root.getObjectByName("hand_L")!.getWorldPosition(new Vector3()));
          const why = `${kind} ${w} ${pose} ${cut} @${i}`;
          for (const side of ["R", "L"] as const) {
            const d = now[side].map((p, q) => p.clone().sub(was[side][q]).setY(0)), least = d[0].length() < d[1].length() ? d[0] : d[1];
            if (i >= cut) {
              const down = !now.up[side] && !was.up[side] && [now, was].every((o) => Math.min(...o[side].map((p) => p.y)) < 0.012);
              if (down) expect(least.length(), `${why} ${side} maassa`).toBeLessThan(0.012);
              else {
                expect(least.length(), `${why} ${side} ilmassa`).toBeLessThan(0.1 + v[side].length() * 0.5);
                // Eteen heilahtava jalka ei käänny takaisin yhdessä ruudussa.
                if (v[side].z > 0.03) expect(least.z, `${why} ${side} suunta`).toBeGreaterThan(-0.012);
              }
            }
            v[side].copy(least);
          }
          if (i >= cut) expect(hand.distanceTo(left), `${why} vapaa käsi`).toBeLessThan(0.3);
          left = hand; was = now;
        }
      }
    }
  }, 120000);

  it("ei siirrä maassa olevaa jalkaa, kun liike alkaa palautuksen lopussa tai sen jälkeen", async () => {
    type Feet = Record<"front" | "rear", { x: number; z: number; swing: number | null }>;
    const moves: [number, number, number][] = [[0, 1.6, 0], [0, -1.4, 0], [1.3, 0, 0.6], [-1.3, 0, -0.6], [0, 3.4, 0]];
    for (const [, look] of [BODIES[0], BODIES[1], BODIES[4], BODIES[5]]) for (const [kind, s] of KINDS) for (const [vx, vz, turn] of moves) for (const early of [-0.12, 0, 0.03, 0.2]) {
      // Palautuksen aikana peli päästää vain hitaaseen liikkeeseen.
      if (early < 0 && vz > 2) continue;
      const f = await ready(look), T = s.timing, end = T.windup + T.release + T.recovery;
      f.setFoeDistance(2);
      for (let i = 0; i < 40; i++) { f.setStrike(null); f.animate(POSES.guard, 8, 1 / 60, 0); }
      const feet = (f as unknown as { combatStep: Feet }).combatStep;
      const at = (side: "L" | "R") => sole(f, side);
      let was: { L: Vector3[]; R: Vector3[]; L0: boolean; R0: boolean; fx: number; fz: number; rx: number; rz: number } | null = null;
      for (let i = 1; i / 60 < end + 0.75; i++) {
        const t = i / 60, stage = t < T.windup ? "windup" : t < T.windup + T.release ? "release" : "recovery";
        if (stage === "release") f.root.position.z += 0.4 / 12;
        const go = t > end + early;
        if (go) { const a = f.root.rotation.y += turn / 60; f.root.position.x += (vx * Math.cos(a) + vz * Math.sin(a)) / 60; f.root.position.z += (vz * Math.cos(a) - vx * Math.sin(a)) / 60; }
        if (t < end) f.setStrike(kind, stage, t, T); else f.setStrike(null);
        f.animate(stage === "windup" ? POSES[`${kind}Windup`] : stage === "release" ? POSES[`${kind}Strike`] : POSES.guard, stage === "windup" ? 25 : stage === "release" ? 23 : 6, 1 / 60, go ? Math.hypot(vx, vz) : 0);
        f.root.updateMatrixWorld(true);
        const now = { L: at("L"), R: at("R"), L0: feet.rear.swing === null, R0: feet.front.swing === null, fx: feet.front.x, fz: feet.front.z, rx: feet.rear.x, rz: feet.rear.z };
        if (was && t > end - 0.2) {
          if (now.R0 && was.R0) expect(Math.hypot(now.fx - was.fx, now.fz - was.fz)).toBe(0);
          if (now.L0 && was.L0) expect(Math.hypot(now.rx - was.rx, now.rz - was.rz)).toBe(0);
          // Maassa jalka pysyy päkiänsä tai kantapäänsä varassa paikallaan; ilmassa se ei hyppää.
          for (const side of ["L", "R"] as const) {
            const d = Math.min(...now[side].map((p, q) => Math.hypot(p.x - was![side][q].x, p.z - was![side][q].z))), low = now[`${side}0`] && was[`${side}0`] && [now, was].every((o) => Math.min(...o![side].map((p) => p.y)) < 0.012);
            expect(d, `${kind} ${side} ${vx}/${vz} ${early} ${i}`).toBeLessThan(low ? 0.012 : 0.05 + Math.hypot(vx, vz) * 0.07);
          }
        }
        was = now;
      }
    }
  }, 120000);

  it("ottaa kävellessä iskun jälkeen yhden askeleen, joka ei käänny ilmassa takaisin", async () => {
    for (const [kind, s] of KINDS) for (const halt of [0.14, 0.2, 0.26]) {
      const f = await ready(HERO), T = s.timing, hitEnd = T.windup + T.release;
      f.setFoeDistance(3);
      for (let i = 0; i < 40; i++) { f.setStrike(null); f.animate(POSES.guard, 8, 1 / 60, 1.4); f.root.position.z += 1.4 / 60; }
      let was = NaN, back = 0, peak = -Infinity, from = 0, started = false;
      const rear = (f as unknown as { combatStep: { rear: { swing: number | null; landed: boolean } } }).combatStep.rear;
      for (let i = 1; i / 60 < hitEnd + 0.7; i++) {
        const t = i / 60, stage = t < T.windup ? "windup" : t < hitEnd ? "release" : "recovery", go = t > hitEnd && t < hitEnd + halt;
        f.root.position.z += stage === "release" ? s.lunge / 12 : go ? 1.4 / 60 : 0;
        if (t < hitEnd + T.recovery) f.setStrike(kind, stage, t, T); else f.setStrike(null);
        f.animate(stage === "windup" ? POSES[`${kind}Windup`] : stage === "release" ? POSES[`${kind}Strike`] : POSES.guard, stage === "windup" ? 25 : stage === "release" ? 23 : 6, 1 / 60, go ? 1.4 : 0);
        f.root.updateMatrixWorld(true);
        const z = f.root.getObjectByName("foot_L")!.getWorldPosition(new Vector3()).z;
        peak = rear.swing === null ? -Infinity : Math.max(peak, was > z ? was : z);
        // Askel eteen ei saa kääntyä ilmassa; paikallaan otettu uusi askel alkaa maasta.
        if (rear.swing !== null && !started) { started = true; from = z; }
        if (rear.swing === null) started = false; else if (peak > from + 0.05) back = Math.max(back, peak - z);
        was = z;
      }
      expect(back).toBeLessThan(0.03);
    }
  }, 30000);

  it("pitää roikkuvan kilven irti takareidestä ja terän irti kilvestä koko iskun ajan", async () => {
    for (const look of [BODIES[1][1], BODIES[5][1], AXE] as FighterLook[]) for (const [kind, s] of look === AXE ? [KINDS[1]] : KINDS) {
      const f = await ready(look), shield = f.root.getObjectByName(`shield_${look.character}`)!;
      const parts = ["thigh_L", "shin_L"].map((n) => f.root.getObjectByName(n)!);
      f.setFoeDistance(2);
      for (let i = 0; i < 60; i++) { f.setStrike(null); f.animate(POSES.guard, 8, 1 / 60, 0); }
      const T = s.timing;
      for (let i = 1; i / 60 < T.windup + T.release + T.recovery + 0.3; i++) {
        const t = i / 60, stage = t < T.windup ? "windup" : t < T.windup + T.release ? "release" : t < T.windup + T.release + T.recovery ? "recovery" : null;
        if (stage === "release") f.root.position.z += s.lunge / 12;
        if (stage) f.setStrike(kind, stage, t, T); else f.setStrike(null);
        f.animate(stage === "windup" ? POSES[`${kind}Windup`] : stage === "release" ? POSES[`${kind}Strike`] : POSES.guard, stage === "windup" ? 25 : stage === "release" ? 23 : 6, 1 / 60, 0);
        f.root.updateMatrixWorld(true);
        const local = (p: Vector3) => shield.worldToLocal(p), [hip, knee] = parts.map((p) => p.getWorldPosition(new Vector3()));
        for (let q = 0.4; q <= 1; q += 0.1) { const p = local(hip.clone().lerp(knee, q)); if (Math.hypot(p.x, p.y) < 0.4) expect(p.z, `${kind} ${i} reisi`).toBeLessThan(-0.07); }
        const base = f.bladeBase.getWorldPosition(new Vector3()), tip = f.bladeTip.getWorldPosition(new Vector3());
        for (let q = 0; q <= 1; q += 0.1) { const p = local(base.clone().lerp(tip, q)); if (Math.hypot(p.x, p.y) < 0.42) expect(Math.abs(p.z), `${kind} ${i} terä`).toBeGreaterThan(0.05); }
      }
    }
  }, 60000);

  it("ketjuuntuu ja keskeytyy ilman nykäystä", async () => {
    const hand = (f: Fighter) => { f.root.updateMatrixWorld(true); return [f.root.getObjectByName("hand_R")!, f.bladeTip].map((o) => f.root.worldToLocal(o.getWorldPosition(new Vector3()))); };
    for (const look of [HERO, BODIES[1][1], AXE] as FighterLook[]) for (const chain of [["slash", "slash"], ["slash", "thrust", "slash"]] as const) {
      if (look === AXE && chain.length === 3) continue;
      const f = await ready(look);
      f.setFoeDistance(2);
      for (let i = 0; i < 40; i++) { f.setStrike(null); f.animate(POSES.guard, 8, 1 / 60, 0); }
      let was = hand(f);
      chain.forEach((kind, n) => {
        const T = (kind === "slash" ? SLASH : LIGHT).timing, stop = T.windup + T.release + (n < chain.length - 1 ? 0.12 : T.recovery);
        for (let i = 1; i / 60 < stop; i++) {
          const t = i / 60, stage = t < T.windup ? "windup" : t < T.windup + T.release ? "release" : "recovery";
          f.setStrike(kind, stage, t, T);
          f.animate(stage === "windup" ? POSES[`${kind}Windup`] : stage === "release" ? POSES[`${kind}Strike`] : POSES.guard, stage === "windup" ? 25 : stage === "release" ? 23 : 6, 1 / 60, 0);
          const now = hand(f);
          expect(now[0].distanceTo(was[0]), `${chain} ${n} ${i}`).toBeLessThan(0.32);
          expect(now[1].distanceTo(was[1]), `${chain} ${n} ${i}`).toBeLessThan(0.7);
          was = now;
        }
      });
    }
    // Osuma keskeyttää iskun usein pysäytetyssä ruudussa (dt 0): käsi ei saa palata iskun alkuun.
    for (const [kind, spec] of KINDS) for (const cut of [0.1, 0.4, 0.46, 0.56]) for (const pose of ["stagger", "block", "guard"] as const) {
      const g = await ready(HERO), T = spec.timing;
      for (let i = 0; i < 40; i++) { g.setStrike(null); g.animate(POSES.guard, 8, 1 / 60, 0); }
      for (let i = 1; i / 60 < cut; i++) {
        const t = i / 60, stage = t < T.windup ? "windup" : t < T.windup + T.release ? "release" : "recovery";
        g.setStrike(kind, stage, t, T);
        g.animate(stage === "windup" ? POSES[`${kind}Windup`] : stage === "release" ? POSES[`${kind}Strike`] : POSES.guard, 23, 1 / 60, 0);
      }
      let was = hand(g)[0];
      for (const dt of [0, 0, 1 / 60, 1 / 60, 1 / 60]) {
        g.setStrike(null); g.animate(POSES[pose], 14, dt, 0);
        const now = hand(g)[0];
        expect(now.distanceTo(was), `${kind} ${cut} ${pose}`).toBeLessThan(dt ? 0.2 : 0.02);
        was = now;
      }
    }
    const f = await ready(HERO), full = step(thrust(f, SLASH.timing, SLASH.lunge, undefined, "slash").out.map((o) => o.ha));
    for (const pose of ["guard", "block", "stagger"] as const) for (const t of [0.05, 0.15, 0.3, 0.36, 0.42, 0.48, 0.55, 0.7]) {
      const { out } = thrust(f, SLASH.timing, SLASH.lunge, { t, pose, rate: 14 }, "slash");
      expect(step(out.filter((o, i) => o.stage === "stop" || out[i + 1]?.stage === "stop").map((o) => o.ha))).toBeLessThan(full * 1.05);
    }
  }, 60000);
});
