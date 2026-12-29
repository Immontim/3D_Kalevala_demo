# Blender handoff — 3D Kalevala

Kanoninen Blender-mallien ja asset-putkien nykytila. Pidä tämä alle noin
250 rivin / 20 kt:n. Pelikoodin ja integraation tila on
`AGENT_HANDOFF.md`:ssä.

## Nykytila

Päivitetty 2026-12-29 (Claude, `claude/sankarien-rengaspaidat`, tarkista merge-tila).

- **Sankarien rengaspaidat** (pelissä v10.40). `hero_mail.py -- m|f` → `hero_mail.glb` (1,1 Mt), `hero_f_mail.glb` (1,0 Mt), noin 20 s. Osat `_shirt` (5 560),
  `_low` (vaatteen näkyvä osa, materiaali pelistä), `_mantle` (2 720), `_strap`, `_strap_fine`. Kudos `pohja_dress.py`:stä. Aja uudelleen, jos tunika,
  vyö tai mekko muuttuu. [Viat](HERO_2_HANDOFF.md#rengaspaidat).

- **Naissankari 2.0** (pelissä v10.39). Aja `hero_f_grip.py`, `hero_f_dress.py` ja sitten `hero_f_face.py` (letti lepää vaatteilla), kukin alle minuutti.
  `hero_f_dress.glb` (2,6 Mt: `_dress`, `_trousers`, `_wraps`, `_belt`, `_cape`, `_strap`), `hero_f_face.glb` (2,0 Mt: `_face`, `_hair`, `_cap`),
  `hero_f_grip.glb` ja `hero_f_grip_shield.glb`. Pohjana hero-, `folk_dress`- ja `pohja_dress`-skriptit
  korvauksilla, joten niiden muutos voi pysäyttää ajon. Painot on sovitettu 121 pelin asentoon (`hero_f_poses.json`); `hero_f_dress.py -- mittaa`
  kertoo housujen läpimenon helmasta (enintään 4 mm). [Viat](HERO_2_HANDOFF.md#naissankari).

- **Vanha isäntä** (pelissä v10.37). `isanta.py` → `isanta.glb` (6,2 Mt, 105 000 kolmiota, noin 10 s; vertailu
  `isanta_preview.py -- isanta|hero [näkymä] [eteen|ylös|sivulle]`). Pää, tukka ja tunika tulevat hero-skripteistä nimetyillä
  korvauksilla (`variant`), joten muutos `hero_face.py`:hyn tai `hero_tunic.py`:hyn voi pysäyttää ajon. Taistelunyrkit lisää peli
  (`hero_grip_shield`). Tarkastaja hyväksyi viidennellä kierroksella; hylkäyssyyt olivat liivin kädentie, avoin ote ja ranne liivin sisällä.
- **Palanut maatila** `farmruin.py` → `farmruin.glb` (2,1 Mt): `talo_palanut`, `aitta_palanut`, `aita_rikki`, `aita_palanut`, `sikolatti_rikki`.

- **Pääleiri** (pelissä v10.32). `paaleiri.py` → `paaleiri.glb` (4,7 Mt, taustalla noin 30 s; 15 solmua, mitat ja törmäykset
  skriptin alussa). `jurtta_kouranen` on 14 kolmion päässä rajasta. `char_kouranen.py` ja `char_sisko.py` (yhteiset apurit
  `camp_folk.py`, `characters.blend`in kopiolla) → `kouranen.glb` (asu osana hahmoa, `kourasen_sauva` irrallinen) ja `sisko.glb`
  (`sidottu`, `vapautuu`, `seisoo`, `kavely` 0,70 m/s, `halaa`; `koydet` oma solmunsa, morphit `istuu` ja `nousu1`–`7`). Sisko istuu 0,556 m
  paalun edessä; mallin `mount_sisko` on väärässä kohdassa, eikä peli käytä sitä. `halaa` ei ole vielä pelissä.

- **Kylän väen vaatteet** (pelissä v10.20). `folk_dress.py` → `kyla_dress_m.glb` + `kyla_dress.json` (8 miestä, 6,9 Mt),
  `folk_dress_f.py` → `kyla_dress_f.glb` + `.json` (4 naista, 4,6 Mt); enintään 16 000 kolmiota/hahmo. Molemmat ajetaan
  taustalla; `-- silti` (naisilla `salli`) vie, vaikka läpäisyraja ylittyy. JSON kertoo piilotettavat materiaalit ja pudotettavat
  kappaleet. Vartalot, päät ja varusteet tulevat yhä vanhoista tiedostoista. Avoimet viat `VILLAGE_DRESS_GOAL.md`:ssä.
- **Matkaväen, muorin ja runolaulajan kankaat** (v10.22). `guest_dress.py` (kulkukauppias, matkamies, runolaulaja; `-- silti vie`)
  ja `guest_dress_f.py` (muori, matkanainen; `-- vie`) vaihtavat vaateosat valmiisiin GLB:ihin (`glb_splice.py`). Pohja haetaan aina
  commitista `e96681e`. **Jos ajat `char_travel.py`:n, `char_muori.py`:n tai `char_runolaulaja.py`:n uudelleen, uudet kankaat häviävät:**
  vaihda uusi pohjacommit näihin skripteihin ja aja ne perään.
- **Kotiranta ja muori** (pelissä v10.11, omistaja ei ole nähnyt). `kotiranta.py` → `kotitalo.glb` (`koti_palanut`,
  seinälinjat ±3,1 × ±1,7 m, ovi ja etuseinä kuten `mokki`) ja `muorinkota.glb` (harja 3,6 m, eteinen −Y). Hiilen
  verteksiväri on vaalea ja sinertävä, koska puutekstuuri kertoo sen ruskeaksi. `char_muori.py` → `muori.glb`
  (budjetin yli); ajotapa skriptin alussa.

- **Hero 2.0** Aja `blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/hero_sword.py -- preview`.
  Samoin `hero_belt` ja `hero_shield`. Paikalliset .blend → assets/*.glb. Kilpi Ø760 mm, etu −Y, ote (0,30,0) mm.
  Miekka + huotra 3 848 kolmiota, kärki glTF +Z 805 mm. Vyö 4 004, hips +45 mm. Kiinnitys `attachHeroGear`.
  Samalla ajolla `hero_wraps` (3 680), `hero_tunic` (21 216 + hihna, tuo hero_wool.py:n ja vaatii vyön)
  sekä `hero_grip` (18 810, korvaa C_Skinin) ja `hero_grip_shield` (19 442, sama + peilattu vasen nyrkki). Lähde characters.glb, sama lepoasento ja 23 luuta.
  `hero_face.py` tuo hero_skin ja hero_hair. Pää 18 380, hiukset ja parta 16 280 kolmiota.
  Sama ajo tuottaa hero_face.blend ja hero_face.glb, preview tarvitsee hero_tunic.glb:n.
  [Kuvatestit, riskit ja jatko](HERO_2_HANDOFF.md).
- **Rotkolaakso** `rotko.py` → `rotko.glb` (4,3 Mt). `rotko_seina_a|b|c`, `rotko_lippa`, `lohkare_a–d`,
  `louhikko_a`, `aarniokuusi_a/b`. Avoimet levyt, kasvot −Y. Tummennus verteksiväreillä, kallion toisto
  2,2 m välein, reunat näkyvät ylhäältä. Oma oksakorttiatlas. Sijoittelu [rotko-ohjeessa](ROTKO_INTEGRATION.md).
- **Karhu** `karhu.py` → `animals/karhu.glb` (2,0 Mt, Sketchfab CC-BY, lähde paikallinen `assets-src/_downloads`).
  Skaala 0,75, pituus 1,9 m. 24 leikettä. `RigRoot_01` ei siirry liikkeissä, walk 0,79, trot 3,7, run 6,1,
  sprint 10,6 m/s. Osumat swipe 1,08 s, swipeLow 0,79 s, charge 1,71 s. Olkapäät katsomatta lähikuvassa.

- **Tikari** tikari.py → tikari.glb, 0,377 m, 506 kolmiota. Ote origossa, terä −Y (glTF +Z), särmä +X.
- **Kengät** shoes.py → shoes.glb, kengat_hero / kengat_f luurangoissa RIG_characters / RIG_f,
  5 550 kolmiota/pari, K_Nahka. Painot lähimmästä vartalopinnasta. Kääre nousee varren yli ≤ 14 mm
  miehen nilkan koukistuessa.

- **Louhen rumpu ja leikkeet** (v09.27): `louhi_drum.py`, `louhi_clips.py` (`characters.blend`in kopiolla, helmaluut) →
  `louhi.glb` (2,2 Mt); `rumpu`-osuma 0,52 s. Kantaiskussa kenkä näkyy helman alta. Manan laulu: `levitys` 2,8 s ja
  `manaus` 5 s (silmukka). `free_waist()` poistaa käsivarsien painot vyöltä ja mekon kyljistä, muuten ne venyvät siiviksi.

- **Taisteluhansikkaat** (`gloves.glb`, 702 kt; `gloves.py`, taustalla alle minuutti). Solmut `hanskat_hero|pohja|f|tanakka|hoikka`
  (noin 3 200 kolmiota/vartalo) luurangoissa `RIG_*` samoilla luiden nimillä; suojan alku ja loppu vartaloittain `FILES`issa.
  `G_Nahka`: pelissä musta (`GLOVE_TINT.black`). Riski: taivutuksessa läpän reuna painuu ihoon.

- **Iso tuohikontti** (`large_pack.glb`, `large_pack.py`): pohja y=0, läppä +Z.
- **Rantapolku** (`shore.glb`, `shore.py`). `rantamanty_a/b` ja `rantakoivu_a` kallistuvat
  veden puolelle (−Y), juuret olettavat törmän reunan 0,4 m eteen. `rantatorma_a/b` (3,0 / 2,5 m)
  ovat avoimia levyjä z=0…−1,8 m, peli rivittää 2,45 m:n välein. `rantatorma_paa_o/v` sulkee penkan pään:
  origo avoimessa alkupäässä, kaartuu ±X:stä maalle ja painuu maan sisään.
- **Nuotiot** (`fires.glb`, `fires.py`): `nuotio_keko|ristikko|tahti`, `keittotuli` (pata, suu 0,48 m); liekki on koodia.

- **Kyläläisten yhteiset leikkeet** (`folk_clips_m.glb`, `folk_clips_f.glb`). Peli ei vielä käytä.
  `folk_clips.py` ajetaan `characters.blend`in kopiolla. Lepoasento sama kuin villagers-, smithfolk- ja
  marketfolk-tiedostoissa. 10 leikettä sukupuolta kohti, istuinkorkeus 0,44 m. `docs/FOLK_CLIPS_INTEGRATION.md`.
- **Koiran ja possun leikkeet** (`animal_clips.py`): koira `kavely` 0,72 m/s, `ravi` 1,78, `istuu`, `tassu`;
  possu `kavely`, `seisoo`, `tonkii`. Ei laukkaa, kääntymistä, haistelua eikä possun makuuta.

- **Matkaväki** (`kulkukauppias.glb`, `matkamies.glb`, `matkanainen.glb`, `matkavaki.json`; `char_travel.py` + `travel_*.py`,
  `characters.blend`in kopiolla). Kaikki tiedot: `docs/TRAVELLERS_INTEGRATION.md`. Uusi hahmo = rivi `PEOPLE`-tauluun ja
  oma `build_<nimi>`; uusi asu = rivi `OUTFITS`iin (`travel_export.py`).

- **Tietäjän koti** (`assets/sagehome.glb`, 0,9 Mt; `sagehome.py`, taustalla alle minuutti): `koju`,
  `poyta_matala`, `penkki_matala` ja `karajakivi_a`–`c`. Mitat skriptin alussa.
- **Pensaat** (`bushes.glb`, `bushes.py`): jyrkässä rinteessä alareunasta näkyy varsia alarinteen puolella.

- **Runolaulaja eli toinen tietäjä** (`assets/runolaulaja.glb`, 2,4 Mt; `char_runolaulaja.py` + `runo_kirjonta.py`, taustalla
  `characters.blend`in kopiolla alle minuutti; oma lähde `assets-src/runolaulaja.blend`, ei Gitissä). Pelissä `folkSeat.ts`.
  `char_runolaulaja` 32 000 kolmiota, 1,55 m, samat 23 luuta, oma lepoasento. `kantele` (864 kolmiota) on oma solmunsa:
  `mount_kantele`n (lantioluu) lapseksi nollaan = sylissä. Leikkeet 4 s silmukkana: `istuu` (kädet reisillä; **ei kanteletta
  sylissä**, kädet menisivät läpi), `soitto` ja `kuuntelee` (kädet lepäävät kielillä, katse edessä; puheen ajaksi).
  Helman istuva muoto on muotoavain `istuu` (kangassimulaatio); leikkeet asettavat sen, mutta jos luut asetetaan koodilla,
  `morphTargetInfluences[0] = 1` kaikille hahmon osille. Istuinpinta 0,38 m (`istuinhirsi`), keskilinja origossa.
  Riskit: silmät eivät käänny kanteleeseen, suu ei liiku laulaessa, jäykkä helma nousee edestä pitkässä askeleessa, vyö jää istuessa edestä kankaan alle, kymmenen
  materiaalia = kymmenen piirtokutsua. Kanteleen kätisyys (ponsi soittajan oikealla) on oletus, ei lähteestä.
- **Nurin olevat pinnat vanhoissa malleissa** (mitattu GLB:istä, ei katsottu pelissä eikä korjattu; syy ja mittaus
  `BLENDER_WORKFLOW.md`, "Tarkistus"): kaikki kypärät (`helmet_*`) ja kilpien metalliosat, tietäjän viitta ja kotelo,
  jousineidon huotra sekä osa emännän vaatteista ja koristenauhoista. Kypärän metalli on lisäksi yksipuolinen.

- **Markkinapaikka**: `market_boat.glb`, `market.glb`, `market_goods.glb`, `marketfolk.glb` ja
  `marketfolk_f.glb`; skriptit, solmut ja mitat `docs/MARKET_INTEGRATION.md`. Toinen viltti on koodilla (tyhjä `viltti`-malli puuttuu).
- **Pohjan soturit ja kirveet** (`pohja_tanakka.glb`, `pohja_hoikka.glb`, `kirveet.glb`; `char_pohja.py`):
  toteutusohje ja mittaukset `docs/POHJA_WARRIORS.md`. Pelissä v08.07:stä (taistelijoina; integraatio
  AGENT_HANDOFF). Osat, kypärät ja keihään otekanavat toimivat sellaisinaan; kirves kierretään pelissä
  ylälyönnissä. Vaatteet `pohja_dress.glb` (`pohja_dress.py`) korvaavat pelissä vanhan asun kaikilla kolmella vartalolla.
- **Sepän pihapiiri B1–B5** (`smithy.glb`, `smithfolk.glb`, `smithfolk_child.glb`; `smithy.py`, `char_smith.py`,
  `char_smith_child.py`): pelissä v08.06:sta; sijoitus ja pisteet `docs/SMITHY_INTEGRATION.md`. Riskit: kaukalo
  näyttää hieman laatikolta, vesi on läpinäkymätön tumma pinta.

- **Metsän LOD- ja reuna-assetit** (`assets/forest_lod.glb`, 1,6 Mt; `forest_lod.py`, taustalla noin 2 min, lukee
  valmiin `forest.glb`:n): `<puu>_lod1` (päärunko + kolme valaisematonta kuvakorttia, atlas 2048², glTF MASK),
  `metsaseina` ja `juurakko`. Mitat skriptin alussa. Valaisematon atlas korjataan `world.ts`:n
  `LOD_TINT`illä (`M_BarkLOD` × 0,62).
- **Järvenranta** (`lakeside.glb`, `lakeside.py`, lukee `homestead.py` ja `household.py`).
  `keittopaikka` sisältää tyhjät `mount_tuli` ja `mount_pata`. Mitat ja törmäykset skriptissä.
- **Sankarin rauhan varustus** (`characters.glb`, `char_build.py`): huotra 0,80 m, painotettu vain lantioon
  (`SHEATH_*`). Tyhjät `mount_huotra` (`hips`-luun lapsi) ja `mount_kilpi_selka` (`chest`): ase tai kilpi pisteen
  lapseksi nollasijaintiin ja -kiertoon. `char_hero_hihna` (72 kolmiota) on kilven kantohihna; `char_`-alkuisena
  `Fighter.build` poistaa sen, rauhassa se jätetään näkyviin. Kypärä on oma kappaleensa.
- **Otekanavat** (lepoasento, Blenderin koordinaatit; peliin x, z, -y): tietäjän koverrettu nyrkki käy `GRIP_P`/`GRIP_D`lla
  (`char_build.py`, pelissä `GRIP_CHANNEL`). Jousineidon omaa nyrkkiä ei ole koverrettu. Vasen kanava on arvio:
  piste (0,385; -0,058; 0,769), suunta (-0,283; -0,795; -0,537), oikea peilikuva x:n suhteen. Kahva uppoaa nyrkkiin.
- **Sormiluut** (`char_rig.py`: `finger_setup`, `add_fingers`): `finger1..3_L/R` molemmilla luurangoilla, lepo nyrkki,
  luun paikallinen Z koukistaa (avautuu +1,25/+1,5/+0,9 rad). Neljä sormea liikkuu levynä, peukalo jää `hand_*`lle.
- **Naissankarin vanhat varusteet** (`char_folk.py`: `build_hero_f_gear`, `HERO_F_*`): `char_jousineito_viini` (selkäviini) ja tyhjät
  `mount_huotra_f` (lantioluu) ja `mount_kilpi_selka_f` (rintaluu) ovat yhä käytössä. `_huotra` ja `_hihna` näkyvät vain `hero=1`:llä.
  Vienti: `build_hero_f_gear` + `build_jousineito_modular` + `export_folk`. Huotra menee kävellessä reiden läpi kuten miehen.
- **Hävitetty ranta** (`lakeruin.glb`, `lakeruin.py`, lukee `lakeside.py`).
- **Kalmisto** (`assets/cairnfield.glb`, 5,0 Mt; `cairnfield.py`, taustalla, lukee ensin `homestead.py`:n ja
  `household.py`:n; `trees.py` omaan nimiavaruuteensa; esikatselu `KALEVALA_PREVIEW`): `kuppikivi` (26 000 kolmiota;
  lakipinta 2,2 x 1,75 m, 11 kuppia ja ura korkeuskentässä, helma 0,3 m maan alla), `roykkio_a`–`d` (sammalkumpu
  `M_CairnMoss` ja 40–60 kiveä, 8 600–14 600 kolmiota/malli) ja `karsikko` (2 600; 14 m mänty, oksat tyngiksi 11 m:iin).
  Mitat ja törmäykset skriptin alussa. Kupit ovat pieniä (`cup_depth`, `CUPS`); röykkiöiden kivet
  matalapolygonisia, samaa mallia käytetään kahdesti eri kierrolla.
- **Modulaariset sankariosat** (`char_build.py`: `build_hero_modular`, `legs_trousers_wraps`, `legs_shoes`,
  `legs_greaves`, `foot_skin_parts`, `belt_flange`; naiselle `char_folk.py`: `build_jousineito_modular`,
  `_jousineito_core`): nykyisten täysien `char_hero`n ja `char_jousineito`n **rinnalle** (ne ovat verteksi
  verteksiltä ennallaan) samalla luurangolla (23 luuta, yksi skin). Solmut `char_hero_base` / `_mail` / `_greaves` /
  `_shoes` (`characters.glb`) ja `char_jousineito_*` samoin (`villagers_f.glb`); `Fighter.build` valitsee osat
  kampanjavarusteiden mukaan. Kolmiot: base noin 28 000, mail 2 800–3 200, greaves 260, shoes 4 700; base kopioi
  kokonaisen hahmon, joten `characters.glb` on 7,1 Mt ja `villagers_f.glb` 5,0 Mt. Base = asu ilman rengaspaitaa ja
  kenkiä (paljas jalkaterä `foot_skin_parts`, vyön `flange` estää leijumisen); naisen rengashelma on jokaisella
  säteellä ≥ 1,2 cm tunikan helman ulkopuolella. Tarkistus `char_modular_check.py`.
- **Naissankarin vanha helma** (`jousi_skirt.py`, näkyy vain `hero=1`:ssä ja NPC:llä, pelkkä Python ja numpy, noin 2 min; asennot `jousi_poses.json`): painottaa valmiin
  `villagers_f.glb`:n `_base`- ja `_mail`-helmat pelin asennoista ja tekee lahkeen alaosan uudelleen. Pohja commitista `66005e6`:
  **jos `char_folk.py` vie tiedoston uudelleen, vaihda pohja ja aja tämä perään.** Reisi ≤ 0,6 cm helmasta läpi (juoksu).
- **Pihapiiri** (`homestead.py` → `build_homestead()`). Kuoppatalon kulkukuilun mitat myös `src/world.ts`:ssä.
  `yard.glb` (`yard.py`): `sikolatti` 2,9 × 2,4 m ja `kanakoppi` (orsi 0,6 m), etusivu −Y, origo pohjan keskellä.
- **Taloesineet** (`household.glb`, `household.py`). Pöytä 2,12 × 0,94 m, pinta 0,76 m. Vuode `BED_TOP` 0,50 m.
- **Tietäjä** (`villagers.glb`, `char_folk.py` → `run_folk()`): `char_tietaja` (29 700 kolmiota, sama `RIG`) ja `sauva`
  (ote origossa, linnunpää -Y, nokka +Z). Vaatteet ja kotelo: `folk_dress.py`.
- **Louhi** (`char_louhi.py` → `run_louhi()` rakentaa hahmon `characters.blend`iin, kokoelma LOUHI; GLB:n vie nykyään
  `louhi_clips.py`, ks. yllä): `char_louhi` (27 500 kolmiota, naisvartalo ja lepoasento kuin emännällä): musta mekko,
  sininen esiliina, kultaiset solet ja ketjut, helmikaulakoru, puukko, peuran kallo sarvineen päässä (osa hahmoa),
  ei viittaa. Jos `run_louhi` ajetaan uudelleen, aja sen jälkeen `louhi_clips.py`, muuten helmaluut ja leikkeet puuttuvat.
- **Naishahmot** (`villagers_f.glb`, noin 3,2 Mt): `char_jousineito` (27 900 kolmiota), `jousi` (ote origossa, lavat Z,
  jänne +Y) ja `char_emanta` (26 600). Naisvartalo (×1,026, `shape_body_f`) käyttää luurankoa `RIG_F` (viedään nimellä
  `RIG`; samat luiden nimet, eri lepoasento), siksi oma tiedosto. Jousineidon olkaviitta ei kestä jousen jännitysasentoa.
- **Eläimet** (`assets/animals/`, 3,1 Mt; `animals.py`, taustalla; lähteet Sketchfab CC-BY 4.0 kansiossa
  `assets-src/_downloads/animals/<nimi>/`): `koira.glb` (8 000 kolmiota, 191 luuta, 0,56 m; `seisoo`, `istuu`, `tassu`, `kavely`, `ravi`),
  `kana.glb` (5 000, 0,37 m; `olo`), `possu.glb` (7 000, 0,50 m; `kavely`, `seisoo`, `tonkii`) ja `kukko_kana.glb` (liikkumattomat
  `kukko` ja `kana_b`). Juurisolmu on eläimen nimi, origo jalkojen välissä, nokka -Y, koko metreinä. Omissa tiedostoissa
  (luiden nimet menevät päällekkäin), materiaali `M_AN_*`. `key_static_channels` kirjoittaa leikkeisiin luiden
  avaimettomat kanavat (muuten viikset ja varpaat siirtyvät viennissä). Uusi eläin = rivi `ANIMALS`-taulukkoon.
- **Villisika** (`villisika.glb`, `boar.py`) ja **metsäjänis** (`janis.glb`, `hare.py`):
  origo maassa, kuono −Y, mitat ja leikkeet skriptin alussa. Jäniksen `hit` ei käytössä, `death`: pidä viimeinen ruutu.
  Riski: jäniksen kuolemassa jalat jäykät.
- **Hirvet** (`assets/animals/hirvi_uros.glb` 0,99 Mt / 6 080 kolmiota, `hirvi_naaras.glb` 0,89 Mt / 4 950; `moose.py`,
  taustalla 1–3 min, `KALEVALA_SEX=uros|naaras`). 29 luuta, säkä 1,85 / 1,69 m, kuono–peppu 2,64 / 2,43 m, origo maassa,
  kuono −Y. Leikkeet 30 fps: `idle`, `graze`, `alert` → `alert_loop`, `walk`, `trot`, `hit`, `death`. Reisilihakset ovat
  rungon lohkoja (`HAM_D`). Kuolinasennossa runko lepää maassa (`DEATH_SINK`, `fit_death_head`).
  Riskit: turkin raidat säteilevät hännästä, säkäkyttyrä puuttuu, pää putkimainen, kuollut ruho jäykkä.
- **Kyy ja suopursu** (`kyy.py` → `animals/kyy.glb`, `suopursu.py` → `suopursu.glb`). Kyy on yksi verkko
  ilman luurankoa (5 360 kolmiota), asennot muotoavaimina `lepo`, `isku`, `kuollut`, perusasento valpas, isku kohti +Z.
  Pelissä 1,45-kertainen. Suopursu 4 974 kolmiota, 0,8 m, verteksivärit, molemminpuolinen.
- **Taustalinnut** (`linnut.glb`, `birds.py`): juuret `peippo`, `rastas`, `korppi`; osat `<laji>_runko`/`_siivet`/`_paa`.
  Y ylös, nokka +Z, jalat y = 0. Saranat ja mitat skriptissä; siipiverkon `fold` taittaa siivet suppuun.

## Tunnetut rajoitteet ja riskit

- `characters.glb`: kilpien `shield_hero`, `shield_pohja` ja `shield_urho` kupura (`C_Metal`, 96 kolmiota) on nurinpäin,
  joten se ei näy edestä pelissä (pajan ja markkinoiden telineet). Käännä pinnat `char_build.py`:ssä.
- Hahmojen kasvot ovat ilman tekstuuria, hiukset sileitä ja peukalo ei
  kierry kahvan ympärille. Helmat voivat venyä haara-asennossa.
- Eläinten tyyli ei ole yhtenäinen. Koiran 191 luuta sopii yhdelle koiralle, ei laumalle.
- Villisian jalat ovat hoikat ja kuolema jäykkä.
- Miehen huotra on litteä laatikko ja seuraa vain lantiota, joten se menee
  kävellessä reiden ja helman läpi. Selässä kilven kädensija painuu hieman
  panssariin ja sankarin pitkät hiukset menevät kilven läpi. Kantohihna
  kulkee selässä kilven alla, ei kiinnity kilpeen.
- Blender-skriptien polut on kovakoodattu (`C:\Data\3D Kalevala`), paitsi `forest_lod.py`.
- Kaukopuiden kortit ovat valaisemattomia; jos LOD-raja näkyy, tummenna `bake_material`issa.

## Koodin väliaikaiset korvikkeet (odottavat malleja)

- **Metsästys (v06.04, `src/hunt/models.ts`)**: jousi (1,44 m, kahva origossa, lavat ±z, jänne −y käden
  kehyksessä; jänne on koodin Line, joka seuraa oikeaa kättä) ja nuoli (0,78 m, perä origossa, kärki +z).
  Blender-versiot samoin mitoin ja suunnin. Miessankarilla ei ole nuoliviiniä.


## Seuraava Blender-tehtävä

**Rotkon pesä ja kätkö** omistajan rotkotestin jälkeen: havupesä ja luita lipan alle, kätkön kivilaatta ja pronssiesineet
näkyviksi, puronuoman kivet, maapuu ja kallohonka. Jousi ja
nuoli (`src/hunt/models.ts`:n korvikkeet) odottavat.

## Ei vielä aloiteta

- Kuvakortti-impostorit (useita kulmia) tai uudet LOD-tasot ennen kuin omistaja on mitannut FPS:n peliläppärillä.
- Uudet kyläläisleikkeet ennen kuin ensimmäiset on kokeiltu pelissä (markkinat ja puhuteltu kyläläinen).
