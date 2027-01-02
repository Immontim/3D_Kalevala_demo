import { initXpHud } from "./engine/hud";
// Nykyisen Three.js-pelin käynnistys. Moduuli ladataan dynaamisesti vain 3D-reitillä.
import { identifyDrummer } from "./map/storySites";
import { LOUHI_CAIRN_ID } from "./map/sites";
import type { AppRoute } from "./app/route";
import { VERSION } from "./version";
import { $ } from "./engine/dom";
import { arrivalCampaign, initView } from "./engine/view";
import { initEffects } from "./engine/effects";
import { spawnMarketGuards } from "./engine/marketGuards";
import { PLAYER_LOOK, refreshCampaignStats, spawnHero } from "./engine/hero";
import { initInput } from "./engine/input";
import { frame, initLoop, simulate } from "./engine/loop";
import { initPauseMenu } from "./ui/pauseMenu";
import { loadSavedTuning } from "./tuning";
import { skirmish } from "./engine/skirmish";
import { cairnfieldVisit, muoriVisit, lakeFarmVisit, lakeruinVisit, lakesideVisit, marketVisit, smithyVisit, visit, wildsVisit, eskerVisit, rotkoVisit } from "./engine/encounter";
import { rotkoPickables } from "./engine/bear";
import { initSceneLoading } from "./engine/sceneLoading";
import { dreamVisit, prepareDream } from "./engine/dream";
import { herbBogPickables, herbBogVisit } from "./engine/herbBog";
import { configureHome, homePickables, homeVisit } from "./engine/homeVisit";
import { sageHomeVisit } from "./engine/sageLesson";
import { ARENA, ARENA_PEACEFUL, preloadSceneLife, cairnState, marketState, raiderCampState, sceneLoadout, setMarketDisplayStock, setSiteInstance, siteInstance, yardState } from "./world";
import { g } from "./engine/state";
import { initStartMenu } from "./ui/startMenu";
import { initDebug } from "./debug";
import { combatLoadout, gloveColour, setSwordLook, type CampaignState } from "./map/campaign";
import { CAMPAIGN_STORE, saveCampaign } from "./map/storage";
import { heroModelOptions, sceneKind } from "./app/route";
import {
  campaignSatiety,
  configureMapToSceneTransition,
  createMapToSceneTransition,
} from "./map/transition";
import { mercyPickables } from "./engine/mercyLoot";
import { configureSceneItems, setPickableSource } from "./engine/sceneItems";
import { huntPickables, initHunt } from "./engine/hunt";
import { campaignStore, initCampaignStore, worldRuntime } from "./engine/store";
import { initWorldConsole } from "./engine/worldConsole";
import { initDialogue } from "./engine/dialogue";
import { configureLouhiEncounter, louhiEncounter } from "./engine/louhi";
import { ambush, ambushCorpsePickables, ambushExitMapDir, configureAmbush, setAmbushCorpseLootHandler } from "./engine/ambush";
import { setExitMapDir } from "./engine/exit";
import { configureFinalCamp, finalCamp, finalCampPickables } from "./engine/finalCamp";
import { configureHomecoming, initHomecomingMenu } from "./engine/homecoming";
import { configureWake, initWakeMenu, pendingWakeUrl } from "./engine/wake";
import { initLoot, openAmbushLoot } from "./engine/loot";
import { sellerStock } from "./marketTradeStock";
import { marketAt, marketGuests } from "./map/marketSeason";
import { configureRaiderCamp, raiderCamp, raiderCampPickables } from "./engine/raiderCamp";
import { configureMerchant, merchantEncounter } from "./engine/merchant";
import { createMerchantTrade } from "./merchantTrade";
import { farmRaid, farmRuinsVisit } from "./engine/farmRaid";
import { FATHER_STATES, withFatherState } from "./map/homeFather";
import { farmRaidPhase, markFarmVisited } from "./map/farmRaid";

