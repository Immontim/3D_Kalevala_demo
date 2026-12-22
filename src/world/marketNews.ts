// Markkinakysymys samalla tavalla kaikille, joilta sen voi kysyä: puhuja neuvoo tien, ei ole vielä kuullut
// markkinoista tai arvioi, milloin seuraavat ovat (`map/marketSeason.ts`).
import type { TextKey } from "../i18n";
import type { MarketNews, MarketNewsSource } from "../map/marketSeason";
import { MARKET_SITE_ID } from "../map/sites";
import type { Condition, DialogueChoice, DialogueNode, Effect } from "./types";

const AWAY = ["unheard", "halfMoon", "fullMoon"] as const satisfies readonly MarketNews[];
type Voice = "peddler" | "couple" | "farm";

export const marketNewsIs = (source: MarketNewsSource, is: MarketNews): Condition => ({ kind: "marketNews", source, is });
const UNKNOWN: Condition = { kind: "not", of: { kind: "siteKnown", siteId: MARKET_SITE_ID } };

export interface MarketQuestion {
  id: string;
  text: readonly TextKey[];
  source: MarketNewsSource;
  /** Lisäehto kaikille vastauksille, esim. että puhuja ylipäätään neuvoo. */
  when?: Condition;
  /** Vastaus, kun puhuja osaa neuvoa tien. */
  open: DialogueChoice[];
  /** Vaikutus, joka tulee vastauksesta riippumatta. */
  always?: Effect[];
}

/** Kysymys on pelaajalle yksi, mutta vastaus riippuu siitä, mitä puhuja tietää. Tuttua paikkaa ei kysytä turhaan. */
export function marketQuestion({ id, text, source, when, open, always }: MarketQuestion): DialogueChoice[] {
  return [
    ...open,
    ...AWAY.map((is): DialogueChoice => ({
      id: `${id}-${is}`, text, next: `market-${is}`,
      when: { kind: "all", of: [...(when ? [when] : []), marketNewsIs(source, is), UNKNOWN] },
      ...(always && { effects: always }),
    })),
  ];
}

export function marketNewsNodes(voice: Voice, choices: DialogueChoice[]): Record<string, DialogueNode> {
  return Object.fromEntries(AWAY.map((is) => {
    const key = `dialogue.news.${voice}.${is}` as const;
    return [`market-${is}`, { text: [key, `${key}.2`, `${key}.3`], choices }];
  }));
}
