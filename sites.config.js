// Source de vérité des deux vitrines. Tout en dérive : métadonnées HTML,
// hreflang, sitemaps, cibles Firebase, sélecteur de langue.
//
// Ce module est importé par le navigateur (src/) ET par Node (scripts/,
// vite.config.js). Il ne doit donc utiliser aucune API propre à l'un ou à
// l'autre — et surtout jamais importer src/i18n.jsx, qui l'importe déjà :
// le cycle casserait le bundle.
//
// src/worldPlace.js, lui, est un module plat sans import : aucun cycle.
import { COUNTRIES } from './src/worldPlace.js'

export const SITES = {
  ch: {
    id: 'ch',
    host: 'https://armenieinfo.ch',
    // Les deux vitrines vivent dans des PROJETS Firebase distincts, d'où le
    // couple site + projet. Le nom de site suffirait à `firebase deploy`
    // (il est unique mondialement), mais le projet est nécessaire au `--project`
    // et au choix du compte de service : chaque projet a le sien, et celui de
    // l'un n'a aucun droit sur l'autre. Voir la boucle de déploiement dans
    // .github/workflows/hourly.yml.
    firebaseSite: 'armenie-info',
    firebaseProject: 'armenie-info',
    brand: 'Arménie Info',
    // Les comptes de CETTE vitrine (pied de page + `sameAs` du JSON-LD). Chaque
    // site renvoie aux siens : un lien du .ch vers les comptes anglais ferait
    // suivre au lecteur une marque qu'il ne lit pas. Facebook : l'adresse de
    // profil vers laquelle redirige l'id de Page de l'API (1301521739721369).
    // Instagram ch/it/hy/ru RECRÉÉS le 15 nov. 2026, avec un POINT : les
    // anciens (@armenieinfo_ch, _it, @armenianews_hy, _ru, tiret bas) ont été
    // piratés le 14 nov. et ne sont plus à nous. Ne les remettez jamais.
    social: {
      facebook: 'https://www.facebook.com/61595719987355',
      instagram: 'https://www.instagram.com/armenieinfo_ch_fr/',
      bluesky: 'https://bsky.app/profile/armenieinfo.ch',
      telegram: 'https://t.me/armenieinfo_ch',
      whatsapp: 'https://whatsapp.com/channel/0029Vb90wT859PwWxvIZvr2z',
      linkedin: 'https://www.linkedin.com/company/armenieinfo/',
      // `@armenieinfo` était pris.
      youtube: 'https://www.youtube.com/@armenieinfo-ch',
    },
    // Les comptes propres à une langue (ouverts le 31 oct. 2026) : au pied de
    // page de CETTE langue, ils remplacent ceux de la vitrine plateforme par
    // plateforme (socialFor). Une plateforme absente garde le compte de la
    // vitrine. LinkedIn : une PAGE VITRINE (/showcase/) par langue sous la Page
    // principale (15 nov. 2026 : de, it, es ; 22 nov. : hy, ru) — jamais un
    // compte, LinkedIn n'en permet qu'un par personne (et limite à 3 pages
    // neuves par semaine).
    // YouTube n'a de chaîne par langue que là où des Shorts y sont publiés.
    socialByLang: {
      de: {
        facebook: 'https://www.facebook.com/61596218245485',
        instagram: 'https://www.instagram.com/armenieinfo_de/',
        telegram: 'https://t.me/armenieinfo_de',
        whatsapp: 'https://whatsapp.com/channel/0029Vb9vZgXC6ZvmgkLTjd1B',
        bluesky: 'https://bsky.app/profile/de.armenieinfo.ch',
        youtube: 'https://www.youtube.com/@armenieinfo-de',
        linkedin: 'https://www.linkedin.com/showcase/armenieinfo-de/',
      },
      it: {
        facebook: 'https://www.facebook.com/61595804863665',
        instagram: 'https://www.instagram.com/armenieinfo.it/',
        telegram: 'https://t.me/armenieinfo_it',
        whatsapp: 'https://whatsapp.com/channel/0029Vb9L8jsF6smuUOyG0N2n',
        bluesky: 'https://bsky.app/profile/it.armenieinfo.ch',
        youtube: 'https://www.youtube.com/@armenieinfo-it',
        linkedin: 'https://www.linkedin.com/showcase/armenieinfo-it/',
      },
    },
    // Autres noms sous lesquels un lecteur pourrait chercher ce site. Sur un
    // domaine tout neuf, des signaux de nom contradictoires (masthead vs.
    // JSON-LD) laissent Google deviner lequel retenir ; alternateName est le
    // pont qui rattache l'ancien nom au nouveau plutôt que de les faire
    // concurrencer. Consommé par scripts/lib/site-meta.mjs (WebSite +
    // Organization).
    alternateName: ['Armenia Info', 'Արմենիա Ինֆո'],
    email: 'contact@armenieinfo.ch',
    // Qui édite — le nom sous lequel le site se signe (page « À propos »,
    // `founder` de l'Organization). Une seule source, les deux vitrines.
    editor: 'Nano of Sassoun',
    // Carte de partage (og:image), propre à la vitrine : elle porte la marque
    // ET la langue du domaine, donc elle ne peut pas être partagée. Chemin
    // depuis la racine du domaine ; le fichier vit dans public/.
    //
    // Les deux noms sont désormais SYMÉTRIQUES — `-ch` et `-org`. Le .ch a
    // longtemps gardé `og-image.jpg` tout court, parce qu'une URL déjà en
    // cache chez Facebook et WhatsApp n'a rien à gagner à changer de nom. Le
    // calcul s'est inversé le 1er août 2026 : la carte a été redessinée
    // (l'Ararat se regarde depuis l'Arménie, cf. CLAUDE.md) et il fallait au
    // contraire que les scrapers cessent de resservir l'ancienne. Un nom neuf
    // est le seul levier ; il n'existe aucun outil public pour purger ces
    // caches. C'est exactement le raisonnement qu'avait suivi le .org.
    //
    // `public/og-image.jpg` SUBSISTE et ne doit pas être supprimé : plus
    // aucune page ne le référence, mais des aperçus en circulation le
    // pointent encore, et un scraper qui le redemande doit trouver une image,
    // pas un 404. Le fichier porte le MÊME dessin que `og-image-ch.jpg`
    // au jour de la bascule ; il n'est plus régénéré (og-image.mjs écrit sur
    // `ogImage`), et c'est sans conséquence : son seul rôle est de répondre.
    ogImage: '/og-image-ch.jpg',
    // Pages autonomes de cette vitrine : un HTML complet hors du bundle React,
    // copié de `pages/<nom>.<siteId>.html` vers `dist/<siteId>/<nom>.html`.
    // La liste est PAR SITE et non globale — le .org n'a pas d'équivalent de
    // `lien-fr`, et une liste unique l'y ferait chercher un fichier absent.
    //
    // `lien` affiche armenieinfo.ch, le domaine qui la sert : son URL et son
    // contenu concordent. `lien-fr` est la même carte tournée vers le public
    // français, qui affiche armenieinfo.fr — d'où son `noindex`, c'est une
    // variante de ciblage, pas une seconde page à indexer.
    standalone: ['lien', 'lien-fr'],
    gscToken: 'dMoDQHq0L5w16RdNPGKom7TJZe6LNjEc7Qq4PtVjO7k',
    // Cloudflare Web Analytics — un jeton PAR VITRINE, émis dans le tableau de
    // bord Cloudflare (Analytics & Logs → Web Analytics → Add a site). Ce
    // n'est pas un secret : il part en clair dans le HTML public, il n'ouvre
    // rien, il ne fait que nommer le site qui reçoit les visites.
    //
    // Aucun des deux domaines n'est proxifié par Cloudflare (tous deux pointent
    // sur Firebase Hosting, 199.36.158.100), donc la mise en place automatique
    // au niveau de la zone n'existe pas ici : le beacon JS est la seule voie.
    cfBeaconToken: '40017296bb8845b8b659cb9cc34dae77',
    // Google Analytics 4 — un ID de mesure PAR VITRINE, exactement pour la même
    // raison que le jeton Cloudflare juste au-dessus. Celui-ci est l'historique :
    // il désigne la propriété « Arménie Info » (compte 401602985, propriété
    // 546187480), qui a des données depuis juillet 2026. Ne le changez pas —
    // repointer le .ch ailleurs abandonnerait son historique sur place.
    //
    // Il était autrefois écrit EN DUR dans index.html ET public/ga-init.js,
    // deux fichiers que Vite copie à l'identique dans les deux dist/ : les
    // visites d'armenianews.org tombaient donc dans le tableau de bord du .ch,
    // /hy/ et /ru/ compris. Même piège que le beacon, la carte de partage et
    // les pages `lien.html` — un fichier partagé ne peut pas porter une valeur
    // propre à une vitrine.
    gaMeasurementId: 'G-EB3W5XXSMW',
    // Lettre hebdomadaire (Buttondown) : UNE LISTE PAR LANGUE (`lists`, nom
    // du compte Buttondown), parce que le plan gratuit n'a qu'une liste par
    // compte (trier par langue = option payante). Le formulaire d'une page ne
    // paraît que si la liste de SA langue a un compte ; `null` = ni formulaire
    // ni envoi (`· newsletter/de: en attente`). Toutes les langues de la
    // vitrine doivent y figurer (test/newsletter-footer.test.mjs).
    // Comptes fr, de, it créés le 31 oct. 2026 (buttondown.com/armenieinfo,
    // armenieinfo-de, armenieinfo-it — contact+de@ et contact+it@armenieinfo.ch).
    // NE METTEZ UN NOM qu'une fois le compte créé : un nom deviné publierait
    // un formulaire qui inscrit chez un inconnu.
    // `agendaPays` : l'agenda de la lettre ne garde que ces pays, dans cet
    // ordre de priorité (la Suisse d'abord, la France complète) — sans quoi la
    // France, bien plus fournie, prendrait toutes les places. Absent = monde.
    newsletter: { lists: { fr: 'armenieinfo', de: 'armenieinfo-de', it: 'armenieinfo-it' }, agendaPays: ['switzerland', 'france'] },
    // fr DOIT rester en tête : primaryLang('ch') en dépend (404, llms.txt,
    // image Culture servie sous /culture/<slug>/, ordre d'AboutPage). de et it
    // lisent le fil français (CONTENT_LANG, src/newsLangs.js).
    pages: [
      { lang: 'fr', path: '/' },
      { lang: 'de', path: '/de/' },
      { lang: 'it', path: '/it/' },
    ],
  },
  org: {
    id: 'org',
    host: 'https://armenianews.org',
    // Projet DIFFÉRENT de celui du .ch — c'est délibéré et c'est la raison
    // d'être de la boucle de déploiement par site : chaque projet a son propre
    // compte de service, et celui de l'un n'a aucun droit sur l'autre.
    firebaseSite: 'armenia-news-org',
    firebaseProject: 'armenia-news-b146e',
    brand: 'Armenia News',
    // Page API 1463024403551157 → profil 61595909671165.
    social: {
      facebook: 'https://www.facebook.com/61595909671165',
      instagram: 'https://www.instagram.com/armenianews_org/',
      bluesky: 'https://bsky.app/profile/armenianews.org',
      telegram: 'https://t.me/armenianews_org',
      whatsapp: 'https://whatsapp.com/channel/0029Vb8pTg4B4hdVlBkSzi04',
      linkedin: 'https://www.linkedin.com/company/armenianews/',
      youtube: 'https://www.youtube.com/@armenianewsorg',
    },
    // Voir `socialByLang` du .ch. Pseudos Bluesky par langue = sous-domaines
    // (TXT `_atproto.<langue>` chez Infomaniak, 31 oct. 2026).
    socialByLang: {
      es: {
        facebook: 'https://www.facebook.com/61596028233855',
        instagram: 'https://www.instagram.com/armenianews_es/',
        telegram: 'https://t.me/armenianews_es',
        whatsapp: 'https://whatsapp.com/channel/0029VbDbwntAojYorCFVdw1M',
        bluesky: 'https://bsky.app/profile/es.armenianews.org',
        youtube: 'https://www.youtube.com/@armenianews-es',
        linkedin: 'https://www.linkedin.com/showcase/armenianews-es/',
      },
      hy: {
        facebook: 'https://www.facebook.com/61596095491007',
        instagram: 'https://www.instagram.com/armenianews.hy/',
        telegram: 'https://t.me/armenianews_hy',
        youtube: 'https://www.youtube.com/@armenianews-hy',
        whatsapp: 'https://whatsapp.com/channel/0029VbDTnRK6mYPSuckkko0s',
        bluesky: 'https://bsky.app/profile/hy.armenianews.org',
        linkedin: 'https://www.linkedin.com/showcase/armenianews-hy/',
      },
      ru: {
        facebook: 'https://www.facebook.com/61596338480535',
        instagram: 'https://www.instagram.com/armenianews.ru/',
        telegram: 'https://t.me/armenianews_ru',
        youtube: 'https://www.youtube.com/@armenianews-ru',
        whatsapp: 'https://whatsapp.com/channel/0029VbE1aLv11ulUZyEnvf0r',
        bluesky: 'https://bsky.app/profile/ru.armenianews.org',
        linkedin: 'https://www.linkedin.com/showcase/armenianews-ru/',
      },
    },
    // Idem : le .org est la vitrine la plus récente (le rebranding), donc le
    // pont doit couvrir à la fois l'ancien nom bilingue et sa forme
    // francophone, que la marque .ch continue de porter.
    alternateName: ['Armenia Info', 'Arménie Info', 'Արմենիա Ինֆո'],
    // Boîte propre au .org depuis le 31 oct. 2026 (pied de page, « À propos »,
    // JSON-LD).
    email: 'contact@armenianews.org',
    // Qui édite — le nom sous lequel le site se signe (page « À propos »,
    // `founder` de l'Organization). Une seule source, les deux vitrines.
    editor: 'Nano of Sassoun',
    // Carte de partage ANGLAISE — voir le commentaire du .ch pour la raison des
    // deux noms différents. Régénérer avec `npm run og-image`.
    ogImage: '/og-image-org.jpg',
    // Une seule carte ici : le .org n'a pas de domaine de vanité à mettre en
    // avant, contrairement au .ch et à son armenieinfo.fr.
    standalone: ['lien'],
    // Search Console : le .org est vérifié par un **enregistrement DNS TXT** sur
    // la racine du domaine, et c'est la méthode qui fait autorité ici — elle
    // couvre le domaine entier, sous-domaines compris, et survit à tout
    // redéploiement. La balise ci-dessous est une **seconde** méthode, en
    // ceinture et bretelles : si le TXT sautait un jour, la propriété tiendrait
    // encore.
    //
    // La chaîne est celle du TXT. Google documente des jetons distincts par
    // méthode, mais sur ce compte les deux méthodes du .ch partagent exactement
    // la même chaîne (`dMoDQ…` est à la fois son TXT et son `content=`), donc le
    // pari est raisonnable — et sans risque : une balise que Google ne
    // reconnaîtrait pas reste inerte, elle ne défait pas la vérification DNS.
    //
    // À confirmer dans Search Console → Paramètres → Validation du propriétaire.
    // Si la méthode « Balise HTML » n'y apparaît pas comme validée, remplacez
    // cette valeur par le `content=` que le panneau *Balise HTML* affiche —
    // c'est la seule source qui garantit qu'elle valide.
    gscToken: '5x7MZD2uxesmZ84jOvXD0qRu3JyuCYtNXrncJY9YRQs',
    // Jeton Cloudflare Web Analytics propre au .org — les trois pages
    // (en, /hy/, /ru/) le portent, puisque la balise varie par SITE et non par
    // langue.
    //
    // Ne remettez PAS le jeton du .ch ici : c'est ce que faisait l'ancienne
    // balise codée en dur dans index.html, et le résultat était que les visites
    // des deux domaines tombaient dans le tableau de bord du .ch, séparables
    // seulement en filtrant par hôte. Un jeton par site donne deux tableaux de
    // bord, ce qui est le but. `null` est accepté et n'émet aucune balise —
    // mieux vaut ne pas mesurer que mesurer au mauvais endroit.
    cfBeaconToken: 'b74469000dec4afd956cda6c161c0f55',
    // Propriété « Armenia News » (compte 401602985, propriété 547487332), flux
    // « Armenia News — Web » sur https://armenianews.org. Créée le 29 juillet
    // 2026 : elle démarre donc vide, alors que le trafic .org d'avant cette date
    // — /hy/ et /ru/ compris — reste dans la propriété « Arménie Info ». Cette
    // coupure est attendue, ce n'est pas une perte.
    //
    // Ne remettez PAS l'ID du .ch ici : c'est précisément ce que faisait la
    // balise codée en dur, et rien ne le signalait — le .org était mesuré, mais
    // au mauvais endroit. `null` est accepté et n'émet aucune balise.
    gaMeasurementId: 'G-N6STD6Z5CC',
    // Voir `newsletter` du .ch. Comptes en, hy, ru créés le 31 oct. 2026
    // (buttondown.com/armenianews, armenianews-hy, armenianews-ru —
    // contact+hy@ et contact+ru@armenianews.org), es le même soir
    // (armenianews-es, contact+es@armenianews.org).
    newsletter: { lists: { en: 'armenianews', es: 'armenianews-es', hy: 'armenianews-hy', ru: 'armenianews-ru' } },
    pages: [
      { lang: 'en', path: '/' },
      { lang: 'es', path: '/es/' },
      { lang: 'hy', path: '/hy/' },
      { lang: 'ru', path: '/ru/' },
    ],
  },
}

