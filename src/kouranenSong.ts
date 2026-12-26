// Kourasen laulun säkeet ja rytmi (docs/FINAL_CAMP.md). Puhdas moduuli.
import { verbatim, type VerbatimText } from "./i18n";

export const KOURANEN = {
  /** Elämä suhteessa soturiluokkaan 5. */
  hpScale: 1.8,
  /** Tulen väli (s): soturien takaa ja kaksintaistelussa. Ensimmäinen loitsu hetken päästä tulosta. */
  castEvery: 8.5,
  duelEvery: 7,
  firstCast: 4,
  /** Lähempänä kuin tämä hän lyö eikä laula (m). */
  meleeRange: 3,
  /** Osuma vaientaa vastariimut tämän ajan (s). */
  silencedFor: 4,
  rival: { camp: 2, duel: 3, long: 4 },
  /** Pitkä laulu alkaa, kun elämää on tämän osuuden verran. Kädet nousevat, sitten hän laulaa. */
  longAt: 1 / 3,
  raise: 2,
  sing: 6.4,
  longEvery: 20,
  /** Vihan Vimmalla voitettu tuli: vahinko osuutena täydestä elämästä ja horjahdus (s). Ei kaada. */
  turnedDamage: 0.16,
  turnedStagger: 3.4,
  /** Nuolet palavat, kun ampuja on näin kaukana ja soturi vielä suojaa häntä (m). */
  arrowRange: 7,
} as const;

/** Kalevala 1849 (vapaa käyttää), 47. runo: tulen synty putoaa taivaasta. Säkeet ovat runossa peräkkäin. */
export const FIRE_VERSES: readonly VerbatimText[] = [
  "Taivas reikihin repesi,", "ilma kaikki ikkunoihin.", "Kirposi tulikipuna,", "suikahti punasoronen,",
  "läpi läikkyi taivosista,", "puhki pilvistä pirisi,", "läpi taivahan yheksän,", "halki kuuen kirjokannen.",
].map((line) => verbatim(line, "fi", "Kalevala, runo 47"));

/** Vastariimujen määrä sankarin lauluun. */
export function rivalRunes(o: { long: boolean; duel: boolean; silenced: boolean }): number {
  if (o.long) return KOURANEN.rival.long;
  if (o.silenced) return 0;
  return o.duel ? KOURANEN.rival.duel : KOURANEN.rival.camp;
}
