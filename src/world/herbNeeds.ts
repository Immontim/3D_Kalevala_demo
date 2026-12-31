// Mitä muori odottaa juuri nyt yrttisuolta: suolaulun rohdot (kyy ja suopursu) ja sydänliemen tuore suopursu.
// Puhdas moduuli. Sama poiminta täyttää kaikki avoimet pyynnöt, mutta vanha suopursu ei kelpaa uuteen liemeen.
export const VIPER_FLAG = "herbs.viper";
export const PLANT_FLAG = "herbs.marshTea";
export const FRESH_PLANT_FLAG = "herbs.freshTea";
export const BROTH_MEAT = 2;

type Flags = Readonly<Record<string, boolean>>;

export interface HerbNeeds {
  viper: boolean;
  /** Liput, jotka suopursun poiminta asettaa; tyhjä = muori ei odota suopursua. */
  plant: string[];
}

/** Eri liemillä on omat keräysliput. Suolaulun aiemmin kaadettu kyy ei ratkaise uutta tehtävää. */
export function dreamHerbs(flags: Flags) {
  return {
    mushrooms: !!flags["dream.asked"] && !flags["dream.mushrooms"],
    viper: !!flags["dream.asked"] && !flags["dream.viper"],
  };
}

export function herbNeeds(flags: Flags): HerbNeeds {
  const song = flags["song.bog.unknown"] === true && flags["muori.herbsAsked"] === true && flags["muori.herbsGiven"] !== true;
  const plant: string[] = [];
  if (song && !flags[PLANT_FLAG]) plant.push(PLANT_FLAG);
  if (flags["muori.brothAsked"] && !flags[FRESH_PLANT_FLAG]) plant.push(FRESH_PLANT_FLAG);
  return { viper: song && !flags[VIPER_FLAG], plant };
}
