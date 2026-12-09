# Agent handoff — 3D Kalevala

Kanoninen pelikoodin ja integraation nykytila. Pidä tämä alle noin
400 rivin / 30 kt:n. Blender- ja asset-tila on `docs/BLENDER_HANDOFF.md`:ssä.
Säännöt: `AGENTS.md`, kohta "Handoff: kontekstiin mahtuva, ei hautausmaa".

## Nykytila

Päivitetty: 2026-12-09 (Codex, kotikone; pohja `origin/main` `35a6275`)

- **Polut v09.08.01**, branch `codex/trail-wear-and-exits` (tarkista merge-tila `git merge-base --is-ancestor`).
  Koodi valmis. Ei deployattu. Kaikki 3D-poistumisnäkymät tarkistettu Codexin selaimessa, myös väijytysten
  molemmat päät. Käsin testattu lyhyt kävely pihalla ja markkinoilla sekä paluu jänisapajalta kartalle.
  `bun install --frozen-lockfile`, `bun run test --maxWorkers=4` (780), `bun run lint` ja `bun run build` läpi.
  Markkinoilla ja apajoilla HUD näytti paikallaan parhaimmillaan 60 FPS. Lähtötason vertailua ja läppäritestiä ei ajettu.
  `sceneTrails.ts` määrittelee keskiviivat kasvustolle ja `trailMask.ts`:n maastomateriaalille. Maskin alue on
  256 × 256 m. Maaston valaistus ja pohjamateriaali vaikuttavat heikoimmin kuluneiden kohtien erottumiseen.
- **Jousitaistelu** mainissa (v09.08.00). `engine/projectileTrace.ts` ratkaisee ensimmäisen osuman.
  `engine/arrowCombat.ts` sisältää luukohtaiset osuma-alueet ja kilven pinnan. Nuolivahingot 18 sankariin ja
  27 viholliseen ennen panssaria, säädettävissä. `engine/arrowDefense.ts` ohjaa torjuntaa ja suojareittejä.
  Nuotioaukion kolmannen aallon jousimiehellä on neljä nuolta ja miekka varalla. Ryhmätaistelun tasapaino on auki.
- **Jousivihollisten kokoonpanot v09.09.00**, branch `codex/archer-rosters` (tarkista merge-tila `git merge-base --is-ancestor`).
  Koodi valmis. Ei deployattu. Codexin selaimessa varmennettu yksinäinen väijyjä, 2–3 soturin ryhmät jousella
  ja ilman, noitakaluleirin kilpi- ja keihässoturi sekä aaltojen 3 ja 5 kokoonpanot. Ei pelattu käsin läpi.
  `bun install --frozen-lockfile`, `bun run test --maxWorkers=4` (768), `bun run lint` ja `bun run build` läpi.
  Loppuaallon 30 ruudun piirto 8,2 ms/ruutu. Peliläppäriä ei mitattu. `enemyRoster.ts`: panssaripaidaton
  Pohjan jousimies, neljä nuolta ja varamiekka. `ambushRoster`: 25 % kahden tai kolmen ryhmissä, ryhmän viimeiseen
  paikkaan. Noitakaluleiri käyttää omaa kokoonpanoaan. `waves.ts`: varma jousimies vain viimeisessä aallossa.
- **Jousitaistelu:** `engine/projectileTrace.ts`: ensimmäinen este-, maa-, riista- tai hahmo-osuma.
  `engine/arrowCombat.ts`: vartalon luukohtaiset osuma-alueet, nostetun kilven pinta, kiinnitys ja kevyt osumareaktio.
  Niitä voi käyttää heittokeihään pohjana. `arrowCombat.damageToHero` 18 ja `damageToEnemies` 27 ennen panssaria.
  `engine/arrowDefense.ts`: liikkuva kilpitorjunta ja lyhyet suojareitit. `__game.hunt` näyttää lennon ja kiinnityskohteen.
