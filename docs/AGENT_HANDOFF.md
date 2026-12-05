# Agent handoff — 3D Kalevala

Kanoninen pelikoodin ja integraation nykytila. Pidä tämä alle noin
400 rivin / 30 kt:n. Blender- ja asset-tila on `docs/BLENDER_HANDOFF.md`:ssä.
Säännöt: `AGENTS.md`, kohta "Handoff: kontekstiin mahtuva, ei hautausmaa".

## Nykytila

Päivitetty: 2026-12-05 (Codex, Windows; pohja `origin/main` `dbfb41a`)

- **v09.01.00**, branch `codex/story-clues-and-healing`; koodi valmis, ei deployattu eikä omistajan käsin testaama.
  Vainolaisvihjeet: `map/storySites.ts`, `engine/raiderCamp.ts`, `content.ts`. Pysyvät `raider-first/second`
  käyttävät `clearing`-maastoa omalla kahden soturin Encounterilla; eivät laukaise kampanjavoittoa.
  `raiders.*` tallentaa antajan, arvan, tyhjän käynnin ja voiton; noitakalu säilyy noudettavana tavaranyytistä.
  Harjun tehtävä-ID `hunt-healing` säilyy URL:ssa apajan kuluttamisen jälkeen ja takaa uroksen. Uusi sarviretki
  onnistuu pyytämällä tietäjältä uudelleen. Harjut eivät kuulu jänisapajien neljän paikan kiintiöön.
  Neito: `archer.wounded` kolmannesta polkuväijytyksestä (`world/progress.ts`, `map/app.ts`),
  `song.heal.learned` vasta sarvimaksun ja onnistuneen oppitunnin jälkeen. Vanhan v12-matkan jo suoritetut
  neito-/uhrivaiheet säilyttävät tietonsa `restoreStoryKnowledge`ssa; tallennuksia ei nollata.
  Tarkistukset: `bun install --frozen-lockfile`, `bun run test --maxWorkers=2` (62 tiedostoa / 693 testiä),
  `bun run lint`, `bun run build` läpi. Neljällä työntekijällä 691/691 läpi ennen viimeistelyä; myöhempi
  selain/build-kuormainen ajo aikakatkaisi `birds`, `yardMeadows` ja suuren leiritestin. Kahden työntekijän
  lopputarkistus läpi; uuden 600 sijoituksen leiritestin aikaraja on rajatusti 90 s CI-kuormaa varten.
  Selain: oma @Browser / 127.0.0.1:5173, testifixtureilla tyhjä/miehitetty leiri, voitto, saaliin uudelleenlataus
  ja otto, seisova terve/makaava haavoittunut neito, tietäjän noitakalu- ja sarvihaarat sekä tehtäväharjun uros.
  Ei konsolivirheitä. HUD noin 67–120 FPS tässä selaimessa; ei vertailuläppärin mittaus. Taistelun voitto
  simuloitu savutestissä, tasapainoa ja koko matkan rytmiä ei pelattu käsin läpi.
  Gauntletissa korjattu: pysyvän saaliin harhaanjohtava katoamisohje, epäsuorat kuolemanvaroitukset,
  vanhat aloituslauluodotukset ja raskaiden karttatestien turhat toistot/aikarajat.
- **Hirven käytös (v08.22, `hunt/moose.ts`).** Näkö 32 m, pako heti alle 13 m. `env.depth` = hirvenaisti
  (`walkableDepth`): `edgeSteer` kääntää sisämaahan, kun 9 m edessä on alle `edgeMargin` 14 m. `pickFleeTarget`
  (24 suuntaa: avoin juoksu, etäisyyden kasvu, syvyys, ohitusväli `passDistance` 18 m). Kääntyminen rajattu
  (`turnRate`), liike katseen suuntaan; paikallaan kääntyvä soittaa askelleikettä (`mooseTurning`). Haavoittunut:
  `runOut` 3–6 s → `alone` (erkanee sivuun uhasta poispäin, oma `ownHome`, oma vahti `aloneSight`/`restSight`,
  `soloFlee`; ei palaa laumaan) → `rest` 30–50 s; lauma asettuu `splitDistance` 40 m:n päähän (`awayFromLoners`).
  Yksilöt (v08.22.01): `pending`/`delay` (`noticeDelay`, `fleeDelay`), `gait`, `phase`, `look`, `turnMul`; moottori
  aloittaa silmukkaleikkeet satunnaisesta kohdasta. Kaula painuu (`droopNeck`, `DROOP`).
