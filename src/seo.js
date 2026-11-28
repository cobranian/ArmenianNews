// Chaînes SEO par langue : ce qui part dans <title>, <meta description> et les
// cartes de partage. Séparé de i18n.jsx — qui importe React — parce que
// scripts/lib/site-meta.mjs doit les lire depuis Node pour générer les pages
// /hy/ et /ru/ hors du bundle. Même raison que src/worldPlace.js.
//
// La marque ne vit PAS ici : elle vient du site (SITES[id].brand), parce
// qu'elle suit le domaine et non la langue. Le titre final se compose
// `${brand} · ${tagline}`.

export const SEO = {
  fr: {
    tagline: 'Actualités arméniennes',
    // Les QUATRE piliers, radios comprises. Elles y manquaient, alors que la
    // page les met en avant et que /radio/ leur consacre ses propres
    // descriptions : l'extrait de recherche de l'accueil vendait donc trois
    // atouts sur quatre, en omettant le seul qu'on ne trouve nulle part
    // ailleurs. Le nombre est écrit en toutes lettres et gardé par
    // test/radio-count.test.mjs, comme les quatorze autres textes.
    description:
      'Actualités, dix-sept radios en direct, agenda et réseaux sociaux arméniens du monde et de Suisse, mis à jour chaque heure.',
    keywords:
      'actualités arméniennes, Arménie, Artsakh, diaspora arménienne, agenda arménien, communauté arménienne de Suisse',
  },
  // « Armenien Nachrichten » et « notizie Armenia » : les requêtes telles
  // qu'on les tape, d'où leur forme sans accord dans les mots-clés.
  de: {
    tagline: 'Armenische Nachrichten',
    description:
      'Armenische Nachrichten, siebzehn Radiosender live, Veranstaltungen und soziale Netzwerke, weltweit und aus der Schweiz, stündlich aktualisiert.',
    keywords:
      'Armenien Nachrichten, armenische Nachrichten, Armenien, Arzach, armenische Diaspora, armenische Veranstaltungen, armenische Gemeinde Schweiz',
  },
  it: {
    tagline: 'Notizie armene',
    description:
      'Notizie armene, diciassette radio in diretta, eventi e social network armeni dal mondo e dalla Svizzera, aggiornati ogni ora.',
    keywords:
      'notizie Armenia, notizie armene, Armenia, Artsakh, diaspora armena, eventi armeni, comunità armena in Svizzera',
  },
  en: {
    tagline: 'Armenian news, events and social media',
    description:
      'Armenian news, seventeen live radio stations, events and social media from Armenia and the diaspora, updated every hour.',
    keywords:
      'Armenian news, Armenia, Artsakh, Armenian diaspora, Armenian events, Armenian community',
  },
  hy: {
    // Raccourcie (le <title> faisait 65 caractères avec la marque, coupé
    // vers 60 dans les résultats) : la description porte déjà les quatre
    // piliers, le titre n'a besoin que des deux qu'on cherche.
    tagline: 'Հայկական լուրեր և միջոցառումներ',
    description:
      'Հայկական լուրեր, տասնյոթ ռադիոկայան ուղիղ եթերում, միջոցառումներ և սոցիալական ցանցեր Հայաստանից և սփյուռքից, թարմացվում է ամեն ժամ։',
    keywords:
      'հայկական լուրեր, Հայաստան, Արցախ, հայկական սփյուռք, միջոցառումներ, հայ համայնք',
  },
  ru: {
    tagline: 'Армянские новости, события и социальные сети',
    description:
      'Армянские новости, семнадцать радиостанций в прямом эфире, события и социальные сети из Армении и диаспоры, обновление каждый час.',
    keywords:
      'армянские новости, Армения, Арцах, армянская диаспора, армянские события, армянская община',
  },
  // Espagnol latino-américain neutre (es-419). « noticias de Armenia » et
  // « noticias armenias » : les requêtes telles qu'on les tape.
  es: {
    tagline: 'Noticias armenias, eventos y redes sociales',
    description:
      'Noticias armenias, diecisiete radios en vivo, eventos y redes sociales desde Armenia y la diáspora, actualizados cada hora.',
    keywords:
      'noticias de Armenia, noticias armenias, Armenia, Artsaj, diáspora armenia, eventos armenios, comunidad armenia',
  },
}

