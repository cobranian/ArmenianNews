// AU BUILD, CE FICHIER EST FILTRÉ À LA VITRINE : le plugin `lightData()` de
// vite.config.js ne laisse passer que les langues que le site bâti sert (fr sur
// le .ch ; en/hy/ru sur le .org), via `newsForLangs` et le `TAB_ORDER`
// (src/newsLangs.js, ré-exporté ci-dessous). Le bundle du .ch ne contient donc aucune dépêche anglaise — c'est
// voulu (−400 Ko de JSON brut), et c'est pourquoi `TAB_ORDER` décide AUSSI de
// ce qui est embarqué, pas seulement de ce qui est affiché.
import news from './data/news.json'

import { TAB_ORDER } from './newsLangs.js'
import { newsArticles } from './newsFeed.js'

export { TAB_ORDER }

// Le fil à plat d'une langue (src/newsFeed.js), sur le news.json allégé de la
// vitrine : la vue news et sa grille « À la une » le lisent.
export function articlesFor(lang) {
  return newsArticles(news, lang)
}