// Ordre canonique des langues. Doit correspondre aux codes de LANGS.
// L'invariant est vérifié par test/sites-config.test.mjs et par une assertion
// au build (scripts/build-sites.mjs).
export const ALL_LANGS = ['fr', 'de', 'it', 'en', 'es', 'hy', 'ru']

// Supported interface languages. Content (articles, posts) stays in its
// original language; only the chrome is translated. Moved here from
// src/i18n.jsx because Node cannot parse JSX — the build scripts and tests
// run outside the browser and need this data as plain JavaScript.
export const LANGS = [
  { code: 'fr', label: 'FR', name: 'Français' },
  { code: 'de', label: 'DE', name: 'Deutsch' },
  { code: 'it', label: 'IT', name: 'Italiano' },
  { code: 'en', label: 'EN', name: 'English' },
  { code: 'es', label: 'ES', name: 'Español' },
  { code: 'hy', label: 'ՀԱՅ', name: 'Հայերեն' },
  { code: 'ru', label: 'РУ', name: 'Русский' },
]

// lang -> URL absolue, slash final compris. Une seule table, consommée par le
// générateur de hreflang ET par le sélecteur de langue : ce que le HTML
// déclare à Google et ce que le bouton fait au clic ne peuvent pas diverger.
export const LANG_URL = Object.fromEntries(
  Object.values(SITES).flatMap((site) =>
    site.pages.map((page) => [page.lang, site.host + page.path]),
  ),
)

