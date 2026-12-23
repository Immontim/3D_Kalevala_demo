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
  miekan mukana. Vanhat kädet jäävät vihollisille ja naissankarille. Terän särmä ja käsivarren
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

## Päätökset ja rajat

- Säilytä vertailu. Pisto taivuttaa vielä rannetta, kilpikäsi on vanha. Hihan ja huotran kontakti,
  ääriasennot sekä nopeiden vaihtojen saumat tarkistamatta. Uusi nyrkki ei animoi sormia erikseen.
  Pidä molempien otteiden pää erillään raajoista myös vartalon vaihtuessa.
- Myöhemmin omaan instanssiin avattava pelinsisäinen hahmo-, animaatio- ja laulustudio, jossa vanhaa ja uutta sankaria voi verrata rinnakkain. Kaikkia lauluja voi toistaa
  rajattomasti myös tulevilla oikeilla lauluraidoilla. [Tiekartta ja hyväksymiskoe](ROADMAP.md#hero-20).
- Älä vielä toteuta studiota, uudista muuta hahmoa tai tilaa uusia maksullisia videoita.

## Seuraava tehtävä

Vertaa kasvopilottia vartalopilottiin peliläppärillä kotipihalla ja väijytyksessä.
Tarkista hiusten välkyntä ja osuminen kilpeen miekanvedossa ennen torjuntaliikkeen viimeistelyä.
