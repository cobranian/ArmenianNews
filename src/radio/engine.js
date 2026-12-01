import { STATIONS } from './stations.js'
import { stepStation } from '../radioCycle.js'
import { NOW_PLAYING_URL, POLL_MS, songFrom } from '../nowPlaying.js'

/* Le moteur de la radio : UN module, UN jeu de deux <audio>, pour tout le site.
 *
 * Jusqu'ici la lecture vivait dans le composant Radio.jsx, donc dans l'arbre
 * de la page : quitter la page (ou démonter le composant) coupait le flux. Le
 * moteur la sort de React. Les deux éléments audio sont créés au premier
 * appel, rangés dans #radio-bar-audio (sous #radio-bar, hors de #root que
 * possède l'hydratation, et hors de #radio-bar-ui que possède la barre React),
 * et JAMAIS détruits — un MediaElementSource ne se crée qu'une fois par
 * élément : refaire l'élément perdrait le graphe du spectre.
 *
 * Les composants (la barre permanente, la console de /radio/, le bouton de
 * l'en-tête) ne sont que des vues : ils lisent `getState()` par
 * `useSyncExternalStore` (src/radio/useRadio.js) et appellent les commandes.
 *
 * Toute la logique de l'ancien Radio.jsx est transportée telle quelle —
 * élément nu sur iPhone, `plain`, saut des flux muets, attente du réseau,
 * minuterie de chargement, écran verrouillé, titre en cours, `offAir`. Les
 * commentaires suivent le code qu'ils expliquent : chacun y raconte une panne
 * déjà payée.
 *
 * Les dépendances du navigateur sont INJECTÉES (`createEngine({ doc, win,
 * mediaSession, AudioContext, fetch, ua, … })`) : test/radio-engine.test.mjs
 * le fait tourner sous Node avec de faux objets, sans DOM réel. Le singleton
 * `engine`, plus bas, le construit paresseusement à partir des vrais. */

// Passage automatique à la station suivante quand un flux est indisponible
// (voir `skipFrom`). Un flux qui charge plus longtemps que ceci sans jouer est
// tenu pour indisponible : certains serveurs morts n'émettent jamais d'erreur.
export const STALL_MS = 15000
// Hors réseau, on attend son retour au plus ce temps-là pour reprendre seul.
// Au-delà, l'auditeur est sans doute passé à autre chose : une radio qui
// repartirait d'elle-même des heures plus tard, sur le haut-parleur, serait pire
// que pas de reprise du tout.
export const ONLINE_WAIT_MS = 5 * 60 * 1000
const PLAYABLE = STATIONS.filter((s) => !s.offAir).length

// L'état servi aux vues. `song` est la chanson de la station ÉCOUTÉE (jamais
// celle d'une station quittée) ; `live` : le flux sonne — en lecture, sans
// chargement en cours. Toujours cet état-là au prérendu et à l'hydratation
// (getServerSnapshot) : on ne demande rien avant le premier geste.
export const INITIAL_STATE = Object.freeze({
  stationId: 'public',
  playing: false,
  loading: false,
  error: false,
  blocked: false, // reprise venue de l'autre vitrine, refusée sans geste (handoff.js)
  song: null,
  live: false,
  volume: 0.85,
})

// **Sur iPhone / iPad, toutes les stations passent par l'élément nu.** Deux
// raisons, toutes deux vues sur l'écran verrouillé (20 oct. 2026 : ⏭ faisait
// tomber le lecteur sur « À l'arrêt ») : iOS suspend le graphe Web Audio du
// spectre quand l'écran se verrouille, sans pouvoir le relancer en arrière-plan,
// et passer d'un élément à l'autre depuis l'écran verrouillé n'a pas de session
// à reprendre. Un seul élément sans graphe, dont on change la source : le
// spectre est perdu, mais il ne se voit pas sur un écran verrouillé.
export const isAppleMobile = ({ ua = '', platform = '', maxTouchPoints = 0 } = {}) =>
  /iP(hone|ad|od)/.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1)

const realTimers = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id),
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (id) => clearInterval(id),
}

