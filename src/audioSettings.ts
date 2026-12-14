const STORE = "laulun-miekka.audio.v1";
const defaults = { master: 100, effects: 100, speech: 100, ambient: 100, muted: false };
export type AudioSettings = typeof defaults;
type Listener = (value: Readonly<AudioSettings>) => void;

function normalize(raw: Partial<AudioSettings>): AudioSettings {
  const level = (n: unknown) => typeof n === "number" && Number.isFinite(n)
    ? Math.round(Math.max(0, Math.min(100, n))) : 100;
  return {
    master: level(raw.master), effects: level(raw.effects),
    speech: level(raw.speech), ambient: level(raw.ambient), muted: raw.muted === true,
  };
}

export function createAudioSettings(storage: Pick<Storage, "getItem" | "setItem">) {
  const listeners = new Set<Listener>();
  let value = defaults;
  try {
    value = normalize(JSON.parse(storage.getItem(STORE) ?? "{}") ?? {});
  } catch { /* Viallinen tai estetty tallennus. */ }
  return {
    get: (): Readonly<AudioSettings> => value,
    set(patch: Partial<AudioSettings>) {
      value = normalize({ ...value, ...patch });
      for (const listener of listeners) listener(value);
      try { storage.setItem(STORE, JSON.stringify(value)); } catch { /* Käytössä sivun ajan. */ }
    },
    subscribe(listener: Listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

// Myös localStorage-ominaisuuden luku voi olla estetty.
export const audioSettings = createAudioSettings({
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
});
