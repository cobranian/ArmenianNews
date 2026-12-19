import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { LANGS, langFromPath } from '../sites.config.js'
import { SITE_ID } from './site.js'
import { hyLongDate, hyMonthAbbr, hyWeekdayTime } from './hyDate.js'
import { relativeAge } from './relativeTime.js'
import { rubricStrings } from './rubricLabels.js'

// LANGS lives in sites.config.js because Node cannot parse JSX — the build
// scripts and tests run outside the browser and need this data as plain
// JavaScript. Re-export here for backward compatibility with existing code.
export { LANGS }

const STRINGS = {
  fr: {
    'site.title': 'Arménie Info',

    'nav.news': 'Actualités',
    'nav.radio': 'En direct',
    'nav.agenda': 'Agenda',
    'nav.games': 'Jeux',
    'nav.music': "Musique",
    'games.play': 'Jouer',
    'games.rules': 'Les règles',
    'nav.social': 'Réseaux',
    // Maillage interne (audit SEO du 21 août 2026) : les trois pages du site,
    // liées depuis chaque page — pied de page et « Voir aussi » des vues.
    'footer.pages': 'Pages du site',
    'footer.home': 'Accueil',
    'footer.rss': 'Flux RSS',
    'newsletter.title': 'La semaine arménienne, chaque lundi',
    'newsletter.label': 'Votre adresse e-mail',
    'newsletter.submit': "S'abonner",
    'newsletter.note': 'Un e-mail par semaine. Désinscription en un clic.',
    'newsletter.newtab': "(s'ouvre dans un nouvel onglet)",
    'viewpage.also': 'Voir aussi',
    // Page « À propos » (vue `about`). Tout ce qui y est affirmé est vérifiable
    // dans le dépôt ; aucun nombre écrit en toutes lettres (les comptes sont
    // gardés ailleurs), le nombre de stations entre par {n}.
    'about.h1': 'À propos d’Arménie Info',
    'about.intro':
      'Arménie Info est un site indépendant, basé en Suisse et édité par {editor}, qui rassemble chaque heure la vie arménienne telle que la racontent ses propres médias : les dépêches des rédactions, les radios en direct, l’agenda de la diaspora et ses réseaux sociaux. Rien n’est réécrit — chaque titre renvoie à l’éditeur qui l’a publié.',
    'about.what.title': 'Ce que vous trouvez ici',
    'about.what.body':
      'Un instantané statique, reconstruit toutes les heures par un programme qui relit les sources et regénère les pages. Il n’y a ni compte ni base de données ; le seul formulaire, facultatif, inscrit à la lettre hebdomadaire.',
    'about.what.news': 'les dernières dépêches des rédactions arméniennes, rubrique par rubrique, dans la langue de la page ;',
    'about.what.radio': '{n} stations en écoute directe, chacune avec une fiche sourcée (ville, genre, langue d’antenne) ;',
    'about.what.agenda': 'les événements de la diaspora, pays par pays, recensés depuis Armenopole ;',
    'about.what.social': 'une sélection de comptes Instagram curés à la main et le mur Facebook de Don Narek.',
    'about.what.sites':
      'Le même instantané est servi sous deux noms, un par domaine et par langue de tête :',
    'about.rules.title': 'Les règles',
    'about.rules.links':
      'Rien n’est réécrit ni résumé : les titres sont ceux des rédactions, et chaque carte mène à l’article d’origine, chez son éditeur.',
    'about.rules.hourly':
      'Tout est daté. Le bandeau du haut donne l’heure de l’instantané ; chaque dépêche affiche son âge.',
    'about.rules.noads':
      'Pas de publicité, pas de compte. Pas de cookie de suivi dans l’Espace économique européen ni au Royaume-Uni ; ailleurs, Suisse comprise, Google Analytics en dépose un — la politique de confidentialité, en pied de page, dit exactement ce qui est mesuré et comment le refuser.',
    'about.rules.facts':
      'Aucun fait de station n’est affirmé sans source ; un champ qui n’a pas pu être vérifié est laissé vide plutôt que deviné.',
    'about.sources.title': 'Les rédactions',
    'about.sources.body':
      'Les dépêches proviennent des sites de ces rédactions, lues telles quelles. Chacune paraît sous la ou les langues dans lesquelles elle publie :',
    'about.sources.langs': 'Langues',
    'about.sources.other':
      'L’agenda vient d’Armenopole, les radios de leurs propres flux, et les images des réseaux sociaux des comptes cités.',
    'about.contact.title': 'Contact',
    'about.contact.body': 'Une erreur, une source à proposer, une station qui se tait ? Écrivez à',

    'news.title': 'Actualités',
    ...rubricStrings('fr'),
    'news.subtitle': "Les dernières publications de chaque rubrique du Courrier d'Erevan",
    'news.armradio': "En direct d'Arménie · Public Radio of Armenia",
    'news.readmore': 'Lire la suite',
    'news.prev': 'Précédent',
    'news.next': 'Suivant',
    'news.source': 'Source',
    'news.empty': 'Aucun article pour le moment.',
    'news.une': 'À la une',
    'video.title': 'La culture en vidéo',
    'actu.videoTitle': "L'actualité en vidéo",
    'video.stripPrev': 'Vidéos précédentes',
    'video.stripNext': 'Vidéos suivantes',
    'video.prev': 'Vidéo précédente',
    'video.next': 'Vidéo suivante',
    'video.fullscreen': 'Plein écran',
    'video.fullscreenExit': 'Quitter le plein écran',
    'video.counter': '{i} sur {n}',
    'video.swipe': 'Glissez vers le haut ou le bas pour changer de vidéo',
    'news.updated': 'Mis à jour il y a {age}',
    'news.latest': 'Dernières nouvelles',
    'news.more': 'Afficher plus de contenus',
    'news.rubrics': 'Rubriques',
    'news.empty.rubric': 'Aucun article dans cette rubrique pour le moment.',
    'news.backToUne': 'Retour à la une',
    // Mention « articles en français » de la section Actualités : remplie sous
    // de/it seulement, où le fil est celui de fr (aucune rédaction n'écrit en
    // allemand ni en italien). Vide ailleurs : rien ne s'affiche.
    'news.originalLang': '',

    'agenda.title': 'Agenda',
    'agenda.subtitle': 'Événements arméniens dans le monde et en Suisse',
    'agenda.switzerland': 'Suisse',
    'agenda.world': 'Monde',
    'agenda.country': 'Pays',
    'agenda.armenopole': 'Voir sur armenopole',
    'lb.summary': 'Résumé',
    'lb.summaryNote': 'Résumé automatique',
    'agenda.empty': 'Aucun événement annoncé.',
    'agenda.more': "Tout l'agenda arménien, pays par pays",

    // Page /agenda
    'agenda.page.h1': "L'agenda arménien, dans le monde",
    'agenda.page.intro':
      "La liste complète des événements arméniens à venir : glanée toutes les heures sur armenopole.com, dans des dizaines de pays et en Suisse. Un événement en disparaît de lui-même une fois passé — cette page ne montre jamais que ce qu'il reste à voir.",
    'agenda.page.count': 'événements à venir, dans le monde et en Suisse',
    'agenda.page.home': 'Retour à l’accueil',

    'social.title': 'Réseaux sociaux',
    'social.subtitle':
      "Deux fils : une sélection Instagram retirée au sort chaque heure, et l'art que partage Don Narek",

    'fb.title': 'Art arménien',
    'fb.by': 'par Don Narek',
    'fb.subtitle': 'Les 25 dernières publications, en images',
    'fb.view': 'Voir la publication',

    'ig.title': 'Instagram',
    'ig.subtitle': "Une mosaïque d'inspiration arménienne, au hasard",
    'ig.strand': 'Mosaïque arménienne',
    'ig.strand.people': 'Visages arméniens',
    'ig.strand.studio': 'Ateliers arméniens',
    'ig.strand.creators': 'Créateurs arméniens',
    'ig.strand.land': 'Terres arméniennes',
    'ig.shuffle': 'Mélanger',
    'ig.visit': 'Voir le profil',
    'ig.accounts.all': 'Les comptes suivis ({n})',
    'ig.accounts.less': 'Masquer les comptes',
    'ig.view': 'Voir sur Instagram',

    'social.enlarge': 'Agrandir l’image',
    'fb.zoom': 'Agrandir',
    'ig.zoom': 'Agrandir',
    'lb.dialog': 'Image agrandie',
    'lb.close': 'Fermer',
    'lb.zoom': "Agrandir l'image",
    'lb.zoomClose': "Fermer l'agrandissement",
    'lb.prev': 'Image précédente',
    'lb.next': 'Image suivante',

    'footer.built': "Instantané statique · sources liées à leurs sites d'origine",
    'footer.rights': 'Tous droits réservés.',
    'footer.write': 'Écrivez-nous',
    'footer.sources': 'Sources',

    // Politique de confidentialité. Ce texte doit décrire ce que le site fait
    // RÉELLEMENT, pas un modèle générique : c'est l'affirmation publique sur
    // laquelle repose la licéité du dépôt de cookies. Si la configuration du
    // consentement change dans public/ga-init.js — notamment la liste des
    // régions où le cookie est refusé — ces chaînes doivent suivre, dans les
    // sept langues.
    'privacy.title': 'Politique de confidentialité',
    'privacy.intro':
      "Ce site est un instantané statique : le lire, comme jouer contre le robot, ne demande ni compte ni base de données. Il ne conserve rien qui vous identifie personnellement, sauf l'adresse e-mail que vous choisiriez de donner pour la lettre, conservée par Buttondown et non par le site. Seule exception : le mode ami des jeux, qui utilise un identifiant anonyme et, si vous le saisissez, votre prénom (voir « Jeux et mode ami » ci-dessous).",
    'privacy.analytics.title': "Mesure d'audience",
    'privacy.analytics.body':
      "Nous utilisons Google Analytics et Cloudflare Web Analytics pour compter les visites et savoir quelles rubriques sont lues. Hors Espace économique européen et Royaume-Uni — en Suisse notamment —, Google Analytics dépose un cookie qui permet de reconnaître un visiteur d'une visite à l'autre. Depuis l'EEE et le Royaume-Uni, ce cookie n'est pas déposé : la mesure y est anonyme et sans cookie, comme l'exige le RGPD. Cloudflare Web Analytics ne dépose aucun cookie, où que vous soyez.",
    'privacy.analytics.optout':
      "Pour refuser ce cookie, bloquez-le dans votre navigateur. Le site fonctionne à l'identique sans lui.",
    'privacy.storage.title': 'Conservé sur votre appareil',
    'privacy.storage.body':
      "Votre choix de thème jour / nuit est enregistré localement par votre navigateur. Les jeux y gardent aussi la partie en cours, le niveau, la couleur ou la longueur du match et le videau, la langue du jeu, le prénom facultatif du mode ami et, au backgammon, les secrets de dés d'une salle. Ces données restent dans votre navigateur et ne nous sont jamais transmises. Seul le mode ami, décrit ci-dessous, en envoie une partie.",
    'privacy.games.title': 'Jeux et mode ami',
    'privacy.games.body':
      "Contre le robot, les échecs et le backgammon tournent entièrement dans votre navigateur. Le mode « avec un ami » passe par Firebase, un service de Google, et seulement après un clic sur ce mode. Une connexion anonyme, sans compte ni adresse e-mail, crée alors un identifiant aléatoire gardé dans votre navigateur. Cet identifiant est aussi écrit dans la salle, avec un indicateur « en ligne » ou « hors ligne » : votre ami voit ainsi si vous êtes là. Les coups — au backgammon, avec les secrets de dés révélés après chaque lancer — et votre prénom, si vous en saisissez un, transitent par une base Firebase Realtime Database hébergée en Europe (europe-west1), où votre ami les lit. Toute personne qui a le lien d'invitation (ou le code de la salle) peut aussi suivre la partie en direct, même sans y jouer : ne partagez ce lien qu'avec qui vous voulez. Après 24 heures, une salle ne peut plus être rejointe. Elle est ensuite effacée automatiquement : un nettoyage lancé chaque heure supprime les salles de plus de 24 heures, donc normalement environ 25 heures après leur création ; si ce nettoyage est interrompu, l'effacement a lieu au passage suivant. Le compte anonyme Firebase est lui-même supprimé automatiquement après 30 jours.",
    'privacy.music.title': "Musique",
    'privacy.music.body':
      "La page Musique n'héberge aucun enregistrement : chaque chanson est jouée par le lecteur officiel de la plateforme qui la diffuse (YouTube, Spotify, Apple Music, Deezer, SoundCloud, Bandcamp ou Internet Archive). Ces lecteurs ne se chargent qu'après votre accord, donné une fois et retirable sur la page. Dès qu'un lecteur se charge, la plateforme concernée reçoit votre adresse IP et applique sa propre politique de confidentialité, cookies compris. Les pochettes s'affichent depuis les serveurs de ces plateformes, qui voient donc aussi votre adresse IP. Vos favoris, vos listes de lecture, votre service préféré et votre accord sont gardés dans votre navigateur et ne nous sont jamais transmis. Les courtes biographies des artistes viennent de Wikipédia (licence CC BY-SA 4.0) et de Wikidata.",
    'privacy.newsletter.title': "Lettre d'information",
    'privacy.newsletter.body':
      "Si vous vous abonnez, votre adresse e-mail est confiée à Buttondown, un service hébergé aux États-Unis : elle est donc traitée à l'étranger, selon la politique de confidentialité de Buttondown, qui peut mesurer l'ouverture des lettres et les clics. Elle ne sert qu'à cet envoi ; chaque lettre contient un lien de désinscription, et une demande à l'adresse ci-dessous la fait effacer.",
    'privacy.content.title': 'Contenu de tiers',
    'privacy.content.body':
      "Les articles, événements et publications proviennent de sites tiers, cités et liés. Suivre un lien vous conduit chez l'éditeur concerné, dont la politique de confidentialité s'applique alors.",
    'privacy.rights.title': 'Vos droits',
    'privacy.rights.body':
      "Vous pouvez demander l'accès aux données vous concernant, leur rectification ou leur effacement. Cela couvre l'adresse e-mail confiée pour la lettre — effacée sur demande ou par le lien de désinscription — et, pour le mode ami, les salles de jeu (identifiant anonyme, prénom facultatif, coups), effacées automatiquement, normalement environ 25 heures après leur création (au passage suivant si le nettoyage horaire est interrompu), ou plus tôt sur demande à l'adresse ci-dessous si vous indiquez le code de la salle. Pour le reste, il s'agit en pratique de mesures d'audience agrégées.",
    'privacy.contact': 'Pour toute question :',

    'sections.actualite': 'Actualités',
    'sections.societe': 'Société',
    'sections.economie': 'Économie',
    'sections.arts-et-culture': 'Arts et culture',
    'sections.francophonie': 'Arménie francophone',
    'sections.opinions': 'Opinions',
    'sections.region': 'Région',
    'sections.diasporas': 'Diasporas',

    'armcats.politics': 'Politique',
    'armcats.society': 'Société',
    'armcats.economics': 'Économie',
    'armcats.analytics': 'Analyses',
    'armcats.world': 'Monde',
    'armcats.culture': 'Culture',
    'armcats.sport': 'Sport',

    'namcats.actualites': 'Actualités',
    'namcats.sport': 'Sport',
    'namcats.communaute': 'Communauté',
    'namcats.culture': 'Culture',
    'namcats.lifestyle': 'Lifestyle',
    'namcats.magazine': 'Magazines',

    'azkcats.armenie-artsakh': 'Arménie & Artsakh',
    'azkcats.communaute': 'Communauté',
    'azkcats.divers': 'Divers',

    'aitcats.armenie': 'Arménie',
    'aitcats.art-culture': 'Art & Culture',
    'aitcats.artsakh': 'Artsakh',
    'aitcats.diaspora': 'Diaspora',
    'aitcats.france': 'France',
    'aitcats.geopolitique': 'Géopolitique',
    'aitcats.politique': 'Politique',
    'aitcats.un-autre-regard': 'Un autre regard',
    'aitcats.non-classe': 'Actualité',
    'browser.armradio': 'Radio publique d’Arménie',
    'browser.asbarez': 'Asbarez — quotidien arménien de Los Angeles',
    'browser.armenianweekly': 'The Armenian Weekly — hebdomadaire arménien de Boston',
    'browser.oragark': 'Oragark — quotidien de la FRA',
    'browser.soyarmenio': 'Soy Armenio',
    'browser.diarioarmenia': 'Diario Armenia',
    'browser.norsevan': 'Nor Sevan',
    'browser.californiacourier': 'The California Courier — la chronique de Harut Sassounian',
    'browser.civilnet': 'CivilNet — média indépendant d’Erevan',
    'browser.newsam': 'NEWS.am — le principal groupe de presse privé d’Erevan',
    'browser.courrier': 'Courrier d’Erevan',
    'browser.armenews': 'armenews.com',
    'browser.artzakank': 'Écho des Arméniens de Suisse',
    'browser.armenieinfotv': 'armenieinfo.tv',
    'browser.armenpress': 'Armenpress',
    // Rubric names as Armenpress itself labels them in each edition — the
    // source is trilingual, so the fr dictionary only ever renders fr rubrics.
    'apcats.armenia': 'Arménie',
    'apcats.economy': 'Économie',
    'apcats.world': 'Monde',
    'apcats.culture': 'Culture',
    'apcats.sports': 'Sport',
    'apcats.fact-check': 'Vérification des faits',
    'apcats.projects': 'Projets exclusifs',

    'radio.eyebrow': 'Erevan · 128 kbps',
    'radio.title': 'En direct',
    // ONZE stations, pas une. Ne nommer que la Radio publique en passait dix
    // sous silence — le nombre est écrit en toutes lettres parce que t() ne
    // sait pas interpoler. Si vous touchez à STATIONS (Radio.jsx), les quatre
    // traductions ci-dessous doivent suivre ; un test le vérifie.
    'radio.subtitle': 'Dix-sept radios arméniennes, en flux continu',
    'radio.onair': 'En direct',
    'radio.tz': 'Erevan',
    'radio.play': 'Écouter en direct',
    'radio.pause': 'Mettre en pause',
    'radio.loading': 'Connexion au flux…',
    'radio.error': 'Flux indisponible.',
    'radio.resume': 'Reprendre',
    'radio.retry': 'Réessayer',
    // Porté par la puce d'une station que sa propre régie n'alimente plus (voir
    // `offAir` dans Radio.jsx). Dit l'état de LA STATION, pas une panne du
    // lecteur : « Flux indisponible. » se lit comme un défaut du site, « hors
    // antenne » se lit comme un silence de la radio — et c'est le second qui
    // est vrai. Deux mots, pas de phrase : ils tiennent dans une puce.
    'radio.offair': 'hors antenne',
    'radio.volume': 'Volume',
    'radio.station': 'Station',
    'radio.stations.all': 'Voir les {n} stations',
    'radio.stations.less': 'Voir moins',
    'radio.st.public': 'Première chaîne',
    'radio.st.im': 'Im Radio',
    'radio.st.arevik': 'Radio Arevik',
    'radio.st.culture': 'Radio Culture',
    'radio.st.mariam': 'Radio Mariam',
    'radio.st.vov': 'Voice of Van',
    'radio.st.lav': 'Lav Radio',
    'radio.st.fama': 'Radio Fama',
    'radio.st.yerevannights': 'Yerevan Nights',
    'radio.st.gospel': 'Armenian Gospel Radio',
    'radio.st.yeraz': 'Radio Yeraz',
    'radio.st.jazz': 'Radio Jazz FM',
    // Les trois ajouts du 11 août 2026. « Yeridasartoutian Tsayne » garde ses
    // lettres latines dans les trois langues à écriture non arménienne : c'est
    // ainsi que la station de Beyrouth écrit son propre nom, et le traduire
    // (« Voix de la jeunesse ») ferait d'une marque une description.
    'radio.st.vem': 'Radio Vem',
    'radio.st.yerevanfm': 'Radio Yerevan',
    'radio.st.tsayn': 'Yeridasartoutian Tsayne',
    'radio.st.radioa': 'Radio A',
    'radio.st.aypfm': 'AYP FM',
    'radio.more': 'Les dix-sept radios arméniennes en direct',

    // Page /radio
    'radio.page.h1': 'Radios arméniennes en direct',
    'radio.page.intro':
      'Dix-sept radios arméniennes en flux continu, réunies sur une seule page : les stations publiques d’Erevan, les antennes indépendantes et celles de la diaspora. Aucune inscription, rien à installer — le son démarre au clic et suit la bascule jour / nuit du site. Les flux sont ceux des stations elles-mêmes ; ArménieInfo n’héberge ni ne réencode aucun signal.',
    'radio.page.list': 'Les dix-sept stations',
    'radio.page.city': 'Ville',
    // Les villes des fiches de station sont des CLÉS (src/stations.js), comme
    // genre et langue : « Երևան » s'affichait tel quel sur la page française,
    // et partait ainsi dans le balisage RadioStation.areaServed.
    'radio.city.yerevan': 'Erevan',
    'radio.city.beirut': 'Beyrouth',
    'radio.city.glendale': 'Glendale',
    'radio.city.bourglesvalence': 'Bourg-lès-Valence',
    'radio.city.alfortville': 'Alfortville',
    'radio.page.genre': 'Genre',
    'radio.page.lang': 'Langue d’antenne',
    'radio.page.fm': 'FM',
    'radio.page.bitrate': 'Débit',
    'radio.page.home': 'Retour à l’accueil',
    'radio.remote.title': 'Changer de station sans revenir sur le site',
    'radio.remote.keys':
      'Une fois la radio lancée, les boutons « précédent » et « suivant » de l’écran verrouillé de votre téléphone passent d’une station à l’autre. Ceux du volant aussi, quand le téléphone est relié à la voiture en Bluetooth. La radio s’écoute aussi avec des écouteurs ou un casque audio.',
    'radio.remote.skip': 'Et si une station coupe, le lecteur passe tout seul à la suivante.',
    'radio.remote.icon': 'Boutons précédent et suivant',
    'radio.remote.prev': 'Station précédente',
    'radio.remote.next': 'Station suivante',
    'radio.genre.culture': 'Culture',
    'radio.genre.general': 'Généraliste',
    'radio.genre.jazz': 'Jazz',
    'radio.genre.kids': 'Enfants',
    'radio.genre.music': 'Musique',
    'radio.genre.news': 'Actualité',
    'radio.genre.religious': 'Religieux',
    'radio.genre.university': 'Universitaire',
    'radio.genre.youth': 'Jeunesse',
    'radio.page.lang.hy': 'Arménien',
    'radio.page.lang.fr-hy': 'Français et arménien',
  },
  // Allemand de Suisse : jamais de « ß », toujours « ss » (vergrössern,
  // schliessen, Fusszeile). Le fil reste en français sous /de/ (voir
  // news.originalLang) ; about.what.news le dit au lieu de promettre « la
  // langue de la page ». Le nombre de stations s'écrit en toutes lettres comme
  // ailleurs (test/radio-count.test.mjs).
  de: {
    'site.title': 'Arménie Info',
    'nav.news': 'Nachrichten',
    'nav.radio': 'Live',
    'nav.agenda': 'Agenda',
    'nav.games': 'Spiele',
    'nav.music': "Musik",
    'games.play': 'Spielen',
    'games.rules': 'Die Regeln',
    'nav.social': 'Social Media',
    'footer.pages': 'Seiten der Website',
    'footer.home': 'Startseite',
    'footer.rss': 'RSS-Feed',
    'newsletter.title': 'Die armenische Woche, jeden Montag',
    'newsletter.label': 'Ihre E-Mail-Adresse',
    'newsletter.submit': 'Abonnieren',
    'newsletter.note': 'Eine E-Mail pro Woche. Abmeldung mit einem Klick.',
    'newsletter.newtab': '(öffnet in einem neuen Tab)',
    'viewpage.also': 'Siehe auch',
    'about.h1': 'Über Arménie Info',
    'about.intro':
      'Arménie Info ist eine unabhängige Website mit Sitz in der Schweiz, herausgegeben von {editor}. Sie versammelt jede Stunde das armenische Leben, wie es seine eigenen Medien erzählen: die Meldungen der Redaktionen, Radiosender live, die Agenda der Diaspora und ihre sozialen Netzwerke. Nichts wird umgeschrieben – jeder Titel führt zu dem Medium, das ihn veröffentlicht hat.',
    'about.what.title': 'Was Sie hier finden',
    'about.what.body':
      'Eine statische Momentaufnahme, die ein Programm jede Stunde neu erstellt: Es liest die Quellen und erzeugt die Seiten neu. Es gibt weder Konto noch Datenbank; das einzige Formular, freiwillig, dient der Anmeldung zum wöchentlichen Newsletter.',
    'about.what.news': 'die neuesten Meldungen der armenischen Redaktionen, Rubrik für Rubrik – hier auf Französisch;',
    'about.what.radio': '{n} Sender zum direkten Hören, jeder mit einem belegten Steckbrief (Stadt, Genre, Sendesprache);',
    'about.what.agenda': 'die Veranstaltungen der Diaspora, Land für Land, zusammengetragen von Armenopole;',
    'about.what.social': 'eine von Hand kuratierte Auswahl von Instagram-Konten und die Facebook-Seite von Don Narek.',
    'about.what.sites':
      'Dieselbe Momentaufnahme erscheint unter zwei Namen, einer pro Domain und Hauptsprache:',
    'about.rules.title': 'Die Regeln',
    'about.rules.links':
      'Nichts wird umgeschrieben oder zusammengefasst: Die Titel sind jene der Redaktionen, und jede Karte führt zum Originalartikel bei seinem Medium.',
    'about.rules.hourly':
      'Alles ist datiert. Das Band oben nennt die Uhrzeit der Momentaufnahme; jede Meldung zeigt ihr Alter.',
    'about.rules.noads':
      'Keine Werbung, kein Konto. Kein Tracking-Cookie im Europäischen Wirtschaftsraum und im Vereinigten Königreich; anderswo, auch in der Schweiz, setzt Google Analytics eines – die Datenschutzerklärung in der Fusszeile sagt genau, was gemessen wird und wie Sie es ablehnen.',
    'about.rules.facts':
      'Keine Angabe zu einem Sender ohne Quelle; ein Feld, das sich nicht überprüfen liess, bleibt leer, statt erraten zu werden.',
    'about.sources.title': 'Die Redaktionen',
    'about.sources.body':
      'Die Meldungen stammen von den Websites dieser Redaktionen und werden unverändert übernommen. Jede erscheint unter der Sprache oder den Sprachen, in denen sie veröffentlicht:',
    'about.sources.langs': 'Sprachen',
    'about.sources.other':
      'Die Agenda stammt von Armenopole, die Radiosender aus ihren eigenen Streams und die Bilder der sozialen Netzwerke von den genannten Konten.',
    'about.contact.title': 'Kontakt',
    'about.contact.body': 'Ein Fehler, eine Quelle, die Sie vorschlagen möchten, ein Sender, der verstummt ist? Schreiben Sie an',
    'news.title': 'Nachrichten',
    ...rubricStrings('de'),
    'news.subtitle': 'Die neuesten Beiträge aus jeder Rubrik des Courrier d’Erevan',
    'news.armradio': 'Live aus Armenien · Public Radio of Armenia',
    'news.readmore': 'Weiterlesen',
    'news.prev': 'Zurück',
    'news.next': 'Weiter',
    'news.source': 'Quelle',
    'news.empty': 'Im Moment keine Artikel.',
    'news.une': 'Schlagzeilen',
    'video.title': 'Kultur im Video',
    'actu.videoTitle': 'Nachrichten im Video',
    'video.stripPrev': 'Vorherige Videos',
    'video.stripNext': 'Nächste Videos',
    'video.prev': 'Vorheriges Video',
    'video.next': 'Nächstes Video',
    'video.fullscreen': 'Vollbild',
    'video.fullscreenExit': 'Vollbild beenden',
    'video.counter': '{i} von {n}',
    'video.swipe': 'Nach oben oder unten wischen, um das Video zu wechseln',
    'news.updated': 'Aktualisiert vor {age}',
    'news.latest': 'Neueste Meldungen',
    'news.more': 'Weitere Inhalte anzeigen',
    'news.rubrics': 'Rubriken',
    'news.empty.rubric': 'Im Moment keine Artikel in dieser Rubrik.',
    'news.backToUne': 'Zurück zu den Schlagzeilen',
    'news.originalLang': 'Artikel auf Französisch',
    'agenda.title': 'Agenda',
    'agenda.subtitle': 'Armenische Veranstaltungen weltweit und in der Schweiz',
    'agenda.switzerland': 'Schweiz',
    'agenda.world': 'Welt',
    'agenda.country': 'Land',
    'agenda.armenopole': 'Auf armenopole ansehen',
    'lb.summary': 'Zusammenfassung',
    'lb.summaryNote': 'Automatische Zusammenfassung',
    'agenda.empty': 'Keine Veranstaltungen angekündigt.',
    'agenda.more': 'Die ganze armenische Agenda, Land für Land',
    'agenda.page.h1': 'Die armenische Agenda, weltweit',
    'agenda.page.intro':
      'Die vollständige Liste der kommenden armenischen Veranstaltungen: stündlich auf armenopole.com gesammelt, in Dutzenden Ländern und in der Schweiz. Eine Veranstaltung verschwindet von selbst, sobald sie vorbei ist – diese Seite zeigt immer nur, was noch bevorsteht.',
    'agenda.page.count': 'kommende Veranstaltungen, weltweit und in der Schweiz',
    'agenda.page.home': 'Zurück zur Startseite',
    'social.title': 'Soziale Netzwerke',
    'social.subtitle':
      'Zwei Feeds: eine Instagram-Auswahl, jede Stunde neu ausgelost, und die Kunst, die Don Narek teilt',
    'fb.title': 'Armenische Kunst',
    'fb.by': 'von Don Narek',
    'fb.subtitle': 'Die 25 neuesten Beiträge, in Bildern',
    'fb.view': 'Beitrag ansehen',
    'ig.title': 'Instagram',
    'ig.subtitle': 'Ein armenisch inspiriertes Mosaik, zufällig zusammengestellt',
    'ig.strand': 'Armenisches Mosaik',
    'ig.strand.people': 'Armenische Gesichter',
    'ig.strand.studio': 'Armenische Ateliers',
    'ig.strand.creators': 'Armenische Kreative',
    'ig.strand.land': 'Armenische Landschaften',
    'ig.shuffle': 'Neu mischen',
    'ig.visit': 'Profil ansehen',
    'ig.accounts.all': 'Die verfolgten Konten ({n})',
    'ig.accounts.less': 'Konten ausblenden',
    'ig.view': 'Auf Instagram ansehen',
    'social.enlarge': 'Bild vergrössern',
    'fb.zoom': 'Vergrössern',
    'ig.zoom': 'Vergrössern',
    'lb.dialog': 'Vergrössertes Bild',
    'lb.close': 'Schliessen',
    'lb.zoom': 'Bild vergrössern',
    'lb.zoomClose': 'Vergrösserung schliessen',
    'lb.prev': 'Vorheriges Bild',
    'lb.next': 'Nächstes Bild',
    'footer.built': 'Statische Momentaufnahme · Quellen mit ihren Originalseiten verlinkt',
    'footer.rights': 'Alle Rechte vorbehalten.',
    'footer.write': 'Schreiben Sie uns',
    'footer.sources': 'Quellen',
    'privacy.title': 'Datenschutzerklärung',
    'privacy.intro':
      'Diese Website ist eine statische Momentaufnahme: Lesen und Spielen gegen den Roboter funktionieren ohne Konto und ohne Datenbank. Sie speichert nichts, was Sie persönlich identifiziert, ausser der E-Mail-Adresse, die Sie für den Newsletter angeben können; sie wird von Buttondown gespeichert, nicht von der Website. Einzige Ausnahme ist der Freundesmodus der Spiele, mit einer anonymen Kennung und, falls Sie ihn eingeben, Ihrem Vornamen (siehe «Spiele und Freundesmodus» unten).',
    'privacy.analytics.title': 'Reichweitenmessung',
    'privacy.analytics.body':
      'Wir verwenden Google Analytics und Cloudflare Web Analytics, um Besuche zu zählen und zu erfahren, welche Rubriken gelesen werden. Ausserhalb des Europäischen Wirtschaftsraums und des Vereinigten Königreichs – also auch in der Schweiz – setzt Google Analytics ein Cookie, das einen Besucher von einem Besuch zum nächsten wiedererkennt. Im EWR und im Vereinigten Königreich wird dieses Cookie nicht gesetzt: Die Messung erfolgt dort anonym und ohne Cookie, wie es die DSGVO verlangt. Cloudflare Web Analytics setzt keinerlei Cookie, wo immer Sie sich befinden.',
    'privacy.analytics.optout':
      'Um dieses Cookie abzulehnen, blockieren Sie es in Ihrem Browser. Die Website funktioniert auch ohne dieses Cookie genau gleich.',
    'privacy.storage.title': 'Auf Ihrem Gerät gespeichert',
    'privacy.storage.body':
      'Ihre Wahl zwischen Tag- und Nachtmodus speichert Ihr Browser lokal. Die Spiele speichern dort auch die laufende Partie, die Spielstufe, die Farbe oder die Matchlänge und den Doppelwürfel, die Sprache des Spiels, den freiwilligen Vornamen des Freundesmodus und beim Backgammon die Würfelgeheimnisse eines Raums. Diese Daten bleiben in Ihrem Browser und werden uns nie übermittelt. Nur der unten beschriebene Freundesmodus sendet einen Teil davon.',
    'privacy.games.title': 'Spiele und Freundesmodus',
    'privacy.games.body':
      'Gegen den Roboter laufen Schach und Backgammon vollständig in Ihrem Browser. Der Modus «mit einem Freund» nutzt Firebase, einen Dienst von Google, und zwar erst nach einem Klick auf diesen Modus. Eine anonyme Anmeldung, ohne Konto und ohne E-Mail-Adresse, erzeugt dann eine zufällige Kennung, die in Ihrem Browser gespeichert wird. Diese Kennung wird auch in den Raum geschrieben, zusammen mit einer Anzeige «online» oder «offline»: So sieht Ihr Freund, ob Sie da sind. Die Züge – beim Backgammon mit den Würfelgeheimnissen, die nach jedem Wurf offengelegt werden – und Ihr Vorname, falls Sie einen eingeben, laufen über eine Firebase Realtime Database in Europa (europe-west1), wo Ihr Freund sie liest. Wer den Einladungslink (oder den Code des Raums) hat, kann die Partie ebenfalls live verfolgen, auch ohne mitzuspielen: Teilen Sie den Link nur mit Personen Ihrer Wahl. Nach 24 Stunden kann ein Raum nicht mehr betreten werden. Danach wird er automatisch gelöscht: Eine stündliche Bereinigung entfernt Räume, die älter als 24 Stunden sind, also normalerweise etwa 25 Stunden nach ihrer Erstellung; wird diese Bereinigung unterbrochen, erfolgt die Löschung beim nächsten Durchlauf. Das anonyme Firebase-Konto selbst wird nach 30 Tagen automatisch gelöscht.',
    'privacy.music.title': "Musik",
    'privacy.music.body':
      "Die Musikseite hostet keine Aufnahmen: Jedes Lied wird vom offiziellen Player der Plattform abgespielt, die es anbietet (YouTube, Spotify, Apple Music, Deezer, SoundCloud, Bandcamp oder Internet Archive). Diese Player werden erst nach Ihrer Zustimmung geladen, die Sie einmal geben und auf der Seite widerrufen können. Sobald ein Player geladen wird, erhält die jeweilige Plattform Ihre IP-Adresse, und es gilt ihre eigene Datenschutzerklärung, einschliesslich Cookies. Die Cover werden von den Servern dieser Plattformen angezeigt, die dabei ebenfalls Ihre IP-Adresse sehen. Ihre Favoriten, Ihre Wiedergabelisten, Ihr bevorzugter Dienst und Ihre Zustimmung bleiben in Ihrem Browser und werden uns nie übermittelt. Die kurzen Künstlerbiografien stammen aus Wikipedia (Lizenz CC BY-SA 4.0) und Wikidata.",
    'privacy.newsletter.title': 'Newsletter',
    'privacy.newsletter.body':
      'Wenn Sie sich anmelden, wird Ihre E-Mail-Adresse dem Dienst Buttondown anvertraut, der in den USA gehostet wird: Sie wird also im Ausland verarbeitet, gemäss der Datenschutzerklärung von Buttondown, die Öffnungen und Klicks messen kann. Sie dient einzig diesem Versand; jeder Newsletter enthält einen Abmeldelink, und es genügt eine Anfrage an die untenstehende Adresse, um sie löschen zu lassen.',
    'privacy.content.title': 'Inhalte Dritter',
    'privacy.content.body':
      'Die Artikel, Veranstaltungen und Beiträge stammen von Websites Dritter, die genannt und verlinkt sind. Ein Link führt Sie zum jeweiligen Anbieter, dessen Datenschutzerklärung dann gilt.',
    'privacy.rights.title': 'Ihre Rechte',
    'privacy.rights.body':
      'Sie können Auskunft über die Sie betreffenden Daten, deren Berichtigung oder Löschung verlangen. Das betrifft die für den Newsletter angegebene E-Mail-Adresse – auf Anfrage oder über den Abmeldelink gelöscht – und, im Freundesmodus, die Spielräume (anonyme Kennung, freiwilliger Vorname, Züge): Sie werden automatisch gelöscht, normalerweise etwa 25 Stunden nach ihrer Erstellung (beim nächsten Durchlauf, falls die stündliche Bereinigung unterbrochen wird), auf Anfrage an die unten stehende Adresse auch früher, wenn Sie den Code des Raums angeben. Ansonsten geht es in der Praxis um die zusammengefasste Reichweitenmessung.',
    'privacy.contact': 'Bei Fragen:',
    'sections.actualite': 'Aktuell',
    'sections.societe': 'Gesellschaft',
    'sections.economie': 'Wirtschaft',
    'sections.arts-et-culture': 'Kunst und Kultur',
    'sections.francophonie': 'Frankophones Armenien',
    'sections.opinions': 'Meinungen',
    'sections.region': 'Region',
    'sections.diasporas': 'Diasporas',
    'armcats.politics': 'Politik',
    'armcats.society': 'Gesellschaft',
    'armcats.economics': 'Wirtschaft',
    'armcats.analytics': 'Analysen',
    'armcats.world': 'Welt',
    'armcats.culture': 'Kultur',
    'armcats.sport': 'Sport',
    'namcats.actualites': 'Aktuell',
    'namcats.sport': 'Sport',
    'namcats.communaute': 'Gemeinschaft',
    'namcats.culture': 'Kultur',
    'namcats.lifestyle': 'Lifestyle',
    'namcats.magazine': 'Magazin',
    'azkcats.armenie-artsakh': 'Armenien & Arzach',
    'azkcats.communaute': 'Gemeinschaft',
    'azkcats.divers': 'Vermischtes',
    'aitcats.armenie': 'Armenien',
    'aitcats.art-culture': 'Kunst & Kultur',
    'aitcats.artsakh': 'Arzach',
    'aitcats.diaspora': 'Diaspora',
    'aitcats.france': 'Frankreich',
    'aitcats.geopolitique': 'Geopolitik',
    'aitcats.politique': 'Politik',
    'aitcats.un-autre-regard': 'Ein anderer Blick',
    'aitcats.non-classe': 'Aktuelles',
    'browser.armradio': 'Öffentlicher Rundfunk Armeniens',
    'browser.asbarez': 'Asbarez – armenische Tageszeitung aus Los Angeles',
    'browser.armenianweekly': 'The Armenian Weekly – armenische Wochenzeitung aus Boston',
    'browser.oragark': 'Oragark – Tageszeitung der ARF',
    'browser.soyarmenio': 'Soy Armenio',
    'browser.diarioarmenia': 'Diario Armenia',
    'browser.norsevan': 'Nor Sevan',
    'browser.californiacourier': 'The California Courier – die Kolumne von Harut Sassounian',
    'browser.civilnet': 'CivilNet – unabhängiges Medium aus Eriwan',
    'browser.newsam': 'NEWS.am – die grösste private Mediengruppe Eriwans',
    'browser.courrier': 'Courrier d’Erevan',
    'browser.armenews': 'armenews.com',
    'browser.artzakank': 'Écho des Arméniens de Suisse',
    'browser.armenieinfotv': 'armenieinfo.tv',
    'browser.armenpress': 'Armenpress',
    'apcats.armenia': 'Armenien',
    'apcats.economy': 'Wirtschaft',
    'apcats.world': 'Welt',
    'apcats.culture': 'Kultur',
    'apcats.sports': 'Sport',
    'apcats.fact-check': 'Faktencheck',
    'apcats.projects': 'Exklusive Projekte',
    'radio.eyebrow': 'Eriwan · 128 kbps',
    'radio.title': 'Live',
    'radio.subtitle': 'Siebzehn armenische Radiosender im Livestream',
    'radio.onair': 'Live',
    'radio.tz': 'Eriwan',
    'radio.play': 'Live hören',
    'radio.pause': 'Pausieren',
    'radio.loading': 'Verbindung wird hergestellt …',
    'radio.error': 'Stream nicht verfügbar.',
    'radio.resume': 'Fortsetzen',
    'radio.retry': 'Erneut versuchen',
    'radio.offair': 'nicht auf Sendung',
    'radio.volume': 'Lautstärke',
    'radio.station': 'Sender',
    'radio.stations.all': 'Alle {n} Sender anzeigen',
    'radio.stations.less': 'Weniger anzeigen',
    'radio.st.public': 'Erstes Programm',
    'radio.st.im': 'Im Radio',
    'radio.st.arevik': 'Radio Arevik',
    'radio.st.culture': 'Radio Culture',
    'radio.st.mariam': 'Radio Mariam',
    'radio.st.vov': 'Voice of Van',
    'radio.st.lav': 'Lav Radio',
    'radio.st.fama': 'Radio Fama',
    'radio.st.yerevannights': 'Yerevan Nights',
    'radio.st.gospel': 'Armenian Gospel Radio',
    'radio.st.yeraz': 'Radio Yeraz',
    'radio.st.jazz': 'Radio Jazz FM',
    'radio.st.vem': 'Radio Vem',
    'radio.st.yerevanfm': 'Radio Yerevan',
    'radio.st.tsayn': 'Yeridasartoutian Tsayne',
    'radio.st.radioa': 'Radio A',
    'radio.st.aypfm': 'AYP FM',
    'radio.more': 'Die siebzehn armenischen Radiosender live',
    'radio.page.h1': 'Armenische Radiosender live',
    'radio.page.intro':
      'Siebzehn armenische Radiosender im Livestream, vereint auf einer einzigen Seite: die öffentlichen Sender aus Eriwan, unabhängige Stationen und jene der Diaspora. Keine Anmeldung, nichts zu installieren – der Ton startet per Klick und folgt dem Tag- und Nachtmodus der Website. Die Streams sind jene der Sender selbst; Arménie Info hostet kein Signal und codiert keines neu.',
    'radio.page.list': 'Die siebzehn Sender',
    'radio.page.city': 'Stadt',
    'radio.city.yerevan': 'Eriwan',
    'radio.city.beirut': 'Beirut',
    'radio.city.glendale': 'Glendale',
    'radio.city.bourglesvalence': 'Bourg-lès-Valence',
    'radio.city.alfortville': 'Alfortville',
    'radio.page.genre': 'Genre',
    'radio.page.lang': 'Sendesprache',
    'radio.page.fm': 'UKW',
    'radio.page.bitrate': 'Bitrate',
    'radio.page.home': 'Zurück zur Startseite',
    'radio.remote.title': 'Den Sender wechseln, ohne zur Website zurückzukehren',
    'radio.remote.keys':
      'Sobald das Radio läuft, wechseln die Tasten «Zurück» und «Weiter» auf dem Sperrbildschirm Ihres Telefons von einem Sender zum nächsten. Auch jene am Lenkrad, wenn das Telefon per Bluetooth mit dem Auto verbunden ist. Das Radio lässt sich auch mit Ohrhörern oder Kopfhörern hören.',
    'radio.remote.skip': 'Und wenn ein Sender abbricht, wechselt der Player von selbst zum nächsten.',
    'radio.remote.icon': 'Tasten Zurück und Weiter',
    'radio.remote.prev': 'Vorheriger Sender',
    'radio.remote.next': 'Nächster Sender',
    'radio.genre.culture': 'Kultur',
    'radio.genre.general': 'Vollprogramm',
    'radio.genre.jazz': 'Jazz',
    'radio.genre.kids': 'Kinder',
    'radio.genre.music': 'Musik',
    'radio.genre.news': 'Nachrichten',
    'radio.genre.religious': 'Religiös',
    'radio.genre.university': 'Hochschulradio',
    'radio.genre.youth': 'Jugend',
    'radio.page.lang.hy': 'Armenisch',
    'radio.page.lang.fr-hy': 'Französisch und Armenisch',
  },
  // Italien standard. Apostrophe typographique (’) partout : la clé et sa
  // valeur restent entre apostrophes droites, que lisent les tests.
  it: {
    'site.title': 'Arménie Info',
    'nav.news': 'Notizie',
    'nav.radio': 'In diretta',
    'nav.agenda': 'Eventi',
    'nav.games': 'Giochi',
    'nav.music': "Musica",
    'games.play': 'Gioca',
    'games.rules': 'Le regole',
    'nav.social': 'Social',
    'footer.pages': 'Pagine del sito',
    'footer.home': 'Home',
    'footer.rss': 'Feed RSS',
    'newsletter.title': 'La settimana armena, ogni lunedì',
    'newsletter.label': 'Il vostro indirizzo e-mail',
    'newsletter.submit': 'Iscrizione',
    'newsletter.note': 'Un’e-mail a settimana. Disiscrizione con un clic.',
    'newsletter.newtab': '(si apre in una nuova scheda)',
    'viewpage.also': 'Vedi anche',
    'about.h1': 'Informazioni su Arménie Info',
    'about.intro':
      'Arménie Info è un sito indipendente, con sede in Svizzera e curato da {editor}, che raccoglie ogni ora la vita armena così come la raccontano i suoi stessi media: le notizie delle redazioni, le radio in diretta, gli eventi della diaspora e i suoi social network. Nulla viene riscritto: ogni titolo rimanda all’editore che lo ha pubblicato.',
    'about.what.title': 'Che cosa trovate qui',
    'about.what.body':
      'Un’istantanea statica, ricostruita ogni ora da un programma che rilegge le fonti e rigenera le pagine. Non ci sono account né database; l’unico modulo, facoltativo, serve a iscriversi alla newsletter settimanale.',
    'about.what.news': 'le ultime notizie delle redazioni armene, rubrica per rubrica, qui in francese;',
    'about.what.radio': '{n} stazioni in ascolto diretto, ognuna con una scheda documentata (città, genere, lingua di trasmissione);',
    'about.what.agenda': 'gli eventi della diaspora, paese per paese, raccolti da Armenopole;',
    'about.what.social': 'una selezione di account Instagram scelti a mano e la pagina Facebook di Don Narek.',
    'about.what.sites':
      'La stessa istantanea è pubblicata con due nomi, uno per dominio e per lingua principale:',
    'about.rules.title': 'Le regole',
    'about.rules.links':
      'Nulla viene riscritto né riassunto: i titoli sono quelli delle redazioni, e ogni scheda porta all’articolo originale, presso il suo editore.',
    'about.rules.hourly':
      'Tutto è datato. La fascia in alto indica l’ora dell’istantanea; ogni articolo mostra da quanto tempo è uscito.',
    'about.rules.noads':
      'Niente pubblicità, niente account. Nessun cookie di tracciamento nello Spazio economico europeo e nel Regno Unito; altrove, Svizzera compresa, Google Analytics ne installa uno: l’informativa sulla privacy, a piè di pagina, dice esattamente che cosa viene misurato e come rifiutarlo.',
    'about.rules.facts':
      'Nessun dato su una stazione è affermato senza fonte; un campo che non è stato possibile verificare resta vuoto anziché essere indovinato.',
    'about.sources.title': 'Le redazioni',
    'about.sources.body':
      'Le notizie provengono dai siti di queste redazioni e sono riprese così come sono. Ognuna compare nella lingua o nelle lingue in cui pubblica:',
    'about.sources.langs': 'Lingue',
    'about.sources.other':
      'Gli eventi provengono da Armenopole, le radio dai loro flussi e le immagini dei social dagli account citati.',
    'about.contact.title': 'Contatti',
    'about.contact.body': 'Un errore, una fonte da proporre, una stazione che tace? Scrivete a',
    'news.title': 'Notizie',
    ...rubricStrings('it'),
    'news.subtitle': 'Le ultime pubblicazioni di ogni rubrica del Courrier d’Erevan',
    'news.armradio': 'In diretta dall’Armenia · Public Radio of Armenia',
    'news.readmore': 'Continua a leggere',
    'news.prev': 'Precedente',
    'news.next': 'Successivo',
    'news.source': 'Fonte',
    'news.empty': 'Nessun articolo per il momento.',
    'news.une': 'In primo piano',
    'video.title': 'La cultura in video',
    'actu.videoTitle': 'Le notizie in video',
    'video.stripPrev': 'Video precedenti',
    'video.stripNext': 'Video successivi',
    'video.prev': 'Video precedente',
    'video.next': 'Video successivo',
    'video.fullscreen': 'Schermo intero',
    'video.fullscreenExit': 'Esci dallo schermo intero',
    'video.counter': '{i} di {n}',
    'video.swipe': 'Scorri verso l’alto o il basso per cambiare video',
    'news.updated': 'Aggiornato {age} fa',
    'news.latest': 'Ultime notizie',
    'news.more': 'Mostra altri contenuti',
    'news.rubrics': 'Rubriche',
    'news.empty.rubric': 'Nessun articolo in questa rubrica per il momento.',
    'news.backToUne': 'Torna in primo piano',
    'news.originalLang': 'Articoli in francese',
    'agenda.title': 'Eventi',
    'agenda.subtitle': 'Eventi armeni nel mondo e in Svizzera',
    'agenda.switzerland': 'Svizzera',
    'agenda.world': 'Mondo',
    'agenda.country': 'Paese',
    'agenda.armenopole': 'Vedi su armenopole',
    'lb.summary': 'Riassunto',
    'lb.summaryNote': 'Riassunto automatico',
    'agenda.empty': 'Nessun evento in programma.',
    'agenda.more': 'Tutti gli eventi armeni, paese per paese',
    'agenda.page.h1': 'Gli eventi armeni nel mondo',
    'agenda.page.intro':
      'L’elenco completo dei prossimi eventi armeni: raccolto ogni ora su armenopole.com, in decine di paesi e in Svizzera. Un evento scompare da solo una volta passato: questa pagina mostra sempre e soltanto ciò che resta da vedere.',
    'agenda.page.count': 'eventi in programma, nel mondo e in Svizzera',
    'agenda.page.home': 'Torna alla home',
    'social.title': 'Social network',
    'social.subtitle':
      'Due flussi: una selezione Instagram estratta a sorte ogni ora, e l’arte che condivide Don Narek',
    'fb.title': 'Arte armena',
    'fb.by': 'di Don Narek',
    'fb.subtitle': 'Le ultime 25 pubblicazioni, in immagini',
    'fb.view': 'Vedi la pubblicazione',
    'ig.title': 'Instagram',
    'ig.subtitle': 'Un mosaico d’ispirazione armena, scelto a caso',
    'ig.strand': 'Mosaico armeno',
    'ig.strand.people': 'Volti armeni',
    'ig.strand.studio': 'Atelier armeni',
    'ig.strand.creators': 'Creativi armeni',
    'ig.strand.land': 'Terre armene',
    'ig.shuffle': 'Mescola',
    'ig.visit': 'Vedi il profilo',
    'ig.accounts.all': 'Gli account seguiti ({n})',
    'ig.accounts.less': 'Nascondi gli account',
    'ig.view': 'Vedi su Instagram',
    'social.enlarge': 'Ingrandisci l’immagine',
    'fb.zoom': 'Ingrandisci',
    'ig.zoom': 'Ingrandisci',
    'lb.dialog': 'Immagine ingrandita',
    'lb.close': 'Chiudi',
    'lb.zoom': "Ingrandisci l'immagine",
    'lb.zoomClose': "Chiudi l'ingrandimento",
    'lb.prev': 'Immagine precedente',
    'lb.next': 'Immagine successiva',
    'footer.built': 'Istantanea statica · fonti collegate ai loro siti d’origine',
    'footer.rights': 'Tutti i diritti riservati.',
    'footer.write': 'Scriveteci',
    'footer.sources': 'Fonti',
    'privacy.title': 'Informativa sulla privacy',
    'privacy.intro':
      'Questo sito è un’istantanea statica: leggerlo e giocare contro il robot non richiedono né account né database. Non conserva nulla che vi identifichi personalmente, salvo l’indirizzo e-mail che sceglieste di fornire per la newsletter, conservato da Buttondown e non dal sito. Unica eccezione: la modalità con un amico dei giochi, con un identificativo anonimo e, se lo inserite, il vostro nome (vedi «Giochi e modalità con un amico» qui sotto).',
    'privacy.analytics.title': 'Misurazione del pubblico',
    'privacy.analytics.body':
      'Utilizziamo Google Analytics e Cloudflare Web Analytics per contare le visite e sapere quali rubriche vengono lette. Al di fuori dello Spazio economico europeo e del Regno Unito, quindi anche in Svizzera, Google Analytics installa un cookie che permette di riconoscere un visitatore da una visita all’altra. Nel SEE e nel Regno Unito questo cookie non viene installato: la misurazione è anonima e senza cookie, come richiede il GDPR. Cloudflare Web Analytics non installa alcun cookie, ovunque vi troviate.',
    'privacy.analytics.optout':
      'Per rifiutare questo cookie, bloccatelo nel vostro browser. Il sito funziona allo stesso modo anche senza.',
    'privacy.storage.title': 'Conservato sul vostro dispositivo',
    'privacy.storage.body':
      'La vostra scelta del tema giorno / notte è salvata localmente dal browser. I giochi vi conservano anche la partita in corso, il livello, il colore o la durata del match e il cubo del raddoppio, la lingua del gioco, il nome facoltativo della modalità con un amico e, nel backgammon, i segreti dei dadi di una stanza. Questi dati restano nel vostro browser e non ci vengono mai trasmessi. Solo la modalità con un amico, descritta qui sotto, ne invia una parte.',
    'privacy.games.title': 'Giochi e modalità con un amico',
    'privacy.games.body':
      'Contro il robot, gli scacchi e il backgammon funzionano interamente nel vostro browser. La modalità «con un amico» passa per Firebase, un servizio di Google, e solo dopo un clic su questa modalità. Un accesso anonimo, senza account né indirizzo e-mail, crea allora un identificativo casuale conservato nel vostro browser. Questo identificativo viene scritto anche nella stanza, con un indicatore «online» o «offline»: così il vostro amico vede se ci siete. Le mosse — nel backgammon, con i segreti dei dadi rivelati dopo ogni lancio — e il vostro nome, se lo inserite, passano per una base Firebase Realtime Database ospitata in Europa (europe-west1), dove il vostro amico li legge. Chiunque abbia il link d’invito (o il codice della stanza) può anche seguire la partita in diretta, pur senza giocare: condividete il link solo con chi volete. Dopo 24 ore non è più possibile entrare in una stanza. In seguito viene cancellata automaticamente: una pulizia eseguita ogni ora elimina le stanze più vecchie di 24 ore, quindi normalmente circa 25 ore dopo la loro creazione; se la pulizia si interrompe, la cancellazione avviene al passaggio successivo. Anche l’account anonimo Firebase viene eliminato automaticamente dopo 30 giorni.',
    'privacy.music.title': "Musica",
    'privacy.music.body':
      "La pagina Musica non ospita alcuna registrazione: ogni canzone è riprodotta dal lettore ufficiale della piattaforma che la diffonde (YouTube, Spotify, Apple Music, Deezer, SoundCloud, Bandcamp o Internet Archive). Questi lettori si caricano solo dopo il vostro consenso, dato una volta e revocabile sulla pagina. Appena un lettore si carica, la piattaforma interessata riceve il vostro indirizzo IP e applica la propria informativa sulla privacy, cookie compresi. Le copertine sono mostrate dai server di queste piattaforme, che vedono quindi anche il vostro indirizzo IP. I vostri preferiti, le vostre playlist, il servizio preferito e il consenso restano nel vostro browser e non ci vengono mai trasmessi. Le brevi biografie degli artisti provengono da Wikipedia (licenza CC BY-SA 4.0) e da Wikidata.",
    'privacy.newsletter.title': 'Newsletter',
    'privacy.newsletter.body':
      'Se vi iscrivete, il vostro indirizzo e-mail è affidato a Buttondown, un servizio ospitato negli Stati Uniti: viene quindi trattato all’estero, secondo l’informativa sulla privacy di Buttondown, che può misurare aperture e clic. Serve soltanto a questo invio; ogni newsletter contiene un link di disiscrizione, e una richiesta all’indirizzo qui sotto lo fa cancellare.',
    'privacy.content.title': 'Contenuti di terzi',
    'privacy.content.body':
      'Articoli, eventi e pubblicazioni provengono da siti di terzi, citati e collegati. Seguendo un link si arriva presso l’editore interessato, alla cui informativa sulla privacy si è allora soggetti.',
    'privacy.rights.title': 'I vostri diritti',
    'privacy.rights.body':
      'Potete chiedere l’accesso ai dati che vi riguardano, la loro rettifica o la loro cancellazione. Ciò riguarda l’indirizzo e-mail fornito per la newsletter — cancellato su richiesta o tramite il link di disiscrizione — e, nella modalità con un amico, le stanze di gioco (identificativo anonimo, nome facoltativo, mosse), cancellate automaticamente, di norma circa 25 ore dopo la loro creazione (al passaggio successivo se la pulizia oraria si interrompe), o prima su richiesta all’indirizzo qui sotto se indicate il codice della stanza. Per il resto, in pratica si tratta di misurazioni aggregate del pubblico.',
    'privacy.contact': 'Per qualsiasi domanda:',
    'sections.actualite': 'Attualità',
    'sections.societe': 'Società',
    'sections.economie': 'Economia',
    'sections.arts-et-culture': 'Arte e cultura',
    'sections.francophonie': 'Armenia francofona',
    'sections.opinions': 'Opinioni',
    'sections.region': 'Regione',
    'sections.diasporas': 'Diaspore',
    'armcats.politics': 'Politica',
    'armcats.society': 'Società',
    'armcats.economics': 'Economia',
    'armcats.analytics': 'Analisi',
    'armcats.world': 'Mondo',
    'armcats.culture': 'Cultura',
    'armcats.sport': 'Sport',
    'namcats.actualites': 'Attualità',
    'namcats.sport': 'Sport',
    'namcats.communaute': 'Comunità',
    'namcats.culture': 'Cultura',
    'namcats.lifestyle': 'Lifestyle',
    'namcats.magazine': 'Rivista',
    'azkcats.armenie-artsakh': 'Armenia e Artsakh',
    'azkcats.communaute': 'Comunità',
    'azkcats.divers': 'Varie',
    'aitcats.armenie': 'Armenia',
    'aitcats.art-culture': 'Arte e cultura',
    'aitcats.artsakh': 'Artsakh',
    'aitcats.diaspora': 'Diaspora',
    'aitcats.france': 'Francia',
    'aitcats.geopolitique': 'Geopolitica',
    'aitcats.politique': 'Politica',
    'aitcats.un-autre-regard': 'Un altro sguardo',
    'aitcats.non-classe': 'Attualità',
    'browser.armradio': 'Radio pubblica armena',
    'browser.asbarez': 'Asbarez – quotidiano armeno di Los Angeles',
    'browser.armenianweekly': 'The Armenian Weekly – settimanale armeno di Boston',
    'browser.oragark': 'Oragark – quotidiano della FRA',
    'browser.soyarmenio': 'Soy Armenio',
    'browser.diarioarmenia': 'Diario Armenia',
    'browser.norsevan': 'Nor Sevan',
    'browser.californiacourier': 'The California Courier – la rubrica di Harut Sassounian',
    'browser.civilnet': 'CivilNet – testata indipendente di Erevan',
    'browser.newsam': 'NEWS.am – il principale gruppo editoriale privato di Erevan',
    'browser.courrier': 'Courrier d’Erevan',
    'browser.armenews': 'armenews.com',
    'browser.artzakank': 'Écho des Arméniens de Suisse',
    'browser.armenieinfotv': 'armenieinfo.tv',
    'browser.armenpress': 'Armenpress',
    'apcats.armenia': 'Armenia',
    'apcats.economy': 'Economia',
    'apcats.world': 'Mondo',
    'apcats.culture': 'Cultura',
    'apcats.sports': 'Sport',
    'apcats.fact-check': 'Verifica dei fatti',
    'apcats.projects': 'Progetti esclusivi',
    'radio.eyebrow': 'Erevan · 128 kbps',
    'radio.title': 'In diretta',
    'radio.subtitle': 'Diciassette radio armene, in streaming continuo',
    'radio.onair': 'In diretta',
    'radio.tz': 'Erevan',
    'radio.play': 'Ascolta in diretta',
    'radio.pause': 'Metti in pausa',
    'radio.loading': 'Connessione al flusso…',
    'radio.error': 'Flusso non disponibile.',
    'radio.resume': 'Riprendi',
    'radio.retry': 'Riprova',
    'radio.offair': 'fuori onda',
    'radio.volume': 'Volume',
    'radio.station': 'Stazione',
    'radio.stations.all': 'Vedi tutte le {n} stazioni',
    'radio.stations.less': 'Mostra meno',
    'radio.st.public': 'Primo canale',
    'radio.st.im': 'Im Radio',
    'radio.st.arevik': 'Radio Arevik',
    'radio.st.culture': 'Radio Culture',
    'radio.st.mariam': 'Radio Mariam',
    'radio.st.vov': 'Voice of Van',
    'radio.st.lav': 'Lav Radio',
    'radio.st.fama': 'Radio Fama',
    'radio.st.yerevannights': 'Yerevan Nights',
    'radio.st.gospel': 'Armenian Gospel Radio',
    'radio.st.yeraz': 'Radio Yeraz',
    'radio.st.jazz': 'Radio Jazz FM',
    'radio.st.vem': 'Radio Vem',
    'radio.st.yerevanfm': 'Radio Yerevan',
    'radio.st.tsayn': 'Yeridasartoutian Tsayne',
    'radio.st.radioa': 'Radio A',
    'radio.st.aypfm': 'AYP FM',
    'radio.more': 'Le diciassette radio armene in diretta',
    'radio.page.h1': 'Radio armene in diretta',
    'radio.page.intro':
      'Diciassette radio armene in streaming continuo, riunite in un’unica pagina: le emittenti pubbliche di Erevan, le stazioni indipendenti e quelle della diaspora. Nessuna registrazione, niente da installare: l’audio parte con un clic e segue il tema giorno / notte del sito. I flussi sono quelli delle stazioni stesse; Arménie Info non ospita né ricodifica alcun segnale.',
    'radio.page.list': 'Le diciassette stazioni',
    'radio.page.city': 'Città',
    'radio.city.yerevan': 'Erevan',
    'radio.city.beirut': 'Beirut',
    'radio.city.glendale': 'Glendale',
    'radio.city.bourglesvalence': 'Bourg-lès-Valence',
    'radio.city.alfortville': 'Alfortville',
    'radio.page.genre': 'Genere',
    'radio.page.lang': 'Lingua di trasmissione',
    'radio.page.fm': 'FM',
    'radio.page.bitrate': 'Bitrate',
    'radio.page.home': 'Torna alla home',
    'radio.remote.title': 'Cambiare stazione senza tornare sul sito',
    'radio.remote.keys':
      'Una volta avviata la radio, i pulsanti «precedente» e «successivo» della schermata di blocco del telefono passano da una stazione all’altra. Anche quelli al volante, quando il telefono è collegato all’auto via Bluetooth. La radio si ascolta anche con auricolari o cuffie.',
    'radio.remote.skip': 'E se una stazione si interrompe, il lettore passa da solo alla successiva.',
    'radio.remote.icon': 'Pulsanti precedente e successivo',
    'radio.remote.prev': 'Stazione precedente',
    'radio.remote.next': 'Stazione successiva',
    'radio.genre.culture': 'Cultura',
    'radio.genre.general': 'Generalista',
    'radio.genre.jazz': 'Jazz',
    'radio.genre.kids': 'Bambini',
    'radio.genre.music': 'Musica',
    'radio.genre.news': 'Attualità',
    'radio.genre.religious': 'Religiosa',
    'radio.genre.university': 'Universitaria',
    'radio.genre.youth': 'Giovani',
    'radio.page.lang.hy': 'Armeno',
    'radio.page.lang.fr-hy': 'Francese e armeno',
  },
  en: {
    // La marque suit le domaine (.org = Armenia News), pas la langue — voir
    // sites.config.js. Forme latine sur les trois langues du .org : pas de
    // translittération arménienne ou russe, qui rouvrirait la même
    // divergence marque/métadonnées sous une autre forme.
    'site.title': 'Armenia News',

    'nav.news': 'News',
    'nav.radio': 'Live',
    'nav.agenda': 'Events',
    'nav.games': 'Games',
    'nav.music': "Music",
    'games.play': 'Play',
    'games.rules': 'The rules',
    'nav.social': 'Social',
    'footer.pages': 'Site pages',
    'footer.home': 'Home',
    'footer.rss': 'RSS feed',
    'newsletter.title': 'The Armenian week, every Monday',
    'newsletter.label': 'Your email address',
    'newsletter.submit': 'Subscribe',
    'newsletter.note': 'One email a week. Unsubscribe in one click.',
    'newsletter.newtab': '(opens in a new tab)',
    'viewpage.also': 'See also',
    'about.h1': 'About Armenia News',
    'about.intro':
      'Armenia News is an independent, Switzerland-based site edited by {editor}, which gathers Armenian life every hour as its own media tell it: the newsrooms’ dispatches, live radio, the diaspora’s events and its social networks. Nothing is rewritten — every headline links back to the outlet that published it.',
    'about.what.title': 'What you will find here',
    'about.what.body':
      'A static snapshot, rebuilt every hour by a program that re-reads the sources and regenerates the pages. There is no account and no database; the only form, optional, signs you up for the weekly newsletter.',
    'about.what.news': 'the latest dispatches from Armenian newsrooms, section by section, in the language of the page;',
    'about.what.radio': '{n} stations streaming live, each with a sourced fact sheet (city, genre, broadcast language);',
    'about.what.agenda': 'diaspora events, country by country, sourced from Armenopole;',
    'about.what.social': 'a hand-curated selection of Instagram accounts and Don Narek’s Facebook wall.',
    'about.what.sites':
      'The same snapshot is served under two names, one per domain and lead language:',
    'about.rules.title': 'The rules',
    'about.rules.links':
      'Nothing is rewritten or summarised: headlines are the newsrooms’ own, and every card leads to the original article, on its publisher’s site.',
    'about.rules.hourly':
      'Everything is dated. The banner at the top gives the time of the snapshot; every dispatch shows its age.',
    'about.rules.noads':
      'No ads, no account. No tracking cookie in the European Economic Area or the UK; elsewhere, Switzerland included, Google Analytics sets one — the privacy policy in the footer says exactly what is measured and how to refuse it.',
    'about.rules.facts':
      'No station fact is stated without a source; a field that could not be verified is left empty rather than guessed.',
    'about.sources.title': 'The newsrooms',
    'about.sources.body':
      'Dispatches come from these newsrooms’ own sites, read as they are. Each appears under the language(s) it publishes in:',
    'about.sources.langs': 'Languages',
    'about.sources.other':
      'The events come from Armenopole, the radio from the stations’ own streams, and the social images from the accounts cited.',
    'about.contact.title': 'Contact',
    'about.contact.body': 'A mistake, a source to suggest, a station gone silent? Write to',

    'news.title': 'News',
    ...rubricStrings('en'),
    'news.subtitle': "The latest stories from each section of Le Courrier d'Erevan",
    'news.armradio': 'Live from Armenia · Public Radio of Armenia',
    'news.readmore': 'Read more',
    'news.prev': 'Previous',
    'news.next': 'Next',
    'news.source': 'Source',
    'news.empty': 'No articles yet.',
    'news.une': 'Top stories',
    'video.title': 'Culture on video',
    'actu.videoTitle': 'The news on video',
    'video.stripPrev': 'Previous videos',
    'video.stripNext': 'Next videos',
    'video.prev': 'Previous video',
    'video.next': 'Next video',
    'video.fullscreen': 'Full screen',
    'video.fullscreenExit': 'Exit full screen',
    'video.counter': '{i} of {n}',
    'video.swipe': 'Swipe up or down to change video',
    'news.updated': 'Updated {age} ago',
    'news.latest': 'Latest news',
    'news.more': 'Show more content',
    'news.rubrics': 'Sections',
    'news.empty.rubric': 'No articles in this section yet.',
    'news.backToUne': 'Back to top stories',
    'news.originalLang': '',

    'agenda.title': 'Events',
    'agenda.subtitle': 'Armenian events around the world and in Switzerland',
    'agenda.switzerland': 'Switzerland',
    'agenda.world': 'World',
    'agenda.country': 'Country',
    'agenda.armenopole': 'View on armenopole',
    'lb.summary': 'Summary',
    'lb.summaryNote': 'Automatic summary',
    'agenda.empty': 'No events announced.',
    'agenda.more': 'The full Armenian events calendar',

    // Page /events
    'agenda.page.h1': 'The Armenian agenda, around the world',
    'agenda.page.intro':
      'The full list of upcoming Armenian events, gathered hourly from armenopole.com across dozens of countries and Switzerland. An event drops off on its own once it has passed — this page only ever shows what still lies ahead.',
    'agenda.page.count': 'upcoming events, in Switzerland and around the world',
    'agenda.page.home': 'Back to the home page',

    'social.title': 'Social networks',
    'social.subtitle':
      'Two feeds: an Instagram selection drawn afresh every hour, and the art Don Narek shares',

    'fb.title': 'Armenian Art',
    'fb.by': 'by Don Narek',
    'fb.subtitle': 'The 25 latest posts, in pictures',
    'fb.view': 'View the post',

    'ig.title': 'Instagram',
    'ig.subtitle': 'A mosaic of Armenian inspiration, at random',
    'ig.strand': 'Armenian mosaic',
    'ig.strand.people': 'Armenian faces',
    'ig.strand.studio': 'Armenian studios',
    'ig.strand.creators': 'Armenian creators',
    'ig.strand.land': 'Armenian lands',
    'ig.shuffle': 'Shuffle',
    'ig.visit': 'View profile',
    'ig.accounts.all': 'Accounts we follow ({n})',
    'ig.accounts.less': 'Hide accounts',
    'ig.view': 'View on Instagram',

    'social.enlarge': 'Enlarge image',
    'fb.zoom': 'Enlarge',
    'ig.zoom': 'Enlarge',
    'lb.dialog': 'Enlarged image',
    'lb.close': 'Close',
    'lb.zoom': 'Enlarge image',
    'lb.zoomClose': 'Close enlarged view',
    'lb.prev': 'Previous image',
    'lb.next': 'Next image',

    'footer.built': 'Static snapshot · sources linked to their original sites',
    'footer.rights': 'All rights reserved.',
    'footer.write': 'Write to us',
    'footer.sources': 'Sources',

    'privacy.title': 'Privacy policy',
    'privacy.intro':
      'This site is a static snapshot: reading it and playing against the robot need no account and no database. It keeps nothing that identifies you personally, except the email address you may choose to give for the newsletter, held by Buttondown, not by the site. The one exception is the games’ friend mode, which uses an anonymous ID and, if you enter it, your first name (see “Games and friend mode” below).',
    'privacy.analytics.title': 'Audience measurement',
    'privacy.analytics.body':
      'We use Google Analytics and Cloudflare Web Analytics to count visits and see which sections are read. Outside the European Economic Area and the United Kingdom — Switzerland included — Google Analytics sets a cookie that lets it recognise a visitor from one visit to the next. From the EEA and the UK that cookie is not set: measurement there is anonymous and cookieless, as the GDPR requires. Cloudflare Web Analytics sets no cookie anywhere.',
    'privacy.analytics.optout':
      'To refuse that cookie, block it in your browser. The site works exactly the same without it.',
    'privacy.storage.title': 'Kept on your device',
    'privacy.storage.body':
      'Your day / night theme choice is stored locally by your browser. The games also keep there the current game, the level, the colour or match length and the doubling cube, the game language, the optional first name for friend mode and, in backgammon, the dice secrets of a room. This data stays in your browser and is never sent to us. Only friend mode, described below, sends part of it.',
    'privacy.games.title': 'Games and friend mode',
    'privacy.games.body':
      'Against the robot, chess and backgammon run entirely in your browser. The “play a friend” mode uses Firebase, a Google service, and only after you click on that mode. An anonymous sign-in, with no account and no email address, then creates a random ID kept in your browser. This ID is also written into the room, together with an “online” or “offline” indicator, so your friend can see whether you are there. The moves (in backgammon, with the dice secrets revealed after each roll) and your first name, if you enter one, go through a Firebase Realtime Database hosted in Europe (europe-west1), where your friend reads them. Anyone who has the invitation link (or the room code) can also follow the game live, even without playing: only share the link with people you choose. After 24 hours, a room can no longer be joined. It is then deleted automatically: an hourly clean-up removes rooms older than 24 hours, so normally about 25 hours after they were created; if that clean-up is interrupted, deletion happens on the next run. The anonymous Firebase account itself is deleted automatically after 30 days.',
    'privacy.music.title': "Music",
    'privacy.music.body':
      "The Music page hosts no recordings: each song is played by the official player of the platform that distributes it (YouTube, Spotify, Apple Music, Deezer, SoundCloud, Bandcamp or Internet Archive). These players load only after your consent, given once and revocable on the page. As soon as a player loads, the platform concerned receives your IP address and applies its own privacy policy, cookies included. Cover images are shown from these platforms' servers, which therefore also see your IP address. Your favourites, playlists, preferred service and consent are kept in your browser and never sent to us. The short artist biographies come from Wikipedia (CC BY-SA 4.0 licence) and Wikidata.",
    'privacy.newsletter.title': 'Newsletter',
    'privacy.newsletter.body':
      'If you subscribe, your email address is entrusted to Buttondown, a service hosted in the United States: it is therefore processed abroad, under Buttondown’s privacy policy, and Buttondown may measure opens and clicks. It is used for this mailing only; every issue contains an unsubscribe link, and a request to the address below has it deleted.',
    'privacy.content.title': 'Third-party content',
    'privacy.content.body':
      'Articles, events and posts come from third-party sites, credited and linked. Following a link takes you to that publisher, whose own privacy policy then applies.',
    'privacy.rights.title': 'Your rights',
    'privacy.rights.body':
      'You may request access to data concerning you, its correction or its deletion. This covers the email address given for the newsletter — deleted on request or via the unsubscribe link — and, in friend mode, the game rooms (anonymous ID, optional first name, moves), deleted automatically, normally about 25 hours after they are created (on the next run if the hourly clean-up is interrupted), or sooner on request to the address below if you give the room code. Beyond that, in practice this is aggregated audience measurement.',
    'privacy.contact': 'Questions:',

    'sections.actualite': 'News',
    'sections.societe': 'Society',
    'sections.economie': 'Economy',
    'sections.arts-et-culture': 'Arts & Culture',
    'sections.francophonie': 'Francophone Armenia',
    'sections.opinions': 'Opinions',
    'sections.region': 'Region',
    'sections.diasporas': 'Diasporas',

    'armcats.politics': 'Politics',
    'armcats.society': 'Society',
    'armcats.economics': 'Economics',
    'armcats.analytics': 'Analytics',
    'armcats.world': 'World',
    'armcats.culture': 'Culture',
    'armcats.sport': 'Sport',

    'namcats.actualites': 'News',
    'namcats.sport': 'Sport',
    'namcats.communaute': 'Community',
    'namcats.culture': 'Culture',
    'namcats.lifestyle': 'Lifestyle',
    'namcats.magazine': 'Magazines',

    'azkcats.armenie-artsakh': 'Armenia & Artsakh',
    'azkcats.communaute': 'Community',
    'azkcats.divers': 'Miscellany',

    'aitcats.armenie': 'Armenia',
    'aitcats.art-culture': 'Art & Culture',
    'aitcats.artsakh': 'Artsakh',
    'aitcats.diaspora': 'Diaspora',
    'aitcats.france': 'France',
    'aitcats.geopolitique': 'Geopolitics',
    'aitcats.politique': 'Politics',
    'aitcats.un-autre-regard': 'Another view',
    'aitcats.non-classe': 'News',
    'browser.armradio': 'Public Radio of Armenia',
    'browser.asbarez': 'Asbarez — Los Angeles Armenian daily',
    'browser.armenianweekly': 'The Armenian Weekly — Boston Armenian weekly',
    'browser.oragark': 'Oragark — ARF daily',
    'browser.soyarmenio': 'Soy Armenio',
    'browser.diarioarmenia': 'Diario Armenia',
    'browser.norsevan': 'Nor Sevan',
    'browser.californiacourier': 'The California Courier — Glendale Armenian weekly',
    'browser.civilnet': 'CivilNet — independent newsroom in Yerevan',
    'browser.newsam': 'NEWS.am — Yerevan’s largest private news group',
    'browser.courrier': 'Le Courrier d’Erevan',
    'browser.armenews': 'armenews.com',
    'browser.artzakank': 'Echo of Armenians in Switzerland',
    'browser.armenieinfotv': 'armenieinfo.tv',
    'browser.armenpress': 'Armenpress',
    'apcats.armenia': 'Armenia',
    'apcats.economy': 'Economy',
    'apcats.world': 'World',
    'apcats.culture': 'Culture',
    'apcats.sports': 'Sports',
    'apcats.fact-check': 'Fact Check',
    'apcats.projects': 'Exclusive Projects',

    'radio.eyebrow': 'Yerevan · 128 kbps',
    'radio.title': 'Live radio',
    'radio.subtitle': 'Seventeen Armenian stations, streaming live',
    'radio.onair': 'On air',
    'radio.tz': 'Yerevan',
    'radio.play': 'Listen live',
    'radio.pause': 'Pause',
    'radio.loading': 'Connecting to the stream…',
    'radio.error': 'Stream unavailable.',
    'radio.resume': 'Tap to resume',
    'radio.retry': 'Retry',
    'radio.offair': 'off air',
    'radio.volume': 'Volume',
    'radio.station': 'Station',
    'radio.stations.all': 'Show all {n} stations',
    'radio.stations.less': 'Show fewer',
    'radio.st.public': 'First Programme',
    'radio.st.im': 'Im Radio',
    'radio.st.arevik': 'Radio Arevik',
    'radio.st.culture': 'Radio Culture',
    'radio.st.mariam': 'Radio Mariam',
    'radio.st.vov': 'Voice of Van',
    'radio.st.lav': 'Lav Radio',
    'radio.st.fama': 'Radio Fama',
    'radio.st.yerevannights': 'Yerevan Nights',
    'radio.st.gospel': 'Armenian Gospel Radio',
    'radio.st.yeraz': 'Radio Yeraz',
    'radio.st.jazz': 'Radio Jazz FM',
    'radio.st.vem': 'Vem Radio',
    'radio.st.yerevanfm': 'Radio Yerevan',
    'radio.st.tsayn': 'Yeridasartoutian Tsayne',
    'radio.st.radioa': 'Radio A',
    'radio.st.aypfm': 'AYP FM',
    'radio.more': 'All seventeen Armenian radio stations',

    // Page /radio
    'radio.page.h1': 'Armenian radio online',
    'radio.page.intro':
      'Seventeen Armenian stations streaming live on one page: the public networks of Yerevan, the independent broadcasters and the diaspora’s own. No sign-up, nothing to install — sound starts on click and follows the site’s day / night switch. The streams are the stations’ own; Armenia News neither hosts nor re-encodes any signal.',
    'radio.page.list': 'The seventeen stations',
    'radio.page.city': 'City',
    'radio.city.yerevan': 'Yerevan',
    'radio.city.beirut': 'Beirut',
    'radio.city.glendale': 'Glendale',
    'radio.city.bourglesvalence': 'Bourg-lès-Valence',
    'radio.city.alfortville': 'Alfortville',
    'radio.page.genre': 'Format',
    'radio.page.lang': 'On-air language',
    'radio.page.fm': 'FM',
    'radio.page.bitrate': 'Bitrate',
    'radio.page.home': 'Back to the home page',
    'radio.remote.title': 'Switch stations without coming back to the site',
    'radio.remote.keys':
      'Once the radio is playing, the previous and next buttons on your phone’s lock screen move from one station to the next. So do the buttons on your steering wheel, when the phone is connected to the car over Bluetooth. You can also listen with earphones or headphones.',
    'radio.remote.skip': 'And if a station drops out, the player moves on to the next one by itself.',
    'radio.remote.icon': 'Previous and next buttons',
    'radio.remote.prev': 'Previous station',
    'radio.remote.next': 'Next station',
    'radio.genre.culture': 'Culture',
    'radio.genre.general': 'General',
    'radio.genre.jazz': 'Jazz',
    'radio.genre.kids': 'Kids',
    'radio.genre.music': 'Music',
    'radio.genre.news': 'News',
    'radio.genre.religious': 'Religious',
    'radio.genre.university': 'University',
    'radio.genre.youth': 'Youth',
    'radio.page.lang.hy': 'Armenian',
    'radio.page.lang.fr-hy': 'French and Armenian',
  },
  hy: {
    // « Արմենիա Ին֖ո » — la seule langue dont la marque affichée s'écarte du
    // domaine (en/ru affichent « Armenia News ») ET la seule écrite dans une
    // autre écriture que le latin.
    //
    // C'est une TRANSLITTÉRATION, pas une traduction : le son du nom latin
    // transcrit en lettres arméniennes, et non « Հայաստան » qui rendrait
    // *Armenia* par le nom natif du pays. Le procédé a un précédent établi
    // dans les médias arméniens — la chaîne « Արմենիա TV » s'écrit ainsi.
    //
    // Elle rend en Noto Serif Armenian : Fraunces n'a pas d'arménien, donc la
    // pile de --font-display y descend d'elle-même. Trois réglages de
    // global.css étaient justifiés par « la marque ne compose que du latin »
    // et ont dû être rouverts pour cette seule langue, sur `.nav__brand` —
    // la taille apparente, l'approche et l'italique (les deux derniers aussi
    // sur `.brief-nav__brand`, la barre des pages statiques) (Noto Serif Armenian n'en a pas, le
    // navigateur la synthétisait en penché). Si vous repassez cette marque en
    // latin, ces trois exceptions redeviennent inutiles.
    //
    // Cela déroge à la règle « la marque suit le domaine » que porte
    // sites.config.js, et il faut savoir ce que ça implique : `SITES[id].brand`
    // reste « Armenia News », et le <title> se composant `${brand} · ${tagline}`,
    // l'onglet du navigateur, l'og:title et le JSON-LD de /hy/ annoncent
    // toujours « Armenia News ». L'écart est donc entre le texte VU dans la
    // page (en-tête, pied) et les métadonnées. Il est assumé et demandé ;
    // pour l'effacer il faudrait une marque par langue dans sites.config.js,
    // ce qui touche le SEO et la carte de partage (un JPG cuit qui dit
    // « Armenia News »). Ne « corrigez » pas l'un des deux côtés seul en
    // croyant réparer une incohérence : les deux valeurs sont voulues.
    'site.title': 'Արմենիա Ինֆո',

    'nav.news': 'Լուրեր',
    'nav.radio': 'Ուղիղ',
    'nav.agenda': 'Միջոցառումներ',
    'nav.games': 'Խաղեր',
    'nav.music': "Երաժշտություն",
    'games.play': 'Խաղալ',
    'games.rules': 'Կանոնները',
    'nav.social': 'Ցանցեր',
    'footer.pages': 'Կայքի էջերը',
    'footer.home': 'Գլխավոր էջ',
    'footer.rss': 'RSS հոսք',
    'newsletter.title': 'Հայկական շաբաթը՝ ամեն երկուշաբթի',
    'newsletter.label': 'Ձեր էլ. փոստի հասցեն',
    'newsletter.submit': 'Բաժանորդագրվել',
    'newsletter.note': 'Մեկ նամակ շաբաթական։ Բաժանորդագրությունից դուրս գալը՝ մեկ սեղմումով։',
    'newsletter.newtab': '(բացվում է նոր ներդիրում)',
    'viewpage.also': 'Տես նաև',
    'about.h1': 'Armenia News-ի մասին',
    'about.intro':
      'Armenia News-ը Շվեյցարիայում հիմնված անկախ կայք է, որը խմբագրում է {editor}-ը և որն ամեն ժամ հավաքում է հայկական կյանքը այնպես, ինչպես այն պատմում են հայկական լրատվամիջոցները՝ խմբագրությունների լուրերը, ուղիղ եթերի ռադիոն, սփյուռքի միջոցառումներն ու սոցիալական ցանցերը։ Ոչինչ չի վերաշարադրվում․ յուրաքանչյուր վերնագիր տանում է այն հրատարակչի մոտ, որը հրապարակել է այն։',
    'about.what.title': 'Ինչ կգտնեք այստեղ',
    'about.what.body':
      'Ստատիկ պատկեր, որն ամեն ժամ վերակառուցում է ծրագիրը՝ վերընթերցելով աղբյուրները և վերստեղծելով էջերը։ Չկա ոչ հաշիվ, ոչ տվյալների բազա. միակ ձևը՝ կամընտիր, շաբաթական տեղեկագրին բաժանորդագրվելու համար է։',
    'about.what.news': 'հայկական խմբագրությունների վերջին լուրերը՝ բաժին առ բաժին, էջի լեզվով․',
    'about.what.radio': '{n} ռադիոկայան ուղիղ եթերում, յուրաքանչյուրը՝ աղբյուրներով հիմնավորված քարտով (քաղաք, ժանր, եթերի լեզու)․',
    'about.what.agenda': 'սփյուռքի միջոցառումները՝ երկիր առ երկիր, Armenopole-ից․',
    'about.what.social': 'ձեռքով ընտրված Instagram հաշիվներ և Դոն Նարեկի Facebook պատը։',
    'about.what.sites':
      'Նույն պատկերը մատուցվում է երկու անունով՝ մեկը յուրաքանչյուր դոմենի և գլխավոր լեզվի համար․',
    'about.rules.title': 'Կանոնները',
    'about.rules.links':
      'Ոչինչ չի վերաշարադրվում կամ ամփոփվում․ վերնագրերը խմբագրություններինն են, և յուրաքանչյուր քարտ տանում է բնօրինակ հոդվածին՝ հրատարակչի կայքում։',
    'about.rules.hourly':
      'Ամեն ինչ թվագրված է։ Վերևի շերտը ցույց է տալիս պատկերի ժամը, յուրաքանչյուր լուր՝ իր տարիքը։',
    'about.rules.noads':
      'Ոչ գովազդ, ոչ հաշիվ։ Եվրոպական տնտեսական տարածքում և Միացյալ Թագավորությունում հետևող cookie չկա, իսկ այլուր, այդ թվում՝ Շվեյցարիայում, Google Analytics-ը տեղադրում է այն․ ստորին մասի գաղտնիության քաղաքականությունը հստակ ասում է, թե ինչ է չափվում և ինչպես հրաժարվել։',
    'about.rules.facts':
      'Ռադիոկայանի ոչ մի փաստ չի հաստատվում առանց աղբյուրի․ չստուգված դաշտը մնում է դատարկ, ոչ թե գուշակված։',
    'about.sources.title': 'Խմբագրությունները',
    'about.sources.body':
      'Լուրերը գալիս են այս խմբագրությունների կայքերից՝ առանց փոփոխության։ Յուրաքանչյուրը հայտնվում է այն լեզվով կամ լեզուներով, որոնցով հրապարակում է․',
    'about.sources.langs': 'Լեզուներ',
    'about.sources.other':
      'Միջոցառումները՝ Armenopole-ից, ռադիոն՝ կայանների սեփական հոսքերից, սոցիալական ցանցերի պատկերները՝ նշված հաշիվներից։',
    'about.contact.title': 'Կապ',
    'about.contact.body': 'Սխա՞լ, առաջարկվող աղբյո՞ւր, լռած ռադիոկայա՞ն։ Գրեք՝',

    'news.title': 'Լուրեր',
    ...rubricStrings('hy'),
    'news.subtitle': '«Կուրիեր» թերթի յուրաքանչյուր բաժնի վերջին հրապարակումները',
    'news.armradio': 'Ուղիղ Հայաստանից · Հանրային ռադիո',
    'news.readmore': 'Կարդալ ավելին',
    'news.prev': 'Նախորդ',
    'news.next': 'Հաջորդ',
    'news.source': 'Աղբյուր',
    'news.empty': 'Դեռ հոդվածներ չկան։',
    'news.une': 'Գլխավոր լուրեր',
    'video.title': 'Մշակույթը տեսանյութերով',
    'actu.videoTitle': 'Լուրերը տեսանյութերով',
    'video.stripPrev': 'Նախորդ տեսանյութերը',
    'video.stripNext': 'Հաջորդ տեսանյութերը',
    'video.prev': 'Նախորդ տեսանյութը',
    'video.next': 'Հաջորդ տեսանյութը',
    'video.fullscreen': 'Լիէկրան',
    'video.fullscreenExit': 'Դուրս գալ լիէկրանից',
    'video.counter': '{i}՝ {n}-ից',
    'video.swipe': 'Սահեցրեք վեր կամ վար՝ տեսանյութը փոխելու համար',
    'news.updated': 'Թարմացվել է {age} առաջ',
    'news.latest': 'Վերջին լուրեր',
    'news.more': 'Ցուցադրել ավելի շատ նյութեր',
    'news.rubrics': 'Բաժիններ',
    'news.empty.rubric': 'Այս բաժնում դեռ հոդվածներ չկան։',
    'news.backToUne': 'Վերադառնալ գլխավոր լուրերին',
    'news.originalLang': '',

    'agenda.title': 'Միջոցառումներ',
    'agenda.subtitle': 'Հայկական միջոցառումներ աշխարհում և Շվեյցարիայում',
    'agenda.switzerland': 'Շվեյցարիա',
    'agenda.world': 'Աշխարհ',
    'agenda.country': 'Երկիր',
    'agenda.armenopole': 'Դիտել armenopole-ում',
    'lb.summary': 'Ամփոփում',
    'lb.summaryNote': 'Ավտոմատ ամփոփում',
    'agenda.empty': 'Հայտարարված միջոցառումներ չկան։',
    'agenda.more': 'Հայկական միջոցառումների ամբողջական օրացույցը՝ երկիր առ երկիր',

    // Page /hy/events — traduction à relire par un locuteur natif.
    'agenda.page.h1': 'Հայկական օրացույցը՝ ամբողջ աշխարհում',
    'agenda.page.intro':
      'Հայկական առաջիկա բոլոր միջոցառումների ամբողջական ցանկը՝ հավաքված ամեն ժամ armenopole.com կայքից, տասնյակ երկրներում և Շվեյցարիայում։ Միջոցառումն ինքն իրեն անհետանում է ցանկից՝ անցնելուց հետո — այս էջը միշտ ցույց է տալիս միայն այն, ինչ դեռ առջևում է։',
    'agenda.page.count': 'առաջիկա միջոցառում՝ աշխարհում և Շվեյցարիայում',
    'agenda.page.home': 'Վերադառնալ գլխավոր էջ',

    'social.title': 'Սոցիալական ցանցեր',
    'social.subtitle':
      'Երկու հոսք՝ ամեն ժամ վերաշաղախված Instagram-ի ընտրանին և Դօն Նարեկի կիսած արվեստը',

    'fb.title': 'Հայկական արվեստ',
    'fb.by': 'Դօն Նարեկի կողմից',
    'fb.subtitle': 'Վերջին 25 հրապարակումները՝ նկարներով',
    'fb.view': 'Դիտել հրապարակումը',

    'ig.title': 'Instagram',
    'ig.subtitle': 'Հայկական ոգեշնչման խճանկար՝ պատահական',
    'ig.strand': 'Հայկական խճանկար',
    'ig.strand.people': 'Հայկական դեմքեր',
    'ig.strand.studio': 'Հայկական արվեստանոցներ',
    'ig.strand.creators': 'Հայ ստեղծագործողներ',
    'ig.strand.land': 'Հայկական բնաշխարհ',
    'ig.shuffle': 'Խառնել',
    'ig.visit': 'Դիտել պրոֆիլը',
    'ig.accounts.all': 'Հետևվող հաշիվները ({n})',
    'ig.accounts.less': 'Թաքցնել հաշիվները',
    'ig.view': 'Դիտել Instagram-ում',

    'social.enlarge': 'Խոշորացնել պատկերը',
    'fb.zoom': 'Խոշորացնել',
    'ig.zoom': 'Խոշորացնել',
    'lb.dialog': 'Խոշորացված պատկեր',
    'lb.close': 'Փակել',
    'lb.zoom': 'Մեծացնել պատկերը',
    'lb.zoomClose': 'Փակել մեծացումը',
    'lb.prev': 'Նախորդ պատկերը',
    'lb.next': 'Հաջորդ պատկերը',

    'footer.built': 'Ստատիկ պատկեր · աղբյուրները կապված են իրենց կայքերին',
    'footer.rights': 'Բոլոր իրավունքները պաշտպանված են։',
    'footer.write': 'Գրեք մեզ',
    'footer.sources': 'Աղբյուրներ',

    'privacy.title': 'Գաղտնիության քաղաքականություն',
    'privacy.intro':
      'Այս կայքը ստատիկ պատկեր է․ ընթերցելը և ռոբոտի դեմ խաղալը չեն պահանջում ոչ հաշիվ, ոչ տվյալների բազա։ Կայքը չի պահպանում որևէ բան, որ անձնապես ձեզ նույնականացնի, բացի էլ. փոստի հասցեից, որը կարող եք տրամադրել տեղեկագրի համար։ Այն պահվում է Buttondown-ում, ոչ թե կայքում։ Միակ բացառությունը ընկերոջ հետ խաղն է, որն օգտագործում է անանուն նույնացուցիչ և ձեր անունը, եթե այն գրեք (տե՛ս «Խաղեր և խաղ ընկերոջ հետ» ստորև)։',
    'privacy.analytics.title': 'Այցելությունների չափում',
    'privacy.analytics.body':
      'Մենք օգտագործում ենք Google Analytics և Cloudflare Web Analytics՝ այցելությունները հաշվելու և իմանալու, թե որ բաժիններն են կարդացվում։ Եվրոպական տնտեսական տարածքից և Միացյալ Թագավորությունից դուրս, այդ թվում՝ Շվեյցարիայում, Google Analytics-ը տեղադրում է cookie, որը թույլ է տալիս ճանաչել այցելուին մեկ այցից մյուսը։ ԵՏՏ-ից և Միացյալ Թագավորությունից այդ cookie-ն չի տեղադրվում. չափումն այնտեղ անանուն է և առանց cookie-ի, ինչպես պահանջում է GDPR-ը։ Cloudflare Web Analytics-ը ոչ մի տեղ cookie չի տեղադրում։',
    'privacy.analytics.optout':
      'Այդ cookie-ն մերժելու համար արգելափակեք այն ձեր դիտարկիչում։ Կայքն առանց դրա աշխատում է ճիշտ նույն կերպ։',
    'privacy.storage.title': 'Պահվում է ձեր սարքում',
    'privacy.storage.body':
      'Ցերեկ / գիշեր ձևավորման ձեր ընտրությունը պահվում է տեղում՝ ձեր դիտարկիչի կողմից։ Խաղերը նույնպես այնտեղ են պահում ընթացիկ պարտիան, մակարդակը, գույնը կամ մրցախաղի երկարությունը և կրկնապատկման խորանարդը, խաղի լեզուն, ընկերոջ հետ խաղի կամընտիր անունը, իսկ բեքգեմոնում՝ սենյակի զառերի գաղտնիքները։ Այս տվյալները մնում են ձեր դիտարկիչում և երբեք մեզ չեն փոխանցվում։ Դրանց մի մասն ուղարկվում է միայն ընկերոջ հետ խաղի ժամանակ, որը նկարագրված է ստորև։',
    'privacy.games.title': 'Խաղեր և խաղ ընկերոջ հետ',
    'privacy.games.body':
      'Ռոբոտի դեմ շախմատը և բեքգեմոնը ամբողջությամբ աշխատում են ձեր դիտարկիչում։ «Ընկերոջ հետ» ռեժիմն օգտագործում է Firebase-ը՝ Google-ի ծառայությունը, և միայն այդ ռեժիմի վրա սեղմելուց հետո։ Այդ ժամանակ անանուն մուտքը, առանց հաշվի և առանց էլ. փոստի, ստեղծում է պատահական նույնացուցիչ, որը պահվում է ձեր դիտարկիչում։ Այս նույնացուցիչը գրվում է նաև սենյակում՝ «առցանց» կամ «անցանց» նշանի հետ, որպեսզի ձեր ընկերը տեսնի՝ դուք այնտեղ եք, թե ոչ։ Քայլերը (բեքգեմոնում՝ զառերի գաղտնիքների հետ, որոնք բացվում են յուրաքանչյուր նետումից հետո) և ձեր անունը, եթե այն գրեք, անցնում են Firebase Realtime Database տվյալների բազայով, որը գտնվում է Եվրոպայում (europe-west1)։ Այնտեղ դրանք կարդում է ձեր ընկերը։ Հրավերի հղումն (կամ սենյակի կոդն) ունեցող ցանկացած մարդ նույնպես կարող է ուղիղ հետևել խաղին՝ նույնիսկ առանց խաղալու, ուստի հղումը կիսեք միայն ձեր ընտրած մարդկանց հետ։ 24 ժամ անց սենյակին այլևս հնարավոր չէ միանալ։ Այնուհետև այն ինքնաբերաբար ջնջվում է։ Ամեն ժամ կատարվող մաքրումը հեռացնում է 24 ժամից ավելի հին սենյակները, այսինքն՝ սովորաբար ստեղծվելուց մոտ 25 ժամ անց։ Եթե մաքրումն ընդհատվի, ջնջումը տեղի կունենա հաջորդ անգամ։ Firebase-ի անանուն հաշիվն ինքը ինքնաբերաբար ջնջվում է 30 օր անց։',
    'privacy.music.title': "Երաժշտություն",
    'privacy.music.body':
      "Երաժշտության էջը ոչ մի ձայնագրություն չի պահում․ յուրաքանչյուր երգ նվագարկվում է այն տարածող հարթակի պաշտոնական նվագարկիչով (YouTube, Spotify, Apple Music, Deezer, SoundCloud, Bandcamp կամ Internet Archive)։ Այդ նվագարկիչները բեռնվում են միայն ձեր համաձայնությունից հետո, որը տրվում է մեկ անգամ և կարող է հետ կանչվել էջում։ Նվագարկիչը բեռնվելուն պես համապատասխան հարթակը ստանում է ձեր IP հասցեն և կիրառում իր գաղտնիության քաղաքականությունը, ներառյալ cookie-ները։ Շապիկները ցուցադրվում են այդ հարթակների սերվերներից, որոնք նույնպես տեսնում են ձեր IP հասցեն։ Ձեր ընտրյալները, երգացանկերը, նախընտրած ծառայությունը և համաձայնությունը պահվում են ձեր դիտարկիչում և երբեք մեզ չեն փոխանցվում։ Արտիստների համառոտ կենսագրությունները վերցված են Վիքիպեդիայից (CC BY-SA 4.0 արտոնագիր) և Վիքիտվյալներից։",
    'privacy.newsletter.title': 'Տեղեկագիր',
    'privacy.newsletter.body':
      'Եթե բաժանորդագրվեք, ձեր էլ. փոստի հասցեն կվստահվի Buttondown-ին՝ Միացյալ Նահանգներում տեղակայված ծառայության, ուստի այն մշակվում է արտերկրում՝ Buttondown-ի գաղտնիության քաղաքականության համաձայն, և Buttondown-ը կարող է հաշվել նամակների բացումներն ու հղումների սեղմումները։ Այն ծառայում է միայն այդ առաքմանը. յուրաքանչյուր նամակ պարունակում է բաժանորդագրությունը դադարեցնելու հղում, իսկ ստորև նշված հասցեին ուղղված խնդրանքով այն կջնջվի։',
    'privacy.content.title': 'Երրորդ կողմի բովանդակություն',
    'privacy.content.body':
      'Հոդվածները, միջոցառումները և հրապարակումները գալիս են երրորդ կողմի կայքերից՝ նշված և հղումով։ Հղմանը հետևելը ձեզ տանում է տվյալ հրատարակչի մոտ, որտեղ գործում է նրա գաղտնիության քաղաքականությունը։',
    'privacy.rights.title': 'Ձեր իրավունքները',
    'privacy.rights.body':
      'Դուք կարող եք պահանջել ձեզ վերաբերող տվյալների հասանելիություն, ուղղում կամ ջնջում։ Դա վերաբերում է տեղեկագրի համար տրամադրված էլ. փոստի հասցեին, որը ջնջվում է խնդրանքով կամ բաժանորդագրությունը դադարեցնելու հղումով։ Դա վերաբերում է նաև ընկերոջ հետ խաղի սենյակներին (անանուն նույնացուցիչ, կամընտիր անուն, քայլեր)։ Դրանք ինքնաբերաբար ջնջվում են, սովորաբար ստեղծվելուց մոտ 25 ժամ անց (հաջորդ անգամ, եթե ժամային մաքրումն ընդհատվի), իսկ ավելի շուտ՝ ստորև նշված հասցեով խնդրանքի դեպքում, եթե նշեք սենյակի կոդը։ Մնացածը գործնականում ամփոփ չափումներ են։',
    'privacy.contact': 'Հարցերի համար՝',

    'sections.actualite': 'Լուրեր',
    'sections.societe': 'Հասարակություն',
    'sections.economie': 'Տնտեսություն',
    'sections.arts-et-culture': 'Արվեստ և մշակույթ',
    'sections.francophonie': 'Ֆրանսախոս Հայաստան',
    'sections.opinions': 'Կարծիքներ',
    'sections.region': 'Տարածաշրջան',
    'sections.diasporas': 'Սփյուռք',

    'armcats.politics': 'Քաղաքականություն',
    'armcats.society': 'Հասարակություն',
    'armcats.economics': 'Տնտեսություն',
    'armcats.analytics': 'Վերլուծություն',
    'armcats.world': 'Աշխարհ',
    'armcats.culture': 'Մշակույթ',
    'armcats.sport': 'Սպորտ',

    'namcats.actualites': 'Լուրեր',
    'namcats.sport': 'Սպորտ',
    'namcats.communaute': 'Համայնք',
    'namcats.culture': 'Մշակույթ',
    'namcats.lifestyle': 'Ապրելակերպ',
    'namcats.magazine': 'Ամսագրեր',

    'azkcats.armenie-artsakh': 'Հայաստան և Արցախ',
    'azkcats.communaute': 'Համայնք',
    'azkcats.divers': 'Զանազան',

    'aitcats.armenie': 'Հայաստան',
    'aitcats.art-culture': 'Արվեստ և մշակույթ',
    'aitcats.artsakh': 'Արցախ',
    'aitcats.diaspora': 'Սփյուռք',
    'aitcats.france': 'Ֆրանսիա',
    'aitcats.geopolitique': 'Աշխարհաքաղաքականություն',
    'aitcats.politique': 'Քաղաքականություն',
    'aitcats.un-autre-regard': 'Այլ հայացք',
    'aitcats.non-classe': 'Լուրեր',
    'browser.armradio': 'Հայաստանի հանրային ռադիո',
    'browser.asbarez': 'Ասպարէզ — Լոս Անճելըսի հայ օրաթերթ',
    'browser.armenianweekly': 'The Armenian Weekly — Բոստոնի հայկական շաբաթաթերթ',
    'browser.oragark': 'Օրակարգ — ՀՅԴ օրաթերթ',
    'browser.soyarmenio': 'Soy Armenio',
    'browser.diarioarmenia': 'Diario Armenia',
    'browser.norsevan': 'Nor Sevan',
    'browser.californiacourier': 'The California Courier — Հարություն Սասունյանի սյունակ',
    'browser.civilnet': 'CivilNet — երևանյան անկախ լրատվամիջոց',
    'browser.newsam': 'NEWS.am — Երևանի խոշորագույն մասնավոր լրատվական խումբ',
    'browser.courrier': '«Կուրիեր դ’Էրեւան»',
    'browser.armenews': 'armenews.com',
    'browser.artzakank': 'Շվեյցարիայի հայերի արձագանք',
    'browser.armenieinfotv': 'armenieinfo.tv',
    'browser.armenpress': 'Արմենպրես',
    'apcats.armenia': 'Հայաստան',
    'apcats.economy': 'Տնտեսություն',
    'apcats.world': 'Աշխարհ',
    'apcats.culture': 'Մշակույթ',
    'apcats.sports': 'Սպորտ',
    'apcats.fact-check': 'Փաստերի ստուգում',
    'apcats.projects': 'Հատուկ նախագծեր',

    'radio.eyebrow': 'Երևան · 128 kbps',
    'radio.title': 'Ուղիղ եթեր',
    'radio.subtitle': 'Տասնյոթ հայկական ռադիոկայան՝ ուղիղ եթերում',
    'radio.onair': 'Ուղիղ',
    'radio.tz': 'Երևան',
    'radio.play': 'Միացնել',
    'radio.pause': 'Դադարեցնել',
    'radio.loading': 'Միանում է հեռարձակմանը…',
    'radio.error': 'Հեռարձակումն անհասանելի է։',
    'radio.resume': 'Շարունակել',
    'radio.retry': 'Կրկնել',
    'radio.offair': 'եթերից դուրս',
    'radio.volume': 'Ձայն',
    'radio.station': 'Ալիք',
    'radio.stations.all': 'Տեսնել {n} ռադիոկայանները',
    'radio.stations.less': 'Տեսնել ավելի քիչ',
    'radio.st.public': 'Առաջին ծրագիր',
    'radio.st.im': 'Իմ ռադիո',
    'radio.st.arevik': 'Ռադիո Արևիկ',
    'radio.st.culture': 'Ռադիո Մշակույթ',
    'radio.st.mariam': 'Ռադիո Մարիամ',
    'radio.st.vov': 'Վանա ձայն',
    'radio.st.lav': 'Լավ Ռադիո',
    'radio.st.fama': 'Ռադիո Ֆամա',
    'radio.st.yerevannights': 'Yerevan Nights',
    'radio.st.gospel': 'Armenian Gospel Radio',
    'radio.st.yeraz': 'Radio Yeraz',
    'radio.st.jazz': 'Radio Jazz FM',
    // « Վէմ » et « Երիտասարդութեան » sont écrits comme les stations elles-mêmes
    // les écrivent — en orthographe OCCIDENTALE (vem.am titre « «Վէմ»
    // ռադիոկայան », et l'antenne de Beyrouth est une antenne de la diaspora
    // occidentale). L'interface, elle, est en arménien oriental : c'est un
    // écart voulu, pas une coquille. Un nom propre s'écrit comme son porteur
    // l'écrit.
    'radio.st.vem': 'Վէմ ռադիո',
    'radio.st.yerevanfm': 'Ռադիո Երևան',
    'radio.st.tsayn': 'Երիտասարդութեան ձայնը',
    'radio.st.radioa': 'Ռատիօ Ա',
    'radio.st.aypfm': 'AYP FM',
    'radio.more': 'Բոլոր տասնյոթ հայկական ռադիոկայանները՝ ուղիղ եթերում',

    // Page /radio — traductions hy/ru à relire par un locuteur natif (voir
    // task-5-report.md).
    'radio.page.h1': 'Հայկական ռադիո ուղիղ եթերում',
    'radio.page.intro':
      'Տասնյոթ հայկական ռադիոկայաններ՝ ուղիղ հեռարձակմամբ մեկ էջում. Երևանի հանրային ցանցերը, անկախ հեռարձակողները և սփյուռքի իրենը։ Ոչ մի գրանցում, ոչինչ տեղադրելու կարիք չկա. ձայնը սկսվում է սեղմումով և հետևում է կայքի ցերեկ / գիշեր անջատիչին։ Հոսքերը կայանների սեփականն են. Armenia News-ը չի հյուրընկալում և չի վերակոդավորում որևէ ազդանշան։',
    'radio.page.list': 'Տասնյոթ ռադիոկայանները',
    'radio.page.city': 'Քաղաք',
    'radio.city.yerevan': 'Երևան',
    'radio.city.beirut': 'Բեյրութ',
    'radio.city.glendale': 'Գլենդեյլ',
    'radio.city.bourglesvalence': 'Բուր-լե-Վալանս',
    'radio.city.alfortville': 'Ալֆորվիլ',
    'radio.page.genre': 'Ժանր',
    'radio.page.lang': 'Եթերի լեզուն',
    'radio.page.fm': 'FM',
    'radio.page.bitrate': 'Հոսքի արագություն',
    'radio.page.home': 'Վերադառնալ գլխավոր էջ',
    'radio.remote.title': 'Փոխեք կայանը՝ առանց կայք վերադառնալու',
    'radio.remote.keys':
      'Ռադիոն միացնելուց հետո հեռախոսի կողպված էկրանի «նախորդ» և «հաջորդ» կոճակներով կարող եք անցնել մի կայանից մյուսը։ Նույնը՝ մեքենայի ղեկի կոճակներով, երբ հեռախոսը Bluetooth-ով միացված է մեքենային։ Ռադիոն կարող եք լսել նաև ականջակալներով։',
    'radio.remote.skip': 'Իսկ եթե կայանն անջատվի, նվագարկիչն ինքը կանցնի հաջորդին։',
    'radio.remote.icon': '«Նախորդ» և «հաջորդ» կոճակներ',
    'radio.remote.prev': 'Նախորդ կայանը',
    'radio.remote.next': 'Հաջորդ կայանը',
    'radio.genre.culture': 'Մշակույթ',
    'radio.genre.general': 'Ընդհանուր',
    'radio.genre.jazz': 'Ջազ',
    'radio.genre.kids': 'Մանկական',
    'radio.genre.music': 'Երաժշտություն',
    'radio.genre.news': 'Լուրեր',
    'radio.genre.religious': 'Կրոնական',
    'radio.genre.university': 'Համալսարանական',
    'radio.genre.youth': 'Երիտասարդական',
    'radio.page.lang.hy': 'Հայերեն',
    'radio.page.lang.fr-hy': 'Ֆրանսերեն և հայերեն',
  },
  ru: {
    // Forme latine délibérée : la marque suit le domaine (.org = Armenia
    // News), pas la langue — voir sites.config.js et le commentaire jumeau
    // dans le bloc `en`.
    'site.title': 'Armenia News',

    'nav.news': 'Новости',
    'nav.radio': 'В эфире',
    'nav.agenda': 'Афиша',
    'nav.games': 'Игры',
    'nav.music': "Музыка",
    'games.play': 'Играть',
    'games.rules': 'Правила',
    'nav.social': 'Соцсети',
    'footer.pages': 'Страницы сайта',
    'footer.home': 'Главная',
    'footer.rss': 'RSS-лента',
    'newsletter.title': 'Армянская неделя, каждый понедельник',
    'newsletter.label': 'Ваш адрес электронной почты',
    'newsletter.submit': 'Подписаться',
    'newsletter.note': 'Одно письмо в неделю. Отписка в один клик.',
    'newsletter.newtab': '(откроется в новой вкладке)',
    'viewpage.also': 'См. также',
    'about.h1': 'О сайте Armenia News',
    // /ru/about/ est classée « Soft 404 » par le test en direct de Search
    // Console (août puis 17-18 oct. 2026 : 200, HTML rendu complet), alors que
    // /ru/radio/ et les « À propos » fr/en/hy passent. Deux hypothèses ont été
    // RÉFUTÉES par un nouveau test : le mot « Ошибка » (août) et l'accumulation
    // de négations (« Ничего не… », « нет ни… », réécrites à l'affirmative le
    // 18 oct.). La cause reste inconnue — ne pas y voir une règle d'écriture.
    'about.intro':
      'Armenia News — независимый сайт, базирующийся в Швейцарии, который ведёт {editor} и который каждый час собирает армянскую жизнь такой, какой её рассказывают сами армянские медиа: сообщения редакций, радио в прямом эфире, события диаспоры и её социальные сети. Каждый заголовок приводится дословно и ведёт к изданию, которое его опубликовало.',
    'about.what.title': 'Что вы здесь найдёте',
    'about.what.body':
      'Статический снимок, который каждый час пересобирает программа: она перечитывает источники и заново генерирует страницы. Все материалы открыты сразу, для любого читателя.',
    'about.what.news': 'последние сообщения армянских редакций, рубрика за рубрикой, на языке страницы;',
    'about.what.radio': '{n} радиостанций в прямом эфире, каждая — с карточкой фактов с указанием источников (город, жанр, язык вещания);',
    'about.what.agenda': 'события диаспоры, страна за страной, по данным Armenopole;',
    'about.what.social': 'подборка Instagram-аккаунтов, отобранных вручную, и стена Facebook Дон Нарека.',
    'about.what.sites':
      'Один и тот же снимок подаётся под двумя именами — по одному на домен и его основной язык:',
    'about.rules.title': 'Правила',
    'about.rules.links':
      'Заголовки принадлежат редакциям и приводятся в исходном виде; каждая карточка ведёт к оригинальной статье на сайте издателя.',
    'about.rules.hourly':
      'Всё датировано. Лента вверху показывает время снимка; у каждого сообщения указан его возраст.',
    'about.rules.noads':
      'Сайт бесплатен и свободен от рекламы и регистрации. В Европейской экономической зоне и Великобритании отслеживающие cookie отключены; в остальных странах, включая Швейцарию, Google Analytics их устанавливает — политика конфиденциальности внизу страницы точно говорит, что измеряется и как от этого отказаться.',
    'about.rules.facts':
      'Каждый факт о радиостанции подкреплён источником; в карточке показаны только проверенные поля.',
    'about.sources.title': 'Редакции',
    'about.sources.body':
      'Сообщения берутся с сайтов этих редакций в исходном виде. Каждая появляется на том языке или языках, на которых публикуется:',
    'about.sources.langs': 'Языки',
    'about.sources.other':
      'События — с Armenopole, радио — из собственных потоков станций, изображения соцсетей — из указанных аккаунтов.',
    'about.contact.title': 'Контакт',
    // Pas « Ошибка » en tête de phrase : c'est le mot des pages d'erreur
    // russes (« Ошибка 404 »), et le test en direct de Search Console classait
    // /ru/about/ en « Soft 404 » — deux fois de suite, 200 OK et page rendue —
    // quand les trois autres langues passaient. Mesuré le 22 août 2026.
    'about.contact.body': 'Хотите уточнить факт, предложить источник или сообщить о станции вне эфира? Напишите на',

    'news.title': 'Новости',
    ...rubricStrings('ru'),
    'news.subtitle': 'Последние публикации из каждой рубрики «Курьера Еревана»',
    'news.armradio': 'Прямой эфир из Армении · Общественное радио Армении',
    'news.readmore': 'Читать далее',
    'news.prev': 'Назад',
    'news.next': 'Вперёд',
    'news.source': 'Источник',
    'news.empty': 'Пока нет статей.',
    'news.une': 'Главное',
    'video.title': 'Культура в видео',
    'actu.videoTitle': 'Новости в видео',
    'video.stripPrev': 'Предыдущие видео',
    'video.stripNext': 'Следующие видео',
    'video.prev': 'Предыдущее видео',
    'video.next': 'Следующее видео',
    'video.fullscreen': 'Во весь экран',
    'video.fullscreenExit': 'Выйти из полноэкранного режима',
    'video.counter': '{i} из {n}',
    'video.swipe': 'Проведите вверх или вниз, чтобы сменить видео',
    'news.updated': 'Обновлено {age} назад',
    'news.latest': 'Последние новости',
    'news.more': 'Показать больше материалов',
    'news.rubrics': 'Рубрики',
    'news.empty.rubric': 'В этой рубрике пока нет статей.',
    'news.backToUne': 'Вернуться к главному',
    'news.originalLang': '',

    'agenda.title': 'Афиша',
    'agenda.subtitle': 'Армянские события по всему миру и в Швейцарии',
    'agenda.switzerland': 'Швейцария',
    'agenda.world': 'Мир',
    'agenda.country': 'Страна',
    'agenda.armenopole': 'Смотреть на armenopole',
    'lb.summary': 'Кратко',
    'lb.summaryNote': 'Автоматическое резюме',
    'agenda.empty': 'Анонсов пока нет.',
    'agenda.more': 'Вся армянская афиша событий, по странам',

    // Страница /ru/events — перевод на проверку носителю языка.
    'agenda.page.h1': 'Армянская афиша по всему миру',
    'agenda.page.intro':
      'Полный список предстоящих армянских событий, собираемый каждый час с armenopole.com в десятках стран и в Швейцарии. Событие исчезает из списка само собой, как только оно прошло — эта страница всегда показывает лишь то, что ещё впереди.',
    'agenda.page.count': 'предстоящих событий — в Швейцарии и по всему миру',
    'agenda.page.home': 'Вернуться на главную',

    'social.title': 'Социальные сети',
    'social.subtitle':
      'Две ленты: подборка из Instagram, обновляемая случайным образом каждый час, и искусство, которым делится Дон Нарек',

    'fb.title': 'Армянское искусство',
    'fb.by': 'от Дон Нарека',
    'fb.subtitle': 'Последние 25 публикаций, в изображениях',
    'fb.view': 'Смотреть публикацию',

    'ig.title': 'Instagram',
    'ig.subtitle': 'Мозаика армянского вдохновения, наугад',
    'ig.strand': 'Армянская мозаика',
    'ig.strand.people': 'Армянские лица',
    'ig.strand.studio': 'Армянские мастерские',
    'ig.strand.creators': 'Армянские создатели',
    'ig.strand.land': 'Армянские просторы',
    'ig.shuffle': 'Перемешать',
    'ig.visit': 'Смотреть профиль',
    'ig.accounts.all': 'Аккаунты ({n})',
    'ig.accounts.less': 'Скрыть аккаунты',
    'ig.view': 'Смотреть в Instagram',

    'social.enlarge': 'Увеличить изображение',
    'fb.zoom': 'Увеличить',
    'ig.zoom': 'Увеличить',
    'lb.dialog': 'Увеличенное изображение',
    'lb.close': 'Закрыть',
    'lb.zoom': 'Увеличить изображение',
    'lb.zoomClose': 'Закрыть увеличение',
    'lb.prev': 'Предыдущее изображение',
    'lb.next': 'Следующее изображение',

    'footer.built': 'Статический снимок · источники со ссылками на их сайты',
    'footer.rights': 'Все права защищены.',
    'footer.write': 'Напишите нам',
    'footer.sources': 'Источники',

    'privacy.title': 'Политика конфиденциальности',
    'privacy.intro':
      'Этот сайт — статический снимок: для чтения и игры против робота не нужны ни учётная запись, ни база данных. Сайт не хранит ничего, что позволяло бы вас лично идентифицировать, кроме адреса электронной почты, который вы можете указать для рассылки; его хранит Buttondown, а не сайт. Единственное исключение — игра с другом: она использует анонимный идентификатор и ваше имя, если вы его ввели (см. «Игры и игра с другом» ниже).',
    'privacy.analytics.title': 'Измерение аудитории',
    'privacy.analytics.body':
      'Мы используем Google Analytics и Cloudflare Web Analytics, чтобы считать посещения и понимать, какие разделы читают. За пределами Европейской экономической зоны и Великобритании, в том числе в Швейцарии, Google Analytics устанавливает cookie, позволяющий узнавать посетителя от визита к визиту. Из ЕЭЗ и Великобритании этот cookie не устанавливается: измерение там анонимное и без cookie, как того требует GDPR. Cloudflare Web Analytics не устанавливает cookie нигде.',
    'privacy.analytics.optout':
      'Чтобы отказаться от этого cookie, заблокируйте его в браузере. Сайт работает точно так же и без него.',
    'privacy.storage.title': 'Хранится на вашем устройстве',
    'privacy.storage.body':
      'Ваш выбор дневной / ночной темы сохраняется локально браузером. Игры тоже хранят там текущую партию, уровень, цвет или длину матча и куб удвоения, язык игры, необязательное имя для игры с другом и, в бэкгаммоне, секреты костей комнаты. Эти данные остаются в вашем браузере и никогда не передаются нам. Только игра с другом, описанная ниже, отправляет их часть.',
    'privacy.games.title': 'Игры и игра с другом',
    'privacy.games.body':
      'Против робота шахматы и бэкгаммон работают полностью в вашем браузере. Режим «с другом» использует Firebase, сервис Google, и только после нажатия на этот режим. Тогда анонимный вход, без аккаунта и без электронной почты, создаёт случайный идентификатор, который хранится в вашем браузере. Этот идентификатор также записывается в комнату вместе с отметкой «в сети» или «не в сети»: так ваш друг видит, на месте ли вы. Ходы (в бэкгаммоне — вместе с секретами костей, которые раскрываются после каждого броска) и ваше имя, если вы его ввели, проходят через базу Firebase Realtime Database в Европе (europe-west1). Там их читает ваш друг. Любой, у кого есть ссылка-приглашение (или код комнаты), тоже может следить за партией в реальном времени, даже не играя: делитесь ссылкой только с теми, с кем хотите. Через 24 часа к комнате больше нельзя присоединиться. Затем она удаляется автоматически: ежечасная очистка стирает комнаты старше 24 часов, то есть обычно примерно через 25 часов после создания; если очистка прервётся, удаление произойдёт при следующем запуске. Сам анонимный аккаунт Firebase автоматически удаляется через 30 дней.',
    'privacy.music.title': "Музыка",
    'privacy.music.body':
      "Страница «Музыка» не хранит никаких записей: каждая песня воспроизводится официальным плеером платформы, которая её распространяет (YouTube, Spotify, Apple Music, Deezer, SoundCloud, Bandcamp или Internet Archive). Эти плееры загружаются только после вашего согласия, которое даётся один раз и может быть отозвано на странице. Как только плеер загружается, соответствующая платформа получает ваш IP-адрес и применяет собственную политику конфиденциальности, включая файлы cookie. Обложки загружаются с серверов этих платформ, которые поэтому тоже видят ваш IP-адрес. Ваше избранное, плейлисты, предпочитаемый сервис и согласие хранятся в вашем браузере и никогда нам не передаются. Краткие биографии исполнителей взяты из Википедии (лицензия CC BY-SA 4.0) и Викиданных.",
    'privacy.newsletter.title': 'Рассылка',
    'privacy.newsletter.body':
      'Если вы подпишетесь, ваш адрес электронной почты будет доверен Buttondown — сервису, размещённому в США: поэтому он обрабатывается за рубежом в соответствии с политикой конфиденциальности Buttondown, и Buttondown может учитывать открытия писем и переходы по ссылкам. Он используется только для этой рассылки; в каждом письме есть ссылка для отписки, а по запросу на указанный ниже адрес он будет удалён.',
    'privacy.content.title': 'Материалы третьих сторон',
    'privacy.content.body':
      'Статьи, события и публикации поступают со сторонних сайтов — со ссылкой и указанием источника. Переход по ссылке ведёт к соответствующему изданию, где действует его собственная политика конфиденциальности.',
    'privacy.rights.title': 'Ваши права',
    'privacy.rights.body':
      'Вы можете запросить доступ к касающимся вас данным, их исправление или удаление. Это касается адреса электронной почты, указанного для рассылки (он удаляется по запросу или по ссылке для отписки). Это касается и комнат игры с другом (анонимный идентификатор, необязательное имя, ходы): они удаляются автоматически, обычно примерно через 25 часов после создания (при следующем запуске, если ежечасная очистка прервётся), а раньше — по запросу на адрес ниже, если вы укажете код комнаты. В остальном это на практике сводные показатели аудитории.',
    'privacy.contact': 'Вопросы:',

    'sections.actualite': 'Новости',
    'sections.societe': 'Общество',
    'sections.economie': 'Экономика',
    'sections.arts-et-culture': 'Искусство и культура',
    'sections.francophonie': 'Франкоязычная Армения',
    'sections.opinions': 'Мнения',
    'sections.region': 'Регион',
    'sections.diasporas': 'Диаспоры',

    'armcats.politics': 'Политика',
    'armcats.society': 'Общество',
    'armcats.economics': 'Экономика',
    'armcats.analytics': 'Аналитика',
    'armcats.world': 'Мир',
    'armcats.culture': 'Культура',
    'armcats.sport': 'Спорт',

    'namcats.actualites': 'Новости',
    'namcats.sport': 'Спорт',
    'namcats.communaute': 'Сообщество',
    'namcats.culture': 'Культура',
    'namcats.lifestyle': 'Образ жизни',
    'namcats.magazine': 'Журналы',

    'azkcats.armenie-artsakh': 'Армения и Арцах',
    'azkcats.communaute': 'Сообщество',
    'azkcats.divers': 'Разное',

    'aitcats.armenie': 'Армения',
    'aitcats.art-culture': 'Искусство и культура',
    'aitcats.artsakh': 'Арцах',
    'aitcats.diaspora': 'Диаспора',
    'aitcats.france': 'Франция',
    'aitcats.geopolitique': 'Геополитика',
    'aitcats.politique': 'Политика',
    'aitcats.un-autre-regard': 'Другой взгляд',
    'aitcats.non-classe': 'Новости',
    'browser.armradio': 'Общественное радио Армении',
    'browser.asbarez': 'Аспарез — армянская ежедневная газета из Лос-Анджелеса',
    'browser.armenianweekly': 'The Armenian Weekly — армянский еженедельник из Бостона',
    'browser.oragark': 'Орагарк — ежедневная газета АРФД',
    'browser.soyarmenio': 'Soy Armenio',
    'browser.diarioarmenia': 'Diario Armenia',
    'browser.norsevan': 'Nor Sevan',
    'browser.californiacourier': 'The California Courier — колонка Арута Сасуняна',
    'browser.civilnet': 'CivilNet — независимая редакция из Еревана',
    'browser.newsam': 'NEWS.am — крупнейший частный медиахолдинг Еревана',
    'browser.courrier': 'Курьер Еревана',
    'browser.armenews': 'armenews.com',
    'browser.artzakank': 'Эхо армян Швейцарии',
    'browser.armenieinfotv': 'armenieinfo.tv',
    'browser.armenpress': 'Арменпресс',
    'apcats.armenia': 'Армения',
    'apcats.economy': 'Экономика',
    'apcats.world': 'Мир',
    'apcats.culture': 'Культура',
    'apcats.sports': 'Спорт',
    'apcats.fact-check': 'Проверка фактов',
    'apcats.projects': 'Спецпроекты',

    'radio.eyebrow': 'Ереван · 128 кбит/с',
    'radio.title': 'Прямой эфир',
    'radio.subtitle': 'Семнадцать армянских радиостанций в прямом эфире',
    'radio.onair': 'В эфире',
    'radio.tz': 'Ереван',
    'radio.play': 'Слушать в эфире',
    'radio.pause': 'Пауза',
    'radio.loading': 'Подключение к потоку…',
    'radio.error': 'Поток недоступен.',
    'radio.resume': 'Продолжить',
    'radio.retry': 'Повторить',
    'radio.offair': 'не в эфире',
    'radio.volume': 'Громкость',
    'radio.station': 'Станция',
    'radio.stations.all': 'Показать все {n} радиостанций',
    'radio.stations.less': 'Показать меньше',
    'radio.st.public': 'Первая программа',
    'radio.st.im': 'Im Radio',
    'radio.st.arevik': 'Радио Аревик',
    'radio.st.culture': 'Радио Культура',
    'radio.st.mariam': 'Радио Мариам',
    'radio.st.vov': 'Голос Вана',
    'radio.st.lav': 'Лав Радио',
    'radio.st.fama': 'Радио Фама',
    'radio.st.yerevannights': 'Yerevan Nights',
    'radio.st.gospel': 'Armenian Gospel Radio',
    'radio.st.yeraz': 'Radio Yeraz',
    'radio.st.jazz': 'Radio Jazz FM',
    'radio.st.vem': 'Радио Вем',
    'radio.st.yerevanfm': 'Радио Ереван',
    'radio.st.tsayn': 'Yeridasartoutian Tsayne',
    'radio.st.radioa': 'Radio A',
    'radio.st.aypfm': 'AYP FM',
    'radio.more': 'Все семнадцать армянских радиостанций в прямом эфире',

    // Page /radio — traductions hy/ru à relire par un locuteur natif (voir
    // task-5-report.md).
    'radio.page.h1': 'Армянское радио онлайн',
    'radio.page.intro':
      'Семнадцать армянских радиостанций в прямом эфире на одной странице: общественные сети Еревана, независимые вещатели и станции диаспоры. Никакой регистрации, ничего устанавливать не нужно — звук начинается по клику и следует дневному / ночному переключателю сайта. Потоки принадлежат самим станциям; Armenia News не хостит и не перекодирует ни один сигнал.',
    'radio.page.list': 'Семнадцать радиостанций',
    'radio.page.city': 'Город',
    'radio.city.yerevan': 'Ереван',
    'radio.city.beirut': 'Бейрут',
    'radio.city.glendale': 'Глендейл',
    'radio.city.bourglesvalence': 'Бур-ле-Валанс',
    'radio.city.alfortville': 'Альфорвиль',
    'radio.page.genre': 'Жанр',
    'radio.page.lang': 'Язык эфира',
    'radio.page.fm': 'FM',
    'radio.page.bitrate': 'Битрейт',
    'radio.page.home': 'Вернуться на главную',
    'radio.remote.title': 'Переключайте станции, не возвращаясь на сайт',
    'radio.remote.keys':
      'Когда радио играет, кнопки «назад» и «вперёд» на экране блокировки телефона переключают станции. Кнопки на руле тоже, если телефон подключён к машине по Bluetooth. Слушать радио можно и в наушниках.',
    'radio.remote.skip': 'А если станция пропадёт, плеер сам перейдёт на следующую.',
    'radio.remote.icon': 'Кнопки «назад» и «вперёд»',
    'radio.remote.prev': 'Предыдущая станция',
    'radio.remote.next': 'Следующая станция',
    'radio.genre.culture': 'Культура',
    'radio.genre.general': 'Общее',
    'radio.genre.jazz': 'Джаз',
    'radio.genre.kids': 'Детское',
    'radio.genre.music': 'Музыка',
    'radio.genre.news': 'Новости',
    'radio.genre.religious': 'Религиозное',
    'radio.genre.university': 'Университетское',
    'radio.genre.youth': 'Молодёжное',
    'radio.page.lang.hy': 'Армянский',
    'radio.page.lang.fr-hy': 'Французский и армянский',
  },
  // Espagnol latino-américain neutre (es-419) : « usted », jamais de voseo.
  // Comme en/ru, la marque suit le domaine (.org = Armenia News).
  es: {
    'site.title': 'Armenia News',

    'nav.news': 'Noticias',
    'nav.radio': 'En vivo',
    'nav.agenda': 'Eventos',
    'nav.games': 'Juegos',
    'nav.music': "Música",
    'games.play': 'Jugar',
    'games.rules': 'Las reglas',
    'nav.social': 'Redes',
    'footer.pages': 'Páginas del sitio',
    'footer.home': 'Inicio',
    'footer.rss': 'Canal RSS',
    'newsletter.title': 'La semana armenia, cada lunes',
    'newsletter.label': 'Su dirección de correo electrónico',
    'newsletter.submit': 'Suscribirse',
    'newsletter.note': 'Un correo por semana. Cancele la suscripción en un clic.',
    'newsletter.newtab': '(se abre en una pestaña nueva)',
    'viewpage.also': 'Vea también',
    'about.h1': 'Acerca de Armenia News',
    'about.intro':
      'Armenia News es un sitio independiente, con sede en Suiza y editado por {editor}, que reúne cada hora la vida armenia tal como la cuentan sus propios medios: los despachos de las redacciones, las radios en vivo, la agenda de la diáspora y sus redes sociales. Nada se reescribe: cada titular remite al editor que lo publicó.',
    'about.what.title': 'Lo que encontrará aquí',
    'about.what.body':
      'Una instantánea estática, reconstruida cada hora por un programa que vuelve a leer las fuentes y regenera las páginas. No hay cuentas ni base de datos; el único formulario, opcional, inscribe al boletín semanal.',
    'about.what.news': 'los últimos despachos de las redacciones armenias, sección por sección, en el idioma de la página;',
    'about.what.radio': '{n} emisoras en vivo, cada una con una ficha con fuentes (ciudad, género, idioma de transmisión);',
    'about.what.agenda': 'los eventos de la diáspora, país por país, recopilados de Armenopole;',
    'about.what.social': 'una selección de cuentas de Instagram elegidas a mano y el muro de Facebook de Don Narek.',
    'about.what.sites':
      'La misma instantánea se sirve con dos nombres, uno por dominio y por idioma principal:',
    'about.rules.title': 'Las reglas',
    'about.rules.links':
      'Nada se reescribe ni se resume: los titulares son los de las redacciones, y cada tarjeta lleva al artículo original, en el sitio de su editor.',
    'about.rules.hourly':
      'Todo está fechado. La franja superior indica la hora de la instantánea; cada despacho muestra su antigüedad.',
    'about.rules.noads':
      'Sin publicidad, sin cuenta. Sin cookie de seguimiento en el Espacio Económico Europeo ni en el Reino Unido; en el resto del mundo, Suiza incluida, Google Analytics deposita una: la política de privacidad, al pie de la página, explica exactamente qué se mide y cómo rechazarlo.',
    'about.rules.facts':
      'Ningún dato de una emisora se afirma sin fuente; un campo que no pudo verificarse se deja vacío en lugar de adivinarlo.',
    'about.sources.title': 'Las redacciones',
    'about.sources.body':
      'Los despachos provienen de los sitios de estas redacciones, leídos tal cual. Cada una aparece en el o los idiomas en que publica:',
    'about.sources.langs': 'Idiomas',
    'about.sources.other':
      'La agenda viene de Armenopole, las radios de sus propias transmisiones, y las imágenes de las redes sociales de las cuentas citadas.',
    'about.contact.title': 'Contacto',
    'about.contact.body': '¿Un error, una fuente que sugerir, una emisora que se quedó en silencio? Escriba a',

    'news.title': 'Noticias',
    ...rubricStrings('es'),
    'news.subtitle': "Las últimas publicaciones de cada sección de Le Courrier d'Erevan",
    'news.armradio': 'En vivo desde Armenia · Public Radio of Armenia',
    'news.readmore': 'Leer más',
    'news.prev': 'Anterior',
    'news.next': 'Siguiente',
    'news.source': 'Fuente',
    'news.empty': 'Aún no hay artículos.',
    'news.une': 'Portada',
    'video.title': 'La cultura en video',
    'actu.videoTitle': 'Las noticias en video',
    'video.stripPrev': 'Videos anteriores',
    'video.stripNext': 'Videos siguientes',
    'video.prev': 'Video anterior',
    'video.next': 'Video siguiente',
    'video.fullscreen': 'Pantalla completa',
    'video.fullscreenExit': 'Salir de pantalla completa',
    'video.counter': '{i} de {n}',
    'video.swipe': 'Desliza hacia arriba o abajo para cambiar de video',
    'news.updated': 'Actualizado hace {age}',
    'news.latest': 'Últimas noticias',
    'news.more': 'Mostrar más contenidos',
    'news.rubrics': 'Secciones',
    'news.empty.rubric': 'Aún no hay artículos en esta sección.',
    'news.backToUne': 'Volver a la portada',
    'news.originalLang': '',

    'agenda.title': 'Eventos',
    'agenda.subtitle': 'Eventos armenios en el mundo y en Suiza',
    'agenda.switzerland': 'Suiza',
    'agenda.world': 'Mundo',
    'agenda.country': 'País',
    'agenda.armenopole': 'Ver en armenopole',
    'lb.summary': 'Resumen',
    'lb.summaryNote': 'Resumen automático',
    'agenda.empty': 'No hay eventos anunciados.',
    'agenda.more': 'Toda la agenda armenia, país por país',

    // Page /eventos
    'agenda.page.h1': 'La agenda armenia, en el mundo',
    'agenda.page.intro':
      'La lista completa de los próximos eventos armenios: recopilada cada hora de armenopole.com, en decenas de países y en Suiza. Un evento desaparece por sí solo una vez pasado: esta página solo muestra lo que aún está por venir.',
    'agenda.page.count': 'próximos eventos, en el mundo y en Suiza',
    'agenda.page.home': 'Volver al inicio',

    'social.title': 'Redes sociales',
    'social.subtitle':
      'Dos hilos: una selección de Instagram sorteada cada hora, y el arte que comparte Don Narek',

    'fb.title': 'Arte armenio',
    'fb.by': 'por Don Narek',
    'fb.subtitle': 'Las 25 últimas publicaciones, en imágenes',
    'fb.view': 'Ver la publicación',

    'ig.title': 'Instagram',
    'ig.subtitle': 'Un mosaico de inspiración armenia, al azar',
    'ig.strand': 'Mosaico armenio',
    'ig.strand.people': 'Rostros armenios',
    'ig.strand.studio': 'Talleres armenios',
    'ig.strand.creators': 'Creadores armenios',
    'ig.strand.land': 'Tierras armenias',
    'ig.shuffle': 'Mezclar',
    'ig.visit': 'Ver el perfil',
    'ig.accounts.all': 'Las cuentas que seguimos ({n})',
    'ig.accounts.less': 'Ocultar las cuentas',
    'ig.view': 'Ver en Instagram',

    'social.enlarge': 'Ampliar la imagen',
    'fb.zoom': 'Ampliar',
    'ig.zoom': 'Ampliar',
    'lb.dialog': 'Imagen ampliada',
    'lb.close': 'Cerrar',
    'lb.zoom': 'Ampliar la imagen',
    'lb.zoomClose': 'Cerrar la ampliación',
    'lb.prev': 'Imagen anterior',
    'lb.next': 'Imagen siguiente',

    'footer.built': 'Instantánea estática · fuentes enlazadas a sus sitios de origen',
    'footer.rights': 'Todos los derechos reservados.',
    'footer.write': 'Escríbanos',
    'footer.sources': 'Fuentes',

    'privacy.title': 'Política de privacidad',
    'privacy.intro':
      'Este sitio es una instantánea estática: leerlo y jugar contra el robot no requieren cuenta ni base de datos. No conserva nada que lo identifique personalmente, salvo la dirección de correo electrónico que usted decida dar para el boletín semanal, conservada por Buttondown y no por el sitio. La única excepción es el modo con un amigo de los juegos, con un identificador anónimo y, si lo escribe, su nombre (vea «Juegos y modo con un amigo» abajo).',
    'privacy.analytics.title': 'Medición de audiencia',
    'privacy.analytics.body':
      'Usamos Google Analytics y Cloudflare Web Analytics para contar las visitas y saber qué secciones se leen. Fuera del Espacio Económico Europeo y del Reino Unido —en Suiza, por ejemplo—, Google Analytics deposita una cookie que permite reconocer a un visitante de una visita a otra. Desde el EEE y el Reino Unido esa cookie no se deposita: la medición es allí anónima y sin cookies, como exige el RGPD. Cloudflare Web Analytics no deposita ninguna cookie, esté donde esté.',
    'privacy.analytics.optout':
      'Para rechazar esa cookie, bloquéela en su navegador. El sitio funciona exactamente igual sin ella.',
    'privacy.storage.title': 'Guardado en su dispositivo',
    'privacy.storage.body':
      'Su elección de tema día / noche se guarda localmente en su navegador. Los juegos guardan allí también la partida en curso, el nivel, el color o la duración del match y el cubo de doblaje, el idioma del juego, el nombre opcional del modo con un amigo y, en el backgammon, los secretos de dados de una sala. Estos datos se quedan en su navegador y nunca se nos transmiten. Solo el modo con un amigo, descrito abajo, envía una parte.',
    'privacy.games.title': 'Juegos y modo con un amigo',
    'privacy.games.body':
      'Contra el robot, el ajedrez y el backgammon funcionan por completo en su navegador. El modo «con un amigo» usa Firebase, un servicio de Google, y solo después de un clic en ese modo. Un inicio de sesión anónimo, sin cuenta ni correo electrónico, crea entonces un identificador aleatorio guardado en su navegador. Este identificador también se escribe en la sala, junto con un indicador «en línea» o «desconectado»: así su amigo ve si usted está ahí. Las jugadas (en el backgammon, con los secretos de dados revelados después de cada tirada) y su nombre, si lo escribe, pasan por una base Firebase Realtime Database alojada en Europa (europe-west1), donde su amigo las lee. Cualquier persona que tenga el enlace de invitación (o el código de la sala) también puede seguir la partida en directo, aunque no juegue: comparta el enlace solo con quien usted quiera. Pasadas 24 horas, ya no se puede entrar en una sala. Después se borra automáticamente: una limpieza cada hora elimina las salas de más de 24 horas, es decir, normalmente unas 25 horas después de su creación; si esa limpieza se interrumpe, el borrado se hace en la pasada siguiente. La propia cuenta anónima de Firebase se elimina automáticamente a los 30 días.',
    'privacy.music.title': "Música",
    'privacy.music.body':
      "La página Música no aloja ninguna grabación: cada canción se reproduce con el reproductor oficial de la plataforma que la difunde (YouTube, Spotify, Apple Music, Deezer, SoundCloud, Bandcamp o Internet Archive). Estos reproductores solo se cargan después de su consentimiento, dado una vez y revocable en la página. En cuanto se carga un reproductor, la plataforma correspondiente recibe su dirección IP y aplica su propia política de privacidad, cookies incluidas. Las portadas se muestran desde los servidores de estas plataformas, que por tanto también ven su dirección IP. Sus favoritos, sus listas de reproducción, su servicio preferido y su consentimiento se guardan en su navegador y nunca se nos transmiten. Las breves biografías de los artistas proceden de Wikipedia (licencia CC BY-SA 4.0) y de Wikidata.",
    'privacy.newsletter.title': 'Boletín semanal',
    'privacy.newsletter.body':
      'Si se suscribe, su dirección de correo electrónico se confía a Buttondown, un servicio alojado en Estados Unidos: se trata, por lo tanto, en el extranjero, conforme a la política de privacidad de Buttondown, que puede medir la apertura de los boletines y los clics. Solo se usa para ese envío; cada boletín incluye un enlace para cancelar la suscripción, y una solicitud a la dirección indicada abajo la hace borrar.',
    'privacy.content.title': 'Contenido de terceros',
    'privacy.content.body':
      'Los artículos, eventos y publicaciones provienen de sitios de terceros, citados y enlazados. Seguir un enlace lo lleva al editor correspondiente, cuya política de privacidad se aplica entonces.',
    'privacy.rights.title': 'Sus derechos',
    'privacy.rights.body':
      'Puede solicitar el acceso a los datos que le conciernen, su rectificación o su supresión. Esto cubre la dirección de correo electrónico confiada para el boletín —borrada a solicitud o mediante el enlace de cancelación— y, en el modo con un amigo, las salas de juego (identificador anónimo, nombre opcional, jugadas), borradas automáticamente, normalmente unas 25 horas después de su creación (en la pasada siguiente si la limpieza horaria se interrumpe), o antes a solicitud en la dirección de abajo si indica el código de la sala. Por lo demás, en la práctica se trata de mediciones de audiencia agregadas.',
    'privacy.contact': 'Para cualquier pregunta:',

    'sections.actualite': 'Noticias',
    'sections.societe': 'Sociedad',
    'sections.economie': 'Economía',
    'sections.arts-et-culture': 'Arte y cultura',
    'sections.francophonie': 'Armenia francófona',
    'sections.opinions': 'Opinión',
    'sections.region': 'Región',
    'sections.diasporas': 'Diásporas',

    'armcats.politics': 'Política',
    'armcats.society': 'Sociedad',
    'armcats.economics': 'Economía',
    'armcats.analytics': 'Análisis',
    'armcats.world': 'Mundo',
    'armcats.culture': 'Cultura',
    'armcats.sport': 'Deportes',

    'namcats.actualites': 'Noticias',
    'namcats.sport': 'Deportes',
    'namcats.communaute': 'Comunidad',
    'namcats.culture': 'Cultura',
    'namcats.lifestyle': 'Estilo de vida',
    'namcats.magazine': 'Revistas',

    'azkcats.armenie-artsakh': 'Armenia y Artsaj',
    'azkcats.communaute': 'Comunidad',
    'azkcats.divers': 'Varios',

    'aitcats.armenie': 'Armenia',
    'aitcats.art-culture': 'Arte y cultura',
    'aitcats.artsakh': 'Artsaj',
    'aitcats.diaspora': 'Diáspora',
    'aitcats.france': 'Francia',
    'aitcats.geopolitique': 'Geopolítica',
    'aitcats.politique': 'Política',
    'aitcats.un-autre-regard': 'Otra mirada',
    'aitcats.non-classe': 'Actualidad',
    'browser.armradio': 'Radio Pública de Armenia',
    'browser.asbarez': 'Asbarez — diario armenio de Los Ángeles',
    'browser.armenianweekly': 'The Armenian Weekly — semanario armenio de Boston',
    'browser.oragark': 'Oragark — diario de la FRA',
    'browser.soyarmenio': 'Soy Armenio',
    'browser.diarioarmenia': 'Diario Armenia',
    'browser.norsevan': 'Nor Sevan',
    'browser.californiacourier': 'The California Courier — semanario armenio de Glendale',
    'browser.civilnet': 'CivilNet — medio independiente de Ereván',
    'browser.newsam': 'NEWS.am — el principal grupo de prensa privado de Ereván',
    'browser.courrier': 'Le Courrier d’Erevan',
    'browser.armenews': 'armenews.com',
    'browser.artzakank': 'Eco de los armenios de Suiza',
    'browser.armenieinfotv': 'armenieinfo.tv',
    'browser.armenpress': 'Armenpress',
    'apcats.armenia': 'Armenia',
    'apcats.economy': 'Economía',
    'apcats.world': 'Mundo',
    'apcats.culture': 'Cultura',
    'apcats.sports': 'Deportes',
    'apcats.fact-check': 'Verificación de datos',
    'apcats.projects': 'Proyectos exclusivos',

    'radio.eyebrow': 'Ereván · 128 kbps',
    'radio.title': 'En vivo',
    'radio.subtitle': 'Diecisiete radios armenias, en transmisión continua',
    'radio.onair': 'Al aire',
    'radio.tz': 'Ereván',
    'radio.play': 'Escuchar en vivo',
    'radio.pause': 'Pausar',
    'radio.loading': 'Conectando con la transmisión…',
    'radio.error': 'Transmisión no disponible.',
    'radio.resume': 'Reanudar',
    'radio.retry': 'Reintentar',
    'radio.offair': 'fuera del aire',
    'radio.volume': 'Volumen',
    'radio.station': 'Emisora',
    'radio.stations.all': 'Ver las {n} emisoras',
    'radio.stations.less': 'Ver menos',
    'radio.st.public': 'Primer canal',
    'radio.st.im': 'Im Radio',
    'radio.st.arevik': 'Radio Arevik',
    'radio.st.culture': 'Radio Culture',
    'radio.st.mariam': 'Radio Mariam',
    'radio.st.vov': 'Voice of Van',
    'radio.st.lav': 'Lav Radio',
    'radio.st.fama': 'Radio Fama',
    'radio.st.yerevannights': 'Yerevan Nights',
    'radio.st.gospel': 'Armenian Gospel Radio',
    'radio.st.yeraz': 'Radio Yeraz',
    'radio.st.jazz': 'Radio Jazz FM',
    'radio.st.vem': 'Radio Vem',
    'radio.st.yerevanfm': 'Radio Yerevan',
    'radio.st.tsayn': 'Yeridasartoutian Tsayne',
    'radio.st.radioa': 'Radio A',
    'radio.st.aypfm': 'AYP FM',
    'radio.more': 'Las diecisiete radios armenias en vivo',

    // Page /radio
    'radio.page.h1': 'Radios armenias en vivo',
    'radio.page.intro':
      'Diecisiete radios armenias en transmisión continua, reunidas en una sola página: las emisoras públicas de Ereván, las antenas independientes y las de la diáspora. Sin registro, nada que instalar: el sonido empieza al hacer clic y sigue el cambio día / noche del sitio. Las transmisiones son las de las propias emisoras; Armenia News no aloja ni recodifica ninguna señal.',
    'radio.page.list': 'Las diecisiete emisoras',
    'radio.page.city': 'Ciudad',
    'radio.city.yerevan': 'Ereván',
    'radio.city.beirut': 'Beirut',
    'radio.city.glendale': 'Glendale',
    'radio.city.bourglesvalence': 'Bourg-lès-Valence',
    'radio.city.alfortville': 'Alfortville',
    'radio.page.genre': 'Género',
    'radio.page.lang': 'Idioma de transmisión',
    'radio.page.fm': 'FM',
    'radio.page.bitrate': 'Tasa de bits',
    'radio.page.home': 'Volver al inicio',
    'radio.remote.title': 'Cambiar de emisora sin volver al sitio',
    'radio.remote.keys':
      'Una vez iniciada la radio, los botones «anterior» y «siguiente» de la pantalla de bloqueo de su teléfono pasan de una emisora a otra. Los del volante también, cuando el teléfono está conectado al auto por Bluetooth. La radio también se escucha con audífonos o auriculares.',
    'radio.remote.skip': 'Y si una emisora se corta, el reproductor pasa solo a la siguiente.',
    'radio.remote.icon': 'Botones anterior y siguiente',
    'radio.remote.prev': 'Emisora anterior',
    'radio.remote.next': 'Emisora siguiente',
    'radio.genre.culture': 'Cultura',
    'radio.genre.general': 'Generalista',
    'radio.genre.jazz': 'Jazz',
    'radio.genre.kids': 'Infantil',
    'radio.genre.music': 'Música',
    'radio.genre.news': 'Noticias',
    'radio.genre.religious': 'Religioso',
    'radio.genre.university': 'Universitario',
    'radio.genre.youth': 'Juvenil',
    'radio.page.lang.hy': 'Armenio',
    'radio.page.lang.fr-hy': 'Francés y armenio',
  },
}

