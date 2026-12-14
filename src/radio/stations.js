// Les dix-sept stations du lecteur — module plat, sans React : le moteur
// (src/radio/engine.js), les composants, et les contrôles Node qui lisent ce
// fichier comme du TEXTE (test/radio-count.test.mjs, test/now-playing.test.mjs,
// test/stations.test.mjs, scripts/radio-check.mjs) partagent ce seul tableau.
// Ils le cherchent au regex : une entrée par station, ouverte par son id puis
// son flux, et les constantes de flux déclarées en début de ligne au-dessus.

/* Live broadcast console — a native HTML5 <audio> player for Public Radio of
 * Armenia. We deliberately do NOT embed player.armradio.am (an old jQuery/jPlayer
 * widget that ships Google Analytics, third-party cookies and a Cloudflare
 * challenge, and can't be restyled). Instead we stream the same Shoutcast mounts
 * directly — HTTPS only, no third-party JS, fully on-brand.
 *
 * Stream URLs come from player.armradio.am/index.php?c=all. The upstream also
 * lists "Yezidi Radio" on http://46.182.174.131:8002/music — deliberately left
 * out: a plain-HTTP stream would be blocked as mixed content on our HTTPS site.
 *
 * Radio Mariam Armenia (radiomariam.am) also streams only over plain HTTP
 * (http://bkmx.euriconsult.eu:8000/RadioMariam), so it goes through an HTTPS
 * Cloudflare Worker proxy (see proxy/radio-mariam-worker.js).
 *
 * Voice of Van (voiceofvan.net) already streams over HTTPS, so it is used
 * directly. Its host blocks datacenter IPs, so it can't be proxied — it only
 * plays from real (residential) browsers. */
const MARIAM_PROXY = 'https://radio-mariam-proxy.cobranian.workers.dev/'
const VOV_STREAM = 'https://vovan.s3ming.com/vovan.mp3?_=1'
// Radio Yeraz streams only over plain HTTP from streaming05.liveboxstream.uk:8008,
// so it goes through an HTTPS Cloudflare Worker proxy (see proxy/radio-yeraz-worker.js).
const YERAZ_PROXY = 'https://radio-yeraz-proxy.cobranian.workers.dev/'

/* `offAir` : la station est SILENCIEUSE CHEZ ELLE, pas cassée chez nous.
 *
 * Le cas qui a introduit ce drapeau — Im Radio, le 10 août 2026. Son mount
 * répond 401 « The resource requested is currently unavailable », et c'est le
 * DNAS lui-même qui le dit :
 *
 *   curl -s '<mount>/statistics?json=1'
 *   Im Radio (aamiry02) : "activestreams":0, streamstatus 0, bitrate 0
 *   Arevik  (aamiryan)  : "activestreams":1, streamstatus 1, bitrate 128
 *
 * Le 17 octobre 2026, Im Radio est revenue (`activestreams` 1, CORS présent :
 * elle repasse par l'analyseur) et c'est Armenian Gospel Radio qui s'est tue —
 * même diagnostic sur son propre DNAS (`s8.myradiostream.com:15554`) : 401,
 * `activestreams` 0. Le drapeau a changé de station, pas de sens.
 *
 * Le 19 octobre 2026, Gospel est revenue à son tour (`radio-check` : RETOUR,
 * 200, CORS toujours présent) : plus aucune station n'est marquée.
 *
 * TROIS MESURES À CONNAÎTRE AVANT DE « RÉPARER » UNE URL DE CE TABLEAU, parce
 * que chacune écarte une fausse piste qui coûte une heure :
 *
 * - **401 et 404 ne disent pas la même chose.** Un mount inexistant répond 404
 *   (vérifié sur `aamiry03`, `imradio`) ; 401 signifie que le compte existe et
 *   qu'aucun encodeur n'y est connecté. Un 401 n'est donc JAMAIS une URL
 *   périmée — la chercher ailleurs est du temps perdu.
 * - **L'URL vient du lecteur officiel** (`player.armradio.am/index.php?c=all`),
 *   relu le jour même : il sert exactement ce mount. Le site propre de la
 *   station (`imradio.armradio.am`) renvoie à ce même lecteur. La Radio
 *   publique d'Arménie est donc muette pour tout le monde, pas pour nous.
 * - **Le port direct ne sauve rien.** Les agrégateurs (Radoxo) diffusent la
 *   forme `eu1.stream4cast.com:8070` : c'est le MÊME DNAS, même 401.
 *
 * Ce qu'une station marquée `offAir` fait : elle reste listée et comptée —
 * retirer une puce ferait mentir les quatorze textes qui écrivent « dix-sept » en
 * toutes lettres dans quatre langues, descriptions Google comprises, et tout
 * serait à refaire à l'envers le jour du retour. Sa puce est simplement inerte
 * et porte « hors antenne ».
 *
 * POUR SAVOIR QUAND RETIRER LE DRAPEAU : `npm run radio-check`. Il interroge
 * les dix-sept flux et signale les deux écarts — une station muette qui n'est pas
 * marquée, et une station marquée qui rediffuse. Rien d'autre ne le dira : un
 * flux qui meurt chez l'hébergeur ne fait échouer ni test, ni lint, ni build. */
