# Blender handoff — 3D Kalevala

Kanoninen Blender-mallien ja asset-putkien nykytila. Työtavat ovat `docs/BLENDER_WORKFLOW.md`:ssä. Pidä tämä alle noin
250 rivin / 20 kt:n. Pelikoodin ja integraation tila on
`docs/AGENT_HANDOFF.md`:ssä.

## Nykytila

Päivitetty: 2026-12-09 (Claude, kotikone; pohja main acb236b)
Päivitetty: 2026-12-09 (Claude, kotikone; pohja main 35a6275)

- **Tietäjän koti** (`assets/sagehome.glb`, 0,9 Mt; `sagehome.py`, taustalla alle minuutti; pelissä v09.06:sta): `koju`
  (3 700 kolmiota, seinät 2,5 × 2,3 m, harja 2,5 m, ovi −Y), `poyta_matala` (levy 0,62 m), `penkki_matala` (istuinpinta
  0,38 m, runolaulajan leikkeille) ja `karajakivi_a`–`c` (728, laki 0,42–0,48 m). Oma vaaleampi puu ja kaarna, koska
  talousesineiden `M_HH_Bark` mustuu metsän varjossa. Karttakuvake: `tools/sagehome-icon.py`.
- **Pensaat** (`assets/bushes.glb`, 0,56 Mt; `bushes.py`, taustalla alle minuutti; pelissä v09.05:stä, sijoittelu
  AGENT_HANDOFF). Lehtipensaat `pensas_a`/`_b` (900 / 610 kolmiota, 2,0 / 1,5 m) ja katajikot `kataja_a`/`_b`
  (1 320 / 820, 2,35 / 1,45 m) sekä `_lod1` (24 kolmiota) kullekin. Kaukoversio oli pelissä 2–4 kertaa liian vaalea, ja
  peli tummentaa sen. Jyrkässä rinteessä pensaan alareunasta näkyy varsia alarinteen puolella.

- **Runolaulaja eli toinen tietäjä** (`assets/runolaulaja.glb`, 2,4 Mt; `char_runolaulaja.py` + `runo_kirjonta.py`, taustalla
  `characters.blend`in kopiolla alle minuutti; oma lähde `assets-src/runolaulaja.blend`, ei Gitissä). Pelissä v09.06:sta (`folkSeat.ts`).
  `char_runolaulaja` 32 000 kolmiota, 1,55 m, samat 23 luuta, oma lepoasento. `kantele` (864 kolmiota) on oma solmunsa:
  `mount_kantele`n (lantioluu) lapseksi nollaan = sylissä. Leikkeet 4 s silmukkana: `istuu` (kädet reisillä; **ei kanteletta
  sylissä**, kädet menisivät läpi), `soitto` ja `kuuntelee` (kädet lepäävät kielillä, katse edessä; puheen ajaksi).
  Helman istuva muoto on muotoavain `istuu` (kangassimulaatio); leikkeet asettavat sen, mutta jos luut asetetaan koodilla,
  `morphTargetInfluences[0] = 1` kaikille hahmon osille. Istuinpinta 0,38 m (`istuinhirsi`), keskilinja origossa.
  Tarkistettu: GLB uudelleen Blenderissä ja three.js:ssä (leikkeet, materiaalit), sormenpäät enintään 7 mm kielistä.
  Riskit: silmät eivät käänny kanteleeseen, suu ei liiku laulaessa, jäykkä helma nousee edestä pitkässä askeleessa, vyö jää istuessa edestä kankaan alle, kymmenen
  materiaalia = kymmenen piirtokutsua. Kanteleen kätisyys (ponsi soittajan oikealla) on oletus, ei lähteestä.
- **Nurin olevat pinnat vanhoissa malleissa** (mitattu GLB:istä, ei katsottu pelissä eikä korjattu; syy ja mittaus
  `BLENDER_WORKFLOW.md`, "Tarkistus"): kaikki kypärät (`helmet_*`) ja kilpien metalliosat, tietäjän viitta ja kotelo,
  jousineidon huotra sekä osa emännän vaatteista ja koristenauhoista. Kypärän metalli on lisäksi yksipuolinen.

