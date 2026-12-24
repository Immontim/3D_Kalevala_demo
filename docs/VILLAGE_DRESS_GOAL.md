# Tavoite: kylän väen vaatteet Hero 2.0:n tasolle

Omistajan tilaus 2026-12-23: vaatetetaan nuori urho ja kylän muut hahmot. Vertailukohta on Hero 2.0:n kankaan
tekstuuri, koristeet ja laskokset. Menetelmä on [laatuohjeen](3D_QUALITY_WORKFLOW.md) luku 8 ja sama toteuttaja–arvioija-ketju
kuin Pohjan sotureilla.

## Valmis, kun

Kylän väki näyttää pelissä samaan maailmaan ja samalla huolella tehdyltä kuin sankari. Hahmon oma asukuva määrää leikkauksen ja
värit, sankari laadun. Kenenkään asu ei ole sankarin kopio.

## Laajuus ja järjestys

| Vaihe | Hahmot | Missä näkyvät |
|---|---|---|
| 1 | urho | piha, tori, vastustajana aukiolla |
| 2 | tietäjä, seppä, sälli, lapsi, kauppias, torisälli, toriseppä | ranta, paja, tori, Koivuranta |
| 3 | emäntä, jousineito, arkinainen, toriemäntä | pihat, tori |

Muori, matkaväki ja runolaulaja ovat uudempaa tekoa: niillä on jo kudos, kirjonta ja laskoksia. Niitä ei tehdä uudelleen, vaan
ne arvioidaan lopuksi samalla mittarilla ja jatko ehdotetaan omistajalle. Naispelaaja käyttää jousineidon vartalon omaa muunnelmaa
(`char_jousineito_base`), jossa on rengaspaita, huotra ja säärisuojat. Hän ei kuulu tähän tilaukseen.
Kasvoja, hiuksia ja käsiä ei muuteta.

## Lähtötilanteen viat pelikuvista

- Urhon nuttu on vyön ylä- ja alapuolella eri värinen.
- Sepän, sällin ja lapsen esiliina on kuvioton musta pinta. Tummissa villoissa ei erotu kudosta eikä laskoksia auringossakaan.
- Paidat seuraavat ihoa kuin maali: ei pussitusta vyön yllä eikä laskoksia sen alla. Helma on sileä kartio ja hihansuu putki.
- Säärikääreet ovat ruutukuvio, ja kengissä on varpaat.
- Emännän ja toriemännän huivi on läpikuultava ja harmaa.
- Koristenauhat ovat sumeita, ja kuvio venyy.

## Hyväksymisehdot jokaiselle hahmolle

1. **Tunnistettava:** asukuvan leikkaus, värit ja koristeet ovat paikallaan. Hahmot erottaa toisistaan 5 metristä.
2. **Kangas:** kudos näkyy 1–1,5 metristä samassa mittakaavassa kuin sankarilla. Tummakaan villa ei puuroudu mustaksi auringossa.
3. **Laskokset:** paita pussittaa vyön yli ja laskokset lähtevät vyöstä. Pitkä hame laskeutuu omalla painollaan, esiliina
   myötäilee sitä, ja viitta laskostuu olkapäiltä. Laskokset eivät ole tasavälisiä uria.
4. **Koristeet:** nauhan kuvio on terävä, oikean kokoinen ja katkeamaton. Nauha kulkee reunan mukana.
5. **Liike:** kävelyssä, juoksussa, kumarruksessa ja työasennoissa jalka, iho tai alusvaate ei tule kankaan läpi, eikä vaatteessa
   ole aukkoja. Urholla koskee myös taisteluasentoja.
6. **Vanha ei katoa:** korut, puukko, kontti, viini, kädet ja esineiden otteet ovat paikallaan. Jos uusi tiedosto ei lataudu,
   vanha asu jää kokonaan.
7. **Nopeus:** piha ja tori pysyvät 60 FPS:n rajassa (16,7 ms). Vanha ja uusi mitataan vuorotellen samasta kuvakulmasta.

Arvioija saa kuvat ja nämä ehdot, ei toteuttajan selitystä. Yksikin selvä vika palauttaa hahmon. Vaihe on valmis vasta arvioijan
hyväksyttyä sen tai kun jäljelle jäänyt vika on kirjattu tähän omistajalle näkyvästi.

## Tulokset

