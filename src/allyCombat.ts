// Ahdistetun kulkukauppiaan taistelun puhtaat säännöt: kenen kimppuun soturi käy ja milloin
// kauppias torjuu tai pistää sauvallaan. Ei Three.js:ää eikä moottorin tilaa.

/** Kauppias enimmäkseen torjuu ja pistää vain, kun kukaan ei ole lyömässä häntä. */
export const ALLY_AI = {
  /** Osuus häneen kohdistuvista iskuista, jotka hän ehtii yrittää torjua. */
  blockChance: 0.95,
  /**
   * Reaktioaika (s) siitä, kun soturi alkaa nostaa iskua, sauvan nostoon: vähintään ja satunnainen lisä.
   * Hidas reaktio ei ehdi nopean kevyen iskun tielle, joten yksikin soturi saa iskuja läpi.
   * Raskaan iskun pitkän noston hän torjuu lähes aina.
   */
  reactMin: 0.25,
  reactRandom: 0.55,
  /** Aika pistojen välillä (s): vähintään ja satunnainen lisä. */
  thrustMin: 3,
  thrustRandom: 2.5,
  /** Todennäköisyys pistää heti onnistuneen torjunnan perään. */
  counterChance: 0.1,
  /** Kestävyys, jonka hän säästää torjuntoihin: tätä vähemmällä ei pistetä. */
  reserve: 28,
  /** Tätä lähempänä olevaa soturia väistetään askel taaksepäin (m). */
  tooClose: 1.45,
  /** Näin kauas paikaltaan hän enintään siirtyy (m). */
  tether: 3.5,
} as const;

/** Soturi vaihtaa kauppiaasta sankariin, kun sankari tulee näin lähelle (m)… */
const PLAYER_NEAR = 2.8;
/** …ja palaa kauppiaan kimppuun vasta, kun sankari on näin kaukana (m)… */
const PLAYER_FAR = 6.5;
/** …eikä ole osunut häneen näin moneen sekuntiin. */
const HIT_MEMORY = 5;
/** Näin lähellä (m) miestä soturi on jo hänen kimpussaan (`holdsFoes`): vain sankarin osuma irrottaa. */
const ENGAGED = 5;

export interface FoeChoice {
  onAlly: boolean;
  playerDistance: number;
  allyDistance: number;
  /** Aika sankarin viimeisestä osumasta tähän soturiin (s). */
  sincePlayerHit: number;
  /** Liittolainen sitoo kimppuunsa käyneen soturin: sankarin pelkkä läheisyys ei vaihda kohdetta. */
  holdsFoes?: boolean;
}

/** Käykö soturi kauppiaan kimppuun. Hystereesi estää kohteen vaihtelun edestakaisin. */
export function shouldFightAlly({ onAlly, playerDistance, allyDistance, sincePlayerHit, holdsFoes }: FoeChoice): boolean {
  if (sincePlayerHit < HIT_MEMORY) return false;
  if (onAlly && holdsFoes && allyDistance < ENGAGED) return true;
  if (onAlly) return playerDistance >= PLAYER_NEAR || allyDistance < playerDistance * 0.5;
  return playerDistance > PLAYER_FAR && allyDistance < playerDistance;
}
