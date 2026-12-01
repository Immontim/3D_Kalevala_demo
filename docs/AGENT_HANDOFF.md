# Agent handoff — 3D Kalevala

Kanoninen pelikoodin ja integraation nykytila. Pidä tämä alle noin
400 rivin / 30 kt:n. Blender- ja asset-tila on `docs/BLENDER_HANDOFF.md`:ssä.
Säännöt: `AGENTS.md`, kohta "Handoff: kontekstiin mahtuva, ei hautausmaa".

## Nykytila

Päivitetty: 2026-12-01 (Claude, matkaläppäri Windows ilman Blenderiä; pohja `origin/main` `3849627`)

- **Koodiversio v08.15.00** branchissa `claude/bow-draw-meter` (tarkista merge `git merge-base`illa).
  Koodi valmis, ei deployattu, omistaja ei ole testannut. Vitest 619/619 (`birds.test` aikakatkesi kerran
  rinnakkaisajossa, läpi yksin), tsc, lint ja build läpi. Selaimessa (`renderBench`, paneeli piilossa): täysi
  jännitys 100 → 87,9, pito ~1/s, tärinä alkoi 3 s:n jälkeen (vaellus ~0,4° 2 s myöhemmin), laukaus ja
  palautuminen toimivat; 14 kestävyydellä jännitys raukesi, viesti näkyi, nuoli jäi (3 → 3). Erämaa 62 FPS
  1024×768. v08.14:n kävely ja v08.12:n ruhonuolet ovat yhä omistajan testaamatta.
- **Jännitys (v08.15, `src/tension.ts` puhdas + `engine/tension.ts`).** `TensionSpec` (täyttöaika, täyden hinta,
  pito/s, tärinän alku ja kasvu, vaellus- ja värinäasteet) ja `TensionHold` (`begin/hold/end/shake`): kuluttaa
  hahmon kestävyyttä, asettaa `Actor.exerting` (melee.ts: ei palautumista), lisää vaelluksen `aim`iin muutoksena
  ja ajaa mittaria `#meterTension` (`pauseMenu.meterOff`, raahattava). Jousi: `BOW_TENSION` (`hunt/archery.ts`,
  tuning-polku `bowTension.*`), `hunt.spent` vaatii napin noston. Heittokeihäs/kivi = oma spec + oma `TensionHold`.
- **Kävelevä väki (v08.14).** Puhtaat `navGrid.ts` (0,7 m, A*), `folkGait.ts` (askelkäyrä `fighter.ts`:n GAITista),
  `folkRoutine.ts` (asemat, `next`-ketjut, `onArrive/onLeave`, `talk`), `chopMotion.ts`. `folk.ts`: `VillagerDef.routine`
  ym., jalat ja kädet IK:lla (`solveTwoBone`), toiminnat `chop|present|pet|bend`, `carry`. `collision.ts` `addDynamic`,
  `discFree`; `world.ts` `installFolkNav`, `walkerPresence`; `yardChores.ts` `WoodChopping`, `SmithyBlanks`.
  Debug `__world.folk()`, `__world.folkBody(id)`. Työtoiminnassa vartalo kääntyy silti asemalle.
- **Kyläläisten kääntyminen (v08.13, `npcTurn.ts`).** `talkTo` → `turnVillagerToward`; rutiinihahmolla
  `engageTurn` + `Routine.onTalk`. Yli `headReach` 0,9 rad → pikkuaskelin; paluu, kun pelaaja > 3,5 m 2,5 s.
- **Nuolet kuluvana resurssina (v08.12).** `bow` (essential: ei tuhottavissa) ja `arrow` (pino 15) ovat
  inventaarioesineitä. Skeema 10: `withArcheryKit` antaa v1–v9-matkalle jousen ja 15 nuolta.
  3D: `arrowsLeft()` lukee inventaariota, `spendArrow()` tallentaa laukauksen heti.
  Poiminta (maasta ja ruhosta) arpoo `ARROW_BREAK_CHANCE` 0,25 (`hunt/archery.ts`); ruhon ehjät lisätään
  `addUpTo`illa niin monta kuin mahtuu. Pikavalinta 5 ja X vaativat `hasBow`in.