export function initScene3d(route: Extract<AppRoute, { mode: "scene" }>) {
  document.body.classList.add("mode-scene");
  document.body.classList.toggle("from-map", route.returnToMap);
  document.body.classList.toggle("dream-path", route.scene === "dream");
  $("ver").textContent = VERSION;
  // Savutesti `?scene=home&father=covered|taken|scattered|buried`: kotiranta halutussa tilassa, mitään ei tallenneta.
  const father = route.scene === "home" && !route.returnToMap
    ? FATHER_STATES.find((id) => id === new URLSearchParams(location.search).get("father")) : undefined;
  // Suora sienireitti alkaa aina ennen poimintoja. Se ei kirjoita kampanjaan.
  const practice = route.scene === "ambush" && !route.returnToMap && new URLSearchParams(location.search).get("mercy") === "1";
  const dreamHerbs = route.scene === "herbbog" && !route.returnToMap && new URLSearchParams(location.search).get("dreamHerbs") === "1";
  const campaign = father ? withFatherState(arrivalCampaign, father) : dreamHerbs ? {
    ...arrivalCampaign, engine: { ...arrivalCampaign.engine, flags: {
      ...arrivalCampaign.engine.flags, "dream.asked": true, "dream.viper": false, "dream.slain": false, "dream.mushrooms": false,
    } },
  } : arrivalCampaign;
  const wakeUrl = pendingWakeUrl(campaign, route);
  if (wakeUrl) { location.replace(wakeUrl); return; }
  configureWake(campaign, route);
  configureHomecoming(campaign, route);
  configureFinalCamp(campaign);
  if (route.scene === "market" && !route.returnToMap) {
    // Suorakin markkina-URL tarvitsee saman siemenen uudelleenlatauksen jälkeen.
    try { if (localStorage.getItem(CAMPAIGN_STORE) === null) saveCampaign(campaign); } catch { /* esikatselu toimii myös ilman tallennusta */ }
  }
  const satiety = campaignSatiety(campaign.player);
  const kind = sceneKind(route.scene, route.site);
  const merchant = route.scene === "ambush" && kind === "friendly";
  const mapTransition = route.returnToMap
    ? createMapToSceneTransition(route.scene, kind, satiety)
    : null;
  configureMapToSceneTransition(mapTransition);
  const loadout = combatLoadout(campaign.player.equipment);
  if (!loadout) throw new Error("Kampanjan varusteyhdistelmää ei voi tuoda 3D-kohtaukseen.");
  PLAYER_LOOK.loadout = sceneLoadout(loadout);
  setSwordLook(PLAYER_LOOK, campaign.player.equipment);
  PLAYER_LOOK.female = campaign.player.gender === "female";
  const query = new URLSearchParams(location.search);
  Object.assign(PLAYER_LOOK, heroModelOptions(query));
  PLAYER_LOOK.helmet = campaign.player.equipment.head === "iron_helmet";
  PLAYER_LOOK.ringMail = campaign.player.equipment.torso !== null;
  PLAYER_LOOK.fineMail = campaign.player.equipment.torso === "fine_ring_mail";
  PLAYER_LOOK.greaves = campaign.player.equipment.legs === "iron_greaves";
  PLAYER_LOOK.shoes = campaign.player.equipment.feet !== null;
  PLAYER_LOOK.gloves = gloveColour(campaign.player.equipment);
  loadSavedTuning(); // ennen kuin yhtään hahmoa luodaan
  // Pihakohtaus saa instanssinsa parametrit (esinetunnisteet, jousineito) kampanjasta ennen rakentamista.
  if (route.scene === "yard") {
    const instance = campaign.world.siteInstances.find((entry) => entry.id === (route.site ?? "yard"));
    setSiteInstance(instance ? { id: instance.id, archer: instance.archer } : { id: "yard", archer: true });
  }
  // Louhi seisoo vain omalla kalmistollaan; suoraan avattu kalmisto (ei `site`-parametria) on hänen.
  cairnState.louhiHere = (route.site ?? LOUHI_CAIRN_ID) === LOUHI_CAIRN_ID;
  cairnState.louhiBanished = campaign.engine.flags["louhi.banished"] === true;
  configureLouhiEncounter(cairnState.louhiHere && !cairnState.louhiBanished);
  yardState.archerHealed = campaign.engine.flags["archer.healed"] === true;
  yardState.archerDead = campaign.engine.flags["archer.dead"] === true;
  yardState.archerWounded = campaign.engine.flags["archer.wounded"] === true;
  yardState.urhoSwordGiven = campaign.engine.flags["urho.swordGiven"] === true;
  yardState.urhoDead = campaign.engine.flags["urho.dead"] === true;
  yardState.isantaDead = campaign.engine.flags["isanta.dead"] === true;
  marketState.urho = !yardState.urhoDead;
  if (route.scene === "yard") {
    const phase = farmRaidPhase(campaign);
    yardState.neighborHere = siteInstance.archer && phase === "lost";
    if (!siteInstance.archer) yardState.raid = phase;
    // Savutestit suoraan avatussa kohtauksessa: `&raid=attack|won|lost`, `&sword=1`, `&isanta=1`.
    yardState.isantaHome = !route.returnToMap && query.get("isanta") === "1";
    const raid = query.get("raid");
    if (!route.returnToMap && (raid === "attack" || raid === "won" || raid === "lost")) {
      setSiteInstance({ id: siteInstance.archer ? "yard-b" : siteInstance.id, archer: false });
      yardState.neighborHere = false;
      yardState.raid = raid;
      yardState.urhoSwordGiven = query.get("sword") === "1";
      yardState.isantaDead = raid === "lost";
      yardState.urhoDead = raid === "lost" && !yardState.urhoSwordGiven;
    }
  }
  if (route.scene === "market") {
    const guests = marketGuests(campaign.world.worldSeed, marketAt(campaign.world.worldSeed, campaign.world.worldMinutes).round);
    // Savutestit: `&guests=all` tuo kaikki satunnaiset kävijät suoraan avattuun kohtaukseen.
    marketState.guests = !route.returnToMap && query.get("guests") === "all"
      ? { ...guests, peddlers: 2, apprentice: true, man: true, woman: true } : guests;
    // Talojen miehet tulevat vartioon, kun hyökkäys maatilalle on ohi, päättyi se miten tahansa. Savutesti: `&raid=won|lost`.
    const phase = !route.returnToMap && query.get("raid") || farmRaidPhase(campaign);
    marketState.guards = phase === "won" || phase === "lost";
  }
  configureRaiderCamp(route.scene === "clearing" ? route.site : null, campaign);
  // Väijytys: siemen ja kulkusuunta tunnisteesta; polunsuiden karttasuunta kulkusuunnasta.
  if (route.scene === "ambush") {
    configureAmbush(route.site);
    setExitMapDir(ambushExitMapDir);
  }
  if (merchant) configureMerchant(route.site);
  if (route.scene === "home") configureHome(campaign);
  preloadSceneLife();
  initView();
  initCampaignStore(campaign, practice || father || dreamHerbs || (route.scene === "dream" && !route.returnToMap) ? () => true : saveCampaign, route.returnToMap && !!route.site);
  if (route.scene === "market" || route.scene === "smithy") {
    const refreshMarketDisplay = (state: CampaignState) => setMarketDisplayStock({
      smith: sellerStock(state, "smith"),
      trader: sellerStock(state, "trader"),
      housewife: sellerStock(state, "housewife"),
      maid: sellerStock(state, "maid"),
      forge: sellerStock(state, "forge"),
    });
    refreshMarketDisplay(campaign);
    campaignStore().subscribe((next, previous) => {
      if (next.marketStock !== previous.marketStock) refreshMarketDisplay(next);
    });
  }
  configureSceneItems();
  initEffects();
  spawnHero();
  spawnMarketGuards();
  initXpHud();
  campaignStore().subscribe((next, previous) => {
    if (next.player.xp !== previous.player.xp || next.player.attributes !== previous.player.attributes
      || next.player.satiety !== previous.player.satiety || next.player.effects !== previous.player.effects
      || next.world.worldMinutes !== previous.world.worldMinutes) refreshCampaignStats();
  });
  initHunt();
  setAmbushCorpseLootHandler(openAmbushLoot);
  setPickableSource(() => [...huntPickables(), ...mercyPickables(), ...ambushCorpsePickables(), ...raiderCampPickables(), ...(ARENA === "raidercamp" ? finalCampPickables() : ARENA === "rotko" ? rotkoPickables() : ARENA === "home" ? homePickables() : ARENA === "herbbog" ? herbBogPickables() : [])]);
  g.encounter = raiderCampState.active ? raiderCamp
    : merchant ? merchantEncounter
    : ARENA === "yard" && yardState.raid === "attack" ? farmRaid
    : ARENA === "yard" && yardState.raid === "lost" ? farmRuinsVisit
    : ARENA === "ambush" ? ambush
    : ARENA === "raidercamp" ? finalCamp
    : !ARENA_PEACEFUL ? skirmish
    : ARENA === "lakeside" ? lakesideVisit
      : ARENA === "lakeruin" ? lakeruinVisit
        : ARENA === "cairnfield" && cairnState.louhiHere && !cairnState.louhiBanished ? louhiEncounter
          : ARENA === "cairnfield" ? cairnfieldVisit
            : ARENA === "smithy" ? smithyVisit
              : ARENA === "wilds" ? wildsVisit
              : ARENA === "esker" ? eskerVisit
              : ARENA === "rotko" ? rotkoVisit
                : ARENA === "market" ? marketVisit
                : ARENA === "sagehome" ? sageHomeVisit
                : ARENA === "lakefarm" ? lakeFarmVisit
                : ARENA === "home" ? homeVisit
                : ARENA === "muori" ? muoriVisit
                : ARENA === "herbbog" ? herbBogVisit : ARENA === "dream" ? dreamVisit : visit;
  initInput();
  initLoot();
  initDialogue(merchant ? createMerchantTrade(route.site) : null);
  initPauseMenu();
  initLoop();
  initStartMenu({ returnToMap: route.returnToMap, scene: route.scene, site: route.site });
  prepareDream();
  initWakeMenu();
  initHomecomingMenu();
  initSceneLoading(g.encounter.cast?.() ?? [], () => simulate(1 / 60));
  initDebug();
  initWorldConsole();
  if (route.returnToMap && ARENA === "cairnfield" && cairnState.louhiHere) campaignStore().update(identifyDrummer);
  worldRuntime().post({ type: "scene.entered", sceneId: ARENA });
  if (route.returnToMap && ARENA === "yard" && !siteInstance.archer) campaignStore().update(markFarmVisited);
  requestAnimationFrame(frame);
}
