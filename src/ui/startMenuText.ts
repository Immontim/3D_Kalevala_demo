import type { SceneId } from "../app/route";
import type { TextKey } from "../i18n";

/** Kartalta avatun rauhallisen kohtauksen oma aloitusruudun alaotsikko. */
export function friendlySceneSubtitleKey(scene: SceneId): TextKey {
  if (scene === "lakeside") return "lakeside.sub";
  if (scene === "lakeruin") return "lakeruin.sub";
  if (scene === "cairnfield") return "cairnfield.sub";
  if (scene === "smithy") return "smithy.sub";
  if (scene === "wilds") return "wilds.sub";
  if (scene === "esker") return "esker.sub";
  if (scene === "rotko") return "rotko.sub";
  if (scene === "market") return "market.sub";
  if (scene === "sagehome") return "sagehome.sub";
  if (scene === "lakefarm") return "lakefarm.sub";
  if (scene === "home") return "home.sub";
  if (scene === "muori") return "muori.sub";
  if (scene === "herbbog") return "herbbog.sub";
  if (scene === "dream") return "arena.dream.desc";
  return "yard.sub";
}