- **Nuori urho** (`char_urho`, `char_build.py`: `build_urho`): `tuck_waist` jatkaa paidan vyön alle ja `skirt(follow=0.85)`
  saa helman seuraamaan reisiä. Sankarilla ja Pohjan soturilla on yhä vanha helma ja vyön reuna; samat funktiot käyvät.
  Yhden hahmon voi vaihtaa taustalla `characters.blend`in kopiossa: `CM` olemassa olevista materiaaleista, `build_urho(Ctx())`,
  `export_characters(out)`; muut GLB:n osat pysyivät täsmälleen samoina. Syvässä pistossa reisi näkyy vielä osittain.

- **Markkinapaikka** (pelissä v08.16:sta, kohtaus `market`; integraatio AGENT_HANDOFF; toteutusohje, solmut, kiinnityspisteet, törmäykset ja hahmojen tiedot:
  `docs/MARKET_INTEGRATION.md`). Viisi uutta skriptiä, kaikki taustalla; rakennelmat tyhjässä tiedostossa, hahmot
  characters.blendin kopiolla. `KALEVALA_TEXDIR` ohjaa välitekstuurit omaan kansioon, jolloin ajot voi tehdä
  rinnakkain (ilman muuttujaa `assets-src/textures`).
  - Tiedostot: `market_boat.glb` (laiva, masto pysty/laskettu, lasti, telat, airo), `market.glb` (katokset, pöytä,
    turkisteline, aseteline tyhjin `mount_*`-pistein), `market_goods.glb` (kimpiastiat, korit, maavaate, kuivakalat),
    `marketfolk.glb` ja `marketfolk_f.glb` (kauppias, sepän väen ja emännän markkina-asut, arkinen nainen).
  - Pelissä ei tarvittu mallimuutoksia. Toinen viltti on koodilla (maavaatteen villakangas); lisää vilttejä
    varten tyhjä `viltti`-malli olisi hyödyllisin seuraava asset.
- **Pohjan soturit ja kirveet** (`pohja_tanakka.glb`, `pohja_hoikka.glb`, `kirveet.glb`; `char_pohja.py`):
  toteutusohje ja mittaukset `docs/POHJA_WARRIORS.md`. Pelissä v08.07:stä (taistelijoina; integraatio
  AGENT_HANDOFF). Osat, kypärät ja keihään otekanavat toimivat sellaisinaan; kirves kierretään pelissä
  ylälyönnissä, joten mallia ei tarvinnut kääntää. Riski: ääri-kävelyssä reisi puskee helman läpi (ei nähty).
- **Sepän pihapiiri B1–B5** (`smithy.glb`, `smithfolk.glb`, `smithfolk_child.glb`; `smithy.py`, `char_smith.py`,
  `char_smith_child.py`): pelissä v08.06:sta; sijoitus ja pisteet `docs/SMITHY_INTEGRATION.md`. Riskit: kaukalo
  näyttää hieman laatikolta, vesi on läpinäkymätön tumma pinta.

- **Metsän LOD- ja reuna-assetit** (`assets/forest_lod.glb`, 1,6 Mt; `forest_lod.py`, taustalla noin 2 min, lukee
  valmiin `forest.glb`:n): `<puu>_lod1` (päärunko + kolme valaisematonta kuvakorttia, atlas 2048², glTF MASK),
  `metsaseina` ja `juurakko`. Mitat skriptin alussa. Pelissä v06:sta; valaisematon atlas korjataan `world.ts`:n
  `LOD_TINT`illä (`M_BarkLOD` × 0,62).
- **Järvenrannan kohtaus** (`assets/lakeside.glb`, 0,9 Mt / 9 300 kolmiota; `lakeside.py`, taustalla, lukee
  `homestead.py`:n ja `household.py`:n): `mokki`
  (ovi −Y), `keittopaikka` (tyhjät `mount_tuli`, `mount_pata`), `istuinhirsi`, `laituri`, `vene`, `mela`,
  `ruoko_a/b`, `kaisla`. Mitat ja törmäykset skriptin alussa. Vesi, rantaviiva ja liekki ovat pelikoodin
  asia. Pelissä paikassa `lakeside`; koiralta puuttuu kävelyleike.
