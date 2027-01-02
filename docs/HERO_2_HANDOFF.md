# Hero 2.0 – jatko Claudelle ja Codexille

[3D-laadun työnkulku](3D_QUALITY_WORKFLOW.md) sisältää paikallisen referenssiluettelon,
gauntlet-kierroksen tehtäväpohjat ja kilpitorjunnan vertailukokeen. Timo tekee ElevenLabs-ajot.

## Nykytila

2026-12-23 · tarkistettu päähaarasta `2d1eabd`. Miessankarin oletusmalli ja
kasvojen latauksen uusintayritys ovat päähaarassa. Vertailuvalinnat ja varamalli kuvataan
[pelin handoffissa](AGENT_HANDOFF.md). Tarkista ennen arviointia, että odotettu pää näkyy.

- **Koodi ja mallit valmiit.** [Pelikytkentä](AGENT_HANDOFF.md), [mitat ja vienti](BLENDER_HANDOFF.md).
  Alkuperäinen hahmotiedosto säilyy. Taivaanraudalla on oma miekka. Vanhan vartalon C_Metal ja C_Leather
  piilotetaan yhdessä vain jos molemmat löytyvät. Tarkista tämä riippuvuus ennen vartalon vaihtamista.
- **Julkaisu** Kasvomalli varmistettu GitHub Pagesista. Viimeisintä julkaisua ei tarkistettu tässä dokumenttityössä.
- **Käsin testattu** Codexin sisäisessä selaimessa Windowsissa. Timo havaitsi koepelissä vanhan pään
  uudella vartalolla. Tarkka syy jäi avoimeksi. Vertailuvalinta `heroBody=2` näyttää tämän yhdistelmän tarkoituksella.
  Kotipiha `?scene=yard` (uusi oletus) ja `?scene=yard&hero=1` (alkuperäinen), asevalinta 1.
  Molemmat 60 FPS pelin mittarilla. Karttasiirtymät reittitesteissä. Vanha vaate jää panssarin alle osakohtaisesti.
- **Oletusvaihdon tarkistukset** `bun run test --maxWorkers=4` (1 079/1 079),
  `bunx tsc --noEmit`, `bun run lint`, `bun run build` OK. Vite varoittaa suuresta 3D-paketista.
  `bun run dev --host 127.0.0.1 --port 5198`, ei konsolivirheitä. Aiemmassa Fighter-näkymässä
  kasvot rinnakkain, kypärä ja rengaspaita. Koko taistelua tai kaikkia varusteyhdistelmiä ei pelattu.

## Mitä vertailu osoitti

Käytä päätyöpuun paikallista kansiota `Reference pictures/Hero 2.0 reference pictures/` (ei Gitissä).
Master on `Kalevala-Inspired Iron Age Finnish Warrior New Refepic.png`. Varusteiden rakenne näkyy kuvassa
`Kalevala shield, sword, and scabbard sheet.png`. Low Guard ja viiden sekunnin Shield raise and recovery -video
ovat liikkeen verrokit. Kuvakulmat eivät ole mittapiirustuksia. Referenssejä ei käytetty tekstuureina.

- Hylättiin vaalea nahka, venynyt reunakuvio ja alkuperäinen huotrakiinnitys, jossa väistin upposi vyöhön.
  Vyön reiät ja ripustin lisättiin. Siirto lantiossa 35 mm vasemmalle ja 17,5 mm eteen sekä paikallinen
  90° Z-kierto. Blenderin pintatestissä miekka ei enää leikkaa vyötä, huotra koskee ripustimeen.
- Hylättiin liian selvä toimikas ja roiskeet, terävä helman takakaari, niskasta puhkeava iho,
  kengän läpi tuleva kääre ja väljä hihna. Metsätestin jälkeen vaalennettiin sinistä.
  Helma näkyi kilven läpi. Kantokiinnitys 23 mm ulos ja 0,065 rad kallistus. Testi seuraa 36 ruutua.
- Pelkkä kahvan kohdistus jätti sormet koukkuun ja peukalon väistimeen. Uusi nyrkki vaihtuu
  miekan mukana. Vanhat kädet jäävät vihollisille. Terän särmä ja käsivarren
  käänteiskinematiikka koskevat myös niitä. Ulottuvuuden raja voi muuttaa kärjen paikkaa.
