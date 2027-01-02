import { SkinnedMesh, Box3, Material, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Raycaster, Vector3 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bowPose, Fighter, POSES, type FighterLook } from "./fighter";
import { buildBow } from "./hunt/models";
import { ARROW_COMBAT, arrowDamage } from "./projectileDamage";
import { segmentEllipsoid, shieldNotchAt } from "./projectileTargets";
import { blockPoseRate } from "./combat";
import { applyTuning, resetTuning } from "./tuning";
import { MERCY_MOTION } from "./mercyMotion";

const broken = vi.hoisted(() => ({ file: "" }));

// Pelin GLB-mallit samoine luineen ja mesheineen, tekstuurit jätetään lataamatta Node-testissä.
vi.mock("three/examples/jsm/loaders/GLTFLoader.js", async (importOriginal) => {
  const { GLTFLoader } = await importOriginal<typeof import("three/examples/jsm/loaders/GLTFLoader.js")>();
  const fsModule = "node:fs/promises";
  const { readFile } = await import(fsModule) as { readFile(path: URL): Promise<Uint8Array> };
  let failFirstFace = true;
  class LocalLoader extends GLTFLoader {
    override async loadAsync(url: string) {
      const file = url.split("?")[0].split("/").at(-1)!;
      // Testaa kasvojen ensimmäinen käyttökerta myös tilapäisellä yhteysvirheellä.
      if (file === "hero_face.glb" && failFirstFace) {
        failFirstFace = false;
        throw new Error("Kasvomallin lataus katkesi");
      }
      if (file === broken.file) throw new Error("Yhteys katkesi");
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
  broken.file = "";
  vi.restoreAllMocks();
});

async function readyLook(look: FighterLook): Promise<Fighter> {
  const fighter = new Fighter(look);
  fighters.push(fighter);
  await vi.waitFor(() => expect(fighter.root.getObjectByName("projectile-chest")).toBeTruthy());
  fighter.root.updateMatrixWorld(true);
  return fighter;
}

describe("haavoittuneen vaatteet", () => {
  const looks: FighterLook[] = [
    { character: "kulkukauppias", loadout: "spear" },
    { character: "matkamies", loadout: "sword", dagger: true },
    { character: "matkanainen", loadout: "sword", unarmed: true },
    { character: "isanta", loadout: "spear" },
    { character: "urho", loadout: "sword" },
  ];
  it.each(looks)("$character – helma laskeutuu reisille ja palautuu noustessa", async (look) => {
    const id = look.character;
    const traveller = id === "urho" || id === "isanta" ? undefined : {
      url: `${id}.glb`,
      dress: () => ({ dispose() {} }),
    };
    const f = await readyLook({ ...look, traveller });
    f.setEquipmentCarry(true, false, false);
    const weaponVisible = () => {
      let visible = false;
      f.root.traverseVisible(o => { if (/^(kavelysauva|tikari|spear|sword)$/.test(o.name)) visible = true; });
      return visible;
    };
    expect(weaponVisible()).toBe(!look.unarmed);
    const name = id === "urho" ? "urho_asu_1" : id === "isanta" ? "char_isanta_1" : `char_${id}_helma_1`;
    const mesh = f.root.getObjectByName(name) as SkinnedMesh;
    const original = mesh.geometry, keys = mesh.morphTargetInfluences;
    const pose = (pose: Parameters<Fighter["setWoundPose"]>[0], frames: number) => {
      f.setWoundPose(pose);
      for (let i = 0; i < frames; i++) f.animate(POSES.guard, 8, 1 / 30, 0);
      f.root.updateMatrixWorld(true);
    };
    const lap = () => {
      const bounds = new Box3(), v = new Vector3();
      const p = original.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        // Rajaa vyön yläpuoli ja hihat pois myös yhtenäisestä tunikasta.
        if (p.getY(i) > 0.79 || p.getZ(i) < 0.1) continue;
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
        bounds.expandByPoint(v);
      }
      return bounds;
    };
    pose("sit", 42);
    f.setEquipmentCarry(false, false, false);
    f.setEquipmentCarry(true, false, false);
    expect(weaponVisible()).toBe(false);
    const folded = mesh.geometry;
    expect(folded).not.toBe(original);
    expect(lap().max.y).toBeLessThan(0.44);
    const wrist = f.root.getObjectByName("hand_R")!.getWorldPosition(new Vector3());
    expect(wrist.y).toBeGreaterThan(0.36);
    pose("lie", 30);
    expect(lap().max.y).toBeLessThan(0.33);
    expect(mesh.geometry).toBe(folded);
    pose(null, 70);
    expect(f.tendingWound).toBe(false);
    expect(weaponVisible()).toBe(!look.unarmed);
    expect(mesh.geometry).toBe(original);
    expect(mesh.morphTargetInfluences).toBe(keys);
    pose("dead", 40);
    expect(weaponVisible()).toBe(false);
    expect(lap().max.y).toBeLessThan(0.33);
  });
});

describe("vainolaisen antautuminen", () => {
  const looks: FighterLook[] = [
    { character: "pohja", loadout: "sword_shield", build: "tanakka", ringMail: true },
    { character: "pohja", loadout: "sword_shield", axe: "parta", build: "hoikka" },
    { character: "pohja", loadout: "sword", axe: "karjala", build: "tanakka" },
    { character: "pohja", loadout: "spear", build: "hoikka" },
    { character: "pohja", loadout: "sword_shield", leafSpear: true, build: "tanakka" },
    { character: "pohja", loadout: "sword", build: "hoikka" },
    { character: "pohja", loadout: "sword" },
  ];
  it.each(looks)("ase irtoaa vain kerran, paino polville ja takaisin jaloille %#", async (look) => {
    const f = await readyLook(look);
    if (look.loadout === "sword" && look.build === "hoikka") {
      f.setBow(buildBow().group);
      f.setBowMode(true);
      f.setEquipmentCarry(false, false, true);
    }
    const h = (name: string) => f.root.getObjectByName(name)!.getWorldPosition(new Vector3()).y;
    const step = () => {
      f.animate(f.bowReady ? POSES.bowCarry : POSES.guard, 10, 1 / 60, 0);
      f.root.updateMatrixWorld(true);
    };
    for (let frame = 0; frame < 30; frame++) step();
    const height = h("head");
    f.mercy = { time: 0, release: null, captured: false };
    const props: ReturnType<Fighter["castGear"]> = [];
    let prev = h("hips"), jump = 0;
    for (let frame = 0; frame <= 132; frame++) {
      f.mercy.time = frame / 60;
      step();
      const thrown = f.castGear();
      if (thrown.length) expect(f.mercy.time).toBe(MERCY_MOTION.toss);
      props.push(...thrown);
      for (const prop of props) prop.update(1 / 60, () => 0);
      const y = h("hips");
      jump = Math.max(jump, Math.abs(y - prev));
      prev = y;
    }
    expect(jump).toBeLessThan(0.035);
    expect(props).toHaveLength(look.loadout === "sword_shield" ? 2 : 1);
    expect(f.dropGear()).toHaveLength(0);
    expect(f.bowReady).toBe(false);
    if (look.axe) {
      props[0].group.updateMatrixWorld(true);
      const box = new Box3().setFromObject(props[0].group, true);
      expect(box.max.y - box.min.y).toBeLessThan(0.075);
    }
    for (const side of ["L", "R"]) {
      expect(h(`shin_${side}`)).toBeCloseTo(0.079, 2);
      expect(h(`hand_${side}`)).toBeGreaterThan(h("chest"));
    }
    f.mercy.captured = true;
    for (let frame = 0; frame <= 72; frame++) {
      f.mercy.release = frame / 60;
      step();
    }
    // Aseet jäävät maahan näkyviin, kun soturi lähtee; poimittava odottaa, poimittu häviää.
    expect(f.thrownGear).toEqual(props);
    expect(props.every(prop => prop.group.visible)).toBe(true);
    expect(props.map(prop => prop.isShield)).toEqual(look.loadout === "sword_shield" ? [false, true] : [false]);
    props[0].keep = true;
    expect(props[0].update(100, () => 0)).toBe(true);
    props[0].collect();
    expect(props[0].update(1 / 60, () => 0)).toBe(false);
    expect(h("head")).toBeGreaterThan(height - 0.05);
  });

  it("polvilta kaatuva ei oikaise jalkojaan ja nouse ylös", async () => {
    const f = await readyLook(looks[0]);
    const head = () => f.root.getObjectByName("head")!.getWorldPosition(new Vector3()).y;
    f.mercy = { time: MERCY_MOTION.kneel, release: null, captured: false };
    f.animate(POSES.guard, 10, 1 / 60, 0);
    f.castGear();
    const start = head();
    for (let frame = 1; frame <= 38; frame++) {
      f.fall = Math.min(1, frame * 1.6 / 60);
      f.animate(POSES.guard, 10, 1 / 60, 0);
      expect(head()).toBeLessThan(start + 0.03);
    }
    expect(head()).toBeLessThan(0.2);
  });
});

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

it("aseeton hiivintä pysyy matalana ja tukijalka paikallaan pitkän askeleen aikana", async () => {
  const fighter = await readyLook({ character: "hero", loadout: "sword_shield", heroGear2: true, heroBody2: true });
  fighter.setEquipmentCarry(false, false, false);
  const step = (speed: number, sneak: boolean) => {
    fighter.root.position.z += speed / 60;
    fighter.animate(POSES.rest, 12, 1 / 60, speed, sneak);
    return fighter.feetDebug()!;
  };
  for (let i = 0; i < 60; i++) step(0, false);
  const standing = step(0, false);
  for (let i = 0; i < 60; i++) step(0, true);
  const rest = step(0, true);
  expect(standing.hips[1] - rest.hips[1]).toBeGreaterThan(0.2);
  expect(Math.abs(rest.L[2] - rest.R[2])).toBeGreaterThan(0.32);
  const sheath = fighter.root.getObjectByName("hero_sheath")!;
  expect(new Box3().setFromObject(sheath, true).min.y).toBeGreaterThan(0.05);
  for (let i = 0; i < 60; i++) step(1.5, true);
  const frames = Array.from({ length: 60 }, () => step(1.5, true));
  const hips = frames.map(f => f.hips[1]);
  expect(Math.max(...hips) - Math.min(...hips)).toBeLessThan(0.025);
  expect(Math.max(...frames.map(f => Math.abs(f.L[2] - f.R[2])))).toBeGreaterThan(0.46);
  expect(Math.max(...frames.map(f => f.L[1])) - rest.L[1]).toBeLessThan(0.06);
  const planted = frames.filter(f => f.phase > 0.05 && f.phase < 0.62);
  expect(planted.length).toBeGreaterThan(20);
  for (const f of planted) {
    expect(Math.abs(f.L[1] - rest.L[1])).toBeLessThan(0.01);
    expect(Math.abs(f.pitch.L)).toBeLessThan(2);
  }
  for (let i = 1; i < planted.length; i++) {
    if (planted[i].phase > planted[i - 1].phase) expect(Math.abs(planted[i].L[2] - planted[i - 1].L[2])).toBeLessThan(0.006);
  }
});

it("hiivintä kääntää jousta nuolen ympäri ja säilyttää jänteen nyrkissä", async () => {
  const fighter = await readyLook({ character: "hero", loadout: "sword_shield", heroBody2: true });
  const bow = buildBow();
  fighter.setEquipmentCarry(false, false, false);
  fighter.setBow(bow.group);
  fighter.setBowMode(true);
  const pose = (sneak: boolean, aim: number, draw: number, elev: number) => {
    fighter.setBowAim(aim, elev, draw);
    fighter.animate(bowPose(aim, draw, elev), 100, 0.3, 0, sneak);
    fighter.root.updateMatrixWorld(true);
    const axis = new Vector3(0, 0, 1).transformDirection(bow.group.matrixWorld);
    const fist = fighter.fistWorld("R", new Vector3())!;
    bow.setNock(bow.group.worldToLocal(fist.clone()));
    const nock = bow.nockWorld(new Vector3());
    const arrow = bow.group.getWorldPosition(new Vector3()).sub(nock).normalize();
    if (aim === 1 || (sneak && aim >= 0.6)) {
      expect(nock.distanceTo(fist)).toBeLessThan(0.01);
      if (draw >= 0.5) expect(arrow.dot(new Vector3(0, Math.sin(elev), Math.cos(elev)))).toBeGreaterThan(0.995);
    }
    return axis;
  };
  const carry = pose(true, 0, 0, 0);
  expect(Math.abs(carry.x)).toBeGreaterThan(0.8);
  const height = bow.group.getWorldPosition(new Vector3()).y;
  expect(height - Math.abs(carry.y) * 0.72).toBeGreaterThan(0.12);
  const hand = fighter.root.getObjectByName("hand_R")!;
  const prev = hand.getWorldQuaternion(new Quaternion());
  for (let i = 1; i <= 60; i++) {
    pose(true, Math.min(i / 30, 1), Math.max(0, i / 30 - 1), 0);
    const q = hand.getWorldQuaternion(new Quaternion());
    expect(prev.angleTo(q)).toBeLessThan(0.4);
    prev.copy(q);
  }
  for (const elev of [-0.5, 0, 0.5]) {
    pose(true, 0.61, 0, elev);
    for (const draw of [0, 0.5, 1, 0]) {
      expect(Math.abs(pose(true, 1, draw, elev).x)).toBeGreaterThan(0.94);
      expect(bow.group.getWorldPosition(new Vector3()).y).toBeGreaterThan(0.4);
    }
    expect(Math.abs(pose(false, 1, 1, elev).x)).toBeLessThan(0.01);
  }
  // Alaviistoon tähdätessä lyhimmän kierron valinta käänsi ranteen 179° yhdessä ruudussa.
  pose(false, 1, 0, -0.5);
  hand.getWorldQuaternion(prev);
  for (const sneak of [true, false]) {
    for (let i = 0; i < 80; i++) {
      fighter.animate(bowPose(1, 0, -0.5), 12, 1 / 60, 0, sneak);
      const q = hand.getWorldQuaternion(new Quaternion());
      expect(prev.angleTo(q)).toBeLessThan(0.4);
      prev.copy(q);
    }
  }
});

describe("Hero 2.0 -kasvot", () => {
  const look = { character: "hero", loadout: "sword_shield", heroFace2: true, heroBody2: true, helmet: true } as const;

  it("pitää yhden pään kummallakin käsiotteella ja peittää päälaen vain kypärän alla", async () => {
    const fighter = await readyLook(look);
    const base = fighter.root.getObjectByName("char_hero_base")!;
    const parts = (name: string) => base.children.filter((o): o is SkinnedMesh =>
      o instanceof SkinnedMesh && o.material.name === name);
    const scalp = parts("Hero_scalp")[0];
    const head = fighter.root.getObjectByName("head");
    expect(parts("C_Hair")[0].visible).toBe(false);
    // Vapaat kädet, miekkanyrkki ja molemmat nyrkit.
    expect(parts("C_Skin")).toHaveLength(3);
    for (const skin of parts("C_Skin")) {
      const pos = skin.geometry.getAttribute("position");
      const indices = skin.geometry.index!;
      let top = 0;
      for (let i = 0; i < indices.count; i++) top = Math.max(top, pos.getY(indices.getX(i)));
      expect(top).toBeGreaterThan(0.9);
      expect(top).toBeLessThan(1.2);
    }
    for (const armed of [true, false, true]) {
      fighter.setEquipmentCarry(armed, armed, armed);
      fighter.animate(armed ? POSES.block : POSES.rest, 50, 0.3, 0);
      expect(parts("C_Skin").filter(o => o.visible)).toHaveLength(1);
      expect(scalp.visible).toBe(!armed);
      for (const name of ["Hero_skin", "Hero_eyes", "Hero_locks"]) {
        const [part] = parts(name);
        expect(part.visible).toBe(true);
        expect(part.skeleton.bones).toContain(head);
      }
    }
    expect(fighter.knockHelmet(new Vector3(1, 0, 0))).toBeTruthy();
    expect(scalp.visible).toBe(true);
  });

  it("ei muuta jaettua sankarimallia eikä vaihda muiden hahmojen päätä", async () => {
    const pilot = await readyLook({ ...look, loadout: "spear", helmet: false });
    expect(pilot.root.getObjectByName("char_hero_base")!.children.some(o =>
      o instanceof Mesh && o.material.name === "Hero_scalp" && o.visible)).toBe(true);
    for (const extra of [{ heroFace2: false }, { female: true }, { character: "pohja" }] as const) {
      const other = await readyLook({ ...look, ...extra });
      other.root.traverse(o => {
        if (o instanceof Mesh) expect(o.material.name).not.toBe("Hero_skin");
      });
      if ("heroFace2" in extra) {
        const base = other.root.getObjectByName("char_hero_base")!;
        expect(base.children.some(o => o instanceof Mesh && o.material.name === "C_Hair" && o.visible)).toBe(true);
        const skin = base.children.find(o => o instanceof Mesh && o.material.name === "C_Skin") as Mesh;
        const positions = skin.geometry.getAttribute("position");
        expect(skin.geometry.index!.array.some(i => positions.getY(i) > 1.6)).toBe(true);
      }
    }
  });
});

describe("naissankarin uusi asu", () => {
  const look = { character: "hero", female: true, loadout: "sword_shield", heroFace2: true, heroBody2: true, heroGear2: true, heroShield2: true } as const;
  const shown = (f: Fighter) => {
    const names = new Set<string>();
    f.root.traverseVisible(o => { if (o instanceof Mesh) names.add((o.material as Material).name); });
    return names;
  };

  it("korvaa vanhat vaatteet, hiukset ja varusteet kokonaan", async () => {
    const names = shown(await readyLook({ ...look, helmet: false }));
    for (const n of ["HeroF_skin", "HeroF_wool", "HeroF_wraps", "HeroF_bronze", "HeroF_braid", "HeroF_felt", "K_Nahka"]) expect(names).toContain(n);
    for (const n of ["C_Hair", "C_Wool", "C_Hessian", "C_Jersey", "C_Trim_zigzag", "C_Plain", "C_Wood"]) expect(names).not.toContain(n);
  });

  it("näyttää lakin vain ilman kypärää ja nyrkit vain ase kädessä", async () => {
    const f = await readyLook({ ...look, helmet: true });
    const cap = f.root.getObjectByName("hero_f_cap")!, both = f.root.getObjectByName("hero_f_grip_shield")!;
    f.setEquipmentCarry(true, true, true);
    expect([cap.visible, both.visible]).toEqual([false, true]);
    f.setEquipmentCarry(false, false, false);
    expect([cap.visible, both.visible]).toEqual([true, false]);
  });

  it("pukee uuden rengaspaidan mekon päälle ja jättää säärisuojien alle vanhat housut", async () => {
    const mail = shown(await readyLook({ ...look, ringMail: true }));
    for (const n of ["Hero_mail", "HeroF_skin", "HeroF_wool", "HeroF_wraps"]) expect(mail).toContain(n);
    for (const n of ["C_Mail", "C_Wool", "Hero_mail_leather"]) expect(mail).not.toContain(n);
    const greaves = await readyLook({ ...look, greaves: true });
    const worn = shown(greaves);
    for (const n of ["HeroF_wool", "HeroF_wraps", "C_Wool"]) expect(worn).toContain(n);
    expect(worn).not.toContain("C_Jersey");
  });

  it("vertailulinkki näyttää alkuperäisen hahmon", async () => {
    const names = shown(await readyLook({ character: "hero", female: true, loadout: "sword_shield" }));
    expect(names).toContain("C_Hair");
    expect([...names].some(n => n.startsWith("HeroF_"))).toBe(false);
  });

  it("pitää vanhan hahmon kokonaisena, jos pää tai asu ei lataudu", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const file of ["hero_f_face.glb", "hero_f_dress.glb"]) {
      broken.file = file;
      vi.resetModules();
      const fresh = await import("./fighter");
      const f = new fresh.Fighter(look);
      fighters.push(f);
      await vi.waitFor(() => expect(f.root.getObjectByName("projectile-chest")).toBeTruthy());
      const names = shown(f);
      for (const n of ["C_Hair", "C_Wool", "C_Skin"]) expect(names).toContain(n);
      expect([...names].some(n => n.startsWith("HeroF_"))).toBe(false);
    }
  });
});