- **Jousineidon nuoliketju (v08.12, `content.ts` `ARCHER_ARROW_TALK`).** `ask-arrows` (≤ 5 nuolta, kerran,
  `archer.arrowsGiven`) → `ask-smithy` (`revealSite smithy`) → `talk-more` → `fletcher` (`archer.toldFletcher`).
- **Asepikavalinnat (v08.11).** `CampaignPlayer.weaponQuickSlots`: 1–4 ovat omistettujen pääaseiden
  pysyviä viitteitä, 5 aina `bow`; assignment ei siirrä esinettä. Inventaarion ase ja pääkäsi ovat
  raahattavia. Kartalla `Digit1`–`Digit4` vaihtaa heti. 3D:ssä `weapon-switch` kestää 0,5 s, on suojaamaton
  ja säilyttää saman Actorin voinnin sekä kilven kulumisen. Jousi toimii slotista 5 vain `wilds`issa.
  Keihäs/jousi jättää `offHand`-kilven varustetuksi mutta pois käytöstä; miekka ottaa sen taas käyttöön.
  `quick-weapon-atlas.png` ← `tools/quick-weapon-icons.mjs`. Reppu on kilven alla; lisäruudukko alkaa
  perusruudukon yläriviltä.
- **Väijytyksen tauko ja saalis (v08.09–v08.10).** `ambushCooldownStep` + laskuri `ambush.cooldown` (max 4,
  vain `ambushCanHappen`-askel vähentää). Saalis ruumiskohtainen siemenestä; ase `ambushWeaponKind(look)`, `axe` ja
  `broken_*` ovat `SalvageItemId`-esineitä. Otto `tryTakeSceneItem`illä (atominen); nostamaton katoaa poistuttaessa.
- **Väijytyksen korjaukset (v08.08.01).** Jokainen uusi kohtaus tarvitsee `world.ts`:n kohtausketjuun oman
  haaran, muuten pihan näkymätön aita tulee mukaan. Kirveen asento `fighter.ts`:n `AXE_ARM`/`AXE_ROLL`issa.
- **Väijytys (v08.08; `ambush.ts`, `engine/ambush.ts`, `map/app.ts` `move`).** Paikaton, ei-paluu-siirto →
  `rollsAmbush` (5 %) → `openScene("ambush", "ambush-<siemen>-<suunta>")`; `__map.setAmbushChance(1)`. 3D:
  `configureAmbush`, `back` → lähtöruutu, `forward` → jää. `Encounter`-koukut `keepCorpses`, `onPlayerDeath`.
- **Pohjan uudet soturit ja kirves (v08.07, `fighter.ts`, `combat.ts`).** `FighterLook`: tanakka/hoikka,
  nuttu, rengaspaita, kypärä, kaksi `kirveet.glb`-mallia; kirveen arvot `combat.ts`issä. `ai.ts` arpoo vain
  aseen omista iskuista. Debug `__game.showcase(true, undefined, "pohja")`, `__game.addWarrior(look, x, z)`.
- **Sepän paja (v08.06, `smithyLayout.ts`, `smithyLife.ts`, `world.ts`, `world/content.ts`).** Käynti arpoo
  työn tai kaupan kokoonpanon; assetit latautuvat vain pajassa. `smithy.spear` ja `.greaves` alkavat
  varkautena; kahdeksan `meat`-esinettä avaa yhden, toinen kauppa 30 pelipäivän päästä lähdöstä. Sällin
  kertadialogi paljastaa neidon maatilan. Paljemorphit ja kisällin IK lukevat samaa `actionTime`-kelloa.
- **Villisika (v08.04, `hunt/boar.ts` + `engine/boars.ts`).** 0–2 sikaa, luvut `BOAR`-vakiossa; lyönnit
  `melee.setCreatureStrike`. `g.danger` kumoaa `heroAtPeace`n. Lukitus ei tunne sikaa.
- **Uhri ennen laulua (v08.02, `content.ts` `ASK_SONG`).** `sage.offeringAsked` + `revealSite cairn-b`;
  `offering.made` → `songIntro`. Esineillä `tags` (`"meat"`); ehto `hasTagged`, efekti `takeTagged`.
- **Pitkäkestoiset efektit (v08.01, `map/longEffects.ts`)**: kolme paikkaa, `addLongEffect`,
  `transition.applyLongEffects`. **Kuppikivi** (`cupstoneDialogue`): `ukko_blessing` + `markMoon`.
