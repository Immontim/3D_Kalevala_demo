# 3D-laadun työnkulku Claudelle ja Codexille

Tällä ohjeella yksi hahmo, varuste tai liike viedään referenssistä pelissä tarkistettuun versioon.
**Aloita yhdestä näkyvästä ongelmasta.** Esimerkiksi kilven nostossa sormien on pysyttävä kahvassa,
painon siirryttävä tukijalalle ja suojauksen näytettävä oikea-aikaiselta pelaajan kamerasta.

[AGENTS.md](../AGENTS.md) on projektin ainoa sääntötiedosto. Tämä on sen gauntlet-menettelyn työohje.
Lue [pelin nykytila](AGENT_HANDOFF.md), mallityössä myös [Blender-handoff](BLENDER_HANDOFF.md) ja
[Blender-työohje](BLENDER_WORKFLOW.md). [Hero 2.0](HERO_2_HANDOFF.md) kertoo aiemmat ratkaisut ja hylkäykset.
Tämä ohje ei edellytä valmista studiota, tiettyä agenttituotetta tai uutta maksullista videota.

## 1. Kuka tekee mitä

| Tekijä | Toimitus seuraavalle |
|---|---|
| Timo | Valitsee tavoitteen, tekee ElevenLabsissa tarvitsemansa kuvat ja videot, tallentaa ne paikallisesti ja kertoo, mikä versio kelpaa verrokiksi. |
| Codex / OpenAI | Tekee Timon pyynnöstä lähtökuvat ElevenLabsia varten sekä tarvittaessa kuvakulmat, avainasennot ja ehdotuksen videopromptiksi. |
| Pääagentti, Claude tai Codex | Rajaa työn, varmistaa aineiston, tallentaa lähtötilan, jakaa alityöt, tarkistaa tulokset itse ja päättää kierroksesta. |
| Toteutusagentti | Muokkaa nimettyä Blender-lähdettä tai animaatiokoodia. Vie mallin peliin ja tuottaa toistettavan ehdokkaan. |
| Riippumaton laatuagentti | Avaa itse verrokit ja molemmat peliversiot. Arvioi näkyvän tuloksen lukutilassa, kertoo havaintopaikat ja palauttaa päätöksen. |
| Tekninen tai pelillinen tarkistaja | Tarkistaa tarvittaessa erikseen riggauksen, kontaktit, kustannukset tai taistelun toiminnan. Pääagentti vastaa kattavuudesta. |

Claude voi hoitaa koko toteutus- ja arviointikierroksen valmiilla paikallisilla aineistoilla.
Timo hoitaa ElevenLabs-ajot. Agentti ei käytä krediittejä, tilaa uutta otosta tai lähetä aineistoa ulkopuolelle.
Jos verrokki puuttuu, kerro täsmällisesti tarvittava kuvakulma, liike ja syy. Tee sillä välin mahdolliset
lähtömittaukset ja tekniset tarkistukset. Säilytä Timon alkuperäiset tiedostot muuttumattomina.

## 2. Aloitus ja aineisto

1. Kirjaa lähtöcommit, kohtaus, hahmo, varusteet, kamera, valaistus, tavoite ja säilytettävät ominaisuudet.
   Sovi ennen mallinnusta tai koodausta, mikä näkyvä ero ratkaisee hyväksynnän. Valitse yksi ensisijainen verrokki
   kutakin arvioitavaa asiaa varten. Merkitse, mikä jää työn ulkopuolelle.