describe("miekan ote", () => {
  it("näyttää muotoillun nyrkin vain pilotin paljaassa miekkakädessä", async () => {
    const look = { character: "hero", heroBody2: true, loadout: "sword" } as const;
    const fighter = await readyLook(look);
    const skin = fighter.root.getObjectByName("char_hero_base")!.children.find(o =>
      o instanceof Mesh && o.name !== "hero_grip" && o.material.name === "C_Skin")!;
    const fist = fighter.root.getObjectByName("hero_grip")!;
    const check = (closed: boolean) => {
      expect(fist.visible).toBe(closed);
      expect(skin.visible).toBe(!closed);
    };
    check(true);
    fighter.setEquipmentCarry(false, false, false);
    check(false);
    fighter.setEquipmentCarry(true, false, false);
    check(true);
    fighter.setBowMode(true);
    check(false);
    fighter.setBowMode(false);
    check(true);
    for (const extra of [{ unarmed: true }, { loadout: "spear" }, { heroBody2: false }] as const) {
      const other = await readyLook({ ...look, ...extra });
      expect(other.root.getObjectByName("hero_grip")).toBeUndefined();
    }
  });

  it("vie kahvan keihään kanssa samaan nyrkin kanavaan ja pitää särmän eteenpäin valmiudessa", async () => {
    for (const body of [
      { character: "hero", heroGear2: true }, { character: "hero", female: true },
      { character: "pohja" }, { character: "pohja", build: "hoikka" }, { character: "pohja", build: "tanakka" },
    ] as const) {
      const sword = await readyLook({ ...body, loadout: "sword" });
      const spear = await readyLook({ ...body, loadout: "spear" });
      const holder = sword.bladeTip.parent!, channel = spear.bladeTip.parent!;
      expect(holder.parent?.name).toBe("hand_R");
      for (const pose of [POSES.guard, POSES.strike, POSES.slashWindup, POSES.slashStrike, POSES.blockThrust]) {
        sword.animate(pose, 100, 0.3, 0);
        const axis = new Vector3(0, 0, 1);
        expect(holder.position.distanceTo(channel.position)).toBeLessThan(1e-5);
        expect(axis.clone().applyQuaternion(holder.quaternion).dot(axis.applyQuaternion(channel.quaternion))).toBeGreaterThan(0.999);
        if (pose === POSES.guard) {
          const edge = new Vector3(1, 0, 0).applyQuaternion(holder.getWorldQuaternion(new Quaternion()));
          expect(edge.z).toBeGreaterThan(0.4);
          expect(edge.y).toBeLessThan(-0.6);
        }
      }
    }
  });
});

