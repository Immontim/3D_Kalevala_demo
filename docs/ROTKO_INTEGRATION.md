# Rotkolaakso ja karhu

Kartan mysteerilaatta `cave-rock` avaa 3D-kohtauksen `rotko` (pelissä v10.01.00:sta). Rotkon pohjaa pitkin
kuljetaan karhun lippaluolalle. Tämä dokumentti kertoo linjauksen, luvut ja avoimet asiat. Pelikoodin tila on
`AGENT_HANDOFF.md`:ssä, mallien tila `BLENDER_HANDOFF.md`:ssä.

## Omistajan linjaus (2026-12-19)

- Ei suljettua luolaa vaan **rotkolaakso** (esikuvat Kolvananuuro, Orinoro, Heinolan Pirunkirkko). Pohjalla polku tai
  puronuoma, jota pitkin tullaan ja lähdetään. Reunoille ei kiivetä. Luola on kallion **lippa**, joten valaistus on
  tavallinen ulkovalo.
- Puusto järeämpää ja tiheämpää kuin tavallinen kuusikko.
- Karhu vartioi kätköä. Sen voi kaataa miekalla, keihäällä tai jousella, tai paeta.
- Kätkössä on kaksi ehjää pronssirengasta ja tavallista parempi rengaspaita (20 % enemmän vahinkosuojaa). Paidalla on
  oma hienompi 2D-ikoni, mutta 3D:ssä se on toistaiseksi tavallinen rengaspaita.

## Kohtaus (`src/rotkoLayout.ts`)

- Rotko kulkee etelästä pohjoiseen: polunsuu `z = 60`, lipan kasvot `z = −46`. Pohja on 10–14 m leveä ja nousee
  lipalle päin noin 2,6 m. Kuljettava alue on 1 m seinien juuresta sisään, ja siihen kuuluu lipan suoja.
- Seinät `rotko_seina_a|b|c` 15 m:n välein kummallakin puolella, matalat polunsuulla. Rotkon suulla on kummallakin
  puolella kaksi etelään katsovaa seinämoduulia, joten rotko leikkaa kalliomassaan. Seinien takana maasto nousee
  harjan korkeuteen 1,8–4,2 m seinän juuresta, piiloon seinämallin taakse.
- Lipan suoja on 4,3 m syvä ja noin 8 m leveä. Katon korkeus `lippaCeiling(syvyys)`: 2 m syvyydellä 3,4 m, 4 m
  syvyydellä 1,9 m. Karhun pesä on suojan keskellä, kätkö länsilaidalla lohkareen `lohkare_b` takana.
- Kamera rajataan kuljettavalle alueelle ja lipan alla katon alapuolelle (`clearRotkoCamera`).
- Puronuoma on polkuna maaston värissä (`sceneTrails.ts`), ei vettä.

## Karhu (`src/hunt/bear.ts`, `src/engine/bear.ts`)

Malli `assets/animals/karhu.glb` (WildMesh_3D, CC-BY 4.0; tekijä on pelin tekijäluettelossa ja `assets/CREDITS.md`:ssä).

| Tila | Leike | Luvut |
| --- | --- | --- |
| Uni pesässä | `lie` | Herää 12 m:stä, hiipien 6 m:stä, tai osumasta |
| Herääminen | `wake` | 2,4 s |
| Varoitus | `angryIn` | 0,85 s (suuttuneena 0,6 s) ennen rynnäkköä |
| Rynnäkkö | `sprint`, osumassa `charge` | 9,5 m/s, 5–24 m:stä, 3,5–6,5 s:n välein; 30 vahinkoa, horjahdus, työntö 1,8 m |
| Puolipysty käpälälyönti | `swipe` | Edessä enintään 2,6 m; osuma 0,5 s:n kohdalla, 24 vahinkoa, horjahdus |
| Matala lyönti | `swipeLow` | Sivulle ja lähelle 2,15 m; osuma 0,38 s, 14 vahinkoa |
| Tauko lyöntien välissä | `angry` | 0,6–1,3 s |
| Horjahdus | `hit` | Raskaasta iskusta, keihäästä tai täydestä nuolesta levossa, 0,55 s |
| Paluu pesälle | `walk`, `trot` | Kun sankari on 30 m:n päässä 4 s tai polunsuulla |
| Kuolema | `death` | Lippu `rotko.bearSlain`, 120 XP, karhu ei palaa |

- Elämä 12: kevyt miekanisku 1, raskas 1,5, keihäs 1,25, nuoli 0,6 täydellä jännityksellä. Kevyt isku ei horjuta.
- Kilpi torjuu käpälän (kaksinkertainen torjunnan kestävyyshinta, kilpi kuluu 16 / 9), aseella torjuttuna puolet
  läpi. Rynnäkköä kilpi vain lieventää (60 %).
- Karhu ei kävele sankarin läpi (vähintään 1,2 m keskipisteiden välillä).

## Avoimet asiat

- Omistajan pelitesti: tasapaino (ensimmäinen taso kuolee noin viidestä osumasta), rynnäkön väistö ja pako.
- Karhusta ei saa saalista. Keihään vastaanotto rynnäkköön ja Otson synnyt laulettuna myöhemmin.
- Puuttuvat mallit: havupesä ja luut, näkyvä kätkö, puronuoman kivet, maapuu ja kallohonka. Hieno rengaspaita 3D:ssä.
- Kartan erikoisuus arvotaan noin 2 %:lle kartoista (10 % × yksi viidestä lajista). Omistaja päättää, yleistetäänkö.
- FPS vanhalla peliläppärillä mittaamatta. Kohtauksessa on noin 0,92 milj. kolmiota ennen varjoja (erämaa 0,96).
