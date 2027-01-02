// Grafiikan laatu: tallentuu selaimeen ja koskee kaikkia 3D-kohtauksia.
const STORE = "laulun-miekka.quality.v1";
export const QUALITY_LEVELS = ["high", "medium", "low"] as const;
export type QualityLevel = (typeof QUALITY_LEVELS)[number];

export interface QualityValues {
  /** Piirtotarkkuus: näytön pikselisuhde rajataan tähän. Alle 1 = kuvaa suurennetaan. */
  pixelRatio: number;
  /** Reunanpehmennyksen näytteet. */
  samples: number;
  /** Varjokartan enimmäiskoko; 0 = ei auringon varjoja. */
  shadow: number;
  /** Heinän ja saniaisten osuus täydestä määrästä. */
  grass: number;
}

/** `high` on pelin alkuperäinen ulkoasu. */
export const QUALITY: Readonly<Record<QualityLevel, QualityValues>> = {
  high: { pixelRatio: 2, samples: 4, shadow: 4096, grass: 1 },
  medium: { pixelRatio: 1, samples: 4, shadow: 2048, grass: 0.6 },
  low: { pixelRatio: 0.75, samples: 2, shadow: 0, grass: 0.3 },
};

type Listener = (values: QualityValues) => void;

export function createQualitySettings(storage: Pick<Storage, "getItem" | "setItem">) {
  const listeners = new Set<Listener>();
  let level: QualityLevel = "high";
  try {
    const saved = storage.getItem(STORE);
    level = QUALITY_LEVELS.find((id) => id === saved) ?? "high";
  } catch { /* Estetty tallennus: oletus. */ }
  return {
    level: () => level,
    values: () => QUALITY[level],
    set(next: QualityLevel) {
      if (next === level) return;
      level = next;
      for (const listener of listeners) listener(QUALITY[level]);
      try { storage.setItem(STORE, level); } catch { /* Käytössä sivun ajan. */ }
    },
    subscribe(listener: Listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

// Myös localStorage-ominaisuuden luku voi olla estetty.
export const quality = createQualitySettings({
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
});

/** Kuuluuko monistetun kasvin järjestysnumero harvennettuun joukkoon. Tasainen joka puolella, ei arvontaa. */
export const keepsGrass = (index: number, share: number) => (index * 0.6180339887) % 1 < share;

/** Heinät ja saniaiset harvenevat; matalat varvut ovat kevyitä ja pitävät maan peitossa. */
export const thinned = (model: string) => /^(grass_|fern_)/.test(model);