- **Harju ja hirvet (v08.20).** Puhdas `src/esker.ts` (laki `ridgeX(z)`, kovera profiili `ridgeMix`, suppa,
  polut, vesakot `ESKER_BROWSE`, `terrainLineOfSight`) ja `src/hunt/moose.ts` (lauma `MooseHerd`: calm/wary/flee,
  luvut `MOOSE`). `engine/moose.ts`: mallit, leikkeet, osumapallot luista (`computeSpheres`, legs pois),
  kiinnitys luuhun, ruho (`takeMooseCarcass`: liha, `moose_antlers` sarvipäältä, `moose_hide` 70 %). Verijälki
  (sika ja hirvi): `hunt/blood.ts` (`nextBloodGap` 1,8–4,2 m, 15 % pidempi aukko; `bloodSplat` ryväs),
  piirto `dropTrail` (`engine/boars.ts`); osumakohdan roiske yhä `dropBlood`. `world.ts`: `ESKER`, `HUNT_LAND = WILDS || ESKER` (koko, metsä, sumu, linnut),
  `placeEsker`, `eskerCover`; `put(..., { solid: false })` taimille. Kartta: `SiteInstanceKind` `esker`
  (`HUNT_RULES.eskerShare` 1/3 omasta rng-virrasta, ei suolle), `isHuntInstance` kattaa molemmat. Kamera:
  puomi pysyy 0,45 m maaston yllä (`camera.ts`). `noise.ts` jakaa `rand`/`noise2`.
- **Rantamarkkinat `market`** (friendly) ovat pysyvä karttainstanssi suuren, kartan reunaan liittyvän meren
  rannalla. Sijainti arvotaan omasta virrastaan; Esc-oikotie käyttää samaa varastoa. `marketLayout.ts`: kojut,
  laiva ja väen asemat; `world.ts` näyttää keihäät, kilvet, kontin ja pöytäruuan tallennetun varaston mukaan.
- **Vaihtokauppa.** `marketTrade.ts` (arvio ja vaihto `CampaignStore`n kautta), `marketTradeStock.ts` (siemenestä,
  pysyvä varasto; pajan nuolet 30 päivän jaksoissa), tinkimissieto 2 hylkäystä ja porttikielto nollautuvat 45 päivän
  jaksossa. Repliikit `marketTradeLines.ts`.
- **Nuolet kuluvana resurssina (v08.12).** `bow` (essential: ei tuhottavissa) ja `arrow` (pino 15) ovat
  inventaarioesineitä. Skeema 10: `withArcheryKit` antaa v1–v9-matkalle jousen ja 15 nuolta.
  3D: `arrowsLeft()` lukee inventaariota, `spendArrow()` tallentaa laukauksen heti.
  Poiminta (maasta ja ruhosta) arpoo `ARROW_BREAK_CHANCE` 0,25 (`hunt/archery.ts`); ruhon ehjät lisätään
  `addUpTo`illa niin monta kuin mahtuu. Pikavalinta 5 ja X vaativat `hasBow`in.
- **Jousineidon arkipuhe (`content.ts`).** Terveenä paja ja harju avautuvat nuolilahjasta riippumatta;
  nuolia saa kerran viisi, kun omia on ≤ 5. Haavoittuneena vain haava ja viesti kisällille/pajan paikka.
- **Väijytyksen tauko ja saalis (v08.09–v08.10).** `ambushCooldownStep` + laskuri `ambush.cooldown` (max 4,
  vain `ambushCanHappen`-askel vähentää). Saalis ruumiskohtainen siemenestä; ase `ambushWeaponKind(look)`, `axe` ja
  `broken_*` ovat `SalvageItemId`-esineitä. Otto `tryTakeSceneItem`illä (atominen); nostamaton katoaa poistuttaessa.
- **Uusi kohtaus tarvitsee `world.ts`:n kohtausketjuun oman haaran** (muuten pihan näkymätön aita tulee mukaan).
- **Väijytys (v08.08; `ambush.ts`, `engine/ambush.ts`, `map/app.ts` `move`).** Paikaton, ei-paluu-siirto →
  `rollsAmbush` (5 %) → `openScene("ambush", "ambush-<siemen>-<suunta>")`; `__map.setAmbushChance(1)`. 3D:
  `configureAmbush`, `back` → lähtöruutu, `forward` → jää. `Encounter`-koukut `keepCorpses`, `onPlayerDeath`.
