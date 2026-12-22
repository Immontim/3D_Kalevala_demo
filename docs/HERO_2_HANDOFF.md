# Hero 2.0 – jatko Claudelle ja Codexille

## Nykytila

2026-12-22 · pohja `origin/main` `9c85861` · `codex/hero-gear` · v10.05.00.
Toteutus on tämän handoffin commit (`git log -1 -- docs/HERO_2_HANDOFF.md`).
Tarkista merge ennen jatkoa ajamalla `git fetch origin` ja `git merge-base --is-ancestor <commit> origin/main`.

- **Koodi ja mallit valmiit.** [Pelikytkentä](AGENT_HANDOFF.md), [mitat ja vienti](BLENDER_HANDOFF.md).
  Alkuperäinen hahmotiedosto säilyy. Taivaanraudalla on oma miekka. Vanhan vartalon C_Metal ja C_Leather
  piilotetaan yhdessä vain jos molemmat löytyvät. Tarkista tämä riippuvuus ennen vartalon vaihtamista.
- **Deployattu** ei. Omistaja avaa ja yhdistää PR:n.
- **Käsin testattu** Codexin sisäisessä selaimessa Windowsissa. Omistaja hyväksyi kilven, muu varustus arvioimatta.
  Vertaa miessankaria miekalla ja kilvellä `?scene=yard&hour=14&weather=clear&heroShield=2` ja vaihda
  viimeiseksi parametriksi `heroGear=2`. Paina 1. Kokeile myös `?scene=ambush&heroGear=2`.
- **Tarkistukset** `bun install --frozen-lockfile`, `bun run test --maxWorkers=4` (1 039/1 039),
  `bunx tsc --noEmit`, `bun run lint`, `bun run build` OK. Vite varoittaa suuresta 3D-paketista.
  `bun run dev --host 127.0.0.1 --port 5196`, ei konsolivirheitä. Tilapäinen selaintesti kaatoi väijytyksen
  vihollisen killActor-kutsulla. Vanha ja uusi kilpi kädessä → 1 selkään → 1 käteen, K poimi kerran.
  Erämaa ja Harju ilman kilpeä myös vedon jälkeen. Koko taistelua tai rikkoutumista ei pelattu käsin.

## Mitä vertailu osoitti

Käytä päätyöpuun paikallista kansiota `Reference pictures/Hero 2.0 reference pictures/` (ei Gitissä).
Master on `Kalevala-Inspired Iron Age Finnish Warrior New Refepic.png`. Varusteiden rakenne näkyy kuvassa
`Kalevala shield, sword, and scabbard sheet.png`. Low Guard ja viiden sekunnin Shield raise and recovery -video
ovat liikkeen verrokit. Kuvakulmat eivät ole mittapiirustuksia. Referenssejä ei käytetty tekstuureina.

- Hylättiin vaalea nahka, venynyt reunakuvio ja alkuperäinen huotrakiinnitys, jossa väistin upposi vyöhön.
  Vyön reiät ja ripustin lisättiin. Siirto lantiossa 35 mm vasemmalle ja 17,5 mm eteen sekä paikallinen
  90° Z-kierto. Blenderin pintatestissä miekka ei enää leikkaa vyötä, huotra koskee ripustimeen.
- Three.js-lähikuvissa lepo, kävelyasento taivaanraudalla ja valmius rengaspaidassa. Hihansuu käy lähellä
  väistintä. Koko liikerataa ei tarkistettu. Älä oleta sormien tai vaatteen osuvan oikein joka asennossa.
- Kotipiha 1280 × 720, 1,5 s lämmittely, 300 ruutuväliä paikallaan. Pelkkä uusi kilpi ja koko varustus
  kumpikin 60,00 FPS, p95 17,00 ja 17,10 ms. Ei osoita GPU:n vapaata kapasiteettia. Läppäri mittaamatta.
- Säilytä kilven saumatesti. Aiemmin nuoli pääsi lankkujen välistä, nyt limitys 0,1 mm.

## Päätökset ja rajat

- Säilytä vanha vertailu. Nykyisen käden peukalo jää koholle kahvan takana. Koko liikkeen sormikontakteja ei varmennettu.
- Myöhemmin omaan instanssiin avattava pelinsisäinen hahmo-, animaatio- ja laulustudio. Kaikkia lauluja voi toistaa
  rajattomasti myös tulevilla oikeilla lauluraidoilla. [Tiekartta ja hyväksymiskoe](ROADMAP.md#hero-20).
- Älä vielä toteuta studiota, uudista muuta hahmoa, vaihda oletuskilpeä tai tilaa uusia maksullisia videoita.

## Seuraava tehtävä

Arvioi koko varustus peliläppärillä samoissa kohtauksissa. Kirjaa FPS, vyön ja hihan mahdolliset
leikkaukset sekä se, erottuuko muutos pelietäisyydeltä. Käytä tulosta tunikan sovituksen pohjana.