// La page servie à un visiteur dont aucune langue ne correspond.
export const X_DEFAULT = LANG_URL.en

// La vue « actualités » (fil complet, sous-pages de rubrique, pages résumé).
// Posée dans VIEWS (`news`) ; la table vit à part parce que ses sous-pages
// (rubriques, résumés) en dérivent aussi. Mêmes règles de slug que VIEWS :
// latin, slash final. Déclarée AVANT VIEWS, qui la référence.
export const NEWS_SLUGS = {
  fr: 'actualites/',
  de: 'nachrichten/',
  it: 'notizie/',
  en: 'news/',
  es: 'noticias/',
  hy: 'news/',
  ru: 'news/',
}

// Les VUES — la seconde dimension d'une page, à côté de la langue.
//
// Une page est un triplet (vitrine, langue, vue). `home` existait déjà sans
// porter de nom ; `radio` et `agenda` sont les pages piliers qui donnent une
// URL propre aux deux jeux de données que ce site est seul à agréger.
//
// LES SLUGS RESTENT EN CARACTÈRES LATINS. Un slug en écriture arménienne
// partirait en pourcent-encodage (/hy/%D5%BC%D5%A1...), illisible dans un
// partage, pour aucun gain de classement.
//
// Mais ils sont TRADUITS là où le mot change la requête : en anglais, « agenda »
// désigne un ordre du jour ou un mobile, pas une liste d'événements — c'est
// « events » que les gens tapent. « radio » s'écrit pareil dans les six.
// Sans accent : « über » s'écrit « ueber » (un ü partirait en %C3%BC).
//
// LE SLUG PORTE SON SLASH FINAL, et ce n'est pas cosmétique. Une vue est servie
// par un dossier (dist/ch/radio/index.html), exactement comme /hy/ et /ru/ ;
// Firebase Hosting redirige alors la forme sans slash vers celle avec, en 301 :
//
//     curl -I https://armenianews.org/hy   → 301 https://armenianews.org/hy/
//     curl -I https://armenianews.org/hy/  → 200
//
// Un slug sans slash ferait donc déclarer partout (canonical, hreflang, og:url,
// JSON-LD, sitemaps, liens internes) une adresse qui répond 301 vers l'adresse
// réellement servie — donc aucune page ne se citerait elle-même à l'URL finale.
// Rien ne l'aurait signalé : `npm run check` compare des chaînes, pas des codes
// HTTP, et `vite preview` sert les deux formes en 200.
export const VIEWS = {
  home: { slugs: { fr: '', de: '', it: '', en: '', es: '', hy: '', ru: '' } },
  radio: { slugs: { fr: 'radio/', de: 'radio/', it: 'radio/', en: 'radio/', es: 'radio/', hy: 'radio/', ru: 'radio/' } },
  // « agenda » en anglais désigne un ordre du jour ou un mobile, pas une liste
  // d'événements : le mot cherché est « events ». Même raison en de/it
  // (« Agenda » y est un carnet) : veranstaltungen, eventi.
  agenda: {
    slugs: { fr: 'agenda/', de: 'veranstaltungen/', it: 'eventi/', en: 'events/', es: 'eventos/', hy: 'events/', ru: 'events/' },
  },
  // « À propos » — qui édite, d'où, avec quelles sources et quelles règles.
  // Ajoutée après l'audit SEO du 21 août 2026 : un agrégateur que personne ne
  // signe se lit comme une ferme de liens. Même règle de slug que `events` :
  // latin partout, traduit là où le mot change (a-propos / about).
  about: {
    slugs: { fr: 'a-propos/', de: 'ueber-uns/', it: 'chi-siamo/', en: 'about/', es: 'acerca-de/', hy: 'about/', ru: 'about/' },
  },
  // Jeux (échecs, backgammon) — slug latin partout, traduit là où le mot change.
  games: {
    slugs: { fr: 'jeux/', de: 'spiele/', it: 'giochi/', en: 'games/', es: 'juegos/', hy: 'games/', ru: 'games/' },
  },
  // Actualités : le fil complet (« À la une »), et sous lui une page par
  // rubrique (NEWS_RUBRIC_SLUGS) — voir newsRubricFromPath et reactPages.
  news: { slugs: NEWS_SLUGS },
}

