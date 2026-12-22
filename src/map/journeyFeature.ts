// Matkan karttaerikoisuus. Paikka riippuu vain siemenestä ja pysyvistä paikoista: liikkuva markkina ei saa siirtää sitä.
import type { SiteInstance } from "./campaign";
import type { MapPosition, WorldMapDefinition } from "./domain";
import { featureBlockers, placeMapFeature, type MapFeaturePlacement } from "./features";
import { generateMap } from "./generator";
import { placeMarketInstance } from "./placement";

const reserves = new Map<number, SiteInstance>();

/**
 * Siemenen alkuperäinen markkinaranta. Se varataan yhä muita paikkoja sijoitettaessa, jotta ennen liikkuvaa
 * markkinaa alkaneen matkan paikat ja karttaerikoisuus pysyvät samoissa ruuduissa.
 */
export function marketReserve(seed: number): SiteInstance {
  let reserve = reserves.get(seed);
  if (!reserve) {
    const { map, start } = generateMap(seed);
    reserves.set(seed, reserve = placeMarketInstance(seed, { map, start, fixedSites: [] }));
  }
  return reserve;
}

export function journeyFeature(
  seed: number, map: WorldMapDefinition, sites: readonly (MapPosition & { kind: string })[],
): MapFeaturePlacement | null {
  return placeMapFeature(seed, map, [marketReserve(seed), ...featureBlockers(sites)]);
}