export function createEngine({
  doc,
  win,
  mediaSession = null,
  MediaMetadata = null,
  AudioContext = null,
  fetch = null,
  ua = '',
  platform = '',
  maxTouchPoints = 0,
  online = () => true,
  timers = realTimers,
  iconUrl = '',
} = {}) {
  const appleMobile = isAppleMobile({ ua, platform, maxTouchPoints })
  // L'élément <audio> d'une station — la seule écriture de cette règle.
  const pickEl = (s, cors, plain) => (s?.plain || appleMobile ? plain : cors)

  // --- État ---------------------------------------------------------------
  // `s` tient ce que l'ancien composant gardait en état React ; `attempt`,
  // incrémenté à chaque tentative de lecture, réarme la minuterie de
  // chargement même quand `loading` était déjà levé.
  let s = {
    stationId: INITIAL_STATE.stationId,
    playing: false,
    loading: false,
    error: false,
    blocked: false,
    volume: INITIAL_STATE.volume,
    attempt: 0,
  }
  // Chanson en cours : { id, artist, title } de la station qui l'a donnée.
  let rawSong = null
  let snapshot = INITIAL_STATE
  const listeners = new Set()
  let t = (key) => key // remplacé par la vue (setTranslator)

  let cors = null // CORS streams → Web Audio graph (live spectrum)
  let plain = null // CORS-less streams → bare playback, no graph
  let ctx = null
  let analyserNode = null

  let want = false // l'auditeur veut entendre quelque chose (voir `skipFrom`)
  let fails = 0 // stations sautées d'affilée sans qu'aucune ne joue
  let onlineWait = null // { cancel } tant qu'on attend le réseau
  let lapStart = null // station d'où est parti un tour de sauts
  // Sens du dernier ⏮ / ⏭ : le saut automatique d'un flux muet le suit. Sans
  // lui, ⏮ vers une station muette sautait EN AVANT, donc revenait sur la
  // station de départ — ⏮ restait bloqué (Im Radio en 401, 22 oct. 2026).
  let skipDir = 1
  // Élément que le moteur met lui-même en pause (changement de station) : son
  // événement `pause` ne vient pas de l'auditeur. Voir `onPause`.
  let ownPause = null
  let stallTimer = null
  let poll = null
  // Ce que `duck` a coupé (une raison par appelant : 'video'…), pour que
  // `unduck` ne relance que cela.
  const ducked = new Set()

  const stationOf = (id) => STATIONS.find((x) => x.id === id)
  const current = () => stationOf(s.stationId) || STATIONS[0]
  // The <audio> a station uses: CORS streams run through the analyser graph;
  // CORS-less ones use a bare element that is never fed to Web Audio (feeding a
  // non-CORS source to Web Audio would mute it), so they still play.
  const elFor = (st) => pickEl(st, cors, plain)
  const elOf = (id) => elFor(stationOf(id))

  function publish() {
    const song = s.playing && rawSong?.id === s.stationId ? rawSong : null
    const live = s.playing && !s.loading
    const p = snapshot
    if (
      p.stationId === s.stationId &&
      p.playing === s.playing &&
      p.loading === s.loading &&
      p.error === s.error &&
      p.blocked === s.blocked &&
      p.volume === s.volume &&
      p.song === song &&
      p.live === live
    )
      return false
    snapshot = Object.freeze({
      stationId: s.stationId,
      playing: s.playing,
      loading: s.loading,
      error: s.error,
      blocked: s.blocked,
      song,
      live,
      volume: s.volume,
    })
    return true
  }

  // L'équivalent des effets de l'ancien composant : chaque réaction part du
  // champ qui a changé, comme ses tableaux de dépendances.
  function set(patch) {
    const prev = s
    s = { ...s, ...patch }
    const changed = (k) => prev[k] !== s[k]

    // En pause ou en changeant de station, le titre est oublié : à la
    // reprise, l'ancien ne réapparaît pas avant la première réponse.
    if (changed('playing') || changed('stationId')) {
      stopPoll()
      rawSong = null
      if (s.playing) startPoll()
    }
    // Un flux qui reste en chargement sans jamais jouer ni échouer.
    if (changed('loading') || changed('stationId') || changed('attempt')) {
      if (stallTimer != null) timers.clearTimeout(stallTimer)
      stallTimer = null
      if (s.loading) {
        const id = s.stationId
        stallTimer = timers.setTimeout(() => stallCheck(id), STALL_MS)
      }
    }
    // Keep both elements' volume in sync.
    if (changed('volume')) for (const el of [cors, plain]) if (el) el.volume = s.volume
    if (changed('playing')) poseActions()
    if (changed('playing') || changed('loading')) {
      // `loading` compte comme lecture : au changement de station, l'ancien
      // élément émet `pause` avant que le nouveau ne joue, et l'écran verrouillé
      // basculerait sur ▶ le temps du chargement.
      if (mediaSession) mediaSession.playbackState = s.playing || s.loading ? 'playing' : 'paused'
    }
    commit()
  }

  function commit() {
    const prevSong = snapshot.song
    const prevStation = snapshot.stationId
    if (!publish()) return
    if (snapshot.song !== prevSong || snapshot.stationId !== prevStation) setMetadata()
    reflect()
    for (const fn of [...listeners]) fn()
  }

  // Le bouton « Radio en direct » de l'en-tête (Nav.jsx et static-shell.mjs)
  // n'a aucun gestionnaire : il est relu À CHAQUE changement d'état, parce que
  // la page qui le porte peut avoir été remplacée entre-temps.
  function reflect() {
    if (!doc?.querySelectorAll) return
    for (const b of doc.querySelectorAll('[data-radio-toggle]')) {
      b.setAttribute('aria-pressed', snapshot.playing ? 'true' : 'false')
      b.classList.toggle('is-playing', snapshot.playing)
    }
  }

  // --- Éléments audio (créés au premier appel, jamais détruits) -----------
  function ensureEls() {
    if (cors) return
    // Un conteneur que React ne possède pas : un nœud ajouté sous une racine
    // React peut être retiré par elle au prochain rendu.
    const host = doc.getElementById('radio-bar-audio') || doc.body
    // CORS element: crossOrigin lets the analyser read the stream (spectrum)
    cors = doc.createElement('audio')
    cors.crossOrigin = 'anonymous'
    cors.preload = 'none'
    // Plain element: no crossOrigin, never fed to Web Audio, for CORS-less
    // streams (e.g. Voice of Van) that would otherwise fail or be muted.
    plain = doc.createElement('audio')
    plain.preload = 'none'
    for (const el of [cors, plain]) {
      el.volume = s.volume
      wire(el)
      host.appendChild(el)
    }
  }

  // À appeler juste AVANT un `pause()` du moteur sur un élément en lecture,
  // pour que `onPause` ne le prenne pas pour un arrêt voulu par l'auditeur.
  const markOwnPause = (el) => {
    if (el && !el.paused) ownPause = el
  }
  // Changer `src` relance le chargement, qui SUPPRIME les événements encore en
  // file pour cet élément — dont le `pause` qu'on vient de marquer — et qui ne
  // réémet pas de `pause` (il bascule `paused` en silence). Le marqueur doit
  // donc tomber avec : resté posé, il ferait prendre la prochaine vraie pause
  // (appel, Bluetooth coupé) pour un changement de station, et la radio
  // sauterait à la suivante au lieu de rester arrêtée. Mesuré en Chrome.
  const setSrc = (el, url) => {
    el.src = url
    if (ownPause === el) ownPause = null
  }

  // --- Web Audio wiring (built once, on first user gesture) ---
  function ensureGraph() {
    if (analyserNode || !cors || !AudioContext) return
    try {
      const c = new AudioContext()
      const source = c.createMediaElementSource(cors)
      const analyser = c.createAnalyser()
      analyser.fftSize = 128
      analyser.smoothingTimeConstant = 0.82
      source.connect(analyser)
      analyser.connect(c.destination)
      ctx = c
      analyserNode = analyser
    } catch {
      /* Web Audio unavailable — audio still plays through the element. */
    }
  }

  // --- Lecture ------------------------------------------------------------
  async function play() {
    ensureEls()
    const station = current()
    const audio = elFor(station)
    if (!audio) return
    want = true
    fails = 0
    // only one element ever plays
    for (const el of [cors, plain]) if (el !== audio) el?.pause()
    set({ error: false, blocked: false, loading: true, attempt: s.attempt + 1 })
    // Un élément resté en erreur ne se relance pas par un simple `play()` : le
    // navigateur le refuse tant que la source n'est pas rechargée. Sans ce
    // rechargement, « Réessayer » et la reprise au retour du réseau échouaient,
    // et la reprise faisait sauter une station qui marchait.
    if (audio.src !== station.stream || audio.error) setSrc(audio, station.stream)
    if (audio === cors) {
      ensureGraph()
      if (ctx?.state === 'suspended') {
        try {
          await ctx.resume()
        } catch {
          /* ignore */
        }
      }
    }
    try {
      await audio.play()
    } catch (err) {
      failed(station.id, err)
    }
  }

  // La reprise d'une écoute commencée sur l'autre vitrine (handoff.js), donc
  // SANS geste sur cette page. Pas de graphe audio ici : sans geste, il naît
  // suspendu et couperait le son (`ctx.resume()` ne rend même jamais la main).
  // Il se construira au prochain geste ; d'ici là, le pouls calme.
  function resumeFrom(id) {
    if (s.playing || s.loading) return
    ensureEls()
    if (id) set({ stationId: id })
    const station = current()
    const audio = elFor(station)
    if (audio.src !== station.stream || audio.error) setSrc(audio, station.stream)
    want = true
    fails = 0
    set({ loading: true, error: false, blocked: false, attempt: s.attempt + 1 })
    audio.play().catch((err) => {
      if (err?.name !== 'NotAllowedError') return failed(station.id, err)
      want = false
      if (station.id === s.stationId) set({ loading: false, blocked: true })
    })
  }

  function pause() {
    want = false
    elFor(current())?.pause()
    // Une pause pendant un chargement (ou après un `stalled`) laisserait
    // `loading` levé : l'écran verrouillé, qui compte le chargement comme
    // lecture, resterait bloqué sur ⏸. On ne le baisse PAS dans le gestionnaire
    // `pause` de l'élément : au changement de station, l'ancien élément émet
    // `pause` après que `pick` a levé `loading` pour le nouveau.
    set({ loading: false, blocked: false })
  }

  // `force` : lancer la lecture même à l'arrêt — c'est ce que veut un ⏭ pressé
  // sur l'écran de verrouillage. Un clic sur une puce, lui, ne lance rien.
  // `create` : faux pour le tambour (`settle`), qui ne crée pas les éléments
  // audio sans geste ; sans eux, seule la station courante change.
  function pick(id, force = false, create = true) {
    if (create) ensureEls()
    // La station courante est lue dans l'état du moteur, pas dans celui d'une
    // vue : deux ⏭ pressés avant le rendu suivant liraient sinon la même
    // station, le second serait perdu — et `prev` désignerait le mauvais
    // élément, laissant deux flux jouer en même temps.
    const cur = s.stationId
    if (id === cur) {
      if (force && !s.playing) play()
      return
    }
    const prev = stationOf(cur)
    const next = stationOf(id)
    // Une station hors antenne ne se sélectionne pas — ni au clic (sa puce est
    // `aria-disabled`), ni quand le TAMBOUR mobile s'immobilise sur son rang.
    //
    // C'est ce second chemin qui compte : `useSourceDrum` appelle `pick` avec
    // le rang arrêté au centre, sans savoir ce qu'est une station. Sans cette
    // garde, faire tourner la roue jusqu'à une station hors antenne couperait le flux en cours
    // pour un mount qui répond 401 — donc « Flux indisponible. » et un bouton
    // « Réessayer » qui ne peut pas aboutir, à la place d'une station qui
    // jouait. La roue reste posée sur son rang, qui porte « hors antenne » en
    // toutes lettres : elle explique elle-même pourquoi rien n'a changé.
    if (!next || next.offAir) return
    const resume = s.playing || s.loading || force
    set({ stationId: id })
    const prevEl = elFor(prev)
    const audio = elFor(next)
    // Même élément : on change seulement la source, SANS pause. Sur iOS, un
    // élément mis en pause écran verrouillé clôt la session « À l'écoute », et
    // la station suivante n'a plus rien à reprendre.
    if (prevEl !== audio) {
      markOwnPause(prevEl)
      prevEl?.pause() // stop whatever the previous station was using
    }
    if (!audio) return
    setSrc(audio, next.stream)
    if (resume) {
      want = true
      set({ loading: true, error: false, blocked: false, attempt: s.attempt + 1 })
      if (audio === cors) {
        ensureGraph()
        if (ctx?.state === 'suspended') ctx.resume().catch(() => {})
      }
      audio.play().catch((err) => failed(id, err))
    }
  }

  // `play()` a été refusé pour la station `id`.
  function failed(id, err) {
    // Lecture remplacée par un changement de station (deux ⏭ rapides) : rien
    // n'est en panne, la nouvelle station est déjà en route.
    if (err?.name === 'AbortError') return
    // La même panne remonte souvent deux fois (événement `error` ET refus de
    // `play()`). Si la première a déjà fait sauter la station, la seconde
    // arrive en retard : elle afficherait « Flux indisponible » sur la station
    // suivante, en plein chargement.
    if (id !== s.stationId) return
    set({ loading: false, error: true })
    // Lecture automatique refusée par le navigateur : une autre station serait
    // refusée de même. Seul un geste de l'auditeur débloque.
    if (err?.name === 'NotAllowedError') return
    skipFrom(id)
  }

  // Le flux de la station `id` est indisponible : on passe à la suivante, sans
  // que l'auditeur ait à déverrouiller son téléphone (demandé après un essai en
  // voiture). Trois garde-fous :
  // - seulement si l'auditeur veut écouter (pas après une pause) et si `id` est
  //   toujours la station courante — la même panne remonte souvent deux fois
  //   (refus de `play()` ET événement `error`), la seconde ne doit rien sauter ;
  // - hors réseau (un tunnel), changer de station ne servirait à rien : chacune
  //   échouerait en une fraction de seconde et on finirait arrêté. On attend le
  //   retour du réseau et on reprend la station courante ;
  // - après un tour complet sans qu'aucune station ne joue, on s'arrête sur
  //   « Flux indisponible » au lieu de tourner sans fin.
  function skipFrom(id) {
    if (!want || id !== s.stationId) return
    if (!online()) {
      waitForNetwork()
      return
    }
    if (fails === 0) lapStart = id
    fails += 1
    if (fails >= PLAYABLE) {
      giveUp()
      return
    }
    pick(stepStation(STATIONS, id, skipDir), true)
  }

  // Tour complet sans qu'aucune station ne joue : on s'arrête, quel que soit le
  // chemin qui y a mené (erreur, refus, ou chargement sans fin — ce dernier ne
  // posait ni `error` ni arrêt de l'élément, et le lecteur restait sur
  // « Connexion au flux… »). On revient sur la station que l'auditeur avait
  // choisie : « Réessayer » doit relancer la sienne, pas la dernière essayée.
  function giveUp() {
    const el = elOf(s.stationId)
    markOwnPause(el)
    el?.pause()
    want = false
    fails = 0
    cancelNetworkWait()
    const origin = lapStart
    lapStart = null
    const patch = { loading: false, error: true }
    if (origin && origin !== s.stationId) patch.stationId = origin
    set(patch)
  }

  // Hors réseau (tunnel) : changer de station ne servirait à rien, chacune
  // échouerait en une fraction de seconde. On reprend la station COURANTE au
  // retour du réseau — un ⏭ pressé entre-temps a pu la changer — et seulement
  // si elle ne joue pas déjà : le lecteur du navigateur se reconnecte parfois
  // seul avant que l'événement `online` n'arrive. L'attente expire au bout de
  // ONLINE_WAIT_MS, et une pause de l'auditeur l'annule.
  function waitForNetwork() {
    if (onlineWait) return
    const onOnline = () => {
      cancelNetworkWait()
      if (want) resume()
    }
    const timer = timers.setTimeout(() => {
      cancelNetworkWait()
      want = false
    }, ONLINE_WAIT_MS)
    win?.addEventListener('online', onOnline)
    onlineWait = {
      cancel: () => {
        timers.clearTimeout(timer)
        win?.removeEventListener('online', onOnline)
      },
    }
  }

  function cancelNetworkWait() {
    onlineWait?.cancel()
    onlineWait = null
  }

  // Relance la station courante si elle ne joue pas (en pause, en erreur, ou
  // sans données) — jamais par-dessus un flux qui s'est déjà rétabli.
  function resume() {
    const el = elFor(current())
    if (el && (el.paused || el.error || el.readyState < 3)) play()
  }

  // L'élément a été mis en pause par quelqu'un d'autre que le moteur :
  // l'auditeur, ou le système (appel entrant, Bluetooth de la voiture coupé,
  // casque débranché). C'est un arrêt voulu : plus de saut ni de reprise
  // automatique, sinon la radio repartirait seule sur le haut-parleur.
  function stoppedFromOutside() {
    want = false
    cancelNetworkWait()
    set({ loading: false })
  }

  // Le flux de `id` charge depuis STALL_MS. Un `stalled` peut lever `loading`
  // alors que le tampon joue encore et que les données reviennent sans qu'un
  // nouveau `playing` ne parte : si l'élément joue (pas en pause, données
  // d'avance disponibles), c'était une fausse alerte, on baisse seulement le
  // voyant. Sinon, la station est indisponible.
  function stallCheck(id) {
    if (id !== s.stationId) return
    const el = elOf(id)
    if (el && !el.paused && el.readyState >= 3) {
      set({ loading: false })
      return
    }
    skipFrom(id)
  }

  function step(dir) {
    fails = 0
    skipDir = dir < 0 ? -1 : 1
    pick(stepStation(STATIONS, s.stationId, dir), true)
  }

  // Wire <audio> events to engine state. Both elements share the handlers; only
  // one ever plays at a time, so the state always reflects the active stream.
  function wire(el) {
    el.addEventListener('playing', onPlaying)
    el.addEventListener('waiting', onWaiting)
    el.addEventListener('pause', onPause)
    el.addEventListener('stalled', onWaiting)
    el.addEventListener('error', onFail)
    el.addEventListener('ended', onFail)
  }
  // La station écoutée, si `el` est bien son élément ; sinon null. Un élément
  // qu'on vient de quitter peut encore émettre : ce n'est pas la station
  // écoutée, ni l'affichage ni le saut ne le regardent.
  function currentFor(el) {
    const cur = stationOf(s.stationId)
    return el === pickEl(cur, cors, plain) ? cur : null
  }
  function onPlaying() {
    fails = 0
    set({ playing: true, loading: false, error: false, blocked: false })
  }
  // Un élément en pause (arrêt voulu) ou quitté peut encore émettre `stalled`
  // pendant que sa connexion meurt : le voyant ne doit pas repartir.
  function onWaiting(e) {
    if (!e.target.paused && currentFor(e.target)) set({ loading: true })
  }
  function onPause(e) {
    set({ playing: false })
    if (ownPause === e.target) {
      ownPause = null // changement de station : rien à faire
      return
    }
    // Fin de flux (le serveur a fermé : `pause` puis `ended`) ou flux en
    // erreur (Chrome émet `pause` APRÈS `error`, mesuré) : ce sont des pannes,
    // `onFail` les traite. Les prendre pour un arrêt voulu couperait le saut
    // et la reprise au retour du réseau.
    if (e.target.ended || e.target.error || !currentFor(e.target)) return
    stoppedFromOutside()
  }
  function onFail(e) {
    const cur = currentFor(e.target)
    if (!cur) return
    set({ playing: false, loading: false, error: true })
    skipFrom(cur.id)
  }

  // --- Écran de verrouillage (Media Session) ---
  // Android remplit le lecteur de l'écran verrouillé et de la notification à
  // partir de `navigator.mediaSession` : nom de la station, marque du site,
  // l'Ararat, et les boutons ⏮ ⏯ ⏭. Sans gestionnaire `nexttrack` /
  // `previoustrack`, ces deux boutons n'apparaissent pas.
  //
  // Les gestionnaires sont créés UNE fois, au chargement du moteur, et lisent
  // l'état du moteur au moment de l'appel : posés avec la station du moment,
  // ⏭ repartirait toujours de la même.
  //
  // **iOS : les boutons ±10 s masquent ⏮ ⏭.** Safari pose de lui-même des
  // gestionnaires `seekbackward` / `seekforward` sur tout `<audio>`, et l'écran
  // verrouillé (comme les commandes du volant, en Bluetooth ou CarPlay) leur
  // donne la priorité sur `previoustrack` / `nexttrack` : l'iPhone affichait
  // « reculer / avancer de 10 s », inertes sur un direct, et aucun moyen de
  // changer de station (capture du 18 oct. 2026). Android n'a pas ce défaut.
  // D'où les trois actions de déplacement remises à `null` EXPLICITEMENT — les
  // omettre laisse le comportement par défaut de WebKit. Et la pose est rejouée
  // à chaque démarrage (les MÊMES gestionnaires) : la lecture passe d'un
  // élément audio à l'autre, et iOS réévalue les commandes quand la source
  // active change.
  //
  // Ce sont des gestes de l'auditeur : ils passent par les commandes publiques
  // (`api`, plus bas), comme un clic dans la page.
  const actions = {
    play: () => api.play(),
    pause: () => api.pause(),
    stop: () => api.pause(),
    previoustrack: () => api.prev(),
    nexttrack: () => api.next(),
    seekbackward: null,
    seekforward: null,
    seekto: null,
  }
  function poseActions() {
    if (!mediaSession) return
    for (const [a, h] of Object.entries(actions)) {
      try {
        mediaSession.setActionHandler(a, h)
      } catch {
        /* action inconnue de ce navigateur — les autres restent posées */
      }
    }
  }

  // L'écran verrouillé suit la chanson : titre en tête, station en dessous.
  function setMetadata() {
    if (!mediaSession || !MediaMetadata) return
    const name = t(`radio.st.${snapshot.stationId}`)
    const nowSong = snapshot.song
    const artwork = [{ src: iconUrl, sizes: '192x192', type: 'image/png' }]
    mediaSession.metadata = new MediaMetadata(
      nowSong
        ? {
            title: nowSong.title,
            artist: nowSong.artist || name,
            album: nowSong.artist ? name : t('site.title'),
            artwork,
          }
        : { title: name, artist: t('site.title'), artwork },
    )
  }

  // --- Titre en cours ---
  // Demandé au Worker (proxy/now-playing-worker.js) pendant la lecture
  // seulement, toutes les POLL_MS. Le titre est rangé avec l'id de sa station :
  // une réponse tardive de la station précédente ne s'affiche donc jamais sous
  // la nouvelle (`publish` compare les deux).
  //
  // Une requête encore en vol n'est pas annulée par la suivante (le tour est
  // sauté) : l'annuler effaçait le titre puis le reposait — clignotement.
  // Un échec isolé garde le titre ; deux d'affilée l'effacent.
  function startPoll() {
    if (!fetch) return
    const stationId = s.stationId
    let stopped = false
    let ctrl = null
    let busy = false
    let misses = 0
    const ask = async () => {
      if (busy) return
      busy = true
      ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
      try {
        const r = await fetch(`${NOW_PLAYING_URL}?s=${encodeURIComponent(stationId)}`, {
          signal: ctrl?.signal,
        })
        if (!r.ok) throw new Error(String(r.status))
        const j = await r.json()
        const got = songFrom(j.title, { stationId, stationName: t(`radio.st.${stationId}`), icyName: j.name })
        if (stopped) return
        misses = 0
        // Même chanson qu'au tour précédent : on garde l'objet, pour ne pas
        // reposer l'écran verrouillé toutes les 20 s.
        const prev = rawSong
        rawSong = !got
          ? null
          : prev?.id === stationId && prev.artist === got.artist && prev.title === got.title
            ? prev
            : { id: stationId, ...got }
        commit()
      } catch {
        if (!stopped && ++misses >= 2) {
          rawSong = null
          commit()
        }
      } finally {
        busy = false
      }
    }
    ask()
    const timer = timers.setInterval(ask, POLL_MS)
    poll = {
      stop: () => {
        stopped = true
        timers.clearInterval(timer)
        ctrl?.abort()
      },
    }
  }
  function stopPoll() {
    poll?.stop()
    poll = null
  }

  // --- Commandes des vues -------------------------------------------------
  // Un geste de l'auditeur reprend la main : ce qu'un `duck` avait coupé ne
  // sera pas relancé par-dessus son choix.
  const byListener = (fn) => (...a) => {
    ducked.clear()
    return fn(...a)
  }

  const api = {
    getState: () => snapshot,
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    play: byListener((id) => {
      if (id && id !== s.stationId) pick(id, true)
      else return play()
    }),
    pause: byListener(pause),
    toggle: byListener(() => (s.playing ? pause() : play())),
    next: byListener(() => step(1)),
    prev: byListener(() => step(-1)),
    // `dir` : un clic sur une puce remet le sens des sauts automatiques vers
    // l'avant ; le tambour qui s'immobilise, lui, le laisse tel quel (comme
    // avant l'extraction).
    pick: byListener((id, { dir } = {}) => {
      if (dir) skipDir = dir < 0 ? -1 : 1
      pick(id)
    }),
    // Le tambour mobile qui s'immobilise (useSourceDrum → onSettle). Ce n'est
    // pas forcément un geste : la roue s'arrête aussi sur la station qu'un ⏭
    // ou un saut automatique vient de choisir. Donc PAS `byListener` (une
    // vidéo ouverte garde son droit de rendre la radio), et pas de création
    // d'éléments audio — exactement l'ancien `onSettle: pick`.
    settle: (id) => pick(id, false, false),
    resumeFrom,
    dropResume: () => set({ blocked: false }),
    setVolume: (v) => set({ volume: v }),
    // Une vidéo s'ouvre : on coupe SEULEMENT si la radio jouait, et `unduck`
    // ne relance que ce que `duck` a coupé.
    duck(reason = 'video') {
      // `onlineWait` : la radio attend le réseau et repartirait par-dessus.
      if (!s.playing && !s.loading && !onlineWait) return
      ducked.add(reason)
      pause()
    },
    unduck(reason = 'video') {
      if (!ducked.delete(reason) || ducked.size || s.playing) return
      play()
    },
    // Le nœud du spectre, seulement si la station écoutée passe par lui : null
    // sur iPhone (pas de graphe), pour un flux `plain`, ou avant la première
    // lecture. La vue dessine alors le pouls calme.
    analyser: () => (analyserNode && elFor(current()) === cors ? analyserNode : null),
    // Les noms de station et la marque viennent de l'i18n de la page.
    setTranslator(fn) {
      t = fn
      setMetadata()
    },
  }

  poseActions()
  // Les boutons de l'en-tête que ne voit aucun changement d'état : ceux déjà
  // dans la page à la création du moteur, et ceux d'une page arrivée par la
  // navigation sans rechargement (src/softnav.js émet `softnav` une fois l'App
  // montée) — sans quoi l'en-tête neuf montre ▶ pendant que la radio joue.
  reflect()
  win?.addEventListener('softnav', reflect)
  win?.addEventListener('radio:duck', (e) => api.duck(e?.detail || 'video'))
  win?.addEventListener('radio:unduck', (e) => api.unduck(e?.detail || 'video'))
  doc?.addEventListener('click', (e) => {
    const b = e.target?.closest?.('[data-radio-toggle]')
    if (!b) return
    e.preventDefault?.()
    api.toggle()
  })

  return api
}

