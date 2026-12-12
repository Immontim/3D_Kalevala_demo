// Erämaan taustalinnut 3D:ssä: istumapaikat oikeista puista, Blender-mallit ja siiveniskut
// varjostimessa. Logiikka on puhtaassa moduulissa `fauna/birds.ts`; tämä vain piirtää.
// Piirtokutsuja on yksi lajia kohti (kolme instanssinippua), linnut eivät heitä varjoa, ja
// kaukaiset linnut jätetään pois nipusta.
import * as THREE from "three";
import { birdMaterial } from "./birdModels";
import type { ForestProto, TreeSpot } from "../forest";
import { BIRD_SPECIES, Flock, PERCH_KIND, PerchSet, makeRng, type BirdEnv, type SpeciesId } from "../fauna/birds";

/** Tätä kauempana kamerasta olevaa lintua ei piirretä (m). Pikkulintu on jo silloin alle pikselin. */
const DRAW_R = 60;
/** Istumapaikat vain puille tämän alueen sisällä (kuljettava alue ±97 m + linnun lentomatka). */
const PERCH_EXTENT = 125;
const RAVEN_MIN_TREE_HEIGHT = 8;
const RAVEN_TRUNK_CLEARANCE = 0.26;

// ---------- Istumapaikat puumalleista ----------

type Local = { x: number; y: number; z: number; top: boolean };

/** Metsä-GLB:stä mitattu rungon korkeus ja latvuksen kuoren +X-sivu puun paikalliskoordinaateissa. */
const RAVEN_CROWN_PERCH: Readonly<Partial<Record<string, { height: number; bark: readonly [number, number, number] }>>> = {
  birch_a: { height: 12.582, bark: [-0.114, 10.584, 0.201] },
  birch_b: { height: 9.568, bark: [-0.182, 8.57, -0.615] },
  pine_a: { height: 18.583, bark: [-0.197, 15.59, -0.053] },
  pine_b: { height: 14.563, bark: [0.407, 12.564, 0.676] },
  pine_c: { height: 20.54, bark: [1.163, 17.549, 0.488] },
  spruce_a: { height: 15.597, bark: [0.254, 12.596, -0.169] },
  spruce_b: { height: 10.596, bark: [-0.154, 8.599, -0.068] },
};

/**
 * Lajin istumapaikat puun omassa koordinaatistossa: latva (korkein runkoverteksi) ja oksat.
 * Männyn ja koivun oksat ovat kuorimateriaalin verteksejä kauempana rungosta, joten lintu istuu
 * mallin oikean oksan päällä. Kuusen oksat ovat pelkkiä lehvästökortteja: kuusessa lintu istuu
 * rungon vieressä tiheän latvuksen sisällä (oksan tyvellä), ei kortin reunalla ilmassa.
 */
function perchTemplate(parts: ForestProto): Local[] {
  const bark = parts.filter((p) => !/Foliage/.test(p.material.name));
  const pts: THREE.Vector3[] = [];
  for (const p of bark) {
    const pos = p.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) pts.push(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
  }
  if (!pts.length) return [];
  let top = pts[0];
  for (const v of pts) if (v.y > top.y) top = v;
  const h = top.y;
  const out: Local[] = [{ x: top.x, y: top.y + 0.02, z: top.z, top: true }];
  const radial = (v: THREE.Vector3) => Math.hypot(v.x, v.z);
  const branches = pts.filter((v) => v.y > 0.4 * h && v.y < 0.92 * h && radial(v) > 0.45);
  if (branches.length > 20) {
    // Kuusi lohkoa × kaksi korkeuskaistaa; lohkosta oksan keskivaiheen verteksi (ei ohut kärki).
    for (let band = 0; band < 2; band++) {
      for (let s = 0; s < 6; s++) {
        const bin = branches.filter((v) => {
          const a = (Math.atan2(v.z, v.x) + Math.PI) / (Math.PI * 2);
          const yb = (v.y / h - 0.4) / 0.52;
          return Math.floor(a * 6) % 6 === s && (yb < 0.5 ? 0 : 1) === band;
        });
        if (bin.length < 3) continue;
        bin.sort((a, b) => radial(a) - radial(b));
        const v = bin[Math.floor(bin.length * 0.65)];
        out.push({ x: v.x, y: v.y + 0.02, z: v.z, top: false });
      }
    }
  } else {
    // Kuusi: rungon säde korkeudella y kuoriverteksien perusteella, istumapaikka 0,3 m rungon ulkopuolella.
    for (let k = 0; k < 5; k++) {
      const y = h * (0.45 + 0.09 * k);
      const near = pts.filter((v) => Math.abs(v.y - y) < 0.8);
      const trunkR = near.reduce((m, v) => Math.max(m, radial(v)), 0.05);
      const a = k * 2.4 + 0.7;
      const r = trunkR + 0.3;
      out.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, top: false });
    }
  }
  return out;
}

