# Blender handoff — 3D Kalevala

Kanoninen Blender-mallien ja asset-putkien nykytila. Työtavat ovat `docs/BLENDER_WORKFLOW.md`:ssä. Pidä tämä alle noin
250 rivin / 20 kt:n. Pelikoodin ja integraation tila on
`docs/AGENT_HANDOFF.md`:ssä.

## Nykytila

Päivitetty 2026-12-19 (Claude, pohja `origin/main` `3192aa9`, branch `claude/rotko-scene`: tarkista merge-tila).

- **Rotkolaakso** (`rotko.glb`, 4,3 Mt; `rotko.py`, taustalla noin 2 min; pelissä v10.01.00:sta, sijoittelu
  `src/rotkoLayout.ts`, linjaus `docs/ROTKO_INTEGRATION.md`). `rotko_seina_a|b|c` (pilarikallio 18 m, laattakallio 15 m, matala 11 m;
  16 m + päät 1,5 m, 4 500–5 800 kolmiota), `rotko_lippa` (Pirunkirkon kaltainen kalteva lippa, suoja 5 m syvä,
  räystäs 6,5 m, 8 200), `lohkare_a–d` (1 020), `louhikko_a` (97 kiveä, 9 300) ja `aarniokuusi_a/b` (27 / 22 m,
  4 500–5 500; trees.py:n kuusiputki, oksat lähes maahan). Kasvot −Y, avoimet levyt ilman takapintaa; normaalit
  mitattu GLB:stä (kasvot −Y, harjat ylös, lipan katto alas). Lipan kolo on tummennettu verteksiväreillä.
  Pelissä katsottu: seinät, lippa ja suun jyrkänne istuvat; kallio on pelin valossa tumma (peli vaalentaa `M_RotkoKallio`
  1,35×). Riskit: kallion tekstuuri toistuu 2,2 m:n välein, lipan laatta on hieman pullea, moduulien päät näkyvät
  ylhäältä erillisinä, GLB:ssä oma kopio oksakorttiatlaksesta.
- **Karhu** (`animals/karhu.glb`, 2,0 Mt; `karhu.py` ladatusta Sketchfab-mallista, CC-BY, lähde `assets-src/_downloads`,
  ei Gitissä). Ylin solmu skaalattu 0,75 (pituus 1,9 m), 24 leikettä lyhyillä nimillä (`idle`, `walk`, `trot`, `sprint`,
  `charge`, `angryIn`, `angry`, `swipe`, `swipeLow`, `rearUp`, `rear`, `hit`, `death`, `lie`, `wake` ...). Juuriluun
  (`RigRoot_01`) siirtymä poistettu liikkumisleikkeistä; nopeudet 0,75-mittakaavassa: walk 0,79, trot 3,7, run 6,1,
  sprint 10,6 m/s. Osumahetket: `swipe` 1,08 s, `swipeLow` 0,79 s, `charge` 1,71 s. Karheus 0,88. Turkki näyttää
  pelin auringossa vaalealta; peli tummentaa sen (0,72). Olkapäitä ei ole katsottu lähikuvassa.

- **Matkamiehen tikari** (`tikari.glb`, 19 kt; `tikari.py` tyhjästä; pelissä v09.36.00:sta). Puukko 0,377 m, 506 kolmiota,
  `K_Rauta` (metallic 1), `K_Puu`, `K_Nahka`. Solmu `tikari` kirveiden kehyksessä: ote origossa, terä −Y (glTF +Z), särmä +X.

- **Sankarin nahkakengät** (`shoes.glb`, 702 kt; `shoes.py`, taustalla noin minuutti; pelissä v09.30.00:sta). Solmut
  `kengat_hero` / `kengat_f` luurangoissa `RIG_characters` / `RIG_f` (samat luut ja lepoasento kuin hahmotiedostoissa);
  peli liittää ne `attachPart`illa ja jättää vanhan `char_<hahmo>_shoes`in pois. 5 550 kolmiota/pari, `K_Nahka`.
  Painot lähimmästä vartalopinnasta. Miehellä nilkan koukistuksessa kääre nousee varren yli ≤ 14 mm; naista ei ole
  nähty liikkeessä.

