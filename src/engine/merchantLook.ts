// Kulkukauppiaan asu, tukka, kantamus ja värit siemenestä. Sama siemen antaa saman kauppiaan sekä
// rauhallisessa kohtaamisessa (merchant.ts) että väijytyksessä (trader.ts), jossa kantamus on aina kontti.
import * as THREE from "three";
import travellers from "../../assets/matkavaki.json";
import { rngStream } from "../map/placement";

const MODEL = travellers.hahmot.kulkukauppias;

export interface MerchantDress {
  pack: string;
  staff: boolean;
  pouches: boolean;
  /** Vapauttaa kauppiaalle kloonatut materiaalit. */
  dispose(): void;
}

export function dressMerchant(root: THREE.Object3D, seed: number, forcedPack?: "char_kulkukauppias_kontti"): MerchantDress {
  const random = rngStream(seed, "merchant-appearance");
  const choose = <T>(options: readonly T[]) => options[Math.floor(random() * options.length)];
  const outfit = choose(MODEL.asut);
  const rolledPack = choose(MODEL.vaihtoehdot.kantamus), pack = forcedPack ?? rolledPack;
  const staff = random() < 0.6;
  const pouches = random() < 0.75;
  const show = (name: string, value: boolean) => { root.getObjectByName(name)!.visible = value; };
  for (const name of MODEL.piilossa_oletuksena) show(name, false);
  for (const variants of [MODEL.vaihtoehdot.tukka, MODEL.vaihtoehdot.parta, MODEL.vaihtoehdot.kantamus]) {
    const selected = variants === MODEL.vaihtoehdot.kantamus ? pack : choose(variants);
    for (const name of variants) show(name, name === selected);
  }
  const part = (name: string) => `char_kulkukauppias_${name}`;
  show(part("lakki"), outfit.osat.lakki !== null);
  show(part("pussit"), pouches);

  const colors: Record<string, string> = { ...MODEL.oletusvarit, ...outfit.varit };
  const materials = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  root.traverseVisible((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.castShadow = object.receiveShadow = true;
    object.frustumCulled = false;
    const recolor = (source: THREE.MeshStandardMaterial) => {
      const color = colors[source.name];
      if (!color && (source.name !== "T_Nauha" || outfit.nauha === 0)) return source;
      const existing = materials.get(source);
      if (existing) return existing;
      const material = source.clone();
      if (color) material.color.set(color);
      else {
        material.map = source.map?.clone() ?? null;
        material.normalMap = source.normalMap?.clone() ?? null;
        for (const texture of [material.map, material.normalMap]) {
          if (texture) texture.offset.y = outfit.nauha / 4;
        }
      }
      materials.set(source, material);
      return material;
    };
    object.material = Array.isArray(object.material) ? object.material.map(recolor) : recolor(object.material);
  });
  return { pack, staff, pouches, dispose() {
    for (const material of materials.values()) {
      if (material.name === "T_Nauha") {
        material.map?.dispose();
        material.normalMap?.dispose();
      }
      material.dispose();
    }
  } };
}