Valmis 2026-12-24, v10.20.00. Riippumaton arvioija hyväksyi kaikki kaksitoista hahmoa pelikuvista, tietäjän yhtä
vikaa lukuun ottamatta: kontista puuttui tuohipunos. Se palautettiin, ja pääagentti tarkisti korjauksen itse.
Jousineito ja toriemäntä hyväksyttiin ehdolla, että he eivät laula kädet levällään. Pelikoodin mukaan he eivät laula.
Urho, tietäjä, jousineito ja toriemäntä palautettiin kahdesti. Seppä, kauppias ja lapsi menivät läpi heti.

- **Nopeus** (1024 × 768, vanha ja uusi vuorotellen): piha 3,4–3,7 → 3,6–4,0 ms, tori 4,0–4,5 → 3,9 ms. Raja on 16,7 ms.
- **Vanha asu varalla:** kokeiltu käännöksellä, josta vaatetiedostot puuttuivat.
- **Lataus:** uutta ladattavaa on yhteensä 11,5 Mt, miehet 6,9 ja naiset 4,6. Ne ladataan vasta, kun hahmo tarvitaan.

### Jäljelle jääneet viat

- Naisten viitat eivät kestä käsien levittämistä. Pelissä he eivät laula.
- Huivin ja otsanauhan välissä on ohut tumma viiva. Arkinaisen huivi on lähes hiusten värinen.
- Jousineidon helma nousee kävelyssä reiden kohdalla jyrkästi.
- Tietäjän vasen hiha leikkaa kumarruksessa viitan etureunaa, ja alushelma on asukuvaa harmaampi.
- Torisepän hartiaviitan reunassa on kumarruksessa pieni sahalaita. Kauppiaan kaularengas on irti niskasta, kuten ennen.

## Toinen tilaus 2026-12-24: muori, matkaväki ja runolaulaja

Omistaja hyväksyi jatkon. Hahmot ovat kulkukauppias, matkamies, matkanainen, muori ja runolaulaja. Samat seitsemän ehtoa pätevät, ja lisäksi:

- **Asuvaihtoehdot toimivat:** matkaväen neljä asua, nauhan rivit, riisuttavat osat ja ryöstetty kauppias näyttävät oikeilta.
  Osien ja materiaalien nimet säilyvät, joten pelikoodi ei muutu.
- **Runolaulajan istuva muoto säilyy:** helma laskeutuu polville kanteletta soittaessa, ja rinnan kirjonta pysyy terävänä.
- **Taistelu:** matkamies puukolla ja kauppias sauvalla, ilman repeämiä kainalossa tai reisissä.

Uudet vaatteet vaihdetaan suoraan hahmojen omiin GLB-tiedostoihin (`glb_splice.py`). Vartalo, hiukset, varusteet ja leikkeet säilyvät.

### Tulokset

Valmis 2026-12-24, v10.22.00. Riippumaton arvioija hyväksyi matkamiehen ja runolaulajan heti ja muorin toisella kierroksella.
Kulkukauppiaan kainalon ja matkanaisen takahelman viimeisen korjauksen tarkisti pääagentti pelikuvista, ei enää arvioija.

- **Nopeus:** tori kaikkien vieraiden kanssa 4,7–4,9 ms, vanhoilla malleilla 4,8 ms (raja 16,7).
- **Koko:** viisi mallia yhteensä 17,2 → 20,7 Mt.
- **Katsottu pelissä:** seisominen, kävely, kumarrus, asut 0, 1 ja 3, ryöstetty asu, taisteluasennot, kanteleen soitto,
  matkanaisen juoksu, kauppias polulla ja pari väijytyksessä. Matkamiehen asua 2 ei katsottu.

Jäljelle jääneet viat:

- Kulkukauppias: horjahduksessa oikeassa kainalossa pieni vaalea kohta. Pään yli nostetussa lyönnissä liivi repeää, mutta hän vain
  pistää ja torjuu. Ota huomioon, jos hän saa uusia lyöntejä.
- Matkanainen: juoksussa esiliinan läpi vilahtaa pieni vihreä kohta. Nyytin nauha katkeaa kyljessä kumarruksessa (vanha vika).
- Muori: kaulanauha uppoaa paikoin huiviin, esiliinan alaosassa pieni tumma siru. Juoksussa saapas tulisi helman läpi, mutta hän ei juokse.
- Runolaulaja: istuessa oikean polven kohdalla tumma aukko helman alla (vanha vika).
- Ryöstetyn vyötärö jää hieman kuroutuneeksi, vaikka vyö puuttuu.
