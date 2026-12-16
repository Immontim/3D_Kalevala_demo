# Agent handoff — 3D Kalevala

Kanoninen pelikoodin ja integraation nykytila. Pidä tämä alle noin
400 rivin / 30 kt:n. Blender- ja asset-tila on `docs/BLENDER_HANDOFF.md`:ssä.
Säännöt: `AGENTS.md`, kohta "Handoff: kontekstiin mahtuva, ei hautausmaa".

## Nykytila

Päivitetty 2026-12-16 (Codex, pohja `origin/main` `0612c72`).

- **Oikeus- ja tekijämerkinnät v09.32.01**, `codex/copyright-notices` (tarkista merge-tila).
  Koodi valmis, ei deployattu eikä omistajan käsin testaama. `LICENSE.md` on omien suojattujen osuuksien
  oikeusteksti; README ja `assets/CREDITS.md` viittaavat siihen. Pelin tekijätiedoissa Timo (Immontim),
  tekoälyavusteinen toteutustapa ja oikeusmerkintä FI/EN. Ulkopuolisten aineistojen ehdot säilyvät.
  `bun install --frozen-lockfile`, `bun run lint` ja `bun run build` läpi. Sisäisessä selaimessa FI/EN-tekstit
  näkyivät, ei konsolivirheitä. Testiajoissa `--maxWorkers=4` ja `--maxWorkers=2` 941/942 läpi:
  lintujen pitkä simulaatio ylitti 5 s:n aikarajan. `bun run test --maxWorkers=2 --testTimeout=15000`: 942/942 läpi.
  GLB-metatietoja ei muutettu eikä malleja viety uudelleen.
- **Matkalaispari v09.32.00**, `claude/couple-thanks` (tarkista merge-tila). Koodi valmis, ei omistajan
  käsin testaama. `bun run test --maxWorkers=2` (942), `lint`, `build` läpi. Savutesti dev-palvelimella: metsän
  kiitosdialogi ja markkinasepän repliikki, ei konsolivirheitä. Taistelua ei pelattu käsin (soturit kaadettiin
  `__game.killEnemies()`llä).
  - `couple-...`-tunniste, `rollCoupleAmbush` 35 % vihamielisistä. `engine/couple.ts`: pari polun keskellä, soturit
    etupäässä `lurk` 0,01 (`lurk` on heräämissäde: suuri arvo herättää heti). Sankarin tultua 20 m (laaja 34 m)
    päähän, aikaisintaan 2,2 s:n kuluttua, soturit heräävät ja pari perääntyy 0,6 m/s.
  - `world/coupleDialogue.ts`, tekstit `coupleText.ts`. Nainen on puhuteltava vasta soturien kaaduttua. Solki tai
    `travellers.goodwill` (+5 %-yksikköä kaikkeen markkinatinkimiseen, ei kasaudu). `couple.thanked` nollautuu
    seuraavan `ambush`-kohtauksen alussa. Tienneuvo ei vaadi leirin voittoa, toisin kuin kulkukauppiaalla.
  - Ei vielä: miehen puhe, soturien iskut pariin (pari selviää aina). Tavallisen väijytyksen otsikko »Väijytys!« jää yhä
    »Polku vie pois« -vihjeen alle (`exit.ts`). Savutesti
    `?scene=ambush&site=couple-7-n` (`-shore-r`, `-bog`), `__game.couple`.
- **Karttapilvet.** `map/summerArt.ts` piirtää pilvet karttakoordinaateissa.
- **Sankarin kengät.** `fighter.ts` `attachPart` käyttää `shoes.glb`:n mies- ja naismalleja sekä vanhaa
  jalkinemeshiä varalla. Naissankarin kengät liikkeessä odottavat pelitestiä.
- **Kesäsää.** `world/summer.ts` johtaa sään, märkyyden ja kellon kampanjasta. `summerLighting.ts` ja
  `summerRain.ts` piirtävät 3D:n. Sateen kuuntelutesti ja pitkä matka pelaajan koneella avoinna.
  Testiosoite `?scene=yard&weather=rain&hour=14`, lisävalinnat `mist=1`, `wet=1`, `shade=0..1`.
  `__game.weather` ja `__game.puddles`. Sateen kohina käyttää ympäristöäänikanavaa.
