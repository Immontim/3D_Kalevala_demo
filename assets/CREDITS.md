# Assettien lähteet ja lisenssit

## Projektin omat osuudet

© 2026 Timo (Immontim). Projektin omien mallien, tekstuurien, animaatioiden
ja muiden assettien oikeudet pidätetään siltä osin kuin aineisto saa lain
mukaista suojaa. Yleistä uudelleenkäyttölupaa ei myönnetä; katso
[projektin oikeusteksti](../LICENSE.md). Toteutus on tekoälyavusteinen.

Merkintä koskee vain projektin omia suojattuja osuuksia. Ulkopuoliset
alkuperäisaineistot säilyvät omilla lisensseillään ja ehdoillaan myös
projektissa muokattuina tai omiin malleihin yhdistettyinä. Alla eritellään
lähteet ja projektissa tehdyt muutokset. Äänien palvelukohtaiset ehdot
on merkitty erikseen.

## Taustan valintakuvat

`backgrounds/sage.webp`, `warrior.webp` ja `hunter.webp` on tehty peliä varten OpenAI ImageGenillä
omistajan paperinukke- ja karttakuvien pohjalta. Käyttö pelissä [OpenAI:n EU-käyttöehtojen](https://openai.com/policies/eu-terms-of-use/)
mukaisesti. Kuvat on pienennetty kokoon 960 × 640 ja pakattu WebP-muotoon.

## Alkuvideon avainkuvat

Kolme [alkuvideon lähdekuvaa](../assets-src/intro/) on tehty peliä varten OpenAI ImageGenillä.
Toinen ja kolmas kuva käyttävät ensimmäistä kuvalähteenä. Käyttö pelissä [OpenAI:n EU-käyttöehtojen](https://openai.com/policies/eu-terms-of-use/) mukaisesti.

## Alkuvideo ja vesiäänet

[Paluu](../assets-src/intro/01-paluu-vedos.mp4), [Savu](../assets-src/intro/02-savu-vedos.mp4) ja
[Kotiranta](../assets-src/intro/03-kotiranta-vedos.mp4) on tehty vastaavista avainkuvista
ElevenLabsissa ByteDancen Seedance 2.5 -mallilla. Äänettömät lähdevedokset on leikattu
[esikatseluun](../assets-src/intro/intro-vedos.mp4) kestoin 6, 6 ja 8 sekuntia.
Erillinen [melonta ja veden liplatus](../assets-src/intro/melonta.wav) on tehty OpenAI Soundilla
([EU-käyttöehdot](https://openai.com/policies/eu-terms-of-use/)). Äänen tasoa ja dynamiikkaa on säädetty FFmpegillä.
[Suomenkielisen alkuvideon](video/intro-fi.mp4) kerronta on omistajan toimittamista
ElevenLabs-tiedostoista (Jukka Uusitalo, 23.12.2026, `intro.p1`–`intro.p3`). Puheen nopeus on alkuperäinen.
Tarkista [ElevenLabsin ehdot](https://elevenlabs.io/terms-of-use-eu) ja mallikohtaiset käyttöehdot ennen pelijulkaisua.

## Ulkopuoliset lähteet

Ulkopuoliset assetit ovat [Poly Havenista](https://polyhaven.com) ja Blender
Studiolta, lisenssiltään **CC0** (vapaa käyttää, ei nimeämisvelvoitetta).
Poikkeus ovat eläimet (`animals/`), jotka ovat **CC-BY 4.0** -lisenssillä ja
vaativat tekijän nimeämisen myös pelissä. Lähdetiedostot ovat kansiossa
`assets-src/_downloads/` (ei Gitissä); Poly Havenin tiedostot haetaan
skripteillä `tools/fetch-*.ps1`.

## Pelin omat äänet

- `audio/weapon-block.mp3` — Timo (Immontim), generoitu peliä varten maksullisella [ElevenLabs Sound Effects](https://elevenlabs.io/sound-effects) -tilauksella. Käyttö [ElevenLabsin EU-ehtojen](https://elevenlabs.io/terms-of-use-eu) mukaisesti.

- `audio/sword-swing.mp3`, `audio/pain-1.mp3` ja `audio/pain-2.mp3` — Timo (Immontim), generoitu peliä varten maksullisella [ElevenLabs Sound Effects](https://elevenlabs.io/sound-effects) -tilauksella. Käyttö [ElevenLabsin EU-ehtojen](https://elevenlabs.io/terms-of-use-eu) mukaisesti.

- `audio/spruce-wind.mp3`, `audio/shore-splashes.mp3` ja `audio/distant-birds.mp3` — 3D Kalevalaa varten generoidut ympäristöäänet ElevenLabs Sound Effectsillä. Käyttö [ElevenLabsin EU-ehtojen](https://elevenlabs.io/terms-of-use-eu) mukaisesti.

- `audio/fog-1.mp3` ja `audio/fog-2.mp3` — Timon (Immontim) peliä varten toimittamat ElevenLabs Sound Effects -ympäristöäänet. Käyttö [ElevenLabsin EU-ehtojen](https://elevenlabs.io/terms-of-use-eu) mukaisesti.

- `audio/bow-draw.mp3`, `audio/bow-release-1.mp3`–`bow-release-3.mp3` ja `audio/arrow-impact-1.mp3`–`arrow-impact-2.mp3` — Timon peliä varten toimittamat ElevenLabs Sound Effects -äänet. Käyttö [ElevenLabsin EU-ehtojen](https://elevenlabs.io/terms-of-use-eu) mukaisesti.

- `audio/moose-hit.mp3` — 3D Kalevalaa varten generoitu ja Timon hyväksymä hirven osumaääni ElevenLabs Sound Effectsillä. `audio/boar-hit-1.mp3`, `audio/boar-hit-2.mp3` ja `audio/pig-oink.mp3` ovat Timon toimittamia ElevenLabs-kirjaston ääniä. Käyttö [ElevenLabsin EU-ehtojen](https://elevenlabs.io/terms-of-use-eu) mukaisesti.

- `audio/louhi-spell-1.mp3` ja `audio/louhi-spell-2.mp3` — Louhen lausahdukset, Timo (Immontim), luotu ElevenLabsilla (ääni *Sanna Hartfield*, 25.12.2026). Käyttö [ElevenLabsin EU-ehtojen](https://elevenlabs.io/terms-of-use-eu) mukaisesti.

- `audio/war-horn.mp3` — pääleirin sotatorvi, Timon toimittama ElevenLabs-ääni ("HORNTrad-Warhorn blast! A lou", 28.12.2026). Käyttö [ElevenLabsin EU-ehtojen](https://elevenlabs.io/terms-of-use-eu) mukaisesti.

- `audio/louhi-drum-beat.mp3` — Timon toimittama rummunisku ("MAGElem-Fire_of_the_ancestor single drum beat", 25.12.2026). **Lähde ja lisenssi vahvistamatta.**

- `audio/song-drum-beat.mp3` — Timon toimittama rummunlyönti ("DSGNImpt-A_huge_skin_shaman_ one beat for songs", 28.12.2026). Peli soittaa alusta 0,8 s. **Lähde ja lisenssi vahvistamatta.**

- `audio/shaman-drum.mp3` — Timon toimittama noitarummutus ("Shaman drumming with increasing tempo", 23.12.2026). Luotu ElevenLabsilla (tiedoston C2PA-merkintä). Käyttö [ElevenLabsin EU-ehtojen](https://elevenlabs.io/terms-of-use-eu) mukaisesti. Muokkaus: ensimmäinen kolmen sekunnin kierto toistetaan, jolloin kesto on 18 s.

- `audio/shield-hit.mp3`, `audio/shield-crack-1.mp3` ja `audio/shield-crack-2.mp3` — Timon peliä varten toimittamat ElevenLabs Sound Effects -äänet. Käyttö [ElevenLabsin EU-ehtojen](https://elevenlabs.io/terms-of-use-eu) mukaisesti.

- `audio/wood-block-1.mp3`–`wood-block-3.mp3`, `helmet-hit.mp3`, `flesh-cut-*.mp3`, `flesh-stab-*.mp3`, `body-thud-*.mp3`, `wood-chop.mp3`, `stone-strike.mp3`, `spear-thrust-*.mp3`, `axe-swing-*.mp3`, `boar-grunt.mp3` ja `bear-growl-*.mp3` — johdettu tätä peliä varten yllä luetelluista ElevenLabs-äänistä ja generoidusta kohinasta skriptillä `tools/combat-sounds.py`. Käyttö samojen [ElevenLabsin EU-ehtojen](https://elevenlabs.io/terms-of-use-eu) mukaisesti.

- `voice/fi/dialogue.archer.wounded*.mp3` — haavoittuneen jousineidon puhe, Timo (Immontim), luotu peliä varten maksullisella ElevenLabs-tilauksella (puheteksti → ääni, ääni *Lumi*). Käyttö [ElevenLabsin EU-ehtojen](https://elevenlabs.io/terms-of-use-eu) mukaisesti.

## `forest.glb`

| Pelin malli | Lähde (Poly Haven -tunniste) | Käyttö |
| --- | --- | --- |
| Kuusten oksakortit | `fir_sapling` | Taimet renderöity läpinäkyviksi oksakuviksi atlakseen |
| Mäntyjen oksakortit | `pine_sapling_small` | Sama |
| Männyn kaarna | `pine_bark` | Väriä muokattu (lämmin sävy, harmaa tyvi verteksiväreillä) |
| Kuusen kaarna, kodan seipäät | `fir_tree_01` (vain kaarnatekstuuri) | Vaalennettu |
| Kodan kate | `pine_bark` | |
| Kivet `rock_1`–`rock_6`, nuotion kivet | `rock_moss_set_01`, `rock_moss_set_02` | Kevennetty (Decimate) |
| Kelo `log`, nuotion kalikat | `dead_tree_trunk` | Kevennetty |
| Risut `twig_a`–`twig_c` | `dry_branches_medium_01` | Kevennetty |
| Heinät `grass_a`–`grass_d` | `grass_medium_01` | |
| Saniaiset `fern_a`, `fern_b` | `fern_02` | |

Itse tehty Blenderissä (skriptit `assets-src/blender/`): puiden rungot ja
oksistojen geometria, koivun tuohi ja lehdet, mustikka-, puolukka- ja
kanervakortit, kota ja nuotion asettelu.

## `characters.glb`

| Osa | Lähde | Käyttö |
| --- | --- | --- |
| Vartalo, pää, kädet, silmät | [Blender Studio Human Base Meshes](https://www.blender.org/download/demo-files/) v1.4.1, `GEO-body_male_realistic` (CC0) | Sormet koukistettu nyrkkiin; vaatteet johdettu vartalon pinnasta |
| Nahka (vyö, kengät, tuppi, kilven reunus) | Poly Haven `brown_leather` | |
| Villatunika, myssy | Poly Haven `hessian_230` | |
| Sininen alustunika ja housut | Poly Haven `rough_linen` | |
| Tumma villatunika | Poly Haven `poly_wool_herringbone` | |
| Housut, säärikääreet | Poly Haven `cotton_jersey` | Sävytetty verteksiväreillä |
| Kilpien lankut, keihään varsi | Poly Haven `medieval_wood` | Kilpien maalaus tehty itse |

Itse tehty (skriptit `assets-src/blender/char_*.py`): luuranko ja painot,
rengaspanssarin ja koristenauhojen tekstuurit, kypärät, hiukset ja parrat,
säärisuojat, olkaviitta, miekka, keihäs ja kilvet. Hahmojen ulkoasu perustuu
omistajan referenssikuviin (kansio `Reference Pictures/`, ei Gitissä).

Haku: `tools/fetch-characters.ps1`. Ladattu mutta ei käytössä: `metal_plate_02`.

## `villagers.glb`

Sama pohja ja samat lähteet kuin tiedostossa `characters.glb`: Human Base
Meshes -vartalo (CC0) ja Poly Havenin kankaat ja nahka (CC0). Itse tehty
(skripti `assets-src/blender/char_folk.py`): tietäjän viitta, pitkä parta,
kudottu vyö, kanteleen tuohikotelo ja sauva. Tuohipunos on sama laskettu
tekstuuri kuin tiedostossa `household.glb`.

## `runolaulaja.glb`

Vartalo, pää, kädet ja silmät: Human Base Meshes v1.4.1, `GEO-body_male_realistic` (CC0), muunnettu lyhyemmäksi ja
tanakammaksi. Nutun pellava Poly Haven `rough_linen` (vaalennettu), housut `poly_wool_herringbone`, kengät ja vyö
`brown_leather` (CC0). Itse tehty (`char_runolaulaja.py`, `runo_kirjonta.py`): nuttu ja sen kirjonta, parta, tukka,
ihon rypyt, säärikääreet, kengät, kantele ja sen puutekstuuri sekä leikkeet. Omistajan antama kuva kirjonnasta oli vain
tyyliviite: kuviot on piirretty itse, eikä kuvaa ole käytetty tekstuurina.

## `smithfolk.glb`

Sama pohja ja samat lähteet kuin tiedostoissa `characters.glb` ja `villagers.glb`:
Human Base Meshes -vartalo (CC0) ja Poly Havenin kankaat ja nahka (CC0). Itse tehty
(skripti `assets-src/blender/char_smith.py`): sepän ja sällin nahkaesiliinat, otsanauha,
käärityt hihat ja sepän vasara.

## `smithfolk_child.glb`

Sama pohja ja samat lähteet kuin tiedostossa `smithfolk.glb` (Human Base Meshes -vartalo CC0,
Poly Havenin kankaat ja nahka CC0). Itse tehty (skripti `assets-src/blender/char_smith_child.py`):
muunnos lapsen mittasuhteisiin, lapsen kasvot, polkkatukka ja luuranko.

## `villagers_f.glb`

Vartalo, pää, kädet ja silmät: Human Base Meshes v1.4.1,
`GEO-body_female_realistic` (CC0), skaalattu ja hieman muotoiltu. Kankaat ja
nahka kuten tiedostossa `characters.glb` (Poly Haven, CC0). Itse tehty
(`char_folk.py`): luuranko ja painot, jousineidon vaatteet, letti, olkaviitta,
nuoliviini ja jousi sekä emännän mekko, esiliina, kupurasoljet ketjuineen,
huivi, vyö, avain ja puukko.

## `louhi.glb`

Vartalo, pää, kädet ja silmät sekä kankaat ja nahka kuten `villagers_f.glb`
(Human Base Meshes `GEO-body_female_realistic`, Poly Haven, CC0). Itse tehty
Blenderissä (`char_louhi.py`): mekko, esiliina ja kirjontanauha, soljet,
ketjut, helmet, vyö, silmämaalit sekä kallo, sarvet ja sulat. Ulkoista
mallia ei ole käytetty; omistajan antama kuva oli vain väri- ja tyyliviite.
Noitarumpu, sen maalattu nahka ja poronsarvivasara (`louhi_drum.py`) sekä leikkeet
ja helmaluut (`louhi_clips.py`) ovat itse tehtyjä; rummun kuviot on piirretty koodissa,
omistajan saamelaisrumpujen kuvat olivat vain tyyliviitteitä. Kirouskuvake
`map/effect-pohja-breath.png` on itse piirretty (`tools/effect-pohja-breath.py`).

## `animals/` (CC-BY 4.0)

Lisenssi: [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/).
Kaikkia malleja on muokattu (skripti `assets-src/blender/animals.py`).

| Tiedosto | Alkuperäinen teos | Tekijä | Muutokset |
| --- | --- | --- | --- |
| `koira.glb` | [Animated Dog, Shiba Inu](https://sketchfab.com/3d-models/animated-dog-shiba-inu-9abfce885a834399b2c3ccaed51cd474) | [quander](https://sketchfab.com/quander) | Kevennetty 33 400 → 8 000 kolmioon, tekstuuri 1024 px ja hieman himmennetty, mukana kolme viidestä animaatiosta; kävely ja ravi lisätty itse (`animal_clips.py`) |
| `kana.glb` | [Halva the Chicken](https://sketchfab.com/3d-models/halva-the-chicken-ab37ae9021dc4aa29c4cee9778646470) | [Pia Heugel](https://sketchfab.com/piaheugel) | Vain värikartta, 1024 px, hieman himmennetty |
| `possu.glb` | [Piglet](https://sketchfab.com/3d-models/piglet-8343f141936f4c799ed980a3c7c3ae27) | [grs](https://sketchfab.com/sgrosjean) | Kevennetty 17 600 → 7 000 kolmioon, väri tummennettu ruskeaksi, vain värikartta 1024 px; seisominen ja tonkiminen lisätty itse (`animal_clips.py`) |
| `karhu.glb` | [Realistic Animated Bear 3D Model](https://sketchfab.com/3d-models/realistic-animated-bear-3d-model-bffc3c87d2d148ff8533e1cc8a11c9f1) | [WildMesh_3D](https://sketchfab.com/WildMesh_3D) | Skaalattu 0,75-kertaiseksi (suomalainen ruskeakarhu), 81 leikkeestä 24 lyhyillä nimillä, juuriliike poistettu liikkumisleikkeistä, karheus nostettu ja tekstuurit WebP-muodossa (skripti `assets-src/blender/karhu.py`); turkkia tummennetaan pelissä |
| `kyy.glb` | [Snake model](https://sketchfab.com/3d-models/snake-model-ce642db7a44b4cbb9bbae22b977df0ae) | dercruz926 | Kevennetty 98 700 kolmiosta 5 360:een, skaalattu 2,3 m pitkäksi, tekstuurit korvattu omalla sahalaitakuviolla ja tehty kolme uutta asentoa muotoavaimina (lepo, isku, kuollut; skripti `assets-src/blender/kyy.py`) |
| `kukko_kana.glb` | [Handpainted rooster and hen](https://sketchfab.com/3d-models/handpainted-rooster-and-hen-34b79d3f8adb43c583d08babf3ef6dc0) | [Enkarra](https://sketchfab.com/Enkarra) | Jaettu kahdeksi malliksi (`kukko`, `kana_b`), värejä himmennetty, tekstuuri 1024 px |

Kaikki on lisäksi skaalattu luonnolliseen kokoon ja käännetty nokka suuntaan -Y.

## `animals/villisika.glb`

Itse tehty Blenderissä (skripti `assets-src/blender/boar.py`): geometria, verteksivärit, luuranko, painot
ja kaikki kuusi animaatiota. Valmista CC0-villisikaa ei löytynyt (haetut mallit olivat maksullisia
royalty free -lisenssillä). Omistajan antama kuvapankin siluetti oli vain mittasuhteiden ja tunnelman
viite; sitä ei ole jäljennetty eikä käytetty tekstuurina. Ei ulkopuolisia lähteitä, ei CC-BY-velvoitetta.

## `animals/janis.glb`

Itse tehty Blenderissä (skripti `assets-src/blender/hare.py`): geometria, numpylla laskettu turkkitekstuuri,
verteksivärit, luuranko, painot ja kaikki animaatiot. Omistajan antamat valokuvat ja YouTube-video
(jänis juoksee polulla) olivat vain mittasuhteiden ja laukan ajoituksen viite; niitä ei ole jäljennetty eikä
käytetty tekstuurina. Ei ulkopuolisia lähteitä, ei CC-BY-velvoitetta.

## `animals/hirvi_uros.glb`, `animals/hirvi_naaras.glb`

Itse tehty Blenderissä (skripti `assets-src/blender/moose.py`): geometria, numpylla laskettu turkkitekstuuri,
verteksivärit, sarvet, luuranko, painot ja kaikki animaatiot. Omistajan antamat kuvat ja YouTube-video
(naarashirvi juoksee) olivat vain mittasuhteiden ja liikkeen viite; niitä ei ole jäljennetty eikä käytetty
tekstuurina. Ei ulkopuolisia lähteitä, ei CC-BY-velvoitetta.

## `bushes.glb`

Itse tehty Blenderissä (skripti `assets-src/blender/bushes.py`): varret, lehdet ja neulaset, niistä renderöidyt oksakortit,
kuoren tekstuuri ja kaukoversiot. Omistajan antamat kaksi valokuvaa (katajikkokuvassa merkintä © Veikko Salonen) olivat vain
muodon ja tunnelman viite; niitä ei ole jäljennetty eikä käytetty tekstuurina. Ei ulkopuolisia lähteitä.

## `homestead.glb`

| Osa | Lähde (Poly Haven -tunniste) | Käyttö |
| --- | --- | --- |
| Olkikatot, heinät haasialla | `thatch_roof_angled` | Vaalennettu ja sävytetty oljen väriseksi |
| Savirappaus, ruukut, kuopan maalattia | `clay_plaster` | Vaalennettu |
| Turvekatto ja seinänvieruspenkka | `forest_leaves_02` | Tummennettu |
| Kuorelliset riu'ut ja halot | `pine_bark` | |

Itse tehty Blenderissä (skripti `assets-src/blender/homestead.py`): kaikki
geometria sekä oksapunoksen ja harmaantuneen puun tekstuurit (laskettu
koodilla). Tuohi on metsän koivun tuohitekstuuri (`trees.py`). Rakennusten
lähteet: J.-M. Vuorinen, *Rakennukset ja rakentajat Raision Ihalassa
rautakauden lopulla ja varhaisella keskiajalla* (Turun yliopisto 2009), luku 2
(metallikauden rakennusjäännökset Suomessa).

Haku: `tools/fetch-homestead.ps1`. Ladattu mutta ei käytössä: `reed_roof_03`.

## `yard.glb`

Sikolätti ja kanakoppi: geometria itse tehty Blenderissä (skripti
`assets-src/blender/yard.py`), samat materiaalit ja lähteet kuin
`homestead.glb`:ssä.

## `lakeside.glb`

Järvenrannan kohtaus: hirsimökki, keittopaikka (kolmijalka, pata, tuli),
istuinhirsi, laituri, tukkivene, mela, ruoko ja kaisla. Geometria itse tehty
Blenderissä (skripti `assets-src/blender/lakeside.py`); materiaalit ja
tekstuurilähteet samat kuin `homestead.glb`:ssä ja `household.glb`:ssä
(Poly Haven `pine_bark`, `forest_leaves_02`, `clay_plaster`, `thatch_roof_angled`,
CC0). Ei uusia ulkopuolisia lähteitä.

## `fires.glb`

Nuotiot ja keittotuli: kekonuotio, halkoristikko, tähtinuotio ja savipata tulikivillä. Geometria itse tehty
Blenderissä (skripti `assets-src/blender/fires.py`). Poly Haven (CC0): kivipinta `mossy_rock` ilman sammalta kuten
kalmistossa, kaarna `pine_bark`, pata `clay_plaster`; puun ja tuohen tekstuurit kuten `household.glb`:ssä.
Ei uusia ulkopuolisia lähteitä.

## `suopursu.glb`

Itse tehty (skripti `assets-src/blender/suopursu.py`): geometria ja verteksivärit, ei ulkopuolisia lähteitä.

## `kotitalo.glb`, `muorinkota.glb`, `muori.glb`

Uuden matkan alun rakennukset ja rohtomuori. Itse tehty (`assets-src/blender/kotiranta.py`, `char_muori.py`). Rakennusten
tekstuurit kuten `homestead.glb`:ssä, `household.glb`:ssä ja `lakeruin.glb`:ssä, muorin vartalo (CC0), kankaat ja muut lähteet kuten
`matkanainen.glb`:ssä. Ei uusia ulkopuolisia lähteitä.

## `sagehome.glb`

Tietäjän koti metsässä: koju, matala pöytä ja penkki sekä kolme käräjäkiveä. Geometria itse tehty Blenderissä (skripti
`assets-src/blender/sagehome.py`), puun ja tuohen tekstuurit omia kuten `homestead.glb`:ssä. Poly Haven (CC0): kivipinta
`mossy_rock` ilman sammalta, kaarna `pine_bark`, harjaturve `forest_leaves_02`. Ei uusia ulkopuolisia lähteitä.
Karttakuvake `map/sagehome-site.png` on itse piirretty (`tools/sagehome-icon.py`).

## `cairnfield.glb`

Kalmisto: kuppikivi, neljä röykkiömallia ja karsikkomänty. Geometria itse tehty
Blenderissä (skripti `assets-src/blender/cairnfield.py`). Kuppikiven ja röykkiöiden
kivipinta on Poly Havenin `mossy_rock`-tekstuurista (CC0), josta sammal on poistettu
(vain kiven rakenne, muu väri verteksiväreistä); sammalpeite on `forest_leaves_02` (CC0)
ja karsikon kaarna `pine_bark` (CC0) sekä oksakorttiatlas (`assets-src/cards`, oma).
Ei uusia ulkopuolisia lähteitä. `louhi.glb` on kuvattu aiemmin.

## `smithy.glb`

Sepän paja: avokatos, turvekatto, kiviseinä, ahjo, hiillos, palkeet, alasimet, karkaisuastiat,
työkalut, keihäänterän aihiot, keihästeline ja säärisuojat. Geometria ja hiilten hehkutekstuuri itse
tehty Blenderissä (skripti `assets-src/blender/smithy.py`).
Sepän asuintalo `talo_seppa` on `homestead.glb`:ssä samoilla lähteillä kuin muut talot.

| Osa | Lähde (Poly Haven -tunniste, CC0) | Käyttö |
| --- | --- | --- |
| Takaseinän ladottu kivi | `stacked_stone_wall` | Punertava liuske harmaannettu |
| Pajan nokinen lattia | `burned_ground_01` | |
| Ahjon kivet ja suojakivi | `mossy_rock` | Sammal poistettu kuten kalmistossa |
| Palkeiden nahka | `brown_leather` | |
| Ahjon savi, katon puu, tuohi ja turve | `clay_plaster`, `pine_bark`, `forest_leaves_02` | Samat kuin `homestead.glb`:ssä |
| Hiilikori | itse tehty punontatekstuuri | Sama kuin `homestead.glb`:n aidoissa |

Haku: `tools/fetch-smithy.ps1`.
Karttakuvake `map/smithy-site.png` on itse piirretty (`tools/smithy-icon.py`).

## `market_boat.glb`, `market.glb`, `market_goods.glb`

Markkinapaikan kauppalaiva, kojut, telineet ja kauppatavarat. Geometria, turkisten, purjeen, villan,
viljan, keramiikan, tuohen ja laudoituksen tekstuurit itse tehty Blenderissä numpylla (skriptit
`assets-src/blender/market_boat.py`, `market.py`, `market_goods.py`). Laivan esikuva Saaremaan Salmen
laivat (n. 700–750 jKr.); malli ei kopioi mitään rekonstruktiota.

| Osa | Lähde (Poly Haven -tunniste, CC0) | Käyttö |
| --- | --- | --- |
| Nahkasäkit, nahkasuoja, hihnat | `brown_leather` | Sävytetty |
| Pöytäliina, kangas | `rough_linen` | Sävytetty |
| Hioinkivi, painokivi | `mossy_rock` | Sammal poistettu kuten kalmistossa |
| Kuorelliset paalut ja telat | `pine_bark` (sama kuin `household.glb`:ssä) | Puun syy ja punos laskettu itse |

## `marketfolk.glb`, `marketfolk_f.glb`

Sama pohja ja samat lähteet kuin tiedostoissa `smithfolk.glb` ja `villagers_f.glb`: Human Base Meshes
-vartalo (CC0) ja Poly Havenin kankaat ja nahka (CC0). Itse tehty (skriptit
`assets-src/blender/char_market.py` ja `char_market_f.py`): kauppiaan nuttu, torques, helavyö ja saapikkaat,
sepän ja sällin markkina-asut, emännän juhla-asu (hartiavaate, spiraalikoristeet, kupurasoljet ja helyketjut,
huntu) ja arkisen naisen asu sekä lautanauha- ja spiraalitekstuurit.

## `map/cairn-site.png`

Kalmiston karttaikoni (48 × 48). Johdettu omistajan ImageGen-kuvasta
(kuppikivi ja Louhi), pienennetty ja värikvantisoitu kartan ikonipalettiin.
Ei ulkopuolisia lähteitä.

## `map/hunt-site.png`

Metsästysapajan karttaikoni (48 × 48): kalliomaalaustyylinen jousimies ja jänis.
Claude piirsi sen koodilla (Pillow) kalmistoikonin neljän värin paletilla.
Ei ulkopuolisia lähteitä.

## `map/bronze-loot-atlas.png`

Pronssirenkaan, kierresoljen sekä puoli- ja neljännesrenkaan 2D-inventaarioikonit. Codex teki atlaksen
OpenAI ImageGenillä omistajan toimittamien arkeologisten referenssikuvien pohjalta; kuva ei kopioi
referenssien sommittelua. Ei ulkopuolisia peliassetteja.

## `map/weapon-loot-atlas.png`

Väijyjiltä nostettavien aseiden 2D-inventaarioikonit: kirves, murtunut miekka, murtunut kirves ja katkennut
keihäs. Claude johti ne koodilla (`tools/weapon-loot-icons.mjs`) `inventory-atlas.png`:n miekasta ja keihäästä
ja piirsi kirveen terän samalla paletilla. Ei ulkopuolisia lähteitä.

## `household.glb`

| Pelin malli | Lähde (Poly Haven -tunniste, CC0) | Käyttö |
| --- | --- | --- |
| `kulho` | `wooden_bowl_01` | Kevennetty (Decimate), tekstuuri 512 px |
| `kuppi` | `wooden_bowl_02` | Kevennetty, tekstuuri 256 px |
| `kauha` | `wooden_spoon` | Sama |
| `lautanen` | `carved_wooden_plate` | Sama |
| `kori` | `wicker_basket_01` | Kevennetty, tekstuuri 512 px |
| Kuorelliset jalat ja kekäleet | `pine_bark` | |
| Pata ja rieskat | `clay_plaster` | Sävytetty verteksiväreillä |
| Viljalyhde | `thatch_roof_angled` | Sävytetty oljen väriseksi |

Itse tehty Blenderissä (skripti `assets-src/blender/household.py`): pukkipöytä,
penkki, tuohikontti ja sen punostekstuuri, keittopata tulikivineen, rieskat,
nauriit, kuivakalat, viljalyhde ja pöydän kattaus (`poyta_kattaus`).

Haku: `tools/fetch-household.ps1`. Ladattu mutta hylätty aikakauteen
sopimattomina: `wooden_bucket_01`, `wooden_bucket_02` (rautavanteet),
`wicker_basket_02`, `ceramic_pot` (lasitettu), `jug_01` (posliini).

## `bog.glb`

Itse tehty Blenderissä (skripti `assets-src/blender/bog.py`): mutapinta,
turvereunus ja kuplan malli. Tiedostossa ei ole tekstuureja: peli käyttää
kansion `ground/` sammal- ja maatekstuureja sekä `forest.glb`:n heinämalleja.

## `ground/`

| Tiedosto | Lähde |
| --- | --- |
| `needles_*.webp` | `forrest_ground_03` |
| `moss_*.webp` | `forest_leaves_02` |
| `dirt_*.webp` | `forest_ground_04` |

Ladattu mutta ei käytössä pelissä: `moss_01`, `boulder_01`,
`pine_tree_01` (vain tekstuurit).

## `animals/linnut.glb`

Itse tehty Blenderissä (skripti `assets-src/blender/birds.py`): peipon, laulurastaan ja korpin geometria,
verteksivärit ja siipien taittomuoto. Värit ja mittasuhteet katsottiin Wikimedia Commonsin luontokuvista
(`Chaffinch (Fringilla coelebs).jpg`, `Song thrush (Turdus philomelos philomelos).jpg`,
`Common raven (Corvus corax) in flight Uckermark.jpg`); kuvia ei ole jäljennetty eikä käytetty tekstuurina.
Ei ulkopuolisia lähteitä, ei CC-BY-velvoitetta.

## `kulkukauppias.glb`, `matkamies.glb`, `matkanainen.glb`

Vartalot, päät, kädet ja silmät: Human Base Meshes v1.4.1, `GEO-body_male_realistic` ja `GEO-body_female_realistic` (CC0), kasvot ja
mittasuhteet muotoiltu hahmoittain. Kankaiden ja nahan rakenne Poly Havenista (CC0, väri poistettu): `rough_linen`,
`poly_wool_herringbone`, `cotton_jersey`, `brown_leather`. Itse tehty (`assets-src/blender/char_travel.py`, `travel_*.py`): vaatteet,
koristenauhat, hiukset, parrat, päähineet, kontit, säkki, nyytti, pussit, puukot, sauva, kori, tuohi-, turkis-, neule- ja kasvotekstuurit,
kangassimulaatio ja leikkeet. Nauhakuviot on piirretty itse kansanomaisten kirjonta-aiheiden hengessä, ei jäljennetty.

## `shore.glb`

Rantapolun kallistuneet männyt ja koivu, rantatörmän reuna- ja päätypalat sekä ruoko ja kaisla. Geometria itse tehty Blenderissä
(skripti `assets-src/blender/shore.py`, lukee `trees.py`:n ja `lakeside.py`:n). Kaarna `pine_bark` (Poly Haven, CC0) ja
oma koivunkaarna, oksakorttiatlas (`assets-src/cards`, oma), törmän maapinta `forest_ground_04` ja sammal kuten
`ground/`-kansiossa (Poly Haven, CC0). Ei uusia ulkopuolisia lähteitä.

## `gloves.glb`

Nahkaiset taisteluhansikkaat viidelle vartalolle. Geometria, painot ja värit itse tehty Blenderissä (skripti
`assets-src/blender/gloves.py`), mitattu valmiiden hahmotiedostojen käsistä. Nahan rakenne `brown_leather` kuten tiedostossa
`characters.glb` (Poly Haven, CC0). Omistajan viitekuvat (nahkaiset kyynärvarsisuojat ja sormettomat hansikkaat) olivat
vain tyyliviite; niitä ei ole jäljennetty eikä käytetty tekstuurina. Ei uusia ulkopuolisia lähteitä.

## `shoes.glb`

Sankarin ja naissankarin nahkaiset nilkkakengät. Geometria, painot ja värit itse tehty Blenderissä (skripti
`assets-src/blender/shoes.py`), muoto mitattu valmiiden hahmotiedostojen jaloista. Nahan rakenne `brown_leather` kuten
tiedostossa `characters.glb` (Poly Haven, CC0). Omistajan hahmokuva oli vain tyyliviite. Ei uusia ulkopuolisia lähteitä.

## `rotko.glb`

Rotkolaakson kallioseinät, lippa, lohkareet, louhikko ja aarniokuuset. Geometria ja värit itse tehty Blenderissä
(skripti `assets-src/blender/rotko.py`). Kivipinta Poly Havenin `mossy_rock` (CC0) ilman sammalta, sammal
`forest_leaves_02` (CC0), kuusen kaarna `fir_tree_01` (CC0) ja oma oksakorttiatlas kuten `forest.glb`:ssä. Omistajan
valokuvat (Kolvananuuro, Orinoro, Pirunkirkko) olivat vain muodon ja tunnelman viite; niitä ei ole jäljennetty eikä
käytetty tekstuurina. Ei uusia ulkopuolisia lähteitä.

## `paaleiri.glb`, `kouranen.glb` ja `sisko.glb`

Vainolaisten pääleirin jurtat, arkut, ryöstösaalis, murrokset, vankikatos, asepuu ja nokipaalu sekä Kouranen, hänen sauvansa ja
sankarin pikkusisko. Geometria, painot, leikkeet ja kuviot itse tehty Blenderissä (skriptit `assets-src/blender/paaleiri.py`,
`char_kouranen.py`, `char_sisko.py`, `camp_folk.py`); hahmojen vartalot, kasvot ja luusto tulevat pelin omista hahmoista. Nahan,
kaarnan ja kankaan rakenne samoista Poly Havenin (CC0) tekstuureista kuin muissa malleissa. Omistajan jurttakuva oli vain
tyyliviite; sitä ei ole jäljennetty eikä käytetty tekstuurina. Ei uusia ulkopuolisia lähteitä.

## Vanha isäntä ja palanut maatila (`isanta.glb`, `farmruin.glb`)

Geometria tehty projektissa Blenderissä (`isanta.py`, `farmruin.py`). Isännän pää, tukka, tunika, vyö, kääreet, kengät ja kädet
pohjautuvat projektin Hero 2.0 -osiin, joiden lähteet on kirjattu niiden omiin kohtiin. Raunioiden tekstuurit ovat samat kuin
`homestead.glb`:ssä ja `household.glb`:ssä. Ei uusia ulkopuolisia lähteitä.

## Sankarien rengaspaidat (`hero_mail.glb`, `hero_f_mail.glb`)

Geometria ja painot tehty projektissa Blenderissä (`hero_mail.py`), rengastekstuuri projektin omasta `pohja_dress.py`:stä. Omistajan kuva
rengaskauluksesta oli vain muodon viite; sitä ei ole käytetty tekstuurina eikä tallennettu Gitiin. Ei uusia ulkopuolisia lähteitä.

## Naissankari 2.0 (`hero_f_dress.glb`, `hero_f_face.glb`, `hero_f_grip.glb`, `hero_f_grip_shield.glb`)

Geometria, painot ja pinnat tehty projektissa Blenderissä (`hero_f_dress.py`, `hero_f_face.py`, `hero_f_grip.py`). Pohjana projektin
Hero 2.0 -osat ja kylän vaatteet, joiden lähteet on kirjattu niiden omiin kohtiin. Omistajan neljä viitekuvaa olivat vain muodon ja
tyylin viite; niitä ei ole käytetty tekstuurina eikä tallennettu Gitiin. Ei uusia ulkopuolisia lähteitä.