- **Pohjan soturit (v08.07).** `FighterLook` (`fighter.ts`), kirves `combat.ts`; `ai.ts` arpoo aseen omista iskuista.
  Debug `__game.addWarrior(look, x, z)`.
- **Sepän paja (v08.06, `smithyLayout.ts`, `smithyLife.ts`, `world.ts`, `world/content.ts`).** Käynti arpoo
  työn tai kaupan kokoonpanon; assetit latautuvat vain pajassa. `smithy.spear` ja `.greaves` alkavat
  varkautena; kahdeksan `meat`-esinettä avaa yhden, toinen kauppa 30 pelipäivän päästä lähdöstä. Sällin
  kertadialogi paljastaa neidon maatilan. Paljemorphit ja kisällin IK lukevat samaa `actionTime`-kelloa.
- **Villisika (v08.04, `hunt/boar.ts` + `engine/boars.ts`).** 0–2 sikaa, luvut `BOAR`-vakiossa; lyönnit
  `melee.setCreatureStrike`. `g.danger` kumoaa `heroAtPeace`n. Lukitus ei tunne sikaa.
- **Pohjolan uni (`content.ts` `ASK_SONG`).** Noitakalun näyttö → `sage.charmSeen`; laulupyyntö →
  `sage.offeringAsked` + `revealSite cairn-b`; vasta sitten kaksi lihaa → `offering.made` → opetus.
- **Pitkäkestoiset efektit (v08.01, `map/longEffects.ts`)**: kolme paikkaa, `addLongEffect`,
  `transition.applyLongEffects`. **Kuppikivi** (`cupstoneDialogue`): `ukko_blessing` + `markMoon`.
- **Mökki ja kalmistot ovat instansseja (v08.00, `map/sites.ts`)**, arvotaan rannoille (`placeShoreSites`).
- **Piha (`content.ts`, `world.ts`, `yardLife.ts`).** Neito terveenä/parannettuna seisoo, haavoittuneena
  makaa vuoteella. `housewifeDialogue(npc)` (`emanta`, `emanta_b`): huhu, kuukausittainen
  apaja, tervehdykset `meetingRules`; ruoka `householdFood`/`theftRule` (`world/instances.ts`).
  Väen ja eläinten paikat arvotaan käynnittäin (`pickSpot`, `planYardAnimals`; `__world.yard`).
- **Kohtausmalli (`src/sceneLayout.ts`, puhdas).** `SceneLayout`: kuljettava monikulmio `bounds`, `arena`
  ja polunsuut `exits` (`mapDir`); kuljettava = monikulmio tai polunsuun käytävä, rajaus `clampToWalkable`.
  Vanhat kohtaukset ovat 11 m:n ympyröitä. Konventio: 3D:n −z = pohjoinen, +x = itä.
- **Polunsuusta poistuminen (`src/engine/exit.ts`).** 1 s:n häivytys (`#exitFade`), jonka aikana peli jatkuu;
  kuolema tai paluu peruu. `?return=map`: `postLeftBehind` → `createEmptySceneReturn(scene, mapDir)` → kartta
  astuu ruudun `exitDir`iin. Vihje "Polku vie pois" alle 6 m:stä. `__game.exitState()`.
- **Metsä ja kamera.** `Forest` vaihtaa lähimallit `forest_lod.glb`:hen Bayer-kaistalla (`nearR` 48,
  erämaa 38; `farR` 135). Kamera vetäytyy rungon eteen; `foliageFade.ts` häivyttää lähilehvästöä.
  Debug: `__world.forest`, `__world.forestNear(r)`, `__game.drawLoad()`.
- **Erämaa `wilds` (friendly, Esc-oikotie, aloitusvalikko, `?scene=wilds`; ei karttapaikkaa).** 200 × 200 m:n
  kuljettava alue (monikulmio ±97 m), kolme polunsuuta. Maasto `wildsHeight` (suoniitty `bogMix`,
  paloaukea `burnMix`). ~4 900 puuta; kivet, kelot ja juurakot alle 60 m:n päähän, aluskasvillisuus
  `ScatterField`illa 34 m:n säteellä. Piirtokuorma alussa ~0,96 milj. kolmiota.