- **Sankarin rauhan varustus** (`characters.glb`, `char_build.py`): huotra 0,80 m, painotettu vain lantioon
  (`SHEATH_*`). Tyhjät `mount_huotra` (`hips`-luun lapsi) ja `mount_kilpi_selka` (`chest`): ase tai kilpi pisteen
  lapseksi nollasijaintiin ja -kiertoon. `char_hero_hihna` (72 kolmiota) on kilven kantohihna; `char_`-alkuisena
  `Fighter.build` poistaa sen, rauhassa se jätetään näkyviin. Kypärä on oma kappaleensa.
- **Otekanavat** (lepoasento, Blenderin koordinaatit; peliin x, z, -y): tietäjän koverrettu nyrkki käy `GRIP_P`/`GRIP_D`lla
  (`char_build.py`, pelissä `GRIP_CHANNEL`). Jousineidon nyrkkiä ei ole koverrettu (`carve=False`); vasen kanava on arvio:
  piste (0,385; -0,058; 0,769), suunta (-0,283; -0,795; -0,537), oikea peilikuva x:n suhteen. Kahva uppoaa nyrkkiin.
- **Sormiluut** (`char_rig.py`: `finger_setup`, `add_fingers`, `FINGER_*`): `finger1..3_L/R` kummallakin luurangolla
  (`RIG`, `RIG_F`), vanhempana `hand_*`. Lepoasento on edelleen nyrkki (verkko ei muuttunut); luun paikallinen Z on
  koukistusakseli ja sormet aukeavat kiertämällä luita +1,25/+1,5/+0,9 rad. Sormiverteksit jaetaan `hand_*`n painosta
  koukistuksen nivelkohdilla (`finger_ks`), peukalo jää `hand_*`lle. Neljä sormea liikkuu yhtenä levynä.
- **Naissankarin varusteet** (`char_folk.py`: `build_hero_f_gear`): `char_jousineito_huotra` (416 kolmiota, painotettu
  lantioon, `SHEATH_TOP_F` (0,19; −0,03; 1,03), sama suunta ja pituus kuin miehellä), `char_jousineito_hihna` (72,
  `strap_parts(off=0,07)`) ja tyhjät `mount_huotra_f` (lantioluu) ja `mount_kilpi_selka_f` (rintaluu) `villagers_f.glb`:ssä;
  NPC-koodi poistaa ne. Huotra menee kävellessä reiden läpi kuten miehen; kilpi selässä menee viinen päälle.
- **Hävitetty ranta** (`assets/lakeruin.glb`, 1,9 Mt; `lakeruin.py`, taustalla, lukee ensin `lakeside.py`:n):
  `mokki_palanut` (5 500 kolmiota; sama pohja kuin `mokki`, hiiltyneet seinät eri korkeuksille, sortuneet parrut),
  `keittopaikka_sammunut` (3 100; sortunut kolmijalka, kaatunut pata suu +X), `haasia_kaatunut` (900),
  `verilammikko` (1 300) ja `verilammikko_pieni`. Veren väri tulee verteksiväreistä (`M_Blood` valkoinen, kiiltävä);
  peli nostaa sen syvyydessä.
- **Kalmisto** (`assets/cairnfield.glb`, 5,0 Mt; `cairnfield.py`, taustalla, lukee ensin `homestead.py`:n ja
  `household.py`:n; `trees.py` omaan nimiavaruuteensa; esikatselu `KALEVALA_PREVIEW`): `kuppikivi` (26 000 kolmiota;
  lakipinta 2,2 x 1,75 m, 11 kuppia ja ura korkeuskentässä, helma 0,3 m maan alla), `roykkio_a`–`d` (sammalkumpu
  `M_CairnMoss` ja 40–60 kiveä, 8 600–14 600 kolmiota/malli) ja `karsikko` (2 600; 14 m mänty, oksat tyngiksi 11 m:iin).
  Mitat ja törmäysehdotukset skriptin alun kommentissa. Kupit ovat pieniä (`cup_depth`, `CUPS`); röykkiöiden kivet
  matalapolygonisia, samaa mallia käytetään kahdesti eri kierrolla.
