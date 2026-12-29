# Agent handoff — 3D Kalevala

Pelikoodi ja integraatio. Mallit [Blender-handoffissa](BLENDER_HANDOFF.md).

## Nykytila

2026-12-29 · pohja 6d8868f · codex/framed-video (commit: git log -1 -- src/playVideo.ts).
Tarkista merge: git merge-base --is-ancestor codex/framed-video origin/main.
Yhteinen playVideo valmis, ei deployattu. @Browser erillinen alkuvideotesti 3429×848 ja 1280×720 OK,
ohitus toimii. FPS mittaamatta. bun install --frozen-lockfile, bun run test --maxWorkers=4 (1316),
bun run lint, bunx tsc --noEmit ja bun run build OK. Seuraavaksi tarkista siirtymä kotirantaan koko pelissä.
Uusia videoita ei tilata ilman omistajan lupaa.

2026-12-29 · pohja d090e65 · codex/veren-sanat (commit: git log -1 -- src/healingText.ts).
Tarkista merge: git merge-base --is-ancestor codex/veren-sanat origin/main.
Suomen dialogi valmis, ei deployattu eikä käsin testattu. Raja piirretään vain tekstissä.
bun run test --maxWorkers=4 (1309), bunx tsc --noEmit, bun run lint ja bun run build OK.
Seuraavaksi tarkista pitkien repliikkien mahtuminen peliin. Uutta animaatiota ei aloiteta.

2026-12-29 · pohja `origin/main` `1fb94db` · `claude/maatilan-hyokkays`, commit `git log -1 -- src/version.ts`.
Tarkista merge: `git merge-base --is-ancestor claude/maatilan-hyokkays origin/main`.

- **Isän saatto v10.38.01.** Koodi valmis, ei deployattu, omistaja ei ole testannut. `bun run test --maxWorkers=4` (1316),
  `bunx tsc --noEmit`, `bun run lint`, `bun run build` OK. Selaimessa ajettu koko saatto ja katsottu pihan tilat.
  `__game.renderBench` 1024 × 768: piha 126 FPS, palava rovio 120+. Katsomatta: naissankari, englanti, muorin puhe 3D:ssä.
  - Tila `map/homeFather.ts` (`fatherState`: covered/taken/scattered/buried), säännöt `world/homeDialogue.ts`, tekstit `burialText.ts`.
    Kello alkaa kodista lähdöstä (`home.leftAt`); vanhassa tallennuksessa seuraavasta 3D-käynnistä. Riekaleet poistaa vasta lähtö.
  - Kulku `engine/burial.ts`: keräily alkaa itsestään kotiin tultua (`homeState.rite`), mitään ei tallenneta ennen aamua. `homeBurial` (`world.ts`) rakennetaan latauksessa vain, kun
    saatto on tarjolla, jotta valojen määrä ei muutu. Rovion liekit (`pyre`) peittävät taustan, muut tulet ovat additiivisia.
  - Laulu `burial` on `SONGS`issa mutta ei laulupaikoissa. `SongLesson.done` = laulu ilman opettajaa.
  - Savutesti `?scene=home&father=covered|taken|scattered|buried` (ei tallenna), `__game.burial()`.
- **Maatilan hyökkäys v10.37.00.** Omistaja ei ole testannut. Katsomatta: naissankari, englanti.
  - Aikataulu ja arpa `map/farmRaid.ts`, arpa vasta kun `farm.visited`. Varoitukset `world/raidWarning.ts`.
  - Taistelu ja Kourasen käynti `engine/farmRaid.ts` (`DEFENCE`). Pelaajan jäädessä sivuun puolustajat häviävät noin 8/10.
    Lähtö kesken = tila menetetty. Kouraseen ei voi osua. Palo rakennetaan `buildFarmFires()`issa mallien latauduttua,
    koska `world.ts` ajetaan ennen tallennuksen lukua. Isännän keihäsotteet `ELDER_HOLD` (paksu liivi).
  - Savutesti `?scene=yard&raid=attack|won|lost&sword=1&raiders=N&isanta=1`, `__game.farmRaid`.
- **Polkujen eläimet v10.36.00.** `engine/pathWildlife.ts`. Pako ja saaliin keruu käsin testaamatta. Polun kyy ei muuta suon lippuja.

- **Three.js 0.188 (v10.32.01).** `ambientReflection.ts` poistaa `HemisphereLight`in heijastuksen sävyttimestä, jotta valaistus
  pysyy ennallaan (testi vahtii). `updateWorldMatrix`in korvaava metodi välittää `force`n ja palautusarvon (`HalfBone`).

- **Pääleiri, Kouranen, Vihan Vimma ja siskon pelastus v10.32.00.** Omistajasta helpompi kuin Louhi;
  v10.33.00:n kovennettua vaikeutta ei ole pelattu.
  Suunnitelma ja päätökset [FINAL_CAMP.md](FINAL_CAMP.md). Kohtaus `raidercamp` (`raiderCampLayout.ts`), kulku `finalCamp.ts`
  (puhdas tilakone) + `engine/finalCamp.ts`, tietäjä `kouranenFire.ts`, `kouranenSong.ts`, `engine/kouranen.ts`, `fireRun.ts`,
  loppu `map/homecoming.ts` + `engine/homecoming.ts`, tekstit `finalCampText.ts`. Liput `camp.awake`, `camp.cleared`,
  `final.homecoming`. Vihjeleirit ovat yhä `clearing`. `ai.guide` = reitti esteiden ohi, `ai.caster` = oma toiminta,
  `ai.flee` = väistö. Älä vaihda nuotion `light.visible`-arvoa (varjostimet käännetään uudelleen): käytä `campFireStrength`iä.
  Debug `__game.camp` (`state`, `down("gate")`, `fire()`, `long()`). Katsomatta: naissankari ja englanti.