- **Mökki ja kalmistot ovat instansseja (v08.00, `map/sites.ts`)**, arvotaan rannoille (`placeShoreSites`).
- **Piha (v07.02–v07.04, `content.ts`, `world.ts`, `yardLife.ts`).** Neito `vuode`lla (`archer.healed`,
  `archer.died-*`, `engine/leave.ts`). `housewifeDialogue(npc)` (`emanta`, `emanta_b`): huhu, kuukausittainen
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
- **Paperinukke ja inventaario.** Kuusi peruspaikkaa, reppupaikka ja repusta 0–12 lisäpaikkaa
  (`ItemDefinition.storageCapacity`; tuohikontti 6), seitsemän varustepaikkaa sekä viisi asepikavalintaa.
  Vanhan tallennuksen ylivuoto säilyy. Kartta ja 3D:n pause (`B`) käyttävät `ui/inventoryView.ts`:ää;
  taistelussa vain luku. Uusi matka alkaa ilman keihästä ja säärisuojia; v1–v7:stä ne poistetaan, paitsi
  sepältä jo otettu kappale. Ase- ja kilpivaihdot ovat atomisia; pääkättä ei voi jättää tyhjäksi. Tavarapinon
  voi tuhota vahvistuksen jälkeen kartalla, rauhallisessa 3D-inventaariossa ja voittosaalisikkunassa;
  indeksipohjainen `discardInventoryStack` poistaa juuri klikatun koko pinon, ei reppua tai päällä olevia
  varusteita. Pronssisaaliiden ikonit ovat `assets/map/bronze-loot-atlas.png`:ssä.
- **3D-varusteet ja suoja.** Mies- ja naissankari käyttävät Clauden modulaarisia base/mail/greaves/
  shoes-solmuja ja Taivaanrautamiekka omaa `sword_sky_iron`-malliaan. Rengaspaita kertoo vahingon
  0,85:llä, säärisuojat 0,95:llä. Vain ylälyönti voi irrottaa kypärän; silloin koko isku torjutaan.
  Sama sääntö on pelaajalla ja vihollisilla. Tarkat arvot ovat `combat.ts`in `ARMOUR`-vakiossa.
- **Leirin arvonta.** `camp` sijoitetaan reunakaistalle vähintään kahdeksan ruudun päähän alusta ja lukitaan
  lipulla `louhi.banished`. `archer`-pihan jousineito antaa oman GLB-mallin `sky_iron_sword`in (vahinko 1,3).
- **Louhen yhteenotto ja karkotus (v08.05).** Puhdas `louhiEncounter.ts` erottaa taistelun vaiheen,
  Louhen läsnäolon ja aktiivisen kyvyn, jotta Louhelle voi myöhemmin lisätä liikkeen ja kykyjä ilman
  dialogin tai vartija-aallon muutosta. `engine/louhi.ts`: dialogihaaste tai suoran Pohjolan unen 2.–3.
  riimu kutsuu kerran kaksi `pohja/sword_shield`-soturia Louhen takaa. Soturien kuoltua paikka rauhoittuu.
  Louhi on paikallaan ja vahingoittumaton; aktiivisessa taistelussa hän aloittaa 8 m:n sisältä 18 s:n
  reaaliaikaisen suolaulun. Louheen osuva lyönti katkaisee sen. Läpimeno juurruttaa 4 s, tekee 5 HP/s ja
  pitää asevahingon normaalina. Pohjolan uni vaatii taistelussa Louhen ≤ 6 m:n päähän, hidastaa viholliset
  50 %:iin 6 s:ksi ja käyttää vanhaa `song.performed` → `louhi.banished`/leirin paljastus -ketjua.
  `folk.ts`:n `idle|sing|hit`-toimintakerros animoi nykyistä Louhi-mallia koodissa. Karkotus käyttää vielä
  vanhaa kutistumista; lumihiutalekatoaminen on myöhempi työ.