- **Paperinukke ja inventaario.** Kuusi peruspaikkaa, reppu (0–12 lisäpaikkaa, `storageCapacity`), seitsemän
  varustepaikkaa ja viisi asepikavalintaa; kartta ja 3D:n pause (`B`) käyttävät `ui/inventoryView.ts`:ää.
  Vaihdot atomisia; `discardInventoryStack` poistaa klikatun pinon vahvistuksella.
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
- **Kalmisto `cairnfield`** (friendly; Esc-oikotie, aloitusvalikko, `?scene=cairnfield`; karttapaikat
  instansseina, ks. v08.00). `world.ts`: `CAIRN`-lippu; `LAKE` = `LAKESIDE || CAIRN` (vesi, kaukoranta, rantakaista). Maasto on
  kallionokka (`terrainHeight`, `shoreZ` z ≈ 21). Sijoittelu vakioina `world.ts`:n alussa (`CUPSTONE`,
  `CAIRNS_AT`, `KARSIKKO`, `LOUHI_AT`, `DARK_SOIL`). Louhi `populateCairnLife`issa, ääni `Sfx.birds`.
  Louhen kalmisto käyttää hybridi-Encounteria; toinen kalmisto pysyy rauhallisena.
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
- **Dev-palvelin ja savutesti:** `preview_start` lukee session aloituskansion `.claude/launch.json`in
  (työpuussa tarkista `fetch('/src/…')`illa). 3D-kohtaus vaatii aloitusvalikon "Aloita" (`#startBtn`).
  Piilotettu paneeli pysäyttää rAF:n: aja ruudut `__game.renderBench(n)`illä. Muokkausten jälkeen moduulit
  latautuvat `?t=`-aikaleimalla: tuo pelin oma instanssi `performance.getEntriesByType("resource")`n osoitteesta
  (esim. vapaa kamera: `engine/freecam.ts` `startFreeCam` + `freeCam.cam`, `engine/loop.ts` `pause`).
- **Laulun tahmaus heikolla koneella:** shaderisiirto (v05.00.01) vahvistamatta; jos tahmaa, poista ensin
  säekaarten `verseGlow` (CSS `drop-shadow`). Opetuksen kaaripolku on tarkistettu vain koodina.
- **Sovellusrakenne ja kartta.** Ilman `scene`-parametria käynnistyy siemenestä generoitu 30 × 30 -saarikartta
  (`map/generator.ts`, `map/app.ts`, Canvas 2D, 48 px:n tiilet, kamera 17 × 13); `?scene=<id>&return=map` lataa
  dynaamisesti `scene3d.ts`:n. Arvokohina tekee yhtenäiset maastot, meri ympäröi saarta, aloitus on etelässä,
  ja mahdollisessa joessa on pituuden mukaan 1–2 siltaa. `validateGeneratedMap` tarkistaa saavutettavuuden,
  maasto- ja merimäärät sekä ehdokaskapasiteetin nykyisille ja tuleville paikoille; generaattori yrittää enintään
  128 siementä eteenpäin. `placement.ts` käyttää suhteellisia keskialueita ja erillisiä satunnaisvirtoja.
- **Passiiviset karttaerikoisuudet** (`map/features.ts`, `assets/map/map-features.png`): 10 %:ssa kartoista
  enintään yksi tasan arvottu laji: niityn siirtolohkare, kallion ympäröimä luola, metsän 3-osainen jättiläinen,
  suon ympäröimä puu tai veden ympäröimä luoto. Niillä ei ole törmäystä tai tapahtumaa; apajat väistävät ruutuja.
- **Aika ja kylläisyys.** Ei karttavoimaa; piilotettu `worldMinutes` (murto-osat sallittu), kuunkierto 180 yksikköä
  ja 28 päivää. Kulku kohderuudun mukaan (niitty 1/6 päivää … kallio 1/2, silta 0,4); kylläisyys −3,6/päivä, ei tapa.
- **Kampanjatallennus** (`campaign.ts`, `storage.ts`): avain on `campaign.v12`, ja vain uuden
  `kalevala-generated-30-v1`-kartan 30 × 30 -tallenne hyväksytään. Vanhat tallennukset eivät migroidu:
  uusin raaka tallenne kopioidaan `campaign.rejected`-avaimeen ja peli pakottaa uuden matkan.