// Titre et description des PAGES DE VUE, par langue.
//
// Le titre y mène par le MOT-CLÉ et non par la marque — inverse de l'accueil.
// La raison est concrète : Google tronque un titre vers 60 caractères et
// « Arménie Info » n'est pas encore un nom que l'on cherche. Sur l'accueil, la
// marque EST le sujet ; sur /radio, le sujet est la radio.
//
// Le titre final se compose `${VIEW_SEO[view][lang].title} · ${brand}`.
export const VIEW_SEO = {
  radio: {
    fr: {
      title: 'Radios arméniennes en direct',
      description:
        'Dix-sept radios arméniennes en direct, d’Erevan et de la diaspora : actualité, musique, culture et jazz. Écoute gratuite, sans compte ni installation.',
    },
    de: {
      title: 'Armenische Radiosender live',
      description:
        'Siebzehn armenische Radiosender live aus Eriwan und der Diaspora: Nachrichten, Musik, Kultur und Jazz. Kostenlos hören, ohne Konto und ohne Installation.',
    },
    it: {
      title: 'Radio armene in diretta',
      description:
        'Diciassette radio armene in diretta da Erevan e dalla diaspora: notizie, musica, cultura e jazz. Ascolto gratuito, senza account né installazione.',
    },
    en: {
      title: 'Armenian radio online',
      description:
        'Seventeen Armenian radio stations streaming live from Yerevan and the diaspora: news, music, culture and jazz. Free to listen, no account, nothing to install.',
    },
    hy: {
      title: 'Հայկական ռադիոկայաններ ուղիղ եթերում',
      description:
        'Տասնյոթ հայկական ռադիոկայան ուղիղ եթերում՝ Երևանից և սփյուռքից․ լուրեր, երաժշտություն, մշակույթ և ջազ։ Անվճար, առանց հաշվի և տեղադրման։',
    },
    ru: {
      title: 'Армянское радио онлайн',
      description:
        'Семнадцать армянских радиостанций в прямом эфире из Еревана и диаспоры: новости, музыка, культура и джаз. Бесплатно, без регистрации и установки.',
    },
    es: {
      title: 'Radios armenias en vivo',
      description:
        'Diecisiete radios armenias en vivo desde Ereván y la diáspora: noticias, música, cultura y jazz. Escucha gratuita, sin cuenta ni instalación.',
    },
  },
  // AUCUN NOMBRE DE PAYS dans ces quatre descriptions, et c'est délibéré.
  // Elles annonçaient « 26 pays » — le compte de WORLD_COUNTRIES
  // (scripts/sources/armenopole.mjs), c'est-à-dire la nav de la SOURCE, hors
  // Suisse. Or la page ne rend pas ces 26 pays : elle rend une section par pays
  // ayant au moins un événement À VENIR, Suisse comprise — 27 au moment où
  // c'est écrit, et un nombre qui change à chaque snapshot horaire, sans que
  // personne ne touche au dépôt.
  //
  // Un chiffre pareil ne peut donc pas être gardé par un test, contrairement
  // aux « dix-sept » radios ci-dessus : le compte des stations vit dans le dépôt
  // (test/radio-count.test.mjs le confronte au tableau STATIONS), celui des
  // pays vit dans la donnée du jour. Le seul correctif qui tienne est de
  // retirer le chiffre — ce qui supprime la classe de bug au lieu de la
  // surveiller. Ne le réintroduisez pas.
  agenda: {
    fr: {
      // 70 caractères avec la marque dans l'ancienne forme (« … : événements
      // en Suisse et dans le monde ») : Google coupe vers 60, la marque
      // sautait. 48 désormais. Le mot-clé reste en tête.
      title: 'Agenda arménien : Suisse et monde',
      description:
        'Concerts, conférences et rassemblements de la diaspora arménienne, en Suisse et dans le monde : agenda recensé depuis Armenopole et mis à jour chaque heure.',
    },
    de: {
      title: 'Armenische Agenda: Schweiz und Welt',
      description:
        'Konzerte, Vorträge und Treffen der armenischen Diaspora in der Schweiz und weltweit: ein Veranstaltungskalender aus Armenopole, stündlich aktualisiert.',
    },
    it: {
      title: 'Eventi armeni: Svizzera e mondo',
      description:
        'Concerti, conferenze e incontri della diaspora armena in Svizzera e nel mondo: un calendario di eventi tratto da Armenopole e aggiornato ogni ora.',
    },
    en: {
      title: 'Armenian events worldwide',
      description:
        'Armenian diaspora concerts, talks and gatherings around the world: an events calendar sourced from Armenopole, updated every hour.',
    },
    hy: {
      title: 'Հայկական միջոցառումներ ամբողջ աշխարհում',
      description:
        'Հայ սփյուռքի համերգներ, դասախոսություններ և հավաքներ ամբողջ աշխարհում՝ հավաքագրված Armenopole կայքից և թարմացվող ամեն ժամ։',
    },
    ru: {
      title: 'Армянские события по всему миру',
      description:
        'Концерты, лекции и встречи армянской диаспоры по всему миру: календарь событий с Armenopole, обновляемый каждый час.',
    },
    es: {
      title: 'Eventos armenios en el mundo',
      description:
        'Conciertos, charlas y encuentros de la diáspora armenia en todo el mundo: un calendario de eventos recopilado de Armenopole y actualizado cada hora.',
    },
  },
}

