import type { Language } from "../i18n";
import { itemCount, taggedItemCount, type CampaignState, type SiteInstance } from "../map/campaign";
import { homeCacheStacks } from "../map/homeCache";
import { fatherState } from "../map/homeFather";
import { HEALING_ESKER_ID } from "../map/huntGrounds";
import { HOME_SITE_ID, LAKE_FARM_SITE_ID, LOUHI_CAIRN_ID, MUORI_SITE_ID, HERB_BOG_SITE_ID, OFFERING_CAIRN_ID, SAGE_SITE_ID, instanceSiteDefinition, siteUnlocked } from "../map/sites";
import { FIRST_RAIDER_CAMP_ID, SECOND_RAIDER_CAMP_ID, raiderCharmTaken } from "../map/storySites";
import { resolveSiteId } from "./instances";
import { BROTH_MEAT, FRESH_PLANT_FLAG } from "./herbNeeds";
import { counterValue } from "./state";
import { LAKE_FARM_HIDES } from "./lakeFarmDialogue";

export interface QuestJournalEntry {
  id: string;
  text: string;
  site?: SiteInstance;
}

interface QuestStep {
  fi: string;
  en: string;
  siteId?: string;
}

interface QuestContext {
  state: CampaignState;
  has: (flag: string) => boolean;
  knows: (siteId: string) => boolean;
  taken: (instance: string) => boolean;
}

/** Molempien tietäjien lupaukset pidetään erillisinä: maksu kuuluu sen saaneelle opettajalle. */
function healingLessonStep({ state, has, knows }: QuestContext, forest: boolean): QuestStep | undefined {
  if (has("song.heal.learned")) return;
  const prefix = forest ? "sagehome" : "sage";
  const teacher = forest ? "Käräjäkivien tietäjä" : "Rannan tietäjä";
  const teacherEn = forest ? "The sage at the gathering stones" : "The lakeside sage";
  const siteId = forest ? "sagehome" : SAGE_SITE_ID;
  if (has(prefix + ".healPaid")) return {
    fi: teacher + " sai opetukseen tarvitsemansa tarvikkeet. Opettele häneltä verenseisautuslaulu.",
    en: teacherEn + " received the requested payment. Learn the blood-staunching song from them.",
    siteId,
  };
  if (!has(prefix + ".healAsked")) return;
  const salt = forest ? !has("healing.lakesideSalt") : has("healing.lakesideSalt");
  if (salt) return itemCount(state.player.inventory, "salt_pouch") ? {
    fi: teacher + " tarvitsee nassakan suolaa opettaakseen minulle verenseisautuslaulun. Vie suola hänelle.",
    en: teacherEn + " asked for a pouch of salt for the blood-staunching song. Bring it to them.",
    siteId,
  } : {
    fi: teacher + " pyysi nassakan suolaa. Sitä voi ostaa vaikka kaukomaiden kauppiailta.",
    en: teacherEn + " asked for a pouch of salt. Traders from distant lands sell it.",
    siteId: "market",
  };
  if (itemCount(state.player.inventory, "moose_antlers")) return {
    fi: teacher + " tarvitsee hirvaansarvet opettaakseen minulle verenseisautuslaulun. Vie sarvet hänelle.",
    en: teacherEn + " asked for moose antlers for the blood-staunching song. Bring them the antlers.",
    siteId,
  };
  if (has("lakefarm.antlersAsked") && !has("lakefarm.antlersSold")) return {
    fi: teacher + " pyysi hirvaansarvet. Koivurannan isäntä myy sarvensa pronssista tai lihasta.",
    en: teacherEn + " asked for moose antlers. The farmer at Birch Shore will sell a pair for bronze or meat.",
    siteId: LAKE_FARM_SITE_ID,
  };
  return knows(HEALING_ESKER_ID) ? {
    fi: teacher + " pyysi hirvaansarvet ja neuvoi urosapajalle harjulle. Hanki sarvet sieltä.",
    en: teacherEn + " asked for moose antlers and pointed out a bull’s hunting ground on the esker. Get the antlers there.",
    siteId: HEALING_ESKER_ID,
  } : {
    fi: teacher + " pyysi hirvaansarvet. Kysy häneltä, mistä löydät uuden urosapajan.",
    en: teacherEn + " asked for moose antlers. Ask them where to find another bull.",
    siteId,
  };
}