- Kasvojen verrokki on `Finnish Kalevala Warrior Portrait.png`. Hylättiin hämmästynyt ilme,
  nauhamaiset suortuvat ja korvaan ulottuva parta. Viimeinen takaviisto tarkistus paljasti
  kypärän läpäisseet hiukset. Nyt uloin kerros piiloutuu ja alemmat suortuvat myötäilevät niskaa.
  Lähikuvassa parran reuna on sahalaitainen, hiukset kerroksittaiset ja ilme jäykkä. Ei ilmerigiä.
- Kasvopilotti 300 ruutuväliä 1,5 s lämmittelyn jälkeen sisäisessä selaimessa. Kotipihalla vartalo
  60,00 FPS, kasvot 59,80 FPS, väijytyksessä kasvot 60,00 FPS. Kaikissa p95 17,10 ms.
  Ruudunpäivityksen katto rajoittaa vertailua. Lisälataus 2,21 Mt vain pilotissa.
- Aiempi vartalotesti 1280 × 720, 1,5 s lämmittely, 300 ruutuväliä paikallaan. Varusteet ja vartalopilotti
  60,00 FPS, p95 17,10 ja 17,00 ms. Väijytyksessä pilotti 59,99 FPS. Läppäri mittaamatta.
  Vartalon uusia GLB-tiedostoja yhteensä 2,08 Mt. Kilven kanssa noin 68 000 kolmiota, yli hahmotavoitteen.
- Säilytä kilven saumatesti. Aiemmin nuoli pääsi lankkujen välistä, nyt limitys 0,1 mm.

## Kilpitorjunta

v10.14.00, `claude/shield-raise`. A = `d952cd4`, B = branch, sama syöte väijytyksessä ruutu ruudulta (`__game.step`).

- **Vian syy** Kahva on kaikissa kilvissä vaakasuorassa, mutta torjunnassa nyrkin kanava oli pystyssä. Nyt kämmen kääntyy
  alaspäin kahvan mukaan. Hylättiin kilven 90° kierto, koska vihollisten kilvet ovat soikeita.
- **Mitattu** Ote pysyy alle 1 mm:n päässä kanavasta. Jalan luisto A 4 cm, B alle 1,5 cm. Lantio laskee 9 cm.
  Kilpi 83 ms:ssa vähintään 76 % noususta kuten A. Vartaloon tähdätyistä koesäteistä kilpi pysäytti
  94 % (A 77 %). Päähän tähdätyistä pysähtyi 31 % (A 63 %) ja päähän osui 3 % (A 0 %), loput menivät ohi. Viholliset tähtäävät vartaloon.
- **Tempo** Videossa nosto kestää noin sekunnin. Pelissä säilytetään `BLOCK_RAISE`, joten videosta otettiin vain vaiheiden järjestys.
- **Arvio** Erillinen agentti palautti ensimmäisen ehdokkaan, koska vihollisten reisi puhkesi helmasta kyykyssä. Siksi
  `SHIELD_BRACE.oldClothes` pienentää tuennan 30 %:iin ilman uutta tunikaa. Takakantapää painuu nyt maahan.
  Korjattua versiota agentti ei arvioinut uudelleen. Normaalinopeutta ei ole arvioitu videolta.
- **Rajat** Kilpi peittää yhä silmät edestä, videossa ne näkyvät. Laskeminen heikentäisi pään nuolisuojaa.
  Osuman reaktiota kilpeen ei ole. Vihollisilla on vanha nyrkki oikeassa asennossa.

## Taisteluaskel

v10.23.00, `claude/combat-step`. A = `705b6e5`. R = `ElevenLabs_video_seedance-2-5_ sword at ready forwards_2026-12-24.mp4`
(paikallinen viitekansio). Sama syöte ruutu ruudulta A:sta ja B:stä, 30 fps.

- **R** Oikea jalka johtaa, jalat eivät ohita. Sykli noin 1,0 s: etujalka ilmassa 0,45 s ja takajalka 0,40 s.
- **Tempo** Pelin nopeuksia ei muutettu. Videon 1 s:n sykli toteutuu vain noin 0,4 m/s vauhdissa, 3,4 m/s:ssa askelia on 2,8/s.
- **Mitattu** Jalkaväli 3,4 m/s A −0,88..0,59 m (jalat ohittavat), B aina yli 0. Tukijalan luisto askelluksessa alle 1,3 cm/ruutu.
  Lantion lasku askelluksessa enintään 4 cm / 2 ruutua (A 7). Iskujen ulottuvuus eteen ± 1 cm, paitsi viillon kärki +7 cm.
  57 FPS neljän vihollisen kanssa sekä A:ssa että B:ssä.
