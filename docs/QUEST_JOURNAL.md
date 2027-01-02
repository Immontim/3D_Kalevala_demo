# Tehtäväloki ja nykyiset juonipolut

## Juonikaavio

Kaavio paljastaa juonen käänteet. Pelissä loki näyttää tehtävän sen mukaan, mitä pelaajalla on tiedossa ja mitä hän voi tehdä seuraavaksi.

```mermaid
flowchart TD
  subgraph Home["Poltettu koti"]
    homestart["Uusi matka: kotiranta on poltettu"] --> family["Etsi äiti ja sisko (sisko löytyy pääleiristä, äiti jää auki)"]
    homestart -->|Lähtö kodista| aunt["Äidin tädin, rohtomuorin, asumus paljastuu"]
    aunt --> asksong["Jos Suolaulua ei osata: pyydä muorilta laulua"]
    asksong --> herbbog["Yrttisuo: kalman kyy ja suonsilmän suopursu"]
    herbbog --> learnbog["Vie rohdot muorille ja harjoittele Suolaulu"]
    aunt --> auntask["Kysy muorilta nuolista ja nokimerkistä, jos olet tutkinut ne"]
    auntask --> nearfarm["Muori neuvoo lähimpään vanhaan taloon"]
    aunt --> urge["Muori kehottaa saattamaan isän ja antaa eväät (vapaaehtoinen)"]
    urge -->|Neljän päivän kuluessa kodista lähdöstä| pyre["Kokoa ja sytytä rovio kotirannassa, laula isä perille: hauta ja Tuonen rauha"]
    urge -->|Jää tekemättä| taken["Metsän väki vie isän: riekaleet yhden käynnin ajan, sitten pelkät kivet"]
    homestart --> cache["Lovetun kuusen kätkö: puolikas rengas ja solki, sen jälkeen säilö"]
  end
  nearfarm --> rumor
  homestart -->|Ilman muoria| rumor

  subgraph Main["Vainolaiset ja Pohjolan uni"]
    rumor["Emäntä kertoo vainolaishuhun"] --> tip1["Jompikumpi emäntä neuvoo ensimmäisen leirin"]
    tip1 --> check{"Onko leiri miehitetty?"}
    check -->|On| fight["Voita kaksi Pohjan soturia ja poimi noitakalu"]
    check -->|Tyhjä| neighbor["Tuore vihje toisesta talosta"]
    neighbor --> tip2["Toinen emäntä tai nuori urho neuvoo varman leirin"]
    tip2 --> fight
    fight --> show["Emäntä voi neuvoa rannalle noitakalun nähtyään"]
    fight --> charm["Anna noitakalu tietäjälle rannalla"]
    show --> charm
    charm --> advice["Kerro Louhesta, jos tiedät hänet, tai kysy neuvoa loitsijaa vastaan."]
    advice --> request["Pyydä Pohjolan unta. Tietäjä neuvoo uhrikalmistolle."]
    request --> offer["Uhraa kaksi lihaa kuppikivelle"]
    offer --> sleep["Palaa tietäjän luo ja opi Pohjolan uni"]
    sleep --> hunt["Etsi loitsija, jos paikka ei vielä ole tiedossa. Laulu ei paljasta paikkaa."]
    hunt -->|Tutki karttaa| louhi
    hunt -->|Kysy vangilta leiristä vihjeleirivoiton jälkeen| louhi
    hunt -->|Kysy kulkukauppiaalta kuulumisia| drum["50 %: rumpu neuvoo vanhan kalmiston. Käy tunnistamassa soittaja."]
    drum --> louhi["Laula Louhen kalmistolla hänen kuuluvillaan"]
    louhi --> camp["Louhi väistyy ja vainolaisten pääleiri paljastuu"]
    louhi --> fury["Valinnainen: tietäjä neuvoo käräjäkiville oppimaan Vihan Vimman"]
    fury --> camp
    camp -->|Kaaduit| awake["Leiri on hereillä, porttia ei enää vartioida"]
    awake --> camp
    camp --> sister["Kouranen kaatuu: katkaise siskon köydet"]
    sister --> won["Loppukohtaus muorin luona päättää kampanjan. Äiti on viety Pohjolaan."]
  end

  subgraph Heal["Jousineidon haava"]
    wounded["Kolmas polkuväijytys haavoittaa jousineitoa"] --> healer["Kotitalon emäntä voi neuvoa rannalle"]
    wounded --> antlers["Kysy kummalta tahansa tietäjältä verenseisautuslaulua"]
    healer --> antlers
    other["Ilman tietoa haavasta kysy muita voimallisia lauluja"] --> antlers
    antlers -->|Suolaa pyytävä tietäjä| salt["Osta nassakka suolaa kaukomaiden kauppiailta, kun rantamarkkinat ovat auki"]
    salt --> saltpay["Anna suola sitä pyytäneelle tietäjälle ja opi laulu"]
    saltpay --> learned
    antlers -->|Sarvia pyytävä tietäjä| hunt["Tietäjä neuvoo hirvisonniapajan harjulla"]
    antlers -->|Sarvet mukana ja opettaja pyytää niitä| pay["Anna hirvaansarvet niitä pyytäneelle tietäjälle ja opi laulu"]
    hunt -->|Sarvet saatu| pay
    antlers -->|Kysy, myykö joku sarvia| farmantlers
    farmantlers --> pay
    farmcheap --> pay
    hunt -->|Apaja kului ilman sarvia| antlers
    pay --> learned["Verenseisautuslaulu opittu"]
    learned --> cast["Laula neidon lähellä, vähintään 6/8 osumaa"]
    cast -->|Onnistui| sword["Neito paranee. Puhu hänelle saadaksesi taivaanrautamiekan."]
    cast -->|Kolmas vajaa yritys| died["Neito kuolee"]
    learned -->|Lähtö neidon pihasta parantamatta| died
    wounded --> word["Jos kisälli on kertonut neidon kotipaikan, neito voi pyytää viemään sanan pajalle"]
    word --> deliver["Kerro haavasta kisällille pajalla"]
  end

  subgraph Farm["Koivurannan suola"]
    farmask["Koivurannan emäntä kertoo suolan loppuneen"] --> farmsalt["Osta nassakka suolaa kaukomaiden kauppiailta, kun rantamarkkinat ovat auki"]
    farmsalt --> farmpay["Anna suola emännälle"]
    farmpay --> farmhides["Nouda kolme hirvenvuotaa, yksi kerrallaan"]
    farmpay --> farmcheap["Isännän sarvet yhdellä lihalla"]
    farmchild["Vaihda lapselle rieska pronssirenkaan neljännekseen"] --> farmantlers["Osta isännältä hirvaansarvet: neljännes pronssia tai kolme lihaa"]
  end

  subgraph Strength["Voimistava laulu"]
    forest["Metsän tietäjä ohjaa käräjäkiville"] --> bronze["Täyden rannerenkaan verran pronssia kivelle"]
    bronze --> lesson["Harjoitus kuluttaa pronssin"]
    lesson -->|Vähintään 4/8 osumaa| strength["Voimistava laulu opittu"]
    lesson -->|Alle 4/8| bronze
  end
```