- **Tietäjän koti `sagehome` ja voimistava laulu** mainissa. Tapahtuma `song.lessonStarted` kuluttaa pronssin,
  jota säilytetään laskurissa `sagehome.bronzePieces`. Opetus ja laulu taistelussa ajettu selaimessa askeltaen.
  Tietäjän istuminen: `seatMotion.ts`, `folkSeat.ts`; eteneminen: `sageRite.ts`, `engine/sageLesson.ts`.
  Kartta: `placeSageHomeInstance` viimeisenä omasta virrastaan, myös vanhaan matkaan. Savutesti: `__world.sage.rite()`.
- **Pensaat ja taimet v09.05.00** mainissa: `undergrowth.ts` (`ZONES`), sijoitus `populate`n lopussa; `solid: false`. Pienissä
  kohtauksissa pensaat ovat ≥ 0,9 m kulkualueen ulkopuolella. Pensas ei vaikuta riistan näköön.
- **Hiipiminen ja asevalinta v09.04.00** mainissa: keihästä hiipiessä ja koko jahtia ei ole pelattu käsin läpi.
- **Ohjaus 3D:ssä:** `hero.ts` ja `weaponQuickDraw.ts` pitävät kädessä olevan aseen erillään kampanjasta.
  1–5 kytkevät aseen esiin/pois, X toimii kuten 5. Jousella voi ampua apajoilla ja taistelussa.
  Hiipiminen C (vaihdettava), nopeus 0,5×. `hunt/senses.ts`: ensihavainto 0,7×, lähireaktiot ja osumaääni säilyvät.
- **Mainissa, odottavat omistajan pelitestiä:** porrastetut polkukohtaamiset (harju ja suo), vihjeleirien
  poistuminen, urhon hakkuu ja rosoinen kartta.
- **Vainolaisvihjeet (v09.01):** `map/storySites.ts`, `engine/raiderCamp.ts`, `content.ts`. `raider-first/second`
  käyttävät `clearing`-maastoa omalla kahden soturin Encounterilla; eivät laukaise kampanjavoittoa. `raiders.*`
  tallentaa antajan, arvan, tyhjän käynnin ja voiton. Kartan lataus (`removeFinishedRaiderCamps`) poistaa käydyn
  tyhjän leirin sekä voitetun leirin, jonka noitakalu on otettu. 3D tunnistaa leirin lipuista, ei instanssista.
  Harjun tehtävä-ID `hunt-healing` säilyy URL:ssa apajan kuluttamisen jälkeen ja takaa uroksen. Uusi sarviretki
  onnistuu pyytämällä tietäjältä uudelleen. Harjut eivät kuulu jänisapajien neljän paikan kiintiöön.
  Neito: `archer.wounded` kolmannesta polkuväijytyksestä (`world/progress.ts`, `map/app.ts`),
  `song.heal.learned` vasta sarvimaksun ja onnistuneen oppitunnin jälkeen.
  Tasapainoa ja koko matkan rytmiä ei ole pelattu käsin läpi.
- **Hirven käytös (v08.22, `hunt/moose.ts`, luvut `MOOSE`issa).** Hirvenaisti `env.depth`/`edgeSteer` kääntää
  sisämaahan; `pickFleeTarget` arvioi 24 suuntaa. Haavoittunut: `runOut` → `alone` (oma koti ja vahti, ei palaa
  laumaan) → `rest`; lauma väistää yksinäisiä (`awayFromLoners`). Yksilöt (v08.22.01): viiveet, askellaji,
  vaihe ja kääntökerroin; kaula painuu (`droopNeck`).