- **Hylätyt** Kierros 1: lantio putosi 10 cm askeleella, takajalka liukui juoksuun lähtiessä, myöhäinen jälkiaskel pysähtyessä.
  Kierros 2: sivuväistön jalkaterä kääntyi pystyyn, koska päkiänousua ei ollut rajattu. Pidä jalkaterän kääntönopeus rajattuna.
- **Arvio** Erillinen agentti hyväksyi kolmannen kierroksen kuvasarjoista. Sivuväistössä johtava jalka leijuu yhä noin 0,1 s.
- **Rajat** Normaalinopeutta ei ole arvioitu. Lantio liikkuu täydessä vauhdissa vain noin 1 cm (R arviolta 5–8 cm).
  Vanha juoksu yli 6 m:ssä liukuu yhä 6–8 cm/ruutu. Kilpi-iskussa lantio laskee 5,6 cm.
- **Vapaa käsi (v10.25.01)** `FREE_ARM_WIDE` siirtää tanakan, urhon ja vanhan pohjalaisen kyynärpään ulommas. Kämmen upposi 6–13 cm, nyt irti.
  Uusi vartalo: aja `freeArm.test.ts`.
- **Kuvaus** `__game.freeze()` + `step(2)` + `setCamera` ruutua kohti; iskunappi pitää myös vapauttaa, muuten isku ei lähde.

## Pisto ja sivuisku

v10.25.00, `claude/sword-strikes`. A = `d435bb9`. R = `ElevenLabs_video_seedance-2-5_sword slash and sword stab 2026-12-24.mp4`
(paikallinen). Ruutujen jako ja lukutavoitteet: [STRIKE_ANIMATION_GOALS](STRIKE_ANIMATION_GOALS.md).

- **R** Pisto otettiin mahdollisimman tarkasti. Sivuiskusta otettiin jalat, lantio ja hartiat, miekkakäsi rakennettiin itse.
  Videon tauot jätettiin pois. Videossa johtaa vasen jalka, pelissä oikea: vertaa etu- ja takajalkaa, älä puolia.
- **Mitattu osumassa (A → B)** Pisto: kyynärpää 131 → 165°, kärki sivussa 71 → 3 cm, edessä 1,06 → 1,66 m.
  Sivuisku: terän suunta 91 → 1° ohi, kyynärpää 130 → 160°, kärki edessä 0,12 → 1,55 m, kaari 128° oikealta 74° vasemmalle.
  Takapäkiän luisto osumaan asti alle 1 cm/ruutu. 57 FPS neljän vihollisen kanssa sekä A:ssa että B:ssä.
- **Hylätyt** Kierros 1: vihollisen etujalka hyppäsi 9 cm ja takajalka leijui. Kierros 2: torjunta kesken sivuiskun heitti
  etujalan 14 cm taakse (syöksyn loppumatka katosi maalista), ja raskaissa iskuissa takajalka liukui 12–19 cm. Nyt lantio jää
  jälkeen ja laskee. Raskaan piston kumara selkä ja maahan painuva katse korjattiin vielä hyväksynnän jälkeen.
- **Arvio** Erillinen agentti hyväksyi molemmat iskut kolmannella kierroksella ja toinen naissankarin helman. Pään
  viimeistä korjausta katsoi vain pääagentti.
- **Rajat** Normaalinopeutta ei ole arvioitu. Raskas pisto ulottuu 1,55 m eli vähemmän kuin kevyt. Juoksusta lyötäessä etujalka
  ottaa vielä hitaan 11–19 cm:n korjausaskeleen. Torjunta kesken piston siirtää vapaata kättä 26 cm ruudussa. Keihäs, tikari, sauva ja
  ylälyönti ennallaan.

## Lehtikeihään pisto

v10.51.00, `claude/yhden-kaden-keihas`. R = `ElevenLabs_video_seedance-2-5_Kalevala 1h spear strike_2027-01-02.mp4` (paikallinen).
Rata `LEAF_TRACK`, asennot `LEAF_*` (`fighter.ts`). Ei A-kuvia: aiemmin aseella oli pitkän keihään kahden käden liikkeet.

- **Videon virhe, jota ei saa toistaa:** ruudut 31–68 ovat väärin, kämmen kääntyy varren ympäri. Niistä ei oteta kättä, rannetta,
  kyynärpäätä eikä ulottuvuutta. Pelissä pikkusormi on kärjen puolella joka ruudussa (testi).