// Un slug sans ses slashes de bord. Sert à COMPARER (viewFromPath) là où
// `urlFor` compose. Comparer une forme normalisée à une forme brute est
// exactement ce qui casserait au premier slug portant son slash.
const normSlug = (s) => s.replace(/^\/|\/$/g, '')

export const ALL_VIEWS = Object.keys(VIEWS)

// L'URL absolue d'un couple (langue, vue). Le chemin de langue porte déjà son
// slash final (LANG_URL) et le slug le sien : une page de vue vit donc à
// `.../radio/`, la forme même que Firebase sert en 200 (voir VIEWS).
export function urlFor(lang, view = 'home') {
  const slugs = VIEWS[view]?.slugs
  if (!slugs) throw new Error(`vue inconnue : ${view}`)
  const slug = slugs[lang]
  if (slug === undefined) throw new Error(`la vue ${view} ne couvre pas ${lang}`)
  return slug ? LANG_URL[lang] + slug : LANG_URL[lang]
}

// Le même, sans le host : ce qui part dans un href interne.
export function pathFor(lang, view = 'home') {
  const host = SITES[siteOf(lang)].host
  return urlFor(lang, view).slice(host.length)
}

// Le slug de chaque rubrique commune (src/rubrics.js), par langue. La page
// résumé d'un article vit au même niveau que les sous-pages de rubrique, et un
// slug PEUT avoir la forme d'un id d'article (10 caractères [0-9a-z]) :
// « wirtschaft » (de/economie) en est un. LA RUBRIQUE A TOUJOURS PRIORITÉ sur
// l'id, au routage (newsRubricFromPath, viewFromPath) comme à la génération des
// pages ; test/news-feed.test.mjs vérifie qu'aucun id réel ne vaut un slug.
const RUBRIC_SLUGS_EN = {
  armenie: 'armenia/', politique: 'politics/', economie: 'economy/', monde: 'world/',
  societe: 'society/', diaspora: 'diaspora/', culture: 'culture/', sports: 'sports/', opinion: 'opinion/',
}
export const NEWS_RUBRIC_SLUGS = {
  fr: {
    armenie: 'armenie/', politique: 'politique/', economie: 'economie/', monde: 'monde/',
    societe: 'societe/', diaspora: 'diaspora/', culture: 'culture/', sports: 'sports/', opinion: 'opinion/',
  },
  de: {
    armenie: 'armenien/', politique: 'politik/', economie: 'wirtschaft/', monde: 'welt/',
    societe: 'gesellschaft/', diaspora: 'diaspora/', culture: 'kultur/', sports: 'sport/', opinion: 'meinung/',
  },
  it: {
    armenie: 'armenia/', politique: 'politica/', economie: 'economia/', monde: 'mondo/',
    societe: 'societa/', diaspora: 'diaspora/', culture: 'cultura/', sports: 'sport/', opinion: 'opinione/',
  },
  en: RUBRIC_SLUGS_EN,
  hy: RUBRIC_SLUGS_EN,
  ru: RUBRIC_SLUGS_EN,
  es: {
    armenie: 'armenia/', politique: 'politica/', economie: 'economia/', monde: 'mundo/',
    societe: 'sociedad/', diaspora: 'diaspora/', culture: 'cultura/', sports: 'deportes/', opinion: 'opinion/',
  },
}

