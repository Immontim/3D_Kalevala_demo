// Yhteinen GLB-välimuisti: sama tiedosto haetaan ja puretaan kohtauksessa vain kerran.
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import * as THREE from "three";

const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();
const copies = new Map<string, Promise<GLTF>>();
let started = 0, settled = 0;

/** Ladattu GLB jaettuna: geometria, tekstuurit ja materiaalit ovat yhteisiä kaikille käyttäjille. */
export function loadGltf(url: string): Promise<GLTF> {
  const cached = cache.get(url);
  if (cached) return cached;
  started++;
  // Jaa keskeneräinen lataus, mutta älä lukitse epäonnistumista koko kohtaukseksi.
  const pending = loader.loadAsync(url).catch((error) => {
    cache.delete(url);
    throw error;
  }).finally(() => { settled++; });
  cache.set(url, pending);
  return pending;
}

/**
 * Sama tiedosto omilla materiaaleilla. Maisema ja kyläläiset säätävät materiaaleja eri tavalla kuin taistelijat,
 * joten materiaalit eivät saa olla yhteisiä. Geometria ja tekstuurit jaetaan silti.
 */
export function loadGltfCopy(url: string): Promise<GLTF> {
  const cached = copies.get(url);
  if (cached) return cached;
  const pending = loadGltf(url).then((gltf) => {
    const scene = SkeletonUtils.clone(gltf.scene) as THREE.Group;
    const own = new Map<THREE.Material, THREE.Material>();
    const copy = (m: THREE.Material) => {
      let c = own.get(m);
      if (!c) own.set(m, (c = m.clone()));
      return c;
    };
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
    });
    return { ...gltf, scene, scenes: [scene] };
  }).catch((error) => {
    copies.delete(url);
    throw error;
  });
  copies.set(url, pending);
  return pending;
}

/** Aloitettujen ja valmistuneiden (myös epäonnistuneiden) latausten määrä. */
export function modelLoads() { return { started, settled }; }
