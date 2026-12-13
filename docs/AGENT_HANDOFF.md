# Agent handoff — 3D Kalevala

Kanoninen pelikoodin ja integraation nykytila. Pidä tämä alle noin
400 rivin / 30 kt:n. Blender- ja asset-tila on `docs/BLENDER_HANDOFF.md`:ssä.
Säännöt: `AGENTS.md`, kohta "Handoff: kontekstiin mahtuva, ei hautausmaa".

## Nykytila

Päivitetty: 2026-12-13 (Codex, kotikone; pohja `origin/main` `32201b6`).

- **Apajat v09.22.00**, branch `codex/hunt-grounds` (tarkista merge-tila). Koodi valmis. Deployattu: ei.
  Käsin testattu: harjun ja erämaan aloitus, C-hiipiminen ja noin 58–60 FPS alussa. Lisäksi selaimen
  savutestissä molemmilla maastoilla esiintyi kaikki kolme lajia, tehtäväharjulla oli uros ja molempia
  torahammaslaatuja siirtyi ruhosta inventaarioon lihan ohella. Koko jahtia ei pelattu. Konsolissa oli
  aiemmallakin versiolla näkynyt v11-tallenteen hylkäys.
  `bun install --frozen-lockfile`, `bun run test --maxWorkers=4` (872), `bunx tsc --noEmit`,
  `bun run lint` ja `bun run build` läpi.
  `hunt/spawns.ts` arpoo lisälajit ennen sijoittelua. Harjun itäiset vesakot ovat lauman lähtöpisteitä.
  Jänikset ja sika aloittavat länsikuusikossa. `hunt/boar.ts` valitsee pakoreitille sisämaan kohteen
  alle 8 m:n päässä rajasta ja jatkaa pakoa 24 m kerran. Testit kattavat kummankin apajan rajageometrian.
- **Nuolet kivissä v09.21.01** mainissa. Kiviin osumista ei pelattu käsin. `collision.ts`:n `relief`
  lukee kiven pinnan mallista nuolia varten (`propRelief`, ruutu 0,06 m).
- **Nuotiot v09.21.00** mainissa. Taistelua nuotion ääressä ei pelattu (törmäys 0,75–0,9 m, vahinkoalue 0,35 m
  sen ulkopuolella).
- **Tehtäväloki v09.20.00** mainissa; juoniketjut odottavat kokonaista pelitestiä (`docs/QUEST_JOURNAL.md`).
- **Tehtävien liittäminen:** `world/questJournal.ts` lukee kampanjan lippuja, esineitä ja paikkoja.
  Uudelle tehtävälle lisätään pysyvä tunniste, FI/EN-vaiheet ja tarvittaessa tunnetun paikan tunniste.
  Dialogi tai maailmasääntö tallentaa liipaisimen normaaliin kampanjatilaan. Kartta ja 3D käyttävät samaa rekisteriä.
  Laajennusohje, juonikaavio ja savutestin lähtötila ovat `docs/QUEST_JOURNAL.md`:ssä.
  3D:n kohdepainike käyttää tavallista lähtösääntöä. Se voi tappaa parantamatta jätetyn jousineidon.

- **Inventaario ja saalis v09.19.00** mainissa. Pinot yhdistyvät ja kuluvat klikatusta pinosta; omistajan
  pelitesti puuttuu (seuraava tehtävä).
