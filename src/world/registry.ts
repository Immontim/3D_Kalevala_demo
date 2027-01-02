// Maailmamoottorin tunnetut liput, laskurit ja esine-instanssien nimet.
// Lehtimoduuli: ei tuonteja, jotta kampanjatallennus voi käyttää rekisteriä ilman kehää.
//
// Tallennuksen moottoriosio luetaan sallivasti: lippu tai laskuri, jota tässä ei ole,
// pudotetaan lukuvaiheessa (ei koko tallennusta). Siksi jokainen uusi lippu lisätään tänne.

export interface FlagDef {
  /** Suomenkielinen nimi säännöistä generoitua yhteenvetoa varten (omistaja lukee tämän). */
  label: string;
}

export interface CounterDef {
  label: string;
  /** Yläraja; laskuri ei ylitä sitä. */
  max: number;
}

export const FLAGS: Record<string, FlagDef> = {
  "song.bog.unknown": { label: "sankarin taustaan ei kuulu suolaulu eikä hän ole vielä oppinut sitä" },
  "home.arrived": { label: "sankari on astunut poltettuun kotirantaan (matkan alustus on nähty)" },
  "home.left": { label: "sankari on lähtenyt kotirannasta ja muistaa muorin" },
  "home.arrowsSeen": { label: "pelaaja on tutkinut kotirannan nuolet" },
  "home.markSeen": { label: "pelaaja on tutkinut kotirannan nokimerkin" },
  "home.tracksSeen": { label: "pelaaja on seurannut äidin ja siskon jäljet veneelle" },
  "home.cacheFound": { label: "pelaaja on löytänyt isän kätkön lovetun kuusen juurelta" },
  "home.fatherBuried": { label: "sankari on polttanut isän rovion ja peittänyt luut kivillä" },
  "home.fatherGone": { label: "metsä on vienyt hautaamattoman isän, ja sankari on käynyt pihassa sen jälkeen" },
  "home.takenSeen": { label: "pelaaja on tutkinut isän viitan riekaleet" },
  "muori.burialUrged": { label: "muori on kehottanut saattamaan isän ja antanut hänelle eväät" },
  "muori.burialTold": { label: "muori on kuullut, miten isän kävi" },
  "home.cacheTaken": { label: "vanha tallennus: isän kätkö on tyhjennetty ennen kuin siitä tuli säilö" },
  "escape.hinted": { label: "vihje polunsuusta pakenemisesta on näytetty" },
  "muori.met": { label: "pelaaja on puhunut muorin kanssa" },
  "muori.familyAsked": { label: "pelaaja on kertonut muorille perheestään" },
  "muori.arrowsAsked": { label: "muori on tunnistanut nuolet Pohjan nuoliksi" },
  "muori.markAsked": { label: "muorilta on kysytty nokimerkistä" },
  "muori.herbsAsked": { label: "muori on pyytänyt kyyn ja suopursun suolaulun hinnaksi" },
  "muori.herbsGiven": { label: "muori on saanut rohtonsa ja opettaa suolaulun" },
  "muori.lessonFailed": { label: "suolaulun edellinen harjoitus ei onnistunut" },
  "muori.songTaught": { label: "muori on juuri opettanut suolaulun eikä ole vielä jatkanut puhetta" },
  "dream.smith": { label: "seppä neuvoi kysymään tietäjältä riimuista" },
  "dream.sage": { label: "tietäjä kertoi tumman unen liemestä" },
  "dream.asked": { label: "muori pyysi unisieniä ja kylmän kyyn" },
  "dream.mushrooms": { label: "unisienet on kerätty" },
  "dream.viper": { label: "kylmä kyy on mukana" },
  "dream.slain": { label: "uniliemen kyy on kaadettu" },
  "dream.brewed": { label: "muori on keittänyt tumman unen liemen" },
  "dream.pending": { label: "sankari on juonut tumman unen liemen" },
  "dream.learned": { label: "Väinämöinen on opettanut voimariimun" },
  "dream.forged": { label: "ensimmäinen voimariimu on taottu" },
  "herbs.viperSlain": { label: "kalman kyy on kaadettu yrttisuolla" },
  "herbs.viper": { label: "kalman kyy on pelaajan mukana" },
  "herbs.marshTea": { label: "suonsilmän suopursu on pelaajan mukana" },
  "herbs.freshTea": { label: "muorin sydänliemeen haettu tuore suopursu on pelaajan mukana" },
  "muori.returnUrged": { label: "muori on kehottanut palaamaan, jos sankari joutuu Tuonen töihin" },
  "muori.brothAsked": { label: "muori odottaa tuoretta suopursua ja kahta lihaa sydänliemeen" },
  "muori.brothMade": { label: "muori on keittänyt sydänlientä ainakin kerran" },
  "muori.farmDirected": { label: "muori on neuvonut lähimpään taloon" },
  "archer.wounded": { label: "jousineito haavoittui kolmannen kohdatun polkuväijytyksen jälkeen" },
  "archer.met": { label: "pelaaja on puhunut jousineidolle hänen kotipihallaan" },
  "archer.helpHeard": { label: "pelaaja on kuullut haavoittuneen jousineidon avunpyynnön" },
  "archer.wordSent": { label: "jousineito on pyytänyt viemään sanan kisällille" },
  "archer.wordDelivered": { label: "pelaaja on vienyt jousineidon sanan kisällille" },
  "emanta.healerDirected": { label: "emäntä on neuvonut kysymään tietäjältä verensulkusanoja" },
  "emanta.charmDirected": { label: "jousineidon emäntä on neuvonut näyttämään noitakalun tietäjälle" },
  "emanta_b.charmDirected": { label: "toisen talon emäntä on neuvonut näyttämään noitakalun tietäjälle" },
  "archer.toldEsker": { label: "jousineito on neuvonut hirviapajan" },
  "song.heal.learned": { label: "pelaaja on oppinut verenseisautuslaulun" },
  "healing.assigned": { label: "verenseisautuksen vastikkeet on arvottu" },
  "healing.lakesideSalt": { label: "rannan tietäjä haluaa suolaa ja metsän tietäjä sarvet" },
  "sagehome.healAsked": { label: "metsän tietäjältä on kysytty verenseisautusta" },
  "sagehome.healPaid": { label: "metsän tietäjän verenseisautuksen vastike on maksettu" },
  "urho.swordGiven": { label: "urho on saanut pelaajalta miekan" },
  "sage.healAsked": { label: "rannan tietäjältä on kysytty verenseisautusta" },
  "sage.healPaid": { label: "rannan tietäjän verenseisautuksen vastike on maksettu" },
  "sage.charmSeen": { label: "tietäjä on tunnistanut Pohjan noitakalun Louhen puuhiksi" },
  "raiders.firstGiven": { label: "ensimmäinen vainolaisleirin vihje on annettu" },
  "raiders.firstFromPrisoner": { label: "vanki neuvoi ensimmäisen leirin" },
  "raiders.secondFromPrisoner": { label: "vanki neuvoi toisen leirin" },
  "raiders.extraEmpty": { label: "vanki neuvoi vanhan leiripaikan jo tunnetun miehitetyn lisäksi" },
  "raiders.firstFromArcher": { label: "ensimmäinen leirivihje tuli jousineidon talosta" },
  "raiders.firstOccupied": { label: "ensimmäinen emäntä arvasi oikean vainolaisleirin" },
  "raiders.emptyVisited": { label: "pelaaja on käynyt tyhjällä leiripaikalla" },
  "raiders.neighborSent": { label: "ensimmäisen leirivihjeen antaja on neuvonut kysymään naapuritalosta" },
  "raiders.secondGiven": { label: "toinen, varma leirivihje on annettu" },
  "raiders.secondByUrho": { label: "toisen talon leirivihjeen antaa nuori urho" },
  "raiders.defeated": { label: "vihjeleirin molemmat Pohjan soturit on voitettu" },
  "farm.visited": { label: "pelaaja on käynyt nuoren urhon maatilalla" },
  "farmRaid.decided": { label: "maatilan hyökkäyksen arpa on heitetty" },
  "farmRaid.coming": { label: "vainolaiset hyökkäävät nuoren urhon maatilalle tällä matkalla" },
  "farmRaid.begun": { label: "maatilan hyökkäys on alkanut" },
  "farmRaid.fought": { label: "pelaaja on saapunut maatilan taisteluun" },
  "farmRaid.won": { label: "pelaaja pelasti maatilan, vain aitta paloi" },
  "farmRaid.lost": { label: "nuoren urhon maatila on poltettu" },
  "urho.dead": { label: "nuori urho on kaatunut" },
  "isanta.dead": { label: "vanha isäntä on kaatunut" },
  "merchant.meatGift": { label: "pelaaja antoi kulkukauppiaalle lihaa, mikä parantaa ostotinkimisen onnistumismahdollisuutta viidellä prosenttiyksiköllä markkinoilla" },
  "ambush.afterSpecial": { label: "edellinen polkukohtaaminen oli kauppias tai matkalaispari, joten seuraava on väijytys sankaria vastaan" },
  "couple.thanked": { label: "tämän polkukohtaamisen matkalaispari on jo palkinnut pelaajan" },
  "trader.thanked": { label: "tämän polkukohtaamisen pelastettu kulkukauppias on jo palkinnut pelaajan" },
  "travellers.goodwill": { label: "pelaaja pelasti matkalaisia (pariskunnan palkatta tai kulkukauppiaan), mikä parantaa tinkimisen onnistumismahdollisuutta viidellä prosenttiyksiköllä markkinoilla" },
  "sage.permission": { label: "tietäjä on antanut luvan ottaa tuohikontin" },
  "sage.robbed": { label: "tietäjä tietää, että tuohikontti vietiin luvatta" },
  "sage.forgiven": { label: "tietäjä on antanut varkauden anteeksi" },
  "song.sleep.learned": { label: "pelaaja on oppinut laulun Pohjolan uni" },
  "song.strength.learned": { label: "pelaaja on oppinut voimistavan laulun käräjäkivillä" },
  "song.fury.learned": { label: "pelaaja on oppinut Vihan Vimman metsän tietäjältä" },
  "sagehome.furyFresh": { label: "metsän tietäjä ei ole vielä sanonut Vihan Vimman oppineelle loppusanojaan" },
  "sage.furyTold": { label: "rannan tietäjä on neuvonut taistelulaulun kysyjän metsän tietäjälle" },
  "sagehome.lessonFailed": { label: "pelaajan viimeisin voimistavan laulun harjoitus käräjäkivillä epäonnistui" },
  "sagehome.stonesDirected": { label: "metsän tietäjä on neuvonut laulun kysyjää käräjäkiville" },
  "sagehome.bronzeAsked": { label: "metsän tietäjä on kertonut voimistavan laulun pronssivaatimuksesta" },
  "campaign.won": { label: "kampanja on voitettu (leirin viimeinen aalto kaatui)" },
  "camp.awake": { label: "pääleiri on herännyt: porttivahteja ei enää ole" },
  "camp.cleared": { label: "Kouranen ja soturit ovat kaatuneet, sisko on vielä vapauttamatta" },
  "final.homecoming": { label: "sisko on vapautettu ja matkalla muorin luo: loppukohtaus on vielä käymättä" },
  "campaign.endSeen": { label: "pelaaja on nähnyt loppuruudun" },
  "archer.healed": { label: "jousineito on parannettu laululla ja nousee seisomaan" },
  "archer.gaveSword": { label: "jousineito on antanut taivaanrautamiekan" },
  "rotko.bearSlain": { label: "pelaaja on kaatanut rotkolaakson karhun, eikä pesässä ole enää karhua" },
  "archer.dead": { label: "jousineito kuoli, koska häntä ei parannettu ajoissa" },
  "archer.arrowsGiven": { label: "jousineito on antanut viisi nuolta ja käskenyt ostamaan nuolet jatkossa sepältä" },
  "archer.toldSmithy": { label: "jousineito on kertonut, missä sepän paja on" },
  "archer.toldFletcher": { label: "jousineito on kertonut, että pikkusälli sulittaa nuolet näppärimmin" },
  "sage.offeringAsked": { label: "tietäjä on vaatinut uhrin ennen laulun opettamista ja kertonut toisesta kalmistosta" },
  "sage.offeringAwaited": { label: "pelaaja on lähtenyt rannalta uhripyynnön jälkeen: tietäjä kysyy seuraavalla käynnillä uhreista" },
  "sage.offeringConfirmed": { label: "pelaaja on kertonut tietäjälle, että uhrit on toimitettu" },
  "blood.atonementAsked": { label: "tietäjä on neuvonut sovitusuhrin surmatuille antautujille, eikä uhria ole vielä annettu" },
  "offering.made": { label: "pelaaja on uhrannut kaksi lihaa toisen kalmiston kuppikivelle Ukolle ja Manalle menneille" },
  "louhi.banished": { label: "Louhi on karkotettu kalmistolta ja vainolaisten leiri on paljastunut" },
  "rumor.heard": { label: "jompikumpi emäntä on kertonut huhun vainolaisista" },
  "emanta.greeted": { label: "pelaaja on puhunut jousineidon talon emännälle" },
  "emanta_b.greeted": { label: "pelaaja on puhunut toisen talon emännälle" },
  "emanta.met": { label: "jousineidon talon emäntä on tavattu aiemmalla käynnillä" },
  "emanta_b.met": { label: "toisen talon emäntä on tavattu aiemmalla käynnillä" },
  "emanta.robbed": { label: "jousineidon talon emäntä tietää, että hänen pöydältään vietiin ruokaa kysymättä" },
  "emanta_b.robbed": { label: "toisen talon emäntä tietää, että hänen pöydältään vietiin ruokaa kysymättä" },
  "emanta.foodShared": { label: "jousineidon talon emäntä antoi jänislihasta luvan ottaa pöydän rieskat ja kalat" },
  "emanta_b.foodShared": { label: "toisen talon emäntä antoi jänislihasta luvan ottaa pöydän rieskat ja kalat" },
  "smithy.exchangeOpen": { label: "sepän lihavaihto on maksettu ja tavara odottaa noutoa" },
  "smithy.exchangeAsked": { label: "seppä on tarjonnut vielä tekemättä olevaa lihavaihtoa" },
  "smithy.tradeMade": { label: "pelaaja on tehnyt sepän kanssa ainakin yhden lihavaihtokaupan" },
  "trade.smithMeat": { label: "pelaaja on maksanut sepälle lihalla markkinoilla tai ostaessaan nuolia pajalta" },
  "lakefarm.saltAsked": { label: "Koivurannan emäntä on pyytänyt suolaa kolmea hirvenvuotaa vastaan" },
  "lakefarm.saltPaid": { label: "pelaaja on tuonut Koivurantaan suolan" },
  "lakefarm.tipGiven": { label: "Koivurannan väki on jo neuvonut yhden paikan tällä käynnillä" },
  "lakefarm.mistressMet": { label: "pelaaja on puhunut Koivurannan emännälle" },
  "lakefarm.masterMet": { label: "pelaaja on puhunut Koivurannan isännälle" },
  "lakefarm.antlersAsked": { label: "Koivurannan isäntä on kertonut myyvänsä hirvaansarvet" },
  "lakefarm.antlersSold": { label: "Koivurannan isäntä on myynyt hirvaansarvensa pelaajalle" },
  "lakefarm.robbed": { label: "Koivurannan emäntä tietää, että pöydältä vietiin ruokaa kysymättä" },
  "lakefarm.bronzeTraded": { label: "Koivurannan lapsi on vaihtanut löytämänsä pronssin palan rieskaan" },
  "smithy.salliToldArcherYard": { label: "sepän sälli on kertonut jousineidon maatilasta" },
};

