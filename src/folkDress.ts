// Kylän väen uudet vaatteet (folk_dress.py): `assets/kyla_dress.json` ja `kyla_dress_f.json` kertovat hahmoittain uudet osat ja vanhat pinnat,
// jotka ne korvaavat. Jos jokin puuttuu, hahmo pitää vanhan asunsa kokonaan.
import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import menUrl from "../assets/kyla_dress_m.glb?url";
import womenUrl from "../assets/kyla_dress_f.glb?url";
import shoesUrl from "../assets/shoes.glb?url";
import men from "../assets/kyla_dress.json";
import women from "../assets/kyla_dress_f.json";
import { attachPart, withoutPieces } from "./dressParts";

interface DressEntry {
  parts: string[];
  /** Vanhat materiaalit, joiden pinnat piilotetaan kokonaan. */
  hide: string[];
  /** Vanhat irralliset kappaleet: materiaali ja rajauslaatikon keskipiste (m, glTF). */
  drop: [string, number, number, number][];
  /** Kengät shoes.glb:stä; luku = vartalon koko aikuiseen verrattuna. */
  shoes: boolean | number;
}
const DRESSES = { ...men, ...women } as unknown as Record<string, DressEntry>;

const isFemale = (character: string) => character in women;

export interface FolkDress { female: boolean; entry: DressEntry; clothes: THREE.Object3D; shoes: THREE.Object3D | null; }

/** Lataa hahmon vaatteet, tai null jos niitä ei ole tai lataus epäonnistui kahdesti. */
export async function loadFolkDress(character: string, load: (url: string) => Promise<GLTF>): Promise<FolkDress | null> {
  const entry = DRESSES[character];
  if (!entry) return null;
  const twice = (url: string) => load(url).catch(() => load(url));
  try {
    const [clothes, shoes] = await Promise.all([twice(isFemale(character) ? womenUrl : menUrl), entry.shoes ? twice(shoesUrl) : null]);
    return { female: isFemale(character), entry, clothes: clothes.scene, shoes: shoes?.scene ?? null };
  } catch (error) {
    console.warn(`Hahmon ${character} uudet vaatteet eivät latautuneet, käytetään vanhoja.`, error);
    return null;
  }
}

/** Vaihtaa hahmon vanhat vaatteet uusiin; false = vanha asu jäi. */
export function dressFolk(clone: THREE.Object3D, dress: FolkDress, bodyName: string): boolean {
  const { entry, clothes, shoes, female } = dress;
  const body = clone.getObjectByName(bodyName);
  const shoeName = female ? "kengat_f" : "kengat_hero";
  if (!body || (entry.shoes && !shoes?.getObjectByName(shoeName))) return false;
  const old: THREE.Mesh[] = [];
  body.traverse((o) => { if (o instanceof THREE.Mesh) old.push(o); });
  if (!attachPart(clone, clothes, entry.parts, bodyName)) return false;
  if (entry.shoes) attachPart(clone, shoes!, shoeName, bodyName, undefined, typeof entry.shoes === "number" ? entry.shoes : 1);
  const center = new THREE.Vector3();
  for (const mesh of old) {
    const name = (mesh.material as THREE.Material).name;
    if (entry.hide.includes(name)) { mesh.removeFromParent(); continue; }
    const drop = entry.drop.filter((d) => d[0] === name);
    if (!drop.length) continue;
    mesh.geometry = withoutPieces(mesh.geometry, (box) => {
      box.getCenter(center);
      return drop.some(([, x, y, z]) => Math.abs(center.x - x) < 0.004 && Math.abs(center.y - y) < 0.004 && Math.abs(center.z - z) < 0.004);
    });
  }
  return true;
}