export function newsUrl(lang, rubric = null) {
  const slug = NEWS_SLUGS[lang]
  if (!slug) throw new Error(`pas de vue actualités en ${lang}`)
  if (rubric === null) return LANG_URL[lang] + slug
  const sub = NEWS_RUBRIC_SLUGS[lang]?.[rubric]
  if (!sub) throw new Error(`rubrique inconnue : ${rubric}`)
  return LANG_URL[lang] + slug + sub
}

export function newsPath(lang, rubric = null) {
  return newsUrl(lang, rubric).slice(SITES[siteOf(lang)].host.length)
}

// La page résumé d'un article : `newsPath(lang) + id + '/'`.
export function articleUrl(lang, id) {
  return newsUrl(lang) + `${id}/`
}

export function articlePath(lang, id) {
  return articleUrl(lang, id).slice(SITES[siteOf(lang)].host.length)
}

// La rubrique qu'un chemin désigne comme sous-page de la vue actualités, ou
// null (accueil, vue elle-même, page résumé, autre vue).
export function newsRubricFromPath(siteId, pathname) {
  const lang = langFromPath(siteId, pathname)
  const norm = pathname.endsWith('/') ? pathname : `${pathname}/`
  const rest = norm.slice(langPath(siteId, lang).length)
  const slug = NEWS_SLUGS[lang]
  if (!slug || !rest.startsWith(slug)) return null
  const sub = rest.slice(slug.length)
  const hit = Object.entries(NEWS_RUBRIC_SLUGS[lang] ?? {}).find(([, v]) => v === sub)
  return hit ? hit[0] : null
}

// Les rubriques qui ont une sous-page, dans l'ordre de src/rubrics.js
// (RUBRICS) — test/news-view.test.mjs garde l'égalité.
export const NEWS_RUBRICS = Object.keys(NEWS_RUBRIC_SLUGS.fr)

// L'URL d'une page React : une vue, ou une sous-page de rubrique de `news`.
export function pageUrl(lang, view = 'home', rubric = null) {
  if (rubric === null) return urlFor(lang, view)
  if (view !== 'news') throw new Error(`la vue ${view} n'a pas de rubrique`)
  return newsUrl(lang, rubric)
}

