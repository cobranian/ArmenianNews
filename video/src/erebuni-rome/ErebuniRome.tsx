// Un Short hors file : « Erevan, plus vieille que Rome », en sept langues.
// Même gabarit, même photo et même crédit que le Short Erebouni de la file
// (forteresse-d-erebouni-et-la-fondation-d-erevan), mais un autre récit et
// une autre musique (« Echoes of Forgotten Kingdoms », épique : le Short
// Erebouni a déjà le duduk de SERGO.TEL).
//
// Il n'est PAS dans src/data/culture/ : sync.mjs ne le voit pas, la file
// automatique ne l'enverra jamais. Publié à la main sur YouTube ; ses Reels
// passent par reels.json sous la clé VARIANT_KEY (scripts/lib/social.mjs,
// reelItems), qui reprend l'URL et l'image de l'article Erebouni.
//
// Une entorse assumée à la règle 1 de FORMAT.md : la date de Rome (753 av.
// J.-C.) n'est pas dans l'article fr.md. Elle est présentée pour ce qu'elle
// est, une date de tradition. Tout le reste vient de l'article (noms et
// termes de chaque <lang>.md).
import React from "react";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import type { Copy, Fact, Lang } from "../garni/content";
import { FactScene, Outro } from "../garni/Scenes";
import { FADE, OUTRO, SCENE } from "../garni/GarniShort";
import { copyFor } from "../shorts/ShortVideo";
import { ShortMusic } from "../shorts/music";

export const SLUG = "forteresse-d-erebouni-et-la-fondation-d-erevan";
// Nom du fichier rendu (out/<lang>/<FILE>.mp4) et de la variante de Reel.
export const FILE = "erevan-plus-vieille-que-rome";

type Text = { facts: Fact[]; outroTitle: string; ytTitle: string; ytLead: string };