- **Äänet.** `ui/audioControls.ts` on molempien Esc-valikkojen paneeli. Säädöt tallentuvat selaimeen
  kampanjasta erillään. Jos selain estää tallennuksen, ne säilyvät vain sivun vaihtoon asti.

- **Louhen rumpu ja noitasäe** (`?scene=cairnfield`). Omistajan pelitesti tekemättä.
  - Keho `clipVillager.ts` (`VillagerDef.clips`; `folk.ts`:n haut toimivat, `clipVillager(id)` → `drive`, `takeEvents`).
  - Rytmi `louhiEncounter.ts` (pelin aika `tick.gameNow`, `drumInterval`, suolaulun jäähy 20 s), ohjaus ja osumat
    `engine/louhi.ts` (`LOUHI_MOVE`), säe `witchVerseLogic.ts` (puhdas) + `engine/witchVerse.ts`, kirous
    `longEffects.ts` `pohja_breath` / `addCurse`, uusi `Stats.damageDealt` (lähitaistelu ja nuolet, ei metsästys).
  - Savutesti `__game.louhi` (`state`, `body`, `verses`, `provoke()`, `drum()`), kamera `__game.view(x,y,z,tx,ty,tz)`;
    taustapaneelissa `__game.autoPause(false)` ja `__game.tick(n)`.
- **Hansikkaat** (`fighter.ts` `attachGloves`, `enemyRoster.withPohjaGloves`): mustat hukkuvat mustaa nuttua vasten.
  Iso kontti korvaa pienen ilman hyvitystä eikä näy selässä.
- **Ranta ja kannas.** Koko taistelua ja kauppiasta uusilla maastoilla ei pelattu.
  - `ambushWide.ts` (puhdas): maasto, polku, kuljettava alue (noin 116 m pitkä), kohtaamispiste ja väijyjien paikat
    perusasennossa vesi +x, sivu `l` peilaa. `ambushLandscape.ts`: `ambushLayout(variant)` ja suon `AMBUSH_BOG_POOLS`.
  - Aktiivinen muoto on `world.ts`:n `LAYOUT`; moottorin moduulit lukevat sen (ei enää `sceneLayout(ARENA)`).
  - Tunniste `...-shore-l|r` / `-isthmus-l|r`. `sideWaterAt` katsoo kohderuudun vasemman ja oikean naapurin
    (`water`, ei joki): toisella → ranta, molemmilla → kannas mahdollinen (paino 2,4).
  - Laajoilla maastoilla väijyjät odottavat (`Ai.lurk`, 24 m), kunnes sankari tulee lähelle, osuu tai ampuu.
  - `HAS_WATER` = järvikohtaus tai laaja maasto. Hiekka ja pohjan karike ovat maaston `tint`-attribuutti.
  - Savutesti: `?scene=ambush&site=ambush-1-n-shore-r` (myös `-isthmus-l`, `-bog`), `__game.placePlayer(x, z)`.
- **Apajat** (`hunt/spawns.ts`, `hunt/boar.ts`). Koko jahtia ei pelattu.
  Metsä-GLB:n muuttuessa tarkista `birds.ts`:n runkopisteet (`__world.birds.list`).
- **Nuotiot**. Taistelua nuotion ääressä ei pelattu (törmäys 0,75–0,9 m, vahinkoalue 0,35 m sen ulkopuolella).
- **Tehtäväloki** (`world/questJournal.ts`, `docs/QUEST_JOURNAL.md`). Juoniketjut odottavat pelitestiä.
  3D:n kohdepainike käyttää tavallista lähtösääntöä. Se voi tappaa parantamatta jätetyn jousineidon.

- **Naissankarin selkäviini:** `char_jousineito_viini` näkyy vain, kun kilpi ei ole selässä (`applyEquipmentCarry`).
- **Äänet:** Puukilven osumaäänten tasapaino muun taistelun seassa odottaa kuuntelutestiä.
- **Kypärä** (`ARMOUR.helmetBreak`, `breakPlayerHelmet`). Hajoamista ei pelattu. Debug `__game.breakHelmet()`.
- **Koira ja possu.** `dogLife.ts`: piha `companion`, paja `runner`, ranta ja markkinat `loafer`.
  `pigLife.ts`, `animalMove.ts`. Koiran este ja puhuteltava liikkuvat (`walkerPresence`, `animal: true`).
  Pikkusällin silityspaikka seuraa koiraa (`Station.live`, `petStation`). Debug: `__world.animals()`, `__world.dogGreet()`.