- **Louhen rumpu ja leikkeet** (v09.27): `louhi_drum.py`, `louhi_clips.py` (`characters.blend`in kopiolla, helmaluut) →
  `louhi.glb`; `rumpu`-osuma 0,52 s. Kantaiskussa kenkä näkyy helman alta.

- **Taisteluhansikkaat** (`gloves.glb`, 702 kt; `gloves.py`, taustalla alle minuutti). Solmut `hanskat_hero|pohja|f|tanakka|hoikka`
  (noin 3 200 kolmiota/vartalo) luurangoissa `RIG_*` samoilla luiden nimillä; suojan alku ja loppu vartaloittain `FILES`issa.
  `G_Nahka` = `brown_leather`, pelissä musta (`GLOVE_TINT.black`). Skripti keskeyttää, jos sormiluilla on painoa tai läppä
  tulee alle 1 mm:n päähän otekanavasta. Riski: taivutuksessa läpän reuna painuu ihoon.

- **Iso tuohikontti** (`large_pack.glb`, `large_pack.py`, taustalla): staattinen `iso_tuohikontti` kulkukauppiaan kontista,
  XYZ 0,453 × 0,657 × 0,389 m, pohja y=0, läppä +Z. Sovitukset on mitoitettu nykyiselle lähteelle.
- **Rantapolku** (`shore.glb`, `shore.py`, v09.24). `rantamanty_a/b` ja `rantakoivu_a` kallistuvat
  veden puolelle (−Y), juuret olettavat törmän reunan 0,4 m eteen. `rantatorma_a/b` (3,0 / 2,5 m)
  ovat avoimia levyjä z=0…−1,8 m, limitys 0,25–0,4 m. Katsottu vain kaukaa.
- **Nuotiot** (`fires.glb`, `fires.py`): `nuotio_keko|ristikko|tahti`, `keittotuli` (pata, suu 0,48 m); liekki on koodia.

- **Kyläläisten yhteiset leikkeet** (`folk_clips_m.glb`, `folk_clips_f.glb`). Peli ei vielä käytä.
  `folk_clips.py` ajetaan `characters.blend`in kopiolla. Lepoasento sama kuin villagers-, smithfolk- ja
  marketfolk-tiedostoissa. 10 leikettä sukupuolta kohti, istuinkorkeus 0,44 m. `docs/FOLK_CLIPS_INTEGRATION.md`.
- **Koiran ja possun leikkeet** (`animal_clips.py`; pelissä v09.13:sta): koira `kavely` 0,72 m/s, `ravi` 1,78, `istuu`, `tassu`;
  possu `kavely`, `seisoo`, `tonkii`. Ei laukkaa, kääntymistä, haistelua eikä possun makuuta.

- **Matkaväki** (`kulkukauppias.glb`, `matkamies.glb`, `matkanainen.glb`, `matkavaki.json`; `char_travel.py` + `travel_*.py`,
  `characters.blend`in kopiolla). Kaikki tiedot: `docs/TRAVELLERS_INTEGRATION.md`. Uusi hahmo = rivi `PEOPLE`-tauluun ja
  oma `build_<nimi>`; uusi asu = rivi `OUTFITS`iin (`travel_export.py`).

- **Tietäjän koti** (`assets/sagehome.glb`, 0,9 Mt; `sagehome.py`, taustalla alle minuutti; pelissä v09.06:sta): `koju`
  (3 700 kolmiota, seinät 2,5 × 2,3 m, harja 2,5 m, ovi −Y), `poyta_matala` (levy 0,62 m), `penkki_matala` (istuinpinta
  0,38 m, runolaulajan leikkeille) ja `karajakivi_a`–`c` (728, laki 0,42–0,48 m). Karttakuvake: `tools/sagehome-icon.py`.
- **Pensaat** (`bushes.glb`, `bushes.py`): jyrkässä rinteessä alareunasta näkyy varsia alarinteen puolella.

