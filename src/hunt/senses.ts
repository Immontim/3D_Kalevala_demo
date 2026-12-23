/** Kuinka kaukaa riista huomaa hiipivän sankarin ensimmäisen kerran. */
export const SNEAK_SIGHT_SCALE = 0.7;
/** Sama metsästäjän tossuilla. */
export const HUNTER_SNEAK_SIGHT_SCALE = 0.55;

/** `"hunter"` = hiipii metsästäjän tossuilla. */
export type Sneaking = boolean | "hunter";
export const sneakSightScale = (sneaking: Sneaking | undefined) =>
  sneaking === "hunter" ? HUNTER_SNEAK_SIGHT_SCALE : sneaking ? SNEAK_SIGHT_SCALE : 1;
