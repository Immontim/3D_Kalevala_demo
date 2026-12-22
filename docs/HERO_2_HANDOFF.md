# Hero 2.0 – jatko Claudelle ja Codexille

## Nykytila

2026-12-22 · pohja `origin/main` `a6fab67` · `codex/hero-shield` · v10.04.00.
Toteutus on tämän tiedoston lisännyt commit (`git log -1 --diff-filter=A -- docs/HERO_2_HANDOFF.md`).
Tarkista merge ennen jatkoa ajamalla `git fetch origin` ja `git merge-base --is-ancestor <commit> origin/main`.

- **Koodi ja malli valmiit.** Pilotti kattaa yhden kilven. Pelin kytkentä ja osumat [pelihandoffissa](AGENT_HANDOFF.md),
  mitat ja vienti [Blender-handoffissa](BLENDER_HANDOFF.md). Alkuperäinen hahmotiedosto on ennallaan.
- **Deployattu** ei. Omistaja avaa ja yhdistää PR:n.
- **Käsin testattu** Codexin sisäisessä selaimessa Windowsissa, ei omistajan pelitestissä.
  Vertaa `?scene=yard&hour=14&weather=clear` ja samaa osoitetta lisäyksellä `&heroShield=2`.
  Valitse miessankarille miekka ja kilpi. Pihalla näkyy selkä, `?scene=ambush&heroShield=2` näyttää käden.
  K nostaa kilven. Parametri koskee kyseistä 3D-latausta.
- **Tarkistukset** `bun install --frozen-lockfile`, `bun run test --maxWorkers=4` (1 023/1 023),
  `bunx tsc --noEmit`, `bun run lint`, `bun run build` OK. Vite varoittaa suuresta 3D-paketista.
  `bun run dev --host 127.0.0.1 --port 5194` ja Three.js:n tarkistuskuvat OK, ei konsolivirheitä.
  Torjunta, kahva ja vauriovaihe 3 nähty erillisessä tarkistusnäkymässä oikealla Fighterilla.
  Nuolitesti kattaa myös hajoamisen. Taistelua rikkoutumiseen asti ei pelattu.

## Mitä vertailu osoitti

Käytä päätyöpuun paikallista kansiota `Reference pictures/Hero 2.0 reference pictures/` (ei Gitissä).
Master on `Kalevala-Inspired Iron Age Finnish Warrior New Refepic.png`. Varusteiden rakenne näkyy kuvassa
`Kalevala shield, sword, and scabbard sheet.png`. Low Guard ja viiden sekunnin Shield raise and recovery -video
ovat liikkeen verrokit. Kuvakulmat eivät ole mittapiirustuksia. Referenssejä ei käytetty tekstuureina.

1. Ensimmäinen GLB hylättiin. Boolean jätti tyhjän materiaalipaikan ja maali puuttui, vaikka primitiivejä oli viisi.
   Uudelleentuonti tarkistaa materiaalien lisäksi värin, normaalin ja karheuden karttojen lukumäärän.
2. Katselmoinnissa kupura kiilsi liian kirkkaana ja takapuu oli vaalea. Tummennus, karheus ja nahan jatkosaumat
   paransivat vastaavuutta. Viisteiden ja niittien keventäminen laski kolmiot 17 584:stä 7 928:aan.
3. Nuolisäde läpäisi lankkusauman. Viisteen alla on nyt 0,1 mm limitys ja kaikilla kuudella saumalla testi.

Pihalla 1280 × 720, 1,5 s lämmittely ja 300 requestAnimationFrame-väliä paikallaan.
Vanha 59,80 FPS, uusi 60,00 FPS, molempien 95. persentiili 17,10 ms. Ensimmäinen valikkoon jäänyt ajo hylättiin.
Yhden kilven erillispiirto 4 → 5 piirtokutsua ja 532 → 7 928 kolmiota. Mittaus ei kerro GPU:n vapaata kapasiteettia.
Vanhaa läppäriä tai usean kilven yhtäaikaista hajoamista ei mitattu. Väliaikaiset tarkistussivut eivät kuulu peliin.

## Päätökset ja rajat

- Säilytä vanha vertailu. Nykyisen käden peukalo jää koholle kahvan takana. Koko liikkeen sormikontakteja ei varmennettu.
- Myöhemmin omaan instanssiin avattava pelinsisäinen hahmo-, animaatio- ja laulustudio. Kaikkia lauluja voi toistaa
  rajattomasti myös tulevilla oikeilla lauluraidoilla. [Tiekartta ja hyväksymiskoe](ROADMAP.md#hero-20).
- Älä vielä toteuta studiota, uudista muuta hahmoa, vaihda oletuskilpeä tai tilaa uusia maksullisia videoita.

## Seuraava tehtävä

Vertaa vanhaa ja uutta kilpeä peliläppärillä samassa pihassa ja torjunnassa. Kirjaa FPS sekä se, häiritseekö
leveämpi kilpi näkyvyyttä tai muuttaako nuolisuoja peliä liikaa. Käytä tulosta seuraavan varustepilotin päätökseen.