- **Runolaulaja eli toinen tietäjä** (`assets/runolaulaja.glb`, 2,4 Mt; `char_runolaulaja.py` + `runo_kirjonta.py`, taustalla
  `characters.blend`in kopiolla alle minuutti; oma lähde `assets-src/runolaulaja.blend`, ei Gitissä). Pelissä v09.06:sta (`folkSeat.ts`).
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

- **Nuori urho** (`char_urho`, `char_build.py`: `build_urho`): `tuck_waist` jatkaa paidan vyön alle ja `skirt(follow=0.85)`
  saa helman seuraamaan reisiä. Sankarilla ja Pohjan soturilla on yhä vanha helma ja vyön reuna; samat funktiot käyvät.
  Yhden hahmon voi vaihtaa taustalla `characters.blend`in kopiossa: `CM` olemassa olevista materiaaleista, `build_urho(Ctx())`,
  `export_characters(out)`; muut GLB:n osat pysyivät täsmälleen samoina. Syvässä pistossa reisi näkyy vielä osittain.

- **Markkinapaikka** (pelissä v08.16:sta): `market_boat.glb`, `market.glb`, `market_goods.glb`, `marketfolk.glb` ja
  `marketfolk_f.glb`; skriptit, solmut ja mitat `docs/MARKET_INTEGRATION.md`. Toinen viltti on koodilla (tyhjä `viltti`-malli puuttuu).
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
- **Järvenranta** (`lakeside.glb`, `lakeside.py`, lukee `homestead.py` ja `household.py`).
  `keittopaikka` sisältää tyhjät `mount_tuli` ja `mount_pata`. Mitat ja törmäykset skriptissä.
- **Sankarin rauhan varustus** (`characters.glb`, `char_build.py`): huotra 0,80 m, painotettu vain lantioon
  (`SHEATH_*`). Tyhjät `mount_huotra` (`hips`-luun lapsi) ja `mount_kilpi_selka` (`chest`): ase tai kilpi pisteen
  lapseksi nollasijaintiin ja -kiertoon. `char_hero_hihna` (72 kolmiota) on kilven kantohihna; `char_`-alkuisena
  `Fighter.build` poistaa sen, rauhassa se jätetään näkyviin. Kypärä on oma kappaleensa.
- **Otekanavat** (lepoasento, Blenderin koordinaatit; peliin x, z, -y): tietäjän koverrettu nyrkki käy `GRIP_P`/`GRIP_D`lla
  (`char_build.py`, pelissä `GRIP_CHANNEL`). Jousineidon nyrkkiä ei ole koverrettu (`carve=False`); vasen kanava on arvio:
  piste (0,385; -0,058; 0,769), suunta (-0,283; -0,795; -0,537), oikea peilikuva x:n suhteen. Kahva uppoaa nyrkkiin.
- **Sormiluut** (`char_rig.py`: `finger_setup`, `add_fingers`): `finger1..3_L/R` molemmilla luurangoilla, lepo nyrkki,
  luun paikallinen Z koukistaa (avautuu +1,25/+1,5/+0,9 rad). Neljä sormea liikkuu levynä, peukalo jää `hand_*`lle.
- **Naissankarin varusteet** (`char_folk.py`: `build_hero_f_gear`, vakiot `HERO_F_*`; 12-12): `char_jousineito_huotra`
  (lantioon, `SHEATH_TOP_F`), `_hihna` (`strap_parts(off=0,07)`), `_viini` (selkäviini omana solmunaan, 202 kolmiota;
  peli piilottaa sen kilven ollessa selässä, koodi AGENT_HANDOFF) sekä tyhjät `mount_huotra_f` (lantioluu) ja
  `mount_kilpi_selka_f` (rintaluu; (0; 0,205; 1,17), alareuna 0,16 rad taaksepäin). `char_jousineito_base`ssa ei ole
  viiniä ja olkaviitta on selässä enintään 4 cm vartalosta (`mantle_parts(back_clear)`); NPC-jousineito ennallaan.
  Kilven väli vartaloon, rengaspaitaan ja hihnaan ≥ 1,3 cm levossa ja kävelyn/juoksun ääriasennoissa (taustamittaus
  `characters.blend`in kopiolla; vain `build_hero_f_gear` + `build_jousineito_modular` + `export_folk`, muu GLB pysyi
  bitilleen samana). Kilpi on 7–11 cm irti vyötäröstä. Huotra menee kävellessä reiden läpi kuten miehen.
