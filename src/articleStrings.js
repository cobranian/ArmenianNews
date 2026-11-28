// Les chaînes des pages résumé d'un article, par langue.
//
// Module JS PLAT, lu par Node (scripts/lib/article-pages.mjs) : mêmes raisons
// que src/briefStrings.js. `{domain}` et `{rubric}` sont remplacés à l'écriture
// de la page (t() ne sait pas interpoler). `une` et `rubrics` redisent
// `news.une` / `news.rubrics` de i18n.jsx, que Node ne peut pas importer : la
// barre de rubriques de la page statique doit porter les mêmes mots que celle
// de React (test/article-pages.test.mjs les confronte).
export const ARTICLE_STRINGS = {
  fr: {
    readFull: 'Lire l’article complet sur {domain}',
    aiNote: 'Résumé rédigé automatiquement à partir de l’article. Seul l’article original fait foi.',
    originalFr: 'Article original en français',
    originalEn: 'Article original en anglais',
    readAlso: 'À lire aussi en {rubric}',
    crumbs: 'Actualités',
    une: 'À la une',
    rubrics: 'Rubriques',
  },
  de: {
    readFull: 'Den ganzen Artikel auf {domain} lesen',
    aiNote: 'Zusammenfassung, automatisch aus dem Artikel erstellt. Massgebend ist allein der Originalartikel.',
    originalFr: 'Originalartikel auf Französisch',
    originalEn: 'Originalartikel auf Englisch',
    readAlso: 'Mehr in der Rubrik {rubric}',
    crumbs: 'Nachrichten',
    une: 'Schlagzeilen',
    rubrics: 'Rubriken',
  },
  it: {
    readFull: 'Leggi l’articolo completo su {domain}',
    aiNote: 'Riassunto redatto automaticamente a partire dall’articolo. Fa fede solo l’articolo originale.',
    originalFr: 'Articolo originale in francese',
    originalEn: 'Articolo originale in inglese',
    readAlso: 'Da leggere anche in {rubric}',
    crumbs: 'Notizie',
    une: 'In primo piano',
    rubrics: 'Rubriche',
  },
  en: {
    readFull: 'Read the full article on {domain}',
    aiNote: 'Summary written automatically from the article. Only the original article is authoritative.',
    originalFr: 'Original article in French',
    originalEn: 'Original article in English',
    readAlso: 'More in {rubric}',
    crumbs: 'News',
    une: 'Top stories',
    rubrics: 'Sections',
  },
  hy: {
    readFull: 'Կարդալ ամբողջ հոդվածը {domain}-ում',
    aiNote: 'Ամփոփումը ավտոմատ կերպով գրվել է հոդվածի հիման վրա։ Հիմք է միայն բնօրինակ հոդվածը։',
    originalFr: 'Բնօրինակ հոդվածը ֆրանսերենով',
    originalEn: 'Բնօրինակ հոդվածը անգլերենով',
    readAlso: 'Կարդացեք նաև՝ {rubric}',
    crumbs: 'Լուրեր',
    une: 'Գլխավոր լուրեր',
    rubrics: 'Բաժիններ',
  },
  ru: {
    readFull: 'Читать статью полностью на {domain}',
    aiNote: 'Резюме составлено автоматически на основе статьи. Достоверен только оригинал статьи.',
    originalFr: 'Оригинал статьи на французском',
    originalEn: 'Оригинал статьи на английском',
    readAlso: 'Читайте также в рубрике «{rubric}»',
    crumbs: 'Новости',
    une: 'Главное',
    rubrics: 'Рубрики',
  },
  es: {
    readFull: 'Leer el artículo completo en {domain}',
    aiNote: 'Resumen redactado automáticamente a partir del artículo. Solo el artículo original hace fe.',
    originalFr: 'Artículo original en francés',
    originalEn: 'Artículo original en inglés',
    readAlso: 'Más en {rubric}',
    crumbs: 'Noticias',
    une: 'Portada',
    rubrics: 'Secciones',
  },
}
