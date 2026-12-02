import { useEffect } from 'react'
import { useReveal } from './hooks/useReveal.js'
import { useI18n } from './i18n.jsx'
import { SITE_ID } from './site.js'
import { hashId, restoringScroll } from './hashId.js'
import { viewFromPath } from '../sites.config.js'
import { Nav } from './components/Nav.jsx'
import TEASER from 'virtual:culture-teaser'
import VIDEOS from 'virtual:culture-videos'
import ACTU from 'virtual:actu-videos'
import meta from './data/meta.json'
import { articlesFor } from './newsSources.js'
import { pickUne } from './newsFeed.js'
import { UneGrid } from './components/UneGrid.jsx'
import { UpdatedStamp } from './components/UpdatedStamp.jsx'
import { CultureCases } from './components/CultureCases.jsx'
import { pickCultureCases } from './cultureCases.js'
import { VideoStrip } from './components/VideoStrip.jsx'
import { BriefLead } from './components/BriefLead.jsx'
import { contentLang } from './newsLangs.js'
import { Agenda } from './components/Agenda.jsx'
import { SocialSection } from './components/SocialSection.jsx'
import { RadioPage } from './components/RadioPage.jsx'
import { AgendaPage } from './components/AgendaPage.jsx'
import { AboutPage } from './components/AboutPage.jsx'
import { GamesPage } from './components/GamesPage.jsx'
import { NewsPage } from './components/NewsPage.jsx'
import { Footer } from './components/Footer.jsx'

// La vue vient de l'URL, comme la langue — lue une fois au montage. Il n'y a pas
// de routeur client : chaque vue est un fichier HTML distinct, servi par
// Firebase, exactement comme /hy/ et /ru/. Naviguer entre les vues est une
// navigation de document, pas un changement d'état.
export default function App() {
  const { t, lang } = useI18n()
  const view = viewFromPath(SITE_ID, window.location.pathname)
  useReveal(lang)

  // Une arrivée à froid sur /#instagram atterrit en haut : le navigateur cherche
  // la cible pendant que #root est encore vide, renonce, et ne réessaie jamais.
  // On rejoue le hash une fois les sections montées.
  useEffect(() => {
    const id = hashId(window.location.hash)
    if (!id || restoringScroll()) return
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView())
  }, [])

  return (
    // `data-view` n'est pas décoratif : c'est ce que scripts/prerender.mjs lit
    // pour refuser de cuire l'accueil dans le fichier d'une page de vue. Voir la
    // garde de la Task 6, jumelle de celle qui existe déjà sur <html lang>.
    <div key={`${lang}-${view}`} data-view={view}>
      <Nav view={view} />
      {view === 'radio' ? (
        <RadioPage />
      ) : view === 'agenda' ? (
        <AgendaPage />
      ) : view === 'about' ? (
        <AboutPage />
      ) : view === 'games' ? (
        <GamesPage />
      ) : view === 'news' ? (
        <NewsPage />
      ) : (
        // L'accueil « à la RTS » (spec 2026-11-28, § 2, retouches du 28 nov.,
        // vagues 1 et 2) : la une (le h1 de la page, avec l'âge de
        // l'instantané), la brève de/it, la culture en vidéo, l'agenda, les
        // réseaux, puis les quatre cases Culture tout en bas — quatre articles
        // que la bande ne montre pas déjà (src/cultureCases.js). Ni barre des rubriques ni fil par source : les deux
        // vivent sur la vue Actualités (NewsPage), que la une et la nav lient.
        // Plus de héros (la marque vit dans la barre) ni de section Radio (la
        // radio permanente la remplace ; /radio/ garde son lecteur).
        <main>
          <div className="container home-une">
            <UneGrid
              articles={pickUne(articlesFor(lang))}
              heading={t('news.une')}
              as="h1"
              stamp={<UpdatedStamp iso={meta.generatedAt} />}
            />
          </div>
          {/* L'actualité en vidéo (plan 3) : sous la une, puis la Culture dans le lecteur. */}
          <VideoStrip
            id="actu-videos"
            titleKey="actu.videoTitle"
            videos={ACTU[lang] ?? []}
            playlist={[...(ACTU[lang] ?? []), ...(VIDEOS[lang] ?? [])]}
          />
          {/* de/it lisent le fil français : leur brève passe en tête. */}
          {contentLang(lang) !== lang && <BriefLead />}
          <VideoStrip videos={VIDEOS[lang] ?? []} />
          <Agenda />
          <SocialSection />
          <CultureCases items={pickCultureCases(TEASER[lang] ?? [], VIDEOS[lang] ?? [])} />
        </main>
      )}
      <Footer />
    </div>
  )
}
