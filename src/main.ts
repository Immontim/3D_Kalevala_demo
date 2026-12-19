// Sovelluskuori: kartta on oletus, raskas 3D-moottori ladataan vain scene-reitillä.
import { mapUrl, parseAppRoute } from "./app/route";
import { translateDocument } from "./i18n";
import { CAMPAIGN_STORE, PREVIOUS_CAMPAIGN_STORE } from "./map/storage";

translateDocument();

const route = parseAppRoute(location.href);
function hasPreviousJourney() {
  try {
    return localStorage.getItem(CAMPAIGN_STORE) === null && localStorage.getItem(PREVIOUS_CAMPAIGN_STORE) !== null;
  } catch { return false; }
}
if (route.mode === "scene" && route.returnToMap && hasPreviousJourney()) {
  // Vanhan välilehden kohtaaminen ei kuulu uuden matkan kartalle.
  location.replace(mapUrl(location.href));
} else if (route.mode === "scene") {
  document.body.classList.add("mode-scene");
  await import("./scene3d").then((module) => module.initScene3d(route));
} else {
  document.body.classList.add("mode-map");
  await import("./map/app").then((module) => module.initMap());
}
