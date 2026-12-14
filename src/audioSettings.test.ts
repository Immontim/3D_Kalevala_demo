import { describe, expect, it, vi } from "vitest";
import { createAudioSettings } from "./audioSettings";

const defaults = { master: 100, effects: 100, speech: 100, ambient: 100, muted: false };

function memory(initial: string | null = null) {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? initial,
    setItem(key: string, value: string) { data.set(key, value); },
  };
}

describe("äänisäädöt", () => {
  it("säilyttää kanavien tasot mykistyksen ja näkymän vaihdon yli", () => {
    const storage = memory();
    const map = createAudioSettings(storage);
    expect(map.get()).toEqual(defaults);
    const levels = { master: 74, effects: 0, speech: 39, ambient: 58 };
    map.set(levels);
    map.set({ muted: true });

    const scene = createAudioSettings(storage);
    expect(scene.get()).toEqual({ ...levels, muted: true });
    scene.set({ ambient: 12 });
    expect(scene.get().muted).toBe(true);
    scene.set({ muted: false });
    expect(createAudioSettings(storage).get()).toEqual({ ...levels, ambient: 12, muted: false });
  });

  it("ilmoittaa muutoksista tilaajalle vain tilauksen aikana", () => {
    const settings = createAudioSettings(memory());
    const listener = vi.fn();
    const unsubscribe = settings.subscribe(listener);
    settings.set({ speech: 25 });
    expect(listener).toHaveBeenCalledWith({ ...defaults, speech: 25 });
    unsubscribe();
    settings.set({ muted: true });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("rajaa voimakkuudet välille 0–100", () => {
    const settings = createAudioSettings(memory());
    settings.set({ master: -10, ambient: 125 });
    expect(settings.get()).toEqual({ ...defaults, master: 0 });
  });

  it("korvaa vialliset kentät oletuksilla ja säilyttää kelvolliset", () => {
    const storage = memory(JSON.stringify({ effects: "50", speech: null, ambient: 14, muted: "false" }));
    expect(createAudioSettings(storage).get()).toEqual({ ...defaults, ambient: 14 });
    expect(createAudioSettings(memory("{")).get()).toEqual(defaults);
  });

  it("sallii säädöt istunnon ajan vaikka selain estää tallennuksen", () => {
    const blocked = () => { throw new Error("Tallennus estetty"); };
    const settings = createAudioSettings({ getItem: blocked, setItem: blocked });
    expect(settings.get()).toEqual(defaults);
    settings.set({ master: 20, muted: true });
    expect(settings.get()).toEqual({ ...defaults, master: 20, muted: true });
  });
});
