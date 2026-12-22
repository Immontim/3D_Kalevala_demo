import { Box3, Matrix4, Mesh, Object3D, Quaternion, Raycaster, Vector3 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Fighter, POSES, type FighterLook } from "./fighter";
import { ARROW_COMBAT, arrowDamage } from "./projectileDamage";
import { segmentEllipsoid, shieldNotchAt } from "./projectileTargets";
import { applyTuning, resetTuning } from "./tuning";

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
afterEach(() => {
  for (const fighter of fighters.splice(0)) fighter.dispose();
  resetTuning();
});

async function readyLook(look: FighterLook): Promise<Fighter> {
  const fighter = new Fighter(look);
  fighters.push(fighter);
  await vi.waitFor(() => expect(fighter.root.getObjectByName("projectile-chest")).toBeTruthy());
  fighter.root.updateMatrixWorld(true);
  return fighter;
}

/** Etsi meshin pinnasta kärjen lähellä oleva kolmio ja ammu sen läpi kohtisuoraan. */
function weaponShot(weapon: Object3D, tip: Vector3): { ray: Raycaster; end: Vector3 } {
  let nearest = Infinity;
  const point = new Vector3(), normal = new Vector3();
  weapon.traverse((node) => {
    if (!(node as Mesh).isMesh) return;
    const mesh = node as Mesh;
    const geometry = mesh.geometry;
    const attr = geometry.getAttribute("position");
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), center = new Vector3();
    const vertex = (out: Vector3, index: number) => mesh.localToWorld(out.fromBufferAttribute(attr, geometry.index?.getX(index) ?? index));
    for (let i = 0; i + 2 < (geometry.index?.count ?? attr.count); i += 3) {
      vertex(a, i); vertex(b, i + 1); vertex(c, i + 2);
      center.copy(a).add(b).add(c).divideScalar(3);
      if (center.distanceToSquared(tip) >= nearest) continue;
      b.sub(a).cross(c.sub(a));
      if (b.lengthSq() < 1e-14) continue;
      nearest = center.distanceToSquared(tip);
      point.copy(center);
      normal.copy(b).normalize();
    }
  });
  const from = point.clone().addScaledVector(normal, 0.06);
  return { ray: new Raycaster(from, normal.clone().negate(), 0, 0.12), end: point.addScaledVector(normal, -0.06) };
}

