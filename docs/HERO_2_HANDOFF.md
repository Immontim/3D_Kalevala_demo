# Hero 2.0 – jatko Claudelle ja Codexille

## Nykytila

2026-12-22 · pohja `origin/main` `f84f938` · `codex/hero-body` · v10.06.00.
Toteutus on tämän handoffin commit (`git log -1 -- docs/HERO_2_HANDOFF.md`).
Tarkista merge ennen jatkoa ajamalla `git fetch origin` ja `git merge-base --is-ancestor <commit> origin/main`.

- **Koodi ja mallit valmiit.** [Pelikytkentä](AGENT_HANDOFF.md), [mitat ja vienti](BLENDER_HANDOFF.md).
  Alkuperäinen hahmotiedosto säilyy. Taivaanraudalla on oma miekka. Vanhan vartalon C_Metal ja C_Leather
  piilotetaan yhdessä vain jos molemmat löytyvät. Tarkista tämä riippuvuus ennen vartalon vaihtamista.
- **Deployattu** ei. Omistaja avaa ja yhdistää PR:n.
- **Käsin testattu** Codexin sisäisessä selaimessa Windowsissa, omistajan arvio puuttuu.
  Vertaa miessankaria miekalla ja kilvellä ilman rengaspaitaa, hanskoja ja säärisuojia.
  `?scene=yard&hour=14&weather=clear&heroGear=2` ja sama viimeisellä parametrilla `heroBody=2`.
  Paina 1. Kokeile myös `?scene=ambush&heroBody=2`. Vanha vaate jää panssarin alle osakohtaisesti.
- **Tarkistukset** `bun install --frozen-lockfile`, `bun run test --maxWorkers=4` (1 043/1 043),
  `bunx tsc --noEmit`, `bun run lint`, `bun run build` OK. Vite varoittaa suuresta 3D-paketista.
  `bun run dev --host 127.0.0.1 --port 5197`, ei konsolivirheitä. Tilapäisessä Fighter-näkymässä
  lepo, kävely, torjunta, lyönnit ja ote. Koko taistelua tai kaikkia varusteyhdistelmiä ei pelattu.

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
- Kotipiha 1280 × 720, 1,5 s lämmittely, 300 ruutuväliä paikallaan. Varusteet ja vartalopilotti
  60,00 FPS, p95 17,10 ja 17,00 ms. Väijytyksessä pilotti 59,99 FPS. Läppäri mittaamatta.
  Uusia GLB-tiedostoja yhteensä 2,08 Mt. Kilven kanssa noin 68 000 kolmiota, yli hahmotavoitteen.
- Säilytä kilven saumatesti. Aiemmin nuoli pääsi lankkujen välistä, nyt limitys 0,1 mm.

## Päätökset ja rajat

- Säilytä vertailu. Pisto taivuttaa vielä rannetta, kilpikäsi on vanha. Hihan ja huotran kontakti,
  ääriasennot sekä nopeiden vaihtojen saumat tarkistamatta. Uusi nyrkki ei animoi sormia erikseen.
  Se sisältää myös pään ihon. Uusi kasvomalli vaatii molempien ihojen päivityksen tai niiden erottamisen.
- Myöhemmin omaan instanssiin avattava pelinsisäinen hahmo-, animaatio- ja laulustudio. Kaikkia lauluja voi toistaa
  rajattomasti myös tulevilla oikeilla lauluraidoilla. [Tiekartta ja hyväksymiskoe](ROADMAP.md#hero-20).
- Älä vielä toteuta studiota, uudista muuta hahmoa, vaihda oletuskilpeä tai tilaa uusia maksullisia videoita.

## Seuraava tehtävä

Tarkista vartalopilotti peliläppärillä samoissa kohtauksissa. Arvioi erityisesti näkyvätkö laskokset
metsän varjossa ja haittaako otteen vaihto. Päätä tulosten perusteella siirtymisestä kasvoihin.