- **Matkan asetukset.** Esc-dialogissa ovat koko generoidun kartan esikatselu, siemenkohtainen pidä/hylkää-arvio
  ja arvioiden JSON-kopiointi (`map/review.ts`) sekä FI/GB-kieli, sukupuoli, uudelleenaloitus ja 3D-oikotiet.
- **2D↔3D-sillat.** `transition.ts` vähentää nälkäisessä taistelussa HP- ja staminakattoa 20,
  nääntyneenä 40; vaikutus on idempotentti eikä koske ystävällisiä kohtauksia. Paluukuorma
  `laulun-miekka.scene-return.v1` kulutetaan kerran; `rewards` on vielä tyhjä varaus.
- **3D-moottori.** Rauhassa miekka on huotrassa, kilpi selässä ja kypärä poissa;
  taistelu palauttaa varustuksen. Keihäs pysyy kädessä. Assettiriskit: `BLENDER_HANDOFF.md`.
- **Kilpityöntö (v08.15.01):** kiinteä 1 HP (`BASH.damage` on HP:ta, ei kerroin; ei panssaria eikä juuttumiskerrointa),
  torjunnan murto ja horjahdus ennallaan. Koskee myös Pohjan sotureita.
- **Taistelun stamina-arvot:** kevyt isku 6, raskas isku 12, toteutunut
  torjunta 4 ja torjunta-asento 1,5/s. Tavallisella 1/s palautumisella
  torjunta kuluttaa nettomääräisesti 0,5/s. Keihään vahinkokerroin on 1,1.
  Samat stamina- ja asearvot koskevat sankaria ja vihollisia.
- **Riippuvuustarkistus:** 2026-11-28 (Vite 8.4.0, Vitest 5.1.2; `bun audit` puhdas), mergattu mainiin.
- Debug: kartalla `window.__map` (tila, `move`, `enterSite`, paluukuorma),
  3D:ssä `window.__game`. Selainpaneelin fokus voi pysäyttää 3D-pelin.

## Tunnetut rajoitteet ja riskit

- Sepän pajalla ei ole vielä omaa karttakuvaketta, vaan se käyttää pihan merkkiä. Työliikkeet ovat koodilla
  tehtyjä asentoja, eivät GLB-klippejä. Koiran assetissa ei ole kävelyklippiä, joten koira pysyy pihapaikassaan.
  Uuden kauppatuotteen lisääminen vaatii toistaiseksi myös sepän kahden takeMode-efektilistan laajentamisen.
- Generoidut kartat, matkavauhti ja kylläisyys 3,6 pistettä/päivä kaipaavat pidempää pelitestiä.
  Pihaniitty voi liittyä valmiiseen aukeaan. Validaattorin 300 siemenen sarja mittaa rakennetta, ei hauskuutta;
  Esc-valikon arviot pitää kerätä useista kartoista ennen sääntöjen kiristämistä.
- Liikkuvien ja väliaikaisten kohtaamisten luokitus on valmis; instanssilista, liikeradat ja poistumistilat puuttuvat.
- Jokigrafiikassa ei vielä haaroja, koskia, venettä eikä vesianimaatiota; generaattori tukee 1–2 siltaa.
- Kävely (v08.14): kävelijät eivät väistä toisiaan reitinhaussa (odottavat 2 s ja kulkevat läpi) eivätkä
  kanoja tai koiraa; pelaajan seistessä tiellä kävelijä odottaa. Kirves ei kierry iskussa. Vasarapäivänä seppä ei
  osoita oikealla olevaa telinettä, vaan ojentaa vasemman kätensä vartalon eteen. Emännän helma pullistuu askeleessa hieman (ei repeämää lähikuvassa).
- Paperinukke ei kerrostu vaatekappaleittain; hansikkailla ei 3D-meshiä eikä kengillä/hansikkailla
  pelivaikutusta. Rauhassa kypärä on tarkoituksella pois. Naissankari ja pihan jousineito-NPC näyttävät samalta.
- Jousineito: vain polunsuu ja valikon paluu ovat "lähtö" (`npc.leftBehind`); sivun lataus ei. Kuollut neito
  jää vuoteelle silmät auki. `COOP_ROOST` ei seuraa kaltevaa kattoa.