- **Jousiryhmän yhteistyö.** `archerSupport.ts`: 3 laukausta, enintään 10 s, purku lähitaistelijalle
  5,2 m:stä. `enemyBow.ts` varaa
  ampumalinjaan tilaa, etsii kuljettavan sivuaskeleen ja tarkistaa liittolaiset uudelleen ennen laukaisua.
  Lentävä nuoli voi osua liittolaiseen. Tiheiden väijytysmaastojen rytmi odottaa pelitestiä.
- **Polun kauppias:** `ambush`-maasto `merchant-...`-tunnisteella, väijytysten suojajakso; neidon haavaan lasketaan
  vain vihamieliset. `world/merchantDialogue.ts`, `merchantAdvice.ts`, `merchantTrade.ts` (varasto käyntisiemenestä).
  Savutesti: `?scene=ambush&return=map&site=merchant-42-e-esker`, `__game.merchant`.
- **Jousitaistelu:** `projectileTrace.ts` (ensimmäinen este-, maa-, riista- tai hahmo-osuma), `arrowCombat.ts`
  (luukohtaiset osuma-alueet, kilven pinta, kiinnitys; pohja heittokeihäälle; vahinko sankariin 18, vihollisiin 27
  ennen panssaria), `arrowDefense.ts` (kilpitorjunta, suojareitit). `__game.hunt` näyttää lennon.
- **Tietäjän koti `sagehome`:** `sageRite.ts`, `engine/sageLesson.ts`, `seatMotion.ts`, `folkSeat.ts`;
  `placeSageHomeInstance` viimeisenä omasta virrastaan. Savutesti: `__world.sage.rite()`.
- **Ohjaus 3D:ssä:** `hero.ts` ja `weaponQuickDraw.ts` pitävät kädessä olevan aseen erillään kampanjasta.
  1–5 kytkevät aseen esiin/pois, X toimii kuten 5. Jousella voi ampua apajoilla ja taistelussa.
  Hiipiminen C (vaihdettava), nopeus 0,5×. `hunt/senses.ts`: ensihavainto 0,7×, lähireaktiot ja osumaääni säilyvät.
- **Vainolaisvihjeet (v09.01):** `map/storySites.ts`, `engine/raiderCamp.ts`; `raider-first/second` = `clearing` +
  kahden soturin Encounter, ei kampanjavoittoa. `raiders.*` tallentaa antajan, arvan, tyhjän käynnin ja voiton;
  `removeFinishedRaiderCamps` poistaa käydyn tyhjän ja ryöstetyn voitetun leirin. 3D tunnistaa leirin lipuista.
  Harjun `hunt-healing` takaa uroksen; uusi sarviretki tietäjältä. Neito: `archer.wounded` kolmannesta
  polkuväijytyksestä, `song.heal.learned` sarvimaksun ja oppitunnin jälkeen. Matkan rytmiä ei pelattu läpi.
- **Hirvet.** `esker.ts` (harjun maasto ja näkölinja), `hunt/moose.ts` (lauma), `engine/moose.ts` (saalis ja osumat).
- **Vaihtokauppa.** `marketTrade.ts` (arvio ja vaihto `CampaignStore`n kautta), `marketTradeStock.ts` (siemenestä,
  pysyvä varasto; pajan nuolet 30 päivän jaksoissa), tinkimissieto 2 hylkäystä ja porttikielto nollautuvat 45 päivän
  jaksossa. Repliikit `marketTradeLines.ts`. `catalogue` erottaa vanhan valikoiman loppuunmyydystä.
  `smith` vaatii paidasta kaksi ehjää pronssirengasta. `trader` myy suolaa. `folk.ts` värjää markkinasepän villan ja parran.
- **Jousineidon arkipuhe (`content.ts`):** nuolia kerran viisi, kun omia ≤ 5; haavoittuneena vain haava ja viesti.
- **Väijytykset:** `ambushMapStep` tallentaa `ambush.chanceSteps`- ja `ambush.cooldown`-laskurit.
  `ambushTerrain.ts` sisältää maastojen painot ja reittitunnisteen. `world.ts`:n `AMBUSH_SCENERY` liittää
  maaston 3D:hen saman `ambush`-kohtauksen sisällä. Vanha tunniste avaa metsäpolun. Debug `__map.ambushChance`,
  `__map.setAmbushChance(1)`. Saalis otetaan atomisesti `tryTakeSceneItem`illä.