- **Siksi lyhyempi:** kyynärpää jää noin 117 asteeseen. Vasen jalka johtaa, toisin kuin miekalla.
- **Gauntlet** Kierros 1 (4/5): kilpi jätti osumassa oikean puolen auki, askel liian pitkä ja syvä, varsi lähellä vasenta kättä
  torjunnassa. Kierros 2 (4,5/5) hyväksytty. Kilven yläreuna peittää osumassa kasvot edestä, videossa reuna on hieman alempana.
- Vartio `setPost(true)`: keihään perä maassa, kärki ylhäällä.

## Naissankari

v10.39.00, `claude/naissankari-2`. A = vanha jousineito, R = neljä `Finnish heroine …` -kuvaa (paikallinen viitekansio), M = miessankari.

- **Tulos** Erillinen agentti palautti kaksi kierrosta ja hyväksyi kolmannen, kasvoista varauksella: muoto 4, kasvot 3,5, hiukset ja lakki 4,5,
  vaatteet 4, kosketukset 4, tunnuspiirteet 4,5, liike 4, pelietäisyys 4.
- **Hylätyt** Miehekkäät kasvot, poskien viirut, kapea lakki, housut helman läpi juoksussa (26 mm), viitan läpi puhkeava hartia, avoin ote.
- **Liike** Samat liikkeet kuin miehellä. Varoasento, torjunta, ylälyönti, sivuisku, pisto ja juoksu verrattu pysäytyskuvista. Normaalinopeutta ei ole arvioitu.
- **Viat** Kasvot yhä hieman androgyynit, tumma läikkä vasemman sieraimen alla. Ylälyönnissä viitan etukulma jää terävänä rinnalle. Kauluksessa ohuita
  mekon siivuja lähikuvassa. Keihäskädet jäävät auki.

## Rengaspaidat

v10.40.00, `claude/sankarien-rengaspaidat`. Vertailukohta vihollisten `Pohja_mail`, hienon paidan kaulus omistajan kuvasta (vain tyyli).

- **Tulos** Erillinen agentti hyväksyi toisella kierroksella kaikki neljä arvosanalla 4 (vihollinen 4), hienot niukasti. Tavallisen kirkkaus
  noin 0,65–0,85 vihollisesta. Sen jälkeen vielä leveämpi helmanauha ja vaaleampi hieno teräs, jotka katsoi vain pääagentti.
- **Päätös** Hieno paita erotetaan hartiakauluksella ja pronssilla, ei levyolkapäillä: kaulus sopii rautakauteen ja taipuu käden mukana.
- **Hylätyt** Apuluut olkapäässä (renkaat venyivät peltilevyksi kainalossa), täysi käsivarsipaino kaulukselle (irtokieleke), liian tumma teräs.
- **Viat** Käsi pään yllä kauluksen reunasta jää pieni kärki olalle, ja kainalon renkaat kuroutuvat kuten vihollisilla. Miehen solki jää osin parran
  alle. Liikettä normaalinopeudella ei ole arvioitu.

## Päätökset ja rajat

- Säilytä vertailu. Hihan ja huotran kontakti,
  ääriasennot sekä nopeiden vaihtojen saumat tarkistamatta. Uusi nyrkki ei animoi sormia erikseen.
  Pidä molempien otteiden pää erillään raajoista myös vartalon vaihtuessa.
- Myöhemmin omaan instanssiin avattava pelinsisäinen hahmo-, animaatio- ja laulustudio, jossa vanhaa ja uutta sankaria voi verrata rinnakkain. Kaikkia lauluja voi toistaa
  rajattomasti myös tulevilla oikeilla lauluraidoilla. [Tiekartta ja hyväksymiskoe](ROADMAP.md#hero-20).
- Älä vielä toteuta studiota tai tilaa uusia maksullisia videoita. Muista hahmoista omistaja on hyväksynyt vain Pohjan
  soturien vaatteet (v10.17.00, [POHJA_WARRIORS](POHJA_WARRIORS.md#vaatteet-v101700)).

## Seuraava tehtävä

Vertaa kasvopilottia vartalopilottiin peliläppärillä kotipihalla ja väijytyksessä.
Tarkista hiusten välkyntä ja osuminen kilpeen miekanvedossa ennen torjuntaliikkeen viimeistelyä.
