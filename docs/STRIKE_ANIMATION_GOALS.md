# Piston ja sivalluksen toteutusgoalit

Kaksi erillistä goalia [3D-laadun työnkululle](3D_QUALITY_WORKFLOW.md): ensin pisto, sitten sivallus. Kummallakin on
oma toteutus ja riippumaton arvio. R = `ElevenLabs_video_seedance-2-5_sword slash and sword stab 2026-12-24.mp4`
(1280 × 720, 24 fps, ruudut 0–144, ei Gitissä). A = `d435bb9` (v10.23.00).

## Videon ruudut vaiheittain

| Vaihe | Ruudut | Aika (s) | Käyttö |
|---|---|---|---|
| S1 sivalluksen askel ja painonsiirto | 16–27 | 0,67–1,13 | Etujalka astuu, paino etupolvelle, lantio ennen kättä |
| S2 sivalluksen kierto | 28–35 | 1,17–1,46 | **Vain alavartalo, lantio ja hartiat.** Miekkakäsi hylätty: kyynärpää koukussa, kärki painuu |
| S3 sivalluksen palautus | 55–66 | 2,29–2,75 | Vartalo nousee, kahva palaa kyljelle |
| P1 piston lataus ja lähtö | 92–97 | 3,83–4,04 | Lantio lähtee ennen kättä, kärki jo maalissa |
| P2 pisto | 98–105 | 4,08–4,38 | **Päälähde.** Jalka → lantio → hartia → käsi, käsi ja terä samalla linjalla |
| P3 piston palautus | 117–129 | 4,88–5,38 | Kärki nousee, kyynärpää koukistuu, sitten vartalo palaa |

Pois jätetään pysähdykset 36–54 ja 106–116. Sivalluksen käden ulottuvuuden verrokki on piston ruutu 104.

**Jalat rooleittain.** Videossa johtaa vasen jalka, pelin [taisteluaskeleessa](HERO_2_HANDOFF.md#taisteluaskel) oikea.
Videon etujalan liike tehdään pelin etujalalle (oikea) ja takajalan liike takajalalle (vasen). Jalkoja ei vaihdeta.

## Yhteiset ehdot

- Hyökkäysajat, osumahetki (`release * strikePoint`), kantamat, syöksyn matka ja vahingot eivät muutu.
- Liike lasketaan iskun vaiheesta, joten kevyt, raskas ja vihollisen hitaampi isku käyttävät samaa rataa.
- Nivelet lähtevät porrastetusti: jalka, lantio, hartia, käsi, terä. Videon kestoja ei kopioida.
- Sama liike sankarille (mies ja nainen), nuorelle urholle sekä Pohjan miekka- ja kirvessotureille, kilvellä ja ilman.
  Kirves sivaltaa, muttei pistä. Keihään, tikarin ja matkasauvan liike ei muutu.
- Kilven kanssa vasen käsi ei heilu vastapainona: kilpi pysyy kyljellä suojaamassa eikä leikkaa reittä.
- Tukijalan luisto enintään 1,2 cm/ruutu, lantion pystyliike enintään 4 cm/ruutu, ei terän läpäisyä omasta vartalosta.
- Keskeytys (väistö, torjunta, horjahdus, kuolema) mistä tahansa vaiheesta ei saa napsahtaa. 60 FPS -tavoite säilyy.

## Goal 1: pisto

Koko keho työntää terän suoraan maaliin. Mitat osumahetkellä, sankari ja miekka:

| Mitta | A | Tavoite |
|---|---|---|
| Kyynärpään kulma | 131° | vähintään 160° |
| Terän ja kyynärvarren kulma | 15° | enintään 15° |
| Terän pystykulma | −15° | −5…+10° |
| Terän suunta sivulle | 41° vasemmalle | enintään 8° |
| Kärjen poikkeama keskilinjasta | 71 cm | enintään 15 cm |
| Kärjen matka eteen | 1,06 m | vähintään 1,45 m |

- Kärki kulkee lähdöstä osumaan lähes suoraan eikä käy maassa tai sivulla.
- Takajalka ojentuu, kantapää nousee ja päkiä pysyy paikallaan osumaan asti. Lantio siirtyy etujalkaa kohti vähintään 8 cm.
- Miekaton vasen käsi ojentuu taakse vastapainoksi (ruudut 102–105).

## Goal 2: sivallus

Alavartalo ruuduista S1–S2, miekkakäden rata rakennetaan uudelleen. Mitat, sankari ja miekka:

| Mitta | A | Tavoite |
|---|---|---|
| Terän suunta osumahetkellä | 91° vasemmalla (ohi) | enintään 25° keskilinjasta |
| Kyynärpään kulma osumahetkellä | 130° | vähintään 155° |
| Pienin terän pystykulma etusektorissa (±60°) | −55° | vähintään −12° |
| Kärjen matka eteen osumahetkellä | 0,12 m | vähintään 1,35 m |
| Kaari | 117° oikealta 96° vasemmalle | vähintään 90° oikealta 60° vasemmalle |

- Kyynärpää aukeaa ennen kuin terä tulee eteen. Kahva kiertää kaukaa vartalosta, ei rinnan editse.
- Terä kulkee rinnan korkeudella särmä edellä. Saatossa kärki ei painu, ja vauhti jarruttaa vasta osuman jälkeen.
- Kirveen terä johtaa samaa rataa.

## Palautuminen, Blender ja hyväksyntä

- Molemmat iskut palaavat samaan taisteluvalmiuteen (`guard`) ilman pysähdystä. Peräkkäiset iskut ketjuuntuvat.
- Blenderiä käytetään vain, jos hyväksytty liike paljastaa vian mallissa (hiha, helma, ranne, ote). Silloin mallityö
  annetaan omalle agentille ja vienti tarkistetaan erikseen [Blender-työohjeen](BLENDER_WORKFLOW.md) mukaan.
- Arvioija saa R:n vaihekansiot, A:n ja B:n samat syötteet sivulta, ylhäältä, edestä ja pelikamerasta sekä goalin,
  ei toteuttajan itsearviota. Tavoiterivit vähintään 4/5. Säilytettävät: askel, torjunta, ylälyönti ja keihäs.
