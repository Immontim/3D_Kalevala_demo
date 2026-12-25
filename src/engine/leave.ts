// Kohtauksesta lähtö: sankari poistuu polunsuusta tai valikosta kartalle. Ennen sivun vaihtoa
// moottorille kerrotaan jokainen kohtaukseen jäävä puhuteltava hahmo (`npc.leftBehind`), jotta
// säännöt voivat reagoida (esim. parantamaton jousineito kuolee poissa ollessa).
import { TALKABLES } from "../interact";
import { mapUrl, type SceneId } from "../app/route";
import { createSceneReturn, saveSceneReturn } from "../map/transition";
import type { MapDir } from "../sceneLayout";
import { ARENA } from "../world";
import { withoutWake } from "../map/defeat";
import { wokeHere } from "./wake";
import { campaignStore, newlyKnownSceneSiteIds, worldRuntime } from "./store";
import { recoverPlayerShield } from "./hero";

export function postLeftBehind() {
  // Heränneenä kannettu ei jättänyt haavoittunutta neitoa pulaan omasta tahdostaan.
  for (const npc of [...TALKABLES]) if (!(wokeHere() && npc.id === "jousineito")) worldRuntime().post({ type: "npc.leftBehind", npcId: npc.id, sceneId: ARENA });
}

export function returnToMap(scene: SceneId, exitDir?: MapDir | null) {
  // Kesken jäänyt taistelu: kilpi palautuu kartalle lähtiessä samoin kuin taistelun jälkeen.
  recoverPlayerShield();
  // Kesken jätetty puhe ei tuo sankaria takaisin: herääminen päättyy lähtöön.
  campaignStore().update(withoutWake);
  saveSceneReturn(createSceneReturn(scene, { exitDir, revealedSiteIds: newlyKnownSceneSiteIds() }));
  location.href = mapUrl(location.href).href;
}