describe("kilpitorjunta", () => {
  const hero = { character: "hero", loadout: "sword_shield", heroShield2: true, heroGear2: true, heroBody2: true, heroFace2: true } as const;
  const HANDLE = new Vector3(0, 0, -0.03);

  it("pitää kahvan nyrkin otekanavassa valmiudessa, nostossa, laskussa ja kävellessä", async () => {
    for (const body of [
      hero, { character: "hero", female: true, loadout: "sword_shield" }, { character: "pohja", loadout: "sword_shield" },
      { character: "pohja", build: "hoikka", loadout: "sword_shield" }, { character: "pohja", build: "tanakka", loadout: "sword_shield", axe: "parta" },
    ] as const) {
      const fighter = await readyLook(body);
      const shield = fighter.root.getObjectByName(`shield_${body.character}`)!;
      const hand = fighter.root.getObjectByName("hand_L")!;
      const at = () => {
        fighter.root.updateMatrixWorld(true);
        return {
          grip: hand.worldToLocal(shield.localToWorld(HANDLE.clone())),
          bar: new Vector3(1, 0, 0).transformDirection(shield.matrixWorld).applyQuaternion(hand.getWorldQuaternion(new Quaternion()).invert()),
        };
      };
      for (let i = 0; i < 60; i++) fighter.animate(POSES.guard, 8, 1 / 60, 0);
      const first = at();
      expect(first.grip.length()).toBeLessThan(0.12);
      for (const [pose, rate, frames, speed] of [
        [POSES.block, 22, 30, 0], [POSES.guard, 8, 40, 0], [POSES.block, 22, 3, 0], [POSES.guard, 8, 20, 0],
        [POSES.blockSide, 22, 30, 1.2], [POSES.bashWindup, 20, 10, 0], [POSES.bashStrike, 30, 10, 0], [POSES.guard, 5, 40, 0],
      ] as const) {
        for (let i = 0; i < frames; i++) {
          if (speed) fighter.root.position.z += speed / 60;
          fighter.animate(pose, rate, 1 / 60, speed);
          const now = at();
          expect(now.grip.distanceTo(first.grip)).toBeLessThan(0.001);
          expect(now.bar.angleTo(first.bar)).toBeLessThan(0.2);
        }
      }
    }
  });

  it("nostaa kilven entisessä tahdissa ja pitää jalkaterät paikoillaan tuennassa", async () => {
    const fighter = await readyLook(hero);
    const shield = fighter.root.getObjectByName("shield_hero")!;
    const height = () => { fighter.root.updateMatrixWorld(true); return shield.getWorldPosition(new Vector3()).y; };
    for (let i = 0; i < 90; i++) fighter.animate(POSES.guard, 8, 1 / 60, 0);
    const low = height(), feet = fighter.feetDebug()!;
    const slide = () => {
      const now = fighter.feetDebug()!;
      return Math.max(...(["L", "R"] as const).map(s => Math.hypot(now[s][0] - feet[s][0], now[s][2] - feet[s][2])));
    };
    // Vanhassa liikkeessä kilpi oli viidennessä ruudussa 76 %:ssa nousustaan (mitattu 2026-12-23).
    const heights: number[] = [];
    let slip = 0;
    for (let i = 0; i < 60; i++) {
      fighter.animate(POSES.block, blockPoseRate("sword_shield"), 1 / 60, 0);
      heights.push(height());
      slip = Math.max(slip, slide());
    }
    expect((heights[4] - low) / (heights[59] - low)).toBeGreaterThan(0.76);
    const braced = fighter.feetDebug()!;
    expect(feet.hips[1] - braced.hips[1]).toBeGreaterThan(0.05);
    // Lasku lähtee pehmeästi, mutta kilpi on alhaalla alle puolessa sekunnissa.
    fighter.animate(POSES.guard, 8, 1 / 60, 0);
    expect(heights[59] - height()).toBeLessThan(0.02);
    for (let i = 0; i < 29; i++) { fighter.animate(POSES.guard, 8, 1 / 60, 0); slip = Math.max(slip, slide()); }
    expect(height() - low).toBeLessThan(0.05);
    expect(slip).toBeLessThan(0.015);
  });

  it("palauttaa vapaan vasemman käden, kun kilpi hajoaa", async () => {
    const fighter = await readyLook(hero);
    const sword = fighter.root.getObjectByName("hero_grip")!, both = fighter.root.getObjectByName("hero_grip_shield")!;
    expect([sword.visible, both.visible]).toEqual([false, true]);
    fighter.hideShield();
    expect([sword.visible, both.visible]).toEqual([true, false]);
    fighter.restoreShield();
    expect([sword.visible, both.visible]).toEqual([false, true]);
    fighter.setEquipmentCarry(false, false, false);
    expect([sword.visible, both.visible]).toEqual([false, false]);
  });
});

