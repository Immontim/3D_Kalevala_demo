// Säädettävät arvot: oletukset, muutokset niihin ja muutosten JSON-esitys.
// Läsnä olevat selainasetukset ladataan erikseen kartan tai 3D-kohtauksen alussa.
//
// Kaikki pelin parametritaulukot on koottu juuriksi (ROOTS). Jokainen taulukon luku on
// säädettävissä polulla, esim. "characters.hero.hp" tai "weapons.spear.reach". Taukoikkunan
// säätövälilehti näyttää näistä vain osan (FIELDS); loput voi muuttaa JSON-tekstin kautta.

import { ARMOUR, CHARACTERS, COMBAT, ENEMY_AI, SHIELDS, STAMINA, STRIKES, WAVES, WEAPONS } from "./combat";
import { SONG } from "./songLogic";
import { CONTROLS } from "./controls";
import { BOW_TENSION } from "./hunt/archery";
import { ARROW_COMBAT } from "./projectileDamage";
import { t } from "./i18n";

type Tree = { [key: string]: Tree | number | unknown };

export const TUNE_STORE = "laulun-miekka.tuning.v1";
export function loadSavedTuning() {
  try {
    const saved = parseTuningText(localStorage.getItem(TUNE_STORE) ?? "");
    if (!("error" in saved)) applyChanges(saved.values);
  } catch { /* muisti ei käytössä: pelataan oletusarvoilla */ }
}

/** Säädettävien taulukoiden juuret. Avain on polun ensimmäinen osa. */
export const ROOTS: Record<string, Tree> = {
  characters: CHARACTERS as unknown as Tree,
  waves: WAVES,
  stamina: STAMINA,
  combat: COMBAT,
  armour: ARMOUR,
  weapons: WEAPONS as unknown as Tree,
  strikes: STRIKES as unknown as Tree,
  shields: SHIELDS as unknown as Tree,
  enemyAi: ENEMY_AI,
  song: SONG,
  controls: CONTROLS,
  bowTension: BOW_TENSION as unknown as Tree,
  arrowCombat: ARROW_COMBAT,
};

function isTree(v: unknown): v is Tree {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Kaikki puun luvut polkuineen. Muut arvot (nimet, tunnisteet) ohitetaan. */
function numberLeaves(tree: Tree, prefix = "", out = new Map<string, number>()): Map<string, number> {
  for (const [k, v] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "number") out.set(path, v);
    else if (isTree(v)) numberLeaves(v, path, out);
  }
  return out;
}

/** Oletusarvot: taulukoiden sisältö sellaisena kuin koodi ne määrittelee. */
const defaults = numberLeaves(ROOTS);
// Luokat ja kiinteä aaltolista ohittavat nämä vanhat säädöt myös JSON-tuonnissa.
for (const path of defaults.keys()) {
  if (/^characters\.(urho|pohja)\.(hp|stamina|power)$/.test(path)
    || /^waves\.(hpPerWave|powerPerWave|twoFrom|threeFrom|hpScaleTwo|hpScaleThree)$/.test(path)) {
    defaults.delete(path);
  }
}
export const DEFAULTS: ReadonlyMap<string, number> = defaults;

export function getValue(path: string): number | undefined {
  let node: unknown = ROOTS;
  for (const part of path.split(".")) {
    if (!isTree(node)) return undefined;
    node = node[part];
  }
  return typeof node === "number" ? node : undefined;
}

function setValue(path: string, value: number) {
  const parts = path.split(".");
  let node: Tree = ROOTS;
  for (const part of parts.slice(0, -1)) node = node[part] as Tree;
  node[parts[parts.length - 1]] = value;
}

/** Yksi säätövälilehden kenttä. */
export interface Field {
  group: string;
  label: string;
  path: string;
  min: number;
  max: number;
  step: number;
}

const character = (group: string, id: "hero" | "urho" | "pohja"): Field[] => {
  const fields: Field[] = [
    { group, label: t("tune.field.hp"), path: `characters.${id}.hp`, min: 1, max: 1000, step: 5 },
    { group, label: t("tune.field.stamina"), path: `characters.${id}.stamina`, min: 1, max: 1000, step: 5 },
    { group, label: t("tune.field.staminaRegen"), path: `characters.${id}.staminaRegen`, min: 0, max: 50, step: 0.5 },
    { group, label: t("tune.field.power"), path: `characters.${id}.power`, min: 0, max: 200, step: 1 },
    { group, label: t("tune.field.turnSpeed"), path: `characters.${id}.turnSpeed`, min: 10, max: 1440, step: 5 },
    { group, label: t("tune.field.reaction"), path: `characters.${id}.reaction`, min: 0, max: 3, step: 0.05 },
  ];
  // Soturiluokka määrää vihollisen elämän, kestävyyden ja voiman myös aalloissa.
  return fields.filter(f => DEFAULTS.has(f.path) && f.path !== "characters.hero.reaction");
};