export const COUNTERS: Record<string, CounterDef> = {
  "riimuseppo.praise": { label: "riimusepon maine", max: 999_999 },
  "dream.drinks": { label: "tumman unen liemen juontikerrat", max: 999_999 },
  "healer.praise": { label: "laupeus", max: 100 },
  "warrior.praise": { label: "soturimaine", max: 100 },
  "bloodthirst.praise": { label: "verenhimo", max: 100 },
  "hunter.praise": { label: "erämaine", max: 100 },
  "ambush.encounters": { label: "kohdatut satunnaiset polkuväijytykset", max: 3 },
  /** Ruudun indeksi + 1 (0 = ei vielä poistunut), jotta toinen leiri ei tule samaan paikkaan. */
  "raiders.emptyCell": { label: "karttaruutu, josta tyhjä vainolaisleiri poistui", max: 99_999 },
  "raiders.defeatedDay": { label: "matkan päivä, jona vihjeleiri voitettiin", max: 9999 },
  "farmRaid.startDay": { label: "matkan päivä, jona maatilan hyökkäys alkaa", max: 9999 },
  "farmRaid.raiders": { label: "maatilalle hyökkäävien soturien määrä", max: 9 },
  /** Palojen määrä (1–4) kertoo myös, mitkä palat annettiin (`bronzeRing.ts`); 0 = ei pronssia odottamassa. */
  "sagehome.bronzePieces": { label: "metsän tietäjälle annetut pronssin palat, joiden laulua ei ole vielä aloitettu", max: 4 },
  "lakefarm.hidesTaken": { label: "Koivurannan suolapalkkiosta noudetut hirvenvuodat", max: 3 },
  "thefts.noticed": { label: "huomatut varkaudet", max: 999 },
  /** Kaadetut viholliset (`map/battleTally.ts`): sama kaato kasvattaa yhtä voimalaskuria ja yhtä aselaskuria. */
  "defeated.weak": { label: "kaadetut heikot viholliset", max: 9999 },
  "defeated.mid": { label: "kaadetut keskitason viholliset", max: 9999 },
  "defeated.hard": { label: "kaadetut kovat viholliset", max: 9999 },
  "defeated.sword": { label: "kaadetut miekkamiehet", max: 9999 },
  "defeated.spear": { label: "kaadetut keihäsmiehet", max: 9999 },
  "defeated.axe": { label: "kaadetut kirvesmiehet", max: 9999 },
  "defeated.bow": { label: "kaadetut jousimiehet", max: 9999 },
  "rescued.traders": { label: "poluilla pelastetut kauppiaat", max: 9999 },
  "rescued.travellers": { label: "poluilla pelastetut matkalaiset", max: 9999 },
  "player.deaths": { label: "sankarin kaatumiset taistelussa", max: 999 },
  /** Loppuruudun tilastot kirjataan voiton hetkellä (`recordVictory`), jotta myöhempi vaeltaminen ei muuta niitä. */
  "market.tuskSold": { label: "markkina, jolla nuori nainen viimeksi osti torahampaan", max: 9999 },
  "win.days": { label: "matkaan kulunut pelipäivien määrä voitettaessa", max: 9999 },
  "win.explored": { label: "tutkittu osuus kartasta voitettaessa (prosenttia)", max: 100 },
  "archer.healFails": { label: "parannuslaulun epäonnistuneet yritykset jousineidolle", max: 3 },
  /** Kuunkierto + 1, jolla jompikumpi emäntä viimeksi neuvoi apajan (0 = ei koskaan). */
  "emanta.huntTipMoon": { label: "kuunkierto, jolla jompikumpi emäntä viimeksi neuvoi metsästysapajan", max: 9999 },
  /** Kuunkierto + 1, jolla Ukkoa viimeksi muistettiin kummalla tahansa kuppikivellä (0 = ei koskaan). */
  "ukko.rememberedMoon": { label: "kuunkierto, jolla pelaaja viimeksi muisti Ukkoa kuppikivellä", max: 9999 },
  /** Kodista lähdön aikaleima: siitä lasketaan, kuinka kauan isä odottaa (`map/homeFather.ts`). */
  "home.leftAt": { label: "sankarin ensimmäinen lähtö kotirannasta", max: 999_999_999_999 },
  "muori.brothMoon": { label: "kuunkierto, jolla muori viimeksi keitti sydänlientä", max: 9999 },
  /** Väijytyksen jälkeiset suojatut karttasiirrot. */
  "ambush.cooldown": { label: "karttasiirrot, joilla väijytystä ei vielä voi tulla edellisen väijytyksen jälkeen", max: 4 },
  /** Kukin askel lisää 0,5 prosenttiyksikköä perusprosenttiin. */
  "ambush.chanceSteps": { label: "väijytyksen todennäköisyyttä kerryttäneet askeleet", max: 198 },
};