- **Uusi kohtaus tarvitsee `world.ts`:n kohtausketjuun oman haaran** (muuten pihan aita tulee mukaan).
- **Sepän paja (v08.06, `smithyLayout.ts`, `smithyLife.ts`, `world.ts`, `world/content.ts`).** Käynti arpoo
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
- **Erämaa `wilds`:** Esc-oikotie ja `?scene=wilds`. Piirtokuorma alussa ~0,96 milj. kolmiota.
- **Paperinukke ja inventaario** (`ui/inventoryView.ts`, kartta ja 3D:n tauko `I`). Reppu `storageCapacity`.
  Pohjavahinko = voima × lähitaisteluaseen kerroin; suoja jatkuva, kypärä ja kilpitorjunta osumasta.
  `transition.ts`:n kampanjamuuntimet koskevat lukua ja 3D-voimaa. Pinon jakamiselle ei ole käyttöliittymää.
- **3D-varusteet ja suoja.** Modulaariset base/mail/greaves-solmut, `shoes.glb`:n kengät, hansikkaat ja `sword_sky_iron`. Rengaspaita × 0,85,
  säärisuojat ja hanskat kumpikin × 0,95. Vain ylälyönti irrottaa kypärän (koko isku torjutaan). Arvot `combat.ts`:n `ARMOUR`issa.
- **Leirin arvonta.** `camp` sijoitetaan reunakaistalle vähintään kahdeksan ruudun päähän alusta ja lukitaan
  lipulla `louhi.banished`. `archer`-pihan jousineito antaa oman GLB-mallin `sky_iron_sword`in (vahinko 1,3).
- **Louhen yhteenotto ja karkotus (v08.05).** Haaste tai Pohjolan unen 2.–3. riimu kutsuu kerran kaksi soturia; Louhi on
  vahingoittumaton, suolaulu 8 m:n sisältä. Pohjolan uni taistelussa ≤ 6 m → `song.performed` → `louhi.banished`.
  Toiminnat `idle|sing|hit|drum`.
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
  Leijuva musta kypärä aloitusvalikossa (v03.05.01) ei toistunut. Keihästä ja kilvetöntä asetta naisella ei katsottu.
- **Järven rannat.** `lakeside` on rauhallinen mökki-, tuli-, laituri-, vene- ja tietäjäkohtaus;
  `lakeruin` on saman maaston tuhoutunut versio. Syvä vesi estää kulun. Tietäjän paikka arvotaan padalle,
  ovensuuhun tai laiturille ja koira yleensä hänen lähelleen (`__world.lake`). Repliikit eivät saa olettaa
  tulta. Mallit: `BLENDER_HANDOFF.md`.
- **Savutesti:** 3D alkaa painikkeesta `#startBtn`. Piilotetun paneelin mittaus `__game.renderBench(n)`.
- **Laulun tahmaus heikolla koneella:** shaderisiirto (v05.00.01) vahvistamatta; jos tahmaa, poista ensin
  säekaarten `verseGlow` (CSS `drop-shadow`). Opetuksen kaaripolku on tarkistettu vain koodina.
- **Kartta:** `generateMap` välimuistittaa 16 siementä. `?scene=<id>&return=map` lataa `scene3d.ts`:n.

- **Kampanjatallennus** (`campaign.ts`, `storage.ts`): `campaign.v12` hyväksyy vain
  `kalevala-generated-30-v2`-kartan. Hylätty tallenne kopioidaan `campaign.rejected`-avaimeen.
- **2D↔3D-sillat.** `transition.ts` vähentää nälkäisessä taistelussa HP- ja staminakattoa 20,
  nääntyneenä 40; vaikutus on idempotentti eikä koske ystävällisiä kohtauksia. Paluukuorma
  `laulun-miekka.scene-return.v1` kulutetaan kerran. Valikko, polunsuu ja voitto välittävät
  `revealedSiteIds`-listan käynnin tunnetuista uusista paikoista. `rewards` on tyhjä varaus.
- **Taistelun kestävyys:** kevyt isku 6, raskas 12, torjunta 4 ja torjunta-asento 1,5/s. Palautuminen 1/s.
  Pelaajan lisähinta koskee myös ohilyöntejä, raskaita iskuja ja kilpityöntöjä. Tauko lasketaan viime iskun
  laukeamisesta. Jos kestävyys ei riitä lisähinnalliseen kevyeen iskuun, pelaaja lyö heikon iskun.