- **Harju ja hirvet (v08.20).** Puhdas `src/esker.ts` (laki, profiili, suppa, polut, vesakot,
  `terrainLineOfSight`) ja `src/hunt/moose.ts` (`MooseHerd`). `engine/moose.ts`: mallit, leikkeet, osumapallot
  luista, ruho (`takeMooseCarcass`: liha, sarvet, `moose_hide` 70 %). Mallin peppu lyheni 2026-12-09 noin 9 cm, joten
  takimmainen osumapallo (`hips`, säde 0,4 m) voi ulottua hieman sen taakse. Verijälki `hunt/blood.ts` + `dropTrail`.
  `world.ts`: `ESKER`, `HUNT_LAND = WILDS || ESKER` (koko, metsä, sumu, linnut), `placeEsker`, `eskerCover`;
  `put(..., { solid: false })` taimille. Kartta: `esker`-instanssi (`HUNT_RULES.eskerShare` 1/3, ei suolle),
  `isHuntInstance` kattaa molemmat. Kamerapuomi 0,45 m maaston yllä (`camera.ts`); `noise.ts` jakaa `rand`/`noise2`.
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
- **Väijytykset:** `ambushMapStep` tallentaa `ambush.chanceSteps`- ja `ambush.cooldown`-laskurit.
  `ambushTerrain.ts` sisältää maastojen painot ja reittitunnisteen. `world.ts`:n `AMBUSH_SCENERY` liittää
  maaston 3D:hen saman `ambush`-kohtauksen sisällä. Vanha tunniste avaa metsäpolun. Debug `__map.ambushChance`,
  `__map.setAmbushChance(1)`. Saalis otetaan atomisesti `tryTakeSceneItem`illä.
- **Uusi kohtaus tarvitsee `world.ts`:n kohtausketjuun oman haaran** (muuten pihan näkymätön aita tulee mukaan).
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
- **Savutesti:** 3D-kohtaus vaatii "Aloita" (`#startBtn`). Piilotetussa paneelissa käytä
  `__game.renderBench(n)`-mittausta. Viten automaattilatauksen sotkiessa testin avaa puhdas dev-palvelin
  tai koottu peli paikallisessa esikatselussa.
- **Laulun tahmaus heikolla koneella:** shaderisiirto (v05.00.01) vahvistamatta; jos tahmaa, poista ensin
  säekaarten `verseGlow` (CSS `drop-shadow`). Opetuksen kaaripolku on tarkistettu vain koodina.
- **Sovellusrakenne ja kartta.** `map/generator.ts` ja `map/app.ts` tekevät siemenestä 30 × 30 -saarikartan
  (Canvas 2D). `?scene=<id>&return=map` lataa `scene3d.ts`:n. Generaattorin v2:n maastosäännöt ovat
  `VERSION.md`:ssä. `generateMap` välimuistittaa 16 siementä; testit käyttävät `generateMapUncached`.
- **Passiiviset karttaerikoisuudet** (`map/features.ts`, `assets/map/map-features.png`): 10 %:ssa kartoista
  enintään yksi viidestä lajista. Niillä ei ole törmäystä tai tapahtumaa; apajat väistävät ruutuja.
- **Aika ja kylläisyys.** Ei karttavoimaa; piilotettu `worldMinutes` (murto-osat sallittu), kuunkierto 180 yksikköä
  ja 28 päivää. Kulku kohderuudun mukaan (niitty 1/6 päivää … kallio 1/2, silta 0,4); kylläisyys −3,6/päivä, ei tapa.
- **Kampanjatallennus** (`campaign.ts`, `storage.ts`): avain on `campaign.v12`, ja vain uuden
  `kalevala-generated-30-v2`-kartan 30 × 30 -tallenne hyväksytään (v1-matkat hylätään v09.02:sta alkaen). Vanhat tallennukset eivät migroidu:
  uusin raaka tallenne kopioidaan `campaign.rejected`-avaimeen ja peli pakottaa uuden matkan.
- **Matkan asetukset.** Esc-dialogissa ovat koko generoidun kartan esikatselu, siemenkohtainen pidä/hylkää-arvio
  ja arvioiden JSON-kopiointi (`map/review.ts`) sekä FI/GB-kieli, sukupuoli, uudelleenaloitus ja 3D-oikotiet.
- **2D↔3D-sillat.** `transition.ts` vähentää nälkäisessä taistelussa HP- ja staminakattoa 20,
  nääntyneenä 40; vaikutus on idempotentti eikä koske ystävällisiä kohtauksia. Paluukuorma
  `laulun-miekka.scene-return.v1` kulutetaan kerran; `rewards` on vielä tyhjä varaus.
- **3D-varustuksen kantotavat.** Rauhalliseen kohtaukseen tullaan ase poissa ja kilpi selässä.
  Taistelukohtaus alkaa ase kädessä. Rauhatila ohjaa keskustelua, esineiden käyttöä ja kypärän näkyvyyttä.