- **Kirousten poisto** `world/curseDialogue.ts`, `engine/curseRite.ts`. Omistaja ei ole testannut.
- **Kaatuminen ja herääminen v10.30.00.** Omistaja ei ole testannut. Säännöt `map/defeat.ts` (`applyDefeat` = yksi tallennus),
  tila `CampaignState.wake` ja `stolenGear`, 3D `engine/defeat.ts` ja `engine/wake.ts`, puhe `world/wakeDialogue.ts`.
  Suora avaus ilman `return=map&site=` jää uusintayritykseen (R).
- **Hiivintä v10.26.00** Omistajan testi puuttuu. Rinteet ja naishahmon helma katsomatta.
- **Taistelu** Omistajan testi puuttuu. [Iskut](HERO_2_HANDOFF.md#pisto-ja-sivuisku) ja
  [taisteluaskel](HERO_2_HANDOFF.md#taisteluaskel). `foeDistance` ei huomioi karhua, sikaa eikä Louhea.
- **Muorin sydänliemi ja Karvakorvan kaveri.** Omistaja ei ole testannut. `herbs.freshTea` on eri lippu kuin suolaulun
  `herbs.marshTea` (`herbNeeds.ts`). Kyyn voi poimia vain, kun muori odottaa sitä.
- **Vaatteet** Omistajan testi puuttuu. [Kylä ja matkaväki](VILLAGE_DRESS_GOAL.md#tulokset),
  [Pohja](POHJA_WARRIORS.md#vaatteet-v101700). Naiset eivät saa laulaa kädet levällään.

- **Louhen taistelu ja manan laulu v10.16.00** (`?scene=cairnfield`). Omistaja ei ole testannut.
  - Kulku `engine/louhi.ts` + `louhiMove.ts` (`LOUHI_POST`), rytmi `louhiEncounter.ts` (`tick.gameNow`),
    säe `witchVerseLogic.ts` + `engine/witchVerse.ts`, keho `clipVillager.ts`.
  - Manan laulu `manaSong.ts` (puhdas) + `engine/manaVerses.ts`: soturien kaaduttua kädet leviävät 2,8 s. Jos
    `song.sleep.learned`, Pohjolan uni aukeaa ilman laulun voimaa ja etäisyysrajaa, seassa 4 Louhen riimua. Muuten tai
    hävittyä 8 säettä à 1,8 s (pelin aikaa); pako polunsuusta, muuten kuolema ja `pohja_breath`.
  - Louhen riimuun osuminen vie seuraavan oman riimun (`stolenNote`). Koukut `songPattern`, `songListener`, `songBlocked`,
    `onPlayerSongEnd` (`engine/encounter.ts`). Bonusriimut (`bonusPower`) eivät ole vielä missään kohtaamisessa.
  - Savutesti `__game.louhi` (`state`, `body`, `provoke()`, `drum()`, `act("mana")`), `__game.beat(rata)`,
    `__game.view(...)`; taustapaneelissa `autoPause(false)` ja `tick(n)`. `louhi.banished` jää tallennukseen: nollaa ennen uutta koetta.
  - Suolaulun rummutus ja riimuvitjan lausahdus soivat pelin tilan tahdissa (`audio.ts` `follow`, `loop.ts`). `shaman-drum.mp3`
    on `bogCastSeconds`in mittainen, `chantSeconds` = lausahdusten kesto iskuun: vaihda äänite ja luku yhdessä.
    Lausahdus kulkee reaaliajassa, isku ja vitja pelin ajassa. Rummuniskun ja laulurummun lisenssit vahvistamatta (`CREDITS.md`).
- **Laulun pystyradat v10.27.00 ja rumpu v10.35.00.** Omistaja ei ole testannut. `songLogic.ts`, `engine/song.ts`.
  `SONG.drumLength` pidetään riimuvälin ja parien välin välissä (testi). Rata 0 = vasen, 1 = oikea. `HERO_SHIFT` seuraa
  laulukameraa. Kokeilu `__game.songPattern({ own, rival, bonus })`.
- **Taistelun äänet** `combatSounds.ts`, `tools/combat-sounds.py <ffmpeg>`. Kuuntelutesti avoinna.
- **Uuden matkan alku, vaiheet 1–4 (v10.09–v10.12).** Omistaja ei ole testannut. Paikat
  `home`, `muori` ja `herbbog` vain uudella matkalla (`placement.ts`, `withHome`). `generator.start` on yhä sijoittelun
  ankkuri, mutta sankari aloittaa kotirannasta. Kartalla ensin `map/backgroundChoice.ts`, sitten `map/journeyIntro.ts`.
  - `home` = `RUIN` + `HOME`-erot (`homeProps.ts`), saapuminen veneellä. Jäljet ovat dialogeja (`world/homeDialogue.ts`)
    ja katsekohteita (`engine/homeVisit.ts`). Veneen ura `shoreMarks.ts`, merkki kuusessa `HOME_TREE`.
    Kätkö on 6 paikan säilö (`map/homeCache.ts`). `npc.leftBehind isa` paljastaa muorin. Muori ei nimeä nokimerkin tekijää.
    `@nearestYard` = muoria lähin vanha talo. `CABIN` on kotona leveämpi (`koti_palanut`),
    muorin kodalla on kaksi estettä (`MUORI_HOUSE`, `MUORI_PORCH`).
  - Taustat `map/background.ts`, tekstit `backgroundText.ts`.
  - [Suomenkielinen alkuvideo](../assets/video/intro-fi.mp4) käytössä taustavalinnan jälkeen ([maksulliset otokset](OPENING_MEDIA.md) vain omistajan luvalla). Englanniksi tekstialustus.
  - Suolaulu: `song.bog.unknown` = ei osata; puuttuva lippu = osataan (vanhat matkat). Oppiminen asettaa sen epätodeksi.
  - Yrttisuo `?scene=herbbog`: `herbBogLayout.ts`, väijytyssuon maasto (`PATH_SCENERY`, `POOLS`). Kyy `hunt/viper.ts` +
    `engine/herbBog.ts`, debug `__game.viper`. Rohdot ovat lippuja `herbs.*`, eivät tavaroita.
- [Hero 2.0 ja kilpitorjunta](HERO_2_HANDOFF.md). `hero=1` alkuperäinen. Säilytä otteiden C_Skin-raja
  y < 1,2 m ja kypärän Hero_scalp-piilotus. Kilpi jää metsästyksessä pois.
- **Markkina** `map/marketSeason.ts` arpoo aukiolon, viiveet ja vieraat siemenestä.
  `marketSite.ts` advanceMarket siirtää karttasiirron jälkeen, world.market säilyttää kierroksen ja ruudun.
  siteInstances vain auki ollessa. marketReserve varaa vanhan rannan. Käytä journeyFeaturea.
  `world/marketNews.ts` auki, ei kuultu, puoli tai koko kuunkierto. Polun kauppias vasta leirivoiton jälkeen.
  marketGuestDialogue, marketNewsText, travellerOutfit, {days} sanana. `?scene=market&guests=all`, __map.market.
- **Koivuranta** `?scene=lakefarm`, lakeFarmLayout, lakeFarmProps, folkOutfit, lakeFarmDialogue,
  lakefarm.*. placeLakeFarmInstance viimeisenä omasta virrastaan myös vanhaan matkaan. Sarvet ilman mallia.
- **Palautuminen** `combat.ts` hpTick 1/s (`COMBAT.hpRegen`, `hpRegenDelay`), viive 3 s, vain sankari. `Encounter.noShieldRest` estää
  kilven palautumisen aaltojen välissä.
- **Rotko ja karhu** [integraatio](ROTKO_INTEGRATION.md). Debug `__game.bear`, `hurtBear`, `resetBear`.
  Kätkö `rotko-cache:<siemen>:loot:<i>`.
- **Kehitys** `progression.ts` johtaa XP:stä tasot 1–8 ja vapaat pisteet. Vahvistettu jako on pysyvä.
  Debug `__map.raiseLevel`, `__game.raiseLevel`.
- **Tietäjät ja urhon miekkalahja.** Ensimmäinen tietäjäkäynti lukitsee `healing.assigned` /
  `healing.lakesideSalt` (toinen pyytää sarvet, toinen `salt_pouch`in); maksut `sage.healPaid` / `sagehome.healPaid`,
  `song.heal.learned` yhteinen. Haavakysymys vaatii haavan ja `archer.helpHeard` / `emanta.healerDirected`.
  `urho.swordGiven`: kerran ylimääräinen tavallinen miekka; vihje sagehome → market (jos auki ja tiedossa) → smithy.
  Juonikaavio `docs/QUEST_JOURNAL.md`.
- **Pelastuskohtaamiset** v10.08.00. 35 % vihamielisistä, pari ja kauppias tasan. `engine/rescueScene.ts`,
  aina kaksi soturia. Havainto 20 m (laaja 34 m), vähintään 2,2 s. `engine/allies.ts`, `AllyMind`,
  `shouldFightAlly`, `onAllyDown`. Sankarin iskut ja nuolet eivät osu autettaviin.
  - `engine/couple.ts`, `coupleCombat.ts`. Puolustus tai pako siemenestä 50/50. Mies sitoo soturit (`holdsFoes`, alle 5 m):
    vain sankarin osuma kääntää. Kauppiaalla läheisyys (2,8 m) kääntää yhä. XP +20 kummastakin pelastetusta.
    - `engine/trader.ts`, `allyCombat.ts`, `merchantLook.ts`, `traderDialogue.ts`. Ei jousta.
    `STAFF_GUARD` ei kulu, `windupHandicap` +0,23 s. Kaatuneen kontti 1/3 (100). Pelastus +40 XP.
  - Kaadot ja pelastetut: `map/battleTally.ts` (`defeated.*`, `rescued.*`), kirjaus `enemyDown`issa. `Encounter.bystander` = ei sankarin ansiota.
  - Debug `__game.couple`, `__game.trader`,
    `?scene=ambush&site=couple-7-n` (puolustus), `couple-2-n` (pako), `trader-19-n`.
- **Kesäsää.** `world/summer.ts` johtaa sään, märkyyden ja kellon kampanjasta. `summerLighting.ts` ja
  `summerRain.ts` piirtävät 3D:n. Sateen kuuntelutesti avoinna.
  v10.26.01: vesimateriaalit kulkevat `dimSunGlint`in kautta (vain aurinko himmenee, nuotio ei); uusi vesipinta tarvitsee
  saman. `siteEnvironment` pitää Louhen kalmiston (`cairnfield`) aina sumussa, ei `cairn-b`:tä. Omistaja ei ole testannut.
  Testi `?scene=yard&weather=rain&hour=14`, lisäksi `mist=1`, `wet=1`, `shade=0..1`.
- **Ranta ja kannas** `ambushWide.ts`, `ambushLandscape.ts`, `world.ts` → `LAYOUT`. `sideWaterAt`
  huomioi viereiset vedet (ei jokia). `Ai.lurk` 24 m tai sankarin osuma/laukaus.
  Polku ja penkka (`banks`) jatkuvat `WIDE_TRAIL_END`iin (126 m, polkumaskin raja 128 m), kulkualue 58 m:iin.
  `?scene=ambush&site=ambush-1-n-shore-r` (myös `-isthmus-l`, `-bog`), `__game.placePlayer(x, z)`.
- **Apajat** (`hunt/spawns.ts`). Metsä-GLB:n muuttuessa tarkista `birds.ts`:n runkopisteet (`__world.birds.list`).
- **Tehtäväloki** (`world/questJournal.ts`, `docs/QUEST_JOURNAL.md`). Juoniketjut odottavat pelitestiä.
  3D:n kohdepainike käyttää tavallista lähtösääntöä. Se voi tappaa parantamatta jätetyn jousineidon.
- **Jousiryhmän yhteistyö.** `archerSupport.ts`: 3 laukausta, enintään 10 s, purku lähitaistelijalle 5,2 m:stä.
  `enemyBow.ts` väistää toverit, mutta lentävä nuoli voi osua heihin.
- **Polun kauppias:** `ambush`-maasto `merchant-...`-tunnisteella, väijytysten suojajakso; neidon haavaan lasketaan
  vain vihamieliset. `world/merchantDialogue.ts`, `merchantAdvice.ts`, `merchantTrade.ts` (varasto käyntisiemenestä).
  Savutesti: `?scene=ambush&return=map&site=merchant-42-e-esker`, `__game.merchant`.
- **Tietäjän koti `sagehome`:** `sageRite.ts`, `engine/sageLesson.ts`, `seatMotion.ts`, `folkSeat.ts`;
  `placeSageHomeInstance` viimeisenä omasta virrastaan. Savutesti: `__world.sage.rite()`.
- **Vainolaisvihjeet:** `map/storySites.ts`, `engine/raiderCamp.ts`; `raider-first/second` = `clearing` +
  kahden soturin Encounter, ei kampanjavoittoa. `raiders.*` tallentaa antajan, arvan, tyhjän käynnin ja voiton;
  `removeFinishedRaiderCamps` poistaa käydyn tyhjän ja ryöstetyn voitetun leirin. 3D tunnistaa leirin lipuista.
  Harjun `hunt-healing` takaa uroksen; uusi sarviretki tietäjältä. Neito: `archer.wounded` kolmannesta
  polkuväijytyksestä, `song.heal.learned` jommankumman tietäjän vastikkeen ja oppitunnin jälkeen.
- **Vaihtokauppa.** `marketTrade.ts` (arvio ja vaihto `CampaignStore`n kautta), `marketTradeStock.ts` (siemenestä,
  uusi varasto joka markkinalle, pajan nuolet ja 2 kilpeä 30 päivän jaksoissa). Tinkimissieto 2 hylkäystä ja porttikielto
  nollautuvat seuraavalla markkinalla. Repliikit `marketTradeLines.ts`.
  `smith` varaa paidalle kaksi ehjää rengasta tai palojen kanssa 2¼ ennen tinkimistä. Hansikkaat käyvät hänelle ja `trader`ille.
- **Väijytykset** ambushMapStep tallentaa chanceSteps ja cooldown, rollPathEncounter lajin (ambush.afterSpecial).
  ambushTerrain.ts ja AMBUSH_SCENERY, vanha tunniste → metsäpolku.
  Debug `__map.ambushChance`, `__map.setAmbushChance(1)`.
- **Uusi kohtaus tarvitsee `world.ts`:n kohtausketjuun oman haaran** (muuten pihan aita tulee mukaan).
- **Sepän paja (`smithyLayout.ts`, `smithyLife.ts`).** Käynti arpoo kokoonpanon. Paljemorphit ja kisällin IK lukevat
  samaa `actionTime`-kelloa.
- **Villisika** `hunt/boar.ts`, `engine/boars.ts`, luvut `BOAR`. `g.danger` kumoaa `heroAtPeace`n. Lukitus ei tunne sikaa.
- **Piha (`content.ts`, `world.ts`, `yardLife.ts`).** Neito terveenä/parannettuna seisoo, haavoittuneena
  makaa vuoteella. `housewifeDialogue(npc)` (`emanta`, `emanta_b`): huhu, kuukausittainen
  apaja, tervehdykset `meetingRules`; ruoka `householdFood`/`theftRule` (`world/instances.ts`).
- **Kohtausmalli (`src/sceneLayout.ts`, puhdas).** `SceneLayout`: kuljettava monikulmio `bounds`, `arena`
  ja polunsuut `exits` (`mapDir`); kuljettava = monikulmio tai polunsuun käytävä, rajaus `clampToWalkable`.
  Konventio: 3D:n −z = pohjoinen, +x = itä.
- **Polunsuusta poistuminen (`src/engine/exit.ts`).** 1 s:n häivytys; kuolema tai paluu peruu. `?return=map`:
  `postLeftBehind` → `returnToMap(scene, mapDir)` → kartta astuu ruudun `exitDir`iin. `__game.exitState()`.
- **Metsä ja kamera.** `Forest` vaihtaa lähimallit `forest_lod.glb`:hen Bayer-kaistalla (`nearR` 48,
  erämaa 38; `farR` 135). Kamera vetäytyy rungon eteen; `foliageFade.ts` häivyttää lähilehvästöä.
  Debug: `__world.forest`, `__world.forestNear(r)`, `__game.drawLoad()`.
- **Louhen yhteenotto ja karkotus.** Haaste tai Pohjolan unen 2.–3. riimu kutsuu kerran kaksi soturia; Louhi on
  vahingoittumaton, suolaulu 10 m:n sisältä. Pohjolan uni taistelussa ≤ 6 m → `song.performed` → `louhi.banished`.
  Toiminnat `idle|sing|hit|drum|mana`.
- **Maailmamoottori v0 (V2), `src/world/`**, Three.js- ja DOM-vapaa: `registry.ts` (liput, laskurit;
  **uusi lippu lisätään tänne**), `conditions.ts`, `effects.ts` (atominen, ei koske `worldMinutes`iä;
  UI-toimet `OutAction`eina), `engine.ts` (`postEvent`; ei ajastimia eikä ketjureaktioita), `content.ts`
  (**pelin oikea data**). Jokaisella säännöllä ja dialogilla pakollinen `intent`. Konsoli `__world`:
  `flags`, `counters`, `post`, `explain`, `describe()`, `items`. Dialogi 3D:ssä `engine/dialogue.ts`.
- **3D-esineet.** `sceneInteraction.ts`: Käytä-ele lukitsee katseakselin kohteen (≤ 2,8 m). Pysyvän oton tallennus edeltää 3D-poistoa. `CampaignWorld.sceneItems` säilyttää otot, varkaudet ja
  `allowed|theft`-poikkeamat.
- **Rauhan kävely ja eleet** (`fighter.ts`, `interact.ts`, `engine/{hero,melee,animate}.ts`): rauhassa
  (`heroAtPeace`) iskunappi = `talk`, torjuntanappi = `use`; eleet ovat `gesturePose()`-avainkehyksiä ja
  vaikutus ratkeaa `gestureEffect`issä (`TALK_ZONE` 2,3 m / ±60°). Puhuteltava väki `world.ts`:n `solid()`ista.
- **lakeside / lakeruin** Syvä vesi estää kulun. Tietäjä padalla, ovella tai laiturilla, koira yleensä lähellä.
  Repliikit eivät saa olettaa tulta. Debug `__world.lake`.
- **Savutesti:** 3D alkaa painikkeesta `#startBtn`. Piilotetun paneelin mittaus `__game.renderBench(n)`.
- **Kartta:** `generateMap` välimuistittaa 16 siementä. `?scene=<id>&return=map` lataa `scene3d.ts`:n.
- **Kampanjatallennus** (`campaign.ts`, `storage.ts`): `campaign.v14` hyväksyy vain
  `kalevala-generated-30-v2`-kartan. Vanhat ohitetaan hiljaa. Viallinen v14 kopioidaan `campaign.rejected`-avaimeen.
- **2D↔3D-sillat.** `transition.ts` vähentää nälkäisessä taistelussa HP- ja staminakattoa 20 %,
  nääntyneenä 40 % ennen pitkävaikutuksia. Paluukuorma
  `laulun-miekka.scene-return.v3` kulutetaan kerran. Valikko, polunsuu ja voitto välittävät
  `revealedSiteIds`-listan käynnin tunnetuista uusista paikoista. `rewards` on tyhjä varaus.
- **Riippuvuustarkistus:** 2026-12-26: Vite 8.4.6, three ja @types/three 0.188 päivitetty, `bun audit` puhdas, ei odottavia.
- Debug: kartalla `window.__map` (tila, `move`, `enterSite`, paluukuorma),
  3D:ssä `window.__game`. Selainpaneelin fokus voi pysäyttää 3D-pelin.

## Tunnetut rajoitteet ja riskit

- Hajoava kypärä lentää päästä kuten ehjä (`__game.breakHelmet()`). Taistelua nuotion ääressä ei ole pelattu.
- Kävely: kävelijät eivät väistä toisiaan eivätkä kanoja (odottavat 2 s ja kulkevat läpi); koira väistää
  itse eikä laukkaa. Vasarapäivänä seppä ojentaa vasemman kätensä.
- Iso kontti ei näy selässä. Rauhassa kypärä on tarkoituksella pois.
- Jousineito: vain polunsuu ja valikon paluu ovat "lähtö" (`npc.leftBehind`); sivun lataus ei. Kuollut neito
  jää vuoteelle silmät auki. `COOP_ROOST` ei seuraa kaltevaa kattoa.
- Emäntien pöytäruoka ei uusiudu (`takenInstanceIds` pysyvä), joten ruokaa saa kerran taloa kohden.
  Kalaonni on siemenestä ja kuunkierrosta, ei käyntikohtainen. Väen paikat on valittu käsin ja
  tarkistettu törmäysmaailmasta; pihan rakennusten siirto vaatii niiden tarkistuksen (`__world.yard.spots`).
- Varkaudelle reagoi vain tietäjä rannalla.
- 3D-taistelun tasapaino (suuntatorjunta, keihään kantama, usean vastustajan rytmi, nuotio) on arviota. Älä palauta
  id- tai järjestyspohjaista vuoroa: omistaja haluaa tilannepohjaisen hyökkäyskaton.
- Louhen kilpisoturit ovat tarkoituksella vaarallisia; laulun keskeytys ja tasapaino odottavat omistajan
  testiä. Louhi pysyy 8 m:ssä, joten Pohjolan uni kesken taistelun vaatii pelaajalta lähestymistä 6 m:iin.
- Louhi kääntyy paikallaan ilman askelleikettä.
- Lähitaistelutorjunta ratkeaa tilan (`block`) eikä asennon mukaan: hetken vielä nouseva asento torjuu.
  `BLOCK_RAISE.spear` koskee myös keihästä kantavaa sankaria.
- Vihollisten kulkua veden reunalla ja jyrkillä rinteillä ei ole pelattu.
- **FPS:** vanhalta peliläppäriltä ei ole tarkkaa mittausta. Laatuasetusta ei ole.
- Polunsuun käytävä ei katso kohtauksen omia esteitä. Aloitus on aina ensimmäisellä polunsuulla. Metsästä tuleva
  vihollinen voi juuttua runkoon (12 s:n jälkeen hyppäys aukiolle). Sivun lataus kesken taistelun on hyväksytty porsaanreikä.
- Metsästys: nuolet puissa yli 2,2 m:ssä ja maassa menetetään lähtiessä. Sivun uudelleenlataus toistaa apajan.
- Markkinakaupan hinnat ja tavaramäärät odottavat pelitestiä. Tavarat uusiutuvat noin 50 päivän välein. Ennen ensimmäisiä markkinoita suolaa ei saa mistään.

## Seuraava tehtävä

Omistajan pelitesti isän saatosta ja maatilan hyökkäyksestä: tekstit, pituus ja vaikeus palautteen mukaan.

## Ei vielä aloiteta

- Muiden aseiden hiivintä ennen niille suunniteltua tehtävää.
- Vuodenajat, oikea pimeys ja säästä riippuvat havainto- tai liikkumissäännöt.
- Vihollisleireihin hiipiminen ennen metsästyksen säätöä ja erillistä vartijoiden havaintosuunnitelmaa.
- Louhen muut uudet kyvyt ennen taistelun omistajatestiä.
- Pelaajan kirves.
- 3D-palkintojen tai ruokien lisääminen paluukuormasta inventaarioon.
- Yleinen quest-editori, laaja dialogipuu, ajastimet ja `unless`.
- Sepän pajan muut uudet kauppatuotteet (kilvet tehty omistajan pyynnöstä) ennen pajan omistajatestiä.
- Inventaarion pudotus-UI ja pudotettujen esineiden 3D-instanssit.
- 3D-kohtausten mount/dispose ilman sivun uudelleenlatausta.
- Git LFS (omistajan päätös 2026-11-10: ei vielä).
- Varkaus markkinoilla.
- Kylä, vihollisten pako, muut riistalajit, ruoanlaitto ja heittokeihäs.
- Karhun saalis ja Otson synnyt ennen rotkon pelitestiä.

## Pysyvät päätökset

- Puhutut repliikit (2026-12-19): tiedosto `assets/voice/<kieli>/<tekstiavain>.mp3`, tekstiavain on repliikin
  pysyvä tunniste. Älä nimeä uudelleen avainta, jolla on puhetiedosto. Ohje `docs/VOICE_LINES.md`.
- Kilpi kuluu pysyvästi (omistaja 2026-12-12): taistelun jälkeen palautuu 80 % sen aikana kärsitystä vahingosta.
  Lopputaistelussa kilpi ei parane, ja elämää ja kestävyyttä palautuu ryhmien välissä vain 10 (omistaja 2026-12-22). Alle 50 %:n kilpeä ei oteta vaihtokaupassa, ja samasta rajasta kilpeen tulee iso lovi.
  Hajonnut kilpi menetetään. Kilpiä voi kantaa useita, eivätkä ne pinoudu.
- Pääleiri (omistaja 2026-12-25): porttivahdit pysyvät poissa ja leiri on hereillä uudella yrityksellä; ryöstö vie vain ruoan ja pronssin.
  Kouranen on tietäjäsuvusta, ja nokimerkki on suvun merkki. Ei yötä eikä hiivintää leirissä.
- Maatilan hyökkäys (omistaja 2026-12-29): leiri voitettu 8. päivään mennessä → 40 %, alku pv 13–16, 3 soturia; 9.–12. → 65 %,
  12–15, 4; muuten 90 %, 13–15, 4–5. Kesto 4 pv. Isäntä kotona 50 %. Pelastus voi onnistua osittain. Voitossakin aitta palaa.
- Häviö (omistaja 2026-12-25): sankari herää 3 päivän päästä muorin pihalta, tai löydetyssä pystyssä olevassa talossa, jos muoria ei ole tavattu.
  Soturit vievät ruoat, pronssin, kilven kädestä ja yhden arvotun aseen tai suojan; viety varuste on seuraavien väijyjien
  saaliina. Jousi, nuolet, kontti, kengät, noitakalu, suola, kätkö, laulut ja kokemus säilyvät. Eläin ei ryöstä. Kylläisyys ≥ 60.
  Aseeton saa Taaton neulan (vahinko +15 %, ei nopeutta): sitä ei ryöstetä, myydä eikä jätetä kätköön. Talossa viimeistä
  asetta ei viedä. Sydänliemi vain, jos sitä ei ole. Pako vain polunsuusta, ei valikosta.
- Kypärä (omistaja 2026-12-12): sankarin päästä irronnut kypärä hajoaa 25 %:n todennäköisyydellä ja menetetään
  pysyvästi. Vihollisten kypärät eivät hajoa.
- Uusi matka generoi siemenestä 30 × 30 -saarikartan; aloitus on etelässä,
  ja sijoittelu sekä validaattori varaavat tilaa myös tuleville 3D-paikoille. Vanhoja tallennuksia ei migroida.
- Rantamarkkinat (2026-12-22): 1. alkaa 15–20 pv, kesto 25–30, tauko 20–25; aina uusi meren ranta, vähintään kaksi ruutua
  väliä muihin 3D-paikkoihin. Alkua ei viestitä. Tieto: kauppiaat 4–6 pv, parit 10–12, talot viimeisenä (15–17 on
  Clauden valinta). Tietäjät eivät neuvo paikkaa. Kävijät: kauppias 25 %, kaksi 5 %, kisälli 50 %, mies 25 %,
  nainen 25 %, molemmat 10 %. He eivät tunne pelaajaa. Nainen ostaa torahampaan 50 %:lla markkinoista.
- Karttaliike on nelisuuntainen. Paljastus on pysyvä 3 × 3 alue myös viistoon. Muu löydetty maasto ja kiinteät paikat
  jäävät himmeinä sumun alle; tuntematon paikka ei näy.
- Kartalla ei ole erillistä liikevoimaa. Maaston aika vähentää kylläisyyttä;
  kylläisyys ei tapa.
- Kuunkierrossa on 180 tausta-aikayksikköä ja 28 pelipäivää. Matkapäivä alkaa klo 06.00,
  ja vain karttaliike kuluttaa kampanja-aikaa (poikkeus: häviöstä toipuminen, 3 päivää). Ikuinen kesä ja vaalea kesäyö.
  Vuorokaudenaika päätellään kartan auringosta ja kuusta. Päivä ja kuunkierto näkyvät tekstinä.
- Nälkäisen taistelurangaistus muuttaa HP:n ja staminan kattoa, ei vain
  hetkellistä nykyarvoa; ystävällisissä kohtauksissa katot säilyvät. Lähitaisteluvoima pienenee
  kaikissa kohtauksissa 20 % kylläisyydellä alle 50 ja 40 % kylläisyydellä 0.
- Three.js ladataan vain 3D-kohtauksiin. Kartta–3D-siirtymä saa prototyypissä
  ladata sivun uudelleen, kunhan kampanjatila säilyy.
- Ulkopuoliset assetit CC0 tai CC-BY (ei NC/ND/SA). CC-BY merkitään
  `assets/CREDITS.md`:hen ja pelin tekijäluetteloon.
- `bun.lock` vaatii Bun 1.4 tai uudemman. Matkaläppärillä ei ole Blenderiä.
- Laulun säkeet otetaan Kalevalasta (1849, vapaa käyttää).
- Voimistava laulu (2026-12-08): pronssi on Ukon ja laulajan voimaa, ei maksu, ja kuluu joka yrityksessä; 4/8 osumaa.
- 3D-kohtauksen kuljettava alue on enintään 200 × 200 m; maisema jatkuu rajan yli. Kohtauksesta poistutaan
  polunsuista (ei koko reunalta); sankari (myöhemmin vihollisetkin) saa paeta kesken taistelun, ja
  häivytyksen aikana vieressä oleva vihollinen voi vielä osua (2026-11-21).
- Jousi toimii metsästyksessä ja taistelussa. Nuolet ovat kuluva inventaarioresurssi
  (2026-11-29): pino 15, uusi matka alkaa jousella ja 15 nuolella, ammuttu nuoli kuluu, ja maasta tai
  ruhosta poimituista 25 % hajoaa ("Nuoli hajosi!"). Ammutut nuolet saa poimia samassa kohtauksessa.
- Jousineito (2026-12-05): terveenä tai parannettuna antaa kerran 5 nuolta, kun omia on ≤ 5.
  Terveenä pajan ja harjun vihjeet eivät vaadi nuolilahjaa. Parannettuna vanha sulituskeskustelu säilyy.
- Jousi: oikea painike tähtää, vasen jännittää, tähdätään aina (ei lonkalta); jousi esiin/pois X,
  sidottavissa Esc-valikossa (2026-11-21). Jännitys (2026-12-01): täysi 12 kestävyyttä, täyden pito 1/s, 3 s:n
  jälkeen tärinä; kestävyyden loppuessa jänne lepää ja nuoli jää. Erillinen raahattava mittari keskellä ylhäällä.
  Erämaassa pelaajan mittarit ovat aina näkyvissä (kohtaus voi muuttua vihamieliseksi).
- Villisika: jänisapajalla 0–2, harjulla yksi 20 %:n todennäköisyydellä. Osa pakenee ja osa ryntää. Nuoli suututtaa,
  kolme nuolta kaataa. Saalis 4–6 lihaa ja 1–2 torahammasta, joista koko erä on suuri 10 %:ssa kaadoista. Kilpi jää leiriin,
  joten väistetään tai lyödään. Haavoittunut pakenee useammin ja kauemmas ja jättää verijäljen. Kuolema
  apajalla ei ryöstä: saalis säilyy. X vaihtaa vaarassa jousen ja aseen (2026-11-22).
- Metsästysapajat: kertakäyttöisiä (kuluvat sisään mentäessä), uudella matkalla 2–4 jänisapajaa + yksi harju.
  20 päivän välein yksi jänisapaja lisää, enintään 4 (vanhin väistyy). Harjut erillisessä kiintiössä eivät vanhene.
  Eivät koskaan valmiiksi näkyvissä: paljastuvat vasta
  viereisestä ruudusta, myös tutkitulla alueella, tai kun toisen talon emäntä neuvoo yhden (kerran
  kuunkierrossa, 2026-11-22); eivät toisen 3D-paikan viereen. Jäniksiä 7–9, joista 1–3 suolla ja 1–3
  paloaukealla (2026-11-21).
- Muorin sydänliemi: +2/s elämään ja kestävyyteen 1 päivä, kerran kuunkierrossa. Koiran siunaus: +10 elämää 3 päivää (2026-12-24).
- Isän saatto (omistaja 2026-12-29): vapaaehtoinen, 4 matkapäivää aikaa. Muori ei tule mukaan (maahisten raja, siksi vainolaisetkaan
  eivät löydä häntä). Kaksi pysyvää kotipihaa: hauta tai hajalleen jääneet kivet. Tuonen rauha +15 elämää 10 päivää, kerran.
- Ukon siunaus (2026-11-22): +20 kestävyyden yläraja 15 päivää, kerran kuussa yhteensä molemmilla
  kalmistoilla; uhri (pala 3) vain avaa laulunopetuksen eikä anna buffia.
- Tietäjän mökki ja kaksi kalmistoa arvotaan uudella matkalla rannoille (2026-11-22). Kalmistot vain
  rannoille, kunnes kalmiston 3D-kohtauksesta on suo- ja vaaraversiot (järvi näkyy kohtauksessa).
- Jousineito (2026-12-05): terve alussa, haavoittuu kolmannen kohdatun satunnaisväijytyksen jälkeen.
  Hakumatkat eivät tapa. Vasta opitun parannuslaulun kanssa pihasta lähtö parantamatta tappaa; myös kolme
  alle 6/8-osumaista yritystä tappaa. Uhri ei onnistu ennen tietäjän unilaulupyyntöä. NPC-repliikeillä on
  vähintään kolme samaa tarkoittavaa muunnelmaa; uudet repliikit kirjoitetaan samoin.
- Emäntien ruoka (2026-11-22): pöydältä kysymättä otettu ruoka suututtaa sen talon emännän heti; kaksi
  jänislihaa lepyttää. Ruokaa pyydettäessä kalaonnen kuulla kalat annetaan, muuten yksi jänis antaa
  luvan ottaa rieskat ja kalat.
- Riista: alkuun pako 12 m:stä, mutta näkö ja kuulo pidetään erillisinä; jänis ei ole ainoa riista.
  Saalis poimitaan kaadetusta eläimestä lihana, joka on toistaiseksi syötävää (2026-11-21).
- Hirvet: harjun itäkoivikossa 1–3 lehmää ja 0–1 sarvipää laumana. Länsikuusikossa 1–3 jänistä.
  Jänisapajan hirvi- ja sikamäärä (0/1/2, 40/40/20 %) arvotaan erikseen ja lisähirven sukupuoli arvotaan tasan.
  Hirvet huomaavat kaukaa, ihmettelevät hetken, sitten koko lauma pakenee ja
  rauhoittuu syömään. Osuma ruhoon tai päähän (ei jalkoihin), kaato arvotulla 3–5 nuolella, haavoittunut vuotaa.
  Saalis (2026-12-04): liha (lehmä 6–9, sarvipää 8–12), sarvipäältä aina sarvet, nahka 70 %. Verijälki on
  harva ja epätasainen (sika ja hirvi), jottei vanaa voi seurata vaivatta.
- Vertailukone: vanha peliläppäri (i5, 8 Gt, GTX 16 -sarja). Omistajan kone on tehokkaampi (2026-11-21).
- Väijytys: 1 %, +0,5 prosenttiyksikköä rauhallisesta omasta siirrosta suojajakson ulkopuolella. 3D-paikan
  ruudussa ei arvota. Kohtaaminen palauttaa mahdollisuuden 1 prosenttiin ja suojaa neljä omaa siirtoa.
  Harju ja suo arvotaan tasan, kallio painottaa harjua ja suo suopolkua kertoimella 1,2. Veden äärellä myös ranta tai
  kannas (2,4; omistaja 2026-12-13).
  Kohtaamisessa on 2–3 Pohjan soturia tason mukaan (`ambush.ts`), kolme aikaisintaan tasolla 5. Kauppiaan ja parin
  jälkeen tulee aina väijytys sankaria vastaan (omistaja 2026-12-22).
  Pako kumpaa tahansa polkua: eteenpäin jää kohderuutuun, taaksepäin palaa lähtöruutuun (aika kuluu, ei
  uutta arvontaa); väijytykseen ei voi palata. Kaatuneet pysyvät vain kohtauksen ajan; poistuessa nostamaton saalis katoaa. Ruumiskohtainen
  saalis on vakaa siemenestä ja spawn-indeksistä (10 % kokonainen pronssiesine, 10 % puoli, 10 % neljännes,
  20 % 1–2 kalaa, 10 % soturin ase, josta 1/3 rikki, lopuista 40 %:sta voi saada suojavarusteen).
  Ehjä kirves on esine, jota ei voi ottaa käteen, kunnes pelaajan kirves tehdään.
- Kirves (2026-11-26): miekkaa lyhyempi, hitaampi ja raskaampi, ei pistoa, kuluttaa kilpeä enemmän.
- Louhi (2026-12-14, 2026-12-23): seuraa noin 8 m:n päässä soturiensa takana, hajoaa karkotettuna lumeksi. Lyö noitarumpua 20–10 s välein; noitasäe −20 HP sankariin (ei horjutusta
  eikä iskun keskeytystä) ja kirous Pohjan Heikko Henkäys −20 % vahinkoa 20 pelipäivää, soturiin +20 HP. Säe kulkee,
  kunnes seuraava lyönti tai osuma haihduttaa sen. Kirous tarttuu aina (syrjäyttää tarvittaessa siunauksen).