// La page « À propos » : qui édite, d'où, avec quelles sources et quelles
// règles. Le titre mène par « À propos » + la marque — ici la marque EST le
// sujet, comme sur l'accueil.
VIEW_SEO.about = {
  fr: {
    title: 'À propos',
    description:
      // AUCUN NOMBRE ici (ni rédactions, ni radios) : les comptes gardés par
      // test/radio-count et test/source-count sont ceux des textes listés là ;
      // un chiffre de plus, ici, vieillirait en silence.
      'Qui édite Arménie Info, d’où, avec quelles sources et quelles règles : rédactions, radios en direct et agenda arméniens, chaque heure, sans publicité ni compte.',
  },
  de: {
    title: 'Über uns',
    description:
      'Wer Arménie Info herausgibt, von wo, mit welchen Quellen und Regeln: armenische Redaktionen, Live-Radio und Agenda, stündlich, ohne Werbung und ohne Konto.',
  },
  it: {
    title: 'Chi siamo',
    description:
      'Chi cura Arménie Info, da dove, con quali fonti e regole: redazioni armene, radio in diretta ed eventi della diaspora, ogni ora, senza pubblicità né account.',
  },
  en: {
    title: 'About',
    description:
      'Who runs Armenia News, from where, with which sources and rules: Armenian newsrooms, live radio and diaspora events, gathered every hour, no ads, no account.',
  },
  hy: {
    title: 'Կայքի մասին',
    description:
      'Ով է վարում Armenia News-ը և ինչ կանոններով․ հայկական խմբագրություններ, ուղիղ ռադիո և սփյուռքի միջոցառումներ՝ ամեն ժամ, առանց գովազդի և հաշվի։',
  },
  ru: {
    title: 'О сайте',
    description:
      'Кто ведёт Armenia News и по каким правилам: армянские редакции, радио в прямом эфире и события диаспоры — каждый час, без рекламы и регистрации.',
  },
  es: {
    title: 'Acerca de',
    description:
      'Quién edita Armenia News, desde dónde, con qué fuentes y reglas: redacciones armenias, radio en vivo y eventos de la diáspora, cada hora, sin anuncios.',
  },
}