- **Kilpityöntö:** kiinteä 1 HP (`BASH.damage` on HP:ta, ei kerroin), myös Pohjan sotureilla.
- **Taistelun stamina-arvot:** kevyt isku 6, raskas 12, torjunta 4 ja torjunta-asento 1,5/s. Palautuminen 1/s.
- **Riippuvuustarkistus:** 2026-12-07: Vite 8.4.1 mainissa, `bun audit` puhdas, mitään ei odota.
- Debug: kartalla `window.__map` (tila, `move`, `enterSite`, paluukuorma),
  3D:ssä `window.__game`. Selainpaneelin fokus voi pysäyttää 3D-pelin.

## Tunnetut rajoitteet ja riskit

- Sepän pajalla ei ole vielä omaa karttakuvaketta, vaan se käyttää pihan merkkiä. Työliikkeet ovat koodilla
  tehtyjä asentoja, eivät GLB-klippejä. Koiran assetissa ei ole kävelyklippiä, joten koira pysyy pihapaikassaan.
  Uuden kauppatuotteen lisääminen vaatii toistaiseksi myös sepän kahden takeMode-efektilistan laajentamisen.
- Generoidut kartat, matkavauhti ja kylläisyys 3,6 pistettä/päivä kaipaavat pidempää pelitestiä.
  Pihaniitty voi liittyä valmiiseen aukeaan. Kerää
  Esc-valikon arviot useista kartoista ennen sääntöjen kiristämistä.
- Liikkuvien ja väliaikaisten kohtaamisten luokitus on valmis; instanssilista, liikeradat ja poistumistilat puuttuvat.
- Jokigrafiikassa ei vielä haaroja, koskia, venettä eikä vesianimaatiota; generaattori tukee 1–2 siltaa.
- Kävely (v08.14): kävelijät eivät väistä toisiaan reitinhaussa (odottavat 2 s ja kulkevat läpi) eivätkä
  kanoja tai koiraa; pelaajan seistessä tiellä kävelijä odottaa. Vasarapäivänä seppä ei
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
- Järven vesi on yksinkertainen (ei vaahtoa, syvyysväriä tai aaltoja); rannan koira ei kävele.
- **FPS:** vanhalta peliläppäriltä ei ole tarkkaa mittausta. Laatuasetusta ei ole. Instanssinippuja ei rajata
  näkökentän mukaan. Aukioiden varvut ja heinät ovat kiinteitä kehiä origon ympärillä.
- Polunsuun käytävä ei katso kohtauksen omia esteitä (esim. pihan aita portin vieressä); polku on
  piirretty vain maaston väriin. Aloitus on aina ensimmäisellä polunsuulla, ei sillä, jonka suunnasta
  kartalta tultiin. Metsästä tuleva vihollinen voi juuttua runkoon (12 s:n jälkeen hyppäys aukiolle).
  Viholliset eivät pakene polunsuista; sankarin pako ei muuta kampanjaa (aallot alkavat alusta).
- Väijytys käynnistyy aloituspainikkeesta. Harju ja suo käyttävät samaa kuljettavan alueen rajaa ja polunsuita.
  Monisoturiväijytyksen tasapaino ja uusi kohtaamisrytmi odottavat omistajan pelitestiä.
- Metsästys: täydellä jännityksellä nuolen perä on vasemman korvan kohdalla; naissankarin kilpi peittää
  tähdätessä vasemman alakulman. Nuolet puissa yli 2,2 m:ssä menetetään, samoin maahan jääneet nuolet
  kohtauksesta poistuttaessa. Ruoanlaittoa ei ole. 3D-sivun uudelleenlataus toistaa apajan (nuolet eivät
  enää täyty). Tiheällä kartalla apaja voi jäädä hiljaa syntymättä.
- Pronssipalat eivät pinoudu: neljä neljännestä vie neljä tavarapaikkaa kuudesta.
- Markkinakaupan hinnat ja ensimmäisen käynnin tavaramäärät odottavat omistajan pelitestiä.
- Moottori on v0: ei ajastimia, `unless`-peruutusta eikä efektien ketjureaktioita.
  Tuntematon engine-versionumero luetaan sallivasti; semantiikkamuutos tarvitsee versionhaaran.
