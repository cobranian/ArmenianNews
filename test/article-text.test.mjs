// Invariant gardé : le texte d'un article est extrait de la même façon quelle
// que soit la source (WordPress, Inertia, HTML nu), sans bruit de navigation,
// borné à MAX_TEXT, et `null` quand il n'y a rien à résumer. Aucun réseau.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractArticleText, fetchArticle, followableRedirect, isAllowedArticleUrl, isNoResumeUrl, NO_RESUME_HOSTS, FETCH_DEADLINE_MS, MIN_TEXT, MAX_TEXT, NODE_HOSTS } from '../scripts/lib/article-text.mjs'

const para = (n, len = 120) => `Paragraphe ${n} ` + 'x'.repeat(len - 12)

test('wordpress : corps seul, sans nav/aside/footer', () => {
  const ps = [1, 2, 3, 4].map((n) => para(n))
  const html =
    `<html><body><nav><p>${'Menu de navigation '.repeat(5)}</p></nav>` +
    `<article><div class="entry-content">${ps.map((p) => `<p>${p}</p>`).join('')}</div></article>` +
    `<aside><p>${'Publicité latérale '.repeat(5)}</p></aside>` +
    `<footer><p>${'Pied de page légal '.repeat(5)}</p></footer></body></html>`
  const out = extractArticleText(html)
  assert.equal(out, ps.join('\n'))
  assert.ok(!/Menu|Publicité|Pied/.test(out))
})

test('inertia : contenu HTML dans data-page échappé', () => {
  const A = 'Alpha ' + 'a'.repeat(160)
  const B = 'Beta ' + 'b'.repeat(160)
  const json = JSON.stringify({ props: { article: { title: 'T', content: `<p>${A}</p><p>${B}</p>` } } })
  const esc = json.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const html = `<html><body><div id="app" data-page="${esc}"></div></body></html>`
  const out = extractArticleText(html)
  assert.equal(out, `${A}\n${B}`)
  assert.ok(!/</.test(out))
})

test('fallback p : <p> directs dans body, les courts sont ignorés', () => {
  const ps = [1, 2, 3, 4, 5].map((n) => para(n))
  const html = `<html><body><p>Partager</p>${ps.map((p) => `<p>${p}</p>`).join('')}<p>Lire aussi</p></body></html>`
  assert.equal(extractArticleText(html), ps.join('\n'))
})

test('trop court : null', () => {
  const p = `<p>${'y'.repeat(30)}</p>`
  const html = `<html><body>${p}${p}${p}</body></html>`
  assert.equal(extractArticleText(html), null)
})

test('tronqué à MAX_TEXT', () => {
  const html = `<body>${Array.from({ length: 100 }, (_, i) => `<p>${para(i, 200)}</p>`).join('')}</body>`
  const out = extractArticleText(html)
  assert.ok(out.length <= MAX_TEXT)
  assert.ok(out.length >= MIN_TEXT)
})

test('fetchArticle route selon l’hôte', async () => {
  const calls = []
  const deps = {
    fetchTextNode: async (...a) => (calls.push(['node', ...a]), '<html/>'),
    fetchText: async (...a) => (calls.push(['text', ...a]), '<html/>'),
  }
  await fetchArticle('https://armenpress.am/fr/article/1', deps)
  await fetchArticle('https://www.armenews.com/x', deps)
  // L'échéance de 20 s descend jusqu'au client des deux chemins (socket détruite).
  assert.deepEqual(calls[0], ['node', 'armenpress.am', '/fr/article/1', { deadline: FETCH_DEADLINE_MS }])
  assert.deepEqual(calls[1], [
    'text', 'https://www.armenews.com/x',
    { redirect: 'manual', timeout: FETCH_DEADLINE_MS, retries: 1, deadline: FETCH_DEADLINE_MS },
  ])
  assert.ok(NODE_HOSTS.has('med.news.am'))
})

test('isAllowedArticleUrl : domaines des sources seulement', () => {
  for (const u of ['https://armenpress.am/fr/article/1', 'https://www.armenews.com/x', 'https://hy.armradio.am/a'])
    assert.equal(isAllowedArticleUrl(u), true, u)
  for (const u of [
    'http://armenews.com/x',
    'https://169.254.169.254/latest',
    'https://localhost/x',
    'https://[::1]/x',
    'https://evil.example/x',
    'https://armenews.com.evil.example/x',
    'https://armenews.com:8443/x',
    'https://user:pw@armenews.com/x',
    'pas une url',
  ])
    assert.equal(isAllowedArticleUrl(u), false, u)
})

test('fetchArticle refuse une URL non admise sans rien appeler', async () => {
  let n = 0
  const deps = { fetchTextNode: async () => n++, fetchText: async () => n++ }
  await assert.rejects(fetchArticle('https://169.254.169.254/latest', deps), /URL refusée/)
  assert.equal(n, 0)
})

