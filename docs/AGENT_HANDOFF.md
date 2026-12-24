# Agent handoff — 3D Kalevala

Pelikoodi ja integraatio. Mallit [Blender-handoffissa](BLENDER_HANDOFF.md).

## Nykytila

Päivitetty 2026-12-24 (Claude, pohja `origin/main` `a2a8957`, `claude/muori-liemi`, tarkista merge-tila).

- **Muorin sydänliemi ja Karvakorvan kaveri v10.21.00.** Koodi valmis, ei deployattu, omistaja ei ole testannut.
  Dialogi `homeDialogue.ts`, tekstit `brothText.ts`, pyynnöt `herbNeeds.ts` (`herbs.freshTea` on eri lippu kuin suolaulun
  `herbs.marshTea`), juominen `map/drink.ts`, koira `engine/dogFriend.ts`. Kyyn voi poimia vain, kun muori odottaa sitä.
- **Kylän väen vaatteet v10.20.00.** Koodi valmis, ei deployattu, omistaja ei ole testannut. `folkDress.ts` lataa ja pukee,
  `dressParts.ts` liittää osat (myös Pohjan soturit) ja luo olkapään apuluun `upper_arm_half_*`. Väri vaihdetaan
  materiaalista `Kyla_wool`. `handsInFront` pitää pitkähameisen kädet hameen edessä. Kokeiltu asentokuvina, ei
  normaalinopeudella. Naiset eivät saa laulaa kädet levällään: hihat puhkaisevat viitat. [Tulokset](VILLAGE_DRESS_GOAL.md#tulokset).
- Tehtävälokin kutistus ei säily sivulatauksen yli; alle 1600 px:n ikkunassa avoin loki peittää osan varusteista.
- **Pohjan soturien vaatteet v10.17.00.** Koodi valmis, ei deployattu, omistaja ei ole testannut. `fighter.ts` `dressPohja`,
  `POHJA_DRESS` (sävyt, kiilto), `withoutBelt`. Vanha asu jää varalle. Ei kokeiltu normaalinopeudella. [Tulokset ja rajat](POHJA_WARRIORS.md#vaatteet-v101700).

- **Louhen taistelu ja manan laulu v10.16.00** (`?scene=cairnfield`). Omistaja ei ole testannut.
  - Kulku `engine/louhi.ts` + `louhiMove.ts` (`LOUHI_POST`), rytmi `louhiEncounter.ts` (`tick.gameNow`),
    säe `witchVerseLogic.ts` + `engine/witchVerse.ts`, keho `clipVillager.ts`.
  - Manan laulu `manaSong.ts` (puhdas) + `engine/manaVerses.ts`: soturien kaaduttua kädet leviävät 2,8 s. Jos
    `song.sleep.learned`, Pohjolan uni aukeaa ilman laulun voimaa ja etäisyysrajaa, seassa 4 Louhen riimua. Muuten tai
    hävittyä 8 säettä à 1,8 s (pelin aikaa); pako polunsuusta, muuten kuolema, `pohja_breath` ja paluu kartalle.
  - Louhen riimuun osuminen vie seuraavan oman riimun (`stolenNote`). Koukut `songPattern`, `songListener`, `songBlocked`,
    `onPlayerSongEnd` (`engine/encounter.ts`). Bonusriimut (`bonusPower`) eivät ole vielä missään kohtaamisessa.
  - Karkotus `snowVanish.ts`: hiutaleet kiinnitetään kohtaukseen, koska pisteet ovat maailman koordinaateissa.
  - Savutesti `__game.louhi` (`state`, `body`, `provoke()`, `drum()`, `act("mana")`), `__game.beat(rata)`,
    `__game.view(...)`; taustapaneelissa `autoPause(false)` ja `tick(n)`. `louhi.banished` jää tallennukseen: nollaa ennen uutta koetta.
  - Suolaulun rummutus v10.19.00: `sfx.updateShamanDrum(elapsed)` joka ruudulla (`loop.ts`), aika `Encounter.bogSongElapsed`.
    Äänite on `bogCastSeconds`in mittainen (18 s): jos kesto muuttuu, muokkaa `shaman-drum.mp3`.
  - Skriptillä kokeiltu selaimessa; testaamatta käsituntuma ja äänet.
- **Laulun riimuradat v10.15.00.** Omistaja ei ole testannut. `songLogic.ts`, `engine/song.ts`. Rata 0 = vasen nappi,
  1 = oikea; `inputs.beatsQueued`. Kokeilu `__game.songPattern({ own, rival, bonus })`.
- **Taistelun äänet v10.13.00.** Ei deployattu, kukaan ei ole kuunnellut pelissä. `combatSounds.ts`, `audio.ts`,
  `tools/combat-sounds.py <ffmpeg>`. Yhä syntetisoituja: laulu, Louhen rumpu ja säe, suo, kyyn sihinä.
- **Uuden matkan alku, vaiheet 1–4 (v10.09–v10.12).** Omistaja ei ole testannut. Paikat
  `home`, `muori` ja `herbbog` vain uudella matkalla (`placement.ts`, `withHome`). `generator.start` on yhä sijoittelun
  ankkuri, mutta sankari aloittaa kotirannasta. Kartalla ensin `map/backgroundChoice.ts`, sitten `map/journeyIntro.ts`.
  - `home` = `RUIN` + `HOME`-erot (`homeProps.ts`), saapuminen veneellä. Jäljet ovat dialogeja (`world/homeDialogue.ts`)
    ja katsekohteita (`engine/homeVisit.ts`). Veneen ura `shoreMarks.ts`, merkki kuusessa `HOME_TREE`, kätkö saalisikkunassa `engine/homeCache.ts`. `npc.leftBehind isa` paljastaa muorin. Muori ei nimeä nokimerkin tekijää.
    `@nearestYard` = muoria lähin vanha talo. `CABIN` on kotona leveämpi (`koti_palanut`),
    muorin kodalla on kaksi estettä (`MUORI_HOUSE`, `MUORI_PORCH`).
  - Taustat `map/background.ts`, tekstit `backgroundText.ts`. Valintakuvat valmiit, ei deployattu.
    `hunter_shoes` → `sneakSightScale` 0,55.
  - [Suomenkielinen alkuvideo](../assets/video/intro-fi.mp4) käytössä taustavalinnan jälkeen. Englanniksi tekstialustus.
    Ei deployattu. EN-polku ja tuotantohostin latausaika testaamatta.
  - Suolaulu: `song.bog.unknown` = ei osata; puuttuva lippu = osataan (vanhat matkat). Oppiminen asettaa sen epätodeksi.
  - Yrttisuo `?scene=herbbog`: `herbBogLayout.ts`, väijytyssuon maasto (`PATH_SCENERY`, `POOLS`). Kyy `hunt/viper.ts` +
    `engine/herbBog.ts`, debug `__game.viper`. Rohdot ovat lippuja `herbs.*`, eivät tavaroita.
    Kyyn ampuminen, kilven torjunta ja englanninkielinen käyttöliittymä ovat selaimessa kokeilematta.
- **Kilpitorjunta v10.14.00** Ei deployattu, omistaja ei ole testannut. `fighter.ts` `shieldArm`, `SHIELD_BRACE`, `SHIELD_LOWER`.
  Säännöt ja `BLOCK_RAISE` ennallaan. [Mittaukset ja jatko](HERO_2_HANDOFF.md#kilpitorjunta).
- **Hero 2.0 v10.12.03** Ei deployattu. Miehellä oletus koko malli, `hero=1` alkuperäinen. `folk.ts` ja `fighter.ts` yrittävät
  latausta kahdesti, sitten vanha osa jää. Säilytä otteiden C_Skin-raja y < 1,2 m ja kypärän Hero_scalp-piilotus.
  Välivaiheet `heroShield=2`, `heroGear=2`, `heroBody=2`, `heroFace=2`. Miekkakäden asento koskee myös vastustajia. Kilpi seuraa
  miekkaa rauhassa, metsästyksessä jää pois. [Riskit ja jatko](HERO_2_HANDOFF.md).
- [Alkuvideo](OPENING_MEDIA.md): maksulliset otokset vain omistajan luvalla.
- **Markkina** `map/marketSeason.ts` arpoo aukiolon, viiveet ja vieraat siemenestä.
  `marketSite.ts` advanceMarket siirtää karttasiirron jälkeen, world.market säilyttää kierroksen ja ruudun.
  siteInstances vain auki ollessa. marketReserve varaa vanhan rannan. Käytä journeyFeaturea.
  `world/marketNews.ts` auki, ei kuultu, puoli tai koko kuunkierto. Polun kauppias vasta leirivoiton jälkeen.
  marketGuestDialogue, marketNewsText, travellerOutfit, {days} sanana. `?scene=market&guests=all`, __map.market.
- **Koivuranta** `?scene=lakefarm`, lakeFarmLayout, lakeFarmProps, folkOutfit, lakeFarmDialogue,
  lakefarm.*. placeLakeFarmInstance viimeisenä omasta virrastaan myös vanhaan matkaan. Sarvet ilman mallia.
- **Palautuminen** `combat.ts` hpTick 1/s (`COMBAT.hpRegen`, `hpRegenDelay`), viive 3 s, vain sankari. `Encounter.noShieldRest` estää
  kilven palautumisen aaltojen välissä. Viimeistä vihollista kiertämällä voi kerätä elämää.
- **Rotko ja karhu** [integraatio](ROTKO_INTEGRATION.md). Kokeile kohtausoikotiestä. Debug `__game.bear`, `hurtBear`, `resetBear`. Korjaukset ja läppärin FPS
  testaamatta omistajalla. Kätkö `rotko-cache:<siemen>:loot:<i>`.
- **Kehitys** `progression.ts` johtaa XP:stä tasot 1–8 ja vapaat pisteet. Vahvistettu jako on pysyvä.
  Tallennuksessa perustaso on 1, pelaajalle näytetään pisteet (taso − 1, `ui/heroProgress.ts`).
  Debug `__map.raiseLevel`, `__game.raiseLevel`. Ei reload-estoa.
- **Tietäjät ja urhon miekkalahja.** Ensimmäinen tietäjäkäynti lukitsee `healing.assigned` /
  `healing.lakesideSalt` (toinen pyytää sarvet, toinen `salt_pouch`in); maksut `sage.healPaid` / `sagehome.healPaid`,
  `song.heal.learned` yhteinen. Haavakysymys vaatii haavan ja `archer.helpHeard` / `emanta.healerDirected`.
  `urho.swordGiven`: kerran ylimääräinen tavallinen miekka; vihje sagehome → market (jos auki ja tiedossa) → smithy.
  Juonikaavio `docs/QUEST_JOURNAL.md`.
- **Pelastuskohtaamiset** v10.08.00. 35 % vihamielisistä, pari ja kauppias tasan. `engine/rescueScene.ts`,
  aina kaksi soturia. Havainto 20 m (laaja 34 m), vähintään 2,2 s. `engine/allies.ts`, `AllyMind`,
  `shouldFightAlly`, `onAllyDown`. Sankarin iskut ja nuolet eivät osu autettaviin.
  - `engine/couple.ts`, `coupleCombat.ts`. Puolustus tai pako siemenestä 50/50. Mies torjuu 95 %,
    arvaa suunnan 90 %, ei lyö kahden puristuksessa. Hän sitoo soturit (`holdsFoes`, alle 5 m): vain sankarin
    osuma kääntää. Kauppiaalla läheisyys (2,8 m) kääntää yhä. Nainen vetäytyy (`retreat`) ja palaa voiton jälkeen. Puheet `*_DIALOGUE`. XP +20 kummastakin pelastetusta.
    `rescueLootRoll` 101/102. Tikari ei ole puettava, seppä ostaa 50.
  - `engine/trader.ts`, `allyCombat.ts`, `merchantLook.ts`, `traderDialogue.ts`. Ei jousta.
    `STAFF_GUARD` ei kulu, `windupHandicap` +0,23 s. Kaatuneen kontti 1/3 (100). Pelastus +40 XP.
  - `travellers.goodwill` (+5 %-yksikköä tinkimiseen) ei kasaudu. Debug `__game.couple`, `__game.trader`,
    `?scene=ambush&site=couple-7-n` (puolustus), `couple-2-n` (pako), `trader-19-n`.
    Yksin jääneen puhe ja tikarin ote liikkeessä testaamatta.
- **Kesäsää.** `world/summer.ts` johtaa sään, märkyyden ja kellon kampanjasta. `summerLighting.ts` ja
  `summerRain.ts` piirtävät 3D:n. Sateen kuuntelutesti ja pitkä matka pelaajan koneella avoinna.
  Testiosoite `?scene=yard&weather=rain&hour=14`, lisävalinnat `mist=1`, `wet=1`, `shade=0..1`.
- **Ranta ja kannas** `ambushWide.ts`, `ambushLandscape.ts`, `world.ts` → `LAYOUT`. `sideWaterAt`
  huomioi viereiset vedet (ei jokia). `Ai.lurk` 24 m tai sankarin osuma/laukaus.
  Polku ja penkka (`banks`) jatkuvat `WIDE_TRAIL_END`iin (126 m, polkumaskin raja 128 m), kulkualue 58 m:iin.
  `?scene=ambush&site=ambush-1-n-shore-r` (myös `-isthmus-l`, `-bog`), `__game.placePlayer(x, z)`.
- **Apajat** (`hunt/spawns.ts`, `hunt/boar.ts`). Koko jahtia ei pelattu.
  Metsä-GLB:n muuttuessa tarkista `birds.ts`:n runkopisteet (`__world.birds.list`).
- **Tehtäväloki** (`world/questJournal.ts`, `docs/QUEST_JOURNAL.md`). Juoniketjut odottavat pelitestiä.
  3D:n kohdepainike käyttää tavallista lähtösääntöä. Se voi tappaa parantamatta jätetyn jousineidon.
- **Jousiryhmän yhteistyö.** `archerSupport.ts`: 3 laukausta, enintään 10 s, purku lähitaistelijalle 5,2 m:stä.
  `enemyBow.ts` väistää toverit, mutta lentävä nuoli voi osua heihin. Tiheiden maastojen rytmi odottaa pelitestiä.
- **Polun kauppias:** `ambush`-maasto `merchant-...`-tunnisteella, väijytysten suojajakso; neidon haavaan lasketaan
  vain vihamieliset. `world/merchantDialogue.ts`, `merchantAdvice.ts`, `merchantTrade.ts` (varasto käyntisiemenestä).
  Savutesti: `?scene=ambush&return=map&site=merchant-42-e-esker`, `__game.merchant`.
- **Tietäjän koti `sagehome`:** `sageRite.ts`, `engine/sageLesson.ts`, `seatMotion.ts`, `folkSeat.ts`;
  `placeSageHomeInstance` viimeisenä omasta virrastaan. Savutesti: `__world.sage.rite()`.
- **Vainolaisvihjeet:** `map/storySites.ts`, `engine/raiderCamp.ts`; `raider-first/second` = `clearing` +
  kahden soturin Encounter, ei kampanjavoittoa. `raiders.*` tallentaa antajan, arvan, tyhjän käynnin ja voiton;
  `removeFinishedRaiderCamps` poistaa käydyn tyhjän ja ryöstetyn voitetun leirin. 3D tunnistaa leirin lipuista.
  Harjun `hunt-healing` takaa uroksen; uusi sarviretki tietäjältä. Neito: `archer.wounded` kolmannesta
  polkuväijytyksestä, `song.heal.learned` jommankumman tietäjän vastikkeen ja oppitunnin jälkeen. Matkan rytmiä ei pelattu läpi.
- **Vaihtokauppa.** `marketTrade.ts` (arvio ja vaihto `CampaignStore`n kautta), `marketTradeStock.ts` (siemenestä,
  uusi varasto joka markkinalle, pajan nuolet ja 2 kilpeä 30 päivän jaksoissa). Tinkimissieto 2 hylkäystä ja porttikielto
  nollautuvat seuraavalla markkinalla. Repliikit `marketTradeLines.ts`. `catalogue` erottaa vanhan valikoiman loppuunmyydystä.
  `smith` vaatii paidasta kaksi ehjää pronssirengasta. `trader` myy suolaa. `folk.ts` värjää markkinasepän villan ja parran.
- **Väijytykset** ambushMapStep tallentaa chanceSteps ja cooldown, rollPathEncounter lajin (ambush.afterSpecial).
  Taso 1 nyt 60 XP, vaikeus testaamatta. ambushTerrain.ts ja AMBUSH_SCENERY, vanha tunniste → metsäpolku.
  Debug `__map.ambushChance`, `__map.setAmbushChance(1)`.
- **Uusi kohtaus tarvitsee `world.ts`:n kohtausketjuun oman haaran** (muuten pihan aita tulee mukaan).
- **Sepän paja (`smithyLayout.ts`, `smithyLife.ts`, `world.ts`, `world/content.ts`).** Käynti arpoo
  työn tai kaupan kokoonpanon. Keihäs maksaa 8 lihaa. Jo maksetut vanhan tallenteen säärisuojat saa
  puhumalla sepälle, kun keihäs on jo haettu. Sällin
  kertadialogi paljastaa neidon maatilan. Paljemorphit ja kisällin IK lukevat samaa `actionTime`-kelloa.
- **Villisika (`hunt/boar.ts` + `engine/boars.ts`).** Luvut `BOAR`-vakiossa; lyönnit
  `melee.setCreatureStrike`. `g.danger` kumoaa `heroAtPeace`n. Lukitus ei tunne sikaa.
- **Piha (`content.ts`, `world.ts`, `yardLife.ts`).** Neito terveenä/parannettuna seisoo, haavoittuneena
  makaa vuoteella. `housewifeDialogue(npc)` (`emanta`, `emanta_b`): huhu, kuukausittainen
  apaja, tervehdykset `meetingRules`; ruoka `householdFood`/`theftRule` (`world/instances.ts`).
  Väen ja eläinten paikat arvotaan käynnittäin (`pickSpot`, `planYardAnimals`; `__world.yard`).
- **Kohtausmalli (`src/sceneLayout.ts`, puhdas).** `SceneLayout`: kuljettava monikulmio `bounds`, `arena`
  ja polunsuut `exits` (`mapDir`); kuljettava = monikulmio tai polunsuun käytävä, rajaus `clampToWalkable`.
  Vanhat kohtaukset ovat 11 m:n ympyröitä. Konventio: 3D:n −z = pohjoinen, +x = itä.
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
- **3D-esineet.** `sceneInteraction.ts`: Käytä-ele lukitsee katseakselin kohteen (≤ 2,8 m).
  Pysyvän oton tallennus edeltää 3D-poistoa. `CampaignWorld.sceneItems` säilyttää otot, varkaudet ja
  `allowed|theft`-poikkeamat. Pudotetuille esineille on datavaraus.
- **Rauhan kävely ja eleet** (`fighter.ts`, `interact.ts`, `engine/{hero,melee,animate}.ts`): rauhassa
  (`heroAtPeace`) iskunappi = `talk`, torjuntanappi = `use`; eleet ovat `gesturePose()`-avainkehyksiä ja
  vaikutus ratkeaa `gestureEffect`issä (`TALK_ZONE` 2,3 m / ±60°). Puhuteltava väki `world.ts`:n `solid()`ista.
- **Naissankari 3D:ssä.** `PLAYER_LOOK.female`; vartalo `villagers_f.glb`:stä, varusteet `attachFemaleGear`.
  Keihästä ja kilvetöntä asetta naisella ei katsottu.
- **lakeside / lakeruin** Syvä vesi estää kulun. Tietäjä padalla, ovella tai laiturilla, koira yleensä lähellä.
  Repliikit eivät saa olettaa tulta. Debug `__world.lake`.
- **Savutesti:** 3D alkaa painikkeesta `#startBtn`. Piilotetun paneelin mittaus `__game.renderBench(n)`.
- **Laulun tahmaus heikolla koneella:** shaderisiirto vahvistamatta; jos tahmaa, poista ensin
  säekaarten `verseGlow` (CSS `drop-shadow`). Opetuksen kaaripolku on tarkistettu vain koodina.
- **Kartta:** `generateMap` välimuistittaa 16 siementä. `?scene=<id>&return=map` lataa `scene3d.ts`:n.
- **Kampanjatallennus** (`campaign.ts`, `storage.ts`): `campaign.v14` hyväksyy vain
  `kalevala-generated-30-v2`-kartan. Vanhat ohitetaan hiljaa. Viallinen v14 kopioidaan `campaign.rejected`-avaimeen.
- **2D↔3D-sillat.** `transition.ts` vähentää nälkäisessä taistelussa HP- ja staminakattoa 20 %,
  nääntyneenä 40 % ennen pitkävaikutuksia. Vaikutus on idempotentti eikä koske ystävällisiä kohtauksia. Paluukuorma
  `laulun-miekka.scene-return.v3` kulutetaan kerran. Valikko, polunsuu ja voitto välittävät
  `revealedSiteIds`-listan käynnin tunnetuista uusista paikoista. `rewards` on tyhjä varaus.
- **Riippuvuustarkistus:** 2026-12-22: TypeScript 7.1.2 ja Vite 8.4.5 päivitetty, `bun audit` puhdas.
  Rajojen ulkopuolella: three ja @types/three 0.188 (vaatii oman renderöintitestin).
- Debug: kartalla `window.__map` (tila, `move`, `enterSite`, paluukuorma),
  3D:ssä `window.__game`. Selainpaneelin fokus voi pysäyttää 3D-pelin.

## Tunnetut rajoitteet ja riskit

- Kilpiä saa sepältä ja saaliina. Kulumisvaiheet 1–2 ovat kaukaa hienovaraisia. Hajoava kypärä lentää päästä
  kuten ehjä (`__game.breakHelmet()`). Hajoamista ja taistelua nuotion ääressä ei ole pelattu.
- Sepän työliikkeet ovat koodilla tehtyjä asentoja. Työpäivänä koira on sisällä (repliikki).
- Kävely: kävelijät eivät väistä toisiaan eivätkä kanoja (odottavat 2 s ja kulkevat läpi); koira väistää
  itse eikä laukkaa. Vasarapäivänä seppä ojentaa vasemman kätensä.
- Paperinukke ei kerrostu vaatekappaleittain. Iso kontti ei näy selässä. Rauhassa kypärä on tarkoituksella pois.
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
- Noitasäe: vartijat jäävät usein väliin, joten moni säe parantaa soturia. Louhi kääntyy
  paikallaan ilman askelleikettä ja aloittaa kuljettavan alueen reunan takaa; askel sallitaan alueelle päin.
- Lähitaistelutorjunta ratkeaa tilan (`block`) eikä asennon mukaan: hetken vielä nouseva asento torjuu.
  `BLOCK_RAISE.spear` koskee myös keihästä kantavaa sankaria.
- Vihollisten kulkua syvän veden reunalla ja kannaksen jyrkillä rinteillä
  ei ole pelattu; rinteillä ei ole kulkurajaa.
- **FPS:** vanhalta peliläppäriltä ei ole tarkkaa mittausta. Laatuasetusta ei ole. Instanssinippuja ei rajata
  näkökentän mukaan. Aukioiden varvut ja heinät ovat kiinteitä kehiä origon ympärillä.
- Polunsuun käytävä ei katso kohtauksen omia esteitä (esim. pihan aita portin vieressä); polku on
  piirretty vain maaston väriin. Aloitus on aina ensimmäisellä polunsuulla, ei sillä, jonka suunnasta
  kartalta tultiin. Metsästä tuleva vihollinen voi juuttua runkoon (12 s:n jälkeen hyppäys aukiolle).
  Viholliset eivät pakene polunsuista; sankarin pako ei muuta kampanjaa (aallot alkavat alusta).
- Metsästys: nuolet puissa yli 2,2 m:ssä ja maassa menetetään kohtauksesta poistuttaessa. 3D-sivun uudelleenlataus
  toistaa apajan; tiheällä kartalla apaja voi jäädä syntymättä. Kivien kallistus ja juurakoiden muoto ovat nuolille
  karkeita (lieriö tai laatikko). Ruoanlaittoa ei ole.
- Pronssipalat eivät pinoudu.
- Markkinakaupan hinnat ja tavaramäärät odottavat pelitestiä. Tavarat uusiutuvat nyt noin 50 päivän välein, joten
  suojavarusteita on koko matkalla tarjolla aiempaa enemmän. Ennen ensimmäisiä markkinoita suolaa ei saa mistään.
- Moottorin tuntematon versionumero luetaan sallivasti; semantiikkamuutos tarvitsee versionhaaran.
- Hylätty tallennus näkyy vain alapalkissa; viimeisin jää talteen (`raw`), palautus käsin.

## Seuraava tehtävä

Omistajan pelitesti: muorin sydänliemi (löytyykö paluu muorille, kantaako yksi päivä), kylän väen uudet vaatteet pihalla ja torilla, Pohjan soturien vaatteet taistelussa, Louhen taistelu (manan laulun pakoaika, riimujen vaikeus, äänet) ja uusi matka: kantaako alku (tausta, kotiranta, muori, yrttisuo) pääjuoneen, löytyvätkö ensimmäiset markkinat ajoissa ja kantautuuko tieto niistä, sekä
Koivurannan suola, sarvet ja paikkavihjeet. Kirjaa samalla kehitystahti (taso pelastuksissa ja Louhen luona) ja
selviääkö tason 1 sankari kahden soturin väijytyksestä.

## Ei vielä aloiteta

- Vuodenajat, oikea pimeys ja säästä riippuvat havainto- tai liikkumissäännöt.
- Vihollisleireihin hiipiminen ennen metsästyksen säätöä ja erillistä vartijoiden havaintosuunnitelmaa.
- Louhen muut uudet kyvyt ennen taistelun omistajatestiä.
- Täysi karttaeditori ja sivujuonigeneraattori.
- Pelaajan kirves.
- 3D-palkintojen tai ruokien lisääminen paluukuormasta inventaarioon.
- Yleinen quest-editori, laaja dialogipuu, ajastimet ja `unless`. Rannan tietäjän ja jousineidon kävely vasta
  rauhallisten kohtaamisten pelitestin jälkeen.
- Sepän pajan muut uudet kauppatuotteet (kilvet tehty omistajan pyynnöstä) ennen pajan omistajatestiä.
- Inventaarion pudotus-UI ja pudotettujen esineiden 3D-instanssit.
- 3D-kohtausten mount/dispose ilman sivun uudelleenlatausta.
- Git LFS (omistajan päätös 2026-11-10: ei vielä).
- Varkaus markkinoilla.
- Kylä ja vihollisten pako. Muut riistalajit ja ruoanlaitto. Hirven
  osumakohtien painotus ja heittokeihäs vasta harjun pelitestin jälkeen.
- Aseiden laatuerot ja vahingon hajonta.
- Karhun saalis ja Otson synnyt ennen rotkon pelitestiä.

## Pysyvät päätökset

- Puhutut repliikit (2026-12-19): tiedosto `assets/voice/<kieli>/<tekstiavain>.mp3`, tekstiavain on repliikin
  pysyvä tunniste. Älä nimeä uudelleen avainta, jolla on puhetiedosto. Ohje `docs/VOICE_LINES.md`.
- Kilpi kuluu pysyvästi (omistaja 2026-12-12): taistelun jälkeen palautuu 80 % sen aikana kärsitystä vahingosta.
  Lopputaistelun aaltojen välissä kilpi ei parane, ja elämää ja kestävyyttä palautuu vain 10 (omistaja 2026-12-22). Alle 50 %:n kilpeä ei oteta vaihtokaupassa, ja samasta rajasta kilpeen tulee iso lovi.
  Hajonnut kilpi menetetään. Kilpiä voi kantaa useita, eivätkä ne pinoudu.
- Kypärä (omistaja 2026-12-12): sankarin päästä irronnut kypärä hajoaa 25 %:n todennäköisyydellä ja menetetään
  pysyvästi. Vihollisten kypärät eivät hajoa.
- Uusi matka generoi siemenestä 30 × 30 -saarikartan; aloitus on etelässä,
  ja sijoittelu sekä validaattori varaavat tilaa myös tuleville 3D-paikoille. Vanhoja tallennuksia ei migroida.
- Rantamarkkinat (2026-12-22): 1. alkaa 15–20 pv, kesto 25–30, tauko 20–25; aina uusi meren ranta, vähintään kaksi ruutua
  väliä muihin 3D-paikkoihin. Alkua ei viestitä. Tieto: kauppiaat 4–6 pv, parit 10–12, talot viimeisenä (15–17 on
  Clauden valinta). Tietäjät eivät neuvo paikkaa. Kävijät: kauppias 25 %, kaksi 5 %, kisälli 50 %, mies 25 %,
  nainen 25 %, molemmat 10 %. He eivät tunne pelaajaa. Nainen ostaa torahampaan 50 %:lla markkinoista.
- Kartalla on 48 px:n Canvas-ruudut, kalliomaalaushenkiset ikonit ja karjalainen kirjontageometria.
- Karttaliike on nelisuuntainen. Paljastus on pysyvä 3 × 3 alue myös viistoon.
- Vain sankarin nykyinen 3 × 3 on aktiivisesti näkyvä. Löydetty maasto jää
  muistiksi sumun alle. Löydetty kiinteä paikka näkyy sumussa himmeänä;
  tuntematon paikka ja liikkuva kohtaaminen eivät näy sumun läpi.
- Kartalla ei ole erillistä liikevoimaa. Maaston aika vähentää kylläisyyttä;
  kylläisyys ei tapa. Kampanjatila on eri asia kuin 3D:n `Actor` ja aika.
- Kuunkierrossa on 180 tausta-aikayksikköä ja 28 pelipäivää. Matkapäivä alkaa klo 06.00,
  ja vain karttaliike kuluttaa kampanja-aikaa. Ikuinen kesä ja vaalea kesäyö.
  Vuorokaudenaika päätellään kartan auringosta ja kuusta. Päivä ja kuunkierto näkyvät tekstinä.
- Nälkäisen taistelurangaistus muuttaa HP:n ja staminan kattoa, ei vain
  hetkellistä nykyarvoa; ystävällisissä kohtauksissa katot säilyvät. Lähitaisteluvoima pienenee
  kaikissa kohtauksissa 20 % kylläisyydellä alle 50 ja 40 % kylläisyydellä 0.
- Three.js ladataan vain 3D-kohtauksiin. Kartta–3D-siirtymä saa prototyypissä
  ladata sivun uudelleen, kunhan kampanjatila säilyy.
- Ulkopuoliset assetit CC0 tai CC-BY (ei NC/ND/SA). CC-BY merkitään
  `assets/CREDITS.md`:hen ja pelin tekijäluetteloon.
- `bun.lock` vaatii Bun 1.4 tai uudemman. Kotikoneella Bun 1.4.4, matkaläppärillä 1.4.5 (ei Blenderiä).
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
  apajalla palauttaa kartalle saaliin kanssa. X vaihtaa vaarassa jousen ja aseen (2026-11-22).
- Metsästysapajat: kertakäyttöisiä (kuluvat sisään mentäessä), uudella matkalla 2–4 jänisapajaa + yksi harju.
  20 päivän välein yksi jänisapaja lisää, enintään 4 (vanhin väistyy). Harjut erillisessä kiintiössä eivät vanhene.
  Eivät koskaan valmiiksi näkyvissä: paljastuvat vasta
  viereisestä ruudusta, myös tutkitulla alueella, tai kun toisen talon emäntä neuvoo yhden (kerran
  kuunkierrossa, 2026-11-22); eivät toisen 3D-paikan viereen. Jäniksiä 7–9, joista 1–3 suolla ja 1–3
  paloaukealla (2026-11-21).
- Muorin sydänliemi: +2/s elämään ja kestävyyteen 1 päivä, kerran kuunkierrossa. Koiran siunaus: +10 elämää 3 päivää (2026-12-24).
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
- Vertailukone on vanha peliläppäri (i5, 8 Gt, GTX 16 -sarja), mutta se on vain referenssi: omistaja
  pelaa ja kehittää tehokkaammalla koneella (2026-11-21).
- Väijytys: 1 %, +0,5 prosenttiyksikköä rauhallisesta omasta siirrosta suojajakson ulkopuolella. 3D-paikan
  ruudussa ei arvota. Kohtaaminen palauttaa mahdollisuuden 1 prosenttiin ja suojaa neljä omaa siirtoa.
  Harju ja suo arvotaan tasan, kallio painottaa harjua ja suo suopolkua kertoimella 1,2. Veden äärellä myös ranta tai
  kannas (2,4; omistaja 2026-12-13).
  Kohtaamisessa on 2–3 Pohjan soturia tason mukaan (`ambush.ts`), kolme aikaisintaan tasolla 5. Kauppiaan ja parin
  jälkeen tulee aina väijytys sankaria vastaan (omistaja 2026-12-22).
  Pako kumpaa tahansa polkua: eteenpäin jää kohderuutuun, taaksepäin palaa lähtöruutuun (aika kuluu, ei
  uutta arvontaa); väijytykseen ei voi palata. Kuolema palauttaa kartalle ja vie kaikki ruoat (lihat, kalat,
  rieskat). Kaatuneet pysyvät vain kohtauksen ajan; poistuessa nostamaton saalis katoaa. Ruumiskohtainen
  saalis on vakaa siemenestä ja spawn-indeksistä (10 % kokonainen pronssiesine, 10 % puoli, 10 % neljännes,
  20 % 1–2 kalaa, 10 % soturin ase, josta 1/3 rikki, lopuista 40 %:sta voi saada suojavarusteen).
  Ehjä kirves on esine, jota ei voi ottaa käteen, kunnes pelaajan kirves tehdään.
- Kirves (2026-11-26): miekkaa lyhyempi, hitaampi ja raskaampi, ei pistoa, kuluttaa kilpeä enemmän.
- Louhi (2026-12-14, 2026-12-23): seuraa noin 8 m:n päässä soturiensa takana, hajoaa karkotettuna lumeksi. Lyö noitarumpua 20–10 s välein; noitasäe −20 HP sankariin (ei horjutusta
  eikä iskun keskeytystä) ja kirous Pohjan Heikko Henkäys −20 % vahinkoa 20 pelipäivää, soturiin +20 HP. Säe kulkee,
  kunnes seuraava lyönti tai osuma haihduttaa sen. Kirous tarttuu aina (syrjäyttää tarvittaessa siunauksen).
