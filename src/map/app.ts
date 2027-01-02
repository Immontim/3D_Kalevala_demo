import atlasUrl from "../../assets/map/kalevala-map-atlas-v2.png?url";
import mapFeaturesUrl from "../../assets/map/map-features.png?url";
import lakeShoreEdgeUrl from "../../assets/map/lake-shore-edge.png?url";
import femaleMapHeroUrl from "../../assets/map/map-hero-female.png?url";
import cairnSiteUrl from "../../assets/map/cairn-site.png?url";
import cairnSiteEmptyUrl from "../../assets/map/cairn-site-empty.png?url";
import homeSiteUrl from "../../assets/map/home-site.png?url";
import huntSiteUrl from "../../assets/map/hunt-site.png?url";
import marketSiteUrl from "../../assets/map/market-site.png?url";
import herbBogSiteUrl from "../../assets/map/herbbog-site.png?url";
import muoriSiteUrl from "../../assets/map/muori-site.png?url";
import sageHomeSiteUrl from "../../assets/map/sagehome-site.png?url";
import smithySiteUrl from "../../assets/map/smithy-site.png?url";
import redHandUrl from "../../assets/map/red-hand-site.png?url";
import femaleSatietyFacesUrl from "../../assets/map/satiety-faces.png?url";
import maleSatietyFacesUrl from "../../assets/map/satiety-faces-male.png?url";
import { VERSION } from "../version";
import { audioControls } from "../ui/audioControls";
import { graphicsControls } from "../ui/graphicsControls";
import { getLanguage, setLanguage, t, type TextKey } from "../i18n";
import { mapUrl, sceneKind, sceneUrl, type SceneId } from "../app/route";
import { activateWeaponQuickSlot, setPlayerGender, type CampaignState, type PlayerGender } from "./campaign";
import { advanceHuntGrounds, isHuntInstance, removeHuntGround } from "./huntGrounds";
import { createWorldMapState, mapCell, moveOnMap, type MapDirection, type MapPosition } from "./domain";
import { generateMap } from "./generator";
import { journeyFeature } from "./journeyFeature";
import { applyBackground, needsBackground } from "./background";
import { mountBackgroundChoice, type BackgroundChoice } from "./backgroundChoice";
import { mountJourneyIntro, shouldShowIntro, type JourneyIntro } from "./journeyIntro";
import { advanceMarket } from "./marketSite";
import { advanceFarmRaid, farmRaidPhase, raidFarm } from "./farmRaid";
import { marketAt } from "./marketSeason";
import { type MapFeatureKind, type MapFeaturePartId, type MapFeaturePlacement } from "./features";
import { yardMeadowMap } from "./yardMeadows";
import { HOME_SITE_ID, LOUHI_CAIRN_ID, discoverVisibleSites, mapSiteDefinition, mapSiteDisplay, sceneForMapSite, siteIdAt, siteUnlocked } from "./sites";
import { removeFinishedRaiderCamps } from "./storySites";
import { clearCampaign, loadCampaignReport, newCampaign, saveCampaign } from "./storage";
import { riverTile, shoreEdgeTurns, terrainFrame, waterShoreMask, type AtlasFrame } from "./tiles";
import { consumeSceneReturn } from "./transition";
import { wakeScene, withoutWake } from "./defeat";
import { homecomingScene, withoutHomecoming } from "./homecoming";
import type { MapDir } from "../sceneLayout";
import {
  AMBUSH_COOLDOWN_COUNTER,
  ambushChance,
  ambushMapStep,
} from "../ambush";
import { ambushSiteId, ambushWaterSide, rollAmbushTerrain, rollPathEncounter, sideWaterAt } from "../ambushTerrain";
import { STRENGTHS, WEAPONS, type BattleTally } from "./battleTally";
import { endingSummary, isWon, shouldShowEnding } from "./ending";
import { counterValue, flagValue, withFlag } from "../world/state";
import { recordAmbushEncounter } from "../world/progress";
import { mapCalendarTime, mapCellVisibility, satietyBand } from "./uiState";
import { siteEnvironment, summerEnvironment, summerHours } from "../world/summer";
import { drawJourneySky, drawMapClouds } from "./summerArt";
import { mountInventoryView, type InventoryView } from "../ui/inventoryView";
import { gainXp, heroLevel, LEVEL_XP } from "../progression";
import { INVENTORY_KEY, QUEST_JOURNAL_KEY } from "../bindings";
import { loadSavedTuning } from "../tuning";
import { drawBridge } from "./bridgeArt";
import { mapReviewFor, recordMapReview, serializeMapReviews, type MapReviewVerdict } from "./review";
import { bindMapPan, clampMapOrigin } from "./mapPan";
import { drawSiteHints, SITE_HINT_DURATION_MS, type SiteHintKind } from "./siteHints";
import { mountQuestJournal } from "../ui/questJournalView";
import { questJournalEntries } from "../world/questJournal";

const TILE = 48;
const VIEW_COLS = 17;
const VIEW_ROWS = 13;
const SCENE_SHORTCUTS = ["yard", "smithy", "lakeside", "lakeruin", "cairnfield", "clearing", "homestead", "wilds", "esker", "ambush", "market", "sagehome", "lakefarm", "home", "muori", "herbbog", "raidercamp", "rotko"] as const satisfies readonly SceneId[];

const HERO_FRAME: Record<MapDirection, [number, number]> = {
  up: [0, 2], right: [1, 2], down: [2, 2], left: [3, 2],
};
const FEMALE_HERO_FRAME: Record<MapDirection, number> = {
  up: 0, right: 1, down: 2, left: 3,
};

let campaign: CampaignState;
let baseJourneyMap = generateMap(1).map;
let journeyMap = baseJourneyMap;
let mapFeature: MapFeaturePlacement | null = null;
let facing: MapDirection = "down";
let settingsOpen = false;
let settingsReturnFocus: HTMLElement | null = null;
let message = "";
let inventoryView: InventoryView | null = null;
let questJournal: ReturnType<typeof mountQuestJournal> | null = null;
let journalExpanded = true;
let mapPan: ReturnType<typeof bindMapPan>;
const siteHints: Record<SiteHintKind, { layerId: string; ids: readonly string[]; fade?: Animation }> = {
  discovery: { layerId: "mapSiteHints", ids: [] },
  quest: { layerId: "mapQuestHint", ids: [] },
};

function mapViewLimit(): MapPosition {
  return { x: (journeyMap.width - VIEW_COLS) * TILE, y: (journeyMap.height - VIEW_ROWS) * TILE };
}

function centeredMapOrigin(): MapPosition {
  return mapOriginAt(campaign.world);
}