export const TEXTS: Record<Lang, Text> = {
  fr: {
    facts: [
      { eyebrow: "Erevan · Rome", title: "Plus vieille que Rome", text: "Erevan est née en 782 av. J.-C., 29 ans avant Rome. Et contrairement à Rome, elle a un acte de naissance." },
      { eyebrow: "Rome · la tradition", title: "753 av. J.-C.", text: "La date de Rome vient de la légende de Romulus et Rémus. Celle d'Erevan est gravée dans la pierre.", big: true },
      { eyebrow: "Urartu · 782 av. J.-C.", title: "Argishti Ier, fils de Menua", text: "Le roi d'Urartu fait bâtir une forteresse sur la colline d'Arin Berd, au-dessus de la plaine de l'Ararat." },
      { eyebrow: "Pas une simple demeure", title: "Un verrou militaire", text: "Un centre administratif, militaire et religieux, pour sécuriser la frontière nord du royaume." },
      { eyebrow: "Gravé en cunéiforme", title: "« Erebouni »", text: "Le texte la proclame Erebouni, « pour la gloire de Biainili et pour intimider les ennemis du roi »." },
      { eyebrow: "Arin Berd · 1950", title: "L'acte de naissance retrouvé", text: "Le 25 octobre 1950, les fouilles mettent au jour les inscriptions de fondation de la forteresse." },
      { eyebrow: "Erebouni → Erevan", title: "Un nom de 28 siècles", text: "Les linguistes rattachent le terme urartéen erebu-ni au nom d'Erevan. Rome ou Erevan : vous le saviez ?" },
    ],
    outroTitle: "Erebouni, berceau d'Erevan",
    ytTitle: "Erevan est plus vieille que Rome, et la pierre le prouve",
    ytLead:
      "Rome date sa fondation d'une légende, 753 av. J.-C. Erevan a mieux : l'inscription cunéiforme du roi Argishti Ier, qui fonde la forteresse d'Erebouni en 782 av. J.-C.",
  },
  en: {
    facts: [
      { eyebrow: "Yerevan · Rome", title: "Older than Rome", text: "Yerevan was born in 782 BC, 29 years before Rome. And unlike Rome, it has a birth certificate." },
      { eyebrow: "Rome · the tradition", title: "753 BC", text: "Rome's date comes from the legend of Romulus and Remus. Yerevan's is carved in stone.", big: true },
      { eyebrow: "Urartu · 782 BC", title: "Argishti I, son of Menua", text: "The king of Urartu builds a fortress on Arin Berd hill, overlooking the Ararat plain." },
      { eyebrow: "Not just a residence", title: "A military stronghold", text: "An administrative, military and religious center, built to secure the kingdom's northern border." },
      { eyebrow: "Carved in cuneiform", title: "“Erebuni”", text: "The text proclaims it Erebuni, “for the glory of Biainili and to instill fear in the king's enemies.”" },
      { eyebrow: "Arin Berd · 1950", title: "The birth certificate found", text: "On October 25, 1950, excavations unearthed the fortress's foundation inscriptions." },
      { eyebrow: "Erebuni → Yerevan", title: "A name 28 centuries old", text: "Linguists link the Urartian term erebu-ni to the name Yerevan. Rome or Yerevan: did you know?" },
    ],
    outroTitle: "Erebuni, birthplace of Yerevan",
    ytTitle: "Yerevan is older than Rome, and the stone proves it",
    ytLead:
      "Rome dates its founding to a legend, 753 BC. Yerevan has better: the cuneiform inscription of King Argishti I, who founded Erebuni Fortress in 782 BC.",
  },
  de: {
    facts: [
      { eyebrow: "Jerewan · Rom", title: "Älter als Rom", text: "Jerewan wurde 782 v. Chr. gegründet, 29 Jahre vor Rom. Und anders als Rom hat es eine Geburtsurkunde." },
      { eyebrow: "Rom · die Überlieferung", title: "753 v. Chr.", text: "Roms Datum stammt aus der Sage von Romulus und Remus. Das von Jerewan ist in Stein gemeisselt.", big: true },
      { eyebrow: "Urartu · 782 v. Chr.", title: "Argischti I., Sohn des Menua", text: "Der König von Urartu lässt auf dem Hügel Arin-Berd eine Festung über der Ararat-Ebene errichten." },
      { eyebrow: "Mehr als ein Wohnsitz", title: "Ein militärisches Bollwerk", text: "Ein Verwaltungs-, Militär- und Kultzentrum, das die Nordgrenze des Reiches sichern sollte." },
      { eyebrow: "In Keilschrift gemeisselt", title: "«Erebuni»", text: "Der Text nennt sie Erebuni, «zum Ruhm von Biainili und zur Einschüchterung der Feinde des Königs»." },
      { eyebrow: "Arin-Berd · 1950", title: "Die Geburtsurkunde gefunden", text: "Am 25. Oktober 1950 legten die Ausgrabungen die Gründungsinschriften der Festung frei." },
      { eyebrow: "Erebuni → Jerewan", title: "Ein Name aus 28 Jahrhunderten", text: "Sprachforscher verbinden das urartäische erebu-ni mit dem Namen Jerewan. Rom oder Jerewan: Wussten Sie es?" },
    ],
    outroTitle: "Erebuni, die Wiege von Jerewan",
    ytTitle: "Jerewan ist älter als Rom, und der Stein beweist es",
    ytLead:
      "Rom datiert seine Gründung nach einer Sage, 753 v. Chr. Jerewan hat Besseres: die Keilinschrift von König Argischti I., der 782 v. Chr. die Festung Erebuni gründete.",
  },
  it: {
    facts: [
      { eyebrow: "Erevan · Roma", title: "Più antica di Roma", text: "Erevan nasce nel 782 a.C., 29 anni prima di Roma. E a differenza di Roma, ha un atto di nascita." },
      { eyebrow: "Roma · la tradizione", title: "753 a.C.", text: "La data di Roma viene dalla leggenda di Romolo e Remo. Quella di Erevan è incisa nella pietra.", big: true },
      { eyebrow: "Urartu · 782 a.C.", title: "Argishti I, figlio di Menua", text: "Il re di Urartu fa costruire una fortezza sulla collina di Arin Berd, sopra la piana dell'Ararat." },
      { eyebrow: "Non una semplice dimora", title: "Un baluardo militare", text: "Un centro amministrativo, militare e religioso, per proteggere la frontiera settentrionale del regno." },
      { eyebrow: "Inciso in cuneiforme", title: "«Erebuni»", text: "Il testo la proclama Erebuni, «per la gloria di Biainili e per intimidire i nemici del re»." },
      { eyebrow: "Arin Berd · 1950", title: "L'atto di nascita ritrovato", text: "Il 25 ottobre 1950 gli scavi riportano alla luce le iscrizioni di fondazione della fortezza." },
      { eyebrow: "Erebuni → Erevan", title: "Un nome di 28 secoli", text: "I linguisti collegano il termine urarteo erebu-ni al nome di Erevan. Roma o Erevan: lo sapevate?" },
    ],
    outroTitle: "Erebuni, culla di Erevan",
    ytTitle: "Erevan è più antica di Roma, e la pietra lo prova",
    ytLead:
      "Roma data la sua fondazione da una leggenda, il 753 a.C. Erevan ha di meglio: l'iscrizione cuneiforme del re Argishti I, che fonda la Fortezza di Erebuni nel 782 a.C.",
  },
  es: {
    facts: [
      { eyebrow: "Ereván · Roma", title: "Más antigua que Roma", text: "Ereván nació en el 782 a. C., 29 años antes que Roma. Y a diferencia de Roma, tiene partida de nacimiento." },
      { eyebrow: "Roma · la tradición", title: "753 a. C.", text: "La fecha de Roma viene de la leyenda de Rómulo y Remo. La de Ereván está grabada en la piedra.", big: true },
      { eyebrow: "Urartu · 782 a. C.", title: "Argishti I, hijo de Menua", text: "El rey de Urartu manda levantar una fortaleza en la colina de Arin Berd, sobre la llanura del Ararat." },
      { eyebrow: "No una simple morada", title: "Un baluarte militar", text: "Un centro administrativo, militar y religioso, para asegurar la frontera norte del reino." },
      { eyebrow: "Grabado en cuneiforme", title: "«Erebuni»", text: "El texto la proclama Erebuni, «para la gloria de Biainili y para intimidar a los enemigos del rey»." },
      { eyebrow: "Arin Berd · 1950", title: "La partida de nacimiento hallada", text: "El 25 de octubre de 1950, las excavaciones sacan a la luz las inscripciones de fundación de la fortaleza." },
      { eyebrow: "Erebuni → Ereván", title: "Un nombre de 28 siglos", text: "Los lingüistas vinculan el término urarteo erebu-ni con el nombre de Ereván. Roma o Ereván: ¿lo sabías?" },
    ],
    outroTitle: "Erebuni, cuna de Ereván",
    ytTitle: "Ereván es más antigua que Roma, y la piedra lo demuestra",
    ytLead:
      "Roma fecha su fundación en una leyenda, el 753 a. C. Ereván tiene algo mejor: la inscripción cuneiforme del rey Argishti I, que funda la fortaleza de Erebuni en el 782 a. C.",
  },
  hy: {
    facts: [
      { eyebrow: "Երևան · Հռոմ", title: "Հռոմից ավելի հին", text: "Երևանը ծնվել է մ.թ.ա. 782 թ., Հռոմից 29 տարի առաջ։ Եվ ի տարբերություն Հռոմի՝ ունի ծննդյան վկայական։" },
      { eyebrow: "Հռոմ · ավանդություն", title: "Մ.թ.ա. 753 թ.", text: "Հռոմի թվականը գալիս է Ռոմուլոսի և Ռեմոսի առասպելից։ Երևանինը փորագրված է քարին։", big: true },
      { eyebrow: "Ուրարտու · մ.թ.ա. 782 թ.", title: "Արգիշտի Ա, Մենուայի որդի", text: "Ուրարտուի արքան ամրոց է կառուցում Արին բերդ բլրի վրա՝ Արարատյան դաշտի վերևում։" },
      { eyebrow: "Ոչ միայն նստավայր", title: "Ռազմական հենակետ", text: "Վարչական, ռազմական և կրոնական կենտրոն՝ թագավորության հյուսիսային սահմանն ապահովելու համար։" },
      { eyebrow: "Սեպագիր արձանագրություն", title: "«Էրեբունի»", text: "Տեքստը այն հռչակում է Էրեբունի՝ «Բիայնիլիի փառքի և թշնամի երկրներին սարսափեցնելու համար»։" },
      { eyebrow: "Արին բերդ · 1950", title: "Ծննդյան վկայականը գտնվեց", text: "1950 թ. հոկտեմբերի 25-ին պեղումները բացահայտեցին ամրոցի հիմնադրման արձանագրությունները։" },
      { eyebrow: "Էրեբունի → Երևան", title: "28 դարի անուն", text: "Լեզվաբանները ուրարտական erebu-ni եզրույթը կապում են Երևան անվան հետ։ Հռոմ, թե Երևան․ գիտեի՞ք։" },
    ],
    outroTitle: "Էրեբունի՝ Երևանի օրրանը",
    ytTitle: "Երևանը Հռոմից ավելի հին է, և քարն է դա ապացուցում",
    ytLead:
      "Հռոմն իր հիմնադրումը թվագրում է առասպելով՝ մ.թ.ա. 753 թ.։ Երևանն ունի ավելին՝ Արգիշտի Ա արքայի սեպագիր արձանագրությունը, որը մ.թ.ա. 782 թ. հիմնադրում է Էրեբունի ամրոցը։",
  },
  ru: {
    facts: [
      { eyebrow: "Ереван · Рим", title: "Старше Рима", text: "Ереван родился в 782 году до н. э., на 29 лет раньше Рима. И в отличие от Рима, у него есть свидетельство о рождении." },
      { eyebrow: "Рим · предание", title: "753 год до н. э.", text: "Дата Рима восходит к легенде о Ромуле и Реме. Дата Еревана высечена в камне.", big: true },
      { eyebrow: "Урарту · 782 год до н. э.", title: "Аргишти I, сын Менуа", text: "Царь Урарту строит крепость на холме Арин-Берд, над Араратской равниной." },
      { eyebrow: "Не просто резиденция", title: "Военный оплот", text: "Административный, военный и религиозный центр для защиты северной границы царства." },
      { eyebrow: "Высечено клинописью", title: "«Эребуни»", text: "Текст нарекает её Эребуни «для могущества страны Биайнили и для устрашения вражеских стран»." },
      { eyebrow: "Арин-Берд · 1950", title: "Свидетельство найдено", text: "25 октября 1950 года раскопки открыли закладные надписи крепости." },
      { eyebrow: "Эребуни → Ереван", title: "Имя длиной в 28 веков", text: "Лингвисты связывают урартское слово erebu-ni с названием Ереван. Рим или Ереван: вы знали?" },
    ],
    outroTitle: "Эребуни, колыбель Еревана",
    ytTitle: "Ереван старше Рима, и камень это доказывает",
    ytLead:
      "Рим ведёт своё основание от легенды, 753 год до н. э. У Еревана есть нечто лучшее: клинописная надпись царя Аргишти I, основавшего крепость Эребуни в 782 году до н. э.",
  },
};

const copy = (lang: Lang): Copy => {
  const base = copyFor(SLUG, lang);
  const t = TEXTS[lang];
  return { ...base, facts: t.facts, outro: { ...base.outro, title: t.outroTitle } };
};

export const erebuniRomeDuration = (lang: Lang) => TEXTS[lang].facts.length * SCENE + OUTRO - TEXTS[lang].facts.length * FADE;

export const ErebuniRome: React.FC<{ lang: Lang }> = ({ lang }) => {
  const c = copy(lang);
  return (
    <>
      <ShortMusic slug={SLUG} track="echoes" />
      <TransitionSeries>
        {c.facts.map((fact, i) => (
          <React.Fragment key={i}>
            <TransitionSeries.Sequence durationInFrames={SCENE} name={`Fait ${i + 1}`}>
              <FactScene fact={fact} copy={c} first={i === 0} />
            </TransitionSeries.Sequence>
            <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: FADE })} />
          </React.Fragment>
        ))}
        <TransitionSeries.Sequence durationInFrames={OUTRO} name="Fin">
          <Outro copy={c} />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </>
  );
};
