// Vainolaisten hyökkäys nuoren urhon maatilalle (omistaja 2026-12-28): yksi siemenestä tuleva arpa, neljän päivän
// ikkuna ja sen seuraukset. Puhdas moduuli. Kohtaus on `engine/farmRaid.ts`, tekstit `farmRaidText.ts`.
import type { CampaignState, SiteInstance } from "./campaign";
import { rngStream } from "./placement";
import { totalDays } from "./uiState";
import { COUNTERS } from "../world/registry";
import { counterValue, withCounterSet, withFlag } from "../world/state";

/** Luvut ovat matkan päiviä (1 = ensimmäinen päivä), molemmat rajat mukaan lukien. */
export const FARM_RAID = {
  /** Näin monta päivää hyökkäys on käynnissä. Sen jälkeen talo on poltettu. */
  windowDays: 4,
  /** Rivi valitaan päivästä, jona pieni vihuleiri voitettiin. Viimeinen rivi: ei vielä 12. päivän lopussa. */
  tiers: [
    { clearedBy: 8, chance: 0.4, start: [13, 16], raiders: [3, 3] },
    { clearedBy: 12, chance: 0.65, start: [12, 15], raiders: [4, 4] },
    { clearedBy: Infinity, chance: 0.9, start: [13, 15], raiders: [4, 5] },
  ],
} as const;

export type FarmRaidPhase = "peace" | "attack" | "won" | "lost";

export function farmRaidPhase(state: CampaignState): FarmRaidPhase {
  const { flags } = state.engine;
  return flags["farmRaid.lost"] ? "lost" : flags["farmRaid.won"] ? "won" : flags["farmRaid.begun"] ? "attack" : "peace";
}

/** Urhon talo; vanhassa tallennuksessa sitä ei välttämättä ole. */
export function raidFarm(state: CampaignState): SiteInstance | null {
  return state.world.siteInstances.find(({ kind, archer }) => kind === "yard" && !archer) ?? null;
}

const setCounter = (state: CampaignState, id: string, value: number): CampaignState => {
  const engine = withCounterSet(state.engine, id, value, COUNTERS[id].max);
  return engine === state.engine ? state : { ...state, engine };
};
const setFlag = (state: CampaignState, id: string): CampaignState => {
  const engine = withFlag(state.engine, id, true);
  return engine === state.engine ? state : { ...state, engine };
};

/** Pelaaja on käynyt talossa: vasta sen jälkeen hyökkäys voi alkaa. Ennen lippua käydyn talon paljastaa puhe tai lahja. */
export function farmVisited(state: CampaignState): boolean {
  const { flags } = state.engine;
  return !!(flags["farm.visited"] || flags["emanta_b.greeted"] || flags["emanta_b.met"] || flags["urho.swordGiven"]);
}

export const markFarmVisited = (state: CampaignState) => setFlag(state, "farm.visited");
/** Pelaaja on saapunut taisteluun: lähtö ilman voittoa on talon menetys. */
export const markRaidFought = (state: CampaignState) => farmRaidPhase(state) === "attack" ? setFlag(state, "farmRaid.fought") : state;
export const markDefenderFallen = (state: CampaignState, who: "urho" | "isanta") => setFlag(state, `${who}.dead`);
export const markRaidWon = (state: CampaignState) => farmRaidPhase(state) === "attack" ? setFlag(state, "farmRaid.won") : state;

/** Talo paloi. Isäntä kaatuu aina; urho selviää vain, jos hänellä oli miekka eikä hän kaatunut jo taistelussa. */
export function loseFarm(state: CampaignState): CampaignState {
  const next = setFlag(setFlag(state, "farmRaid.lost"), "isanta.dead");
  return state.engine.flags["urho.swordGiven"] ? next : setFlag(next, "urho.dead");
}

/** Pelaaja oli taistelussa ja lähti tai kaatui: talo on menetetty heti. */
export function settleFoughtRaid(state: CampaignState): CampaignState {
  return farmRaidPhase(state) === "attack" && state.engine.flags["farmRaid.fought"] ? loseFarm(state) : state;
}

/** Arpa heitetään kerran: kun vihuleiri on voitettu, tai viimeistään 13. päivänä. */
function decide(state: CampaignState, today: number): CampaignState {
  const { flags } = state.engine;
  if (flags["farmRaid.decided"]) return state;
  let next = state;
  if (flags["raiders.defeated"] && !counterValue(state.engine, "raiders.defeatedDay")) next = setCounter(state, "raiders.defeatedDay", today);
  const cleared = counterValue(next.engine, "raiders.defeatedDay");
  if (!cleared && today <= 12) return next;
  const tier = FARM_RAID.tiers.find(({ clearedBy }) => (cleared || Infinity) <= clearedBy)!;
  const random = rngStream(next.world.worldSeed, "farm-raid");
  const [comes, start, size] = [random(), random(), random()];
  const roll = ([min, max]: readonly [number, number], value: number) => min + Math.floor(value * (max - min + 1));
  next = setFlag(next, "farmRaid.decided");
  if (comes >= tier.chance) return next;
  next = setFlag(next, "farmRaid.coming");
  next = setCounter(next, "farmRaid.raiders", roll(tier.raiders, size));
  // Myöhään ratkennut (vanha tallennus): alkaa aikaisintaan huomenna.
  return setCounter(next, "farmRaid.startDay", Math.max(roll(tier.start, start), today + 1));
}

/** Ajan kuluttua ja kartalle palatessa: arpoo, aloittaa ja päättää hyökkäyksen. */
export function advanceFarmRaid(state: CampaignState): CampaignState {
  if (!raidFarm(state)) return state;
  const today = totalDays(state.world.worldMinutes);
  let next = decide(settleFoughtRaid(state), today);
  const phase = farmRaidPhase(next);
  if (phase === "won" || phase === "lost" || !next.engine.flags["farmRaid.coming"]) return next;
  const start = counterValue(next.engine, "farmRaid.startDay");
  if (phase === "peace") {
    // Tuntemattoman talon tuho ei merkitsisi pelaajalle mitään: hyökkäys odottaa ensimmäistä käyntiä.
    if (!farmVisited(next)) return start <= today ? setCounter(next, "farmRaid.startDay", today + 1) : next;
    if (today < start) return next;
    next = setFlag(next, "farmRaid.begun");
  }
  return today >= start + FARM_RAID.windowDays ? loseFarm(next) : next;
}

export function raiderCount(state: CampaignState): number {
  return Math.max(3, counterValue(state.engine, "farmRaid.raiders"));
}

/** Voiko sankari herätä tässä talossa. Palavaan tai poltettuun taloon ketään ei kanneta. */
export function farmStands(state: CampaignState, site: SiteInstance): boolean {
  const phase = farmRaidPhase(state);
  return site.kind !== "yard" || site.archer || phase === "peace" || phase === "won";
}