- Emäntien pöytäruoka ei uusiudu (`takenInstanceIds` pysyvä), joten ruokaa saa kerran taloa kohden.
  Kalaonni on siemenestä ja kuunkierrosta, ei käyntikohtainen. Väen paikat on valittu käsin ja
  tarkistettu törmäysmaailmasta; pihan rakennusten siirto vaatii niiden tarkistuksen (`__world.yard.spots`).
  Naissankarin kilpi on selässä jousineidon viinen päällä.
- Paluusillan kuljetus toimii, mutta 3D ei vielä myönnä palkintoja eikä kartta
  lisää `rewards`-kentän esineitä inventaarioon.
- Varkaudelle reagoi vain tietäjä rannalla (viesti, lippu, dialogi); muut
  esineet (pihan ruoka) eivät vielä laukaise mitään. Pudotetun esineen
  tallennusmuoto on varattu, mutta inventaarion pudotus-UI ja 3D-instanssin luonti
  puuttuvat. `sceneItems.ts`:n save-failure-, rakennuspeitto- ja eleen lukituspolut
  ovat käsin/koodista tarkistettuja, eivät vielä automatisoituja integraatiotestejä.
- Kartta–3D-siirtymä lataa sivun uudelleen. Samassa ajossa mount/dispose
  vaatisi scene/world-singletonien laajemman elinkaarirefaktoroinnin.
- 3D-taistelun tasapainoa ei ole kattavasti pelitestattu. Suuntatorjunta,
  keihään kantama, usean vastustajan rytmi, etenevä nosto ja nuotion vahinko ovat arvioita.
  v07.01:n jälkeen ryhmät ovat vaarallisempia (aaltojen ja metsästysmaiden ryhmät viritettiin vuorottelulle),
  laulu katkeaa useammin, ja ryhmä uupuu samaan aikaan (yhteinen hiljainen jakso). Älä palauta id- tai
  järjestyspohjaista vuoroa: omistaja haluaa tilannepohjaisen katon.
- Louhen kilpisoturit ovat tarkoituksella vaarallisia; laulun keskeytys ja tasapaino odottavat omistajan
  testiä. Lumihiutalekarkotus puuttuu suunnitellusti.
- Torjunta ratkeaa yhä tilan (`block`) eikä asennon mukaan: hetken vielä nouseva asento torjuu. Keihäsmiehen
  hitaampi torjunta-animaatio (tulossa) tehdään suurentamalla `BLOCK_RAISE.spear`ia, joka hidastaa myös
  keihästä kantavaa sankaria; jos vain vihollisen pitää hidastua, erota arvot silloin.
- Rauhallisen pihan väki ei reagoi taisteluun. Eläinten ja kyläläisten
  mallikohtaiset avoimet asiat ovat `docs/BLENDER_HANDOFF.md`:ssä.
- Järven vesi on yksinkertainen (ei vaahtoa, syvyysväriä tai aaltoja); rannan koira ei kävele.
- **FPS:** omistajan mukaan peliläppärillä v06 on "siedettävä"; tarkkaa lukua ei ole. Laatuasetusta ei ole (pikselitiheys,
  MSAA 4×, hehku, 4096 px:n varjokartta). Vaihtokaistan pikselikuvio voi näkyä liikkeessä; kaukopuiden
  sävy on pikselimittauksella viritetty arvio. Instanssinippuja ei rajata näkökentän mukaan (kaikki
  etäisyyden sisällä piirretään). Aukioiden varvut ja heinät ovat yhä kiinteitä kehiä origon ympärillä.
- Polunsuun käytävä ei katso kohtauksen omia esteitä (esim. pihan aita portin vieressä); polku on
  piirretty vain maaston väriin. Aloitus on aina ensimmäisellä polunsuulla, ei sillä, jonka suunnasta
  kartalta tultiin. Metsästä tuleva vihollinen voi juuttua runkoon (12 s:n jälkeen hyppäys aukiolle).
  Viholliset eivät pakene polunsuista; sankarin pako ei muuta kampanjaa (aallot alkavat alusta).
- Väijytys: kartalta tultaessa 3D vaatii yhä "Aloita"-painalluksen, jonka jälkeen soturit syntyvät. Aukio on aina
  saman muotoinen ja suuntainen (vain kulkusuunta vaihtuu). Monisoturiväijytys on tasapainottamatta.
