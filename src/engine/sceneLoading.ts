// Kohtauksen latausvaihe. Kuvaa ei piirretä kesken latauksen: mallit, varjostimet ja tekstuurit valmistellaan
// ensin, ja vasta sitten aloitusnappi avautuu. Näin ensimmäinen kuva ja vihollisten tulo eivät nykäise.
import * as THREE from "three";
import { Fighter, type FighterLook } from "../fighter";
import { t } from "../i18n";
import { modelLoads } from "../modelCache";
import { ARENA } from "../world";
import { $ } from "./dom";
import { g } from "./state";
import { camera, composer, renderer, scene, world } from "./view";

/** Kohtaus on valmis piirrettäväksi. */
export let sceneReady = false;
/** Vaiheiden päättymisajat (ms sivun alusta) ja avautumisen jälkeen alkaneet lataukset. Konsolissa `__game.loading`. */
const marks: Record<string, number> = {};
let loadsAtReady = 0;
export function sceneLoadingDebug() {
  return { ready: sceneReady, ...marks, models: modelLoads().started, late: sceneReady ? modelLoads().started - loadsAtReady : 0 };
}
const mark = (name: string) => { marks[name] = Math.round(performance.now()); };

/** Näin kauan (ms) yhtä vaihetta odotetaan: jumiutunut haku tai ajuri ei saa estää pelaamista. */
const PATIENCE = 45_000;
const within = (work: Promise<unknown>, ms = PATIENCE) => Promise.race([work, new Promise((done) => setTimeout(done, ms))]);

/** Antaa selaimelle vuoron. Viestikanava toimii täydellä nopeudella myös taustavälilehdessä. */
const breathe = () => new Promise<void>((done) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); done(); };
  port2.postMessage(0);
});

async function modelsIdle() {
  while (modelLoads().settled < modelLoads().started) await new Promise((done) => setTimeout(done, 20));
}

async function groundTextures() {
  while (!Object.values(world.groundTex).every((tex) => (tex as THREE.Texture).image)) await new Promise((done) => setTimeout(done, 20));
}

/** Tekstuurit näytönohjaimelle pienissä erissä, jotta sivu ei jähmety. */
async function uploadTextures() {
  const textures = new Set<THREE.Texture>();
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const material of [o.material].flat()) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture && value.version > 0 && value.image) textures.add(value);
      }
    }
  });
  let until = performance.now() + 10;
  for (const texture of textures) {
    renderer.initTexture(texture);
    if (performance.now() < until) continue;
    await breathe();
    until = performance.now() + 10;
  }
}

/** Yksi hahmo jokaista erilaista ulkonäköä kohden. */
function distinct(looks: readonly FighterLook[]) {
  // Pohjan soturin hansikkaat arvotaan vasta hänen tullessaan (enemyRoster.ts): yksi käsineellinen hakee nekin valmiiksi.
  const bare = looks.find((look) => look.character === "pohja" && look.gloves === undefined);
  const all: readonly FighterLook[] = bare ? [...looks, { ...bare, gloves: "brown" }] : looks;
  return [...new Map(all.map((look) => [JSON.stringify(look), look])).values()];
}

async function prepare(extras: readonly Fighter[], step: () => void) {
  await within(Promise.allSettled([world.ready, g.player.fighter.ready, ...extras.map((f) => f.ready)]).then(modelsIdle));
  await within(groundTextures(), 5_000);
  await breathe();   // viimeisenkin mallin odottajat ehtivät rakentaa hahmonsa
  mark("models");
  step();            // metsä ja kasvillisuus kootaan sankarin ympärille
  const target = renderer.getRenderTarget();
  // Varjostimen muoto riippuu piirtokohteesta, joten käännetään samaan kohteeseen kuin peli piirtää.
  renderer.setRenderTarget(composer.renderTarget1);
  const compiled = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(target);
  await within(compiled, 20_000);
  mark("shaders");
  await uploadTextures();
  mark("textures");
  // Ensimmäinen kuva vie geometrian ja varjokartan varjostimet näytönohjaimelle, kun aloitusikkuna on vielä edessä.
  composer.render();
  mark("frame");
}

/**
 * Aloittaa latausvaiheen. `cast` = kohtaamisen myöhemmin tulevat taistelijat: heidän mallinsa ladataan ja
 * valmistellaan etukäteen. `step` ajaa yhden pelin askeleen ilman piirtoa.
 */
export function initSceneLoading(cast: readonly FighterLook[], step: () => void) {
  // Unikohtaus ohjaa aloitusnappiaan itse (engine/dream.ts).
  if (ARENA === "dream") { sceneReady = true; return; }
  const button = $("startBtn") as HTMLButtonElement;
  const label = button.textContent;
  button.disabled = true;
  let percent = 0;
  const show = () => {
    const { started, settled } = modelLoads();
    // Uusia latauksia voi alkaa kesken: lukema ei silti laske.
    percent = Math.max(percent, Math.min(99, Math.round(95 * settled / Math.max(1, started))));
    button.textContent = t("start.preparing", { percent });
  };
  show();
  const timer = setInterval(show, 100);
  const extras = distinct(cast).map((look) => {
    const fighter = new Fighter(look);
    fighter.root.position.y = -200;   // maan alla; malli piirretään silti kerran, koska hahmoja ei rajata näkymään
    scene.add(fighter.root);
    return fighter;
  });
  void prepare(extras, step).catch((error) => console.error("Kohtauksen valmistelu epäonnistui", error)).finally(() => {
    for (const fighter of extras) { fighter.root.removeFromParent(); fighter.dispose(); }
    clearInterval(timer);
    loadsAtReady = modelLoads().started;
    sceneReady = true;
    button.textContent = label;
    button.disabled = false;
  });
}