/** Säätövälilehden kentät ryhmittäin. Rajat koskevat myös JSON-tekstistä luettuja arvoja. */
export const FIELDS: readonly Field[] = [
  ...character(t("tune.group.hero"), "hero"),
  ...character(t("tune.group.urho"), "urho"),
  ...character(t("tune.group.pohja"), "pohja"),
  { group: t("tune.group.controls"), label: t("tune.field.mouseSens"), path: "controls.mouseSens", min: 0.01, max: 1, step: 0.01 },
  { group: t("tune.group.ai"), label: t("tune.field.attackTurn"), path: "enemyAi.attackTurnScale", min: 0, max: 1, step: 0.05 },
  { group: t("tune.group.ai"), label: t("tune.field.advanceChance"), path: "enemyAi.advanceChance", min: 0, max: 1, step: 0.05 },
  { group: t("tune.group.ai"), label: t("tune.field.advanceScale"), path: "enemyAi.advanceScale", min: 0, max: 1.5, step: 0.05 },
  { group: t("tune.group.ai"), label: t("tune.field.spearAdvanceChance"), path: "enemyAi.spearAdvanceChance", min: 0, max: 1, step: 0.05 },
  { group: t("tune.group.ai"), label: t("tune.field.spearAdvanceScale"), path: "enemyAi.spearAdvanceScale", min: 0, max: 1.5, step: 0.05 },
  { group: t("tune.group.ai"), label: t("tune.field.spearRushChance"), path: "enemyAi.spearRushChance", min: 0, max: 1, step: 0.05 },
  { group: t("tune.group.ai"), label: t("tune.field.maxAttackers"), path: "enemyAi.maxAttackers", min: 1, max: 4, step: 1 },
  { group: t("tune.group.ai"), label: t("tune.field.waitBack"), path: "enemyAi.waitBack", min: 0, max: 5, step: 0.1 },
  { group: t("tune.group.ai"), label: t("tune.field.spread"), path: "enemyAi.spread", min: 0, max: 8, step: 0.1 },
  { group: t("tune.group.ai"), label: t("tune.field.flankMax"), path: "enemyAi.flankMax", min: 30, max: 180, step: 5 },
  { group: t("tune.group.guard"), label: t("tune.field.graceBlock"), path: "combat.graceBlock", min: 0, max: 5, step: 0.05 },
  { group: t("tune.group.guard"), label: t("tune.field.graceParry"), path: "combat.graceParry", min: 0, max: 5, step: 0.05 },
  { group: t("tune.group.guard"), label: t("tune.field.graceArc"), path: "combat.graceArc", min: 0, max: 180, step: 5 },
  { group: t("tune.group.guard"), label: t("tune.field.staggerImmunity"), path: "combat.staggerImmunity", min: 0, max: 2, step: 0.05 },
  { group: t("tune.group.hero"), label: t("tune.field.hpRegen"), path: "combat.hpRegen", min: 0, max: 20, step: 0.5 },
  { group: t("tune.group.hero"), label: t("tune.field.hpRegenDelay"), path: "combat.hpRegenDelay", min: 0, max: 30, step: 0.5 },
  { group: t("tune.group.waves"), label: t("tune.field.restHp"), path: "waves.restHp", min: 0, max: 1000, step: 5 },
  { group: t("tune.group.waves"), label: t("tune.field.restStamina"), path: "waves.restStamina", min: 0, max: 1000, step: 5 },
  { group: t("tune.group.stamina"), label: t("tune.field.lightCost"), path: "stamina.light", min: 0, max: 100, step: 1 },
  { group: t("tune.group.stamina"), label: t("tune.field.heavyCost"), path: "stamina.heavy", min: 0, max: 100, step: 1 },
  { group: t("tune.group.stamina"), label: t("tune.field.spearStamina"), path: "weapons.spear.strikeStamina", min: 0, max: 50, step: 1 },
  { group: t("tune.group.stamina"), label: t("tune.field.blockHit"), path: "stamina.blockHit", min: 0, max: 100, step: 1 },
  { group: t("tune.group.stamina"), label: t("tune.field.blockHold"), path: "stamina.blockHold", min: 0, max: 50, step: 0.5 },
  { group: t("tune.group.stamina"), label: t("tune.field.weakDamage"), path: "stamina.weakDamage", min: 0, max: 1, step: 0.05 },
  { group: t("tune.group.stamina"), label: t("tune.field.bowDrawCost"), path: "bowTension.fullCost", min: 0, max: 100, step: 1 },
  { group: t("tune.group.stamina"), label: t("tune.field.bowHoldCost"), path: "bowTension.holdCost", min: 0, max: 50, step: 0.5 },
  { group: t("tune.group.stamina"), label: t("tune.field.bowFillTime"), path: "bowTension.fillTime", min: 0.1, max: 5, step: 0.05 },
  { group: t("tune.group.stamina"), label: t("tune.field.bowTremorAfter"), path: "bowTension.tremorAfter", min: 0, max: 30, step: 0.5 },
  { group: t("tune.group.weapons"), label: t("tune.field.arrowDamageToHero"), path: "arrowCombat.damageToHero", min: 0, max: 200, step: 1 },
  { group: t("tune.group.weapons"), label: t("tune.field.arrowDamageToEnemies"), path: "arrowCombat.damageToEnemies", min: 0, max: 200, step: 1 },
  { group: t("tune.group.weapons"), label: t("tune.field.swordDamage"), path: "weapons.sword.damage", min: 0, max: 10, step: 0.05 },
  { group: t("tune.group.weapons"), label: t("tune.field.spearDamage"), path: "weapons.spear.damage", min: 0, max: 10, step: 0.05 },
  { group: t("tune.group.weapons"), label: t("tune.field.skyIronDamage"), path: "weapons.sky_iron_sword.damage", min: 0, max: 10, step: 0.05 },
  { group: t("tune.group.weapons"), label: t("tune.field.windup"), path: "combat.windupScale", min: 0.2, max: 5, step: 0.05 },
  { group: t("tune.group.weapons"), label: t("tune.field.strikePoint"), path: "combat.strikePoint", min: 0.1, max: 1, step: 0.05 },
  { group: t("tune.group.weapons"), label: t("tune.field.recovery"), path: "combat.recoveryScale", min: 0.2, max: 5, step: 0.05 },
  { group: t("tune.group.weapons"), label: t("tune.field.parryWindow"), path: "combat.parryWindow", min: 0, max: 1, step: 0.01 },
  { group: t("tune.group.song"), label: t("tune.field.songSpeed"), path: "song.speed", min: 0.25, max: 4, step: 0.05 },
  { group: t("tune.group.song"), label: t("tune.field.pairPause"), path: "song.pairPause", min: 0, max: 3, step: 0.05 },
  { group: t("tune.group.song"), label: t("tune.field.pairSize"), path: "song.pairSize", min: 1, max: 4, step: 1 },
  { group: t("tune.group.song"), label: t("tune.field.fadeBog"), path: "song.fade.bog", min: 0, max: 3, step: 0.1 },
  { group: t("tune.group.song"), label: t("tune.field.fadeHeal"), path: "song.fade.heal", min: 0, max: 3, step: 0.1 },
  { group: t("tune.group.song"), label: t("tune.field.fadeSleep"), path: "song.fade.sleep", min: 0, max: 3, step: 0.1 },
  { group: t("tune.group.song"), label: t("tune.field.fadeStrength"), path: "song.fade.strength", min: 0, max: 3, step: 0.1 },
  { group: t("tune.group.song"), label: t("tune.field.fadeFury"), path: "song.fade.fury", min: 0, max: 3, step: 0.1 },
  { group: t("tune.group.song"), label: t("tune.field.songHits"), path: "song.minHits", min: 1, max: 8, step: 1 },
  { group: t("tune.group.song"), label: t("tune.field.rootTime"), path: "song.rootTimePerHit", min: 0, max: 10, step: 0.05 },
  { group: t("tune.group.song"), label: t("tune.field.bogDot"), path: "song.bogDotPerSec", min: 0, max: 100, step: 1 },
  { group: t("tune.group.song"), label: t("tune.field.bogDotHits"), path: "song.bogDotMinHits", min: 1, max: 8, step: 1 },
  { group: t("tune.group.song"), label: t("tune.field.bogDotInterval"), path: "song.bogDotInterval", min: 0.1, max: 3, step: 0.1 },
  { group: t("tune.group.song"), label: t("tune.field.heal"), path: "song.healPerHit", min: 0, max: 100, step: 1 },
  { group: t("tune.group.song"), label: t("tune.field.strength"), path: "song.staminaPerHit", min: 0, max: 100, step: 1 },
  { group: t("tune.group.song"), label: t("tune.field.songGainHit"), path: "combat.songGainHit", min: 0, max: 100, step: 1 },
  { group: t("tune.group.song"), label: t("tune.field.songGainParry"), path: "combat.songGainParry", min: 0, max: 100, step: 1 },
];

