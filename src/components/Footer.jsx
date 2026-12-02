import { useI18n } from '../i18n.jsx'
import {
  pathFor,
  briefPath,
  culturePath,
  feedPath,
  newsletterAction,
  SITES,
} from '../../sites.config.js'
import { SITE_ID } from '../site.js'
import { SocialLinks } from './SocialLinks.jsx'
import { BRIEF_STRINGS } from '../briefStrings.js'
import { CULTURE_STRINGS } from '../cultureStrings.js'
import { VIEW_SEO } from '../seo.js'
import { KnotMark } from './Ornament.jsx'

const SOURCES = [
  ['Le Courrier d’Erevan', 'https://courrier.am/fr'],
  ['Public Radio of Armenia', 'https://en.armradio.am/'],
  ['Artzakank', 'https://artzakank-echo.ch/'],
  ['ArménieInfo.tv', 'https://armenieinfo.tv/'],
  ['Armenopole', 'https://armenopole.com/armenian/events/switzerland'],
  ['Arméniens de Lausanne', 'https://armeniensdelausanne.ch/#evenements'],
  ['École arménienne de Lausanne', 'https://ecolearmeniennedelausanne.ch/'],
  ['Centre arménien de Genève', 'https://www.centre-armenien-geneve.ch/'],
]

// L'adresse de la vitrine servie (sites.config.js) : le .org a la sienne.
const CONTACT = SITES[SITE_ID].email

export function Footer() {
  const { t, lang } = useI18n()
  // Les trois pages du site, dans la langue de la page — sur les douze pages.
  // Avant l'audit du 21 août 2026, l'accueil portait 264 liens sortants pour
  // DEUX liens vers ses propres pages piliers, et /radio/ ne liait jamais
  // /agenda/ : le PageRank interne restait sur l'accueil. Les libellés sont
  // ceux des <title> des vues (VIEW_SEO), pour que l'ancre dise ce que la page
  // cible annonce à Google.
  const pages = [
    [pathFor(lang, 'home'), t('footer.home')],
    [pathFor(lang, 'news'), VIEW_SEO.news[lang].title],
    [pathFor(lang, 'radio'), VIEW_SEO.radio[lang].title],
    [pathFor(lang, 'agenda'), VIEW_SEO.agenda[lang].title],
    [briefPath(lang), BRIEF_STRINGS[lang].title],
    [culturePath(lang), CULTURE_STRINGS[lang].title],
    [pathFor(lang, 'about'), VIEW_SEO.about[lang].title],
    [pathFor(lang, 'games'), VIEW_SEO.games[lang].title],
    [feedPath(lang), t('footer.rss')],
  ]
  // Une lettre par langue (sites.config.js, `newsletter.lists`) : le
  // formulaire inscrit à celle de la page, et ne paraît que si son compte
  // Buttondown existe.
  // Ni état React ni valeur dépendant de l'heure — le HTML prérendu est
  // hydraté, et un seul écart ferait refaire toute la racine en silence.
  const newsletter = newsletterAction(SITE_ID, lang)
  return (
    <footer className="footer">
      <div className="container">
        <KnotMark />
        <div className="footer__title">{t('site.title')}</div>
        <SocialLinks className="footer__social" />
        {/* Juste sous les comptes : la lettre est un autre moyen de suivre le
            site, elle se range avec eux et non entre les pages et les sources. */}
        {newsletter && (
          <form
            className="footer__newsletter"
            action={newsletter}
            method="post"
            target="_blank"
            rel="noopener"
          >
            <p className="footer__newsletter-title">{t('newsletter.title')}</p>
            <p className="footer__newsletter-note" id="newsletter-note">{t('newsletter.note')}</p>
            <div className="footer__newsletter-row">
              {/* Étiquette lue par les lecteurs d'écran ; à l'œil, le même
                  texte tient dans le champ. */}
              <label className="visually-hidden" htmlFor="newsletter-email">
                {t('newsletter.label')}
              </label>
              <input
                id="newsletter-email"
                type="email"
                name="email"
                required
                autoComplete="email"
                placeholder={t('newsletter.label')}
                aria-describedby="newsletter-note"
              />
              <input type="hidden" name="embed" value="1" />
              <button type="submit">
                {t('newsletter.submit')}
                <span className="visually-hidden"> {t('newsletter.newtab')}</span>
              </button>
            </div>
          </form>
        )}
        <nav className="footer__pages" aria-label={t('footer.pages')}>
          {pages.map(([href, label]) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
        </nav>
        <nav className="footer__sources" aria-label={t('footer.sources')}>
          {SOURCES.map(([label, url]) => (
            <a key={url} href={url} rel="noopener noreferrer">
              {label}
            </a>
          ))}
        </nav>
        {/* The one thing here you can act on, so it carries the apricot — the
            sources are dim, the colophon fainter still. */}
        <p className="footer__contact">
          {t('footer.write')}{' '}
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
        </p>
        <p className="footer__note">{t('footer.built')}</p>
        {/* Les droits, rendus explicites (1er nov. 2026) : sans licence, le
            code et les textes sont déjà « tous droits réservés », mais une
            mention visible simplifie une demande de retrait en cas de copie.
            L'année est celle de la première publication, écrite en dur : une
            année calculée pourrait différer entre le prérendu et la visite,
            et l'hydratation refuserait la page (voir main.jsx). */}
        <p className="footer__note">
          {/* « · » et non « . » : un point latin après « Արմենիա Ինֆո »
              trancherait sur la ponctuation arménienne (« ։ »). */}
          © 2026 {t('site.title')} · {t('footer.rights')}
        </p>

        {/* Politique de confidentialité — un <details>, délibérément.
            Repliée, elle n'encombre pas le pied de page ; dépliée, elle reste
            sur la même URL. Le contenu est dans le DOM même fermé, donc il
            part dans le HTML prérendu et se lit sans JavaScript — ce qui
            compte pour une information légalement due.
            L'ancre #confidentialite la rend partageable par lien. */}
        <details className="privacy" id="confidentialite">
          <summary>{t('privacy.title')}</summary>
          <div className="privacy__body">
            <p>{t('privacy.intro')}</p>

            <h3>{t('privacy.analytics.title')}</h3>
            <p>{t('privacy.analytics.body')}</p>
            <p>{t('privacy.analytics.optout')}</p>

            <h3>{t('privacy.storage.title')}</h3>
            <p>{t('privacy.storage.body')}</p>

            <h3>{t('privacy.games.title')}</h3>
            <p>{t('privacy.games.body')}</p>

            <h3>{t('privacy.newsletter.title')}</h3>
            <p>{t('privacy.newsletter.body')}</p>

            <h3>{t('privacy.content.title')}</h3>
            <p>{t('privacy.content.body')}</p>

            <h3>{t('privacy.rights.title')}</h3>
            <p>{t('privacy.rights.body')}</p>

            <p>
              {t('privacy.contact')} <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
            </p>
          </div>
        </details>
      </div>
    </footer>
  )
}