// Toutes les pages React d'une vitrine — chaque (langue, vue), puis les neuf
// sous-pages de rubrique de chaque langue. LA liste que parcourent la
// dérivation (build-sites), le prérendu, `npm run check` et hydration-check :
// une boucle sur ALL_VIEWS seule oublierait les rubriques, en silence.
export function reactPages(siteId) {
  const site = SITES[siteId]
  if (!site) throw new Error(`site inconnu : ${siteId}`)
  return site.pages.flatMap(({ lang }) => [
    ...ALL_VIEWS.map((view) => ({ lang, view, rubric: null, path: pathFor(lang, view) })),
    ...NEWS_RUBRICS.map((rubric) => ({ lang, view: 'news', rubric, path: newsPath(lang, rubric) })),
  ])
}

// La brève quotidienne (scripts/lib/brief-pages.mjs). Ce n'est PAS une vue :
// pas de route React, pas de prérendu — des HTML statiques écrits au build,
// une page par jour et par langue. D'où une table à part, mais les mêmes
// règles que VIEWS : slug latin, traduit là où le mot change (« brève » n'est
// pas un mot anglais), et SLASH FINAL, pour la même raison (Firebase redirige
// en 301 toute URL de répertoire vers sa forme à slash final).
// de/it : le slug est le libellé (« In Kürze », « In breve »), sans accent.
export const BRIEF_SLUGS = {
  fr: 'breve/',
  de: 'in-kuerze/',
  it: 'in-breve/',
  en: 'brief/',
  es: 'resumen/',
  hy: 'brief/',
  ru: 'brief/',
}

const BRIEF_DATE = /^\d{4}-\d{2}-\d{2}$/

export function briefUrl(lang, date = null) {
  const slug = BRIEF_SLUGS[lang]
  if (!slug) throw new Error(`pas de brève en ${lang}`)
  if (date !== null && !BRIEF_DATE.test(date)) throw new Error(`date de brève invalide : ${date}`)
  return LANG_URL[lang] + slug + (date ? `${date}/` : '')
}

export function briefPath(lang, date = null) {
  return briefUrl(lang, date).slice(SITES[siteOf(lang)].host.length)
}

// Les articles « Culture » (scripts/lib/culture-pages.mjs). Pas une vue, comme
// la brève : des HTML statiques écrits au build. Slug latin, traduit là où
// le mot change (kultur, cultura), et SLASH FINAL, pour la même raison que
// VIEWS et BRIEF_SLUGS. Le slug d'article est commun à toutes les langues :
// les hreflang d'un article ne diffèrent que par le préfixe.
// La page Musique (2026-12-16) : une application à part (dépôt armenian-music-catalogue), recopiée dans
// dist/ par `npm run musique:copie`, servie par les réécritures de firebase.json. Ce n'est PAS une vue
// (VIEWS ferait bâtir une page React). Mêmes règles de slug : latin, traduit, slash final. Ces slugs sont
// aussi ceux de LANGS dans maquette/src/i18n.js du dépôt de la musique : les changer des deux côtés.
export const MUSIC_SLUGS = {
  fr: 'musique/',
  de: 'musik/',
  it: 'musica/',
  en: 'music/',
  es: 'musica/',
  hy: 'music/',
  ru: 'music/',
}

export const musicUrl = (lang) => LANG_URL[lang] + MUSIC_SLUGS[lang]
export const musicPath = (lang) => musicUrl(lang).slice(SITES[siteOf(lang)].host.length)

export const CULTURE_SLUGS = {
  fr: 'culture/',
  de: 'kultur/',
  it: 'cultura/',
  en: 'culture/',
  es: 'cultura/',
  hy: 'culture/',
  ru: 'culture/',
}
export const CULTURE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function cultureUrl(lang, slug = null) {
  const base = CULTURE_SLUGS[lang]
  if (!base) throw new Error(`pas de section Culture en ${lang}`)
  if (slug !== null && !CULTURE_SLUG.test(slug)) throw new Error(`slug d'article invalide : ${slug}`)
  return LANG_URL[lang] + base + (slug ? `${slug}/` : '')
}

export function culturePath(lang, slug = null) {
  return cultureUrl(lang, slug).slice(SITES[siteOf(lang)].host.length)
}

// Les rubriques Culture : sept, fermées. L'id est celui de meta.json
// (`rubrique`) ; le slug est traduit comme ceux de CULTURE_SLUGS, et porte son
// slash final. Les pages /culture/<rubrique>/ vivent au niveau des articles :
// un article dont le slug vaut un slug de rubrique (dans n'importe quelle
// langue) serait écrasé, d'où le refus de culture-validate (CULTURE_RUBRIC_SLUG_SET).
export const CULTURE_RUBRICS = ['histoire', 'patrimoine', 'musique', 'litterature', 'arts', 'cinema', 'traditions']
const CULTURE_RUBRIC_SLUGS_EN = {
  histoire: 'history/', patrimoine: 'heritage/', musique: 'music/', litterature: 'literature/',
  arts: 'arts/', cinema: 'cinema/', traditions: 'traditions/',
}
export const CULTURE_RUBRIC_SLUGS = {
  fr: {
    histoire: 'histoire/', patrimoine: 'patrimoine/', musique: 'musique/', litterature: 'litterature/',
    arts: 'arts/', cinema: 'cinema/', traditions: 'traditions/',
  },
  de: {
    histoire: 'geschichte/', patrimoine: 'erbe/', musique: 'musik/', litterature: 'literatur/',
    arts: 'kunst/', cinema: 'kino/', traditions: 'traditionen/',
  },
  it: {
    histoire: 'storia/', patrimoine: 'patrimonio/', musique: 'musica/', litterature: 'letteratura/',
    arts: 'arti/', cinema: 'cinema/', traditions: 'tradizioni/',
  },
  en: CULTURE_RUBRIC_SLUGS_EN,
  hy: CULTURE_RUBRIC_SLUGS_EN,
  ru: CULTURE_RUBRIC_SLUGS_EN,
  es: {
    histoire: 'historia/', patrimoine: 'patrimonio/', musique: 'musica/', litterature: 'literatura/',
    arts: 'artes/', cinema: 'cine/', traditions: 'tradiciones/',
  },
}
// Tous les slugs de rubrique, sans slash, toutes langues confondues.
export const CULTURE_RUBRIC_SLUG_SET = new Set(
  Object.values(CULTURE_RUBRIC_SLUGS).flatMap((m) => Object.values(m)).map((x) => x.slice(0, -1)),
)