test('fetchArticle : www. ôté pour NODE_HOSTS seulement, hôte d’origine conservé', async () => {
  const calls = []
  const deps = { fetchTextNode: async (...a) => (calls.push(a), ''), fetchText: async () => '' }
  await fetchArticle('https://www.armenpress.am/x', deps)
  assert.deepEqual(calls[0].slice(0, 2), ['www.armenpress.am', '/x'])
})

// Le client coupe lui-même la socket (test/http-deadline.test.mjs) ; ici, un
// client qui ne rend jamais la main est rattrapé par le filet, à deadline + 1 s.
test('fetchArticle : délai global, même si le client ne rend jamais la main', async () => {
  assert.equal(FETCH_DEADLINE_MS, 20000)
  const never = () => new Promise(() => {})
  const deps = { fetchTextNode: never, fetchText: never }
  const t0 = Date.now()
  await assert.rejects(fetchArticle('https://www.armenews.com/x', deps, { deadlineMs: 30 }), /délai/)
  await assert.rejects(fetchArticle('https://armenpress.am/x', deps, { deadlineMs: 30 }), /délai/)
  assert.ok(Date.now() - t0 < 4000)
})

test('fetchArticle : une page à temps passe le délai', async () => {
  const deps = { fetchTextNode: async () => 'a', fetchText: async () => 'b' }
  assert.equal(await fetchArticle('https://www.armenews.com/x', deps, { deadlineMs: 1000 }), 'b')
})

test('NO_RESUME_HOSTS : domaine et sous-domaines, rien d’autre', () => {
  assert.deepEqual(NO_RESUME_HOSTS, ['thecaliforniacourier.com'])
  assert.equal(isNoResumeUrl('https://thecaliforniacourier.com/a'), true)
  assert.equal(isNoResumeUrl('https://www.thecaliforniacourier.com/a'), true)
  assert.equal(isNoResumeUrl('https://notthecaliforniacourier.com/a'), false)
  assert.equal(isNoResumeUrl('https://armenews.com/a'), false)
  assert.equal(isNoResumeUrl('pas une url'), false)
})

test('followableRedirect : même hôte, même numéro, http passé en https ; sinon null', () => {
  const st = 'https://style.news.am/eng/news/117348/'
  assert.equal(
    followableRedirect(st, 'http://style.news.am/eng/news/117348/monica.html'),
    'https://style.news.am/eng/news/117348/monica.html',
  )
  assert.equal(followableRedirect('https://civilnet.am/ru/news/1015692', 'https://civilnet.am/ru/video/1015692'),
    'https://civilnet.am/ru/video/1015692')
  assert.equal(followableRedirect('https://civilnet.am/ru/news/1015692', '/ru/video/1015692'),
    'https://civilnet.am/ru/video/1015692')
  // Un en-tête UTF-8 lu en latin1 par Node : demandé tel quel, l'hôte redirige encore.
  assert.equal(followableRedirect(st, Buffer.from('http://style.news.am/eng/news/117348/“a-€420000-joke”.html', 'utf8').toString('latin1')),
    new URL('https://style.news.am/eng/news/117348/“a-€420000-joke”.html').href)
  // Article retiré → page générique, autre article, autre hôte, rien, boucle.
  assert.equal(followableRedirect(st, 'https://style.news.am/'), null)
  assert.equal(followableRedirect(st, 'https://style.news.am/eng/news/117349/'), null)
  assert.equal(followableRedirect(st, 'https://news.am/eng/news/117348/'), null)
  assert.equal(followableRedirect(st, 'https://evil.example/117348'), null)
  assert.equal(followableRedirect(st, 'http://169.254.169.254/117348'), null)
  assert.equal(followableRedirect(st, null), null)
  assert.equal(followableRedirect(st, st), null)
  assert.equal(followableRedirect('https://www.armenews.com/x', 'https://www.armenews.com/y'), null)
})

test('fetchArticle suit UNE redirection vers le même article, pas deux', async () => {
  const redirect = (location) => Object.assign(new Error('HTTP 301'), { status: 301, location })
  const routes = {
    '/ru/news/1015692': () => { throw redirect('https://civilnet.am/ru/video/1015692') },
    '/ru/video/1015692': () => '<html>ok</html>',
    '/ru/a/55555': () => { throw redirect('/ru/b/55555') },
    '/ru/b/55555': () => { throw redirect('/ru/c/55555') },
    '/ru/c/55555': () => '<html>trop loin</html>',
  }
  const calls = []
  const deps = {
    fetchTextNode: async (host, path) => (calls.push(path), routes[path]()),
    fetchText: async () => '<html/>',
  }
  assert.equal(await fetchArticle('https://civilnet.am/ru/news/1015692', deps), '<html>ok</html>')
  assert.deepEqual(calls, ['/ru/news/1015692', '/ru/video/1015692'])
  calls.length = 0
  await assert.rejects(fetchArticle('https://civilnet.am/ru/a/55555', deps), /301/)
  assert.deepEqual(calls, ['/ru/a/55555', '/ru/b/55555'])
})
