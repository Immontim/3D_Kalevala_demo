// Monesta osasta koottujen hahmojen (matkaväki, `assets/matkavaki.json`) puvut kyläläisinä: mitkä osat jätetään
// pois ja mitkä värit vaihdetaan. Sama GLB voi olla eri hahmo eri kohtauksessa, koska materiaalit kloonataan.
import * as THREE from "three";

export interface FolkOutfit {
  /** Pois jätettävät osat ilman etuliitettä `char_<hahmo>_` (esim. "kontti", "tukka_a"). */
  hide?: readonly string[];
  /** Materiaalin nimi → uusi väri. Tavallisen kyläläisen materiaaleille väri on kuvioinnin kerroin. */
  colors?: Readonly<Record<string, THREE.ColorRepresentation | readonly [number, number, number]>>;
  /** Punotun nauhan kuviorivi 0–3 (`T_Nauha`). */
  ribbon?: number;
}

/** Kuuluuko solmu hahmoon: koko hahmo yhtenä verkkona tai puvun näkyvä osa. */
export function wornPart(name: string, character: string, outfit?: FolkOutfit): boolean {
  const body = `char_${character}`;
  if (name === body) return true;
  if (!outfit || !name.startsWith(`${body}_`)) return false;
  return !(outfit.hide ?? []).includes(name.slice(body.length + 1));
}

export function applyOutfit(root: THREE.Object3D, outfit: FolkOutfit) {
  const own = new Map<THREE.Material, THREE.Material>();
  const change = (source: THREE.Material): THREE.Material => {
    const color = outfit.colors?.[source.name];
    const ribbon = source.name === "T_Nauha" && !!outfit.ribbon;
    if (color === undefined && !ribbon) return source;
    const made = own.get(source);
    if (made) return made;
    const material = (source as THREE.MeshStandardMaterial).clone();
    if (Array.isArray(color)) material.color.setRGB(color[0], color[1], color[2]);
    else if (color !== undefined) material.color.set(color as THREE.ColorRepresentation);
    if (ribbon) {
      material.map = material.map?.clone() ?? null;
      material.normalMap = material.normalMap?.clone() ?? null;
      for (const texture of [material.map, material.normalMap]) if (texture) texture.offset.y = outfit.ribbon! / 4;
    }
    own.set(source, material);
    return material;
  };
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.material = Array.isArray(o.material) ? o.material.map(change) : change(o.material);
  });
}
