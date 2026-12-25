// Google Search Console (scripts/lib/gsc.mjs) : les propriétés sont de
// DOMAINE (sc-domain:), l'assertion JWT est signée sans dépendance, et le
// pas est branché après IndexNow, sans pouvoir faire échouer le déploiement.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { generateKeyPairSync, createVerify } from 'node:crypto'
import { siteProperty, submitUrl, parseServiceAccount, jwtAssertion, GSC_SCOPE, TOKEN_URL, inspectBody, inspectionState, sitemapUrls } from '../scripts/lib/gsc.mjs'
import { checkIndexing, checkIndexCoverage } from '../scripts/lib/publication-check.mjs'

test('propriétés de domaine, sitemap désigné par son URL complète', () => {
  assert.equal(siteProperty('https://armenieinfo.ch'), 'sc-domain:armenieinfo.ch')
  assert.equal(
    submitUrl('https://armenianews.org'),
    'https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aarmenianews.org/sitemaps/https%3A%2F%2Farmenianews.org%2Fsitemap.xml',
  )
})

test('secret absent → null (pas sauté) ; secret incomplet → erreur', () => {
  assert.equal(parseServiceAccount(undefined), null)
  assert.equal(parseServiceAccount('  '), null)
  assert.throws(() => parseServiceAccount('{"client_email":"x"}'), /incomplète/)
})

// F303 : le message part dans l'issue publique du tableau de bord. Un secret
// mal formé (autre clé collée au mauvais endroit) n'y doit laisser aucun morceau.
test('secret illisible → message générique, sans rien de l\'entrée', () => {
  for (const brut of ['ghp_SECRETfragment123', '{"private_key":"MIIEvSECRET', 'null', '42']) {
    assert.throws(() => parseServiceAccount(brut), (e) => {
      assert.match(e.message, /illisible/)
      assert.ok(!/SECRET|ghp_|MIIE/.test(e.message), e.message)
      return true
    })
  }
})

test('assertion JWT RS256 vérifiable, bons scope et audience', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const sa = { client_email: 'gsc@p.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }
  const jwt = jwtAssertion(sa, 1000)
  const [h, c, s] = jwt.split('.')
  assert.ok(createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, Buffer.from(s, 'base64url')))
  const claims = JSON.parse(Buffer.from(c, 'base64url').toString())
  assert.deepEqual(claims, { iss: sa.client_email, scope: GSC_SCOPE, aud: TOKEN_URL, iat: 1000, exp: 4600 })
})

