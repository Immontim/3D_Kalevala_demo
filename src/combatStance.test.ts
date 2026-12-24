import { Vector3 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Fighter, POSES, type FighterLook } from "./fighter";
import { footRoll } from "./combatStep";
import { sidestepPose } from "./sidestep";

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

type Frame = [pose: keyof typeof POSES, rate: number, vx: number, vz: number, vyaw?: number, push?: boolean];
/** Ajaa liikettä 60 Hz askelin ja mittaa jalkapohjan pisteet (päkiä ja kantapää), lantion ja terän. */
function walk(f: Fighter, seconds: number, at: (t: number) => Frame, foe = 3) {
  const sole = (["L", "R"] as const).map((s) => {
    const bone = f.root.getObjectByName(`foot_${s}`)!;
    return { s, bone, points: null as null | Vector3[] };
  });
  const out = { gap: [] as number[], slip: 0, slipTotal: 0, hips: [] as number[], tip: [] as Vector3[], pitch: [] as number[], landings: { L: 0, R: 0 }, float: 0, sink: 0 };
  // Jalkapohja lepoasennosta: jalkaterä vaakasuorassa, kun kallistus on nolla.
  const rest = f.root.position.clone();
  const ankle = (f as unknown as { footRestY: number }).footRestY;
  const canon = (f as unknown as { bones: Map<string, { canon: import("three").Quaternion }> }).bones;
  for (const foot of sole) {
    const inv = canon.get(`foot_${foot.s}`)!.canon.clone().invert();
    foot.points = [new Vector3(0, -ankle, 0.13).applyQuaternion(inv), new Vector3(0, -ankle, -0.05).applyQuaternion(inv)];
  }
  let was: { L: Vector3[]; R: Vector3[] } | null = null;
  const down = { L: true, R: true };
  let drift = { L: 0, R: 0 };
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const [pose, rate, vx, vz, vyaw = 0, push = false] = at(i / 60);
    f.root.rotation.y += vyaw / 60;
    const c = Math.cos(f.root.rotation.y), s = Math.sin(f.root.rotation.y);
    f.root.position.x += (vx * c + vz * s) / 60; f.root.position.z += (-vx * s + vz * c) / 60;
    (f as unknown as { setFoeDistance?: (d: number) => void }).setFoeDistance?.(foe);
    f.animate(POSES[pose], rate, 1 / 60, push ? 0 : Math.hypot(vx, vz));
    f.root.updateMatrixWorld(true);
    const now = { L: [] as Vector3[], R: [] as Vector3[] };
    const local = { L: 0, R: 0 };
    for (const { s: side, bone, points } of sole) {
      const scale = bone.getWorldScale(new Vector3()).x;
      now[side] = points!.map((p) => bone.localToWorld(p.clone().divideScalar(scale)));
      local[side] = f.root.worldToLocal(bone.getWorldPosition(new Vector3())).z;
      const low = Math.min(...now[side].map((p) => p.y)) - rest.y;
      if (was) {
        const k = now[side][0].y < now[side][1].y ? 0 : 1;
        const touch = low < 0.012;
        if (touch && down[side]) {
          const d = Math.hypot(now[side][k].x - was[side][k].x, now[side][k].z - was[side][k].z);
          out.slip = Math.max(out.slip, d); out.slipTotal += d; drift[side] += d;
        }
        if (touch && !down[side]) { out.landings[side]++; drift[side] = 0; }
        down[side] = touch;
      }
      out.sink = Math.max(out.sink, -low);
    }
    was = now;
    out.gap.push(local.R - local.L);
    out.hips.push(f.root.worldToLocal(f.root.getObjectByName("hips")!.getWorldPosition(new Vector3())).y);
    const tip = f.bladeTip.getWorldPosition(new Vector3()), base = f.bladeBase.getWorldPosition(new Vector3());
    out.tip.push(f.root.worldToLocal(tip.clone()));
    out.pitch.push(Math.asin(tip.sub(base).normalize().y) * 180 / Math.PI);
  }
  return out;
}