function buildPerches(trees: readonly TreeSpot[], proto: (name: string) => ForestProto | undefined): PerchSet {
  const templates = new Map<string, Local[]>();
  const data: number[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (const t of trees) {
    if (Math.abs(t.x) > PERCH_EXTENT || Math.abs(t.z) > PERCH_EXTENT) continue;
    let tpl = templates.get(t.type);
    if (!tpl) templates.set(t.type, (tpl = perchTemplate(proto(t.type) ?? [])));
    // Sama muunnos kuin Forest-luokan instanssimatriisissa.
    m.compose(p.set(t.x, t.y, t.z), q.setFromEuler(e.set(t.tiltX, t.yaw, t.tiltZ)), s.setScalar(t.scale));
    for (const l of tpl) {
      v.set(l.x, l.y, l.z).applyMatrix4(m);
      data.push(v.x, v.y, v.z, l.top ? PERCH_KIND.top : PERCH_KIND.branch);
    }
    const crown = RAVEN_CROWN_PERCH[t.type];
    // Matriisin Y-akseli sisältää puun skaalan ja kallistuksen.
    if (crown && tpl.length && crown.height * m.elements[5] >= RAVEN_MIN_TREE_HEIGHT) {
      const [x, y, z] = crown.bark;
      v.set(x + RAVEN_TRUNK_CLEARANCE / t.scale, y, z).applyMatrix4(m);
      data.push(v.x, v.y, v.z, PERCH_KIND.ravenCrown);
    }
  }
  return new PerchSet(new Float32Array(data));
}

// Yksikkölinnun pituus assetissa (nokka +z, jalat maassa).
const UNIT_LEN = 1.04;

// ---------- Kytkentä ----------

export interface BirdsView {
  update(dt: number, camera: THREE.Camera, focus: THREE.Vector3): void;
  stats(): object;
  songbirdDistance(point: { x: number; y: number; z: number }): number;
  /** Savutestiin: linnut näkyviin tai piiloon (piirtoajan vertailu). */
  show(on: boolean): void;
}

export function createBirds(
  scene: THREE.Scene,
  trees: readonly TreeSpot[],
  proto: (name: string) => ForestProto | undefined,
  env: BirdEnv,
  start: { x: number; z: number },
  geometries: Record<SpeciesId, THREE.BufferGeometry>,
): BirdsView {
  const perches = buildPerches(trees, proto);
  const flock = new Flock(perches, env, makeRng(1849));
  flock.spawn(start.x, start.z);
  const material = birdMaterial();
  const kinds = (Object.keys(BIRD_SPECIES) as SpeciesId[]).map((id) => {
    const geo = geometries[id];
    const n = BIRD_SPECIES[id].count;
    const anim = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    anim.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aAnim", anim);
    const mesh = new THREE.InstancedMesh(geo, material, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.name = `birds:${id}`;
    mesh.count = 0;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { id, mesh, anim, scale: BIRD_SPECIES[id].length / UNIT_LEN };
  });
  const obj = new THREE.Object3D();
  obj.rotation.order = "YXZ";
  let drawn = 0;
  return {
    update(dt, camera, focus) {
      flock.step(dt, focus.x, focus.z);
      const cam = camera.position;
      drawn = 0;
      for (const k of kinds) {
        let n = 0;
        for (const b of flock.birds) {
          if (b.species !== k.id) continue;
          if (Math.hypot(b.x - cam.x, b.y - cam.y, b.z - cam.z) > DRAW_R) continue;
          obj.position.set(b.x, b.y, b.z);
          obj.rotation.set(-b.pitch, b.yaw, 0);
          obj.scale.setScalar(k.scale);
          obj.updateMatrix();
          k.mesh.setMatrixAt(n, obj.matrix);
          k.anim.setXYZ(n, b.wing, b.fold, b.headDip);
          n++;
        }
        k.mesh.count = n;
        drawn += n;
        k.mesh.instanceMatrix.needsUpdate = true;
        k.anim.needsUpdate = true;
      }
    },
    songbirdDistance(point) {
      let nearest = Infinity;
      for (const b of flock.birds) {
        if (b.species === "korppi") continue;
        nearest = Math.min(nearest, Math.hypot(b.x - point.x, b.y - point.y - 1.6, b.z - point.z));
      }
      return nearest;
    },
    show(on) { for (const k of kinds) k.mesh.visible = on; },
    stats: () => ({
      ...flock.stats(),
      drawn,
      list: flock.birds.map((b) => ({
        species: b.species, state: b.state, x: +b.x.toFixed(1), y: +b.y.toFixed(1), z: +b.z.toFixed(1),
        perchKind: b.perch < 0 ? null : perches.isRavenCrown(b.perch) ? "ravenCrown" : perches.isTop(b.perch) ? "top" : "branch",
        perchHeight: b.perch < 0 ? null : +(perches.y(b.perch) - env.ground(perches.x(b.perch), perches.z(b.perch))).toFixed(1),
      })),
    }),
  };
}