Kotiranta ja muori ovat vain uudella matkalla. Muori on vapaaehtoinen: pääjuoni alkaa kummalta tahansa emännältä. Muorin ohje poistuu lokista, kun vainolaishuhu on kuultu. Siskon ja äidin etsintä jää auki, koska sen ratkaisu tehdään myöhemmin. Suolaulun opettelu (`swamp-song`) koskee vain soturin ja metsästäjän taustaa (lippu `song.bog.unknown`), ja se jää lokiin kunnes laulu on opittu. Sydänliemi (`heart-broth`) on lokissa vain, kun muori odottaa siihen tuoretta suopursua ja kahta lihaa: ensimmäisen kerran vihjeleirin voiton jälkeen ja sen jälkeen enintään kerran kuunkierrossa. Isän saatto (`father-rest`) on lokissa muorin kehotuksesta siihen asti, kun isä on haudattu tai neljä päivää on kulunut kodista lähdöstä. Dialogit ovat tiedostossa [world/homeDialogue.ts](../src/world/homeDialogue.ts).

Ensimmäinen käynti kumman tahansa tietäjän luona lukitsee yhteisen pelikohtaisen hintajaon: toinen pyytää verenseisautuslaulusta hirvaansarvet ja toinen nassakan suolaa. Arvonta tehdään vain kerran, ja vanhan tallenteen jo sovittu sarvikauppa säilyy. Laulun voi oppia jo ennen neidon haavoittumista. Haavasta kysytään vain, jos neito on haavoittunut ja pelaaja tietää siitä. Emäntä ohjaa edelleen vain rannan tietäjälle.

Koivurannan suolatehtävä on vapaaehtoinen ja tulee lokiin, kun emännälle on puhuttu. Isäntä ja emäntä neuvovat yhteensä yhden tuntemattoman paikan käyntiä kohti. Suolan myyjän neuvominen ei kuluta tätä vihjettä, eikä myöskään tieto siitä, ettei markkinoita nyt ole. Markkinat ovat auki vain osan ajasta ja vaihtavat paikkaa. Tietäjät eivät neuvo niiden paikkaa, eikä loki kerro, ovatko ne auki. Dialogit ovat tiedostossa [world/lakeFarmDialogue.ts](../src/world/lakeFarmDialogue.ts).