- Metsästys: täydellä jännityksellä nuolen perä on vasemman korvan kohdalla; naissankarin kilpi peittää
  tähdätessä vasemman alakulman. Nuolet puissa yli 2,2 m:ssä menetetään, samoin maahan jääneet nuolet
  kohtauksesta poistuttaessa. Ruoanlaittoa ei ole. 3D-sivun uudelleenlataus toistaa apajan (nuolet eivät
  enää täyty). Tiheällä kartalla apaja voi jäädä hiljaa syntymättä.
- Markkinakaupan hinnat ja ensimmäisen käynnin tavaramäärät odottavat omistajan pelitestiä.
- Moottori on v0: ei ajastimia, `unless`-peruutusta eikä efektien ketjureaktioita.
  Tuntematon engine-versionumero luetaan sallivasti; semantiikkamuutos tarvitsee versionhaaran.
- Hylätty tallennus näkyy pelaajalle vain alapalkin viestinä, joka häviää ensimmäisestä liikkeestä. Talteen
  jää vain viimeisin hylätty. Palautustyökalua ei ole: matka palautetaan käsin `raw`-kentästä, kun vika
  on korjattu. Moottorilohkossa salliva luku vain pudottaa tuntemattoman.

## Seuraava tehtävä

Omistajan v09.01-juonitesti uudella matkalla: huhu → leiri (tarvittaessa naapurin vihje) → noitakalu →
tietäjä → pyydetty lihauhri → uni; rinnalla kolmas väijytys → haava → sarvet → parannuslaulu → neito.
Arvioi kahden soturin vaikeus, kolmen satunnaiskohtaamisen ajoitus ja varoitusten selkeys ennen pihasta lähtöä.

## Ei vielä aloiteta

- Louhen lumihiutalekarkotus, liikkuminen tai uudet kyvyt ennen v08.05:n omistajatestiä.
- Täysi karttaeditori ja sivujuonigeneraattori. Väijytyksen rantaversio vasta metsäpolun pelitestin jälkeen.
- Pelaajan kirves.
- 3D-palkintojen tai ruokien lisääminen paluukuormasta inventaarioon.
- Yleinen quest-editori, laaja dialogipuu, ajastimet ja `unless`. Polun rauhanomainen kulkija sekä tietäjän ja
  jousineidon kävely vasta v08.14:n pelitestin jälkeen.
- Sepän pajan uudet kauppatuotteet, koiran kävely tai uudet Blender-animaatiot ennen v08.06:n omistajatestiä.
- Inventaarion pudotus-UI ja pudotettujen esineiden 3D-instanssit.
- 3D-kohtausten mount/dispose ilman sivun uudelleenlatausta.
- Git LFS (omistajan päätös 2026-11-10: ei vielä).
- Isojen skannattujen puiden lataus ja kevennys.
- Eestiläisen kauppiaan omat tuotteet ja ostotarpeet, markkinakalenteri ja varkaus.
- Kylä ja vihollisten pako. Jousi ihmisvihollisia vastaan, muut riistalajit ja ruoanlaitto. Hirven
  osumakohtien painotus ja heittokeihäs vasta harjun pelitestin jälkeen.
- Aseiden laatuerot ja vahingon hajonta.

## Pysyvät päätökset

- PC-peli hiirelle ja näppäimistölle; kosketusohjausta ei suunnitella.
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
  hetkellistä nykyarvoa; ystävällisiä kohtauksia ei rangaista.
- Three.js ladataan vain 3D-kohtauksiin. Kartta–3D-siirtymä saa prototyypissä
  ladata sivun uudelleen, kunhan kampanjatila säilyy.
- Tyyli: myyttinen pronssikautinen / varhaisen rautakauden Fennoskandia,
  ei keskieurooppalainen ritarifantasia.
- Ulkopuoliset assetit CC0 tai CC-BY (ei NC/ND/SA). CC-BY merkitään
  `assets/CREDITS.md`:hen ja pelin tekijäluetteloon.
- Moottori: Three.js selaimessa; hostaus aluksi GitHub Pagesissa.
- `bun.lock` vaatii Bun 1.4 tai uudemman. Kotikoneella Bun 1.4.4, matkaläppärillä 1.4.5 (ei Blenderiä).
- Laulun säkeet otetaan Kalevalasta (1849, vapaa käyttää).
- 3D-kohtauksen kuljettava alue on enintään 200 × 200 m; maisema jatkuu rajan yli. Kohtauksesta poistutaan
  polunsuista (ei koko reunalta); sankari (myöhemmin vihollisetkin) saa paeta kesken taistelun, ja
  häivytyksen aikana vieressä oleva vihollinen voi vielä osua (2026-11-21).