- **Maailmamoottori v0 (V2), `src/world/`**, Three.js- ja DOM-vapaa: `registry.ts` (liput, laskurit;
  **uusi lippu lisätään tänne**), `conditions.ts`, `effects.ts` (atominen, ei koske `worldMinutes`iä;
  UI-toimet `OutAction`eina), `engine.ts` (`postEvent`; ei ajastimia eikä ketjureaktioita), `content.ts`
  (**pelin oikea data**). Jokaisella säännöllä ja dialogilla pakollinen `intent`. Konsoli `__world`:
  `flags`, `counters`, `post`, `explain`, `describe()`, `items`. Dialogi 3D:ssä `engine/dialogue.ts`.
- **Rauhallisten 3D-kohtausten esineet.** `sceneInteraction.ts` valitsee katseakselilta enintään 2,8 m:n
  päässä olevan esineen (tai `Pickable`n). Käytä-ele lukitsee kohteen; tallennus ennen 3D-juuren poistoa,
  epäonnistunut tallennus jättää esineen paikalleen.
- **Esinedomain ja pysyvyys.** `CampaignWorld.sceneItems` tallentaa otetut instanssit, `allowed|theft`-
  lupapoikkeamat, varkaustietueet sekä varauksen myöhemmille pudotetuille
  esineille (paikka, kierto, määrä ja seuraava tunniste). `setSceneItemTakeMode`
  on nyt kytketty tietäjän dialogiin (yllä). Pudotus-UI:ta tai pudotettujen mallien
  luontia ei vielä ole. Uusi matka alkaa kolmella ohrarieskalla ilman kalaa;
  tuohikontti on tavallinen yhden kappaleen esine.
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
  Piilotettu paneeli pysäyttää rAF:n: aja ruudut `__game.renderBench(n)`illä. Moduulin konsolituonti
  muokkausten jälkeen antaa erillisen kopion: käynnistä palvelin uudelleen.
- **Laulun tahmaus heikolla koneella:** shaderisiirto (v05.00.01) vahvistamatta; jos tahmaa, poista ensin
  säekaarten `verseGlow` (CSS `drop-shadow`). Opetuksen kaaripolku on tarkistettu vain koodina.
- **Sovellusrakenne ja kartta.** Ilman `scene`-parametria käynnistyy 2D-kartta (`map/app.ts`, Canvas 2D, 20 × 20
  ruutua, 48 px:n tiilet, kamera 17 × 13); `?scene=<id>&return=map` lataa dynaamisesti `scene3d.ts`:n. Säännöt
  puhtaassa `map/domain.ts`:ssä (maastot, `minuteCost`, ainoa kuljettava vesiruutu silta (13,11), `bridgeArt.ts`).
- **Aika ja kylläisyys.** Erillistä karttavoimaa ei ole. Piilotettu `worldMinutes` sallii päivän
  murto-osat; vanhojen tallennusten jo kertynyt aika, 180 yksikön kuunkierto ja 28 päivää säilyvät.
  Kohderuudun kulku: niitty 1/6 päivää, metsä 1/4, umpimetsä 1/3, kallio 1/2, suo 0,7 ja silta
  0,4 päivää. Kylläisyys vähenee 3,6 pistettä päivässä (niittyliike 0,6); 100 → 0 kestää noin 28
  päivää ilman ruokaa. Arvo ei tapa tai estä liikkumista. Kuun kuva näyttää kahdeksan vaihetta;
  tavallinen liike ei näytä kustannusta. Viisi numerotonta kasvokuvaa 20 pisteen portain.
- **Kampanjatallennus** (`campaign.ts`, `storage.ts`) käyttää skeemaa 9 ja avainta
  `laulun-miekka.campaign.v9`. V1–v8 migroidaan;
  kelvollinen vanha tila palautetaan myös, jos migraation kirjoitus estyy. **Uusi aikakenttä tarkistetaan
  `validWorldTime`illa**, ei kokonaislukuna (kartan aika on murtolukuja).
- **Matkan asetukset.** Esc-dialogissa ovat FI/GB-kieli, sukupuoli, vahvistettava uudelleenaloitus
  ja 3D-oikotiet kohtaustyyppeineen.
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
- Karttavauhti, kylläisyys 3,6 pistettä/päivä ja uudet niityt kaipaavat pidempää pelitestiä.
  Pihaniitty voi liittyä valmiiseen aukeaan, jolloin aukea kokonaisuutena on yli yhdeksän ruutua.
  Tallennetut pihat jäävät paikoilleen myös tulevissa maastomuutoksissa.