/** Maailmanesineiden instanssitunnisteet ihmisen luettavina nimina (yhteenvetoa varten). */
export const SCENE_ITEM_LABELS: Record<string, string> = {
  "lakeside.sage-pack": "tietäjän tuohikontti rannalla",
  "@archerYard.table-flatbread": "jousineidon talon pöydän rieskat",
  "@archerYard.table-dried-fish": "jousineidon talon pöydän kuivatut kalat",
  "@otherYard.table-flatbread": "toisen talon pöydän rieskat",
  "@otherYard.table-dried-fish": "toisen talon pöydän kuivatut kalat",
  "lakefarm.table-flatbread": "Koivurannan ruokapöydän rieskat",
  "lakefarm.table-dried-fish": "Koivurannan kalapöydän kuivatut kalat",
  "smithy.spear": "sepän kauppatelineen keihäs",
  "smithy.greaves": "vanhasta tallennuksesta jo noudetut säärisuojat",
};

/** Kuun vaiheet 0–7 samassa järjestyksessä kuin kartan kalenteri (0 = uusikuu, 4 = täysikuu). */
export const MOON_PHASE_NAMES = [
  "uusikuu",
  "kasvava sirppi",
  "ensimmäinen neljännes",
  "kasvava kupera kuu",
  "täysikuu",
  "vähenevä kupera kuu",
  "viimeinen neljännes",
  "vähenevä sirppi",
] as const;

export function isKnownFlag(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(FLAGS, id);
}

export function isKnownCounter(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(COUNTERS, id);
}