- **Hävitetty ranta** (`lakeruin.glb`, `lakeruin.py`, lukee `lakeside.py`).
  Verilammikoiden väri verteksiväreistä (`M_Blood` valkoinen, kiiltävä).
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
- **Pihapiiri** (`homestead.py` → `build_homestead()`). Kuoppatalon kulkukuilun mitat myös `src/world.ts`:ssä.
  `yard.glb` (`yard.py`): `sikolatti` 2,9 × 2,4 m ja `kanakoppi` (orsi 0,6 m), etusivu −Y, origo pohjan keskellä.
- **Taloesineet** (`household.glb`, `household.py`). Pöytä 2,12 × 0,94 m, pinta 0,76 m. Vuode `BED_TOP` 0,50 m.
- **Tietäjä** (`villagers.glb`, `char_folk.py` → `run_folk()`): `char_tietaja` (29 700 kolmiota, sama `RIG`) ja `sauva`
  (ote origossa, linnunpää -Y, nokka +Z). Viitta ja kotelo painotettu vartaloon; vasen käsi viitan alla.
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
- **Villisika** (`villisika.glb`, `boar.py`; pelissä v08.04:stä) ja **metsäjänis** (`janis.glb`, `hare.py`; v08.19:stä):
  origo maassa, kuono −Y, mitat ja leikkeet skriptin alussa. Jäniksen `hit` ei käytössä, `death`: pidä viimeinen ruutu.
  Riskit: jäniksen kuolemassa jalat jäykät, laukkaa ei katsottu lähikuvassa.
- **Hirvet** (`assets/animals/hirvi_uros.glb` 0,99 Mt / 6 080 kolmiota, `hirvi_naaras.glb` 0,89 Mt / 4 950; `moose.py`,
  taustalla 1–3 min, `KALEVALA_SEX=uros|naaras`). 29 luuta, säkä 1,85 / 1,69 m, kuono–peppu 2,64 / 2,43 m, origo maassa,
  kuono −Y. Leikkeet 30 fps: `idle`, `graze`, `alert` → `alert_loop`, `walk`, `trot`, `hit`, `death`. Reisilihakset ovat
  rungon lohkoja (`HAM_D`). Kuolinasennossa runko lepää maassa (`DEATH_SINK`, `fit_death_head`).
  Riskit: peppu ulkonee 0,08 × säkä kintereen taakse, pakaran ja säären välissä 2–3 cm:n reunus, turkin raidat
  säteilevät hännästä (ympärysmitan mukainen UV hylättiin), säkäkyttyrä puuttuu, pää putkimainen, kuollut ruho jäykkä.
- **Taustalinnut** (`linnut.glb`, `birds.py`): juuret `peippo`, `rastas`, `korppi`; osat `<laji>_runko`/`_siivet`/`_paa`.
  Y ylös, nokka +Z, jalat y = 0. Saranat ja mitat skriptissä; siipiverkon `fold` taittaa siivet suppuun.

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

**Rotkon pesä ja kätkö** omistajan rotkotestin jälkeen: havupesä ja luita lipan alle, kätkön kivilaatta ja pronssiesineet
näkyviksi (nyt kätkö on pelkkä tutkittava kohta lohkareen takana), puronuoman kivet, maapuu ja kallohonka. Jousi ja
nuoli (`src/hunt/models.ts`:n korvikkeet) odottavat.
Jäniksen jatko (talviturkki tekstuurinvaihtona, hiotut kuolema- ja kyyhötysasennot) vasta pelissä nähdyn
palautteen jälkeen.


## Ei vielä aloiteta

- Isännän malli.
- Kuvakortti-impostorit (useita kulmia) tai uudet LOD-tasot ennen kuin omistaja on mitannut FPS:n peliläppärillä.
- Uudet kyläläisleikkeet ennen kuin ensimmäiset on kokeiltu pelissä (markkinat ja puhuteltu kyläläinen).