const HERO = { character: "hero", loadout: "sword", heroGear2: true, heroBody2: true, heroFace2: true } as const;
const min = (a: number[]) => Math.min(...a), max = (a: number[]) => Math.max(...a);
/** Suurin lantion lasku 1/15 sekunnissa (4 ruutua 60 Hz:llä). */
const drop = (hips: number[]) => max(hips.slice(4).map((h, i) => hips[i] - h));

describe("taisteluasento ja seuraava-askel", () => {
  it("pitää oikean jalan edessä, jalkapohjan maassa ja terän vakaana kaikilla vartaloilla", async () => {
    for (const [look, speeds] of [
      [HERO, [0.42, 1.39, 3.4, -1.39]], [{ ...HERO, loadout: "sword_shield", heroShield2: true }, [1.39, 3.4]],
      [{ character: "hero", female: true, loadout: "sword" }, [1.39, 3.4]], [{ character: "urho", loadout: "sword" }, [1.5]],
      [{ character: "pohja", build: "hoikka", loadout: "sword_shield", axe: "parta" }, [1.5, 2.4]],
      [{ character: "pohja", build: "tanakka", loadout: "sword" }, [1.5, 2.4]],
    ] as [FighterLook, number[]][]) for (const v of speeds) {
      const f = await ready(look);
      walk(f, 1, () => ["guard", 8, 0, 0]);
      const o = walk(f, 3, () => ["guard", 8, 0, v]);
      expect(min(o.gap)).toBeGreaterThan(0);
      // Vanhassa kävelyssä tukipiste liukui 25–60 mm ruudussa.
      expect(o.slip).toBeLessThan(look.female ? 0.02 : 0.012);
      expect(o.sink).toBeLessThan(0.01);
      expect(max(o.pitch) - min(o.pitch)).toBeLessThan(6);
      // Lantio kulkee tasaisesti: lähdössä se laskee kerran, sen jälkeen pystyliike on enintään 3 cm.
      expect(max(o.hips) - min(o.hips)).toBeLessThan(0.09);
      expect(drop(o.hips)).toBeLessThan(0.03);
      const steady = o.hips.slice(60);
      expect(max(steady) - min(steady)).toBeLessThan(0.03);
    }
  }, 30000);

  it("juoksee kaukana ja astelee vastustajan lähellä", async () => {
    const f = await ready(HERO);
    const far = walk(f, 2, () => ["guard", 8, 0, 3.4], 20);
    expect(min(far.gap)).toBeLessThan(-0.3);
    walk(f, 0.6, () => ["guard", 8, 0, 3.4], 4);
    expect(min(walk(f, 1.5, () => ["guard", 8, 0, 3.4], 4).gap)).toBeGreaterThan(0);
  });

  it("vaihtaa juoksun ja askelluksen välillä ilman lantion pudotusta tai jalan liukua", async () => {
    for (const look of [HERO, { ...HERO, loadout: "sword_shield", heroShield2: true }] as FighterLook[]) for (let n = 0; n < 6; n++) {
      const f = await ready(look);
      walk(f, 1, () => ["guard", 8, 0, 0], 20);
      // Lähtö juoksuun leveästä valmiudesta: maassa oleva jalka pysyy paikallaan (ennen jopa 21 cm ruudussa).
      expect(walk(f, 0.18, () => ["guard", 8, 0, 3.4], 20).slip).toBeLessThan(0.02);
      walk(f, 0.8 + n * 0.08, () => ["guard", 8, 0, 3.4], 20);
      expect(drop(walk(f, 0.7, () => ["guard", 8, 0, 3.4], 4).hips)).toBeLessThan(0.05);
      // Peruutus askelluksesta juoksuun: juoksun oma jalka liukuu taaksepäin 5,4 cm ruudussa, vaihto ei saa olla selvästi pahempi.
      const back = await ready(look);
      walk(back, 1 + n * 0.06, () => ["guard", 8, 0, -3.4], 3);
      expect(walk(back, 0.2, () => ["guard", 8, 0, -3.4], 7).slip).toBeLessThan(0.07);
    }
  }, 30000);

  it("asettuu pysähdyksessä heti ilman hyppyä maassa", async () => {
    for (let n = 0; n < 8; n++) {
      const f = await ready(HERO);
      walk(f, 1, () => ["guard", 8, 0, 0]);
      walk(f, 0.6 + n * 0.045, () => ["guard", 8, 0, 3.4]);
      const stop = walk(f, 0.45, () => ["guard", 8, 0, 0]);
      expect(stop.slip).toBeLessThan(0.012);
      expect(drop(stop.hips)).toBeLessThan(0.02);
      const still = walk(f, 0.5, () => ["guard", 8, 0, 0]);
      expect(max(still.gap) - min(still.gap)).toBeLessThan(0.02);
    }
  });

  it("kääntää jalkaterää väistössä ja vaihdoissa pehmeästi", async () => {
    // Mitat 30 fps ruutuina kuten kuvauksissa. Ennen korjausta terä kääntyi väistössä 56–62° yhdessä ruudussa.
    type Feet = NonNullable<ReturnType<Fighter["feetDebug"]>>;
    const check = (rows: { feet: Feet; down: { L: boolean; R: boolean } }[], ankle: number, angle: number) => {
      let hover = 0;
      rows.forEach(({ feet, down }, i) => {
        for (const side of ["L", "R"] as const) {
          expect(Math.abs(feet.pitch[side])).toBeLessThan(angle);
          if (i) expect(Math.abs(feet.pitch[side] - rows[i - 1].feet.pitch[side])).toBeLessThan(15);
          // Maassa oleva jalka saa jäädä irti vain ruudun tai kaksi laskeutuessaan.
          if (down[side] && feet[side][1] - ankle - footRoll(feet.pitch[side] * Math.PI / 180, ankle).y > 0.03) hover++;
        }
        if (i > 1) expect(rows[i - 2].feet.hips[1] - feet.hips[1]).toBeLessThan(0.053);
      });
      expect(hover).toBeLessThan(4);
    };
    const looks: FighterLook[] = [HERO, { ...HERO, loadout: "sword_shield", heroShield2: true }, { character: "hero", female: true, loadout: "sword" },
      // Viholliset eivät vielä väistä, mutta samat jalat kestävät senkin.
      { character: "pohja", build: "hoikka", loadout: "sword" }, { character: "pohja", build: "tanakka", loadout: "sword_shield" }];
    for (const look of looks) for (const [x, z] of [[1, 0], [-1, 0], [0, -1], [0.7, -0.7], [-0.7, -0.7]]) for (const run of [0, 4, 12, 20]) {
      const f = await ready(look), dir = new Vector3(x, 0, z), rows: Parameters<typeof check>[0] = [];
      const inner = f as unknown as { footRestY: number; combatStep: { front: { swing: number | null }; rear: { swing: number | null } } };
      walk(f, 1, () => ["guard", 8, 0, 0]);
      for (let i = 0; i < run + 50; i++) {
        const u = (i - run) / 21, on = u >= 0 && u < 1, to = Math.min(1, u + 1 / 21);
        const step = i < run ? 3.4 / 60 : on ? (sidestepPose(to).body - sidestepPose(u).body) * 0.6 : 0;
        f.root.position.addScaledVector(dir, step);
        f.setSidestep(on ? to : null, dir, 0.6);
        f.animate(POSES.guard, on ? 10 : 8, 1 / 60, i < run ? 3.4 : 0);
        if (i % 2) rows.push({ feet: f.feetDebug()!, down: { L: inner.combatStep.rear.swing === null, R: inner.combatStep.front.swing === null } });
      }
      check(rows, inner.footRestY, 30);
    }
  }, 60000);

  it("sulauttaa ilmassa olevan jalan juoksuun ilman hyppyä", async () => {
    for (const [x, z] of [[0, -3.4], [3.4, 0], [-3.4, 0]]) for (let n = 0; n < 8; n++) {
      const f = await ready(HERO);
      walk(f, 0.9 + n * 0.045, () => ["guard", 8, x, z], 3);
      let was = f.feetDebug()!, v = { L: 0, R: 0 };
      for (let i = 0; i < 6; i++) {
        walk(f, 1 / 30, () => ["guard", 8, x, z], 7);
        const now = f.feetDebug()!;
        for (const side of ["L", "R"] as const) {
          // Jalka ei koskaan hyppää kulkusuuntaa vastaan (ennen jopa 25 cm yhdessä ruudussa).
          const along = ((now[side][0] - was[side][0]) * x + (now[side][2] - was[side][2]) * z) / 3.4;
          v[side] = Math.min(v[side], along);
          // Juoksun oma ilmassa oleva jalkaterä kääntyy ruudussa jopa 15°, ja vaihto lisää siihen vain vähän.
          expect(Math.abs(now.pitch[side] - was.pitch[side])).toBeLessThan(19);
        }
        was = now;
      }
      expect(Math.min(v.L, v.R)).toBeGreaterThan(-0.065);
    }
  }, 30000);

  it("ei muuta jalkoja, kun aika on pysäytetty", async () => {
    // Tauko piirtää saman ruudun uudelleen: dt = 0 ja moveSpeed = 0.
    const f = await ready(HERO);
    walk(f, 1, () => ["guard", 8, 0, 3.4]);
    for (let i = 0; i < 12; i++) {
      walk(f, 1 / 60, () => ["guard", 8, 0, 3.4]);
      const before = JSON.stringify(f.feetDebug());
      f.animate(POSES.guard, 8, 0, 0);
      expect(JSON.stringify(f.feetDebug())).toBe(before);
    }
  });

  it("ei muuta keihään eikä rauhan askelta", async () => {
    for (const [look, pose] of [[{ character: "hero", loadout: "spear" }, "guard"], [HERO, "rest"]] as const) {
      const f = await ready(look);
      if (pose === "rest") f.setEquipmentCarry(false, false, false);
      walk(f, 1, () => [pose, 8, 0, 1.4]);
      const o = walk(f, 2, () => [pose, 8, 0, 1.4]);
      expect(min(o.gap)).toBeLessThan(-0.2);
      expect(max(o.gap)).toBeGreaterThan(0.2);
    }
  });

  it("säilyttää iskun ulottuvuuden ja astuu iskun oikealla jalalla", async () => {
    // Kärjen etäisyys eteen osumahetkellä ennen muutosta (mitattu 2026-12-24).
    for (const [up, hit, lunge, reach] of [["windup", "strike", 0.45, 0.81], ["thrustWindup", "thrustStrike", 0.5, 1.11], ["heavyWindup", "heavyStrike", 0.3, 1.07]] as const) {
      const f = await ready(HERO);
      walk(f, 1, () => ["guard", 8, 0, 0]);
      walk(f, 0.4, () => [up, 18, 0, 0]);
      const o = walk(f, 0.15, () => [hit, 3.2 / 0.14, 0, lunge / 0.15, 0, true]);
      expect(Math.abs(o.tip.at(-1)!.z - reach)).toBeLessThan(0.06);
      expect(min(o.gap)).toBeGreaterThan(0.4);
      expect(o.landings.R).toBe(1);
      expect(o.slip).toBeLessThan(0.01);
    }
  });

  it("pitää roikkuvan kilven irti takajalan reidestä", async () => {
    for (const look of [{ ...HERO, loadout: "sword_shield", heroShield2: true }, { character: "pohja", build: "hoikka", loadout: "sword_shield" }] as FighterLook[])
      for (const pose of ["guard", "slashWindup", "slashStrike", "thrustStrike"] as const) {
        const f = await ready(look);
        const shield = f.root.getObjectByName(`shield_${look.character}`)!, knee = f.root.getObjectByName("shin_L")!;
        for (let i = 0; i < 60; i++) {
          walk(f, 1 / 60, () => [pose, 20, 0, pose === "guard" ? 2.4 : 0]);
          const p = shield.worldToLocal(knee.getWorldPosition(new Vector3()));
          if (i > 10 && Math.hypot(p.x, p.y) < 0.42) expect(p.z).toBeLessThan(-0.1);
        }
      }
  });
});