function mapOriginAt(position: MapPosition): MapPosition {
  return clampMapOrigin({
    x: (position.x - Math.floor(VIEW_COLS / 2)) * TILE,
    y: (position.y - Math.floor(VIEW_ROWS / 2)) * TILE,
  }, mapViewLimit());
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

function rebuildJourneyMap() {
  const generated = generateMap(campaign.world.worldSeed);
  baseJourneyMap = generated.map;
  journeyMap = yardMeadowMap(baseJourneyMap, campaign.world.worldSeed, campaign.world.siteInstances);
  refreshMapFeature();
  return generated;
}

function refreshMapFeature() {
  // Erikoisuus kuuluu generoituun peruskarttaan. Pihojen myöhemmin tekemät
  // niittymuunnokset eivät saa siirtää sitä tallennuksen tai metsästysjakson aikana.
  mapFeature = journeyFeature(campaign.world.worldSeed, baseJourneyMap, campaign.world.siteInstances);
}

function buildUi(root: HTMLElement) {
  root.innerHTML = "";
  const header = h("header", "map-header");
  header.innerHTML = `<span class="map-ornament" aria-hidden="true">◆ ❖ ◆</span><h1>${t("map.title")}</h1><span class="map-ornament" aria-hidden="true">◆ ❖ ◆</span>`;

  const layout = h("div", "map-layout");
  const status = h("aside", "map-panel map-status");
  status.innerHTML = `<h2>${t("map.journey")}</h2><canvas id="journeySky" width="160" height="68" aria-hidden="true"></canvas><div id="mapDate"></div><div id="mapWeather"></div><h3>${t("map.satiety")}</h3><div id="satietyFace" class="satiety-face" role="img"><span class="satiety-eyes" aria-hidden="true"></span><span class="satiety-mouth" aria-hidden="true"></span></div><div id="satietyText" role="status" aria-live="polite"></div><p class="map-help">${t("map.help")}</p>`;

  const mapFrame = h("section", "map-frame");
  const canvas = h("canvas") as HTMLCanvasElement;
  canvas.id = "mapCanvas";
  canvas.width = VIEW_COLS * TILE;
  canvas.height = VIEW_ROWS * TILE;
  canvas.tabIndex = -1;
  canvas.setAttribute("aria-label", t("map.canvasLabel"));
  const hints = h("canvas", "map-site-hints");
  hints.id = "mapSiteHints";
  hints.width = canvas.width;
  hints.height = canvas.height;
  hints.hidden = true;
  hints.setAttribute("aria-hidden", "true");
  const questHint = hints.cloneNode() as HTMLCanvasElement;
  questHint.id = siteHints.quest.layerId;
  mapFrame.append(canvas, hints, questHint);
  mapPan = bindMapPan(canvas, centeredMapOrigin, mapViewLimit, renderMap);

  const paper = h("aside", "map-panel map-paper");
  paper.id = "mapInventory";
  paper.tabIndex = -1;
  paper.setAttribute("aria-label", t("map.paperDoll"));
  paper.setAttribute("aria-keyshortcuts", "I");
  const inventoryRoot = h("div");
  paper.append(inventoryRoot);
  const journalRoot = h("aside");
  journalRoot.id = "mapQuestJournal";
  layout.append(status, mapFrame, paper, journalRoot);

  const footer = h("footer", "map-footer");
  footer.innerHTML = `<span id="mapMessage"></span><span>${VERSION}</span>`;
  const settings = h("div", "map-modal hidden");
  settings.id = "mapSettings";
  settings.setAttribute("role", "dialog");
  settings.setAttribute("aria-modal", "true");
  settings.setAttribute("aria-labelledby", "mapSettingsTitle");
  const sceneButtons = SCENE_SHORTCUTS.map((scene) => {
    const kind = sceneKind(scene);
    return `<button type="button" data-scene="${scene}"><span>${t(`arena.${scene}.name`)}</span><b class="scene-kind ${kind}">${t(kind === "friendly" ? "map.sceneFriendly" : "map.sceneBattle")}</b></button>`;
  }).join("");
  const languageButtons = (["fi", "en"] as const).map((language) => `<button type="button" class="map-choice${language === getLanguage() ? " on" : ""}" data-language="${language}" aria-pressed="${language === getLanguage()}"><span class="language-flag flag-${language}" aria-hidden="true"></span><span>${t(`language.${language}`)}</span></button>`).join("");
  const genderButtons = (["male", "female"] as const).map((gender) => `<button type="button" class="map-choice gender-choice${gender === campaign.player.gender ? " on" : ""}" data-gender="${gender}" aria-pressed="${gender === campaign.player.gender}"><span class="gender-face gender-face-${gender}" aria-hidden="true"></span><span>${t(`map.gender.${gender}`)}</span></button>`).join("");
  settings.innerHTML = `<div class="map-modal-card map-settings-card"><button id="closeSettings" class="map-close" type="button" aria-label="${t("map.close")}">×</button><h2 id="mapSettingsTitle">${t("map.settings")}</h2><p>${t("map.settingsHelp")}</p><section class="map-review" aria-labelledby="mapReviewTitle"><h3 id="mapReviewTitle">${t("map.review.title")}</h3><p>${t("map.review.help")} <b>${campaign.world.worldSeed}</b></p><canvas id="mapReviewCanvas" aria-label="${t("map.review.preview")}"></canvas><div class="map-review-actions"><button type="button" data-map-review="reject" aria-label="${t("map.review.reject")}">👎 <span>${t("map.review.reject")}</span></button><button type="button" data-map-review="keep" aria-label="${t("map.review.keep")}">👍 <span>${t("map.review.keep")}</span></button><button id="copyMapReviews" type="button">${t("map.review.copy")}</button></div><p id="mapReviewStatus" role="status" aria-live="polite"></p></section><div class="map-setting-grid"><section class="map-setting-group" aria-labelledby="mapLanguageTitle"><h3 id="mapLanguageTitle">${t("language.label")}</h3><div class="map-choice-row">${languageButtons}</div></section><section class="map-setting-group" aria-labelledby="mapGenderTitle"><h3 id="mapGenderTitle">${t("map.gender")}</h3><div class="map-choice-row">${genderButtons}</div></section></div><p id="mapSettingsError" class="map-settings-error" role="status" aria-live="polite"></p><button id="newJourney" class="map-danger" type="button">${t("map.newJourney")}</button><button id="showEnding" class="map-danger hidden" type="button">${t("ending.show")}</button><section class="scene-shortcuts"><h3>${t("map.sceneShortcuts")}</h3>${sceneButtons}</section></div>`;

  const ending = h("div", "map-modal hidden");
  ending.id = "mapEnding";
  ending.setAttribute("role", "dialog");
  ending.setAttribute("aria-modal", "true");
  ending.setAttribute("aria-labelledby", "endingTitle");
  ending.innerHTML = `<div class="map-modal-card ending-card"><div class="ending-band" aria-hidden="true"></div><div class="ending-ornament" aria-hidden="true">◆ ❖ ◆</div><h2 id="endingTitle">${t("ending.title")}</h2><p class="ending-subtitle">${t("ending.subtitle")}</p><div class="ending-ornament small" aria-hidden="true">❖</div><div class="ending-columns"><section><h3>${t("ending.statsTitle")}</h3><ul id="endingStats" class="ending-list"></ul></section><section><h3>${t("ending.sideTitle")}</h3><ul id="endingSide" class="ending-list"></ul></section></div><div class="ending-actions"><button id="endingContinue" type="button">${t("ending.continue")}</button><button id="endingNew" type="button">${t("ending.newJourney")}</button></div><div class="ending-ornament" aria-hidden="true">◆ ❖ ◆</div><div class="ending-band" aria-hidden="true"></div><p class="ending-version">${t("map.title")} · ${VERSION}</p></div>`;
  settings.querySelector(".map-review")!.before(audioControls(), graphicsControls());
  root.append(header, layout, footer, settings, ending);
  backgroundChoice = mountBackgroundChoice(root, {
    onChoose: (background, gender) => {
      const next = applyBackground(campaign, background, gender);
      if (!saveCampaign(next)) { setMessage(t("map.saveFailed")); return; }
      campaign = next;
      backgroundChoice?.close();
      renderMap();
      renderUi();
      intro?.open();
    },
  });
  intro = mountJourneyIntro(root, { onStart: () => { openScene("home", HOME_SITE_ID); } });
  questJournal = mountQuestJournal(journalRoot, {
    onToggle: () => setJournalExpanded(!journalExpanded),
    onSite: (site) => focusQuestSite(site.id),
  });
  inventoryView = mountInventoryView(inventoryRoot, {
    getState: () => campaign,
    editable: true,
    allowDiscard: true,
    commit(next) {
      if (!saveCampaign(next)) return false;
      campaign = next;
      return true;
    },
    onChange: () => { renderUi(); renderMap(); },
  });
  root.querySelector("#endingContinue")!.addEventListener("click", () => closeEnding());
  root.querySelector("#endingNew")!.addEventListener("click", () => { closeEnding(false); restartJourney(false); });
  root.querySelector("#showEnding")?.addEventListener("click", () => { toggleSettings(false); openEnding(); });
  root.querySelector("#closeSettings")!.addEventListener("click", () => toggleSettings(false));
  root.querySelector("#newJourney")!.addEventListener("click", () => restartJourney());
  root.querySelectorAll<HTMLButtonElement>("[data-map-review]").forEach((button) => {
    button.addEventListener("click", () => reviewMap(button.dataset.mapReview as MapReviewVerdict));
  });
  root.querySelector("#copyMapReviews")!.addEventListener("click", () => copyMapReviews());
  root.querySelectorAll<HTMLButtonElement>("[data-language]").forEach((button) => {
    button.addEventListener("click", () => {
      const language = button.dataset.language as "fi" | "en";
      if (language !== getLanguage()) {
        setLanguage(language);
        location.reload();
      }
    });
  });
  root.querySelectorAll<HTMLButtonElement>("[data-gender]").forEach((button) => {
    button.addEventListener("click", () => selectGender(button.dataset.gender as PlayerGender));
  });
  root.querySelectorAll<HTMLButtonElement>("[data-scene]").forEach((button) => {
    button.addEventListener("click", () => openScene(button.dataset.scene as SceneId));
  });
}

function renderMapReview() {
  const review = mapReviewFor(campaign.world.mapId, campaign.world.worldSeed);
  document.querySelectorAll<HTMLButtonElement>("[data-map-review]").forEach((button) => {
    const selected = button.dataset.mapReview === review?.verdict;
    button.classList.toggle("on", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  const status = document.getElementById("mapReviewStatus");
  if (status) status.textContent = review ? t(review.verdict === "keep" ? "map.review.kept" : "map.review.rejected") : t("map.review.unrated");
  renderMapReviewPreview();
}

function renderMapReviewPreview() {
  const canvas = document.getElementById("mapReviewCanvas") as HTMLCanvasElement | null;
  if (!canvas || !atlas.complete || atlas.naturalWidth <= 0) return;
  const scale = 0.25;
  canvas.width = journeyMap.width * TILE * scale;
  canvas.height = journeyMap.height * TILE * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  for (let y = 0; y < journeyMap.height; y++) {
    for (let x = 0; x < journeyMap.width; x++) {
      const cell = mapCell(journeyMap, x, y)!;
      const px = x * TILE, py = y * TILE;
      if (cell.terrainId === "river") {
        const tile = riverTile(journeyMap, x, y);
        sprite(ctx, tile.frame, px, py, tile.quarterTurns);
        if (cell.crossingId === "bridge") drawBridge(ctx, px, py, tile.quarterTurns);
      } else {
        sprite(ctx, terrainFrame(cell.terrainId, x, y), px, py);
        if (cell.terrainId === "water") {
          for (const turns of shoreEdgeTurns(waterShoreMask(journeyMap, x, y))) imageTile(ctx, lakeShoreEdge, px, py, turns);
        }
      }
      drawMapFeature(ctx, x, y, px, py);
    }
  }
  for (const site of campaign.world.siteInstances) {
    const px = site.x * TILE, py = site.y * TILE;
    if (site.kind === "yard" || site.kind === "lakefarm") drawFarm(ctx, site.id, px, py);
    else if (site.kind === "smithy") imageTile(ctx, smithySite, px, py);
    else if (site.kind === "lakeside") sprite(ctx, [3, 1], px, py);
    else if (site.kind === "camp" || site.kind === "raiderCamp") drawRedHand(ctx, px, py);
    else if (site.kind === "cairn") drawCairnSite(ctx, px, py, site.id === LOUHI_CAIRN_ID);
    else if (site.kind === "hunt") drawHuntSite(ctx, px, py);
    else if (site.kind === "esker") drawHuntSite(ctx, px, py, true);
    else if (site.kind === "market") imageTile(ctx, marketSite, px, py);
    else if (site.kind === "sagehome") imageTile(ctx, sageHomeSite, px, py);
    else if (site.kind === "home") imageTile(ctx, homeSite, px, py);
    else if (site.kind === "muori") imageTile(ctx, muoriSite, px, py);
    else if (site.kind === "herbbog") imageTile(ctx, herbBogSite, px, py);
  }
  drawHero(ctx, campaign.world.x * TILE, campaign.world.y * TILE);
}

function reviewMap(verdict: MapReviewVerdict) {
  const saved = recordMapReview(campaign.world.mapId, campaign.world.worldSeed, verdict);
  document.getElementById("mapReviewStatus")!.textContent = saved
    ? t(verdict === "keep" ? "map.review.kept" : "map.review.rejected")
    : t("map.review.failed");
  renderMapReview();
}

async function copyMapReviews() {
  try {
    await navigator.clipboard.writeText(serializeMapReviews());
    document.getElementById("mapReviewStatus")!.textContent = t("map.review.copied");
  } catch {
    document.getElementById("mapReviewStatus")!.textContent = t("map.review.copyFailed");
  }
}

function ensureRevealed() {
  const state = createWorldMapState(journeyMap, campaign.world, {
    worldMinutes: campaign.world.worldMinutes,
    satiety: campaign.player.satiety,
    discovered: campaign.world.discovered,
  });
  campaign = {
    ...campaign,
    world: {
      ...campaign.world,
      discovered: [...state.discovered],
      knownSiteIds: discoverVisibleSites(
        journeyMap,
        campaign.world.knownSiteIds,
        state,
        campaign.world.siteInstances,
        undefined,
        campaign.engine.flags,
      ),
    },
    player: { ...campaign.player, satiety: state.satiety },
  };
}

function currentMapState() {
  return createWorldMapState(journeyMap, campaign.world, {
    worldMinutes: campaign.world.worldMinutes,
    satiety: campaign.player.satiety,
    discovered: campaign.world.discovered,
  });
}

let ambushChanceOverride: number | null = null;
const MAP_TO_EXIT_DIR ={ up: "n", right: "e", down: "s", left: "w" } as const satisfies Record<MapDirection, MapDir>;

/** `returnStep`: kohtauksen polunsuusta tultaessa otettu automaattinen askel; se ei arvo väijytystä. */
function move(direction: MapDirection, returnStep = false) {
  facing = direction;
  const result = moveOnMap(journeyMap, currentMapState(), direction);
  if (!result.moved) {
    setMessage(t("map.blocked"));
    renderMap();
    return;
  }
  campaign = {
    ...campaign,
    world: {
      ...campaign.world,
      x: result.state.x,
      y: result.state.y,
      worldMinutes: result.state.worldMinutes,
      discovered: [...result.state.discovered],
      knownSiteIds: discoverVisibleSites(
        journeyMap,
        campaign.world.knownSiteIds,
        result.state,
        campaign.world.siteInstances,
        undefined,
        campaign.engine.flags,
      ),
    },
    player: { ...campaign.player, satiety: result.state.satiety },
  };
  // Aika kului: 20 päivän välein uusi (piilossa oleva) metsästysapaja, ja markkina voi alkaa tai päättyä.
  const { start } = generateMap(campaign.world.worldSeed);
  campaign = advanceMarket(advanceHuntGrounds(campaign, journeyMap, start), journeyMap, start);
  const raidNews = stepFarmRaid();
  refreshMapFeature();
  const targetSite = siteIdAt(journeyMap, campaign.world.siteInstances, result.state.x, result.state.y);
  const step = ambushMapStep(campaign.engine, targetSite, returnStep, Math.random, ambushChanceOverride ?? undefined);
  // Tallenna rauhallisen askeleen kertymä heti. Kohtaamisen tauko tallentuu vasta kohtaamisen avauksessa.
  if (!step.encounter && step.engine !== campaign.engine) campaign = { ...campaign, engine: step.engine };
  setMessage(!targetSite && onCaveFeature(result.state.x, result.state.y) ? t("map.rotkoFound") : siteMessage(targetSite, ""));
  if (raidNews) setMessage(raidNews);
  persistAndRender();
  if (step.encounter) {
    const seed = Math.floor(Math.random() * 4294967296);
    // Vihamielisistä osa on matkalaisten ahdistelua; se lasketaan väijytykseksi kuten muutkin.
    const kind = rollPathEncounter(flagValue(step.engine, "ambush.afterSpecial"), Math.random);
    const previous = campaign;
    campaign = { ...campaign, engine: withFlag(step.engine, "ambush.afterSpecial", kind !== "ambush") };
    // Vain vihamieliset kohtaamiset vaikuttavat jousineidon juoneen.
    if (kind !== "merchant") campaign = recordAmbushEncounter(campaign);
    // Veden äärellä voi tulla rantapolku (vettä toisella sivulla) tai kannasharju (molemmilla sivuilla).
    const travel = MAP_TO_EXIT_DIR[direction];
    const water = sideWaterAt((x, y) => mapCell(journeyMap, x, y)?.terrainId, result.state.x, result.state.y, travel);
    const terrain = rollAmbushTerrain(mapCell(journeyMap, result.state.x, result.state.y)?.terrainId, Math.random(), water);
    if (!openScene("ambush", ambushSiteId(seed, travel, terrain, kind, ambushWaterSide(terrain, water, seed)))) {
      campaign = previous;
      renderMap();
    }
  }
}

/** Maatilan hyökkäys etenee ajan mukana. Palauttaa ilmoituksen, jos se alkoi tai päättyi juuri nyt. */
function stepFarmRaid(): string | null {
  const before = farmRaidPhase(campaign);
  campaign = advanceFarmRaid(campaign);
  const phase = farmRaidPhase(campaign);
  return phase === before ? null : phase === "attack" ? t("map.farmBurning") : phase === "lost" ? t("map.farmLost") : null;
}

/** Pihan merkki. Urhon talo savuaa hyökkäyksen ajan ja on sen jälkeen hiiltynyt, jos sitä ei pelastettu. */
function drawFarm(ctx: CanvasRenderingContext2D, siteId: string | undefined, px: number, py: number) {
  const phase = siteId !== undefined && raidFarm(campaign)?.id === siteId ? farmRaidPhase(campaign) : "peace";
  ctx.save();
  if (phase === "lost") ctx.filter = "grayscale(1) brightness(0.42)";
  sprite(ctx, [2, 1], px, py);
  ctx.restore();
  if (phase !== "attack") return;
  ctx.save();
  // Liekki katolla ja tuuleen kallistuva savupatsas.
  ctx.fillStyle = "#e8642a";
  ctx.beginPath(); ctx.ellipse(px + TILE * 0.52, py + TILE * 0.42, TILE * 0.09, TILE * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffc05a";
  ctx.beginPath(); ctx.ellipse(px + TILE * 0.52, py + TILE * 0.46, TILE * 0.045, TILE * 0.08, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = `rgba(28, 25, 24, ${0.78 - i * 0.09})`;
    ctx.beginPath(); ctx.arc(px + TILE * (0.54 + i * 0.07), py + TILE * (0.28 - i * 0.13), TILE * (0.08 + i * 0.025), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Paikan ilmoitus kartan alareunassa; kaikki pihainstanssit ovat "pihapiiri". */
function siteMessage(siteId: string | undefined, fallback: string) {
  const scene = sceneForMapSite(siteId, campaign.world.siteInstances, campaign.engine.flags);
  if (scene === "yard") return t(farmRaidPhase(campaign) === "lost" && raidFarm(campaign)?.id === siteId ? "map.farmRuins" : "map.yardFound");
  if (scene === "smithy") return t("map.smithyFound");
  if (scene === "lakeside") return t("map.lakesideFound");
  if (scene === "clearing" || scene === "raidercamp") return t("map.campfireFound");
  if (scene === "cairnfield") return t("map.cairnfieldFound");
  if (scene === "market") return t("map.marketFound");
  if (scene === "sagehome") return t("map.sagehomeFound");
  if (scene === "lakefarm") return t("map.lakefarmFound");
  if (scene === "home") return t("map.homeFound");
  if (scene === "muori") return t("map.muoriFound");
  if (scene === "herbbog") return t("map.herbbogFound");
  if (scene === "wilds") return t("map.huntFound");
  if (scene === "esker") return t("map.eskerFound");
  return fallback;
}

/** Kartan luolalaatta (`cave-rock`) avaa rotkolaakson; muut erikoisuudet ovat yhä pelkkiä maamerkkejä. */
function onCaveFeature(x: number, y: number): boolean {
  return mapFeature?.kind === "cave-rock" && mapFeature.parts.some((part) => part.x === x && part.y === y);
}

function enterSite() {
  const siteId = siteIdAt(journeyMap, campaign.world.siteInstances, campaign.world.x, campaign.world.y);
  if (!siteId && onCaveFeature(campaign.world.x, campaign.world.y)) { openScene("rotko", "cave-rock"); return; }
  const scene = sceneForMapSite(siteId, campaign.world.siteInstances, campaign.engine.flags);
  // Paikan tunniste välitetään 3D:lle, jotta kohtaus saa paikan omat parametrit.
  const instance = campaign.world.siteInstances.find((entry) => entry.id === siteId);
  if (!scene) return;
  // Metsästysapaja on kertakäyttöinen: se kuluu jo lähtiessä, joten paluu kartalle (tai
  // kohtauksen uudelleenlataus) ei tuo sitä takaisin eikä täytä viiniä uudelleen samassa paikassa.
  if (instance && isHuntInstance(instance)) {
    const previous = campaign;
    campaign = removeHuntGround(campaign, instance.id);
    if (!openScene(scene, instance.id)) { campaign = previous; renderMap(); }
    return;
  }
  openScene(scene, siteId);
}

function openScene(scene: SceneId, site?: string): boolean {
  if (!saveCampaign(campaign)) {
    const error = t("map.saveFailed");
    setMessage(error);
    document.getElementById("mapSettingsError")!.textContent = settingsOpen ? error : "";
    return false;
  }
  location.href = sceneUrl(location.href, scene, true, site).href;
  return true;
}

let endingOpen = false;
let intro: JourneyIntro | null = null;
let backgroundChoice: BackgroundChoice | null = null;

/** Luettelo nollasta poikkeavista luvuista, esim. "miekka 4 · jousi 1". */
const listed = (parts: [TextKey, number][]) => parts.filter(([, n]) => n > 0).map(([key, count]) => t(key, { count })).join(" · ");

/** Kaadot yhteensä, voiman mukaan ja aseen mukaan. Ennen laskuria voitetulla matkalla lukuja ei ole, joten rivit puuttuvat. */
function defeatRows({ total, strength, weapon }: BattleTally) {
  return total === 0 ? [] : [
    t("ending.enemies", { count: total }),
    { text: listed(STRENGTHS.map((id) => [`ending.foe.${id}`, strength[id]])), sub: true },
    { text: listed(WEAPONS.map((id) => [`ending.foe.${id}`, weapon[id]])), sub: true },
  ];
}

/** Loppuruutu: voitetun kampanjan tilasto kartan ilmeellä. Sulkeminen merkitsee sen nähdyksi. */
function openEnding() {
  const summary = endingSummary(campaign);
  if (!summary) return;
  mapPan.release();
  type Row = { text: string; done?: boolean; sub?: boolean };
  const stats: (string | Row)[] = [
    t(summary.days === 1 ? "ending.daysOne" : "ending.daysMany", { days: summary.days }),
  ];
  if (summary.moons > 0) stats.push(t("ending.moons", { moons: summary.moons }));
  stats.push(
    t("ending.progression", { level: heroLevel(campaign.player), xp: campaign.player.xp }),
    t("ending.explored", { percent: summary.explored }),
    t("ending.songs", { count: summary.songsKnown, total: summary.songsTotal }),
    ...defeatRows(summary.battles),
    summary.deaths === 0 ? t("ending.noDeaths") : t("ending.deaths", { count: summary.deaths }),
    summary.thefts === 0 ? t("ending.noThefts") : t("ending.thefts", { count: summary.thefts }),
  );
  const fill = (id: string, rows: Row[]) => {
    const list = document.getElementById(id)!;
    list.replaceChildren(...rows.map((row) => {
      const li = h("li", row.sub ? "sub" : row.done === undefined ? "" : row.done ? "done" : "undone", row.text);
      if (row.done !== undefined) li.prepend(h("b", "", row.done ? "✓" : "–"));
      return li;
    }));
  };
  fill("endingStats", stats.map((row) => typeof row === "string" ? { text: row } : row));
  const { total, traders, travellers } = summary.battles;
  fill("endingSide", [
    ...summary.sideStories.map((story) => ({ text: t(`ending.side.${story.id}`), done: story.done })),
    traders + travellers > 0 ? { text: t("ending.rescued", { list: listed([["ending.traders", traders], ["ending.travellers", travellers]]) }), done: true }
      : { text: t("ending.rescuedNone"), done: false },
  ].slice(0, total + traders + travellers > 0 ? undefined : -1));
  const root = document.getElementById("mapRoot")!;
  root.querySelectorAll<HTMLElement>(".map-header, .map-layout, .map-footer").forEach((element) => { element.inert = true; });
  document.getElementById("mapEnding")!.classList.remove("hidden");
  endingOpen = true;
  document.getElementById("endingContinue")!.focus();
}

function closeEnding(markSeen = true) {
  const root = document.getElementById("mapRoot")!;
  document.getElementById("mapEnding")!.classList.add("hidden");
  root.querySelectorAll<HTMLElement>(".map-header, .map-layout, .map-footer").forEach((element) => { element.inert = false; });
  endingOpen = false;
  if (markSeen && campaign.engine.flags["campaign.endSeen"] !== true) {
    campaign = { ...campaign, engine: withFlag(campaign.engine, "campaign.endSeen", true) as typeof campaign.engine };
    saveCampaign(campaign);
  }
}

function toggleSettings(open = !settingsOpen) {
  const root = document.getElementById("mapRoot")!;
  const background = root.querySelectorAll<HTMLElement>(".map-header, .map-layout, .map-footer");
  settingsOpen = open;
  document.getElementById("showEnding")?.classList.toggle("hidden", !isWon(campaign));
  document.getElementById("mapSettings")!.classList.toggle("hidden", !open);
  background.forEach((element) => { element.inert = open; });
  if (open) {
    mapPan.release();
    document.getElementById("mapSettingsError")!.textContent = "";
    settingsReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.getElementById("closeSettings")!.focus();
    renderMapReview();
  } else {
    settingsReturnFocus?.focus();
    settingsReturnFocus = null;
  }
  renderUi();
}

function restartJourney(confirmFirst = true) {
  if (confirmFirst && !confirm(t("map.newJourneyConfirm"))) return;
  mapPan.reset();
  showSiteHints([]);
  showSiteHints([], "quest");
  clearCampaign();
  campaign = newCampaign();
  rebuildJourneyMap();
  ensureRevealed();
  const saved = saveCampaign(campaign);
  toggleSettings(false);
  setMessage(saved ? t("map.journeyRestarted") : t("map.saveFailed"));
  renderMap();
  renderUi();
  if (saved) openJourneyStart();
}

/** Uuden matkan alku: ensin tausta, sitten alustus. Palauttaa false, jos matka on jo käynnissä. */
function openJourneyStart(): boolean {
  if (needsBackground(campaign)) backgroundChoice?.open(campaign.player.gender);
  else if (shouldShowIntro(campaign)) intro?.open();
  else return false;
  return true;
}

function selectGender(gender: PlayerGender) {
  if (gender === campaign.player.gender) return;
  const previous = campaign;
  campaign = setPlayerGender(campaign, gender);
  if (!saveCampaign(campaign)) {
    campaign = previous;
    document.getElementById("mapSettingsError")!.textContent = t("map.saveFailed");
    return;
  }
  document.getElementById("mapSettingsError")!.textContent = "";
  renderMap();
  renderUi();
}

function persistAndRender() {
  saveCampaign(campaign);
  renderMap();
  renderUi();
}

function setMessage(next: string) {
  message = next;
  const el = document.getElementById("mapMessage");
  if (el) el.textContent = next;
}

function renderJourneySky() {
  const { siteInstances, x, y } = campaign.world;
  const air = siteEnvironment(summerEnvironment(campaign.world), siteIdAt(journeyMap, siteInstances, x, y));
  const calendar = mapCalendarTime(campaign.world.worldMinutes);
  document.getElementById("mapDate")!.textContent = calendar.moon === 0
    ? t("map.day", { day: calendar.day })
    : t("map.moonDay", { moon: calendar.moon, day: calendar.day });
  const weather = [t(`map.weather.${air.weather}`)];
  if (air.mist) weather.push(t("map.weather.mist"));
  if (air.wetness > 0 && air.weather !== "rain") weather.push(t("map.weather.afterRain"));
  document.getElementById("mapWeather")!.textContent = weather.join(" · ");
  drawJourneySky(document.getElementById("journeySky") as HTMLCanvasElement, air, calendar.phase);
}

function renderUi() {
  const root = document.getElementById("mapRoot")!;
  const female = campaign.player.gender === "female";
  root.dataset.gender = campaign.player.gender;
  root.style.setProperty("--satiety-faces", `url(${JSON.stringify(female ? femaleSatietyFacesUrl : maleSatietyFacesUrl)})`);
  root.querySelectorAll<HTMLButtonElement>("[data-gender]").forEach((button) => {
    const selected = button.dataset.gender === campaign.player.gender;
    button.classList.toggle("on", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  const band = satietyBand(campaign.player.satiety);
  const satietyLabel = t(`map.satiety.${band}`);
  const face = document.getElementById("satietyFace")!;
  face.className = `satiety-face satiety-${band}`;
  face.setAttribute("aria-label", satietyLabel);
  document.getElementById("satietyText")!.textContent = satietyLabel;
  renderJourneySky();

  inventoryView?.render();
  renderQuestJournal();
  document.getElementById("mapMessage")!.textContent = message;
}

function renderQuestJournal() {
  questJournal?.render(journalExpanded ? questJournalEntries(campaign, getLanguage()) : [], journalExpanded);
}

function setJournalExpanded(expanded: boolean) {
  const hadFocus = document.activeElement?.closest("#mapQuestJournal");
  journalExpanded = expanded;
  renderQuestJournal();
  if (!expanded && hadFocus) questJournal?.focus();
}

const atlas = new Image();
atlas.src = atlasUrl;
atlas.addEventListener("load", renderMap);
const lakeShoreEdge = new Image();
lakeShoreEdge.src = lakeShoreEdgeUrl;
lakeShoreEdge.addEventListener("load", renderMap);
const redHand = new Image();
redHand.src = redHandUrl;
redHand.addEventListener("load", renderMap);
const cairnSite = new Image();
cairnSite.src = cairnSiteUrl;
cairnSite.addEventListener("load", renderMap);
/** Kalmisto ilman Louhta: kuppikivi ja pieni kiviröykkiö. */
const cairnSiteEmpty = new Image();
cairnSiteEmpty.src = cairnSiteEmptyUrl;
cairnSiteEmpty.addEventListener("load", renderMap);
const huntSite = new Image();
huntSite.src = huntSiteUrl;
huntSite.addEventListener("load", renderMap);
const marketSite = new Image();
marketSite.src = marketSiteUrl;
marketSite.addEventListener("load", renderMap);
const sageHomeSite = new Image();
sageHomeSite.src = sageHomeSiteUrl;
sageHomeSite.addEventListener("load", renderMap);
const homeSite = new Image();
homeSite.addEventListener("load", renderMap);
homeSite.src = homeSiteUrl;
const herbBogSite = new Image();
herbBogSite.addEventListener("load", renderMap);
herbBogSite.src = herbBogSiteUrl;
const muoriSite = new Image();
muoriSite.addEventListener("load", renderMap);
muoriSite.src = muoriSiteUrl;
const smithySite = new Image();
smithySite.addEventListener("load", () => { renderMap(); renderMapReviewPreview(); });
smithySite.src = smithySiteUrl;
const femaleMapHero = new Image();
femaleMapHero.src = femaleMapHeroUrl;
femaleMapHero.addEventListener("load", renderMap);
const mapFeatures = new Image();
mapFeatures.src = mapFeaturesUrl;
mapFeatures.addEventListener("load", () => { renderMap(); renderMapReviewPreview(); });

const FEATURE_FRAME: Record<MapFeatureKind, Record<MapFeaturePartId, number>> = {
  "boulder-meadow": { single: 0, left: 0, middle: 0, right: 0 },
  "cave-rock": { single: 1, left: 1, middle: 1, right: 1 },
  "sleeping-giant": { single: 2, left: 2, middle: 3, right: 4 },
  "lone-tree-bog": { single: 5, left: 5, middle: 5, right: 5 },
  "skerry-water": { single: 6, left: 6, middle: 6, right: 6 },
};

function drawMapFeature(ctx: CanvasRenderingContext2D, mapX: number, mapY: number, x: number, y: number) {
  if (!mapFeature || !mapFeatures.complete || mapFeatures.naturalWidth <= 0) return;
  const part = mapFeature.parts.find((candidate) => candidate.x === mapX && candidate.y === mapY);
  if (!part) return;
  const frame = FEATURE_FRAME[mapFeature.kind][part.part];
  ctx.drawImage(mapFeatures, frame * TILE, 0, TILE, TILE, x, y, TILE, TILE);
}

function sprite(
  ctx: CanvasRenderingContext2D,
  frame: AtlasFrame,
  x: number,
  y: number,
  quarterTurns = 0,
) {
  if (quarterTurns === 0) {
    ctx.drawImage(atlas, frame[0] * TILE, frame[1] * TILE, TILE, TILE, x, y, TILE, TILE);
    return;
  }
  ctx.save();
  ctx.translate(x + TILE / 2, y + TILE / 2);
  ctx.rotate(quarterTurns * Math.PI / 2);
  ctx.drawImage(atlas, frame[0] * TILE, frame[1] * TILE, TILE, TILE, -TILE / 2, -TILE / 2, TILE, TILE);
  ctx.restore();
}

function imageTile(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  quarterTurns = 0,
) {
  if (!image.complete || image.naturalWidth <= 0) return;
  ctx.save();
  ctx.translate(x + TILE / 2, y + TILE / 2);
  ctx.rotate(quarterTurns * Math.PI / 2);
  ctx.drawImage(image, -TILE / 2, -TILE / 2, TILE, TILE);
  ctx.restore();
}

function drawHero(ctx: CanvasRenderingContext2D, x: number, y: number) {
  if (campaign.player.gender === "female" && femaleMapHero.complete && femaleMapHero.naturalWidth > 0) {
    ctx.drawImage(femaleMapHero, FEMALE_HERO_FRAME[facing] * TILE, 0, TILE, TILE, x, y, TILE, TILE);
    return;
  }
  sprite(ctx, HERO_FRAME[facing], x, y);
}

function drawRedHand(ctx: CanvasRenderingContext2D, x: number, y: number) {
  if (redHand.complete && redHand.naturalWidth > 0) {
    ctx.drawImage(redHand, x, y, TILE, TILE);
    return;
  }
  ctx.save();
  ctx.fillStyle = "#ead9b6";
  ctx.strokeStyle = "#492b20";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 5, 38, 38, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#a7331d";
  ctx.fillRect(x + 18, y + 22, 15, 13);
  ctx.fillRect(x + 17, y + 11, 3, 14);
  ctx.fillRect(x + 22, y + 8, 3, 16);
  ctx.fillRect(x + 27, y + 9, 3, 15);
  ctx.fillRect(x + 32, y + 13, 3, 14);
  ctx.beginPath();
  ctx.moveTo(x + 19, y + 25);
  ctx.lineTo(x + 11, y + 20);
  ctx.lineTo(x + 9, y + 24);
  ctx.lineTo(x + 19, y + 32);
  ctx.fill();
  ctx.restore();
}

function drawCairnSite(ctx: CanvasRenderingContext2D, x: number, y: number, louhi: boolean) {
  const image = louhi ? cairnSite : cairnSiteEmpty;
  if (image.complete && image.naturalWidth > 0) {
    ctx.drawImage(image, x, y, TILE, TILE);
    return;
  }
  // Varakuva: tumma kupukivi ja punainen hahmo kalpealla pohjalla.
  ctx.save();
  ctx.fillStyle = "#e8d6b0";
  ctx.fillRect(x, y, TILE, TILE);
  ctx.fillStyle = "#3c281e";
  ctx.beginPath();
  ctx.ellipse(x + 17, y + 34, 14, 9, 0, Math.PI, 0);
  ctx.fill();
  if (louhi) {
    ctx.fillStyle = "#a7331d";
    ctx.fillRect(x + 32, y + 12, 4, 22);
  }
  ctx.restore();
}

/** Metsästysapaja; hirviapajalla (harju) kulmassa hirven sarvet erottamaan sen jänisapajasta. */
function drawHuntSite(ctx: CanvasRenderingContext2D, x: number, y: number, moose = false) {
  if (huntSite.complete && huntSite.naturalWidth > 0) {
    ctx.drawImage(huntSite, x, y, TILE, TILE);
    if (moose) drawAntlers(ctx, x, y);
    return;
  }
  // Varakuva: punainen jousi kalpealla pohjalla.
  ctx.save();
  ctx.fillStyle = "#e8d6b0";
  ctx.fillRect(x, y, TILE, TILE);
  ctx.strokeStyle = "#a7331d";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x + 30, y + 24, 14, Math.PI * 0.6, Math.PI * 1.4);
  ctx.stroke();
  ctx.restore();
}

/** Pieni lapiosarvi apajan oikeaan yläkulmaan (piirretään koodilla, ei kuvaa). */
function drawAntlers(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.strokeStyle = "#3b2a1a";
  ctx.fillStyle = "#e8d6b0";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  const cx = x + TILE - 13, cy = y + 13;
  ctx.beginPath();
  ctx.arc(cx, cy + 1, 10, 0, Math.PI * 2);
  ctx.fill();
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * 1.5, cy + 6);
    ctx.lineTo(cx + s * 4, cy + 1);
    ctx.lineTo(cx + s * 8, cy - 1);
    for (const [tx, ty] of [[3.5, -5], [6, -5.5], [8.5, -4]]) {
      ctx.moveTo(cx + s * (tx - 0.5), cy + (s > 0 ? 0.5 : 0.5));
      ctx.lineTo(cx + s * tx, cy + ty);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function showSiteHints(ids: readonly string[], kind: SiteHintKind = "discovery") {
  const hint = siteHints[kind];
  const layer = document.getElementById(hint.layerId) as HTMLCanvasElement;
  hint.fade?.cancel();
  hint.fade = undefined;
  hint.ids = ids;
  layer.hidden = !ids.length;
  if (!ids.length) return;
  renderSiteHints(mapPan.origin(), kind);
  hint.fade = layer.animate([
    { opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 },
  ], { duration: SITE_HINT_DURATION_MS, fill: "forwards" });
  hint.fade.onfinish = () => showSiteHints([], kind);
}

function renderSiteHints(origin: MapPosition, kind: SiteHintKind) {
  const hint = siteHints[kind];
  if (!hint.ids.length) return;
  const layer = document.getElementById(hint.layerId) as HTMLCanvasElement;
  const ctx = layer.getContext("2d")!;
  const points = [];
  for (const id of hint.ids) {
    const site = mapSiteDefinition(id, campaign.world.siteInstances);
    if (!site || !siteUnlocked(site, campaign.engine.flags) || !campaign.world.knownSiteIds.includes(id)) continue;
    points.push({ x: (site.position.x + 0.5) * TILE - origin.x, y: (site.position.y + 0.5) * TILE - origin.y });
  }
  ctx.clearRect(0, 0, layer.width, layer.height);
  drawSiteHints(ctx, points, layer.width, layer.height, TILE, 1, kind);
}

function focusQuestSite(id: string) {
  const site = mapSiteDefinition(id, campaign.world.siteInstances);
  if (!site || !siteUnlocked(site, campaign.engine.flags) || !campaign.world.knownSiteIds.includes(id)) return;
  // Kelluva loki voisi peittää juuri sen ruudun, jota pelaaja haluaa katsoa.
  if (journalExpanded && matchMedia("(width < 1600px)").matches) setJournalExpanded(false);
  mapPan.focus(mapOriginAt(site.position), 3000);
  renderMap();
  showSiteHints([id], "quest");
  const canvas = document.getElementById("mapCanvas");
  canvas?.focus({ preventScroll: true });
  canvas?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function renderMap() {
  const canvas = document.getElementById("mapCanvas") as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#16130f";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const origin = mapPan.origin();
  const lastX = Math.ceil((origin.x + canvas.width) / TILE);
  const lastY = Math.ceil((origin.y + canvas.height) / TILE);
  const knownSiteIds = new Set(campaign.world.knownSiteIds);
  for (let y = Math.floor(origin.y / TILE); y < lastY; y++) {
    for (let x = Math.floor(origin.x / TILE); x < lastX; x++) {
      const px = x * TILE - origin.x, py = y * TILE - origin.y;
      const cell = mapCell(journeyMap, x, y)!;
      const i = y * journeyMap.width + x;
      const visibility = mapCellVisibility(
        campaign.world.discovered[i],
        campaign.world,
        { x, y },
      );
      if (visibility === "unknown") {
        ctx.fillStyle = (x + y) % 2 ? "#17140f" : "#1c1812";
        ctx.fillRect(px, py, TILE, TILE);
        continue;
      }
      if (cell.terrainId === "river") {
        const tile = riverTile(journeyMap, x, y);
        sprite(ctx, tile.frame, px, py, tile.quarterTurns);
        if (cell.crossingId === "bridge") {
          drawBridge(ctx, px, py, tile.quarterTurns);
        }
      } else {
        sprite(ctx, terrainFrame(cell.terrainId, x, y), px, py);
        if (cell.terrainId === "water") {
          for (const turns of shoreEdgeTurns(waterShoreMask(journeyMap, x, y))) {
            imageTile(ctx, lakeShoreEdge, px, py, turns);
          }
        }
      }
      drawMapFeature(ctx, x, y, px, py);
      const siteId = siteIdAt(journeyMap, campaign.world.siteInstances, x, y);
      const siteDisplay = mapSiteDisplay(siteId, {
        active: true,
        known: siteId !== undefined && knownSiteIds.has(siteId),
        cellVisibility: visibility,
      }, campaign.world.siteInstances, campaign.engine.flags);
      if (siteDisplay !== "hidden") {
        const sceneId = mapSiteDefinition(siteId, campaign.world.siteInstances)?.sceneId;
        if (sceneId === "yard" || sceneId === "lakefarm") drawFarm(ctx, siteId, px, py);
        if (sceneId === "smithy") imageTile(ctx, smithySite, px, py);
        if (sceneId === "lakeside") sprite(ctx, [3, 1], px, py);
        if (sceneId === "clearing" || sceneId === "raidercamp") drawRedHand(ctx, px, py);
        if (sceneId === "cairnfield") drawCairnSite(ctx, px, py, siteId === LOUHI_CAIRN_ID);
        if (sceneId === "wilds") drawHuntSite(ctx, px, py);
        if (sceneId === "esker") drawHuntSite(ctx, px, py, true);
        if (sceneId === "market") imageTile(ctx, marketSite, px, py);
        if (sceneId === "sagehome") imageTile(ctx, sageHomeSite, px, py);
        if (sceneId === "home") imageTile(ctx, homeSite, px, py);
        if (sceneId === "muori") imageTile(ctx, muoriSite, px, py);
        if (sceneId === "herbbog") imageTile(ctx, herbBogSite, px, py);
      }
      if (visibility === "remembered") {
        ctx.fillStyle = "rgba(20, 17, 13, 0.44)";
        ctx.fillRect(px, py, TILE, TILE);
      }
    }
  }
  drawMapClouds(ctx, origin, TILE, campaign.world.worldSeed, summerHours(campaign.world.worldMinutes));
  drawHero(ctx, campaign.world.x * TILE - origin.x, campaign.world.y * TILE - origin.y);
  renderSiteHints(origin, "discovery");
  renderSiteHints(origin, "quest");
}

function onKeyDown(event: KeyboardEvent) {
  if (event.defaultPrevented || document.getElementById("inventoryConfirm")) return;
  if (event.repeat) return;
  if (endingOpen) {
    // Loppuruudun aikana kartta ei liiku; Esc vastaa "Jatka vaellusta".
    if (event.code === "Escape") { event.preventDefault(); closeEnding(); }
    return;
  }
  if (intro?.isOpen || backgroundChoice?.isOpen) return;
  if (settingsOpen) {
    if (event.code === "Escape") { event.preventDefault(); toggleSettings(false); }
    return;
  }
  if (event.code === "Escape") { event.preventDefault(); toggleSettings(true); return; }
  if (event.code === QUEST_JOURNAL_KEY && !event.altKey && !event.ctrlKey && !event.metaKey
    && !(event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable='true']"))) {
    event.preventDefault();
    setJournalExpanded(!journalExpanded);
    return;
  }
  const control = event.target instanceof Element
    ? event.target.closest("button, select, input, textarea, a, [contenteditable='true']") : null;
  if (control && !control.closest("#mapQuestJournal")) return;
  if (event.code === INVENTORY_KEY) {
    event.preventDefault();
    const inventory = document.getElementById("mapInventory");
    inventory?.focus({ preventScroll: true });
    inventory?.scrollIntoView({ block: "nearest" });
    return;
  }
  const weaponKey = /^Digit([1-5])$/.exec(event.code);
  if (weaponKey) {
    event.preventDefault();
    const result = activateWeaponQuickSlot(campaign, Number(weaponKey[1]) - 1);
    if (result.status === "equipped" && result.state !== campaign && saveCampaign(result.state)) {
      campaign = result.state;
      renderUi();
    }
    return;
  }
  const directions: Partial<Record<string, MapDirection>> = {
    ArrowUp: "up", KeyW: "up", ArrowRight: "right", KeyD: "right",
    ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left",
  };
  const direction = directions[event.code];
  if (direction) { event.preventDefault(); move(direction); return; }
  if (!control && (event.code === "Enter" || event.code === "Space")) { event.preventDefault(); enterSite(); }
}

function currentSiteMessage() {
  const siteId = siteIdAt(journeyMap, campaign.world.siteInstances, campaign.world.x, campaign.world.y);
  if (!siteId && onCaveFeature(campaign.world.x, campaign.world.y)) return t("map.rotkoFound");
  return siteMessage(siteId, t("map.welcome"));
}

const EXIT_TO_MAP_DIR = { n: "up", e: "right", s: "down", w: "left" } as const satisfies Record<MapDir, MapDirection>;

export function initMap() {
  loadSavedTuning();
  document.body.classList.add("mode-map");
  document.body.classList.remove("mode-scene");
  const root = document.getElementById("mapRoot")!;
  root.style.setProperty("--map-atlas", `url(${JSON.stringify(atlasUrl)})`);
  root.style.setProperty("--satiety-faces-male", `url(${JSON.stringify(maleSatietyFacesUrl)})`);
  root.style.setProperty("--satiety-faces-female", `url(${JSON.stringify(femaleSatietyFacesUrl)})`);
  root.classList.add("has-satiety-art");
  root.classList.remove("hidden");
  // Paluukuormasta saadaan polunsuun askel ja tuoreiden karttapaikkojen vihjeet.
  const sceneReturn = consumeSceneReturn();
  const loaded = loadCampaignReport();
  // Tutkittu tyhjä leiri ja tyhjennetty täysi leiri poistuvat kartalta ennen ensimmäistä piirtoa.
  campaign = removeFinishedRaiderCamps(loaded.campaign);
  // Häviön jälkeen matka jatkuu heräämisestä, vaikka sivu olisi ladattu kesken häivytyksen.
  const wake = wakeScene(campaign) ?? homecomingScene(campaign);
  if (wake && saveCampaign(campaign)) { location.replace(sceneUrl(location.href, wake.scene, true, wake.site).href); return; }
  campaign = withoutHomecoming(withoutWake(campaign));
  const generated = rebuildJourneyMap();
  campaign = advanceMarket(advanceHuntGrounds(campaign, journeyMap, generated.start), journeyMap, generated.start);
  const raidNews = stepFarmRaid();
  refreshMapFeature();
  ensureRevealed();
  saveCampaign(campaign);
  buildUi(root);
  // Hylätty tallennus kerrotaan pelaajalle: hiljainen uusi matka peittäisi tallennusvirheen.
  setMessage(loaded.rejected ? t("map.saveRejected") : raidNews ?? currentSiteMessage());
  renderMap();
  renderUi();
  // Poistuttiin polunsuusta: sankari astuu yhden ruudun polun suuntaan. Tukittu suunta ei tee mitään.
  if (sceneReturn?.exitDir) {
    const dir = EXIT_TO_MAP_DIR[sceneReturn.exitDir];
    if (moveOnMap(journeyMap, currentMapState(), dir).moved) move(dir, true);
  }
  if (!loaded.rejected) showSiteHints(sceneReturn?.revealedSiteIds ?? []);
  window.addEventListener("keydown", onKeyDown);
  if (shouldShowEnding(campaign)) openEnding();
  else openJourneyStart();
  (window as unknown as { __map: unknown }).__map = {
    get state() { return structuredClone(campaign); },
    /** Vain ylöspäin, jotta jo sijoitetut pisteet pysyvät voimassa. */
    raiseLevel(level: number) {
      const target = LEVEL_XP[level - 1];
      if (target === undefined || target <= campaign.player.xp) return false;
      const next = gainXp(campaign, target - campaign.player.xp);
      if (!saveCampaign(next)) return false;
      campaign = next;
      renderUi();
      return true;
    },
    /** Savutestit: markkinan aikataulu nyt ja sen paikka (null tauolla). */
    get market() {
      const { world } = campaign;
      return { ...marketAt(world.worldSeed, world.worldMinutes), site: world.siteInstances.find(({ kind }) => kind === "market") ?? null };
    },
    move,
    enterSite,
    sceneReturn,
    get route() { return mapUrl(location.href); },
    /** Savutestit: väijytyksen todennäköisyys tälle sivulataukselle (0..1); null palauttaa kertyvän arvon. */
    setAmbushChance(chance: number | null) { ambushChanceOverride = chance; },
    /** Arvontakelpoisen askeleen todennäköisyys, tai nolla suojajakson aikana. */
    get ambushChance() {
      return counterValue(campaign.engine, AMBUSH_COOLDOWN_COUNTER) > 0 ? 0 : ambushChanceOverride ?? ambushChance(campaign.engine);
    },
    /** Väijytyksen jälkeiset suojatut askeleet (0 = arvonta käytössä). */
    get ambushCooldown() { return counterValue(campaign.engine, AMBUSH_COOLDOWN_COUNTER); },
  };
}