- **Riippuvuustarkistus:** 2026-12-14: Vite 8.4.3 (`claude/vite-8.4.3`, tarkista merge-tila), `bun audit` puhdas, mitään ei odota.
- Debug: kartalla `window.__map` (tila, `move`, `enterSite`, paluukuorma),
  3D:ssä `window.__game`. Selainpaneelin fokus voi pysäyttää 3D-pelin.

## Tunnetut rajoitteet ja riskit

- Kilven kuluminen muuttaa tasapainoa: aallot eivät enää anna uutta kilpeä, ja kilpiä saa vain sepältä.
  Kulumisvaiheet 1–2 (naarmut) ovat kaukaa hienovaraisia; lovet (3–4) erottuvat selvästi. Hajoava kypärä
  lentää päästä kuten ehjäkin; hajoamisen kertovat vain viesti ja kipinät.
- Sepän työliikkeet ovat koodilla tehtyjä asentoja. Työpäivänä koira on sisällä (repliikki).
  Kypärää ei saa uudella matkalla.
- Generoidut kartat, matkavauhti ja kylläisyys 3,6 pistettä/päivä kaipaavat pidempää pelitestiä.
  Pihaniitty voi liittyä valmiiseen aukeaan. Kerää
  Esc-valikon arviot useista kartoista ennen sääntöjen kiristämistä.
- Jokigrafiikassa ei vielä haaroja, koskia, venettä eikä vesianimaatiota; generaattori tukee 1–2 siltaa.
- Kävely (v08.14): kävelijät eivät väistä toisiaan reitinhaussa (odottavat 2 s ja kulkevat läpi) eivätkä
  kanoja; koiraa ne odottavat 2 s, ja koira väistää itse. Pelaajan seistessä tiellä kävelijä odottaa.
  Koira ei laukkaa eikä haistele, ja kääntyminen paikallaan on kävelyleike. Vasarapäivänä seppä ei
  osoita oikealla olevaa telinettä, vaan ojentaa vasemman kätensä vartalon eteen. Emännän helma pullistuu askeleessa hieman (ei repeämää lähikuvassa).
- Paperinukke ei kerrostu vaatekappaleittain; kengillä ei
  pelivaikutusta. Rauhassa kypärä on tarkoituksella pois. Naissankari ja pihan jousineito-NPC näyttävät samalta.
- Jousineito: vain polunsuu ja valikon paluu ovat "lähtö" (`npc.leftBehind`); sivun lataus ei. Kuollut neito
  jää vuoteelle silmät auki. `COOP_ROOST` ei seuraa kaltevaa kattoa.
- Emäntien pöytäruoka ei uusiudu (`takenInstanceIds` pysyvä), joten ruokaa saa kerran taloa kohden.
  Kalaonni on siemenestä ja kuunkierrosta, ei käyntikohtainen. Väen paikat on valittu käsin ja
  tarkistettu törmäysmaailmasta; pihan rakennusten siirto vaatii niiden tarkistuksen (`__world.yard.spots`).
- Paluusillan kuljetus toimii, mutta 3D ei vielä myönnä palkintoja eikä kartta
  lisää `rewards`-kentän esineitä inventaarioon.
- Varkaudelle reagoi vain tietäjä rannalla (viesti, lippu, dialogi); muut
  esineet (pihan ruoka) eivät vielä laukaise mitään. Pudotetun esineen
  tallennusmuoto on varattu, mutta inventaarion pudotus-UI ja 3D-instanssin luonti
  puuttuvat.
- Kartta–3D-siirtymä lataa sivun uudelleen. Samassa ajossa mount/dispose
  vaatisi scene/world-singletonien laajemman elinkaarirefaktoroinnin.
- 3D-taistelun tasapainoa ei ole kattavasti pelitestattu. Suuntatorjunta,
  keihään kantama, usean vastustajan rytmi, etenevä nosto ja nuotion vahinko ovat arvioita.
  v07.01:n jälkeen ryhmät ovat vaarallisempia (aaltojen ja metsästysmaiden ryhmät viritettiin vuorottelulle),
  laulu katkeaa useammin, ja ryhmä uupuu samaan aikaan (yhteinen hiljainen jakso). Älä palauta id- tai
  järjestyspohjaista vuoroa: omistaja haluaa tilannepohjaisen katon.
