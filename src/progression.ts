import type { CampaignState } from "./map/campaign";

export const LEVEL_XP = [0, 200, 480, 840, 1300, 1860, 2500, 3240] as const;
export interface Attributes {
  strength: number;
  resilience: number;
  will: number;
}

export interface Progression {
  xp: number;
  attributes: Attributes;
  discoveries: string[];
}

export function heroLevel({ xp }: Pick<Progression, "xp">): number {
  const next = LEVEL_XP.findIndex(limit => limit > xp);
  return next < 0 ? LEVEL_XP.length : next;
}

function total(a: Attributes) {
  return a.strength + a.resilience + a.will;
}

function validAttributes(a: Attributes, minimum: number) {
  return [a.strength, a.resilience, a.will].every(n => Number.isSafeInteger(n) && n >= minimum);
}

export function validProgression(value: Record<string, unknown>): boolean {
  const { xp, attributes, discoveries } = value as unknown as Progression;
  return Number.isSafeInteger(xp) && xp >= 0 && !!attributes && validAttributes(attributes, 1)
    && total(attributes) <= heroLevel({ xp }) + 2
    && Array.isArray(discoveries) && discoveries.every(id => typeof id === "string");
}

/** Säätövalikon 100 on neutraali kaikilla tasoilla. */
export function tunedMaximum(levelValue: number, setting: number) {
  return Math.max(1, levelValue + setting - 100);
}

export function heroStats(player: Progression) {
  const level = heroLevel(player);
  const start = LEVEL_XP[level - 1];
  const { strength, resilience, will } = player.attributes;
  const hpMultiplier = 1 + 0.03 * (resilience - 1);
  return {
    level,
    freePoints: level - 1 - (total(player.attributes) - 3),
    xpInLevel: player.xp - start,
    xpRequired: (LEVEL_XP[level] ?? start) - start,
    hpMultiplier,
    hp: Math.round((80 + 6 * (level - 1)) * hpMultiplier),
    stamina: 75 + 5 * (level - 1),
    weaponMultiplier: 1 + 0.04 * (strength - 1),
    regenMultiplier: 1 + 0.04 * (resilience - 1),
    songGainMultiplier: 1 + 0.08 * (will - 1),
    songEffectMultiplier: 1 + 0.04 * (will - 1),
    initialSongPower: 5 * will,
  };
}

export function allocatePoints(state: CampaignState, increments: Attributes): CampaignState {
  const { player } = state;
  if (!validAttributes(increments, 0) || !total(increments)
    || total(increments) > heroStats(player).freePoints) return state;
  const attributes = {
    strength: player.attributes.strength + increments.strength,
    resilience: player.attributes.resilience + increments.resilience,
    will: player.attributes.will + increments.will,
  };
  return { ...state, player: { ...player, attributes } };
}

export function gainXp(state: CampaignState, amount: number): CampaignState {
  if (!Number.isSafeInteger(amount) || amount <= 0) return state;
  const xp = state.player.xp + amount;
  if (!Number.isSafeInteger(xp)) return state;
  return { ...state, player: { ...state.player, xp } };
}

export function rewardOnce(state: CampaignState, id: string, amount: number): CampaignState {
  if (state.player.discoveries.includes(id)) return state;
  const discoveries = [...state.player.discoveries, id];
  return gainXp({ ...state, player: { ...state.player, discoveries } }, amount);
}

export function visitSite(state: CampaignState, scene: string, site: string): CampaignState {
  if (scene === "ambush" || scene === "home") return state;   // omasta kodista ei saa löytöpalkkiota
  if (scene === "wilds") return rewardOnce(state, "hunt:hare", 15);
  if (scene === "esker") return rewardOnce(state, "hunt:moose", 20);
  return rewardOnce(state, "site:" + site, 25);
}

const STORY_XP = {
  "song.heal.learned": 30, "song.sleep.learned": 30, "song.strength.learned": 30,
  "raiders.defeated": 50, "sage.charmSeen": 30, "archer.healed": 75,
  "louhi.banished": 100, "campaign.won": 100,
};

/** Maksa samassa tallennuksessa kuin juonen pysyvä muutos. */
export function storyRewards(previous: CampaignState, next: CampaignState): CampaignState {
  if (next.engine.flags["smithy.tradeMade"] && !previous.engine.flags["smithy.tradeMade"]) {
    next = rewardOnce(next, "trade", 10);
  }
  if (previous.engine.flags !== next.engine.flags) {
    for (const [flag, amount] of Object.entries(STORY_XP)) {
      if (next.engine.flags[flag] && !previous.engine.flags[flag]) next = gainXp(next, amount);
    }
  }
  if (previous.player.effects !== next.player.effects && next.player.effects.some(e => e.id === "ukko_blessing")) {
    next = rewardOnce(next, "blessing", 15);
  }
  return next;
}
