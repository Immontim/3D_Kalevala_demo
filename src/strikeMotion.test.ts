import { Vector3 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Fighter, POSES, type FighterLook } from "./fighter";
import { COMBAT, STRIKES, type AttackTiming } from "./combat";
import { StrikeClock, THRUST_TRACK, strikeProgress, windowEase } from "./strikeMotion";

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
function thrust(f: Fighter, timing: AttackTiming, lunge: number, stop?: { t: number; pose: keyof typeof POSES; rate: number }) {
  const v = (n: string) => f.root.worldToLocal(f.root.getObjectByName(n)!.getWorldPosition(new Vector3()));
  const total = timing.windup + timing.release + timing.recovery, out = [] as ReturnType<typeof shot>[];
  const hitAt = timing.release * COMBAT.strikePoint;
  let moved = 0;
  // Päkiä maailmassa: jalkaterän lepoasennosta 13 cm nilkan edessä maan tasossa.
  const inner = f as unknown as { footRestY: number; bones: Map<string, { canon: import("three").Quaternion }> };
  const ball = (side: "L" | "R") => {
    const bone = f.root.getObjectByName(`foot_${side}`)!, p = new Vector3(0, -inner.footRestY, 0.13).applyQuaternion(inner.bones.get(`foot_${side}`)!.canon.clone().invert());
    return bone.localToWorld(p.divideScalar(bone.getWorldScale(new Vector3()).x));
  };
  function shot(t: number, stage: string) {
    f.root.updateMatrixWorld(true);
    const tip = f.root.worldToLocal(f.bladeTip.getWorldPosition(new Vector3())), base = f.root.worldToLocal(f.bladeBase.getWorldPosition(new Vector3()));
    const sh = v("upper_arm_R"), el = v("forearm_R"), ha = v("hand_R"), blade = tip.clone().sub(base).normalize();
    const feet = f.feetDebug()!;
    return {
      t, stage, tip, base, ha, blade, hips: v("hips"), chest: v("chest"), ball: ball("L"), toe: ball("R"), pitch: feet.pitch, footR: v("foot_R"), footL: v("foot_L"),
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
    if (stage === "windup" || stage === "release" || stage === "recovery") f.setStrike("thrust", stage, t, timing);
    else f.setStrike(null);
    const [pose, rate] = stage === "windup" ? [POSES.thrustWindup, 7 / timing.windup] : stage === "release" ? [POSES.thrustStrike, 3.2 / hitAt]
      : stage === "stop" ? [POSES[stop!.pose], stop!.rate] : [POSES.guard, 6];
    f.animate(pose as (typeof POSES)[string], rate as number, 1 / 60, 0);
    out.push(shot(t, stage));
  }
  return { out, hit: out.find((o) => o.t >= timing.windup + hitAt - 1e-6)! };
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

  it("käyttää rataa vain miekan pistossa", async () => {
    for (const [look, kind] of [[HERO, "slash"], [HERO, "overhead"], [HERO, "bash"], [{ character: "pohja", build: "hoikka", loadout: "spear" }, "thrust"], [{ character: "urho", loadout: "sword", dagger: true }, "thrust"]] as [FighterLook, "slash"][]) {
      const f = await ready(look);
      f.setStrike(kind, "windup", 0.1, LIGHT.timing);
      expect((f as unknown as { strike: StrikeClock }).strike.track).toBeNull();
    }
  }, 30000);
});
