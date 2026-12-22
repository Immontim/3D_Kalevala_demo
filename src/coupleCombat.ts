// Matkalaisparin taistelun puhtaat säännöt: kohtaamisen versio (mies puolustaa tai pari pakenee),
// pakenemisen ja kiinni jäämisen rajat, miehen torjunta ja kaatuneiden saalis. Ei Three.js:ää.

/** Puolet parin kohtaamisista on puolustus: mies jää torjumaan sotureita (omistaja 2026-12-18). */
export const COUPLE_DEFEND_SHARE = 0.5;

export type CoupleVariant = "defend" | "flee";

export function coupleVariant(roll: number): CoupleVariant {
  return roll < COUPLE_DEFEND_SHARE ? "defend" : "flee";
}

export const COUPLE_AI = {
  /** Pakenevan vauhti (m/s): hitaampi kuin soturin juoksu, joten viivyttelevä sankari ei ehdi apuun. */
  fleeSpeed: 2.0,
  /** Pakeneva pysähtyy näin lähelle sankaria (m). */
  stopNearHero: 3.2,
  /** Pakeneva mies kääntyy taistelemaan, kun soturi on näin lähellä häntä tai naista (m). */
  caught: 3.0,
  /** Miehen taistellessa nainen vetäytyy polkua pitkin näin kauas hänen taakseen (m) ja pysyy siellä. */
  retreat: 10,
  /** Vetäytynyt nainen korjaa paikkaansa vasta, kun se on näin kaukana (m), ettei hän sahaa edestakaisin. */
  retreatSlack: 1.5,
  /** Naista jahtaava soturi näin lähellä (m) saa hänet juoksemaan sankarin turviin. */
  womanChased: 6,
  /** Vaaran mentyä nainen palaa näin lähelle miestä (m). */
  reunite: 1.6,
  /** Puolustusversiossa naisen etäisyys kerrotaan tällä, kun soturi valitsee kohdettaan. */
  womanTargetWeight: 3,
  /** Puolustava mies pysyy näin lähellä paikkaansa (m). */
  tether: 3.5,
  /** Osuus häneen kohdistuvista iskuista, jotka mies yrittää torjua. */
  blockChance: 0.95,
  /** Osuus torjunnoista, joissa mies arvaa iskun suunnan oikein (aseella torjunta vaatii oikean asennon). */
  readChance: 0.9,
  /** Iskujen väli (s): vähintään ja satunnainen lisä. Raskaan iskun osuus. */
  strikeMin: 1.6,
  strikeRandom: 1.6,
  heavyShare: 0.2,
  /** Kun näin monta soturia on näin lähellä (m), mies vain torjuu eikä lyö itse. */
  pressedBy: 2,
  pressedRange: 3.5,
  /** Kestävyys, jonka mies säästää torjuntoihin: tätä vähemmällä ei lyödä. */
  reserve: 18,
} as const;

/** Kaatuneen saaliin arvonta yhdestä arvosta 0..1 (omistaja 2026-12-18). */
export const COUPLE_LOOT = {
  /** Mies: 10 % tikari, 20 % yksi ohrarieska, muuten tyhjä (rajat kertyminä: alle 0,1 ja alle 0,3). */
  manDaggerBelow: 0.1,
  manBreadBelow: 0.3,
  /** Nainen: 20 % pronssisolki, muuten tyhjä. */
  womanClasp: 0.2,
} as const;

/** Saaliin arvontakanavat (ambush.ts `rescueLootRoll`): kauppiaan 100:n jälkeen. */
export const FALLEN_MAN_LOOT_INDEX = 101;
export const FALLEN_WOMAN_LOOT_INDEX = 102;

export type CoupleLoot = { itemId: "dagger" | "barley_flatbread" | "bronze_spiral_clasp"; quantity: 1 };

export function fallenManLootFromRoll(roll: number): CoupleLoot | null {
  if (roll < COUPLE_LOOT.manDaggerBelow) return { itemId: "dagger", quantity: 1 };
  if (roll < COUPLE_LOOT.manBreadBelow) return { itemId: "barley_flatbread", quantity: 1 };
  return null;
}

export function fallenWomanLootFromRoll(roll: number): CoupleLoot | null {
  return roll < COUPLE_LOOT.womanClasp ? { itemId: "bronze_spiral_clasp", quantity: 1 } : null;
}