Toisen pihan nuorelle urholle voi antaa kerran ylimääräisen tavallisen miekan, kun sankarille jää toinen lähitaisteluase. Hän neuvoo vastalahjaksi yhden tuntemattoman paikan järjestyksessä käräjäkivien tietäjä, rantamarkkinat (vain kun ne ovat auki ja sana on kiirinyt), sepän paja. Jos kaikki ovat jo tiedossa, hän kiittää. Lahjamiekka säilyy huotrassa hänen kupeellaan myös myöhemmillä käynneillä.

Urhon maatilalle voidaan hyökätä kerran matkan aikana (`map/farmRaid.ts`), kun sankari on käynyt siellä. Hyökkäyksen aikana loki kehottaa kiirehtimään savun luo. Jos tila menetetään, pääjuoni jatkuu: emäntä muuttaa jousineidon taloon ja kertoo siellä saman kuin kotonaan. Ilman lahjamiekkaa urho kuolee poltetussa talossa, miekan kanssa hän jää henkiin.

Terve jousineito voi neuvoa pajan ja hirviapajan. Kisälli voi neuvoa jousineidon kotitalon. Kalevalan seppä vaihtaa kahdeksan lihaa keihääseen, joka noudetaan pajan telineestä. Säärisuojia myy markkinoiden vierasmaalainen seppä. Jos vanhassa tallennuksessa keihäs on jo haettu ja toinen vaihto maksettu, säärisuojat saa puhumalla Kalevalan sepälle. Kumman tahansa kalmiston kuppikivellä voi muistaa Ukkoa kerran kuussa yhteensä. Nämä reitit ovat vapaaehtoisia.

Dialogit ja laulusäännöt ovat tiedostossa [world/content.ts](../src/world/content.ts). Vihjeleirien arvonta ja poistuminen löytyvät tiedostosta [map/storySites.ts](../src/map/storySites.ts). Haavoittumisen laskee [world/progress.ts](../src/world/progress.ts).

## Uuden tehtävän lisääminen

1. Lisää pysyvä tehtävätunniste ja vaiheet [tehtävärekisteriin](../src/world/questJournal.ts). Kirjoita joka vaiheelle selväkielinen FI/EN-teksti, jossa näkyvät pyytäjä ja seuraava teko. Vaihe voi palauttaa myös nykyisen kohteen tunnisteen, esimerkiksi `cairn-b` tai `@archerYard`.
2. Kytke vaiheen ehdot dialogin efektissä tai maailmasäännössä muuttuvaan kampanjatilaan. Käytä jo tallentuvia lippuja, esineitä ja laskureita, kun ne kuvaavat tapahtumaa. Lisää puuttuvalle tapahtumalle lippu [maailman rekisteriin](../src/world/registry.ts) ja aseta se samassa tallennuksessa kuin tehtävän käynnistävä tai päättävä tapahtuma. Paljasta pelaajalle neuvottu paikka samalla dialogiefektillä, jos viesti todella kertoo sijainnin.
3. Palauta tehtävälle sen nykyinen vaihe. Kun tehtävä on valmis tai epäonnistunut, palauta `undefined`. Käytetylle apajalle tai poistuneelle leirille kannattaa tehdä oma seuraava askel. Loki tarkistaa kohdeikonin näkyvyyden tallennuksen tunnetuista, olemassa olevista ja avatuista paikoista.
4. Tarkista [tehtävälokin testien](../src/world/questJournal.test.ts) tapaan alkutila, eteneminen oikean dialogin tai tapahtuman kautta ja paluu tallennuksesta. Käytä vanhoille tallennuksille sellaisia tilamerkkejä, joiden perusteella vaiheen voi päätellä.

Kartta ja 3D lukevat saman rekisterin. Pelkkä reittineuvo, kaupan valikoima tai toistuva siunaus toimii sellaisenaan pelin dialogissa. Esimerkiksi varsinainen sarvipyyntö kirjautuu, kun tietäjä pyytää sarvia verenseisautuslaulua varten.

## Savutestin lähtötilanne

Voit pelata tehtävän normaalisti kaavion mukaan tai aloittaa testin rannalta. Aja `bun run dev --host 127.0.0.1 --port 4187` ja avaa kartta samassa osoitteessa. Käytä testiin omaa paikallista porttia, jotta voit vaihtaa tallennuksen rauhassa.

Kokeile ensin lokia uudella matkalla. Suorita sitten alla oleva koodi kartan selainkonsolissa. Lähtötilanteessa testihahmo seisoo tietäjän rannalla, mukana noitakalu ja kaksi lihaa. Tietäjä antaa tehtävän oikeassa dialogissa.