- Hylätty tallennus näkyy pelaajalle vain alapalkin viestinä, joka häviää ensimmäisestä liikkeestä. Talteen
  jää vain viimeisin hylätty. Palautustyökalua ei ole: matka palautetaan käsin `raw`-kentästä, kun vika
  on korjattu. Moottorilohkossa salliva luku vain pudottaa tuntemattoman.

## Seuraava tehtävä

Omistajan kävelytesti markkinoilta ulos ja jänisapajalla. Arvioi, erottuuko kulunut ura sopivasti myös
rajan lähestyessä.
Omistajan jousitaistelun pelitesti Nuotioaukion viimeisessä aallossa. Arvioi ehtiikö jousimiehen
laukaukseen reagoida, kun keihäs- ja kilpisoturi painostavat ja sankari laulaa.

## Ei vielä aloiteta

- Vihollisleireihin hiipiminen ennen metsästyksen säätöä ja erillistä vartijoiden havaintosuunnitelmaa.

- Louhen lumihiutalekarkotus, liikkuminen tai uudet kyvyt ennen v08.05:n omistajatestiä.
- Täysi karttaeditori ja sivujuonigeneraattori. Väijytyksen rantaversio vasta metsäpolun pelitestin jälkeen.
- Pelaajan kirves.
- 3D-palkintojen tai ruokien lisääminen paluukuormasta inventaarioon.
- Yleinen quest-editori, laaja dialogipuu, ajastimet ja `unless`. Polun rauhanomainen kulkija sekä rannan
  tietäjän ja jousineidon kävely vasta v08.14:n pelitestin jälkeen.
- Sepän pajan uudet kauppatuotteet, koiran kävely tai uudet Blender-animaatiot ennen v08.06:n omistajatestiä.
- Inventaarion pudotus-UI ja pudotettujen esineiden 3D-instanssit.
- 3D-kohtausten mount/dispose ilman sivun uudelleenlatausta.
- Git LFS (omistajan päätös 2026-11-10: ei vielä).
- Isojen skannattujen puiden lataus ja kevennys.
- Eestiläisen kauppiaan omat tuotteet ja ostotarpeet, markkinakalenteri ja varkaus.
- Kylä ja vihollisten pako. Muut riistalajit ja ruoanlaitto. Hirven
  osumakohtien painotus ja heittokeihäs vasta harjun pelitestin jälkeen.
- Aseiden laatuerot ja vahingon hajonta.

## Pysyvät päätökset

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
- Väijytys: 1 %, +0,5 prosenttiyksikköä rauhallisesta omasta siirrosta suojajakson ulkopuolella. 3D-paikan
  ruudussa ei arvota. Kohtaaminen palauttaa mahdollisuuden 1 prosenttiin ja suojaa neljä omaa siirtoa.
  Harju ja suo arvotaan tasan, kallio painottaa harjua ja suo suopolkua kertoimella 1,2.
  Kohtaamisessa on 1–3 Pohjan soturia (45/35/20 %), enintään yksi kilpi, keihäs ja jousi.
  Pako kumpaa tahansa polkua: eteenpäin jää kohderuutuun, taaksepäin palaa lähtöruutuun (aika kuluu, ei
  uutta arvontaa); väijytykseen ei voi palata. Kuolema palauttaa kartalle ja vie kaikki ruoat (lihat, kalat,
  rieskat). Kaatuneet pysyvät vain kohtauksen ajan; poistuessa nostamaton saalis katoaa. Ruumiskohtainen
  saalis on vakaa siemenestä ja spawn-indeksistä (10 % kokonainen pronssiesine, 10 % puoli, 10 % neljännes,
  20 % 1–2 kalaa, 10 % soturin ase, josta 1/3 rikki, 40 % tyhjä); jo otettu instanssi ei monistu reloadilla.
  Ehjä kirves on esine, jota ei voi ottaa käteen, kunnes pelaajan kirves tehdään.
- Kirves (2026-11-26): miekkaa lyhyempi, hitaampi ja raskaampi, ei pistoa, kuluttaa kilpeä enemmän.
