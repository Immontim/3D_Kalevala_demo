// Vaatteiden liittäminen valmiisiin hahmoihin: skinnattu osa vartalon omaan luurankoon ja vanhan pinnan kappaleiden poisto.
// Käyttäjät: taistelijat (`fighter.ts`) ja kyläläiset (`folkDress.ts`).
import * as THREE from "three";

const IDENTITY = new THREE.Matrix4();

/** `<luu>_half_L/R`: vaatteen apuluu, jota vartalossa ei ole. */
const HALF = /^(.+)_half_([LR])$/;

/**
 * Apuluu, joka kääntyy puolet esikuvansa liikkeestä lepoasennosta. Pään yli nouseva käsivarsi kiertyy olkanivelessä
 * noin 150°, jolloin kahden luun väliin sekoitettu kangas kuroutuu umpeen; puolikas jakaa taitteen kahteen loivempaan.
 * Asento lasketaan matriisien päivityksessä, joten hahmon omaa animaatiota ei tarvitse muuttaa.
 */
class HalfBone extends THREE.Bone {
  constructor(private source: THREE.Bone, private rest: THREE.Quaternion) {
    super();
    this.name = `${source.name}_half`;
    this.position.copy(source.position);
    this.scale.copy(source.scale);
    source.parent!.add(this);
  }

  private follow() {
    this.position.copy(this.source.position);
    this.quaternion.slerpQuaternions(this.rest, this.source.quaternion, 0.5);
    this.updateMatrix();
  }

  override updateMatrixWorld(force?: boolean) {
    this.follow();
    super.updateMatrixWorld(force);
  }

  override updateWorldMatrix(parents: boolean, children: boolean, force?: boolean): boolean {
    this.follow();
    return super.updateWorldMatrix(parents, children, force);
  }
}

const halves = new WeakMap<THREE.Bone, HalfBone>();
function halfBone(source: THREE.Bone, skeleton: THREE.Skeleton): HalfBone | null {
  const made = halves.get(source);
  if (made) return made;
  const parent = skeleton.bones.indexOf(source.parent as THREE.Bone);
  if (parent < 0) return null;
  // Lepoasento sitomismatriiseista: vartalo voi olla jo jossain asennossa, kun vaate liitetään.
  const local = skeleton.boneInverses[parent].clone().multiply(skeleton.boneInverses[skeleton.bones.indexOf(source)].clone().invert());
  const rest = new THREE.Quaternion();
  local.decompose(new THREE.Vector3(), rest, new THREE.Vector3());
  const half = new HalfBone(source, rest);
  halves.set(source, half);
  return half;
}

/**
 * Liittää erillisestä tiedostosta tulevan skinnatun varusteen (hansikkaat, kengät) taistelijan vartaloon. Kappale
 * sidotaan vartalon omaan luurankoon luiden nimien mukaan ja vartalon omilla käänteisillä sitomismatriiseilla, joten se
 * seuraa vartaloa kuten sen oma pinta. Palauttaa false, jos kappaletta ei voitu liittää.
 * scale: aikuisen kappale pienemmälle vartalolle (lapsi), kun luuranko on sama pienennettynä.
 */