// La page « Jeux » : échecs et backgammon en ligne. Titres en langage simple,
// sans nombre écrit en toutes lettres. Chaque description cite le jeu à deux
// (mode ami) : test/games-view.test.mjs le vérifie.
VIEW_SEO.games = {
  fr: {
    title: 'Échecs et backgammon en ligne',
    description:
      'Jouez aux échecs et au backgammon en ligne, contre l’ordinateur ou à deux avec un ami, dans votre navigateur : gratuit, sans publicité ni compte.',
  },
  de: {
    title: 'Schach und Backgammon online',
    description:
      'Spielen Sie Schach und Backgammon online, gegen den Computer oder zu zweit mit einem Freund, direkt im Browser: kostenlos, ohne Werbung und ohne Konto.',
  },
  it: {
    title: 'Scacchi e backgammon online',
    description:
      'Gioca a scacchi e a backgammon online, contro il computer o in due con un amico, direttamente nel browser: gratis, senza pubblicità e senza account.',
  },
  en: {
    title: 'Chess and backgammon online',
    description:
      'Play chess and backgammon online, against the computer or with a friend, right in your browser: free, with no ads and no account.',
  },
  hy: {
    title: 'Շախմատ և նարդի առցանց',
    description:
      'Խաղացեք շախմատ և նարդի առցանց՝ համակարգչի դեմ կամ ընկերոջ հետ, անմիջապես զննարկչում․ անվճար, առանց գովազդի և հաշվի։',
  },
  ru: {
    title: 'Шахматы и нарды онлайн',
    description:
      'Играйте в шахматы и нарды онлайн, против компьютера или с другом, прямо в браузере: бесплатно, без рекламы и регистрации.',
  },
  es: {
    title: 'Ajedrez y backgammon en línea',
    description:
      'Juega al ajedrez y al backgammon en línea, contra el ordenador o con un amigo, directamente en tu navegador: gratis, sin anuncios ni cuenta.',
  },
}

// La vue « Actualités » : le fil complet, « À la une » en tête. Aucun nombre
// (ni rédactions, ni rubriques) : les comptes vieilliraient en silence.
VIEW_SEO.news = {
  fr: {
    title: 'Actualités arméniennes',
    description:
      'L’actualité arménienne, mise à jour chaque heure : politique, économie, société, diaspora, culture et sport, des rédactions d’Arménie et de la diaspora.',
  },
  de: {
    title: 'Armenische Nachrichten',
    description:
      'Armenische Nachrichten, stündlich aktualisiert: Politik, Wirtschaft, Gesellschaft, Diaspora, Kultur und Sport, aus Redaktionen in Armenien und der Diaspora.',
  },
  it: {
    title: 'Notizie armene',
    description:
      'Le notizie armene aggiornate ogni ora: politica, economia, società, diaspora, cultura e sport, dalle redazioni dell’Armenia e della diaspora.',
  },
  en: {
    title: 'Armenian news',
    description:
      'Armenian news updated every hour: politics, economy, society, diaspora, culture and sport, from newsrooms in Armenia and across the diaspora.',
  },
  hy: {
    title: 'Հայկական լուրեր',
    description:
      'Հայկական լուրեր՝ թարմացվող ամեն ժամ․ քաղաքականություն, տնտեսություն, հասարակություն, սփյուռք, մշակույթ և սպորտ՝ Հայաստանի և սփյուռքի խմբագրություններից։',
  },
  ru: {
    title: 'Армянские новости',
    description:
      'Армянские новости каждый час: политика, экономика, общество, диаспора, культура и спорт — из редакций Армении и диаспоры.',
  },
  es: {
    title: 'Noticias armenias',
    description:
      'Noticias armenias actualizadas cada hora: política, economía, sociedad, diáspora, cultura y deporte, de las redacciones de Armenia y de la diáspora.',
  },
}