const FIELD_BY_PATH = new Map(FIELDS.map((f) => [f.path, f]));

/** Luku, jota ei saa asettaa nollaksi tai negatiiviseksi, koska sillä jaetaan tai se on kesto. */
const POSITIVE = /(Scale|speed|Speed|slowness|stamina|hp|Time|release|windup|recovery|beatGap|zoneFirst|zoneShrink|slowmo|durability|songMax)$/;

/** Rajaa arvon sallittuun väliin: kentän rajoihin, tai yleiseen turvaväliin, jos kenttää ei ole. */
export function clampValue(path: string, value: number): number {
  const f = FIELD_BY_PATH.get(path);
  if (f) return Math.max(f.min, Math.min(f.max, value));
  const min = POSITIVE.test(path) ? 0.01 : -1000;
  return Math.max(min, Math.min(10000, value));
}

/** Palauttaa kaikki arvot oletuksiin. */
export function resetTuning() {
  for (const [path, v] of DEFAULTS) setValue(path, v);
}

function sameValue(a: number, b: number) {
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
}

/** Oletuksista poikkeavat arvot polku → arvo. */
export function changedValues(): Map<string, number> {
  const out = new Map<string, number>();
  for (const [path, def] of DEFAULTS) {
    const v = getValue(path);
    if (v !== undefined && !sameValue(v, def)) out.set(path, v);
  }
  return out;
}