- Louhen kilpisoturit ovat tarkoituksella vaarallisia; laulun keskeytys ja tasapaino odottavat omistajan
  testiä. Lumihiutalekarkotus puuttuu suunnitellusti.
- Noitasäe (v09.27): vartijat kulkevat usein Louhen ja sankarin välissä, joten moni säe parantaa soturia eikä osu
  sankariin; taistelu on siksi pidempi. Louhi ei kierrä esteitä reitinhaulla (askel liukuu tai pysähtyy) ja kääntyy
  paikallaan ilman askelleikettä. Louhen paikka on kuljettavan alueen reunan takana; askel sallitaan alueelle päin.
- Lähitaistelutorjunta ratkeaa tilan (`block`) eikä asennon mukaan: hetken vielä nouseva asento torjuu. Keihäsmiehen
  hitaampi torjunta-animaatio (tulossa) tehdään suurentamalla `BLOCK_RAISE.spear`ia, joka hidastaa myös
  keihästä kantavaa sankaria; jos vain vihollisen pitää hidastua, erota arvot silloin.
- Rauhallisen pihan väki ei reagoi taisteluun. Eläinten ja kyläläisten
  mallikohtaiset avoimet asiat ovat `docs/BLENDER_HANDOFF.md`:ssä.
- Järven vesi on yksinkertainen (ei vaahtoa, syvyysväriä tai aaltoja). Rantapolun matala pohja näkyy vain ylhäältä;
  sankarin kulmasta pinta heijastaa taivasta. Vihollisten kulkua syvän veden reunalla ja kannaksen jyrkillä rinteillä
  ei ole pelattu; rinteillä ei ole kulkurajaa.
- **FPS:** vanhalta peliläppäriltä ei ole tarkkaa mittausta. Laatuasetusta ei ole. Instanssinippuja ei rajata
  näkökentän mukaan. Aukioiden varvut ja heinät ovat kiinteitä kehiä origon ympärillä.
- Polunsuun käytävä ei katso kohtauksen omia esteitä (esim. pihan aita portin vieressä); polku on
  piirretty vain maaston väriin. Aloitus on aina ensimmäisellä polunsuulla, ei sillä, jonka suunnasta
  kartalta tultiin. Metsästä tuleva vihollinen voi juuttua runkoon (12 s:n jälkeen hyppäys aukiolle).
  Viholliset eivät pakene polunsuista; sankarin pako ei muuta kampanjaa (aallot alkavat alusta).
- Metsästys: täydellä jännityksellä nuolen perä on vasemman korvan kohdalla; naissankarin kilpi peittää
  tähdätessä vasemman alakulman. Nuolet puissa yli 2,2 m:ssä menetetään, samoin maahan jääneet nuolet
  kohtauksesta poistuttaessa. Ruoanlaittoa ei ole. 3D-sivun uudelleenlataus toistaa apajan (nuolet eivät
  enää täyty). Tiheällä kartalla apaja voi jäädä hiljaa syntymättä. Nuolten kivikartta ei huomioi kiven
  muutaman asteen kallistusta, ja pohjaltaan kapenevan kiven pullistuman alla (alle ~0,3 m maasta) nuoli voi
  pysähtyä hieman ennen pintaa. Juurakoilla, keloilla ja muilla esteillä on yhä lieriö tai laatikko.
- Pronssipalat eivät pinoudu: neljä neljännestä vie neljä tavarapaikkaa kuudesta.
- Markkinakaupan hinnat ja ensimmäisen käynnin tavaramäärät odottavat omistajan pelitestiä.
- Moottori on v0: ei ajastimia, `unless`-peruutusta eikä efektien ketjureaktioita.
  Tuntematon engine-versionumero luetaan sallivasti; semantiikkamuutos tarvitsee versionhaaran.
- Hylätty tallennus näkyy pelaajalle vain alapalkin viestinä, joka häviää ensimmäisestä liikkeestä. Talteen
  jää vain viimeisin hylätty. Palautustyökalua ei ole: matka palautetaan käsin `raw`-kentästä, kun vika
  on korjattu. Moottorilohkossa salliva luku vain pudottaa tuntemattoman.

## Seuraava tehtävä

Pelaa omalla koneella pidempi karttareitti. Arvioi sään ja kellon vaihteluväli, sateen ääni sekä
puolittuneen matkustusajan vaikutus ravinnon kulutukseen ja päiväkohtaiseen uusiutumiseen.