- **Modulaariset sankariosat** (`char_build.py`: `build_hero_modular`, `legs_trousers_wraps`, `legs_shoes`,
  `legs_greaves`, `foot_skin_parts`, `belt_flange`; naiselle `char_folk.py`: `build_jousineito_modular`,
  `_jousineito_core`): nykyisten täysien `char_hero`n ja `char_jousineito`n **rinnalle** (ne ovat verteksi
  verteksiltä ennallaan) samalla luurangolla (23 luuta, yksi skin). Solmut `char_hero_base` / `_mail` / `_greaves` /
  `_shoes` (`characters.glb`) ja `char_jousineito_*` samoin (`villagers_f.glb`); `Fighter.build` valitsee osat
  kampanjavarusteiden mukaan. Kolmiot: base noin 28 000, mail 2 800–3 200, greaves 260, shoes 4 700; base kopioi
  kokonaisen hahmon, joten `characters.glb` on 7,1 Mt ja `villagers_f.glb` 5,0 Mt. Base = asu ilman rengaspaitaa ja
  kenkiä (paljas jalkaterä `foot_skin_parts`, vyön `flange` estää leijumisen); naisen rengashelma on jokaisella
  säteellä ≥ 1,2 cm tunikan helman ulkopuolella. Tarkistus `char_modular_check.py` (`check_set("hero"|"fem")`, viisi
  asentoa). Ääriasennossa (jalka eteen yli 0,35 rad) tunika pistää rengashelman läpi kuten legacyssa; naisen
  säärisuojat jäävät housujen alle polvessa.
- **Taivaanrautamiekka** (`sword_sky_iron`, `characters.glb`, 600 kolmiota): sama origo, suunta, terä 0,74 m ja kahva
  kuin `sword`illa; pelissä `look.skyIron`. Ei hohtoa.
- **Pihapiiri** (`homestead.py` → `build_homestead()`): `talo`, `kuoppatalo`, `aitta`, `katos`, `aita`, `portinpieli`,
  `pino`, `polkky`, `haasia`, `ruukku`. Kuoppatalon kulkukuilun mitat samat skriptissä ja `src/world.ts`:ssä. Ei
  hirsisalvosta eikä savupiippua (myöhempiä). **Rauhallisen pihan** `yard.glb` (`yard.py`, lukee `homestead.py`:n):
  `sikolatti` (940 kolmiota, aitaus 2,9 × 2,4 m) ja `kanakoppi` (718, orsi 0,6 m); etusivu -Y, origo pohjan keskellä.
- **Talousesineet** (`assets/household.glb`, 1,42 Mt / 20 100 kolmiota; `assets-src/blender/household.py`):
  `pukkipoyta`, `penkki`, `vuode`, `tuohikontti`, `pata`, `rieska`, `nauriit`, `kuivakalat`, `lyhde`
  (myös emännän käteen), `kulho`, `kuppi`, `kauha`, `lautanen`, `kori` ja `poyta_kattaus` (sama origo kuin
  pöydällä; levyn pinta 0,76 m). `HH` muuntaa sRGB-värit lineaarisiksi. **`vuode`** (2026-11-22, 974 kolmiota,
  2,12 × 0,94 m): kuorelliset sivuhirret haarajaloilla, halkolaudat, olkipatja, tumma talja (olkitekstuuri
  sävytettynä karvaksi) ja olkipielus päädyssä +X; makaavan hahmon pinta `BED_TOP` 0,50 m.
- **Tietäjä** (`villagers.glb`, `char_folk.py` → `run_folk()`): `char_tietaja` (29 700 kolmiota, sama `RIG`) ja `sauva`
  (ote origossa, linnunpää -Y, nokka +Z). Viitta ja kotelo painotettu vartaloon; vasen käsi viitan alla.
- **Louhi** (`assets/louhi.glb`, 1,7 Mt; `char_louhi.py` → `run_louhi()`, lukee ensin `char_folk.py`:n; ajetaan
  avoimessa `characters.blend`issa, kokoelma LOUHI): `char_louhi` (27 500 kolmiota, sama `RIG`, naisvartalo ja
  lepoasento kuin emännällä): musta mekko, sininen esiliina, kultaiset solet ja ketjut, helmikaulakoru, puukko,
  peuran kallo sarvineen päässä (osa hahmoa, ei irrotettava), ei viittaa, paljaat jalat. Pelissä seisoo emännän käsiasennolla; kävelyä ei kokeiltu.