export interface Parsed {
  /** Oletuksista poikkeavat, sallittuun väliin rajatut arvot polku → arvo. */
  values: Map<string, number>;
  /** Polut, joita ei tunnistettu tai joiden arvo ei ollut luku. */
  rejected: string[];
  /** Polut, joiden arvo rajattiin sallittuun väliin. */
  clamped: string[];
}

/**
 * Lukee joukon muutoksia muuttamatta mitään. Syöte on joko sisäkkäinen puu
 * ({ characters: { hero: { hp: 120 } } }), polkulista ({ "characters.hero.hp": 120 }) tai
 * vientimuoto, jossa puu on kentässä "muutokset".
 */
export function parseChanges(input: unknown): Parsed {
  const res: Parsed = { values: new Map(), rejected: [], clamped: [] };
  const src = isTree(input) && isTree(input.muutokset) ? input.muutokset : input;
  if (!isTree(src)) {
    if (input !== null && input !== undefined) res.rejected.push(t("tune.entireText"));
    return res;
  }
  const walk = (node: Tree, prefix: string) => {
    for (const [k, v] of Object.entries(node)) {
      const path = prefix ? `${prefix}.${k}` : k;
      const def = DEFAULTS.get(path);
      if (isTree(v)) walk(v, path);
      else if (typeof v === "number" && Number.isFinite(v) && def !== undefined) {
        const c = clampValue(path, v);
        if (c !== v) res.clamped.push(path);
        if (!sameValue(c, def)) res.values.set(path, c);
      } else res.rejected.push(path);
    }
  };
  walk(src, "");
  return res;
}

/** Ottaa käyttöön joukon muutoksia: kaikki arvot palautetaan ensin oletuksiin, sitten asetetaan annetut. */
export function applyChanges(values: ReadonlyMap<string, number>) {
  resetTuning();
  for (const [path, v] of values) if (DEFAULTS.has(path)) setValue(path, clampValue(path, v));
}

export function applyTuning(input: unknown): Parsed {
  const parsed = parseChanges(input);
  applyChanges(parsed.values);
  return parsed;
}

/** Muutokset sisäkkäisenä puuna, samassa muodossa kuin taulukot ovat koodissa. */
export function changesAsTree(values: ReadonlyMap<string, number> = changedValues()): Tree {
  const out: Tree = {};
  for (const [path, v] of values) {
    const parts = path.split(".");
    let node = out;
    for (const part of parts.slice(0, -1)) node = (node[part] ??= {}) as Tree;
    node[parts[parts.length - 1]] = +v.toFixed(6);
  }
  return out;
}

/**
 * Muutokset JSON-tekstinä kopioitavaksi. Teksti kertoo pelin version ja vain oletuksista
 * poikkeavat arvot, joten sen voi liittää sellaisenaan takaisin tai antaa uusiksi oletuksiksi.
 */
export function exportTuning(version: string, values: ReadonlyMap<string, number> = changedValues()): string {
  return JSON.stringify({ peli: t("meta.title"), versio: version, muutokset: changesAsTree(values) }, null, 2);
}

/** Lukee JSON-tekstin muuttamatta mitään. */
export function parseTuningText(text: string): Parsed | { error: string } {
  if (!text.trim()) return { values: new Map(), rejected: [], clamped: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return { error: t("tune.invalidJson") };
  }
  if (!isTree(parsed)) return { error: t("tune.notObject") };
  return parseChanges(parsed);
}
