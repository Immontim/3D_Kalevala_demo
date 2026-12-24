# Matkaväki: assetit ja toteutusohje pelikoodille

Claude, 2026-12-10 (pohja main b14102f). Matkaväen mallien toteutusohje. Pelin nykytila: `AGENT_HANDOFF.md`.
Käyttötarkoitus: satunnaiset kohtaamiset poluilla, pihoilla, markkinoilla ja tietäjien luona. Mallien teko, mitat ja
ajotapa ovat skriptin `assets-src/blender/char_travel.py` alkukommentissa.

## Tiedostot

| Tiedosto | Koko | Oletusasu | Pituus | Hahmo |
| --- | --- | --- | --- | --- |
| `assets/kulkukauppias.glb` | 5,1 Mt | noin 46 000 kolmiota | 1,65 m | tanakka vanhempi kulkukauppias: kirjailtu paita, liivi, turkislakki, iso tuohikontti kangasrullineen |
| `assets/matkamies.glb` | 4,2 Mt | noin 38 000 | 1,77 m | hoikka nuorempi mies: villatunika, villamyssy, pienempi kontti |
| `assets/matkanainen.glb` | 4,9 Mt | noin 38 000 | 1,63 m | nuori nainen: pitkä villamekko, esiliina, huivi, nyytti selässä, kori kädessä |
| `assets/matkavaki.json` | 8 kt | | | asut, värit, osaryhmät ja ryöstetyn version ohje |

Origo maassa jalkojen välissä, kasvot −Y Blenderissä (pelissä +Z). Törmäys: ympyrä 0,30 m (kauppiaalla kontti ulottuu
0,45 m selän taakse). Jokaisella on oma luuranko `RIG` (omat mittasuhteet): samat 23 luuta kuin muilla sekä heiluvat
lisäluut `reppu`, `pussi_1`, `pussi_2` (vain kauppias), `puukko` ja `kori` (vain nainen).

## Osat

Solmut ovat muotoa `char_<hahmo>_<osa>`. Kaikki osat ovat samassa luurangossa, joten osan saa pois pelkällä
`visible = false` tai poistamalla solmun. **Tiedostossa ovat mukana kaikki vaihtoehdot päällekkäin**: piilota heti latauksen
jälkeen JSONin `piilossa_oletuksena` (samoilla solmuilla `userData.oletus === false`).

- Aina: `vartalo`, `paita` + `helma`, `housut` (miehet), `kaareet`, `kengat`.
- Irrotettavat: `lakki`, `vyo`, `pussit`, `puukko`, `liivi` + `liivi_helma` (kauppias; aina yhdessä), `esiliina`, `korut`
  (nainen). Kantamus: `kontti` **tai** `sakki` (kauppias), `kontti` (matkamies), `nyytti` (nainen).
- `tukka_a/b/c` (aina täsmälleen yksi), `parta_a/b/c` (enintään yksi; matkamiehellä a ja b). Päähine mahtuu jokaisen tukan päälle.
- Käsiesineet ovat irrallisia juurisolmuja origossa: `kavelysauva` ja `kasikori`. Siirrä solmu tyhjän `mount_kavelysauva` /
  `mount_kasikori` lapseksi nollasijaintiin ja -kiertoon. Ilman siirtoa ne jäävät hahmon jalkoihin maahan.

## Värit ja koristeet ("nutunvaihto")

- `V_`-alkuiset materiaalit ovat neutraaleja: `material.color.set("#hex")` vaihtaa värin. `V_Paita` (pellava), `V_Paallys`
  (liivi, tunika tai mekko), `V_Housut`, `V_Kaareet`, `V_Lakki`, `V_Turkis`, `V_Hius` (tukka, parta ja kulmakarvat yhdessä),
  `V_Iho`. **Kloonaa materiaali ensin**, jos samasta GLB:stä tehdään useita hahmoja.
- Koristenauha: `T_Nauha`-materiaalin `map` ja `normalMap`, `offset.y = k / 4`, k = 0–3 (kolme kuviota ja sileä). Kloonaa myös tekstuurit.
- JSONin `asut`: neljä valmista asua hahmoa kohti (`varit`, `nauha`, `osat`; osan arvo `null` = puuttuu). `varikartta` sisältää
  aikakauteen sopivat kasvivärit ja hiusvärit satunnaistusta varten. Kaikki värit ovat sRGB-heksoja.