```js
{
  const { CAMPAIGN_STORE, newCampaign, saveCampaign } = await import('/src/map/storage.ts');
  const { tryAddItem } = await import('/src/map/campaign.ts');
  const { revealSiteOnMap } = await import('/src/map/reveal.ts');
  const backupKey = 'quest-journal-test.previous-campaign';
  if (sessionStorage.getItem(backupKey) === null) {
    sessionStorage.setItem(backupKey, JSON.stringify(localStorage.getItem(CAMPAIGN_STORE)));
  }
  const state = revealSiteOnMap(newCampaign(42), 'lakeside');
  const lake = state?.world.siteInstances.find((site) => site.id === 'lakeside');
  if (!state || !lake) throw new Error('Tietäjän rantaa ei löytynyt.');
  Object.assign(state.world, { x: lake.x, y: lake.y });
  for (const [item, quantity] of [['pohja_charm', 1], ['hare_meat', 2]]) {
    const inventory = tryAddItem(state.player.inventory, item, quantity);
    if (!inventory) throw new Error(`Testiesine ei mahtunut: ${item}`);
    state.player.inventory = inventory;
  }
  if (!saveCampaign(state)) throw new Error('Testimatkan tallennus epäonnistui.');
  location.reload();
}
```

| Tarkistus | Odotettu tulos |
| --- | --- |
| Avaa uuden matkan kartta ennen yllä olevan lähtötilanteen lataamista. Kutista loki napista ja avaa uudestaan `L`:llä. | Loki on valmiiksi auki ja näyttää tyhjän tilan. Kartta pysyy näkyvissä ja lokin voi avata uudelleen hiirellä tai näppäimistöllä. |
| Avaa ranta `Enter`:llä ja aloita 3D-kohtaus. Puhu tietäjälle, anna noitakalu, kysy loitsijasta ja pyydä Pohjolan unta. Kuittaa vastaus ja avaa loki `L`:llä. | Tietäjän uhripyyntö ilmestyy heti, teksti kertoo kahdesta lihasta ja ikonissa on kohdekalmisto. |
| Paina paikkaa 3D-lokissa. Palaa sitten kartalle ja valitse sama ikoni kartan lokista. | 3D-lokissa paikka on pelkkä merkintä, eikä painallus tee mitään. Kartalla ikoni näyttää oikean kalmiston oranssilla noin 8 sekuntia. Kamera viipyy kohteessa 3 sekuntia ja liukuu sitten sankarin luo. Sankari, kalenteri ja kylläisyys pysyvät samoina. Tarkista tarvittaessa `__map.state.world.x`, `.y`, `.worldMinutes` ja `__map.state.player.satiety`. |
| Lataa karttasivu uudestaan ja avaa loki. Vaihda asetuksista englanniksi. | Sama uhripyyntö näkyy tallennuksesta ja kääntyy englanniksi. |
| Kokeile leveää näkymää sekä 1280 × 720- ja 1024 × 600 -näkymiä. | Leveällä ruudulla lokilla on oma sarake oikealla. Kapeammalla se kelluu oikeassa reunassa ja kutistuu kohdekuvaketta painettaessa. Teksti, ikoni ja kutistusnappi mahtuvat ilman vaakavieritystä. Kartalla voi liikkua lokin ollessa auki. |
| Käy uhrikalmistolla, anna kuppikivelle kaksi lihaa ja avaa loki. Palaa tietäjälle ja opettele laulu. | Uhrin jälkeen seuraava askel on paluu rannalle. Ilman aiempaa vihjettä loki kehottaa etsimään loitsijaa ilman kohdetta. Kysy kulkukauppiailta kuulumisia tai vangilta leirin paikkaa. Rumpu mainitsee vain kalmiston, vanki myös Louhen. Kummastakin saat kohteen kartalle. |
| Tutki tyhjä vihjeleiri tai kuluta sarviretkeltä varattu apaja saamatta sarvia. | Poistuneen paikan ikoni katoaa. Uusi leiri tai korvaava harju näkyy vasta uuden vihjeen saatua. |

Rannan tietäjän paikan näkee tarvittaessa 3D-konsolista komennolla `__world.lake.people`. Kartalla oranssi kestää yhtä kauan kuin paluussa näkyvä uusi paikkavihje. Mittaa aika kuvasta ikonipainalluksesta siihen, kun hehku katoaa.

Palauta testisivun aikaisempi tallennus lopuksi samassa välilehdessä. Avaa ensin kartta, jotta nykyinen URL ei lataa testikohtausta uudelleen.

```js
{
  const { CAMPAIGN_STORE } = await import('/src/map/storage.ts');
  const backupKey = 'quest-journal-test.previous-campaign';
  const backup = sessionStorage.getItem(backupKey);
  if (backup === null) throw new Error('Tämän välilehden varmuuskopiota ei löytynyt.');
  const previous = JSON.parse(backup);
  if (previous === null) localStorage.removeItem(CAMPAIGN_STORE);
  else localStorage.setItem(CAMPAIGN_STORE, previous);
  sessionStorage.removeItem(backupKey);
  location.reload();
}
```
