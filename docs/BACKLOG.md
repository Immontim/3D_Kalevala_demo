# 3D Kalevala – ideapankki

Miten sankarin valinnat näkyvät seuraavassa kohtaamisessa? Matkalaisten pelastaminen,
haavoittuneen hoitaminen ja antautuneen armahtaminen voivat kertoa sankarista eri
asioita. Väinämöinen saattaisi myöhemmin kysyä juuri siitä, mitä pelaaja teki.

Koottu 30.12.2026 pyöräilysanelusta ja vanhan [tiekartan](ROADMAP.md) avoimista
kohdista. Tarkistettu päähaaraan `f22593e` asti. Otsikot ryhmittelevät ideoita.
Toteutusjärjestys on auki. Tarkista ennen työn aloitusta [nykyiset rajaukset](AGENT_HANDOFF.md#ei-vielä-aloiteta).
Poista valmistunut kohta tai jätä siitä vain puuttuva osa. Kirjaa toteutus [versiohistoriaan](VERSION.md).

## Sankarin teot ja niiden seuraukset

### Haavoittuneiden hoito pelastustaistelun jälkeen

Matkalainen voi selvitä väijytyksestä nuoli kyljessään ja silti kiittää sankaria
kuin terve. Säilytä vamman tila taistelusta keskusteluun. Päätä erikseen, mitä
tapahtuu, jos pelaaja lähtee ja kohtaa saman henkilön myöhemmin.

- Näytä osuma ja vamman vakavuus. Hahmo pitelee kipeää kohtaa, ontuu, seisoo vaivoin
  tai istuu tai makaa. Nuoli pysyy näkyvissä, kunnes se irrotetaan.
- Anna pelaajan poistaa nuoli ja käyttää jousineidon hoidosta tuttua verenseisautuslaulua.
  Ratkaise, missä järjestyksessä ne tehdään. Sovita kiitos, puhe ja liike vointiin.
  Parantunut voi palata tavallisiin askareisiinsa.
- Pidä pelastaminen ja hoito eri tekoina. Pelastuksesta saa jo kokemusta.
  Harkitse hoidosta erillistä kokemusta tai mainetta, jonka voi ansaita vain kerran.

### Taistelutahto, pako ja antautuminen

- **Pako.** Kun kolmesta vainolaisesta kaksi kaatuu, viimeinen saattaa paeta.
  Kokeile tappioiden, haavojen, vihollistyypin, tilanteen ja sankarin maineen
  vaikutusta. Pelaaja saa seurata tai päästää menemään. Ratkaise, milloin taistelu
  päättyy ja mitä pakenevasta kirjataan. Tarkista erityisesti pelastuksen ehdot.
- **Antautuminen.** Anna sopivalle vastustajalle mahdollisuus luovuttaa aseensa.
  Suunnittele antautumisen ja vankeuden liikkeet sekä keskustelu. Sankari voi
  kuulustella tai jättää kysymättä ja vapauttaa vangin. Tieto voi koskea Pohjan
  liikkeitä, leiriä, maailman tapahtumaa tai tulevaa tehtävää. Vihjeelle tarvitaan
  toinen lähde, jos se on pääjuonelle välttämätön.

### Maine ja tieto teoista

Kyläläinen voi tuntea sankarin urheana puolustajana tietämättä, mitä tämä teki
metsässä kahden kesken vangin kanssa. Erota tapahtunut teko siitä, kuka näki sen
ja kenelle tieto kantautui. Hyödynnä nykyisiä [tinkimiseen vaikuttavia tekoja](../src/marketTrade.ts)
ja pelastusten kirjauksia. Matkalaisten kiitoksesta saa jo yhden yhteisen edun.

Mahdollisia piirteitä ovat **urheus** (toisten puolustaminen), **laupeus**
(hoito ja armo), **armottomuus** (tarpeeton väkivalta), **viisaus** (rauhanomainen
ratkaisu) ja **luotettavuus** (lupauksen pitäminen). Päätä erikseen, miten tekoja
punnitaan ja mitä pelaaja näkee. Kokeile seurauksia puheessa, tehtävissä, vihollisten
käytöksessä sekä siinä, mitä tietäjät suostuvat opettamaan.

## Kalevalan uni ja riimujen takominen

**Vihjepolku.** Seppä ja tietäjät voivat johdattaa sankarin uneen, jossa Väinämöinen
koettelee häntä. Valitse koetus aiempien tekojen tai maineen perusteella. Esimerkiksi
haavoittuneen auttanut voi saada eri tehtävän kuin pakenevaa takaa ajanut.
Päätä, vaatiiko riimujen takomisen oppiminen sekä koetuksen että pulman läpäisyn.
Kalevalan uni on oma kohtauksensa. Pohjolan uni on jo pelissä Louhen karkotuslauluna.

**Väinämöinen.** Tee unessa läheltä katsottava hahmo [Hero 2.0:n](HERO_2_HANDOFF.md)
laatutasolla. Ratkaise ikä, kasvojen ja hiusten ilme, vaatetus, varusteet ja
opettajan eleet. Tarkista sekä lähikuva että liike [3D-työnkululla](3D_QUALITY_WORKFLOW.md).

**Liukupalapeli.** Kokoa riimukuvio, kansantaidemotiivi tai kalliomaalaus
4 × 4 ruudukossa. Siirrä viereinen pala tyhjään ruutuun vaaka- tai pystysuunnassa.
Sekoita 15 palaa lähtemällä ehjästä kuvasta ja tekemällä sallittuja siirtoja.
Näin sekoituksen voi aina purkaa. Hylkää valmiiksi ratkaistu aloitus.
Pidä kuva ja onnistumisesta seuraava tapahtuma vaihdettavina muita tehtäviä varten.

## Taivaanrauta ja paja

Jousineito antaa jo [taivaanrautamiekan](../src/world/content.ts). Kuka sen takoi?
Vanhan miekan alkuperä voi olla vihje kadonneesta taidosta. Säilytä Saarenmaan
meteoriittiin liittyvä taustamyytti.

- Lisää ulkomaankauppiaalle harvinaista meteoriittirautaa. Päätä saatavuus,
  vaihdanta-arvo ja se, mitä seppä pyytää työstä. Tarkista ensin pajan pelitestirajaus.
- Seppä voisi takoa pieniä keihäänkärkiä. Pelimaailman selitys on, että nykyinen
  ahjo ja palkeet eivät kuumenna miekan kokoista kappaletta riittävästi.
  Määritä kärjen etu tavalliseen keihääseen nähden ja tutki yhteyttä riimuihin.
- Vanha miekka käyttää samaa mallia kuin tavallinen miekka. Oma malli on avoin.
  Selvitä myös, voisiko sepällä parantaa tavallista miekkaa.

## Paikat ja tarinat

- **Linnavuori.** Päätä ensin, kenen linnoitus se on, Kalevalan vai Pohjan,
  ja mitä pelaaja sinne tulee tekemään. Käytä omistajan lähdekirjaa rakennusten
  ja puolustusvarustusten suunnitteluun. Sijoita asukkaat, tehtävät ja kulkureitit
  tutkittavaan 3D-kohtaukseen. Tutki mahdollista yhteyttä äidin etsintään.
- **Rannan kohtalo.** Voisiko vainolaisten eteneminen vaihtaa tietäjän rannan
  valmiiseen rauniokohtaukseen? Turvaa opetus ja pakolliset vihjeet myös tuhon
  jälkeen. Tarkista ensin maatilan hyökkäyksen ajoitusratkaisu.
- **Vesihaltia ja kantele.** Tietäjän kala-apajalla voisi kohdata Ahdin, Vellamon
  tai vetehisen. Kanteleen veistäjälle voisi hankkia hauenleuan ja koivua.
- **Vaihtelevat sivujuonet.** Arvo antaja, paikka, esine, vastustaja ja käänne
  matkan siemenestä yhteensopivina yhdistelminä. Tallenna valinnat. Käytä
  nykyisiä sääntöjä ja kirjoita nimille sijamuodot tai vältä taivutusta.
- **Muita kokeiluja.** Kylä, ruoanlaitto, uudet riistalajit, heittokeihäs ja
  hiivintä vihjeleirissä vartijoiden havaintojen suunnittelun jälkeen.
  [Pääleirin ratkaisu](FINAL_CAMP.md) perustuu taisteluun.

## Suorituskyky ja työkalut

### Etäisyyden mukaan kevenevät mallit (LOD)

Metsällä on jo [kaukomallit](BLENDER_HANDOFF.md). Mittaa ensin samalla reitillä,
kameralla ja hahmomäärällä tavallisella pelikoneella ja heikommalla matkaläppärillä.
Kirjaa FPS, ruutuaika, kolmiot, piirtokutsut ja muisti. Selvitä, mikä niistä
rajoittaa peliä ennen uusien mallien tekemistä.

Jos mittaus puoltaa kokeilua, vertaa Three.js:n LOD-ratkaisua nykyiseen toteutukseen.
Kokeile Blenderissä kevennettyä hahmoa samalla luustolla. Tarkista varusteet,
animaation jatkuvuus ja näkyykö vaihto kameran liikkuessa edestakaisin.
Arvioi tulosten mukaan eläimet, muu kasvillisuus, rakennukset ja esineet.

### Studio

Pelinsisäinen studio avataan pyynnöstä uutena erillisenä instanssina. Samasta lähtötilasta voi
toistaa asennot ja animaatiot eri kuvakulmista, hidastaa ja pysäyttää sekä verrata referenssiin.
Kaikki pelin laulut ovat valittavissa ja toistettavissa rajattomasti yksittäin tai silmukassa, myös ennen niiden
oppimista kampanjassa. Mukaan tulevat oikeat lauluraidat ja niiden ajoituksen vertailu hahmon liikkeeseen.
Studiossa ei kulu laulupisteitä eikä synny kampanjan vaikutuksia tai tallennuksia. Hyväksymiskokeessa vaihdetaan
laulua kesken toiston, suljetaan ja avataan instanssi uudelleen. Äänet eivät jää päälle tai kerrostu ja kampanja
jatkuu muuttumattomana.

### Pelitestaus ja tallennus

- Mittaa nykyisen kampanjan kesto, vihjeiden löytyminen, ruoan riittävyys,
  kestävyys ja taistelujen vaikeus. Laajenna [juonitestejä](../src/world/story.test.ts)
  havaituille umpikujille myös silloin, kun sivutehtäviä jää tekemättä.
- Vie tallennus tiedostoon ja lue se takaisin virheen toistamista varten.
  Säilytä viallinen tallenne palautettavana ja kerro pelaajalle, jos lataus epäonnistuu.
  Harkitse useita tallennuspaikkoja ja IndexedDB:tä tarpeen mukaan.
- Seuraa 3D-latauksen kokoa mallien kasvaessa. Sovita tallennusrakenteen
  muutokset yksi kerrallaan päähaaraan.