test('hourly.yml : Google après IndexNow, même écart, secret seulement à cette étape', () => {
  const y = readFileSync('.github/workflows/hourly.yml', 'utf8').replace(/\r\n/g, '\n')
  const i = y.indexOf('IndexNow — soumettre les pages nouvelles')
  const g = y.indexOf('Google — renvoyer les sitemaps changés')
  assert.ok(i > 0 && g > i)
  assert.match(y.slice(g), /^[^\n]*\n\s*if: always\(\) && \(steps\.firebase\.outcome == 'success' \|\| steps\.vps\.outcome == 'success'\) && steps\.probe\.outcome != 'failure'\n\s*env:\n\s*GSC_SERVICE_ACCOUNT: \$\{\{ secrets\.GSC_SERVICE_ACCOUNT \}\}\n\s*run: node scripts\/gsc-sitemaps\.mjs --since "\$RUNNER_TEMP\/sitemaps-avant"/)
  assert.equal(y.match(/GSC_SERVICE_ACCOUNT: \$\{\{/g).length, 1)
})

test('tableau de bord : Google non branché, accès vérifié, accès refusé', () => {
  assert.equal(checkIndexing({ google: null }).find((r) => r.key === 'idx-google-off').level, 'faire')
  const ok = checkIndexing({ google: [{ site: 'ch', ok: true, lastSubmitted: '2026-11-02T21:30:00Z' }] })
  assert.match(ok.find((r) => r.key === 'idx-google-ch').text, /accès vérifié.*2026-11-02 21:30/)
  const ko = checkIndexing({ google: [{ site: 'org', ok: false, error: 'accès refusé à la propriété (HTTP 403)' }] })
  assert.equal(ko.find((r) => r.key === 'idx-google-org-ko').level, 'faire')
})

test('social-check.yml : la clé Google n’entre que dans l’étape qui mesure', () => {
  const y = readFileSync('.github/workflows/social-check.yml', 'utf8').replace(/\r\n/g, '\n')
  const m = y.indexOf('- name: Mesurer')
  const next = y.indexOf('- name:', m + 5)
  assert.ok(y.slice(m, next).includes('GSC_SERVICE_ACCOUNT: ${{ secrets.GSC_SERVICE_ACCOUNT }}'))
  assert.equal(y.match(/secrets\.GSC_SERVICE_ACCOUNT/g).length, 1)
})

// L'index réel (API d'inspection) : une brève datée hors de l'index est
// courante, une autre page est une alerte ; une brève trop récente n'est pas
// jugée ; une mesure ratée ne se fait pas passer pour un index complet.
test('inspection : corps de la requête, verdict, URL du sitemap', () => {
  assert.deepEqual(inspectBody('https://armenieinfo.ch', 'https://armenieinfo.ch/radio/'), {
    inspectionUrl: 'https://armenieinfo.ch/radio/',
    siteUrl: 'sc-domain:armenieinfo.ch',
  })
  assert.deepEqual(inspectionState({ inspectionResult: { indexStatusResult: { verdict: 'PASS', coverageState: 'Submitted and indexed' } } }), { indexed: true, state: 'Submitted and indexed' })
  assert.equal(inspectionState({ inspectionResult: { indexStatusResult: { verdict: 'NEUTRAL', coverageState: 'Crawled - currently not indexed' } } }).indexed, false)
  assert.equal(inspectionState({}).indexed, false)
  assert.deepEqual(sitemapUrls('<urlset><url><loc>https://a.ch/</loc></url><url><loc> https://a.ch/x/?a=1&amp;b=2 </loc></url></urlset>'), ['https://a.ch/', 'https://a.ch/x/?a=1&b=2'])
})

test('tableau de bord : pages hors de l’index, brèves à part', () => {
  const now = new Date('2026-12-23T14:00:00Z')
  assert.deepEqual(checkIndexCoverage(null, now), [])
  const full = checkIndexCoverage([{ site: 'ch', total: 439, missing: [] }], now)
  assert.equal(full.length, 1)
  assert.equal(full[0].level, 'ok')
  assert.match(full[0].text, /439 pages indexées sur 439/)
  const rows = checkIndexCoverage(
    [
      {
        site: 'org',
        total: 588,
        missing: [
          { url: 'https://armenianews.org/ru/culture/khatchkar/', state: 'Discovered - currently not indexed' },
          { url: 'https://armenianews.org/brief/2026-11-14/', state: 'Discovered - currently not indexed' },
          { url: 'https://armenianews.org/hy/brief/2026-12-22/', state: 'URL is unknown to Google' },
        ],
      },
    ],
    now,
  )
  const sum = rows.find((r) => r.key === 'idx-cover-org')
  assert.equal(sum.level, 'info')
  assert.match(sum.text, /585 pages indexées sur 588 au sitemap — 1 brève\(s\) datée\(s\).*1 brève\(s\) trop récente/)
  const miss = rows.find((r) => r.key === 'idx-missing-org')
  assert.equal(miss.level, 'faire')
  assert.match(miss.text, /1 page\(s\) importante\(s\).*`\/ru\/culture\/khatchkar\/`/)
  assert.doesNotMatch(miss.text, /brief/)
  // Seules des brèves manquent : aucune alerte.
  const briefsOnly = checkIndexCoverage([{ site: 'ch', total: 10, missing: [{ url: 'https://armenieinfo.ch/breve/2026-11-19/', state: 'x' }] }], now)
  assert.equal(briefsOnly.some((r) => r.level === 'faire'), false)
  // Mesure ratée : une ligne d'information, pas un index « complet ».
  const ko = checkIndexCoverage([{ site: 'ch', error: 'quota du jour atteint' }], now)
  assert.equal(ko[0].level, 'info')
  assert.match(ko[0].text, /non mesurée.*quota/)
})