- **Naishahmot** (`assets/villagers_f.glb`, noin 3,2 Mt):
  `char_jousineito` (noin 27 900 kolmiota), `jousi` (ote origossa, lavat
  Z-suunnassa, jänne +Y) ja `char_emanta` (noin 26 600 kolmiota).
  Naisvartalo (skaalattu miehen pituiseksi ×1,026, muotoilu
  `shape_body_f`) käyttää omaa Blender-luurankoa `RIG_F`, joka viedään
  tiedostoon nimellä `RIG`; samat 17 luun nimet kuin miehillä, mutta
  lepoasento eri. Siksi naiset ovat omassa tiedostossaan.
  Emännän pitkä helma seuraa reisiä ja sääriä, mutta kävelyä ei ole
  kokeiltu. Jousineidon olkaviitta ei kestä käsien nostoa jousen
  jännitysasentoon ilman läpimenoa.
- **Eläimet** (`assets/animals/`, 3,1 Mt; `animals.py`, taustalla; lähteet Sketchfab CC-BY 4.0 kansiossa
  `assets-src/_downloads/animals/<nimi>/`): `koira.glb` (8 000 kolmiota, 191 luuta, 0,56 m; `seisoo`, `istuu`, `tassu`),
  `kana.glb` (5 000, 0,37 m; `olo`), `possu.glb` (7 000, 0,50 m; `kavely` paikallaan) ja `kukko_kana.glb` (liikkumattomat
  `kukko` ja `kana_b`). Juurisolmu on eläimen nimi, origo jalkojen välissä, nokka -Y, koko metreinä. Omissa tiedostoissa
  (luiden nimet menevät päällekkäin), materiaali `M_AN_*`. `key_static_channels` kirjoittaa leikkeisiin luiden
  avaimettomat kanavat (muuten viikset ja varpaat siirtyvät viennissä). Uusi eläin = rivi `ANIMALS`-taulukkoon.
- **Villisika** (`assets/animals/villisika.glb`, 0,53 Mt; `boar.py`, taustalla; itse mallinnettu): karju 3 430
  kolmiota, verteksivärit, 1,52 m, origo maassa, kärsä −Y. Juurisolmu `villisika` (28 luuta). Leikkeet 30 fps:
  `idle`, `walk`, `run`, `attack` (osuma 0,30–0,45 s), `hit`, `death`. Pelissä v08.04:stä (`engine/boars.ts`).
- **Metsäjänis** (`assets/animals/janis.glb`, 0,71 Mt; `hare.py`, taustalla 1–2 min; pelissä v08.19:stä, `engine/hunt.ts`):
  3 320 kolmiota, 0,56 m, juurisolmu `janis` (29 luuta), origo maassa, kuono −Y. Leikkeet 30 fps: `idle`, `graze`, `alert` →
  `alert_loop`, `hop` (liukumaton 1,6 m/s), `run` (6,67 m/s), `hit` (ei käytössä) ja `death` (pidä viimeinen ruutu).
  Riskit: kuolemassa jalat jäykät; laukkaa ei ole katsottu lähikuvassa.
- **Hirvet** (`assets/animals/hirvi_uros.glb` 0,99 Mt / 6 080 kolmiota, `hirvi_naaras.glb` 0,89 Mt / 4 950; `moose.py`,
  taustalla 1–3 min, `KALEVALA_SEX=uros|naaras`; `engine/moose.ts`). 29 luuta, säkä 1,85 / 1,69 m, kuono–peppu 2,64 / 2,43 m,
  origo maassa, kuono −Y. Leikkeet 30 fps: `idle`, `graze`, `alert` → `alert_loop`, `walk` (1,45 / 1,33 m/s), `trot`
  (5,5 / 5,06 m/s), `hit`, `death`. Takaosa (12-09): reisilihakset ovat rungon lohkoja (`HAM_D`), jotka on painotettu
  reiteen ja osin sääreen. Turkki on harmaanruskea, ja pelivalossa uroksen kylki on noin 66/255 auringossa ja 28/255
  varjossa (ennen 19 ja 4). Riskit: peppu ulkonee 0,08 × säkäkorkeuden kintereen taakse, pakaran ja säären välissä on
  2–3 cm:n reunus, ja turkin raidat säteilevät hännästä (ympärysmitan mukainen UV hylättiin). Säkäkyttyrä
  puuttuu, pää on putkimainen, kuollut ruho jäykkä.