- Liikkuvien ja väliaikaisten kohtaamisten luokitus on valmis; instanssilista, liikeradat ja poistumistilat puuttuvat.
- Jokigrafiikassa ei vielä haaroja, useita siltoja, koskia, venettä eikä vesianimaatiota.
- Kävely (v08.14): kävelijät eivät väistä toisiaan reitinhaussa (odottavat 2 s ja kulkevat läpi) eivätkä
  kanoja tai koiraa; pelaajan seistessä tiellä kävelijä odottaa. Kirves ei kierry iskussa. Seppä näyttää
  telinettä myös, kun pelaaja on sen takana. Emännän helma pullistuu askeleessa hieman (ei repeämää lähikuvassa).
- Paperinukke ei kerrostu vaatekappaleittain; hansikkailla ei 3D-meshiä eikä kengillä/hansikkailla
  pelivaikutusta. Rauhassa kypärä on tarkoituksella pois. Naissankari ja pihan jousineito-NPC näyttävät samalta.
- Jousineito v07.02: välilehden sulkeminen tai 3D-sivun uudelleenlataus ei ole "lähtö", joten neito säilyy
  silloin hengissä, eikä emäntä myöskään muista tapaamista (`<npc>.met`) (vain polunsuu ja valikon paluu kartalle lähettävät `npc.leftBehind`). Kuollut neito jää
  samalla käynnillä vuoteelle silmät auki (ei kuolinasentoa). Emännän "kuoli"-vastaus ei erottele, lauloiko
  pelaaja itse. Kukko ja istuva kana katolla: korkeus `COOP_ROOST` on yard.py:n mitoista, kaltevaa kattoa
  ei seurata.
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
- Louhen kahden kilpisoturin lähitaistelu on tarkoituksella vaarallinen: suojaamatta paikallaan seisova
  testihahmo kaatui noin kahdeksassa sekunnissa. Louhen 18 s:n laulun keskeytys, taistelulaulun rytmi ja
  vartijoiden lopullinen tasapaino tarvitsevat omistajan käsin pelattavan testin. Vartijat syntyivät
  savutestissä esteittä ja saapuivat Louhen takaa. Lumihiutalekarkotus puuttuu suunnitellusti.
- Torjunta ratkeaa yhä tilan (`block`) eikä asennon mukaan: hetken vielä nouseva asento torjuu. Keihäsmiehen
  hitaampi torjunta-animaatio (tulossa) tehdään suurentamalla `BLOCK_RAISE.spear`ia, joka hidastaa myös
  keihästä kantavaa sankaria; jos vain vihollisen pitää hidastua, erota arvot silloin.
- Rauhallisen pihan väki ei reagoi taisteluun. Eläinten ja kyläläisten
  mallikohtaiset avoimet asiat ovat `docs/BLENDER_HANDOFF.md`:ssä.
- Järven rannan vesi on yksinkertainen: ei rantavaahtoa, syvyysväriä eikä
  aaltoja laiturin kohdalla. Kaukorannalla ei ole kasvillisuutta kaukaa
  nähtynä; rantakohtauksen koira ei käyskentele (ei kävelyleikettä).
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
- Nuolet: neito käskee ostaa nuolet sepältä, mutta seppä ei vielä myy niitä. Kun nuolet loppuvat ja
  neidon kertalahja on käytetty, uusia ei saa mistään.
- Moottori on v0: ei ajastimia, `unless`-peruutusta eikä efektien ketjureaktioita.
  Tuntematon engine-versionumero luetaan sallivasti; semantiikkamuutos tarvitsee versionhaaran.
- Hylätty tallennus näkyy pelaajalle vain alapalkin viestinä, joka häviää ensimmäisestä liikkeestä. Talteen
  jää vain viimeisin hylätty. Palautustyökalua ei ole: matka palautetaan käsin `raw`-kentästä, kun vika
  on korjattu. Moottorilohkossa salliva luku vain pudottaa tuntemattoman.

## Seuraava tehtävä