/** Ensimmäinen voimassa oleva vaihe per tehtävä. Tila kuuluu dialogeille ja säännöille. */
const QUESTS: Readonly<Record<string, (context: QuestContext) => QuestStep | undefined>> = {
  "power-rune": ({ has }) => {
    if (has("dream.forged")) return;
    if (has("dream.learned")) return {
      fi: "Opin voimariimun. Varusta haluamasi ase ja tao siihen riimu sepän pajalla.",
      en: "I learned the Rune of Power. Equip a weapon and forge the rune into it at the smithy.", siteId: "smithy",
    };
    if (has("dream.brewed")) return {
      fi: "Muorilla on tumman unen lientä. Etsi Väinämöinen unesta.",
      en: "The crone has brewed the draught of dark sleep. Find Väinämöinen in the dream.", siteId: MUORI_SITE_ID,
    };
    if (has("dream.asked")) {
      const viper = has("dream.viper"), mushrooms = has("dream.mushrooms");
      if (viper && mushrooms) return {
        fi: "Vie kylmä kyy ja unisienet muorille.", en: "Bring the cold viper and dream mushrooms to the crone.", siteId: MUORI_SITE_ID,
      };
      return {
        fi: "Hae yrttisuolta " + [!viper && "kylmä kyy länsikiven kupeesta", !mushrooms && "unisieniä etelälaidan männyn alta"].filter(Boolean).join(" ja ") + ".",
        en: "Search the herb bog for " + [!viper && "a cold viper by the west rock", !mushrooms && "dream mushrooms under the southern pine"].filter(Boolean).join(" and ") + ".",
        siteId: HERB_BOG_SITE_ID,
      };
    }
    if (has("dream.sage")) return {
      fi: "Väinämöisen voi tavoittaa unesta. Kuka rohtonainen tai noita-akka osaisi keittää tumman unen sieniliemen?",
      en: "Väinämöinen can be reached in dreams. Which herb woman or witch could brew the mushroom draught of dark sleep?",
    };
    if (has("dream.smith")) return {
      fi: "Kysy rannan tietäjältä, kuka osaa takoa riimuja.", en: "Ask the lakeside sage who can forge runes.", siteId: SAGE_SITE_ID,
    };
  },
  // Matkan henkilökohtainen syy pysyy auki: siskon ja äidin tarina jatkuu myöhemmin.
  "find-family": ({ has }) => {
    if (has("campaign.won")) return {
      fi: "Sisko on turvassa. Äiti vietiin veneellä Pohjolaan.",
      en: "Your sister is safe. Mother was taken by boat to Pohjola.",
    };
    if (!has("home.arrived")) return;
    return has("home.tracksSeen") ? {
      fi: "Äiti ja sisko vietiin kotirannasta veneellä elossa. Etsi heidät.",
      en: "Mother and sister were taken from the home shore by boat, alive. Find them.",
    } : {
      fi: "Koti on poltettu ja isä tapettu. Etsi äiti ja sisko.",
      en: "Your home is burned and your father killed. Find your mother and sister.",
    };
  },
  "old-aunt": ({ has }) => {
    if (!has("home.left") || has("rumor.heard")) return;
    return has("muori.farmDirected") ? {
      fi: "Muori neuvoi lähimpään taloon. Kysy emännältä, mitä teillä liikkuu.",
      en: "The old woman pointed out the nearest farm. Ask the housewife what moves on the roads.",
      siteId: "@nearestYard",
    } : {
      fi: "Äidin täti, rohtomuori, asuu yksin metsässä kotirannan lähellä. Kysy häneltä hyökkääjistä.",
      en: "Mother’s aunt, an old herb woman, lives alone in the forest near the home shore. Ask her about the attackers.",
      siteId: MUORI_SITE_ID,
    };
  },
  "swamp-song": ({ has }) => {
    if (!has("song.bog.unknown") || !has("muori.herbsAsked")) return;
    if (has("muori.herbsGiven")) return {
      fi: "Muori sai rohtonsa. Harjoittele hänen luonaan Suolaulu.",
      en: "The old woman has her remedies. Practise the Swamp Song with her.",
      siteId: MUORI_SITE_ID,
    };
    const viper = has("herbs.viper"), plant = has("herbs.marshTea");
    if (viper && plant) return {
      fi: "Kalman kyy ja suonsilmän suopursu ovat mukana. Vie ne muorille.",
      en: "You have the grave viper and the marsh tea. Bring them to the old woman.",
      siteId: MUORI_SITE_ID,
    };
    return viper ? {
      fi: "Kalman kyy on mukana. Hae vielä suopursu perimmäisen suonsilmän partaalta.",
      en: "You have the grave viper. Now find marsh tea beside the farthest bog pool.",
      siteId: HERB_BOG_SITE_ID,
    } : plant ? {
      fi: "Suopursu on mukana. Hae vielä kalman kyy kiven kupeesta.",
      en: "You have the marsh tea. Now find the grave viper beside a stone.",
      siteId: HERB_BOG_SITE_ID,
    } : {
      fi: "Muori opettaa Suolaulun, jos tuot hänelle läheiseltä suolta kalman kyyn ja suonsilmän suopursun.",
      en: "The old woman will teach you the Swamp Song if you bring her a grave viper and marsh tea from the nearby bog.",
      siteId: HERB_BOG_SITE_ID,
    };
  },
  // Vapaaehtoinen: rivi katoaa, kun isä on saatettu tai neljä yötä on kulunut.
  "father-rest": ({ state, has }) => {
    if (!has("muori.burialUrged") || fatherState(state) !== "covered") return;
    return {
      fi: "Muori antoi eväät isälle. Kokoa kotipihasta halot, tuohet ja rantakivet ja rakenna rovio isän luona, ennen kuin neljä yötä on kulunut kotoa lähdöstä.",
      en: "The old woman gave you food for your father. Gather firewood, birch bark and shore stones in the home yard and build his pyre where he lies, before four nights have passed since you left.",
      siteId: HOME_SITE_ID,
    };
  },
  "heart-broth": ({ state, has }) => {
    if (!has("muori.brothAsked")) return;
    const meat = taggedItemCount(state.player.inventory, "meat") >= BROTH_MEAT;
    if (!has(FRESH_PLANT_FLAG)) return {
      fi: `Hae muorin sydänliemeen tuore suopursu suolta${meat ? ". Lihaa on jo tarpeeksi." : " ja kaksi palaa lihaa."}`,
      en: `Fetch fresh marsh tea from the bog for the old woman's heart broth${meat ? ". You already have enough meat." : ", and two pieces of meat."}`,
      siteId: HERB_BOG_SITE_ID,
    };
    return meat ? {
      fi: "Suopursu ja liha ovat mukana. Vie ne muorille sydänliemeen.",
      en: "You have the marsh tea and the meat. Take them to the old woman for the heart broth.",
      siteId: MUORI_SITE_ID,
    } : {
      fi: "Tuore suopursu on mukana. Hanki vielä kaksi palaa lihaa muorin sydänliemeen.",
      en: "You have the fresh marsh tea. The old woman's heart broth still needs two pieces of meat.",
    };
  },
  "farm-raid": ({ has }) => {
    if (!has("farmRaid.begun") || has("farmRaid.won") || has("farmRaid.lost")) return;
    return {
      fi: "Nuoren urhon maatilalta nousee savu. Vainolaiset ovat pihassa: ehdi sinne ennen kuin talo palaa.",
      en: "Smoke rises from the young warrior’s farm. Raiders are in the yard: get there before the house burns.",
      siteId: "@otherYard",
    };
  },
  "raider-trail": ({ state, has, knows }) => {
    if ((!has("rumor.heard") && !has("raiders.firstGiven")) || has("sage.charmSeen") || raiderCharmTaken(state)) return;
    if (has("raiders.defeated")) return {
      fi: "Vainolaiset on voitettu. Etsi noitakalu heidän leiristään.",
      en: "The raiders are defeated. Find the charm in their camp.",
      siteId: has("raiders.secondGiven") ? SECOND_RAIDER_CAMP_ID : FIRST_RAIDER_CAMP_ID,
    };
    if (has("raiders.secondFromPrisoner")) return {
      fi: "Vanki neuvoi leirin, jossa on vielä vartijoita. Tutki se.",
      en: "The prisoner pointed out a guarded camp. Investigate it.",
      siteId: SECOND_RAIDER_CAMP_ID,
    };
    if (has("raiders.secondGiven")) return has("raiders.secondByUrho") ? {
      fi: "Nuori urho neuvoi vainolaisten leirin. Käy tutkimassa se.",
      en: "The young warrior pointed out the raiders’ camp. Go and investigate.",
      siteId: SECOND_RAIDER_CAMP_ID,
    } : {
      fi: "Toisen talon emäntä neuvoi vainolaisten leirin. Käy tutkimassa se.",
      en: "The housewife at the other farm pointed out the raiders’ camp. Go and investigate.",
      siteId: SECOND_RAIDER_CAMP_ID,
    };
    const fromArcher = has("raiders.firstFromArcher");
    const firstHouse = fromArcher ? "@archerYard" : "@otherYard";
    if (has("raiders.firstFromPrisoner")) return has("raiders.emptyVisited") ? {
      fi: "Vangin neuvoma leiri oli tyhjä. Kysy emänniltä tai toiselta vangilta, mihin väki siirtyi.",
      en: "The camp the prisoner pointed out was empty. Ask a housewife or another prisoner where the raiders went.",
      siteId: knows("@archerYard") || has("farmRaid.lost") ? "@archerYard" : "@otherYard",
    } : {
      fi: "Vanki neuvoi vanhan leiripaikan. Tutki se.",
      en: "The prisoner pointed out an old campsite. Investigate it.",
      siteId: FIRST_RAIDER_CAMP_ID,
    };
    if (has("raiders.emptyVisited") && !has("raiders.firstOccupied")) {
      if (!has("raiders.neighborSent")) return {
        fi: "Emännän neuvoma leiri oli tyhjä. Kysy häneltä tuoreempaa vihjettä.",
        en: "The camp the housewife pointed out was empty. Ask her for a fresher lead.",
        siteId: firstHouse,
      };
      if (fromArcher && has("farmRaid.lost")) return {
        fi: "Poltetun talon emäntä on jousineidon talossa. Kysy häneltä vainolaisista.",
        en: "The housewife of the burned farm is at the archer maiden’s house. Ask her about the raiders.",
        siteId: "@archerYard",
      };
      return fromArcher ? {
        fi: "Jousineidon talon emäntä neuvoi kysymään vainolaisista naapuritalossa.",
        en: "The housewife at the archer maiden’s farm suggested asking about the raiders at the neighbouring farm.",
        siteId: "@otherYard",
      } : {
        fi: "Toisen talon emäntä neuvoi kysymään vainolaisista jousineidon talossa.",
        en: "The housewife at the other farm suggested asking about the raiders at the archer maiden’s farm.",
        siteId: "@archerYard",
      };
    }
    if (has("raiders.firstGiven")) return {
      fi: fromArcher ? "Jousineidon talon emäntä kertoi mahdollisesta vainolaisleiristä. Käy tutkimassa se."
        : "Toisen talon emäntä kertoi mahdollisesta vainolaisleiristä. Käy tutkimassa se.",
      en: fromArcher ? "The housewife at the archer maiden’s farm heard of a possible raider camp. Go and investigate."
        : "The housewife at the other farm heard of a possible raider camp. Go and investigate.",
      siteId: FIRST_RAIDER_CAMP_ID,
    };
    return {
      fi: "Emäntä kertoi teillä liikkuvista vainolaisista. Kysy emänniltä, missä heidät nähtiin.",
      en: "A housewife told me about raiders on the roads. Ask the housewives where they were seen.",
      siteId: knows(firstHouse) ? firstHouse : "@archerYard",
    };
  },
  // Vihje voi tulla myös ennen noitakalua tai kesken uhriretken.
  "cairn-tip": ({ has, knows }) => {
    if (!knows(LOUHI_CAIRN_ID) || has("song.sleep.learned") || has("louhi.banished") || has("campaign.won")) return;
    if (has("merchant.drumOnly")) return {
      fi: "Kulkukauppias kuuli rummun vanhan kalmiston suunnalta. Käy katsomassa, kuka siellä rummuttaa.",
      en: "A travelling merchant heard a drum from the old burial ground. Find out who is playing it.",
      siteId: LOUHI_CAIRN_ID,
    };
    return {
      fi: "Louhi taikoo vanhalla kalmistolla. Selvitä, miten hänet saa karkotettua.",
      en: "Louhi works her magic at the old burial ground. Find out how to banish her.",
      siteId: LOUHI_CAIRN_ID,
    };
  },
  "sleep-of-pohjola": ({ state, has, knows }) => {
    if (has("campaign.won")) return;
    if (has("camp.cleared")) return {
      fi: "Vainolaisten leiri on hiljaa, ja sisko on siellä vielä sidottuna. Palaa vapauttamaan hänet.",
      en: "The raiders’ camp is silent, but your sister is still bound there. Go back and free her.",
      siteId: "camp",
    };
    if (has("camp.awake")) return {
      fi: "Vainolaisten pääleiri on hereillä, mutta portilla ei ole enää vahteja. Voita Kouranen ja hänen soturinsa.",
      en: "The raiders’ main camp is awake, but its gate is no longer guarded. Defeat Kouranen and the remaining warriors.",
      siteId: "camp",
    };
    if (has("louhi.banished")) return {
      fi: "Louhi on karkotettu ja vainolaisten pääleiri paljastui. Kaksi soturia vartioi sen porttia, ja asumuksissa on lisää väkeä.",
      en: "Louhi has been banished and the raiders’ main camp is revealed. Two warriors guard its gate, and more wait in the lodges.",
      siteId: "camp",
    };
    if (has("song.sleep.learned")) {
      if (!knows(LOUHI_CAIRN_ID)) return {
        fi: "Etsi Pohjolan loitsija. Kysele kulkukauppiailta tai antautuneilta vainolaisilta.",
        en: "Find the spellcaster of Pohjola. Explore or ask travelling merchants and prisoners.",
      };
      if (has("merchant.drumOnly")) return {
        fi: "Kulkukauppias kuuli synkän rummun vanhalta kalmistolta. Tutki paikka ja laula Pohjolan uni, jos löydät loitsijan.",
        en: "A travelling merchant heard a deep drum at the old burial ground. Investigate and sing the Sleep of Pohjola if you find the spellcaster.",
        siteId: LOUHI_CAIRN_ID,
      };
      return {
        fi: "Louhi taikoo vanhalla kalmistolla. Karkota hänet laulamalla Pohjolan uni hänen kuuluvillaan.",
        en: "Louhi weaves spells at the old burial ground. Banish her by singing the Sleep of Pohjola within her hearing.",
        siteId: LOUHI_CAIRN_ID,
      };
    }
    if (has("offering.made")) return {
      fi: "Uhri on annettu. Palaa rannan tietäjän luo opettelemaan Pohjolan uni.",
      en: "The offering is made. Return to the lakeside sage to learn the Sleep of Pohjola.",
      siteId: SAGE_SITE_ID,
    };
    if (has("sage.offeringAsked")) return {
      fi: "Tietäjä rannalla haluaa, että uhraan kaksi lihaa uhrikalmiston kuppikivelle Ukolle, Tapiolle ja Manalle menneille.",
      en: "The lakeside sage wants me to offer two pieces of meat at the cup-marked stone on the offering ground to Ukko, Tapio and the dead.",
      siteId: OFFERING_CAIRN_ID,
    };
    if (has("sage.charmSeen")) {
      if (!has("sage.advicePending")) return {
        fi: "Pyydä rannan tietäjää opettamaan Pohjolan uni.",
        en: "Ask the lakeside sage to teach you the Sleep of Pohjola.",
        siteId: SAGE_SITE_ID,
      };
      if (knows(LOUHI_CAIRN_ID) && !has("merchant.drumOnly")) return {
        fi: "Kerro rannan tietäjälle, että tiedät kalmiston, jolla Louhi majailee.",
        en: "Tell the lakeside sage you know the burial ground where Louhi dwells.",
        siteId: SAGE_SITE_ID,
      };
      return {
        fi: "Noitakalu on Pohjolan taikuutta. Kysy rannan tietäjältä, miten vainolaisten loitsun voisi murtaa.",
        en: "The charm bears the magic of Pohjola. Ask the lakeside sage how to break the raiders’ spell.",
        siteId: SAGE_SITE_ID,
      };
    }
    if (!itemCount(state.player.inventory, "pohja_charm")) {
      if (!homeCacheStacks(state).some(({ itemId }) => itemId === "pohja_charm")) return;
      return {
        fi: "Jätin noitakalun kotitalon kätköön. Tarvitsen sen mukaan, kun kysyn sen merkeistä.",
        en: "I left the charm in the homestead cache. I need it with me when I ask about its marks.",
        siteId: HOME_SITE_ID,
      };
    }
    if (has("emanta.charmDirected") || has("emanta_b.charmDirected")) return {
      fi: has("emanta.charmDirected") ? "Jousineidon talon emäntä neuvoi näyttämään noitakalun rannan tietäjälle."
        : "Toisen talon emäntä neuvoi näyttämään noitakalun rannan tietäjälle.",
      en: has("emanta.charmDirected") ? "The housewife at the archer maiden’s farm told me to show the charm to the lakeside sage."
        : "The housewife at the other farm told me to show the charm to the lakeside sage.",
      siteId: SAGE_SITE_ID,
    };
    if (raiderCharmTaken(state) && knows(SAGE_SITE_ID)) return {
      fi: "Löysin noitakalun. Näytä se rannan tietäjälle.",
      en: "I found a charm. Show it to the lakeside sage.",
      siteId: SAGE_SITE_ID,
    };
    if (raiderCharmTaken(state)) return {
      fi: "Löysin vainolaisleiristä noitakalun. Kysy emännältä, kuka tuntee sen merkit.",
      en: "I found a charm in the raiders’ camp. Ask a housewife who might recognise its marks.",
      siteId: has("raiders.firstFromArcher") ? "@archerYard" : "@otherYard",
    };
  },
  // Vihan Vimma ei ole pakollinen: loki muistuttaa siitä vain, kunnes leiri on voitettu.
  "fury-song": ({ has }) => {
    if (!has("louhi.banished") || has("song.fury.learned") || has("campaign.won") || has("camp.cleared")) return;
    return has("sage.furyTold") ? {
      fi: "Käräjäkivien tietäjä osaa laulun, joka kestää tulta vastaan. Kerro, että Louhi on poissa.",
      en: "The sage at the gathering stones knows a song that stands against fire. Tell them that Louhi is gone.",
      siteId: "sagehome",
    } : {
      fi: "Kerro tietäjälle, että Louhi on karkotettu. Hän voi tietää, kuka leirissä laulaa.",
      en: "Tell a sage that Louhi is banished. They may know who sings in the camp.",
      siteId: SAGE_SITE_ID,
    };
  },
  "archer-wound": ({ has }) => {
    if (has("archer.dead") || has("archer.gaveSword")) return;
    if (has("archer.healed")) return {
      fi: "Jousineito on parantunut ja haluaa kiittää. Puhu hänelle kotipihassa.",
      en: "The archer maiden has recovered and wants to thank me. Speak to her at her farm.",
      siteId: "@archerYard",
    };
    if (!has("archer.wounded") || (!has("archer.helpHeard") && !has("emanta.healerDirected"))) return;
    if (has("song.heal.learned")) return {
      fi: "Laula verenseisautuslaulu jousineidon vuoteen lähellä. Hän kuolee, jos lähdet pihasta parantamatta häntä.",
      en: "Sing the blood-staunching song near the archer maiden’s bed. She will die if you leave the farm without healing her.",
      siteId: "@archerYard",
    };
    if (has("sage.healAsked") || has("sagehome.healAsked")) return;
    if (has("emanta.healerDirected")) return {
      fi: "Jousineidon talon emäntä neuvoi kysymään rannan tietäjältä verenseisautuslaulua.",
      en: "The housewife at the archer maiden’s farm told me to ask the lakeside sage for a blood-staunching song.",
      siteId: SAGE_SITE_ID,
    };
    if (has("archer.helpHeard")) return {
      fi: "Haavoittunut jousineito pyysi verenseisautuslaulua. Kysy emännältä, kuka voisi opettaa sen.",
      en: "The wounded archer maiden asked for a blood-staunching song. Ask the housewife who can teach it.",
      siteId: "@archerYard",
    };
  },
  "healing-lakeside": (context) => healingLessonStep(context, false),
  "healing-stones": (context) => healingLessonStep(context, true),
  "archers-word": ({ has }) => {
    if (has("archer.wordSent") && !has("archer.wordDelivered")) return {
      fi: "Jousineito pyysi kertomaan pajalla kisällille, että hän on kotona haavoittuneena.",
      en: "The archer maiden asked me to tell the apprentice at the smithy that she is home wounded.",
      siteId: "smithy",
    };
  },
  "visit-archer": ({ has }) => {
    if (has("smithy.salliToldArcherYard") && !has("archer.met") && !has("archer.arrowsGiven")
      && !has("archer.toldSmithy") && !has("archer.toldEsker") && !has("archer.healed") && !has("archer.dead")) return {
      fi: "Sepän kisälli kertoi jousineidosta ja neuvoi käymään hänen kotitalossaan.",
      en: "The smith’s apprentice told me about the archer maiden and suggested visiting her farm.",
      siteId: "@archerYard",
    };
  },
  "strength-song": ({ state, has }) => {
    if (has("song.strength.learned")) return;
    if (counterValue(state.engine, "sagehome.bronzePieces") > 0) return {
      fi: "Metsän tietäjä odottaa käräjäkivillä. Pronssi on kivellä, joten voit aloittaa voimistavan laulun harjoituksen.",
      en: "The forest sage is waiting at the gathering stones. The bronze is on the stone and the strength song lesson can begin.",
      siteId: "sagehome",
    };
    if (has("sagehome.bronzeAsked") || has("sagehome.lessonFailed")) return {
      fi: "Metsän tietäjä tarvitsee käräjäkiville pronssia täyden rannerenkaan verran voimistavaa laulua varten.",
      en: "The forest sage needs a bracelet’s worth of bronze at the gathering stones for the strength song.",
      siteId: "sagehome",
    };
    if (has("sagehome.stonesDirected")) return {
      fi: "Metsän tietäjä neuvoi seuraamaan häntä käräjäkiville kysymään voimistavaa laulua.",
      en: "The forest sage told me to follow them to the gathering stones to ask about the strength song.",
      siteId: "sagehome",
    };
  },
  "smiths-exchange": ({ has, taken }) => {
    if (taken("smithy.spear")) {
      if (!has("smithy.exchangeOpen") || taken("smithy.greaves")) return;
      return {
        fi: "Säärisuojat on jo maksettu. Pyydä ne Kalevalan sepältä.",
        en: "The greaves are already paid for. Ask the smith of Kalevala for them.",
        siteId: "smithy",
      };
    }
    if (has("smithy.exchangeOpen") && has("smithy.leafSpear")) return {
      fi: "Seppä sai lihat. Ota lehtikeihäs pajan telineestä.",
      en: "The smith has the meat. Take the leaf-bladed spear from the rack at the smithy.",
      siteId: "smithy",
    };
    if (has("smithy.exchangeOpen")) return {
      fi: "Seppä sai lihat. Ota keihäs pajan telineestä.",
      en: "The smith has the meat. Take the spear from the rack at the smithy.",
      siteId: "smithy",
    };
    if (has("smithy.exchangeAsked")) return {
      fi: "Kalevalan seppä pyysi keihäästä kahdeksan lihaa. Vie lihat pajalle.",
      en: "The smith of Kalevala wants eight cuts of meat for a spear. Bring the meat to the smithy.",
      siteId: "smithy",
    };
  },
  "sage-pack": ({ state, has, taken }) => {
    if (!state.player.inventory.backpack && has("sage.permission") && !taken("lakeside.sage-pack")) return {
      fi: "Rannan tietäjä antoi luvan ottaa tuohikontin mökistä.",
      en: "The lakeside sage gave me permission to take the birch-bark pack from the cottage.",
      siteId: SAGE_SITE_ID,
    };
  },
  "birch-shore-salt": ({ state, has }) => {
    if (has("lakefarm.saltPaid")) {
      if (counterValue(state.engine, "lakefarm.hidesTaken") >= LAKE_FARM_HIDES) return;
      return {
        fi: "Koivurannan emäntä sai suolansa. Lupaamiaan hirvenvuotia on vielä noutamatta.",
        en: "The housewife at Birch Shore has her salt. Some of the promised moose hides are still waiting.",
        siteId: LAKE_FARM_SITE_ID,
      };
    }
    if (!has("lakefarm.saltAsked")) return;
    return itemCount(state.player.inventory, "salt_pouch") ? {
      fi: "Koivurannan emäntä lupasi kolme hirvenvuotaa suolanassakasta. Vie suola hänelle.",
      en: "The housewife at Birch Shore promised three moose hides for a pouch of salt. Bring her the salt.",
      siteId: LAKE_FARM_SITE_ID,
    } : {
      fi: "Koivurannasta on suola lopussa. Nassakan voi ostaa vaikka kaukomaiden kauppiailta.",
      en: "Birch Shore is out of salt. Traders from distant lands sell it by the pouch.",
      siteId: "market",
    };
  },
  "blood-atonement": ({ has }) => {
    if (has("blood.atonementAsked")) return {
      fi: "Surmasin armoa anoneita. Tietäjä neuvoi viemään kalmiston kuppikivelle pronssia renkaan verran ja kaksi lihaa.",
      en: "I killed those who begged for mercy. The sage told me to take a ring’s worth of bronze and two portions of meat to the cup stone at the burial ground.",
      siteId: OFFERING_CAIRN_ID,
    };
  },
  "birch-shore-amends": ({ has }) => {
    if (has("lakefarm.robbed")) return {
      fi: "Koivurannan emäntä haluaa lihapalan hyvitykseksi pöydältä viedystä ruoasta.",
      en: "The housewife at Birch Shore wants a piece of meat to make amends for the stolen food.",
      siteId: LAKE_FARM_SITE_ID,
    };
  },
  "archer-house-amends": ({ has }) => {
    if (has("emanta.robbed")) return {
      fi: "Jousineidon talon emäntä haluaa kaksi jänislihaa hyvitykseksi pöydältä viedystä ruoasta.",
      en: "The housewife at the archer maiden’s farm wants two portions of hare meat to make amends for the stolen food.",
      siteId: "@archerYard",
    };
  },
  "other-house-amends": ({ has }) => {
    if (has("emanta_b.robbed")) return {
      fi: "Toisen talon emäntä haluaa kaksi jänislihaa hyvitykseksi pöydältä viedystä ruoasta.",
      en: "The housewife at the other farm wants two portions of hare meat to make amends for the stolen food.",
      siteId: has("farmRaid.lost") ? "@archerYard" : "@otherYard",
    };
  },
};

/** Tunnistetun paikan täytyy olla tunnettu, olemassa ja avattu juuri tässä tallennuksessa. */
export function questJournalEntries(state: CampaignState, language: Language): QuestJournalEntry[] {
  const known = new Set(state.world.knownSiteIds);
  const sites = new Map(state.world.siteInstances.filter((site) => known.has(site.id)
    && siteUnlocked(instanceSiteDefinition(site), state.engine.flags)).map((site) => [site.id, site]));
  const knownSite = (siteId: string) => sites.get(resolveSiteId(state, siteId) ?? "");
  const context: QuestContext = {
    state,
    has: (flag) => state.engine.flags[flag] === true,
    knows: (siteId) => knownSite(siteId) !== undefined,
    taken: (instance) => state.world.sceneItems.takenInstanceIds.includes(instance),
  };
  return Object.entries(QUESTS).flatMap(([id, step]) => {
    const current = step(context);
    if (!current) return [];
    const site = current.siteId ? knownSite(current.siteId) : undefined;
    return [{ id, text: current[language], ...(site ? { site } : {}) }];
  });
}