describe("Hero 2.0 -vaatetus", () => {
  it("pitää helman selkäkilven takana levossa ja askeleessa", async () => {
    const fighter = await readyLook({ character: "hero", loadout: "sword_shield", heroBody2: true, heroGear2: true, heroShield2: true });
    const shield = fighter.root.getObjectByName("shield_hero")!;
    const wool = fighter.root.getObjectByName("char_hero_base")!.children.find(o =>
      o instanceof Mesh && o.material.name === "Hero_wool") as SkinnedMesh;
    fighter.setEquipmentCarry(false, false, false);
    const point = new Vector3();
    const rest = wool.geometry.getAttribute("position");
    let peak = -Infinity;
    for (let frame = 0; frame < 36; frame++) {
      fighter.animate(POSES.guard, 50, 1 / 30, frame < 10 ? 0 : 2.5);
      fighter.root.updateMatrixWorld(true);
      const local = shield.matrixWorld.clone().invert().multiply(wool.matrixWorld);
      for (let i = 0; i < rest.count; i++) {
        if (rest.getY(i) > 0.99 || rest.getZ(i) > 0) continue;
        wool.getVertexPosition(i, point).applyMatrix4(local);
        if (point.x ** 2 + point.y ** 2 < 0.38 ** 2) peak = Math.max(peak, point.z);
      }
    }
    // Kilven lankkujen sisäpinta on z=0. Negatiivinen arvo jää selän puolelle.
    expect(peak).toBeGreaterThan(-0.1);
    expect(peak).toBeLessThan(0);
  });


  it.each([false, true])("erottaa hienon rengaspaidan tavallisesta (nainen: %s)", async (female) => {
    const look = { character: "hero", female, loadout: "sword_shield", heroBody2: true, heroFace2: true, heroGear2: true, ringMail: true } as const;
    const prefix = female ? "hero_f" : "hero";
    const mat = (f: Fighter, name: string) => {
      let found: MeshStandardMaterial | undefined;
      f.root.traverse((o) => { if (o instanceof Mesh && o.material.name === name) found = o.material; });
      return found;
    };
    const plain = await readyLook(look), fine = await readyLook({ ...look, fineMail: true });
    expect(mat(plain, "C_Mail")).toBeUndefined();
    expect(mat(plain, "Hero_mail_leather")).toBeUndefined();
    expect(mat(fine, "Hero_mail_leather")).toBeDefined();
    expect(mat(plain, "Hero_mail_edge")!.color.getHex()).toBe(mat(plain, "Hero_mail")!.color.getHex());
    expect(mat(fine, "Hero_mail_edge")!.color.getHex()).not.toBe(mat(fine, "Hero_mail")!.color.getHex());
    for (const [f, name] of [[plain, `${prefix}_mail_strap`], [fine, `${prefix}_mail_strap_fine`]] as const) {
      const strap = f.root.getObjectByName(name)!;
      f.setEquipmentCarry(true, true, true);
      expect(strap.visible).toBe(false);
      f.setEquipmentCarry(false, false, false);
      expect(strap.visible).toBe(true);
    }
  });

  it.each([["hero_mail.glb", false], ["hero_f_mail.glb", true]] as const)("pitää vanhan paidan, jos %s ei lataudu", async (file, female) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    broken.file = file;
    vi.resetModules();
    const fresh = await import("./fighter");
    const f = new fresh.Fighter({ character: "hero", female, loadout: "sword", heroBody2: true, heroFace2: true, ringMail: true, fineMail: true });
    fighters.push(f);
    await vi.waitFor(() => expect(f.root.getObjectByName("projectile-chest")).toBeTruthy());
    const names = new Set<string>();
    f.root.traverseVisible((o) => { if (o instanceof Mesh) names.add((o.material as Material).name); });
    expect(names).toContain("C_Mail");
    expect([...names].some((n) => n.startsWith("Hero_mail") || n === "Hero_wool" || n === "HeroF_wool")).toBe(false);
    broken.file = "";
  });

  it("jakaa sankarin luut ja säilyttää alkuperäiset alusvaatteet panssarin alla", async () => {
    const look = { character: "hero", loadout: "sword_shield", heroGear2: true, heroBody2: true } as const;
    for (const options of [{}, { greaves: true }, { ringMail: true }, { heroBody2: false }]) {
      const current = { ...look, ...options };
      const fighter = await readyLook(current);
      const base = fighter.root.getObjectByName("char_hero_base")!;
      const surface = (name: string) => base.children.find(o => o instanceof Mesh && o.material.name === name);
      const tunic = current.heroBody2;
      const wraps = current.heroBody2 && !options.greaves;
      expect(surface("C_Linen")?.visible).toBe(!tunic);
      expect(surface("C_Trim_diamond")?.visible).toBe(!tunic);
      expect(surface("C_Jersey")?.visible).toBe(!wraps);
      const strap = fighter.root.getObjectByName("ringMail" in options ? "hero_mail_strap" : tunic ? "hero_strap" : "char_hero_hihna")!;
      expect(strap.visible).toBe(false);
      fighter.setEquipmentCarry(false, false, false);
      expect(strap.visible).toBe(true);
      expect(!!surface("Hero_trim")).toBe(tunic);
      expect(!!surface("Hero_wool")).toBe(tunic);
      expect(!!surface("Hero_flax")).toBe(wraps);
      for (const name of ["Hero_wool", "Hero_trim", "Hero_flax"]) {
        const part = surface(name);
        if (!part) continue;
        expect(part).toBeInstanceOf(SkinnedMesh);
        for (const bone of (part as SkinnedMesh).skeleton.bones) {
          expect(bone).toBe(fighter.root.getObjectByName(bone.name));
        }
      }
    }
  });
});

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

  it("laskee vasemman käden alas, kun keihäs ei ole kädessä, ja vie sen varrelle esiin otettaessa", async () => {
    const step = (fighter: Fighter) => {
      for (let i = 0; i < 120; i++) fighter.animate(POSES.guard, 12, 1 / 60, 0);
      fighter.root.updateMatrixWorld(true);
      return fighter.root.getObjectByName("hand_L")!.getWorldPosition(new Vector3());
    };
    const sword = await readyLook({ character: "hero", loadout: "sword" });
    sword.setEquipmentCarry(false, false, false);
    const spear = await readyLook({ character: "hero", loadout: "spear" });
    spear.setEquipmentCarry(false, false, false);
    expect(step(spear).distanceTo(step(sword))).toBeLessThan(0.1);

    spear.setEquipmentCarry(true, true, false);
    step(spear);
    expect(spear.spearGripDebug()!.gripL).toBeLessThan(0.05);

    spear.setEquipmentCarry(false, false, false);
    expect(step(spear).distanceTo(step(sword))).toBeLessThan(0.1);
  });

  it("säätää sankarin ja vihollisen vahingon erikseen ja käyttää jännitystä", () => {
    applyTuning({ arrowCombat: { damageToHero: 12, damageToEnemies: 36 } });
    expect(arrowDamage(true, 1)).toBe(12);
    expect(arrowDamage(false, 1)).toBe(36);
    expect(arrowDamage(false, 0)).toBeCloseTo(36 * ARROW_COMBAT.minimumDrawScale);
  });
});

