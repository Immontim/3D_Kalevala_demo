# Rotkolaakso ja karhu — integraatiosuunnitelma

Kartan mysteerilaatta `cave-rock` avaa 3D-kohtauksen, jossa rotkon pohjaa pitkin kuljetaan karhun lippaluolalle.
Tämä dokumentti on pelikoodin suunnitelma: koodia ei ole vielä tehty (2026-12-19 Codexin iso muutos oli kesken).
Mallien tila on `BLENDER_HANDOFF.md`:ssä, mitat `assets-src/blender/rotko.py`:n alussa.

## Omistajan linjaus (2026-12-19)

- Ei suljettua luolaa vaan **rotkolaakso** (esikuvat Kolvananuuro, Orinoro, Heinolan Pirunkirkko). Pohjalla polku tai
  puronuoma, jota pitkin tullaan ja lähdetään. Reunoille ei kiivetä. Luola on kallion **lippa**, joten valaistus on
  tavallinen ulkovalo.
- Puusto järeämpää ja tiheämpää kuin tavallinen kuusikko (`aarniokuusi_a/b`).
- Luolassa muinainen aarre, jota karhu vartioi. Karhun voi kaataa miekalla, keihäällä tai jousella, tai paeta.

## Kohtaus (`rotko.glb`)

- **Kuljettava alue:** pohja 8–16 m leveä ja 100–140 m pitkä, polunsuut rotkon molemmissa päissä. Maa tasainen tai
  loivasti kalteva; kapea puro (vesi koodilla) mutkittelee pohjalla ja on ylitettävissä.
- **Seinät** `rotko_seina_a|b|c` 15–15,5 m:n välein molemmille sivuille kasvot rotkoon päin, kierto ±0,05 rad ja
  sivusiirto 0–0,5 m. Kasvojen etureuna maan rajassa: a −0,47 m, b −0,24 m, c −0,42 m (paikallinen y) → kuljettavan
  alueen reuna noin 0,6 m siitä sisään. Harjat: a 18 m, b 15 m, c 11 m, lippa 13 m. Takana tasanko harjan korkeudella
  (aarniokuusia ja metsää); tasangon reuna ei saa näkyä rotkon pohjalta.
- **Lippa** `rotko_lippa` on karhun pesä (rotkon perällä tai sivulla). Kuljettava suoja paikallisesti x −5…+5,
  y 0,5…4,5. Katon korkeus: y = 4 → 1,7 m, y = 3 → 2,5 m, y = 2 → 3,4 m, y = 1 → 4,6 m, räystäs 6,5 m. Sankari mahtuu
  seisomaan y ≤ 3,8:ssa, pystyssä seisova karhu (2,3 m) y ≤ 2,8:ssa. Takaseinä y = 5.
- **Louhikko** `louhikko_a` seinien juurelle peittämään seinän ja maan saumaa (ei kuljettava).
- **Lohkareet** esteinä: törmäys a ympyrä r ≈ 1,0, b r ≈ 1,6, c r ≈ 2,4, d laatikko 1,8 × 0,8 m (puolimitat).
- **Aarniokuuset** pohjalla harvakseltaan (runko r 0,45 / 0,38), tasangolla tiheästi.

### Koodin riskit

- **Kamera** väistää nyt vain puunrunkoja. Lipan alla ja seinän vieressä se tarvitsee törmäyksen kalliopintaan
  (säde kameralta hahmoon, `blocksCamera`). Muuten kamera menee seinän tai katon taakse, ja yksipuolinen kallio
  katoaa näkyvistä.
- Seinät ovat avoimia levyjä ilman takapintaa: tasangon maaston on noustava niiden taakse, muuten harjan takaa näkyy
  tyhjää kapeista kulmista.
- Kolmiot: seinämoduuli 4 500–8 200, louhikko 9 300, aarniokuusi 4 500–5 500 (ei LOD-mallia). 40 kuusta on noin
  200 000 kolmiota, mikä on suurin erä. Mittaa FPS, ja tarvittaessa tasangon kaukaiset kuuset korvataan
  `forest_lod.glb`:n kuusilla.
- `rotko.glb` (4,3 Mt) sisältää oman kopion oksakorttiatlaksesta (2048²) ja kuusen kaarnasta.

## Karhu

