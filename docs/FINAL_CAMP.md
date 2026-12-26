# Vainolaisten pääleiri: taistelu, Kouranen ja pelastus

Omistajan päätökset 2026-12-25. Korvaa viiden aallon lopputaistelun. Tila ja riskit: [AGENT_HANDOFF](AGENT_HANDOFF.md),
mallien tila: [BLENDER_HANDOFF](BLENDER_HANDOFF.md). Hiivintä ja yövalaistus eivät kuulu tähän työhön.

## Päätökset

- Taistelu on ainoa reitti. Hiivintää kokeillaan myöhemmin emäntien vihjeleirissä.
- Voitto on siskon vapautus, ei viimeinen kaatunut. Sisko viedään loppukohtauksessa muorin luo.
- Kouranen on ihminen, vanhaa tietäjäsukua. Nokimerkki (kolme viirua ja kaari kuin linnun kynsi) on suvun merkki, joten
  muorin äiti on voinut nähdä sen aiemman tietäjän jäljiltä.
- Häviössä kaatuneet porttivahdit pysyvät poissa ja leiri on hereillä. Ryöstö vie vain ruoan ja pronssin.
- Vihan Vimma on vapaaehtoinen. Kaikki on voitettavissa ilman sitä.
- Leiri on omassa kohtauksessaan `raidercamp`. Vihjeleirit jäävät vaatimattomaan `clearing`-kohtaukseen.
- Vanhat matkat: jos kotirantaa ei ole, sisko on silti vankina, ja loppukohtaus näytetään ilman muoria.

## Taistelun kulku

| Vaihe | Tapahtuma | Alkaa |
| --- | --- | --- |
| Portti | Kaksi soturia (luokat 2 ja 3) murroksen aukossa, torvi soi | Pelaaja tulee 16 m:n päähän tai ampuu |
| Heräävä leiri | Kaksi kovaa soturia (4 ja 5) kodistaan, Kouranen omastaan | 75 s portin alusta tai 6 s vahtien kaatumisesta |
| Viimeiset | Kova kilpisoturi (5) ja kevyt jousimies (3); 8 s myöhemmin kirvesmies (4) | 10 s edellisen parin kaatumisesta |
| Kaksintaistelu | Kouranen yksin, kirves ja sauva | Kaikki soturit kaatuneet |
| Hiljaisuus | Siskon vapautus Käytä-toiminnolla | Kouranen kaatunut |

## Kouranen

- **Tulijuova:** kohti sankarin paikkaa valitusta nuotiosta. Varoitus 1,5 s (savu, mustuva maa, ääni), sitten liekki.
  Kilpi puolittaa vahingon. Osuu myös sotureihin, jotka väistävät myöhässä: 22,5 vahinkoa, sankariin 30 (omistaja 2026-12-26). Käytetty nuotio hiipuu hetkeksi.
- **Vastariimut** kaikkiin lauluihin, paitsi jos häneen on juuri osuttu tai hän on suossa.
- **Nuolet** palavat, kun hän on soturiensa takana ja ampuja on kaukana. Kaksintaistelussa ne osuvat.
- **Hiilloksen loitsu**, kun elämää on kolmannes: Vihan Vimma avaa kaksinlaulun, muuten loitsun voi katkaista iskulla.

## Mallisopimus

Aikakausi: varhaisen rautakauden Fennoskandia, Pohjolan vieras väki. Ei haarniskoja, sarvikypäriä eikä fantasiakalloja.
Blender: Z ylös, etusivu ja kasvot −Y (pelissä +Z), origo maan tasossa, metrit.

### `assets/paaleiri.glb` (skripti `paaleiri.py`), enintään 5 Mt

Omistajan viite (`assets-src/cards/paaleiri/R/jurtta.png`): matala, leveä jurtta, epätasaisista vuodanpaloista paikattu katto,
ristikkäiset köydet, kirjailtu huopavyö hammastetulla alareunalla, karkeat ovipylväät ja kynnyspuu. Viite ohjaa tyyliä;
kuvassa on vesileima, eikä sitä käytetä tekstuurina.