describe("taistelunuolten osuma-alueet", () => {
  it("osuu myös ellipsoidin läpi yhden lentoaskeleen aikana, kapean sivun ohi kulkee", () => {
    const worldToUnit = new Matrix4().compose(
      new Vector3(3, 0, 0), new Quaternion(), new Vector3(0.2, 0.6, 0.1),
    ).invert();
    expect(segmentEllipsoid(new Vector3(3, 0, 1), new Vector3(3, 0, -1), worldToUnit)).toBeCloseTo(0.45);
    expect(segmentEllipsoid(new Vector3(3.21, 0, 1), new Vector3(3.21, 0, -1), worldToUnit)).toBeNull();
    expect(shieldNotchAt(Math.cos(2.2) * 0.9, Math.sin(2.2) * 0.9, 3)).toBe(true);
    expect(shieldNotchAt(Math.cos(2.2) * 0.9, Math.sin(2.2) * 0.9, 2)).toBe(false);
    expect(shieldNotchAt(0, 0, 4)).toBe(false);
  });

  it("kilven kulumisvaiheiden reiät vain kasvavat vaiheesta toiseen", () => {
    let holes = 0;
    for (let i = 0; i < 4000; i++) {
      const r = Math.sqrt((i % 97) / 97), a = (i / 4000) * Math.PI * 2;
      const u = r * Math.cos(a), v = r * Math.sin(a);
      expect(shieldNotchAt(u, v, 0)).toBe(false);
      expect(shieldNotchAt(u, v, 1)).toBe(false);
      for (let stage = 2; stage <= 4; stage++) {
        if (shieldNotchAt(u, v, stage - 1)) expect(shieldNotchAt(u, v, stage)).toBe(true);
      }
      if (shieldNotchAt(u, v, 4)) holes++;
    }
    // Romukin kilpi on vielä enimmäkseen kilpi.
    expect(holes / 4000).toBeGreaterThan(0.03);
    expect(holes / 4000).toBeLessThan(0.2);
  });

  it("Hero 2.0 sitoo vyön lantioon ja siirtää vain miekan käden ja huotran välillä", async () => {
    const look = { character: "hero", loadout: "sword_shield", heroGear2: true, heroShield2: true } as const;
    const fighter = await readyLook(look);
    const root = fighter.root;
    const sword = root.getObjectByName("hero_sword")!;
    const sheath = root.getObjectByName("hero_sheath")!;
    const belt = root.getObjectByName("hero_belt")!;
    expect(belt.parent?.name).toBe("hips");
    expect(sheath.parent?.name).toBe("mount_huotra");
    expect(root.getObjectByName("sword")).toBeUndefined();
    const old = root.getObjectByName("char_hero_base")!.children.filter((o) =>
      o instanceof Mesh && ["C_Metal", "C_Leather"].includes(o.material.name));
    expect(old.map((o) => o.visible)).toEqual([false, false]);
    const hand = sword.parent;
    expect(hand?.parent?.name).toBe("hand_R");
    fighter.setEquipmentCarry(false, false, false);
    expect(sword.parent).toBe(sheath.parent);
    fighter.animate(POSES.rest, 50, 0.3, 0);
    root.updateMatrixWorld(true);
    expect(sword.matrixWorld.equals(sheath.matrixWorld)).toBe(true);
    fighter.setEquipmentCarry(true, true, true);
    expect(sword.parent).toBe(hand);
    expect(sheath.parent?.name).toBe("mount_huotra");
    expect(root.getObjectByName("shield_hero")?.parent?.parent?.name).toBe("forearm_L");
    const sky = await readyLook({ ...look, skyIron: true });
    expect(sky.root.getObjectByName("sword_sky_iron")).toBeDefined();
    expect(sky.root.getObjectByName("hero_sword")).toBeUndefined();
    for (const options of [{ heroGear2: false }, { female: true }]) {
      const other = await readyLook({ ...look, ...options });
      expect(other.root.getObjectByName("hero_belt")).toBeUndefined();
      expect(other.root.getObjectByName("sword")).toBeDefined();
    }
  });

  it("Hero 2.0 vaihtaa vain miessankarin kilven pyöreäksi ja säilyttää selkäkiinnityksen sekä osumat", async () => {
    const look = { character: "hero", loadout: "sword_shield" } as const;
    for (const options of [{}, { heroShield2: true, female: true }, { heroShield2: true }]) {
      const fighter = await readyLook({ ...look, ...options });
      const shield = fighter.root.getObjectByName("shield_hero")!;
      const bounds = new Box3();
      shield.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        node.geometry.computeBoundingBox();
        bounds.union(node.geometry.boundingBox!);
      });
      const size = bounds.getSize(new Vector3());
      if (!options.heroShield2 || options.female) {
        expect(size.y - size.x).toBeGreaterThan(0.1);
        continue;
      }
      expect(size.x).toBeCloseTo(0.76, 3);
      // Tarkista myös lankkusaumat. Oikea läpireikä kupuran alla ei saa vuotaa.
      for (let k = -3; k < 3; k++) {
        const x = (k + 0.5) * 0.76 / 7;
        const origin = shield.localToWorld(new Vector3(x, 0, 1));
        const direction = shield.localToWorld(new Vector3(x, 0, 0)).sub(origin).normalize();
        expect(new Raycaster(origin, direction).intersectObject(shield).length).toBeGreaterThan(0);
      }
      expect(size.x).toBeCloseTo(size.y, 2);
      fighter.setEquipmentCarry(false, false, false);
      expect(shield.parent?.name).toBe("shield-back-carrier");
      fighter.setEquipmentCarry(true, true, true);
      fighter.setShieldWear(3);
      fighter.animate(POSES.block, 50, 0.3, 0);
      fighter.root.updateMatrixWorld(true);
      const from = shield.localToWorld(new Vector3(0, 0, 1));
      const to = shield.localToWorld(new Vector3(0, 0, -1));
      expect(fighter.traceProjectile(from, to, true)?.kind).toBe("shield");
      fighter.breakShield()!.dispose();
      expect(fighter.traceProjectile(from, to, true)?.kind).not.toBe("shield");
    }
  });

  it("pysähtyy nostetun kilven malliin ja seuraa sirpaletta, jos kilpi hajoaa", async () => {
    const fighter = await readyLook({ character: "pohja", loadout: "sword_shield", build: "hoikka" });
    fighter.animate(POSES.block, 50, 0.3, 0);
    fighter.root.updateMatrixWorld(true);
    const shield = fighter.root.getObjectByName("projectile-shield")!;
    const center = shield.getWorldPosition(new Vector3());
    const from = center.clone().add(new Vector3(0, 0, 2));
    const to = center.clone().add(new Vector3(0, 0, -2));
    const hit = fighter.traceProjectile(from, to, true)!;
    expect(hit.kind).toBe("shield");
    expect(hit.host).toBe(shield);
    expect(fighter.traceProjectile(from, to, false)?.kind).not.toBe("shield");

    const arrow = new Object3D();
    arrow.position.copy(from.clone().lerp(to, hit.t)).add(new Vector3(0, 0, 0.78));
    arrow.rotation.y = Math.PI;
    hit.host.attach(arrow);
    const debris = fighter.breakShield()!;
    expect(arrow.parent?.parent).toBe(debris.group);
    expect(fighter.traceProjectile(from, to, true)?.kind).not.toBe("shield");
    debris.dispose();
    expect(arrow.parent).toBeNull();
  });

  it.each([
    { loadout: "sword" },
    { loadout: "sword", axe: "parta" },
    { loadout: "spear" },
  ] satisfies Pick<FighterLook, "loadout" | "axe">[])("ei törmää aseeseen %j", async (look) => {
    const fighter = await readyLook({ character: "pohja", ...look });
    const weapon = fighter.bladeTip.parent!;
    const { ray, end } = weaponShot(weapon, fighter.bladeTip.getWorldPosition(new Vector3()));
    expect(ray.intersectObject(weapon, true).length).toBeGreaterThan(0);
    expect(fighter.traceProjectile(ray.ray.origin, end, true)).toBeNull();
  });

  it("kiinnittää nuolen liikkuvaan luuhun ja säilyttää nuolen varustevaihdossa", async () => {
    const look = { character: "hero", loadout: "sword" } as const;
    const fighter = await readyLook(look);
    const chest = fighter.root.getObjectByName("projectile-chest")!;
    const p = chest.getWorldPosition(new Vector3()).add(new Vector3(0, 0.075, 0));
    const from = p.clone().add(new Vector3(0, 0, 2));
    const to = p.clone().add(new Vector3(0, 0, -2));
    const hit = fighter.traceProjectile(from, to, false)!;
    expect(hit.kind).toBe("body");
    const arrow = new Object3D();
    arrow.position.copy(from.clone().lerp(to, hit.t));
    hit.host.attach(arrow);
    const at = arrow.getWorldPosition(new Vector3());
    const rotation = chest.getWorldQuaternion(new Quaternion());
    fighter.reactToProjectile(0, -1);
    fighter.animate(POSES.guard, 1, 0.045, 0);
    fighter.root.updateMatrixWorld(true);
    expect(chest.getWorldQuaternion(new Quaternion()).angleTo(rotation)).toBeGreaterThan(0.04);
    expect(fighter.root.position.lengthSq()).toBe(0);
    fighter.root.position.x = 2;
    expect(arrow.getWorldPosition(new Vector3()).distanceTo(at)).toBeGreaterThan(1.9);

    const rebuilt = new Fighter({ ...look, loadout: "spear" });
    fighters.push(rebuilt);
    rebuilt.restoreEmbeddedProjectiles(fighter.takeEmbeddedProjectiles());
    await vi.waitFor(() => expect(arrow.visible).toBe(true));
    expect(arrow.parent?.name).toBe(hit.host.name);
  });

  it("säätää sankarin ja vihollisen vahingon erikseen ja käyttää jännitystä", () => {
    applyTuning({ arrowCombat: { damageToHero: 12, damageToEnemies: 36 } });
    expect(arrowDamage(true, 1)).toBe(12);
    expect(arrowDamage(false, 1)).toBe(36);
    expect(arrowDamage(false, 0)).toBeCloseTo(36 * ARROW_COMBAT.minimumDrawScale);
  });
});