## Ei vielä aloiteta

- Vuodenajat, oikea pimeys ja säästä riippuvat havainto- tai liikkumissäännöt.
- Vihollisleireihin hiipiminen ennen metsästyksen säätöä ja erillistä vartijoiden havaintosuunnitelmaa.
- Louhen lumihiutalekarkotus ja muut uudet kyvyt ennen v09.27:n omistajatestiä.
- Täysi karttaeditori ja sivujuonigeneraattori.
- Pelaajan kirves.
- 3D-palkintojen tai ruokien lisääminen paluukuormasta inventaarioon.
- Yleinen quest-editori, laaja dialogipuu, ajastimet ja `unless`. Rannan tietäjän ja jousineidon kävely vasta
  rauhallisten kohtaamisten pelitestin jälkeen. Matkalaisparin perääntyminen on omistajan päätös 2026-12-15.
- Sepän pajan uudet kauppatuotteet ennen v08.06:n omistajatestiä.
- Inventaarion pudotus-UI ja pudotettujen esineiden 3D-instanssit.
- 3D-kohtausten mount/dispose ilman sivun uudelleenlatausta.
- Git LFS (omistajan päätös 2026-11-10: ei vielä).
- Isojen skannattujen puiden lataus ja kevennys.
- Markkinakalenteri ja varkaus markkinoilla.
- Kylä ja vihollisten pako. Muut riistalajit ja ruoanlaitto. Hirven
  osumakohtien painotus ja heittokeihäs vasta harjun pelitestin jälkeen.
- Aseiden laatuerot ja vahingon hajonta.

## Pysyvät päätökset

- Kilpi kuluu pysyvästi (omistaja 2026-12-12): taistelun ja aallon jälkeen palautuu 80 % sen aikana kärsitystä
  vahingosta. Alle 50 %:n kilpeä ei oteta vaihtokaupassa, ja samasta rajasta kilpeen tulee iso lovi.
  Hajonnut kilpi menetetään. Kilpiä voi kantaa useita, eivätkä ne pinoudu.
- Kypärä (omistaja 2026-12-12): sankarin päästä irronnut kypärä hajoaa 25 %:n todennäköisyydellä ja menetetään
  pysyvästi. Vihollisten kypärät eivät hajoa.
- Uusi matka generoi siemenestä 30 × 30 -saarikartan; aloitus on etelässä, markkinat suuren meren rannalla,
  ja sijoittelu sekä validaattori varaavat tilaa myös tuleville 3D-paikoille. Vanhoja tallennuksia ei migroida.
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
  Kohtaamisessa on 1–3 Pohjan soturia (45/35/20 %), enintään yksi kilpi, keihäs ja jousi.
  Pako kumpaa tahansa polkua: eteenpäin jää kohderuutuun, taaksepäin palaa lähtöruutuun (aika kuluu, ei
  uutta arvontaa); väijytykseen ei voi palata. Kuolema palauttaa kartalle ja vie kaikki ruoat (lihat, kalat,
  rieskat). Kaatuneet pysyvät vain kohtauksen ajan; poistuessa nostamaton saalis katoaa. Ruumiskohtainen
  saalis on vakaa siemenestä ja spawn-indeksistä (10 % kokonainen pronssiesine, 10 % puoli, 10 % neljännes,
  20 % 1–2 kalaa, 10 % soturin ase, josta 1/3 rikki, 40 % tyhjä; kilpimiehellä tyhjästä 10 % on hänen kilpensä
  75 %:n kunnossa, ellei se hajonnut taistelussa, 2026-12-12); jo otettu instanssi ei monistu reloadilla.
  Ehjä kirves on esine, jota ei voi ottaa käteen, kunnes pelaajan kirves tehdään.
- Kirves (2026-11-26): miekkaa lyhyempi, hitaampi ja raskaampi, ei pistoa, kuluttaa kilpeä enemmän.
- Louhi (2026-12-14): liikkuu taistelussa ja lyö noitarumpua 20–10 s välein; noitasäe −20 HP sankariin (ei horjutusta
  eikä iskun keskeytystä) ja kirous Pohjan Heikko Henkäys −20 % vahinkoa 20 pelipäivää, soturiin +20 HP. Säe kulkee,
  kunnes seuraava lyönti tai osuma haihduttaa sen. Kirous tarttuu aina (syrjäyttää tarvittaessa siunauksen).