- Jousi on ensin metsästysase, myöhemmin myös taisteluun. Nuolet ovat kuluva inventaarioresurssi
  (2026-11-29): pino 15, uusi matka alkaa jousella ja 15 nuolella, ammuttu nuoli kuluu, ja maasta tai
  ruhosta poimituista 25 % hajoaa ("Nuoli hajosi!"). Ammutut nuolet saa poimia samassa kohtauksessa.
- Jousineito (2026-12-05): terveenä tai parannettuna antaa kerran 5 nuolta, kun omia on ≤ 5.
  Terveenä pajan ja harjun vihjeet eivät vaadi nuolilahjaa. Parannettuna vanha sulituskeskustelu säilyy.
- Jousi: oikea painike tähtää, vasen jännittää, tähdätään aina (ei lonkalta); jousi esiin/pois X,
  sidottavissa Esc-valikossa (2026-11-21). Jännitys (2026-12-01): täysi 12 kestävyyttä, täyden pito 1/s, 3 s:n
  jälkeen tärinä; kestävyyden loppuessa jänne lepää ja nuoli jää. Erillinen raahattava mittari keskellä ylhäällä.
  Erämaassa pelaajan mittarit ovat aina näkyvissä (kohtaus voi muuttua vihamieliseksi).
- Villisika: 0–2 apajalla, osa pakenee ja osa ryntää; nuoli suututtaa; 3 nuolta kaataa; kilpi jää leiriin,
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
- Hirvet (2026-12-03): oma apaja harjulla (kuiva soraharju, itään koivikko ja vesakko, länteen kuusikko, harva
  kasvusto). 1–3 lehmää ja 0–1 sarvipää laumana; huomaavat kaukaa, ihmettelevät hetken, sitten koko lauma pakenee ja
  rauhoittuu syömään. Osuma ruhoon tai päähän (ei jalkoihin), kaato arvotulla 3–5 nuolella, haavoittunut vuotaa.
  Saalis (2026-12-04): liha (lehmä 6–9, sarvipää 8–12), sarvipäältä aina sarvet, nahka 70 %. Verijälki on
  harva ja epätasainen (sika ja hirvi), jottei vanaa voi seurata vaivatta.
- Vertailukone on vanha peliläppäri (i5, 8 Gt, GTX 16 -sarja), mutta se on vain referenssi: omistaja
  pelaa ja kehittää tehokkaammalla koneella (2026-11-21).
- Väijytys (2026-11-26, saalis ja tauko 2026-11-29): 5 % jokaisella karttasiirrolla, joka ei pääty 3D-paikkaan,
  paitsi neljällä tällaisella siirrolla edellisen väijytyksen jälkeen; aluksi aina metsäpolku
  (myöhemmin ranta vesialueen laidalla). 1–3 Pohjan soturia (45/35/20 %) kerralla, ei aaltoja; vartalot vanha,
  tanakka ja hoikka, aseet miekka, kaksi kirvestä ja keihäs; ryhmässä enintään yksi kilpi ja yksi keihäs.
  Pako kumpaa tahansa polkua: eteenpäin jää kohderuutuun, taaksepäin palaa lähtöruutuun (aika kuluu, ei
  uutta arvontaa); väijytykseen ei voi palata. Kuolema palauttaa kartalle ja vie kaikki ruoat (lihat, kalat,
  rieskat). Kaatuneet pysyvät vain kohtauksen ajan; poistuessa nostamaton saalis katoaa. Ruumiskohtainen
  saalis on vakaa siemenestä ja spawn-indeksistä (10 % kokonainen pronssiesine, 10 % puoli, 10 % neljännes,
  20 % 1–2 kalaa, 10 % soturin ase, josta 1/3 rikki, 40 % tyhjä); jo otettu instanssi ei monistu reloadilla.
  Ehjä kirves on esine, jota ei voi ottaa käteen, kunnes pelaajan kirves tehdään.
- Kirves (2026-11-26): miekkaa lyhyempi, hitaampi ja raskaampi, ei pistoa, kuluttaa kilpeä enemmän.
