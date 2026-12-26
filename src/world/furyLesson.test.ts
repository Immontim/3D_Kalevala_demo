import { describe, expect, it } from "vitest";
import { createCampaignStore } from "../map/campaignStore";
import { newCampaign } from "../map/storage";
import { GAME_WORLD } from "./content";
import { createWorldRuntime } from "./runtime";
import { withFlag } from "./state";

function sage(louhiGone: boolean) {
  const store = createCampaignStore({ ...newCampaign(7) }, () => true);
  if (louhiGone) store.update((s) => ({ ...s, engine: withFlag(withFlag(s.engine, "song.sleep.learned", true), "louhi.banished", true) }));
  const world = createWorldRuntime(store, GAME_WORLD);
  return { store, world, talk: (scene: string, npc: string) => world.startDialogue(scene, npc)! };
}

describe("Vihan Vimman opetus", () => {
  it("on tarjolla vasta, kun Louhi on karkotettu", () => {
    const ids = (gone: boolean) => sage(gone).talk("sagehome", "runolaulaja").view.choices.map(({ id }) => id);
    expect(ids(false)).not.toContain("ask-fury");
    expect(ids(true)).toContain("ask-fury");
    expect(sage(true).talk("lakeside", "tietaja").view.choices.map(({ id }) => id)).toContain("ask-fury");
  });

  it("alkaa ilman maksua, ja onnistunut harjoitus opettaa laulun", () => {
    const { store, world, talk } = sage(true);
    const before = store.get().player.inventory;
    const fury = world.choose(talk("sagehome", "runolaulaja"), "ask-fury");
    if (!fury.saved || !fury.next) throw new Error("puhe katkesi");
    const lesson = world.choose(fury.next, "ready-fury");
    expect(lesson.saved && lesson.actions).toEqual([{ kind: "songLesson", songId: "fury" }]);
    world.post({ type: "song.performed", context: "lesson", success: true, hits: 8, sceneId: "sagehome", songId: "fury" });
    expect(store.get().engine.flags["song.fury.learned"]).toBe(true);
    expect(store.get().player.inventory).toEqual(before);
    expect(talk("sagehome", "runolaulaja").view.nodeId).toBe("furyTaught");
  });
});