export const STATIONS = [
  { id: 'public', stream: 'https://eu1.stream4cast.com/proxy/publicra/stream' },
  { id: 'im', stream: 'https://eu1.stream4cast.com/proxy/aamiry02/stream' },
  { id: 'arevik', stream: 'https://eu1.stream4cast.com/proxy/aamiryan/stream' },
  { id: 'culture', stream: 'https://eu1.stream4cast.com/proxy/aamiry01/stream' },
  { id: 'mariam', stream: MARIAM_PROXY },
  // `plain`: no CORS headers, so it can't feed the Web Audio graph (that would
  // require crossOrigin and mute it). It plays through a bare <audio> element
  // instead — no live spectrum, just the calm idle pulse.
  { id: 'vov', stream: VOV_STREAM, plain: true },
  // Independent Armenian stations. All four stream over HTTPS and send
  // Access-Control-Allow-Origin: *, so they run through the analyser like the
  // stream4cast mounts above (verified live). Radio Fama's stream4cast account
  // is 'rmirzakh'; Yerevan Nights and Armenian Gospel Radio use their own hosts.
  { id: 'lav', stream: 'https://eu.stream4cast.com/proxy/lavradio/stream' },
  // Hors antenne du 15 au 19 nov. 2026 (proxy 502, DNAS `server: Offline`),
  // revenue sur la même URL : radio-check « RETOUR » le 19 nov., CORS présent.
  { id: 'fama', stream: 'https://eu.stream4cast.com/proxy/rmirzakh/stream' },
  { id: 'yerevannights', stream: 'https://icecast.worldweb.services/Web' },
  // Direct port URL: the path form (/15554/listen.mp3) 302-redirects here, and
  // the CSP host-source must name the non-default port explicitly.
  { id: 'gospel', stream: 'https://s8.myradiostream.com:15554/listen.mp3' },
  { id: 'yeraz', stream: YERAZ_PROXY },
  // Radio Jazz FM (89.3 MHz, Erevan) — the only jazz station of the set. Like
  // the stream4cast mounts it is HTTPS and sends Access-Control-Allow-Origin: *,
  // so it feeds the analyser directly: no proxy, no `plain` flag. Its 256 kbps
  // mount is the highest bitrate here (the section eyebrow still says 128 —
  // it describes the common case, not this one).
  //
  // Marquée le 14 déc. 2026, muette chez nous depuis le 29 nov. : 403 ici ET sur
  // l'adresse que son site annonce désormais (https://de.auroramedia.am/jazz.mp3,
  // lue sur radiojazzfm.am), depuis le poste comme depuis la CI. La station peut
  // donc émettre chez elle et refuser les autres sites : ne montez pas de proxy
  // pour passer ce refus, demandez-lui l'accès. Au retour, vérifier les DEUX
  // adresses ; la nouvelle demanderait son hôte dans `media-src` (firebase.json ×2).
  { id: 'jazz', stream: 'https://am.radioaurora.am/jz', offAir: true },
  /* Trois ajouts du 11 août 2026. Les URL viennent des stations elles-mêmes,
   * jamais d'un annuaire : mytuner et onlineradiobox CHIFFRENT le flux dans
   * leur page (`cipher` + `iv`), et une URL déchiffrée chez eux ne serait de
   * toute façon qu'une copie de celle du site officiel, en plus fragile.
   *
   * LE PIÈGE, ET IL EST SILENCIEUX : `crossOrigin="anonymous"` sur l'élément de
   * l'analyseur EXIGE `Access-Control-Allow-Origin` sur la réponse du flux.
   * Sans cet en-tête, le navigateur n'assourdit pas le son : il refuse de
   * charger la ressource. La station ne joue pas du tout, et rien dans le
   * dépôt ne le dit. Deux des trois sont dans ce cas, et ça ne se DEVINE PAS
   * de l'URL — vem et arradioi vivent sur le même hôte
   * (`eu1.stream4cast.com`) et n'ont pas le même serveur derrière :
   *
   *   arradioi → Shoutcast DNAS, `Access-Control-Allow-Origin: *`  → analyseur
   *   vemradio → Icecast (`ice-audio-info`), AUCUN en-tête CORS     → `plain`
   *
   * Un `curl -s -D - -o /dev/null -H 'Origin: https://armenieinfo.ch' <flux>`
   * tranche en une seconde ; `npm run radio-check` affiche le débit mais PAS
   * cet en-tête (il vérifie que ça diffuse, pas que ça se branche à Web
   * Audio). À vérifier à la main pour toute station ajoutée. */
  // Vem Radio (vem.am) — la radio spirituelle de l'Église arménienne, 320 kbps
  // (le plus haut débit du lot). Icecast sans CORS, donc `plain` : lecture
  // nue, pas de spectre.
  { id: 'vem', stream: 'https://eu1.stream4cast.com/proxy/vemradio/stream', plain: true },
  // Radio Yerevan, l'antenne d'AR Radio Intercontinental (arradio.am), le plus
  // grand réseau FM d'Arménie. Son site publie un `.pls` qui résout en HTTP
  // simple sur IP nue (`217.182.133.119:8160`) — inutilisable ici, ce serait du
  // contenu mixte. Le même flux est servi en HTTPS par le mount stream4cast du
  // réseau, avec CORS : pas de proxy à monter, contrairement à mariam et yeraz.
  { id: 'yerevanfm', stream: 'https://eu1.stream4cast.com/proxy/arradioi/stream' },
  // Yeridasartoutian Tsayne — la SECONDE antenne de Beyrouth du lecteur, à
  // côté de Voice of Van (le lot compte aussi Yerevan Nights, de Glendale :
  // la diaspora y était déjà). URL prise dans le <audio> de son
  // propre site. Nouvel hôte média : il a fallu l'ajouter à `media-src` dans
  // LES DEUX blocs de firebase.json — la préversion ne joue pas la CSP, donc
  // l'oubli ne se voit qu'en production. Sans CORS lui aussi → `plain`.
  { id: 'tsayn', stream: 'https://cast5.asurahosting.com/proxy/jean/live', plain: true },
  // Radio A (radioa.net), la radio franco-arménienne de Bourg-lès-Valence,
  // ajoutée le 19 octobre 2026. Le flux est celui que sert le lecteur de sa
  // propre page « Écoutez le direct » (data-qtmplayer-file). Shoutcast derrière
  // nginx, en HTTPS, mais SANS en-tête CORS → `plain`. Hôte ajouté à
  // `media-src`, dans les deux blocs de firebase.json.
  { id: 'radioa', stream: 'https://stream.votreradiosurlenet.eu/radioa.mp3', plain: true },
  // AYP FM (radio-aypfm.com), la radio arménienne d'Île-de-France, ajoutée le
  // 19 octobre 2026. Flux pris dans le script du lecteur de son propre site
  // (/assets/js/script.js). Icecast en HTTPS qui RENVOIE l'Origin dans
  // Access-Control-Allow-Origin (vérifié pour les deux domaines) : il passe
  // donc par l'analyseur, pas de `plain`. Hôte ajouté à `media-src`, dans
  // les deux blocs de firebase.json.
  { id: 'aypfm', stream: 'https://stric6.streamakaci.com/radioayp.mp3' },
]