Omistajan pelitesti (v08.15.00): jousen jännitys erämaassa (kestävyys, tärinä 3 s:n jälkeen, voimien loppuminen,
mittarin paikka ja siirto). Sitten v08.14.00: pihalla emännän kulku ja puhuttelu kesken kävelyn, urhon halonhakkuu
(`?scene=yard&site=yard-b` = talo ilman jousineitoa) sekä pajan molemmat kokoonpanot (seppä puhuteltaessa,
pikkusällin aihiot ja koira). Sen jälkeen polun rauhanomainen kohtaaminen (omistaja 2026-11-30: myöhemmin).
v08.12:n nuolet ja jousineidon nuoliketju, v08.11:n pikavalinnat ja v08.10:n väijytys odottavat yhä testiä.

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
- Kylä ja markkinat sekä vihollisten pako. Jousi ihmisvihollisia vastaan, hirvi (pakenee aina, verijälki
  valmiina sialla), muut riistalajit ja ruoanlaitto.
- Aseiden laatuerot ja vahingon hajonta.

## Pysyvät päätökset

- PC-peli hiirelle ja näppäimistölle; kosketusohjausta ei suunnitella.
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
- Jousineito (2026-11-29): parannettuna antaa kerran 5 nuolta, kun pelaajalla on niitä enintään 5, ja käskee
  ostamaan nuolet jatkossa sepältä; sen jälkeen kertoo tuntemattoman pajan paikan ja pikkusällin sulituksesta.
- Jousi: oikea painike tähtää, vasen jännittää, tähdätään aina (ei lonkalta); jousi esiin/pois X,
  sidottavissa Esc-valikossa (2026-11-21). Jännitys (2026-12-01): täysi 12 kestävyyttä, täyden pito 1/s, 3 s:n
  jälkeen tärinä; kestävyyden loppuessa jänne lepää ja nuoli jää. Erillinen raahattava mittari keskellä ylhäällä.
  Erämaassa pelaajan mittarit ovat aina näkyvissä (kohtaus voi muuttua vihamieliseksi).
- Villisika: 0–2 apajalla, osa pakenee ja osa ryntää; nuoli suututtaa; 3 nuolta kaataa; kilpi jää leiriin,
  joten väistetään tai lyödään. Haavoittunut pakenee useammin ja kauemmas ja jättää verijäljen. Kuolema
  apajalla palauttaa kartalle saaliin kanssa. X vaihtaa vaarassa jousen ja aseen (2026-11-22).
- Metsästysapajat: kertakäyttöisiä (kuluvat sisään mentäessä), uudella matkalla 2–4, 20 päivän välein
  yksi lisää ja enintään 4 (täynnä vanhin väistyy; 2026-11-23). Eivät koskaan valmiiksi näkyvissä: paljastuvat vasta
  viereisestä ruudusta, myös tutkitulla alueella, tai kun toisen talon emäntä neuvoo yhden (kerran
  kuunkierrossa, 2026-11-22); eivät toisen 3D-paikan viereen. Jäniksiä 7–9, joista 1–3 suolla ja 1–3
  paloaukealla (2026-11-21).
- Ukon siunaus (2026-11-22): +20 kestävyyden yläraja 15 päivää, kerran kuussa yhteensä molemmilla
  kalmistoilla; uhri (pala 3) vain avaa laulunopetuksen eikä anna buffia.
- Tietäjän mökki ja kaksi kalmistoa arvotaan uudella matkalla rannoille (2026-11-22). Kalmistot vain
  rannoille, kunnes kalmiston 3D-kohtauksesta on suo- ja vaaraversiot (järvi näkyy kohtauksessa).
- Jousineito (2026-11-22): parannus vaatii 6/8 osumaa, kolme yritystä; kuolee myös, jos ensimmäiseltä
  käynniltä lähdetään parantamatta. Huhun kertoo se emäntä, jolta ensin kysytään (2026-11-22). NPC-repliikeillä on
  vähintään kolme samaa tarkoittavaa muunnelmaa; uudet repliikit kirjoitetaan samoin.
- Emäntien ruoka (2026-11-22): pöydältä kysymättä otettu ruoka suututtaa sen talon emännän heti; kaksi
  jänislihaa lepyttää. Ruokaa pyydettäessä kalaonnen kuulla kalat annetaan, muuten yksi jänis antaa
  luvan ottaa rieskat ja kalat.
- Riista: alkuun pako 12 m:stä, mutta näkö ja kuulo pidetään erillisinä; jänis ei ole ainoa riista.
  Saalis poimitaan kaadetusta eläimestä lihana, joka on toistaiseksi syötävää (2026-11-21).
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
