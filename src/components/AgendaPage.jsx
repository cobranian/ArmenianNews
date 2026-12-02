import { useMemo } from 'react'
import { useI18n } from '../i18n.jsx'
import { pathFor, agendaCountryPath } from '../../sites.config.js'
import { worldCountryKey, countryLabel, countryFlag, placeLabel, COUNTRIES } from '../worldPlace.js'
import { evenementsAVenir, eventAnchor, PAYS_INDEX_MIN } from '../agendaEvents.js'
import { agendaJsonLd } from '../jsonld.js'
import { useClientClock } from '../useClientNow.js'
import { VIEW_SEO } from '../seo.js'
import { Agenda } from './Agenda.jsx'
import { SectionHead } from './SectionHead.jsx'
import agenda from '../data/agenda.json'

// La vue /agenda : sous le titre, aussitôt, le carrousel de l'accueil (Agenda :
// un pays à la fois, sélecteur, visionneuse, résumés — sans son en-tête), puis
// l'introduction et le compte, puis la liste COMPLÈTE, groupée par pays, sous
// son propre titre. Ce ne sont pas les mêmes événements deux
// fois à la suite : le carrousel n'en montre qu'un pays, la liste les montre
// tous — et c'est la liste qui distingue cette page de l'accueil (avec
// l'introduction et le canonical propre à chacune).
//
// Un seul graphe `Event` : celui de cette page (agendaJsonLd, plus bas). Le
// carrousel n'en pose aucun — sur l'accueil, c'est le plugin du build qui
// l'écrit dans le <head>, et `stripAgendaLd` le retire des pages dérivées.
export function AgendaPage() {
  const { t, lang, formatDate } = useI18n()
  // L'heure du prérendu au premier rendu, la réelle au montage : un événement
  // passé entre les deux changerait la liste, donc l'hydratation (renderClock.js).
  // Et le fuseau : l'heure murale « 23:00 » n'est pas le même instant pour le
  // prérendu (UTC) et pour un lecteur à Genève.
  const { now, tz } = useClientClock(60 * 60 * 1000)

  const { total, parPays } = useMemo(() => {
    const tous = [...(agenda.switzerland || []), ...(agenda.world || [])]
    // Champs complets, dédoublonnage par URL, puis le passé écarté — le filtre
    // vit dans src/agendaEvents.js parce que le plugin de l'accueil
    // (vite.config.js) et `npm run check` doivent appliquer le MÊME. Le filtrer
    // ici « à la main » est exactement ce qui avait laissé passer, sur cette
    // page-ci, un événement sans date : rendu avec un <time> vide, compté dans
    // le total, mais absent du balisage.
    const frais = evenementsAVenir(tous, now, tz)
    const groupes = new Map()
    for (const ev of frais) {
      const cle = worldCountryKey(ev)
      if (!groupes.has(cle)) groupes.set(cle, [])
      groupes.get(cle).push(ev)
    }
    const parPays = [...groupes.entries()].sort((a, b) =>
      countryLabel(a[0], lang).localeCompare(countryLabel(b[0], lang), lang),
    )
    return { total: frais.length, parPays }
  }, [lang, now, tz])

  return (
    <main className="viewpage">
      <div className="container">
        <h1 className="viewpage__title">{t('agenda.page.h1')}</h1>
      </div>

      {/* Le carrousel tout de suite sous le titre, sans son en-tête (il
          doublerait le h1) ; ni lien vers soi-même, ni visionneuse ouverte par
          l'ancre : ici, /agenda/#e-… mène à l'événement de la liste (App
          rejoue l'ancre). */}
      <Agenda more={false} fromHash={false} head={false} />

      <section className="agenda-all">
        <div className="container agenda-all__head">
          <p className="viewpage__intro">{t('agenda.page.intro')}</p>
          <p className="viewpage__count">
            {total} {t('agenda.page.count')}
          </p>
          <SectionHead title={t('agenda.more')} />
        </div>
        {parPays.map(([cle, evs]) => (
          <section className="section" id={cle} key={cle}>
            <div className="container">
              <h3 className="section__title">
                <span aria-hidden="true">{countryFlag(cle)}</span>{' '}
                {/* Le lien vers la page du pays, seulement si elle est
                    indexable : même seuil que le build (PAYS_INDEX_MIN). La
                    règle est monotone, donc un lien rendu après le build vise
                    toujours une page bâtie — voir src/agendaEvents.js. */}
                {COUNTRIES[cle] && evs.length >= PAYS_INDEX_MIN ? (
                  <a href={agendaCountryPath(lang, cle)}>{countryLabel(cle, lang)}</a>
                ) : (
                  countryLabel(cle, lang)
                )}
              </h3>
              <ul className="agenda-list">
                {evs.map((ev) => (
                  // Une ancre par événement (eventAnchor, src/agendaEvents.js) :
                  // /agenda/#e-… mène droit à lui. Les partages, eux, visent
                  // l'accueil, qui ouvre la visionneuse (Agenda.jsx).
                  <li key={ev.url} id={eventAnchor(ev)}>
                    {/* Toute date passe par les formateurs du contexte : Intl ne
                        résout pas hy-AM dans un navigateur. `formatDate` prend la
                        chaîne ISO telle quelle — PAS un objet Date (voir sa
                        signature dans i18n.jsx : `formatDate = (iso) => …`). */}
                    <time className="agenda-list__date" dateTime={ev.date}>
                      {formatDate(ev.date)}
                    </time>
                    <h4 className="agenda-list__title">
                      <a href={ev.url} rel="noopener noreferrer">
                        {ev.title}
                      </a>
                    </h4>
                    <p className="agenda-list__where">{placeLabel(ev.location, lang)}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ))}
      </section>

      <div className="container">
        <p className="viewpage__back">
          <a href={pathFor(lang, 'home')}>{t('agenda.page.home')}</a>
        </p>
        {/* Le pont agenda ⇄ radio — voir RadioPage.jsx, même raison. */}
        <p className="viewpage__also">
          {t('viewpage.also')}{' '}
          <a href={pathFor(lang, 'radio')}>{VIEW_SEO.radio[lang].title}</a>
        </p>
      </div>

      {/* Le SEUL balisage du projet qui produise un résultat enrichi visible
          dans Google. Réutilise `parPays`, déjà dédoublonné par URL et filtré
          aux événements à venir — jamais une seconde liste qui pourrait
          diverger de ce que la page affiche réellement. Le plugin Vite
          (vite.config.js) pose son propre @graph hors des sentinelles et
          `stripAgendaLd` le retire de cette page (voir
          scripts/lib/agenda-ld.mjs) : deux graphes dupliqueraient les
          entités. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: agendaJsonLd(
            lang,
            parPays.flatMap(([, e]) => e),
            now,
            tz,
          ),
        }}
      />
    </main>
  )
}