- **Hirvet** (`assets/animals/hirvi_uros.glb` 0,93 Mt / 5 600 kolmiota, `hirvi_naaras.glb` 0,83 Mt / 4 470; `moose.py`,
  taustalla noin 3 min, `KALEVALA_SEX=uros|naaras` ajaa vain toisen; pelissä v08.20:stä, `engine/moose.ts`). Samat 29 luuta ja
  leikkeet; säkä 1,85 / 1,69 m, origo maassa, kuono −Y. Leikkeet 30 fps: `idle`, `graze` (turpa noin 0,85 m), `alert` →
  `alert_loop`, `walk` (uros 1,45 m/s, naaras 1,33), `trot` (5,5 / 5,06 m/s), `hit`, `death` (pidä viimeinen ruutu). Riskit:
  jalkaputkien liitos runkoon näkyy reunana, kupu ja kuollut ruho ovat jäykkiä, korvat liikkuvat lähellä lapion alapintaa.
- **Taustalinnut** (`assets/animals/linnut.glb`, 0,2 Mt; `birds.py`, taustalla alle minuutti; itse mallinnettu, värit
  Wikimedia Commonsin luontokuvista; **ei vielä pelissä**, korvaamaan `src/engine/birds.ts`:n koodilinnut).
  Juurisolmut `peippo` (koiras), `rastas` (laulurastas) ja `korppi`, kullakin `<laji>_runko` / `_siivet` / `_paa` =
  varjostimen `aPart` 0 / 1 / 2. Samassa yksikkökehyksessä kuin koodilinnut (Y ylös, nokka +Z, jalat y = 0, pituus
  1,04; siiven sarana x ±0,12, y 0,28; niska y 0,30, z 0,20), siivet levällään vaakatasossa. Kolmioita 1 260 / 2 040
  / 1 310 (rastaan rintapilkut ovat pieniä pyramideja). Yksi materiaali `M_Lintu`, verteksivärit (COLOR_0, RGBA
  Uint16 normalisoitu). Siipiverkon muotoavain `fold` = siivet oikeasti suppuun kyljillä; nykyinen varjostimen
  supistus jättää kärjet sivulle, joten integraatiossa `mix(position, fold, aAnim.y)` ennen siiven kiertoa (morph
  pois ennen `mergeGeometries`ia, joka vaatii samat attribuutit). Rastas 11° ja peippo 7° pystympänä. Tarkistettu:
  Blender-kuvat istuen ja lentäen, pintojen suunta, GLB three.js:n GLTFLoaderilla; ei pelissä eikä liikkeessä.
- **Tarkistuksen taso:** Blenderin kuvat; kyläläiset, eläimet, esineet ja rakennelmat myös pelin
  kuvakaappauksista, ei liikkeessä. Eläinten GLB:t on tuotu takaisin Blenderiin ja jokainen leike kuvattu.
- **Blender-putket** (`assets-src/blender/`): metsä `build_all.py`,
  taistelijat `char_all.py` → `run_chars()`, kyläläiset `char_folk.py` →
  `run_folk()`, suo `bog.py` → `build_bog()`, pihapiiri `homestead.py` ja
  esineet `household.py`, rauhallisen pihan rakennelmat `yard.py`,
  eläimet `animals.py`, villisika `boar.py`, taustalinnut `birds.py` ja sepän paja `smithy.py` (sepän talo `homestead.py`).
  Ajotavat, hahmon työvaiheet, vienti ja tarkistus: `docs/BLENDER_WORKFLOW.md`.

## Tunnetut rajoitteet ja riskit

- Hahmojen kasvot ovat ilman tekstuuria, hiukset sileitä ja peukalo ei
  kierry kahvan ympärille. Helmat voivat venyä haara-asennossa.
  Rengaspanssari on varjossa lähes musta. Kypärän kupu on sileä ja
  tekstuuri sama metallilevy kuin muissa osissa.