export function attachPart(clone: THREE.Object3D, source: THREE.Object3D, partName: string | string[], bodyName: string,
  material: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial = (m) => m, scale = 1): boolean {
  const templates = [partName].flat().map(name => source.getObjectByName(name));
  let body: THREE.SkinnedMesh | null = null;
  clone.getObjectByName(bodyName)?.traverse((o) => {
    if (!body && (o as THREE.SkinnedMesh).isSkinnedMesh) body = o as THREE.SkinnedMesh;
  });
  const bodyMesh = body as THREE.SkinnedMesh | null;
  if (!bodyMesh?.parent) {
    console.warn(`Varustetta ${partName} ei voitu liittää vartaloon ${bodyName}`);
    return false;
  }
  const skeleton = bodyMesh.skeleton;
  // Varustetiedostossa on useita luurankoja, joten GLTFLoader yksilöi luiden nimet; alkuperäinen nimi on userData.name:ssa.
  const boneName = (b: THREE.Object3D) => (b.userData.name as string | undefined) ?? b.name;
  const index = new Map(skeleton.bones.map((b, i) => [boneName(b), i]));
  const toBody = new THREE.Matrix4();
  // Kiinnitä moniosainen varuste vasta kun kaikki osat sopivat samaan luurankoon.
  const parts: THREE.SkinnedMesh[] = [];
  for (const template of templates) {
    const before = parts.length;
    template?.traverse(o => { if (o instanceof THREE.SkinnedMesh) parts.push(o); });
    if (parts.length === before) {
      console.warn(`Varusteesta ${partName} puuttuu osa`);
      return false;
    }
  }
  const original = (b: THREE.Object3D) => boneName(b).replace(HALF, "$1_$2");
  const missing = parts.flatMap(part => part.skeleton.bones).find(b => !index.has(original(b)));
  if (missing) {
    console.warn(`Varusteen ${partName} luu ${boneName(missing)} puuttuu vartalosta ${bodyName}`);
    return false;
  }
  for (const src of parts) {
    const bones: THREE.Bone[] = [];
    const inverses: THREE.Matrix4[] = [];
    for (const b of src.skeleton.bones) {
      const i = index.get(original(b))!;
      bones.push((HALF.test(boneName(b)) && halfBone(skeleton.bones[i], skeleton)) || skeleton.bones[i]);
      inverses.push(skeleton.boneInverses[i].clone());
    }
    // Molemmat tiedostot on viety samassa mallikoordinaatistossa; jos sitomismatriisit eroavat, siirretään verkko.
    toBody.copy(bodyMesh.bindMatrixInverse).multiply(src.bindMatrix);
    if (scale !== 1) toBody.scale(new THREE.Vector3(scale, scale, scale));
    const geometry = toBody.equals(IDENTITY) ? src.geometry : src.geometry.clone().applyMatrix4(toBody);
    const mesh = new THREE.SkinnedMesh(geometry, material(src.material as THREE.MeshStandardMaterial));
    mesh.name = src.name;
    mesh.position.copy(bodyMesh.position);
    mesh.quaternion.copy(bodyMesh.quaternion);
    mesh.scale.copy(bodyMesh.scale);
    bodyMesh.parent!.add(mesh);
    mesh.bind(new THREE.Skeleton(bones, inverses), bodyMesh.bindMatrix);
  }
  return true;
}

const trimmed = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** Pinta ilman niitä irrallisia kappaleita, joiden rajauslaatikon `drop` hyväksyy. Tulos muistetaan pinnan mukaan. */
export function withoutPieces(src: THREE.BufferGeometry, drop: (box: THREE.Box3) => boolean): THREE.BufferGeometry {
  const cached = trimmed.get(src);
  if (cached) return cached;
  const pos = src.getAttribute("position"), index = src.index;
  if (!index) return src;
  // Särmällä jaetut verteksit ovat eri indeksejä samassa paikassa.
  const ids = new Map<string, number>(), at: number[] = [], up: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 1e4)).join();
    if (!ids.has(key)) { ids.set(key, up.length); up.push(up.length); }
    at.push(ids.get(key)!);
  }
  const top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < index.count; i += 3) {
    const a = top(at[index.getX(i)]);
    up[top(at[index.getX(i + 1)])] = a;
    up[top(at[index.getX(i + 2)])] = a;
  }
  const box = new Map<number, THREE.Box3>(), p = new THREE.Vector3();
  for (let i = 0; i < index.count; i++) {
    const v = index.getX(i), k = top(at[v]);
    if (!box.has(k)) box.set(k, new THREE.Box3());
    box.get(k)!.expandByPoint(p.fromBufferAttribute(pos, v));
  }
  const gone = new Set([...box].filter(([, b]) => drop(b)).map(([k]) => k));
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    if (!gone.has(top(at[index.getX(i)]))) kept.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) geometry.setAttribute(name, attr);
  geometry.setIndex(kept);
  trimmed.set(src, geometry);
  return geometry;
}