Ladattu malli: Sketchfab "Realistic Animated Bear 3D Model" (WildMesh_3D, CC-BY 4.0, vanha ilmainen versio),
`assets-src/_downloads/animals/karhu/realistic_animated_bear_3d_model.glb` (14 Mt, ei Gitissä). **Tarkista lisenssi
mallin sivulta**, ja lisää se pelin tekijäluetteloon ja tiedostoon `assets/CREDITS.md`, kun malli tulee peliin.

- 7 600 kolmiota, 37 luuta (myös leuka, kieli, silmäluomet, korvat ja häntä), 3 materiaalia, tekstuurit 2 × 1024 +
  3 × 256. 81 leikettä, 24 fps.
- Koko: alkuperäinen on kodiakin kokoinen (pituus 2,55 m, pää 1,75 m, takajaloillaan 3,1 m). Suomalaiseen karhuun
  sopii skaala noin 0,75 (pituus 1,9 m, takajaloillaan 2,3 m).
- Tekijä mainitsee tunnetut riggausongelmat. Tarkastetuissa asennoissa (seisoo, takajaloillaan, nousu, lyönnit,
  rynnäkkö, laukka ja kuolema) ei näkynyt vikaa. Olkapäitä ei ole katsottu lähikuvassa.
- Juurisiirtymä: `Sprint`, `Run` ja `Attack_Run_01_AttackF` liikuttavat juurta eteenpäin (−Y). Poistetaan
  viennissä, ja liikkeen hoitaa koodi.
- Jalat ovat kiiltävän mustat; karheus nostetaan viennissä.

### Leikkeet taisteluun (karhu.py valitsee noin 16)

| Tila | Leike | Pituus |
| --- | --- | --- |
| lepo | `Stand_Idle_01`, `Stand_Breathing_01` | 6,7 s / 3,3 s |
| kävely, kiertely | `Walk`, `WalkSlow`, `WalkL`/`WalkR` | 1,7 s |
| rynnäkkö | `Trans_Stand_to_Sprint` → `Sprint` | 1,0 s → 0,47 s silmukka |
| rynnäkköisku (loikka ja käpälä) | `Attack_Run_01_AttackF` | 1,8 s |
| varoitus (pää alas) | `Trans_Stand_to_StandAngry` → `StandAngry_Breathing_01` | 2,3 s → silmukka |
| puolipysty käpälälyönti | `Attack_StandAngry_01_High`, `_02_High` | 3,0 s |
| matala lyönti tai puraisu | `Attack_StandAngry_01_Low` | 4,0 s |
| takajaloille (uhkailu) | `Trans_Stand_to_StandHind` → `StandHind_Idle_01` → `Trans_StandHind_to_Stand` | 3,0 / 5,0 / 3,3 s |
| osuma | `Hit_Stand_F01`, `Hit_StandHind_F01` | |
| kuolema | `Death_Stand_R01`, `Death_StandHind_F01` | |
| pesässä | `Lying_Idle_01` → `Trans_Lying_to_Stand` (herää) | |

Lyöntien osumaruutuja ei ole mitattu. Lyöntileikkeet ovat pitkiä (3–4 s, mukana palautuminen): peli voi leikata ne
tai nopeuttaa niitä.

### Taistelu (arviot, omistajan hyväksyttävä)

- Rynnäkkö kuten villisialla (`hunt/boar.ts`): varoitus noin 0,9 s, osuma noin 30 ja horjutus. Ensimmäinen rynnäkkö
  voi olla näennäinen ja pysähtyä 3–4 m:n päähän.
- Puolipysty käpälälyönti: valmistelu noin 0,45 s ja osumaikkuna noin 0,15 s, jonka jälkeen karhu on noin sekunnin
  auki. Lähellä nopea matala lyönti, jottei kyljessä seisominen ole turvallista. Painimista ei tehdä.
- Kestää noin 12–14 miekan iskua, eikä kevyt isku horjuta. Nuoli tekee puolet vahingosta. Keihäs on paras ase
  (myöhemmin vastaanotto rynnäkköön). Kilvellä voi torjua kalliilla kestävyydellä.
- Pako: karhu ajaa polunsuulle asti ja palaa pesälle.

## Avoimet päätökset ja puuttuvat mallit

- Aarteen sisältö (pronssikautinen kätkö: kirves, kaularenkaat, sirppi tuohirovessa?) ja saalis karhusta.
- Keihään vastaanotto heti vai myöhemmin. Otson synnyt laulettuna karhun rauhoittamiseen myöhemmin.
- Puuttuvat mallit: pesä (havut, luut), aarre, puronuoman kivet, maapuu, kallohonka.