// de-CH et it-CH : formats suisses (« 23.10.2026 », mois en toutes lettres
// identiques). Intl les rend correctement dans un navigateur, contrairement à
// hy-AM (voir hyDate.js) : pas de table écrite en dur.
const LOCALES = { fr: 'fr-FR', de: 'de-CH', it: 'it-CH', en: 'en-GB', hy: 'hy-AM', ru: 'ru-RU', es: 'es-419' }

const LanguageContext = createContext(null)

const readLang = () => langFromPath(SITE_ID, typeof location !== 'undefined' ? location.pathname : '/')

export function LanguageProvider({ children }) {
  // La langue vient de l'URL, jamais de localStorage.
  //
  // Chaque langue a désormais son adresse (voir sites.config.js), et c'est
  // l'URL qui fait autorité. Restaurer une langue depuis localStorage
  // ferait basculer au montage une page dont le HTML prérendu et l'attribut
  // <html lang> disent autre chose : flash de contenu, et un attribut lang qui
  // ment sur ce qui est affiché. Googlebot n'ayant pas de localStorage,
  // l'écart serait invisible en test et bien réel pour les lecteurs.
  //
  // Ce qu'on perd — « le site se souvient de ma langue » — est repris par
  // l'URL, qui se met en favori, revient dans l'historique et se partage.
  //
  // Lue au MONTAGE : la navigation sans rechargement (src/softnav.js) remonte
  // l'App après avoir poussé l'URL visée, elle lit donc la bonne langue. La
  // barre radio, elle, ne se remonte jamais : son fournisseur relit l'URL à
  // l'événement `softnav` (même valeur pour celui de l'App, qui n'en fait rien).
  const [lang, setLang] = useState(readLang)
  useEffect(() => {
    const onNav = () => setLang(readLang())
    addEventListener('softnav', onNav)
    return () => removeEventListener('softnav', onNav)
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const value = useMemo(() => {
    const t = (key) => STRINGS[lang][key] ?? STRINGS.fr[key] ?? key

    // Toutes les dates affichées passent par ces quatre formateurs, et c'est
    // le point : l'arménien n'a pas de données de date dans l'ICU de Chrome, et
    // `toLocaleDateString('hy-AM')` y rend la langue DU LECTEUR (voir le
    // dossier complet dans src/hyDate.js). Un appel direct à Intl depuis un
    // composant rouvrirait le trou pour cette seule date, en silence — c'est
    // ce qui était arrivé aux pastilles de l'agenda, restées en français sur
    // /hy/ alors que le reste de la page était traduit.
    //
    // `locale` reste exposé parce que la forme publique de useI18n() le
    // documente, mais NE L'UTILISEZ PAS pour formater une date : il vaut
    // 'hy-AM', une locale que le navigateur accepte sans savoir la rendre.
    const hy = lang === 'hy'

    const formatDate = (iso) => {
      if (!iso) return ''
      const d = new Date(iso)
      if (Number.isNaN(d.getTime())) return iso
      if (hy) return hyLongDate(d)
      return d.toLocaleDateString(LOCALES[lang], {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    }

    // Le jour du mois est le même chiffre dans les quatre langues — pas besoin
    // d'Intl pour ça.
    const formatDayNum = (d) => String(d.getDate())

    // Le français abrège avec un point (« juil. »), l'arménien sans. Le retrait
    // du point vit ici plutôt que dans le composant, pour que la règle soit
    // décidée au même endroit que le choix de la langue.
    const formatMonthAbbr = (d) =>
      hy
        ? hyMonthAbbr(d)
        : d.toLocaleDateString(LOCALES[lang], { month: 'short' }).replace('.', '')

    const formatWeekdayTime = (d) =>
      hy
        ? hyWeekdayTime(d)
        : d.toLocaleDateString(LOCALES[lang], {
            weekday: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })

    // Cinquième formateur, même règle que les quatre autres : l'âge d'un
    // article passe par ici et jamais par Intl depuis un composant. Le détail
    // est dans relativeTime.js — `Intl.RelativeTimeFormat('hy')` rendrait la
    // langue du lecteur, exactement comme `toLocaleDateString('hy-AM')`.
    const formatAge = (iso, now) => relativeAge(iso, now, lang)

    return {
      lang,
      t,
      formatDate,
      formatDayNum,
      formatMonthAbbr,
      formatWeekdayTime,
      formatAge,
      locale: LOCALES[lang],
    }
  }, [lang])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useI18n() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useI18n must be used within LanguageProvider')
  return ctx
}
