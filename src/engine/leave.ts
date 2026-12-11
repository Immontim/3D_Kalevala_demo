// Kohtauksesta lähtö: sankari poistuu polunsuusta tai valikosta kartalle. Ennen sivun vaihtoa
// moottorille kerrotaan jokainen kohtaukseen jäävä puhuteltava hahmo (`npc.leftBehind`), jotta
// säännöt voivat reagoida (esim. parantamaton jousineito kuolee poissa ollessa).
import { TALKABLES } from "../interact";
import { mapUrl, type SceneId } from "../app/route";
import { createSceneReturn, saveSceneReturn } from "../map/transition";
import type { MapDir } from "../sceneLayout";
import { ARENA } from "../world";
import { newlyKnownSceneSiteIds, worldRuntime } from "./store";

export function postLeftBehind() {
  for (const npc of [...TALKABLES]) worldRuntime().post({ type: "npc.leftBehind", npcId: npc.id, sceneId: ARENA });
}

export function returnToMap(scene: SceneId, exitDir?: MapDir | null) {
  saveSceneReturn(createSceneReturn(scene, { exitDir, revealedSiteIds: newlyKnownSceneSiteIds() }));
  location.href = mapUrl(location.href).href;
}