- **Naissankarin selkäviini odottaa koodia (Codex).** `villagers_f.glb` (PR #183): selkäviini on poistettu
  `char_jousineito_base`sta omaksi solmukseen `char_jousineito_viini`. Lisää se `Fighter.build`in `keep`-joukkoon
  naissankarille ja näytä `applyEquipmentCarry`ssä, kun kilpi **ei** ole selässä (käänteinen hihnan ehdolle:
  omistaja valitsi piilon kilven alle). Siihen asti viini ei näy sankarilla. Kilven uusi paikka tulee
  `mount_kilpi_selka_f`stä ilman koodia (katsottu pihalla levossa ja juostessa, ei läpimenoa).
  Avoin päätös: jousi piirtyy selässä kilven päälle (omistajan kuvassa).
- **Kaadettu hirvi** (`moose.ts` `settleCarcass`, `hunt.ts` `breakBuriedArrows`): koko jahtia ei pelattu käsin.
- **Äänet:** Puukilven osumaäänten tasapaino muun taistelun seassa odottaa kuuntelutestiä.
- **Kypärän hajoaminen ja kaatuneen kilpi saaliina (v09.16.00)** mainissa. Kypärän hajottavaa ylälyöntiä ei pelattu.
  Koodi: `ARMOUR.helmetBreak`, `hero.ts` `breakPlayerHelmet`; `ambushLootFromRolls(…, shield)`, `lootAfterFall`;
  `SceneItemDefinition.condition` kulkee ottoon. Debug `__game.breakHelmet()`.
- **Kilven pysyvä kuluminen (v09.15.00)** mainissa. Kampanja: `ItemStack.condition`, `CampaignPlayer.offHandCondition`
  (0–1, puuttuva = ehjä, salliva luku), `ITEMS.*.wears`, `tryEquipItem(…, stackIndex)`. 3D: `hero.ts`
  `savePlayerShield` joka osumasta, `recoverPlayerShield` kun `g.enemies` tyhjä eikä `g.danger` sekä
  `returnToMap`issa; harjoituskilpi uusiutuu aalloittain. Ulkoasu `SHIELD_HOLES` (myös nuolten osumatesti),
  `SHIELD_GOUGES`, `uWear` 0–4. Kauppa `sellWorn`. Debug `__game.shieldCondition(c)`, `wearShield(n)`.
- **Miekan torjuntaääni (v09.14.01)** mainissa. `audio.ts` lataa MP3:n kerran 3D:n alussa; synteettinen kolahdus
  soi ennen latautumista. Avoin: äänenvoimakkuutta ei arvioitu kuuntelemalla taistelussa.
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
- **Metsälinnut ja hirvet.** Koko jahtia ei pelattu käsin.
  `birdModels.ts` lataa GLB:n apajoilla. Piirtokutsu per laji. Korpin latvapaikat vähintään 8 m:n puissa.
  Jos metsä-GLB:n rungot muuttuvat, tarkista `birds.ts`:n runkopisteet. Debug: `__world.birds.list`.
- **Jousiviholliset:** `enemyRoster.ts` (jousimies, 4 nuolta, varamiekka), `ambushRoster` 25 %, `waves.ts` viimeinen aalto.
- **Jousitaistelu:** `projectileTrace.ts` (ensimmäinen este-, maa-, riista- tai hahmo-osuma), `arrowCombat.ts`
  (luukohtaiset osuma-alueet, kilven pinta, kiinnitys; pohja heittokeihäälle; vahinko sankariin 18, vihollisiin 27
  ennen panssaria), `arrowDefense.ts` (kilpitorjunta, suojareitit). `__game.hunt` näyttää lennon.
- **Tietäjän koti `sagehome`:** `sageRite.ts`, `engine/sageLesson.ts`, `seatMotion.ts`, `folkSeat.ts`;
  `placeSageHomeInstance` viimeisenä omasta virrastaan. Savutesti: `__world.sage.rite()`.
- **Ohjaus 3D:ssä:** `hero.ts` ja `weaponQuickDraw.ts` pitävät kädessä olevan aseen erillään kampanjasta.
  1–5 kytkevät aseen esiin/pois, X toimii kuten 5. Jousella voi ampua apajoilla ja taistelussa.
  Hiipiminen C (vaihdettava), nopeus 0,5×. `hunt/senses.ts`: ensihavainto 0,7×, lähireaktiot ja osumaääni säilyvät.
- **Vainolaisvihjeet (v09.01):** `map/storySites.ts`, `engine/raiderCamp.ts`, `content.ts`. `raider-first/second`
  käyttävät `clearing`-maastoa omalla kahden soturin Encounterilla; eivät laukaise kampanjavoittoa. `raiders.*`
  tallentaa antajan, arvan, tyhjän käynnin ja voiton. Kartan lataus (`removeFinishedRaiderCamps`) poistaa käydyn
  tyhjän leirin sekä voitetun leirin, jonka noitakalu on otettu. 3D tunnistaa leirin lipuista, ei instanssista.
  Harjun tehtävä-ID `hunt-healing` säilyy URL:ssa apajan kuluttamisen jälkeen ja takaa uroksen. Uusi sarviretki
  onnistuu pyytämällä tietäjältä uudelleen. Harjut eivät kuulu jänisapajien neljän paikan kiintiöön.
  Neito: `archer.wounded` kolmannesta polkuväijytyksestä (`world/progress.ts`, `map/app.ts`),
  `song.heal.learned` vasta sarvimaksun ja onnistuneen oppitunnin jälkeen.
  Tasapainoa ja koko matkan rytmiä ei ole pelattu käsin läpi.
- **Hirvet.** `esker.ts` (harjun maasto ja näkölinja), `hunt/moose.ts` (lauma), `engine/moose.ts` (saalis ja osumat).
- **Rantamarkkinat `market`** ovat pysyvä karttainstanssi. Esc-oikotie käyttää samaa varastoa.
- **Vaihtokauppa.** `marketTrade.ts` (arvio ja vaihto `CampaignStore`n kautta), `marketTradeStock.ts` (siemenestä,
  pysyvä varasto; pajan nuolet 30 päivän jaksoissa), tinkimissieto 2 hylkäystä ja porttikielto nollautuvat 45 päivän
  jaksossa. Repliikit `marketTradeLines.ts`.
- **Jousineidon arkipuhe (`content.ts`):** nuolia kerran viisi, kun omia ≤ 5; haavoittuneena vain haava ja viesti.
- **Väijytykset:** `ambushMapStep` tallentaa `ambush.chanceSteps`- ja `ambush.cooldown`-laskurit.
  `ambushTerrain.ts` sisältää maastojen painot ja reittitunnisteen. `world.ts`:n `AMBUSH_SCENERY` liittää
  maaston 3D:hen saman `ambush`-kohtauksen sisällä. Vanha tunniste avaa metsäpolun. Debug `__map.ambushChance`,
  `__map.setAmbushChance(1)`. Saalis otetaan atomisesti `tryTakeSceneItem`illä.
- **Uusi kohtaus tarvitsee `world.ts`:n kohtausketjuun oman haaran** (muuten pihan näkymätön aita tulee mukaan).
- **Sepän paja (v08.06, `smithyLayout.ts`, `smithyLife.ts`, `world.ts`, `world/content.ts`).** Käynti arpoo
  työn tai kaupan kokoonpanon; assetit latautuvat vain pajassa. `smithy.spear` ja `.greaves` alkavat
  varkautena; kahdeksan `meat`-esinettä avaa yhden, toinen kauppa 30 pelipäivän päästä lähdöstä. Sällin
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
- **Polunsuusta poistuminen (`src/engine/exit.ts`).** 1 s:n häivytys (`#exitFade`), jonka aikana peli jatkuu;
  kuolema tai paluu peruu. `?return=map`: `postLeftBehind` → `returnToMap(scene, mapDir)` → kartta
  astuu ruudun `exitDir`iin. Vihje "Polku vie pois" alle 6 m:stä. `__game.exitState()`.
- **Metsä ja kamera.** `Forest` vaihtaa lähimallit `forest_lod.glb`:hen Bayer-kaistalla (`nearR` 48,
  erämaa 38; `farR` 135). Kamera vetäytyy rungon eteen; `foliageFade.ts` häivyttää lähilehvästöä.
  Debug: `__world.forest`, `__world.forestNear(r)`, `__game.drawLoad()`.
- **Erämaa `wilds`:** Esc-oikotie ja `?scene=wilds`. Piirtokuorma alussa ~0,96 milj. kolmiota.
- **Paperinukke ja inventaario.** Kuusi peruspaikkaa, reppu (0–12 lisäpaikkaa, `storageCapacity`), seitsemän
  varustepaikkaa ja viisi asepikavalintaa; kartta ja 3D:n tauko (`I`) käyttävät `ui/inventoryView.ts`:ää.
  Pohjavahinko on voima × varustetun lähitaisteluaseen kerroin. Suoja on jatkuva vähennys, kypärä ja
  kilpitorjunta ratkeavat osumasta. `transition.ts`:n kampanjamuuntimet koskevat sekä lukua että 3D-voimaa.
  `songSlots` antaa inventaariolle laulut. `consumeFood` käyttää klikatun pinon indeksiä.
  `moveInventoryStack` tukee yhdistämistä ja osamäärää. Jakamiselle ei vielä ole käyttöliittymää.
- **3D-varusteet ja suoja.** Modulaariset base/mail/greaves/shoes-solmut ja `sword_sky_iron`. Rengaspaita × 0,85,
  säärisuojat × 0,95; vain ylälyönti irrottaa kypärän (koko isku torjutaan). Arvot `combat.ts`:n `ARMOUR`issa.
- **Leirin arvonta.** `camp` sijoitetaan reunakaistalle vähintään kahdeksan ruudun päähän alusta ja lukitaan
  lipulla `louhi.banished`. `archer`-pihan jousineito antaa oman GLB-mallin `sky_iron_sword`in (vahinko 1,3).
- **Louhen yhteenotto ja karkotus (v08.05).** Puhdas `louhiEncounter.ts` + `engine/louhi.ts`: haaste tai Pohjolan
  unen 2.–3. riimu kutsuu kerran kaksi soturia; Louhi on paikallaan ja vahingoittumaton, suolaulu 8 m:n sisältä.
  Pohjolan uni taistelussa ≤ 6 m → `song.performed` → `louhi.banished`. Toiminnat `idle|sing|hit` (`folk.ts`).
- **Maailmamoottori v0 (V2), `src/world/`**, Three.js- ja DOM-vapaa: `registry.ts` (liput, laskurit;
  **uusi lippu lisätään tänne**), `conditions.ts`, `effects.ts` (atominen, ei koske `worldMinutes`iä;
  UI-toimet `OutAction`eina), `engine.ts` (`postEvent`; ei ajastimia eikä ketjureaktioita), `content.ts`
  (**pelin oikea data**). Jokaisella säännöllä ja dialogilla pakollinen `intent`. Konsoli `__world`:
  `flags`, `counters`, `post`, `explain`, `describe()`, `items`. Dialogi 3D:ssä `engine/dialogue.ts`.
- **Rauhallisten 3D-kohtausten esineet.** `sceneInteraction.ts` valitsee katseakselilta enintään 2,8 m:n
  päässä olevan esineen (tai `Pickable`n). Käytä-ele lukitsee kohteen; tallennus ennen 3D-juuren poistoa,
  epäonnistunut tallennus jättää esineen paikalleen.
- **Esinedomain ja pysyvyys.** `CampaignWorld.sceneItems`: otetut instanssit, `allowed|theft`-poikkeamat,
  varkaustietueet ja varaus pudotetuille esineille (UI:ta tai malleja ei vielä ole). `setSceneItemTakeMode`
  on kytketty tietäjän dialogiin. Uusi matka alkaa kolmella ohrarieskalla.
- **Rauhan kävely ja eleet** (`fighter.ts`, `interact.ts`, `engine/{hero,melee,animate}.ts`): rauhassa
  (`heroAtPeace`) iskunappi = `talk`, torjuntanappi = `use`; eleet ovat `gesturePose()`-avainkehyksiä ja
  vaikutus ratkeaa `gestureEffect`issä (`TALK_ZONE` 2,3 m / ±60°). Puhuteltava väki `world.ts`:n `solid()`ista.
- **Naissankari 3D:ssä.** `PLAYER_LOOK.female` kampanjasta; `Fighter.build` ottaa vartalon, huotran ja
  hihnan `villagers_f.glb`:stä (`char_jousineito`) ja varusteet `characters.glb`:stä (`attachFemaleGear`).
  **Avoin:** omistajan näkemä leijuva musta kypärä aloitusvalikossa (Chrome/Edge) ei toistunut;
  v03.05.01:n korjaus vahvistamatta. Keihästä ja kilvetöntä asetta naisella ei ole katsottu.
- **Järven rannat.** `lakeside` on rauhallinen mökki-, tuli-, laituri-, vene- ja tietäjäkohtaus;
  `lakeruin` on saman maaston tuhoutunut versio. Syvä vesi estää kulun. Tietäjän paikka arvotaan padalle,
  ovensuuhun tai laiturille ja koira yleensä hänen lähelleen (`__world.lake`). Repliikit eivät saa olettaa
  tulta. Mallit: `BLENDER_HANDOFF.md`.
- **Savutesti:** 3D alkaa painikkeesta `#startBtn`. Piilotetun paneelin mittaus `__game.renderBench(n)`.
  Jos automaattilataus häiritsee, käytä puhdasta dev-palvelinta tai koottua peliä.
- **Laulun tahmaus heikolla koneella:** shaderisiirto (v05.00.01) vahvistamatta; jos tahmaa, poista ensin
  säekaarten `verseGlow` (CSS `drop-shadow`). Opetuksen kaaripolku on tarkistettu vain koodina.
- **Kartta:** `map/generator.ts` ja `map/app.ts` piirtävät 30 × 30 -saarikartan Canvas 2D:llä.
  `?scene=<id>&return=map` lataa `scene3d.ts`:n. `generateMap` välimuistittaa 16 siementä.
  `mapPan.ts` liikuttaa näkymää ja `siteHints.ts` piirtää vihjeet erilliselle tasolle.
- **Aika ja kylläisyys.** Kulku kohderuudun mukaan (niitty 1/6 päivää, kallio 1/2, silta 0,4),
  kylläisyys −3,6/päivä.
- **Kampanjatallennus** (`campaign.ts`, `storage.ts`): `campaign.v12` hyväksyy vain
  `kalevala-generated-30-v2`-kartan. Hylätty tallenne kopioidaan `campaign.rejected`-avaimeen.
- **2D↔3D-sillat.** `transition.ts` vähentää nälkäisessä taistelussa HP- ja staminakattoa 20,
  nääntyneenä 40; vaikutus on idempotentti eikä koske ystävällisiä kohtauksia. Paluukuorma
  `laulun-miekka.scene-return.v1` kulutetaan kerran. Valikko, polunsuu ja voitto välittävät
  `revealedSiteIds`-listan käynnin tunnetuista uusista paikoista. `rewards` on tyhjä varaus.
- **Taistelun kestävyys:** kevyt isku 6, raskas 12, torjunta 4 ja torjunta-asento 1,5/s. Palautuminen 1/s.
  Pelaajan lisähinta koskee myös ohilyöntejä, raskaita iskuja ja kilpityöntöjä. Tauko lasketaan viime iskun
  laukeamisesta. Jos kestävyys ei riitä lisähinnalliseen kevyeen iskuun, pelaaja lyö heikon iskun.
- **Riippuvuustarkistus:** 2026-12-07: Vite 8.4.1 mainissa, `bun audit` puhdas, mitään ei odota.
- Debug: kartalla `window.__map` (tila, `move`, `enterSite`, paluukuorma),
  3D:ssä `window.__game`. Selainpaneelin fokus voi pysäyttää 3D-pelin.

## Tunnetut rajoitteet ja riskit

- Kilven kuluminen muuttaa tasapainoa: aallot eivät enää anna uutta kilpeä, ja kilpiä saa vain sepältä.
  Kulumisvaiheet 1–2 (naarmut) ovat kaukaa hienovaraisia; lovet (3–4) erottuvat selvästi. Hajoava kypärä
  lentää päästä kuten ehjäkin; hajoamisen kertovat vain viesti ja kipinät.
- Sepän työliikkeet ovat koodilla tehtyjä asentoja. Työpäivänä koira on sisällä (repliikki).
  Uuden kauppatuotteen lisääminen vaatii toistaiseksi myös sepän kahden takeMode-efektilistan laajentamisen.
- Generoidut kartat, matkavauhti ja kylläisyys 3,6 pistettä/päivä kaipaavat pidempää pelitestiä.
  Pihaniitty voi liittyä valmiiseen aukeaan. Kerää
  Esc-valikon arviot useista kartoista ennen sääntöjen kiristämistä.
- Jokigrafiikassa ei vielä haaroja, koskia, venettä eikä vesianimaatiota; generaattori tukee 1–2 siltaa.
- Kävely (v08.14): kävelijät eivät väistä toisiaan reitinhaussa (odottavat 2 s ja kulkevat läpi) eivätkä
  kanoja; koiraa ne odottavat 2 s, ja koira väistää itse. Pelaajan seistessä tiellä kävelijä odottaa.
  Koira ei laukkaa eikä haistele, ja kääntyminen paikallaan on kävelyleike. Vasarapäivänä seppä ei
  osoita oikealla olevaa telinettä, vaan ojentaa vasemman kätensä vartalon eteen. Emännän helma pullistuu askeleessa hieman (ei repeämää lähikuvassa).
- Paperinukke ei kerrostu vaatekappaleittain; hansikkailla ei 3D-meshiä eikä kengillä/hansikkailla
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
- Lähitaistelutorjunta ratkeaa tilan (`block`) eikä asennon mukaan: hetken vielä nouseva asento torjuu. Keihäsmiehen
  hitaampi torjunta-animaatio (tulossa) tehdään suurentamalla `BLOCK_RAISE.spear`ia, joka hidastaa myös
  keihästä kantavaa sankaria; jos vain vihollisen pitää hidastua, erota arvot silloin.
- Rauhallisen pihan väki ei reagoi taisteluun. Eläinten ja kyläläisten
  mallikohtaiset avoimet asiat ovat `docs/BLENDER_HANDOFF.md`:ssä.
- Järven vesi on yksinkertainen (ei vaahtoa, syvyysväriä tai aaltoja).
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

Omistajan pelitesti: aja villisika apajan laidalle ja tarkista, että se koukkaa puiden välistä takaisin sisämaahan ja jää kaadettavaksi sopivan matkan päähän.

## Ei vielä aloiteta

- Vihollisleireihin hiipiminen ennen metsästyksen säätöä ja erillistä vartijoiden havaintosuunnitelmaa.
- Louhen lumihiutalekarkotus, liikkuminen tai uudet kyvyt ennen v08.05:n omistajatestiä.
- Täysi karttaeditori ja sivujuonigeneraattori. Väijytyksen rantaversio vasta metsäpolun pelitestin jälkeen.
- Pelaajan kirves.
- 3D-palkintojen tai ruokien lisääminen paluukuormasta inventaarioon.
- Yleinen quest-editori, laaja dialogipuu, ajastimet ja `unless`. Rannan tietäjän, jousineidon ja uusien
  matkalaisten kävely vasta näiden rauhallisten kohtaamisten pelitestin jälkeen.
- Sepän pajan uudet kauppatuotteet ennen v08.06:n omistajatestiä.
- Inventaarion pudotus-UI ja pudotettujen esineiden 3D-instanssit.
- 3D-kohtausten mount/dispose ilman sivun uudelleenlatausta.
- Git LFS (omistajan päätös 2026-11-10: ei vielä).
- Isojen skannattujen puiden lataus ja kevennys.
- Eestiläisen kauppiaan omat tuotteet ja ostotarpeet, markkinakalenteri ja varkaus.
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
- 2D-kartta käyttää Canvas 2D:tä ja 48 × 48 px:n tiiliä. Terrain on
  yksinkertainen, merkityspaikat kalliomaalaushenkisiä ja UI:n identiteetti
  tulee karjalaisesta kirjonta-/käspaikkageometriasta.
- Karttaliike on nelisuuntainen. Paljastus on pysyvä 3 × 3 alue myös viistoon.
- Vain sankarin nykyinen 3 × 3 on aktiivisesti näkyvä. Löydetty maasto jää
  muistiksi sumun alle. Löydetty kiinteä paikka näkyy sumussa himmeänä;
  tuntematon paikka ja liikkuva kohtaaminen eivät näy sumun läpi.
- Kartalla ei ole erillistä liikevoimaa. Maaston aika vähentää kylläisyyttä;
  kylläisyys ei tapa. Kampanjatila on eri asia kuin 3D:n `Actor` ja aika.
- Karttakalenterissa yksi kuunkierto on 180 tausta-aikayksikköä ja 28 päivää.
  Tausta-aikaa tai yksittäisen siirron kustannusta ei näytetä pelaajalle.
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
  Harju ja suo arvotaan tasan, kallio painottaa harjua ja suo suopolkua kertoimella 1,2.
  Kohtaamisessa on 1–3 Pohjan soturia (45/35/20 %), enintään yksi kilpi, keihäs ja jousi.
  Pako kumpaa tahansa polkua: eteenpäin jää kohderuutuun, taaksepäin palaa lähtöruutuun (aika kuluu, ei
  uutta arvontaa); väijytykseen ei voi palata. Kuolema palauttaa kartalle ja vie kaikki ruoat (lihat, kalat,
  rieskat). Kaatuneet pysyvät vain kohtauksen ajan; poistuessa nostamaton saalis katoaa. Ruumiskohtainen
  saalis on vakaa siemenestä ja spawn-indeksistä (10 % kokonainen pronssiesine, 10 % puoli, 10 % neljännes,
  20 % 1–2 kalaa, 10 % soturin ase, josta 1/3 rikki, 40 % tyhjä; kilpimiehellä tyhjästä 10 % on hänen kilpensä
  75 %:n kunnossa, ellei se hajonnut taistelussa, 2026-12-12); jo otettu instanssi ei monistu reloadilla.
  Ehjä kirves on esine, jota ei voi ottaa käteen, kunnes pelaajan kirves tehdään.
- Kirves (2026-11-26): miekkaa lyhyempi, hitaampi ja raskaampi, ei pistoa, kuluttaa kilpeä enemmän.
