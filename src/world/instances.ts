// Maailmanesineiden tunnisteiden ratkaisu. Pihat arvotaan instansseiksi ("yard", "yard-b"), ja
// jousineidon talo voi olla kumpi tahansa, joten säännöt viittaavat pihan pöytäesineisiin roolilla:
// `@archerYard.table-flatbread` on jousineidon talon rieskat, `@otherYard.…` toisen talon.
import type { CampaignState } from "../map/campaign";

const ROLE = /^@(archerYard|otherYard)\.(.+)$/;
const SITE_ROLE = /^@(archerYard|otherYard)$/;

/** Muoria lähin vanha talo. Lasketaan paikoista, joten vastaus pysyy samana koko matkan. */
function nearestYard({ world: { siteInstances } }: CampaignState): string | null {
  const from = siteInstances.find(({ kind }) => kind === "muori") ?? siteInstances.find(({ kind }) => kind === "home");
  if (!from) return null;
  const distance = (site: { x: number; y: number }) => Math.abs(site.x - from.x) + Math.abs(site.y - from.y);
  return siteInstances.filter(({ kind }) => kind === "yard").sort((a, b) => distance(a) - distance(b) || a.id.localeCompare(b.id))[0]?.id ?? null;
}

/** Ratkaisee maailmadatan roolin konkreettiseksi karttapaikaksi. */
export function resolveSiteId(state: CampaignState, siteId: string): string | null {
  if (siteId === "@nearestYard") return nearestYard(state);
  const m = SITE_ROLE.exec(siteId);
  if (!m) return siteId;
  const archer = m[1] === "archerYard";
  return state.world.siteInstances.find((site) => site.kind === "yard" && site.archer === archer)?.id ?? null;
}

/** Palauttaa todellisen instanssitunnisteen tai null, jos roolin pihaa ei ole tallennuksessa. */
export function resolveInstanceId(state: CampaignState, instanceId: string): string | null {
  const m = ROLE.exec(instanceId);
  if (!m) return instanceId;
  const siteId = resolveSiteId(state, `@${m[1]}`);
  return siteId ? `${siteId}.${m[2]}` : null;
}