## Leikkeet (30 fps, silmukoita)

| Leike | Kesto | Sisältö |
| --- | --- | --- |
| `kavely` | 1,03–1,2 s | paikallaan; miehillä sauva oikeassa kädessä, naisella kori vasemmassa |
| `kavely_vapaa` | sama | miehet ilman sauvaa |
| `seisoo`, `seisoo_vapaa` | 6 s | hengitys, painonsiirto, katselu; sauvalla tai ilman (miehet) |
| `kuollut` | 1 s | paikallaan pysyvä asento selällään, pää +Y (pelissä −Z) |

- **Siirrä hahmoa leikkeen nopeudella**, jolloin jalka ei liu'u: kauppias 1,02, matkamies 1,15, nainen 0,95 m/s (`kavelynopeus`
  JSONissa, myös `clip.userData.nopeus`). Muulla nopeudella `timeScale = nopeus / kavelynopeus`. Pariskunnan yhteinen vauhti on
  esimerkiksi 1,0 m/s. Sauvan kärki pysyy maassa samalla ehdolla.
- Helman liike on muotoavaimissa (`kavely_0`–`11`, `seisoo`, `kuollut`), joita leikkeet ohjaavat itse. Kun leike vaihtuu, käytä
  `crossFadeTo`: mikseri häivyttää myös muotoavaimet. Jos leike pysäytetään, nollaa `morphTargetInfluences`.
- `folk.ts`:n koodikävely toimii luiden nimien puolesta (helma seuraa reisiä), mutta silloin heilunta ja helman simuloitu muoto
  puuttuvat ja läpimenoja voi tulla. Suositus: näille hahmoille `AnimationMixer`. Katseen voi lisätä päälle `head`-luuhun.

## Kuollut ja ryöstetty

JSONin `ryostetty`: piilota listan `piiloon` solmut (kantamus, vyö, pussit, puukko, kengät, kääreet, päähine, liivi), näytä
`char_<hahmo>_jalat` (paljaat jalat) ja haluttaessa `char_<hahmo>_veri` (paidan verijälki) ja soita `kuollut`. Ryöstön aste on vapaa:
esimerkiksi kengät voi jättää, kunhan `kengat` ja `jalat` eivät ole näkyvissä yhtä aikaa. Vaatteiden likaisuuden saa tummentamalla
`V_Paita`- ja `V_Paallys`-värejä. Lisävereksi käy `lakeruin.glb`:n `verilammikko_pieni`.

## Suorituskyky

Yksi hahmo on noin 20–30 piirtokutsua ja varjoissa saman verran, koska jokainen osa ja materiaali on omansa. Kun asu on valittu,
saman materiaalin osat kannattaa yhdistää (`mergeGeometries`; `helma`, `liivi_helma` ja `esiliina` erikseen muotoavainten takia) ja
piilotetut vaihtoehdot poistaa muistista. FPS:ää ei ole mitattu pelissä.

## Tarkistettu / ei tarkistettu

- Mitattu Blenderissä jokaisesta kävelyn ruudusta (`travel_check.py`), oletusasu, a-tukka: ei läpimenoja välillä jalat–helma, kädet–helma,
  kädet–vyö, pussit, puukko, pussit ja puukko–helma, kontti–vaatteet, päähine–kontti, sauva ja kori–vaatteet. Kengät enintään 6 mm ja sauvan
  kärki 6 mm maan alla.
- Katsottu three.js:ssä (GLTFLoader, r-versio kuten pelissä): kaikki 12 asua, kävely, seisominen, ryöstetty kuollut. GLB:t tuotu
  takaisin Blenderiin: luut, painot, leikkeet, pintojen suunnat.
- Ei mitattu: kauppiaan säkki ja sidottu tukka (`tukka_c`) kävellessä, juoksu, portaat ja rinteet. Kuollut on tehty tasaiselle maalle.
- Tunnetut puutteet: kauppiaan liivin kädentiestä pilkottaa paitaa kainalossa, suu ja silmät eivät liiku, varpailla ei ole omaa luuta.