- Tietäjän vasen käsi tulee levällään olevassa lepoasennossa viitan läpi;
  suunniteltu lepoasento pitää käden viitan alla.
- Emännän pitkä helma kävelyssä (v08.14, koodikävely): pullistuu askeleessa hieman eteen, ei repeämää
  lähikuvassa. Jousineidon viittaa ei ole vielä kävelytetty. `char_emanta`n hihansuut ja vyö
  saavat painot lähimmistä vartaloverteksistä (myös reisi ja kyynärvarsi), joten kädet alas laskettuina
  hihansuut venyvät renkaiksi (`char_market_f.py` korjaa omissaan; vanhaa ei korjattu).
- Markkinahahmot: lepoasennossa alas lasketut kädet menevät helman/vyön läpi (−14…−27 mm, sama kuin vanhoilla),
  hartiavaate ja sepän viitta seuraavat vain rintaa (kädet läpi laulu- ja iskuasennoissa), kauppiaan
  ääri-kävelyssä helmapusku −31 mm.
- Eläinten tyyli ei ole yhtenäinen: kukko ja kanat ovat käsinmaalattuja,
  koira sileä ja ihmishahmoja lelumaisempi. Possu on porsaan mittasuhteissa.
  Koiran 191 luuta on yhdelle koiralle hyväksyttävä, ei laumalle.
- Villisian jalat ovat yhä hieman hoikat, kuolema on jäykkä käsin avaimitettu kaatuminen ja vatsan
  karvatupsut ovat lähellä sahalaitaisia. GLB on 0,5 Mt, koska jokainen luu on leivottu joka ruutuun.
- Talousesineiden tulikivet ja tuhka ovat tasaisen harmaita ilman tekstuuria.
- Miehen huotra on litteä laatikko ja seuraa vain lantiota, joten se menee
  kävellessä reiden ja helman läpi. Selässä kilven kädensija painuu hieman
  panssariin ja sankarin pitkät hiukset menevät kilven läpi. Kantohihna
  kulkee selässä kilven alla, ei kiinnity kilpeen.
- Blender-skriptien polut on kovakoodattu (`C:\Data\3D Kalevala`), paitsi `forest_lod.py`.
- Kaukopuiden kortit ovat valaisemattomia albedokuvia ilman itsevarjostusta; jos LOD-raja näkyy, tummenna
  `bake_material`issa. Kortin suuntaisesti katsottuna puu näyttää hieman leveämmältä.
- `forest_lod.glb` sisältää omat kopiot `M_Log`- ja dirt-tekstuureista (noin 0,8 Mt), koska tiedostot
  eivät jaa materiaaleja.

## Koodin väliaikaiset korvikkeet (odottavat malleja)

- **Metsästys (v06.04, `src/hunt/models.ts`)**: jousi (1,44 m, kahva origossa, lavat ±z, jänne −y käden
  kehyksessä; jänne on koodin Line, joka seuraa oikeaa kättä) ja nuoli (0,78 m, perä origossa, kärki +z).
  Blender-versiot samoilla mitoilla, origoilla ja suunnilla. Miessankarilla ei ole nuoliviiniä.

- **Loukkaantunut jousineito**: `lying`-asento (kuin kuollut tietäjä), ei jousta. Tarvitaan istuva/kyljellään-asento.


## Seuraava Blender-tehtävä

**Rautakautinen jousi ja nuoli** korvaamaan `src/hunt/models.ts`:n korvikkeet samoilla mitoilla (ks. yllä).
Jäniksen jatko (talviturkki tekstuurinvaihtona, hiotut kuolema- ja kyyhötysasennot) vasta pelissä nähdyn
palautteen jälkeen.

Muut: miehen nuoliviini; kaukopuiden
valaistu atlas, jos vaihtoraja näkyy; legacy-hahmojen poisto käsisavutestin jälkeen (noin 1,7 Mt kummassakin);
sormet, koiran kävely, loukkaantuneen jousineidon asento ja sepän pihdit (vasen käsi).

## Ei vielä aloiteta

- Isännän malli.
- Kuvakortti-impostorit (useita kulmia) tai uudet LOD-tasot ennen kuin omistaja on mitannut FPS:n peliläppärillä.
- Dialogianimaatiot ennen omistajan palautetta rauhallisesta pihasta.
