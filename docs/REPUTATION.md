# Maineet

Sankarin teoista kertyy neljä mainetta. Säännöt ja luvut ovat yhdessä moduulissa,
[`src/world/reputation.ts`](../src/world/reputation.ts). Uusi kohtaus kirjaa teot ja lukee maineen sen kautta.

## Omistajan päätökset (2027-01-02)

- **Lukuja ei näytetä pelaajalle.** Maine kuuluu vain puheessa ja hahmojen käytöksessä. Lyhyt kohtausteksti
  ilman lukua on sallittu, esimerkiksi »Kostit julmasti».
- **Todistajia ei seurata.** Maine kiirii aina: kulkijat näkevät jäljet polulla, ja tietäjille kuiskii korpi.
- Jumalten suosio kuuluu siunauksiin, ei maineisiin.
- Väinämöinen ei välitä verenhimosta.

## Maineet

Jokainen on välillä 0–100. Laskurin tunniste on tallennuksissa, joten sitä ei nimetä uudelleen.

| Maine | Avain | Laskuri | Vaikutus nyt |
| --- | --- | --- | --- |
| Soturimaine | `warrior` | `warrior.praise` | Viimeisen vainolaisen antautuminen +½ pisteistä, enintään +20 prosenttiyksikköä. Tinkiminen |
| Verenhimo | `bloodthirst` | `bloodthirst.praise` | Vähentää soturimainetta tinkimisessä. Rajalla 50 tietäjät eivät poista kirousta |
| Laupeus | `mercy` | `healer.praise` | Ei vielä |
| Erämaine | `hunter` | `hunter.praise` | Ei vielä |

Tinkimisen lisä on (soturimaine − verenhimo) / 2, välillä −20…+10 prosenttiyksikköä. Tinkiminen onnistuu
enintään 95 prosentin todennäköisyydellä. Tekojen pisteet ovat taulukossa `DEEDS`.

`riimuseppo.praise` on erillinen laskuri, jolla ei ole vielä käyttöä.

**Sovitusuhri.** Kun verenhimo on vähintään 50, kumpikin tietäjä ottaa asian puheeksi ja neuvoo viemään
kuppikivelle pronssia renkaan verran ja kaksi lihaa. Uhri nollaa verenhimon, ja sen voi tarvita uudelleen.
Puhe on tiedostossa `world/bloodDialogue.ts` ja uhri `world/content.ts`:n kuppikivellä.

## Teon kirjaaminen

1. Lisää teko `DEEDS`-taulukkoon. Yksi teko voi muuttaa useaa mainetta, ja luku voi olla negatiivinen.
2. Kirjaa se yhdellä näistä tavoista:

**Kertaluonteinen juoniteko, josta nousee lippu:** lisää rivi `STORY_DEEDS`-taulukkoon. Maine tallentuu
itsestään samalla, kun lippu nousee. Älä kutsu lisäksi `recordDeed`iä.

**Toistuva teko 3D:ssä:** kutsu `recordDeed` saman `update`n sisällä kuin teon muu palkkio.

```ts
campaignStore().update((state) => recordDeed(gainXp(state, 25), "boarHunted"));
```

**Dialogi tai sääntö:** käytä efektiä `{ kind: "recordDeed", deed: "bloodAtoned" }`.

`recordDeed` ei estä kahta kirjausta samasta teosta. Kutsuja huolehtii siitä kuten kokemuspisteissä.

## Maineen lukeminen

**Dialogi:** tavallinen laskuriehto. Anna rajalle nimi `reputation.ts`:ssä, jos sitä käytetään useassa paikassa
(malli `BLOODSTAINED`).

```ts
// Urho lähtee linnavuorelle vain maineikkaan ja hillityn sankarin mukaan.
{ kind: "all", of: [
  { kind: "counter", counter: REPUTATION.warrior, op: ">=", value: 40 },
  { kind: "not", of: BLOODSTAINED },
] }
```

**Pelikoodi:** lisää `reputation.ts`:ään nimetty funktio (malli `surrenderBonus`), älä laske kaavaa kohtauksessa.
Yksittäisen arvon saa kutsulla `reputation(state, "warrior")`.

## Uuden kohtauksen muistilista

- Puolustiko, säästikö, surmasiko tai paransiko sankari jonkun? Kirjaa teko.
- Puhuuko kohtauksessa joku, jonka suhtautuminen voisi riippua maineesta? Lisää ehto tai repliikki.
- Kun kulkijoiden surmaaminen tulee mahdolliseksi, lisää teko, joka kasvattaa verenhimoa 20:llä.
- Testaa raja-arvo ja se, ettei teko kirjaudu kahdesti (`reputation.test.ts`).

Kehittäjä näkee arvot konsolista: `__world.counters`.