export function cultureRubricUrl(lang, rubric) {
  const slug = CULTURE_RUBRIC_SLUGS[lang]?.[rubric]
  if (!slug) throw new Error(`rubrique Culture inconnue : ${lang}/${rubric}`)
  return cultureUrl(lang) + slug
}

export function cultureRubricPath(lang, rubric) {
  return culturePath(lang) + CULTURE_RUBRIC_SLUGS[lang][rubric]
}

// La page « Vidéos » de Culture (scripts/lib/culture-pages.mjs, retouches du
// 28 nov. 2026) : toutes les vidéos Culture de la langue, au même niveau que
// les rubriques et les articles (/culture/videos/, /cultura/video/). Même
// piège que les rubriques : un article de ce slug serait écrasé, d'où
// CULTURE_RESERVED_SLUG_SET, que culture-validate refuse.
export const CULTURE_VIDEOS_SLUGS = {
  fr: 'videos/',
  de: 'videos/',
  it: 'video/',
  en: 'videos/',
  es: 'videos/',
  hy: 'videos/',
  ru: 'videos/',
}
// Tous les slugs qu'un article ne peut pas porter : rubriques et page Vidéos,
// sans slash, toutes langues confondues.
export const CULTURE_RESERVED_SLUG_SET = new Set([
  ...CULTURE_RUBRIC_SLUG_SET,
  ...Object.values(CULTURE_VIDEOS_SLUGS).map((x) => x.slice(0, -1)),
])

export function cultureVideosUrl(lang) {
  const slug = CULTURE_VIDEOS_SLUGS[lang]
  if (!slug) throw new Error(`pas de page Vidéos Culture en ${lang}`)
  return cultureUrl(lang) + slug
}

export function cultureVideosPath(lang) {
  return cultureVideosUrl(lang).slice(SITES[siteOf(lang)].host.length)
}

// Le flux RSS d'une langue (scripts/lib/feed.mjs) : feed.xml sous la page de
// la langue — /feed.xml, /de/feed.xml, /hy/feed.xml. Un fichier statique, donc
// sans slash final.
export function feedUrl(lang) {
  const site = SITES[siteOf(lang)]
  return site.host + langPath(site.id, lang) + 'feed.xml'
}

export function feedPath(lang) {
  return feedUrl(lang).slice(SITES[siteOf(lang)].host.length)
}

// L'image d'un article vit UNE fois par vitrine, sous la section de sa langue
// de tête (/culture/<slug>/), et sert aussi les autres langues du domaine.
export function cultureImagePath(slug, ext) {
  if (!CULTURE_SLUG.test(slug)) throw new Error(`slug d'article invalide : ${slug}`)
  if (ext !== 'webp' && ext !== 'jpg') throw new Error(`extension d'image invalide : ${ext}`)
  return `/culture/${slug}/image.${ext}`
}

// Les pages Agenda par pays (scripts/lib/agenda-pays.mjs) : /agenda/suisse/,
// /de/veranstaltungen/schweiz/, armenianews.org/events/switzerland/. Des HTML
// statiques, comme la brève et Culture, rangés SOUS la vue agenda.
//
// Le slug est le nom du pays DANS LA LANGUE de la page, car c'est lui qu'on
// tape (« evenements armeniens suisse », « armenische veranstaltungen
// schweiz ») ; hy et ru prennent le nom anglais, pour la règle des caractères
// latins (voir VIEWS). Dérivé de COUNTRIES, jamais écrit à la main : une table
// de slugs à part divergerait des noms affichés. L'allemand translittère ses
// trémas (Österreich → oesterreich), comme on les tape sans clavier allemand.
const COUNTRY_SLUG_LANG = { fr: 'fr', de: 'de', it: 'it', en: 'en', es: 'es', hy: 'en', ru: 'en' }
const UMLAUT = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss', Ä: 'ae', Ö: 'oe', Ü: 'ue' }