describe("Pohjan soturien vaatteet", () => {
  const visible = (fighter: Fighter) => {
    const out: Mesh[] = [];
    fighter.root.traverseVisible((o) => { if ((o as Mesh).isMesh) out.push(o as Mesh); });
    return out;
  };
  const names = (fighter: Fighter) => new Set(visible(fighter).map((m) => (m.material as { name: string }).name));
  const old = /^C_(Mail|Wool|Jersey|Trim)/;

  for (const build of [undefined, "tanakka", "hoikka"] as const) {
    it(`${build ?? "alkuperäinen"}: rengaspaita, nuttu, housut ja vyö korvaavat vanhan asun`, async () => {
      const mailed = await readyLook({ character: "pohja", build, tunic: "vaalea", loadout: "sword", ringMail: true });
      const worn = names(mailed);
      for (const name of ["Pohja_mail", "Pohja_wool", "Pohja_trim", "Pohja_trousers", "Pohja_wraps", "Pohja_leather"]) expect(worn).toContain(name);
      expect([...worn].filter((name) => old.test(name))).toEqual([]);
      // Kengät jäävät, kun vanha vyö poistetaan samasta materiaalista.
      const boots = visible(mailed).find((m) => (m.material as { name: string }).name === "C_Leather" && (m as SkinnedMesh).isSkinnedMesh)!;
      const pos = boots.geometry.getAttribute("position"), index = boots.geometry.index!;
      let lowest = Infinity;
      for (let i = 0; i < index.count; i++) lowest = Math.min(lowest, pos.getY(index.getX(i)));
      expect(lowest).toBeLessThan(0.05);
      if (!build) return;
      const plain = names(await readyLook({ character: "pohja", build, tunic: "tumma", loadout: "sword" }));
      expect(plain).not.toContain("Pohja_mail");
      expect(plain).toContain("Pohja_wool");
    });
  }

  it("jättää vanhan asun kokonaan, jos vaatetiedosto ei lataudu", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    broken.file = "pohja_dress.glb";
    vi.resetModules();
    const fresh = await import("./fighter");
    const fighter = new fresh.Fighter({ character: "pohja", loadout: "sword", ringMail: true });
    fighters.push(fighter);
    await vi.waitFor(() => expect(fighter.root.getObjectByName("projectile-chest")).toBeTruthy());
    const worn = names(fighter);
    expect(worn).toContain("C_Mail");
    expect([...worn].some((name) => name.startsWith("Pohja_"))).toBe(false);
  });
});