// Le singleton de l'application, construit au premier usage à partir des vrais
// objets du navigateur — jamais au prérendu ni à l'hydratation (useRadio lit
// alors INITIAL_STATE).
let real = null
function getEngine() {
  if (!real) {
    const nav = navigator
    const base = (import.meta.env && import.meta.env.BASE_URL) || '/'
    real = createEngine({
      doc: document,
      win: window,
      mediaSession: nav.mediaSession ?? null,
      MediaMetadata: typeof MediaMetadata === 'undefined' ? null : MediaMetadata,
      AudioContext: window.AudioContext || window.webkitAudioContext || null,
      fetch: (...a) => window.fetch(...a),
      ua: nav.userAgent,
      platform: nav.platform,
      maxTouchPoints: nav.maxTouchPoints,
      online: () => nav.onLine !== false,
      iconUrl: new URL(`${base}favicon-192.png`, location.href).href,
    })
  }
  return real
}

export const engine = Object.fromEntries(
  ['getState', 'subscribe', 'play', 'pause', 'toggle', 'next', 'prev', 'pick', 'settle', 'setVolume', 'resumeFrom', 'dropResume', 'duck', 'unduck', 'analyser', 'setTranslator'].map(
    (k) => [k, (...a) => getEngine()[k](...a)],
  ),
)