export function agendaCountrySlug(lang, key) {
  const names = COUNTRIES[key]
  if (!names) throw new Error(`pays inconnu : ${key}`)
  const src = COUNTRY_SLUG_LANG[lang]
  if (!src) throw new Error(`pas de page pays en ${lang}`)
  let s = names[src]
  if (src === 'de') s = s.replace(/[äöüßÄÖÜ]/g, (c) => UMLAUT[c])
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export function agendaCountryUrl(lang, key) {
  return urlFor(lang, 'agenda') + `${agendaCountrySlug(lang, key)}/`
}

export function agendaCountryPath(lang, key) {
  return agendaCountryUrl(lang, key).slice(SITES[siteOf(lang)].host.length)
}

// Le chemin de la page d'accueil d'une langue — '/' ou '/hy/'. Sert aux ancres
// de la nav sur les pages de vue (voir Nav.jsx).
export function langPath(siteId, lang) {
  const hit = SITES[siteId].pages.find((p) => p.lang === lang)
  if (!hit) throw new Error(`${siteId} ne sert pas ${lang}`)
  return hit.path
}

// La vue que désigne un chemin. Le chemin fait autorité ; tout ce qui n'est pas
// reconnu retombe sur `home`. En production un chemin inconnu n'atteint plus
// l'application (Firebase sert 404.html, voir scripts/lib/not-found.mjs) ; le
// repli ne sert qu'au serveur de développement et à la prévisualisation.
export function viewFromPath(siteId, pathname) {
  const lang = langFromPath(siteId, pathname)
  const base = langPath(siteId, lang)
  const norm = pathname.endsWith('/') ? pathname : `${pathname}/`
  // On compare deux formes NORMALISÉES. Les slugs portent leur slash final
  // (VIEWS) : confronter 'radio' au slug brut 'radio/' donnerait faux, la vue
  // retomberait sur `home`, et la garde `data-view` du prérendu ferait échouer
  // le build sans que la cause soit lisible.
  const rest = normSlug(norm.slice(base.length))
  if (!rest) return 'home'
  const hit = ALL_VIEWS.find((v) => normSlug(VIEWS[v].slugs[lang]) === rest)
  if (hit) return hit
  // Une sous-page de rubrique est la vue news (NewsPage lit la rubrique).
  return newsRubricFromPath(siteId, pathname) ? 'news' : 'home'
}

// x-default doit suivre la vue : sur /radio il pointe sur le /radio anglais,
// pas sur l'accueil anglais. Un x-default qui change de page au milieu d'un
// bloc d'alternates rend le bloc incohérent.
export function xDefaultFor(view = 'home') {
  return urlFor('en', view)
}

// Les comptes à afficher sur une page (vitrine, langue) : ceux de la langue
// d'abord, ceux de la vitrine pour le reste, dans l'ordre de `social`.
export function socialFor(siteId, lang) {
  const site = SITES[siteId]
  if (!site?.social) return {}
  return { ...site.social, ...(site.socialByLang?.[lang] ?? {}) }
}

// Identifiants hérités des deux premières lettres, ÉCRITS EN DUR et non
// déduits de l'ordre de `pages` : réordonner les pages ferait sinon lire à une
// autre langue la clé et le registre de `ch` / `org` — la lettre arménienne
// partirait aux abonnés anglais.
const LETTER_ID = { fr: 'ch', en: 'org' }

// Les lettres de toutes les vitrines : { id, siteId, lang, buttondown }.
// `id` est la clé du registre (src/data/newsletter-sent.json) et le suffixe du
// secret BUTTONDOWN_API_KEY_<ID> : le nom de la vitrine pour sa langue de tête
// (`ch`, `org` — les clés d'avant le passage à six listes, gardées telles
// quelles pour ne migrer ni le registre ni les secrets), la langue sinon.
export function newsletterLetters() {
  const out = []
  for (const [siteId, site] of Object.entries(SITES))
    for (const [lang, buttondown] of Object.entries(site.newsletter?.lists ?? {}))
      out.push({ id: LETTER_ID[lang] ?? lang, siteId, lang, buttondown: buttondown || null })
  return out
}

// L'URL d'envoi du formulaire d'inscription pour une page (vitrine, langue),
// ou null si la liste de cette langue n'a pas encore de compte Buttondown :
// le pied de page ne pose le formulaire que sur une URL non nulle.
// Buttondown répond dans un nouvel onglet (target=_blank) : aucune requête ne
// part du site lui-même, d'où le seul `form-action` de la CSP (firebase.json,
// les DEUX blocs headers).
export function newsletterAction(siteId, lang) {
  const name = SITES[siteId]?.newsletter?.lists?.[lang]
  return name ? `https://buttondown.com/api/emails/embed-subscribe/${name}` : null
}

export function primaryLang(siteId) {
  return SITES[siteId].pages[0].lang
}

// Le nom du groupe de boutons de langue, lu par les lecteurs d'écran — dans
// la langue de la PAGE. Une table pour les deux sélecteurs (Nav.jsx et les
// pages statiques), contrôlée par check-build sur chaque page statique.
export const LANG_SWITCH_LABEL = {
  fr: 'Langue',
  de: 'Sprache',
  it: 'Lingua',
  en: 'Language',
  es: 'Idioma',
  hy: 'Լեզու',
  ru: 'Язык',
}

// La langue du domaine en tête, le reste dans l'ordre reçu. UNE règle pour
// les deux sélecteurs de langue : celui de l'accueil (src/site.js) et celui
// des pages statiques (scripts/lib/static-shell.mjs).
export function orderLangsFor(siteId, langs) {
  const first = primaryLang(siteId)
  return [...langs].sort((a, b) => (a.code === first ? -1 : b.code === first ? 1 : 0))
}

// Le lien d'un sélecteur de langue sur une page qui n'existe pas forcément
// dans toutes les langues (brève, article Culture) : la même page si elle
// existe dans cette langue (`present`), sinon l'index de la section —
// jamais un 404. `urlFn(lang, key)` construit l'URL, `key === null` l'index.
export function langHrefsFor(present, urlFn, key) {
  return Object.fromEntries(ALL_LANGS.map((l) => [l, urlFn(l, present.includes(l) ? key : null)]))
}

export function siteOf(lang) {
  const hit = Object.values(SITES).find((s) => s.pages.some((p) => p.lang === lang))
  if (!hit) throw new Error(`langue sans site : ${lang}`)
  return hit.id
}

// Le chemin fait autorité ; à défaut, la langue de tête du domaine.
// Normalise le slash final pour que /hy et /hy/ se comportent pareil
// (Firebase redirige /hy vers /hy/ en 301) — et pour que /hydravion ne
// matche pas /hy.
export function langFromPath(siteId, pathname) {
  const site = SITES[siteId]
  const norm = pathname.endsWith('/') ? pathname : `${pathname}/`
  const hit = site.pages.find((p) => p.path !== '/' && norm.startsWith(p.path))
  return hit ? hit.lang : primaryLang(siteId)
}