// Les neuf sous-pages de rubrique de la vue « Actualités » (/actualites/politique/…).
// Écrites À LA MAIN et non composées depuis RUBRIC_LABELS : neuf descriptions
// tirées d'un même gabarit ne différeraient que d'un mot, des quasi-doublons
// pour Google. Titres ≤ 45 caractères (60 avec la marque), descriptions ≤ 160,
// sans nombre — test/news-view.test.mjs.
export const NEWS_RUBRIC_SEO = {
  fr: {
    armenie: {
      title: 'Actualité de l’Arménie',
      description:
        'L’actualité de l’Arménie heure par heure : Erevan, les régions, le gouvernement et la vie du pays, depuis les rédactions arméniennes et francophones.',
    },
    politique: {
      title: 'Politique arménienne',
      description:
        'La politique arménienne au jour le jour : gouvernement, parlement, élections, opposition et relations avec les voisins, mise à jour chaque heure.',
    },
    economie: {
      title: 'Économie arménienne',
      description:
        'L’économie de l’Arménie : entreprises, énergie, commerce, emploi, investissements et budget, d’après les rédactions arméniennes, chaque heure.',
    },
    monde: {
      title: 'L’Arménie et le monde',
      description:
        'L’Arménie face au monde : diplomatie, Caucase du Sud, Russie, Europe, Iran et Turquie, les dépêches internationales mises à jour chaque heure.',
    },
    societe: {
      title: 'Société arménienne',
      description:
        'La société arménienne : éducation, santé, justice, environnement et vie quotidienne en Arménie, depuis les rédactions du pays, chaque heure.',
    },
    diaspora: {
      title: 'Diaspora arménienne',
      description:
        'Les nouvelles de la diaspora arménienne en France, en Suisse et dans le monde : communautés, mémoire, commémorations et initiatives.',
    },
    culture: {
      title: 'Culture arménienne',
      description:
        'La culture arménienne dans l’actualité : musique, cinéma, littérature, patrimoine, expositions et festivals, en Arménie et dans la diaspora.',
    },
    sports: {
      title: 'Sport arménien',
      description:
        'Le sport arménien : football, échecs, lutte, haltérophilie et athlètes arméniens en compétition, résultats et nouvelles mis à jour chaque heure.',
    },
    opinion: {
      title: 'Opinions et analyses arméniennes',
      description:
        'Tribunes, éditoriaux et analyses sur l’Arménie et sa diaspora, publiés par les rédactions arméniennes et rassemblés chaque heure.',
    },
  },
  de: {
    armenie: {
      title: 'Nachrichten aus Armenien',
      description:
        'Aktuelles aus Armenien Stunde für Stunde: Jerewan, die Regionen, die Regierung und das Leben im Land, aus armenischen Redaktionen.',
    },
    politique: {
      title: 'Armenische Politik',
      description:
        'Armenische Politik im Überblick: Regierung, Parlament, Wahlen, Opposition und Beziehungen zu den Nachbarn, stündlich aktualisiert.',
    },
    economie: {
      title: 'Armenische Wirtschaft',
      description:
        'Die Wirtschaft Armeniens: Unternehmen, Energie, Handel, Arbeit, Investitionen und Haushalt, aus armenischen Redaktionen, stündlich.',
    },
    monde: {
      title: 'Armenien und die Welt',
      description:
        'Armenien in der Welt: Diplomatie, Südkaukasus, Russland, Europa, Iran und Türkei – internationale Meldungen, stündlich aktualisiert.',
    },
    societe: {
      title: 'Gesellschaft in Armenien',
      description:
        'Die armenische Gesellschaft: Bildung, Gesundheit, Justiz, Umwelt und Alltag in Armenien, aus den Redaktionen des Landes, stündlich.',
    },
    diaspora: {
      title: 'Armenische Diaspora',
      description:
        'Nachrichten aus der armenischen Diaspora in der Schweiz, in Europa und weltweit: Gemeinden, Erinnerung, Gedenkfeiern und Initiativen.',
    },
    culture: {
      title: 'Armenische Kultur',
      description:
        'Armenische Kultur aktuell: Musik, Film, Literatur, Kulturerbe, Ausstellungen und Festivals, in Armenien und in der Diaspora.',
    },
    sports: {
      title: 'Armenischer Sport',
      description:
        'Armenischer Sport: Fussball, Schach, Ringen, Gewichtheben und armenische Athleten im Wettkampf – Ergebnisse und Meldungen, stündlich.',
    },
    opinion: {
      title: 'Armenische Meinungen und Analysen',
      description:
        'Kommentare, Leitartikel und Analysen zu Armenien und seiner Diaspora, von armenischen Redaktionen veröffentlicht und stündlich gesammelt.',
    },
  },
  it: {
    armenie: {
      title: 'Notizie dall’Armenia',
      description:
        'Le notizie dall’Armenia ora per ora: Erevan, le regioni, il governo e la vita del paese, dalle redazioni armene.',
    },
    politique: {
      title: 'Politica armena',
      description:
        'La politica armena giorno per giorno: governo, parlamento, elezioni, opposizione e rapporti con i vicini, aggiornata ogni ora.',
    },
    economie: {
      title: 'Economia armena',
      description:
        'L’economia dell’Armenia: imprese, energia, commercio, lavoro, investimenti e bilancio, dalle redazioni armene, ogni ora.',
    },
    monde: {
      title: 'L’Armenia e il mondo',
      description:
        'L’Armenia nel mondo: diplomazia, Caucaso meridionale, Russia, Europa, Iran e Turchia, le notizie internazionali aggiornate ogni ora.',
    },
    societe: {
      title: 'Società armena',
      description:
        'La società armena: istruzione, sanità, giustizia, ambiente e vita quotidiana in Armenia, dalle redazioni del paese, ogni ora.',
    },
    diaspora: {
      title: 'Diaspora armena',
      description:
        'Le notizie della diaspora armena in Svizzera, in Europa e nel mondo: comunità, memoria, commemorazioni e iniziative.',
    },
    culture: {
      title: 'Cultura armena',
      description:
        'La cultura armena in primo piano: musica, cinema, letteratura, patrimonio, mostre e festival, in Armenia e nella diaspora.',
    },
    sports: {
      title: 'Sport armeno',
      description:
        'Lo sport armeno: calcio, scacchi, lotta, sollevamento pesi e atleti armeni in gara, risultati e notizie aggiornati ogni ora.',
    },
    opinion: {
      title: 'Opinioni e analisi armene',
      description:
        'Commenti, editoriali e analisi sull’Armenia e la sua diaspora, pubblicati dalle redazioni armene e raccolti ogni ora.',
    },
  },
  en: {
    armenie: {
      title: 'News from Armenia',
      description:
        'News from Armenia hour by hour: Yerevan, the regions, the government and life across the country, from Armenian newsrooms.',
    },
    politique: {
      title: 'Armenian politics',
      description:
        'Armenian politics day by day: government, parliament, elections, the opposition and relations with neighbours, updated every hour.',
    },
    economie: {
      title: 'Armenian economy',
      description:
        'The Armenian economy: business, energy, trade, jobs, investment and the budget, from Armenian newsrooms, updated every hour.',
    },
    monde: {
      title: 'Armenia and the world',
      description:
        'Armenia in the world: diplomacy, the South Caucasus, Russia, Europe, Iran and Turkey, international news updated every hour.',
    },
    societe: {
      title: 'Armenian society',
      description:
        'Armenian society: education, health, justice, the environment and everyday life in Armenia, from the country’s newsrooms, every hour.',
    },
    diaspora: {
      title: 'Armenian diaspora news',
      description:
        'News from the Armenian diaspora in the United States, Europe and worldwide: communities, memory, commemorations and initiatives.',
    },
    culture: {
      title: 'Armenian culture',
      description:
        'Armenian culture in the news: music, film, literature, heritage, exhibitions and festivals, in Armenia and across the diaspora.',
    },
    sports: {
      title: 'Armenian sports',
      description:
        'Armenian sports: football, chess, wrestling, weightlifting and Armenian athletes in competition, with results and news every hour.',
    },
    opinion: {
      title: 'Armenian opinion and analysis',
      description:
        'Op-eds, editorials and analysis on Armenia and its diaspora, published by Armenian newsrooms and gathered every hour.',
    },
  },
  hy: {
    armenie: {
      title: 'Լուրեր Հայաստանից',
      description:
        'Հայաստանի լուրերը ժամ առ ժամ՝ Երևան, մարզեր, կառավարություն և երկրի կյանքը՝ հայկական խմբագրություններից։',
    },
    politique: {
      title: 'Հայաստանի քաղաքականություն',
      description:
        'Հայաստանի քաղաքական կյանքը՝ կառավարություն, խորհրդարան, ընտրություններ, ընդդիմություն և հարաբերություններ հարևանների հետ, ամեն ժամ։',
    },
    economie: {
      title: 'Հայաստանի տնտեսություն',
      description:
        'Հայաստանի տնտեսությունը՝ ձեռնարկություններ, էներգետիկա, առևտուր, աշխատանք, ներդրումներ և բյուջե՝ հայկական խմբագրություններից, ամեն ժամ։',
    },
    monde: {
      title: 'Հայաստանը և աշխարհը',
      description:
        'Հայաստանն աշխարհում՝ դիվանագիտություն, Հարավային Կովկաս, Ռուսաստան, Եվրոպա, Իրան և Թուրքիա․ միջազգային լուրեր՝ ամեն ժամ։',
    },
    societe: {
      title: 'Հայաստանի հասարակություն',
      description:
        'Հայ հասարակությունը՝ կրթություն, առողջապահություն, արդարադատություն, շրջակա միջավայր և առօրյա կյանք Հայաստանում, ամեն ժամ։',
    },
    diaspora: {
      title: 'Հայկական սփյուռք',
      description:
        'Լուրեր հայկական սփյուռքից՝ համայնքներ, հիշողություն, ոգեկոչումներ և նախաձեռնություններ ամբողջ աշխարհում։',
    },
    culture: {
      title: 'Հայկական մշակույթ',
      description:
        'Հայկական մշակույթի լուրեր՝ երաժշտություն, կինո, գրականություն, ժառանգություն, ցուցահանդեսներ և փառատոններ Հայաստանում և սփյուռքում։',
    },
    sports: {
      title: 'Հայկական սպորտ',
      description:
        'Հայկական սպորտ՝ ֆուտբոլ, շախմատ, ըմբշամարտ, ծանրամարտ և հայ մարզիկները մրցումներում՝ արդյունքներ և լուրեր ամեն ժամ։',
    },
    opinion: {
      title: 'Կարծիքներ և վերլուծություններ',
      description:
        'Հոդվածներ, խմբագրականներ և վերլուծություններ Հայաստանի և սփյուռքի մասին՝ հայկական խմբագրություններից, հավաքված ամեն ժամ։',
    },
  },
  ru: {
    armenie: {
      title: 'Новости Армении',
      description:
        'Новости Армении час за часом: Ереван, регионы, правительство и жизнь страны — из армянских редакций.',
    },
    politique: {
      title: 'Политика Армении',
      description:
        'Политическая жизнь Армении: правительство, парламент, выборы, оппозиция и отношения с соседями, обновляется каждый час.',
    },
    economie: {
      title: 'Экономика Армении',
      description:
        'Экономика Армении: компании, энергетика, торговля, занятость, инвестиции и бюджет — из армянских редакций, каждый час.',
    },
    monde: {
      title: 'Армения и мир',
      description:
        'Армения в мире: дипломатия, Южный Кавказ, Россия, Европа, Иран и Турция — международные новости, обновляемые каждый час.',
    },
    societe: {
      title: 'Общество Армении',
      description:
        'Армянское общество: образование, здравоохранение, правосудие, экология и повседневная жизнь в Армении, каждый час.',
    },
    diaspora: {
      title: 'Армянская диаспора',
      description:
        'Новости армянской диаспоры в России и по всему миру: общины, память, памятные даты и инициативы.',
    },
    culture: {
      title: 'Армянская культура',
      description:
        'Новости армянской культуры: музыка, кино, литература, наследие, выставки и фестивали в Армении и в диаспоре.',
    },
    sports: {
      title: 'Армянский спорт',
      description:
        'Армянский спорт: футбол, шахматы, борьба, тяжёлая атлетика и армянские спортсмены на соревнованиях — результаты и новости каждый час.',
    },
    opinion: {
      title: 'Мнения и аналитика',
      description:
        'Колонки, редакционные статьи и аналитика об Армении и её диаспоре — из армянских редакций, собранные каждый час.',
    },
  },
  es: {
    armenie: {
      title: 'Noticias de Armenia',
      description:
        'Las noticias de Armenia hora a hora: Ereván, las regiones, el gobierno y la vida del país, desde las redacciones armenias.',
    },
    politique: {
      title: 'Política armenia',
      description:
        'La política armenia día a día: gobierno, parlamento, elecciones, oposición y relaciones con los vecinos, actualizada cada hora.',
    },
    economie: {
      title: 'Economía armenia',
      description:
        'La economía de Armenia: empresas, energía, comercio, empleo, inversiones y presupuesto, desde las redacciones armenias, cada hora.',
    },
    monde: {
      title: 'Armenia y el mundo',
      description:
        'Armenia en el mundo: diplomacia, Cáucaso Sur, Rusia, Europa, Irán y Turquía, las noticias internacionales actualizadas cada hora.',
    },
    societe: {
      title: 'Sociedad armenia',
      description:
        'La sociedad armenia: educación, salud, justicia, medio ambiente y vida cotidiana en Armenia, desde las redacciones del país, cada hora.',
    },
    diaspora: {
      title: 'Diáspora armenia',
      description:
        'Noticias de la diáspora armenia en Argentina, América Latina y el mundo: comunidades, memoria, conmemoraciones e iniciativas.',
    },
    culture: {
      title: 'Cultura armenia',
      description:
        'La cultura armenia en la actualidad: música, cine, literatura, patrimonio, exposiciones y festivales, en Armenia y en la diáspora.',
    },
    sports: {
      title: 'Deporte armenio',
      description:
        'El deporte armenio: fútbol, ajedrez, lucha, halterofilia y atletas armenios en competición, con resultados y noticias cada hora.',
    },
    opinion: {
      title: 'Opinión y análisis armenios',
      description:
        'Columnas, editoriales y análisis sobre Armenia y su diáspora, publicados por las redacciones armenias y reunidos cada hora.',
    },
  },
}

// Codes de locale Open Graph, un par langue.
export const OG_LOCALE = {
  fr: 'fr_FR',
  // de et it visent tous les lecteurs germanophones et italophones, pas la
  // seule Suisse (voir la spec du 23 octobre 2026) : de_DE et it_IT.
  de: 'de_DE',
  it: 'it_IT',
  en: 'en_US',
  hy: 'hy_AM',
  ru: 'ru_RU',
  // Espagnol latino-américain neutre : es_419 (Facebook comprend es_LA / es_ES ;
  // es_419 est le code BCP 47 de la région, voir la spec du 31 octobre 2026).
  es: 'es_419',
}