2. Etsi paikallinen kansio päätyöpuusta. Aja `git worktree list` ja tarkista polku levyllä. Tällä koneella
   se on `C:\Data\3D Kalevala\Reference pictures\Hero 2.0 reference pictures\`. Kuvat ja video eivät ole
   Gitissä. Erillinen worktree tai toinen kone ei välttämättä näe niitä. Anna aliagenteille todelliset
   absoluuttiset polut ja varmista, että ne saavat tiedostot auki.
3. Tarkista aineisto ennen työnjakoa. Katso kuvista koko siluetti ja suurenna työn kohde. Katso videosta
   liike alusta loppuun. Tunnista peittyvät kohdat, kameran liike, leikkaukset sekä mahdolliset syntetisoidun
   videon virheet, kuten vaihtuva ote tai taipuva terä. Kirjaa käyttökelpoiset vaiheet ja rajaa epäluotettavat pois.
4. Tallenna lähtöversio **ennen ensimmäistä muutosta**. Vertaa aina myös alkuperäiseen lähtöön, vaikka
   viimeisin korjaus näyttäisi paremmalta kuin edellinen kierros. Pidä parhaiten toimiva versio palautettavissa.

### Hero 2.0:n paikalliset verrokit

| Tiedosto | Mitä siitä arvioidaan |
|---|---|
| `Kalevala-Inspired Iron Age Finnish Warrior New Refepic.png` | Hahmon tunnistettavuus, mittasuhteet, materiaalit ja kuluneisuus |
| `Kalevala Warrior Front View Reference.png` | Hartialinja, vaatteen väljyys ja varusteiden paikat |
| `Kalevala Iron Age Warrior Side Profile-2.png` | Vartalon syvyys, helma, painolinja ja huotran kulma |
| `Kalevala warrior rear view turnaround-1.png` | Pelaajan tavallisimmin näkemä takaosa, hiukset ja selkävarusteet |
| `Finnish Kalevala Warrior Portrait.png` | Kasvojen rakenne, katse, parta ja hiusraja |
| `Kalevala shield, sword, and scabbard sheet.png` | Varusteiden rakenne, ote ja kiinnitykset |
| `Finnish Iron Age Warrior in Low Guard.png` | Lähtöasento, käsien suhde vartaloon ja tukijalat |
| `Hero 2.0 - Shield raise and recovery - Seedance 2.5.mp4` | Kilven rata, vartalon osallistuminen, liikkeen vaiheet ja palautus |

Kuvat eivät ole mittapiirustuksia. Ristiriidassa käytä kasvoihin potrettia, varusteisiin rakennekuvaa ja
liikkeeseen käyttökelpoista videojaksoa. Tarkista fyysiset mitat mallista ja pelillinen ajoitus koodista.
Älä käytä viitekuvia suoraan tekstuureina. Pohjan soturille tai toiselle hahmolle valitaan omat ulkonäkökuvat.
Sankarin kuva voi ohjata materiaalien laatua ja aikakautta ilman että kasvot ja vaatetus toistuvat kaikilla.

### Kun tarvitaan uusi verrokki

Codexille annetaan hahmon tunnistekuva, varusteet, katselusuunta ja haluttu asento. Pidä samat kasvot,
mittasuhteet ja aseiden kätisyys kuvasta toiseen. Liikettä varten tee ensin selkeä kokovartalokuva, jossa
molemmat jalkaterät, terän kärki ja kilven reuna näkyvät. Timo voi käyttää sitä ElevenLabsissa.
Yhdessä lyhyessä otoksessa yksi toiminto, kiinteä kamera, tasainen valaistus, alku- ja loppuasento näkyvissä.
Valitse suunta, jossa ongelma näkyy. Esimerkiksi kilven takana oleva ote tarvitsee sivu- tai takaviiston kuvan.
Käytä jo olemassa olevaa otosta niin pitkälle kuin sen näkyvyys riittää.

## 3. Vertailuaineisto, jonka laatuagentti pystyy avaamaan

Käytä esimerkiksi paikallista kansiota `assets-src/cards/<kohde>/<kierros>/`. Tarkista Git-tila ennen
viimeistelyä. Pidä koerenderit, videot ja väliaikaiset testisivut poissa commitista. Erota lähtöversio A,
ehdokas B ja referenssi R omiin alikansioihinsa. Älä korvaa vanhaa kierrosta uuden viennin yhteydessä.

- **Toistotiedot**. Kirjaa A:n commit, B:n commit tai työpuu ja kierros, tiedostopolut, kohtauksen URL,
  siemen tai lähtötila, varustus, kameran paikka ja suunta, kuvasuhde, resoluutio, sää, kellonaika,
  syötteet ja niiden ajat. Merkitse, mikä on Blender-renderi ja mikä pelikuva.
- **Malli**. Kuvaa A ja B samalla rajauksella edestä, sivulta, takaa ja viistosta sekä työn kohde läheltä.
  Ota lisäksi normaali pelikuva sekä kirkkaassa että varjossa. Näytä myös asento, jossa ongelma on pahin.
- **Liike**. Tallenna sama tapahtuma A:sta ja B:stä normaalinopeudella sekä ruutuina. Säilytä lähtöhetki,
  kesto, aikaleimat ja hidastuskerroin. Näytä koko vartalo sivuviistosta ja tavallisesta pelikamerasta.
  Ota lähikuva otteesta tai jalasta, jos se peittyy. Älä muuta sekä mallia että liikettä samassa A/B-kokeessa.
- **Peliversio**. `hero=1` vaihtaa vanhaan malliin. Se ei palauta aiempaa animaatiokoodia.
  Kun liike muuttuu, tallenna A ennen muutosta tai aja lähtöcommit erillisessä työpuussa samalla mallilla.
  Tarkista ensin, että molemmissa näkyvät odotetut osat eivätkä latausvirheet ole vaihtaneet varamalliin.

### Video myös agentille, joka lukee vain kuvia

Pääagentti tai aineiston valmistelija tekee videosta aikajärjestyksessä olevan kuvasarjan. Käytä paikallista
videolukijaa, esimerkiksi Blenderin videosekvenssieditoria tai FFmpeg-ohjelmaa. Säilytä lähteen resoluutio
ja kuvasuhde. Alla on valinnainen PowerShell-esimerkki, jos `ffmpeg` löytyy. Aja uudessa tyhjässä
kierroskansiossa. Vaihda syöte ja tuloskansio erikseen R:lle, A:lle ja B:lle.

```powershell
$video = 'C:\Data\3D Kalevala\Reference pictures\Hero 2.0 reference pictures\Hero 2.0 - Shield raise and recovery - Seedance 2.5.mp4'
$ffmpeg = (Get-Command ffmpeg -ErrorAction Stop).Source
New-Item -ItemType Directory -Path 'R' -ErrorAction Stop | Out-Null
& $ffmpeg -n -i $video -an -vf 'showinfo' -fps_mode passthrough -start_number 0 'R/frame-%05d.png' 2> 'R/times.txt'
if ($LASTEXITCODE -ne 0) { throw 'Tarkista R/times.txt ennen arviointia.' }
Select-String -Path 'R/times.txt' -Pattern 'pts_time:'
```

`showinfo`-lokin `n` vastaa nollasta alkavaa tiedostonumeroa ja `pts_time` kuvan esitysaikaa sekunteina.
Tarkista ensimmäinen ja viimeinen ruutu sekä lukumäärä. Muuttuvalla kuvataajuudella käytä esitysaikoja.
Blenderissä sovita näkymän kuvataajuus lähteeseen ja tarkista kesto. Jos tarkat ajat eivät ole saatavilla,
merkitse epävarmuus. Vältä interpoloituja väliruutuja ja videon vientiä ulkopuoliseen palveluun.

Aloita koko otoksen yleissarjalla, esimerkiksi kuva 0,25 sekunnin välein sekä viimeinen ruutu.
Avaa sitten nopean vaiheen **kaikki alkuperäiset ruudut** ja muutama ruutu sen kummaltakin puolelta.
Kohdista R, A ja B tapahtumien mukaan. Kirjaa jokaiselle vaiheelle erikseen R:n aikaleima, A:n ja B:n
aika syötteestä sekä näkyvä ero. Säilytä myös todelliset kestot, jotta vaiheistus ei peitä viivettä.
Jos otteessa ei näy osumaa, merkitse se ja arvioi osumareaktio pelitilanteessa erikseen.

Laatuagentti avaa kuvasarjan itse. Jos se näkee vain pysäytyskuvia, se voi arvioida asennot ja näkyvät
siirtymät. Pääagentti tai toinen arvioija tarkistaa lisäksi liikkeen jatkuvuuden normaalinopeudella.
Jos kukaan ei voi toistaa liikettä, sujuvuus jää tarkistamatta. Pelkkä videon nimi, tekijän selostus tai
yksi onnistunut loppuasento ei riitä hyväksyntään.

## 4. Yksi gauntlet-kierros

1. **Pääagentti** nimeää hyväksymiskriteerit, vertailut, tiedostojen omistajat ja testit ennen toteutusta.
   Jaa riippumattomat työt eri agenteille. Anna yhdelle tekijälle vastuu yhteisen GLB:n lopullisesta viennistä.
2. **Toteuttaja** avaa verrokit, korjaa rajatun ongelman ja toimittaa ehdokkaan sekä toisto-ohjeen.
   Blender-työssä tarkista myös peliin vietävä GLB uudelleentuonnin jälkeen. Koodiliikkeessä käytä pelin
   oikeaa hahmoa, luurankoa ja päivitystä. Pelkkä irrallinen Blender-leike ei osoita koodiliikkeen laatua.
3. **Pääagentti** varmistaa, että B todella latautui. Anna erilliselle arvioijalle R, A ja B,
   hyväksymiskriteerit sekä toisto-ohje. Jätä tekijän itsearvio pois. Arvioija ei muuta toteutusta.
4. **Laatuagentti** toimittaa alla olevan arvion. Havainnon pitää paikantua kuvaan, aikaan tai
   toistettavaan pelitilanteeseen. Tekninen tarkistaja mittaa epäselvät kontaktit ja ajoituksen.
5. **Pääagentti** toistaa itse ratkaisevan tilanteen, tarkistaa kuvat, testit ja selaimen. Jos arviot
   eroavat, toista ongelmakohta samasta suunnasta tai ota lisäkulma. Ratkaise havaintojen perusteella.
6. **Korjaus**. Palauta toteuttajalle enintään kolme tärkeintä korjausta sekä jo toimivat asiat,
   jotka on säilytettävä. Tee uusi B ja tarkista uudelleen myös aiemmin hyväksytyt kohdat.
   Jos aineisto puuttuu, korjaa ensin aineisto. Älä arvaa mallivirhettä.
7. **Päätös**. Ensimmäisen työjakson suositus on lähtöarvio ja enintään kolme korjauskierrosta.
   Jos sama vika toistuu, selvitä onko syy mallissa, luupainoissa, kiinnityksessä, animaatiossa vai kamerassa.
   Vaihda menetelmää tarvittaessa. Kierrosraja ei merkitse hyväksyntää. Noudata AGENTS.md:n kiintiöohjetta.

Jos erillistä aliagenttia ei ole käytössä, tee arviointipaketti toiselle Claude- tai Codex-istunnolle.
Kirjaa oma tarkistus omaksi tarkistukseksi. Riippumaton arvio jää avoimeksi, kunnes toinen arvioija tekee sen.
Molemmat agentit voivat käyttää oman ympäristönsä tiedosto-, kuva- ja selaintyökaluja.

## 5. Millä perusteella työ hyväksytään

Anna jokaiselle olennaiselle riville A:n ja B:n erilliset pisteet sekä perustelu. Valitse ennen työtä
ne rivit, joilla haetaan parannusta. Merkitse muut soveltuvat rivit säilytettäviksi.

| Arvioitava asia | Mallissa | Liikkeessä |
|---|---|---|
| Siluetti | Mittasuhteet, aikakausi, erot hahmojen välillä | Asennon ja hyökkäyssuunnan luettavuus |
| Anatomia | Hartiat, kyynärpäät, ranteet, sormet | Nivelten liikeradat, tukijalka ja painonsiirto |
| Materiaali ja massa | Villa, iho, puu, nahka ja metalli eri valoissa | Aloitus, kiihtyminen, jarrutus ja jälkiliike |
| Kontaktit | Kahva, hihna, huotra, vaatekerrokset | Otteen pitävyys, jalkojen luisto ja läpäisyt |
| Referenssin keskeinen piirre | Tunnistettavuus, muoto ja yksityiskohtien mittakaava | Vaiheiden järjestys, liikerata ja rytmi |
| Pelikuva | Siluetti ja materiaalit normaalietäisyydeltä | Ohjausvaste, osumapalaute ja siirtymät |

**Asteikko**. 1 = selvästi rikki, 2 = häiritsevä virhe pelissä, 3 = toimiva mutta näkyvästi vajaa,
4 = uskottava pelissä pienin poikkeamin, 5 = tavoite täyttyy myös tarkastelukuvissa.
Merkitse erikseen **ei sovellu** ja **ei nähty**. Älä anna pisteitä puuttuvalle näytölle.

- **Hyväksy** kun sovitut ehdot täyttyvät, tavoiterivit paranevat sovittuun tasoon
  (suositus 4/5), säilytettävät ominaisuudet eivät heikkene ja tekniset tarkistukset läpäistään.
- **Palauta** kun havaittu puute rikkoo ehtoja. Kahvan irtoaminen, väärä osumahetki, katoava varuste
  tai selvä uusi läpäisy estävät hyväksynnän korkeasta keskiarvosta riippumatta.
- **Näyttö puuttuu** kun olennainen verrokki, kuvakulma, toisto tai mittaus puuttuu.
  Kerro täsmälleen mitä tarvitaan. Älä ilmoita tätä hyväksytyksi tai toteutuksen virheeksi.

### Tekninen ja pelillinen tarkistus

- Noudata [Blenderin vientiä ja tarkistuksia](BLENDER_WORKFLOW.md#vienti). Mittaa tarvittaessa
  kahvan ja kämmenen välimatka, tukijalan siirtymä maakontaktissa ja pahin läpäisy koko liikkeestä.
  Ilmoita yksikkö ja huonoin ruutu. Tarkista peittyvät pinnat myös vastakkaiselta puolelta.
- Tarkista tavallinen pelinopeus, hidastus, toistuva syöte, keskeytys ja siirtymä seuraavaan toimintaan.
  Vertaa tapahtuma-aikoja simulaation kellosta. Videon ruutuaika ei yksin kerro torjunnan aktivoitumista.
  Kokeile yhteisen koodin muutokset myös toisella varustuksella ja vastustajalla.
- Testaa oikea kohtaus AGENTS.md:n selaimella. Tarkista ohjaus, konsoli, lataus ja näkyvät varamallit.
  Mittaa A ja B samalla koneella ja asetuksilla. Esimerkiksi 1,5 s lämmittely ja 300 ruutuväliä,
  keskimääräinen FPS ja ruutuvälin p95 millisekunteina. Tavoite 60 FPS. Kirjaa kuormitus, kone ja resoluutio.
  60 FPS:n katto voi piilottaa lisäkuormaa. Raportoi myös kolmioiden, piirtojen ja latauskoon muutos.
  Usein näkyville hahmoille tee lisäksi koe usealla yhtäaikaisella hahmolla.
- Aja muutokseen liittyvät testit ja projektin tarkistukset AGENTS.md:n mukaan. Kirjaa erikseen
  tekemättä jääneet kokeet. Testien läpäisy ja visuaalinen hyväksyntä ovat eri tuloksia.

## 6. Kopioitavat tehtävät Claudelle ja Codexille

Korvaa hakasulkeet todellisilla tiedoilla. Anna aliagentille polut myös silloin, kun pääagentti
on jo nähnyt kuvat keskustelussa. Aloita jokainen kierros yksilöidystä versiosta.

### Pääagentille

```text
Johda gauntlet tehtävälle [kohde ja tavoite]. Lue AGENTS.md ja docs/3D_QUALITY_WORKFLOW.md
sekä niiden osoittamat nykytilatiedot. Käytä paikallisia verrokkeja [polut ja roolit].
Rajaus [muutettavat asiat]. Säilytä [pelisäännöt, ajoitukset, mallit]. Tavoitekriteerit [lista].
Tallenna lähtötilanne [kohtaus, syötteet, kamera]. Jaa toteutus ja riippumaton arvio eri agenteille.
Varmista aineiston aukeaminen molemmilla. Toista itse ratkaisevat kokeet. Palauta puutteet
korjattaviksi, kirjaa päätökset ja raportoi Timolle mitä pelissä näkyy. Ei ElevenLabs-ajoja.
```

### Toteuttajalle

```text
Toteuta vain [muutos] tiedostoissa [polut]. Avaa [verrokit] ja lähtöversio [A].
Säilytä [ominaisuudet]. Edellisen kierroksen havainnot [enintään kolme ja niiden toisto].
Toimita [B ja kierrostunnus], kuvat samoista suunnista, liikkeestä toisto ja aikaleimat,
tekniset mittaukset, testitulokset ja epävarmuudet. Älä korvaa A:ta tai toisen agentin työtä.
Kerro millä versiolla ehdokas voidaan toistaa. Pääagentti hoitaa yhteisen viennin ja viimeistelyn.
```

### Riippumattomalle laatuagentille

```text
Tee lukutilassa riippumaton arvio. Älä muokkaa toteutusta. Lue docs/3D_QUALITY_WORKFLOW.md.
Kohde [tavoite]. Tavoiterivit ja säilytettävät asiat [lista]. R [absoluuttiset lähdepolut,
kunkin tarkoitus ja epäluotettavat kohdat]. A [lähtöversio ja polut]. B [kierros ja polut].
Toisto [URL, kamera, varusteet, syötteet, ajat]. Avaa itse R, A ja B. Kerro mitä todella näit.
Katso ensin pelietäisyydeltä, sitten läheltä. Liikkeestä tarkista normaalinopeus ja avainvaiheet
ruutuina. Jos et voi avata videota, käytä [ruutusarja ja aikaloki] ja nimeä puuttuva näyttö.
Pisteytä olennaiset rivit A ja B erikseen. Paikanna erot kuvaan tai ruutuun. Anna päätös,
enintään kolme tärkeintä korjausta sekä jo toimivat asiat, joita ei saa menettää.
```

### Arvioijan vastaus ja kierroksen kirjaus

```text
Kohde / kierros / arvioija / A ja B:
Avatut R-, A- ja B-tiedostot ja katsottu aikaväli:
Katselutapa ja puuttuva näyttö:
Kriteeri | A / 5 | B / 5 | R:n havainto | A/B-kuva tai aika | vaikutus pelissä
Päätös: HYVÄKSY / PALAUTA / NÄYTTÖ PUUTTUU
Korjaukset tärkeysjärjestyksessä (0–3), kunkin uusintakoe:
Säilytettävät onnistumiset:
Pääagentti täydentää: oma toisto, mittaukset, testit, ratkaisu ja seuraava tehtävä.
```

Säilytä kierroskohtaiset arviot työaineiston mukana. Kirjaa soveltuvaan handoffiin vain jatkoa ohjaava
hylkäys ja syy, hyväksytty ratkaisu, jäljellä oleva riski sekä yksi seuraava työ. Tulos on toistettavissa,
kun toinen agentti tietää lähtöversion, verrokit, syötteet, kameran ja odotetun havainnon.

## 7. Ensimmäinen sovellus – kilven nosto ja palautus

Tämä on esimerkkitoimeksianto, ei tehty testi. Käytä samaa menettelyä myöhemmin muille liikkeille.

- **R**. Avaa Low Guard, varustearkki ja Shield raise and recovery -video yllä olevasta kansiosta.
  Etsi videosta lähtö, nousun alku, suoja-asento, mahdollinen kontakti, lasku ja palautus.
  Kirjaa todelliset aikaleimat. Erottele kilven, kyynärpään, hartian, rintakehän, lantion ja jalkojen liike.
- **A ja B**. Miessankari oletusmallilla, miekka ja kilpi, sama vastustaja ja etäisyys.
  Kotipihalla `?scene=yard&hour=14&weather=clear` tarkista varusteet näppäimellä 1.
  Tee varsinainen torjunta taistelussa, esimerkiksi `?scene=ambush&hour=14&weather=clear`.
  Rauhassa torjuntapainike toimii käyttönäppäimenä. Kirjaa sama lähtötilanne ja vihollisen toiminta.
- **Kokeet**. Pidä K pohjassa sekunti ilman osumaa ja vapauta. Toista lyhyellä painalluksella,
  liikkeessä ja osumaa vastaan. Tarkista myös toistuva nosto sekä vapautuksesta suoraan lyöntiin siirtyminen.
  Käytä samaa syöteajoitusta A:ssa ja B:ssä. Ota sivuviisto kokovartalokuva, takakuva ja näkymä kahvan puolelta.
- **Säilytä**. Tarkista nykyarvot [combat.ts](../src/combat.ts)-tiedostosta. Pohjassa `2d1eabd`
  `BLOCK_RAISE.sword_shield` on 0,086 s ja `BLOCK_RAISE_DONE` 0,85. Asennon laskennallinen
  lähestyminen on siis 85 % noin viidessä ruutuvälissä 60 FPS:llä. `parryWindow` on erillinen 0,2 s.
  Tarkista myös [asennon valinta](../src/engine/animate.ts) ja [hahmon liike](../src/fighter.ts).
  Mittaa ensimmäiset 150 ms ruuduittain. Älä päättele torjunnan voimaantuloa kilven korkeudesta.
- **Hyväksy kun** painonsiirto ja liikerata ovat uskottavampia myös pelinopeudella, kahva pysyy kädessä,
  tukijalka pitää, kilpi ei kulje kasvojen läpi, palautus ei napsahda ja pelaajan ohjausvaste säilyy.
  Samoilla ajoitetuilla syötteillä osuma, torjunta ja täsmätorjunta ratkeavat kuten A:ssa.
  Arvioi havaittavat erot rivikohtaisesti. Yhteinen muutos testataan myös kilvettömällä ja keihäällä.
  Jos parempi liike vaatisi taistelun ajoitusten muuttamista, kirjaa se erilliseksi pelisuunnittelupäätökseksi.

## 8. Vaatteet muille hahmoille

Hero 2.0 pelissä kertoo **laadun tason** (kankaan mittakaava, laskosten syvyys, koristeen terävyys, vaste valoon).
Hahmon oma kuva kertoo **ulkonäön** (leikkaus, värit, koristeet). Laatuagentti saa molemmat, eikä sankarin asua kopioida.
Hahmokohtaista videota ei tarvita: helman ja laskosten käytös arvioidaan pelin omista asennoista.

- **Asennot koodista.** Pelin asennot syntyvät `fighter.ts`:ssä, joten Blenderin lepoasento ei paljasta läpäisyjä.
  Vie luiden muunnokset väliaikaisella Vitest-testillä (`Fighter.animate`, `matrixWorld · boneInverse`) ja laske vaatteen
  pinta niillä: valmius, torjunta, iskut sekä kahdeksan kävelyn ja juoksun vaihetta.
- **Helma ja housut.** Reisi ei saa puhjeta helmasta. Helman etuosa seuraa reittä, ja housunlahje kapenee helman alla.
  Piiloon jäävä kangas jätetään pois tai omaan solmuunsa sen sijaan, että kerrokset pidetään millien päässä toisistaan.
- **Laskokset.** Villa: syvät laskokset vyön alta, jotka levenevät alaspäin. Rengaspaita: raskas, joten vain harvoja
  leveitä pystylaskoksia. Molemmat pussittavat vyön yläpuolella, koska vyö kannattaa osan painosta lanteilla.
- **Kuvion mittakaava.** UV pinnan todellisen matkan mukaan, ei heijastuksena vartalon ympäri. Venymä mitataan
  jokaisesta neliöstä, hartiat erikseen. Sauma kylkeen, kainaloon tai hihan juureen.
- **Metalli.** `fighter.ts` antaa ympäristöheijastuksen vain, kun `metalness > 0.5`. Kaukaa näkyy tekstuurin
  keskiarvo: mustat reiät tummentavat koko pinnan, joten mittaa myös keskikirkkaus.
- **Näyttö.** Aurinko, varjo ja vastavalo, lähikuvat hartiasta, vyöstä ja helmasta sekä kuva taistelukameran etäisyydeltä.
- **Olkapää.** Yli 120 asteen nosto yhdessä nivelessä kuroo hihan kiinni. Vaatteen apuluu `upper_arm_half_*` (peli kääntää
  sen puolet olkavarren liikkeestä) jakaa taitteen. Hartiaviitan sivuille samat painot kuin hihalle.
- **Hame ja kädet.** Käsien uppoaminen hameeseen korjataan pelin asennossa, ei kankaassa.
- **Kuvaus.** Kirjoita GLB kerran kierroksen lopuksi: jokainen kirjoitus lataa pelisivun uudelleen ja katkaisee kuvasarjan.
- **Vanha varuste uudelleen tehtynä** (kontti, soljet): vertaa myös pinnan materiaalia vanhaan, ei vain muotoa.
- **Osista koottu hahmo.** Jos peli värjää tai riisuu osia nimen mukaan, vaihda verkko samaan GLB:hen (`glb_splice.py`). Pidä kangaskartta
  harmaana ja yhtä kirkkaana kuin vanha, niin kaikki asut toimivat. Kuvaa myös riisuttu asu.
- **Asennot pelikoodista.** Tarkista koodista, mitä lyöntejä ja liikkeitä hahmo käyttää, ennen kuin korjaat asentoa, jota ei nähdä.