| Solmu | Sisältö | Enintään |
| --- | --- | --- |
| `jurtta_a` | Soturien iso jurtta, Ø 6,4 m, korkeus noin 3,0 m, leveä kuviovyö | 16 000 kolmiota |
| `jurtta_b` | Soturien jurtta, Ø 5,4 m, eri paikkaus, vaatimattomampi vyö | 14 000 |
| `jurtta_kouranen` | Kourasen jurtta, Ø 4,2 m: tummempi, koristeellisempi, nokimerkki oven yllä, luu-, sulka- ja pronssiripustuksia | 18 000 |
| `arkku_a`, `arkku_b`, `arkku_auki` | Karkeat lauta-arkut (noin 0,9 × 0,5 × 0,5 m), köysikahvat; avoimessa saalista | 2 500 kukin |
| `saalis_nyytit`, `saalis_sakit`, `saalis_turkikset`, `saalis_pronssi` | Ryöstettyä talonpoikaistavaraa, ei kultakasoja | 3 500 kukin |
| `murros_a`, `murros_b` | Kaadetuista, karsituista ja teroitetuista rungoista ladottu este, 3,6 m leveä, 1,5 m korkea | 5 000 kukin |
| `vankikatos` | Avoin tuohi- ja vuotakatos sekä pystypaalu, jonka juurella sisko istuu; tyhjä `mount_sisko` | 6 000 |
| `asepuu` | Keihäs- ja kilpiteline | 3 000 |
| `nokipaalu` | Pylväs, johon on piirretty nokimerkki, sulkia ja luita | 2 500 |

Jurtan oviaukko on todellinen: vapaa leveys vähintään 1,0 m ja korkeus 1,85 m, läppä sivuun vedettynä, sisällä pimeä
syvyys vähintään 1,5 m, jotta soturi voi astua ulos. Ulkopinnat ulospäin, sisäpinta erikseen.

### `assets/kouranen.glb` (skripti `char_kouranen.py`), enintään 2,8 Mt ja 32 000 kolmiota

- Taistelija kuten `pohja_hoikka.glb`: oma luuranko nimellä `RIG`, samat 23 luuta, nimet ja kierrot. Solmut
  `char_kouranen_base` (koko hahmo) ja tyhjä `mount_kirves`. Oikea ja vasen nyrkki koverrettu otekanavaksi; kanavien
  paikka ja suunta lepoasennossa ilmoitetaan pelin koordinaateissa kuten `fighter.ts`:n `hoikka`.
- Noin 1,80 m, vanha, laiha ja jäntevä. Harmaa, osin palmikoitu parta, pitkä harmaa tukka. Nokinen oikea käsi kyynärpäähän
  asti ja kolme nokiviirua kasvoilla. Tumma polvipituinen villanuttu, vyöllä luu- ja pronssiripustuksia, korpinsulkainen lyhyt
  hartiaviitta. Erottuu Pohjan sotureista ja Louhesta kaukaa. Ei maahan asti ulottuvaa helmaa: hahmo taistelee.
- `kourasen_sauva` omana solmunaan ilman luurankoa: mustunut puu 1,75 m, kolmihaarainen linnunkynsi, ote origossa,
  varsi −Y:hen kohti kärkeä. Kirves tulee `kirveet.glb`:stä.

### `assets/sisko.glb` (skripti `char_sisko.py`), enintään 2,3 Mt ja 28 000 kolmiota

- Noin 10-vuotias tyttö, 1,34 m, lapsen mittasuhteet. Oma luuranko `RIG`, 23 luuta. Solmu `char_sisko`, `koydet` omana skinattuna solmunaan.
- Pitkä vaalea, hajonnut letti. Kulunut vaalea villamekko säären puoliväliin, punainen kudottu vyö, paljaat likaiset jalat, nokea
  poskessa. Väsynyt mutta vahingoittumaton: ei verta eikä haavoja. Täysin peittävä asu.
- Leikkeet 30 fps, juuri paikallaan: `sidottu` (istuu paalun juurella kädet edessä sidottuina, silmukka), `vapautuu` (kerta: hieroo
  ranteitaan ja nousee), `seisoo`, `kavely` (nopeus skriptin alkuun), `halaa` (kerta: ojentaa kädet ja kietoo ne eteensä).

## Hyväksyntä

Riippumaton arvioija katsoo kuvat ja three.js-näkymän, tekijän itsearviota ei anneta. Jokainen rivi vähintään 4/5:
siluetti pelietäisyydeltä, aikakausi, materiaalit, viitteen tunnistettavuus (jurtat), yksityiskohdat läheltä, tekniikka
(pintojen suunta, mitat, budjetti). Hahmoille lisäksi kasvot, kädet ja leikkeet tai taisteluasennot.
