// Minimal fetch helper with a self-identifying UA and retries.
import https from 'node:https'

// The UA must NOT claim a versioned browser ("Chrome/124.0"…), and this is the
// single most expensive line of the scrapers. From 9 September 2026, Cloudflare
// answers 403 on armenpress.am, civilnet.am and every news.am host to any UA
// that says "Chrome" without Chrome's TLS fingerprint — which Node never has,
// undici or node:https alike. The same UA also drew intermittent 403s from the
// ArmRadio Worker (workers.dev sits behind Cloudflare too), from the CI's
// datacenter IPs only. A UA that claims no browser passes on all eleven hosts
// of this repo, each through the client its module uses (measured 22 September
// 2026). It does NOT lift the undici/node:https split below: with this UA,
// undici still gets 403 on the three Cloudflare hosts and node:https 200.
//
// Nothing else guards this: a browser UA passes lint, tests and build, and
// backfillSections then re-serves the previous snapshot over every 403. The
// site showed thirteen days of frozen wires before a reader noticed.
// test/http-ua.test.mjs pins the rule.
export const UA = 'Mozilla/5.0 (compatible; ArmenieInfo/1.0; +https://armenieinfo.ch)'

// Bornes par défaut de TOUTE lecture (revue de sécurité du 5 déc. 2026, F6/F20).
// Sans elles, un seul hôte scrapé qui distille ses octets, ou qui sert un corps
// sans fin, gelait le snapshot entier : les sources passent l'une après
// l'autre, et le délai `timeout` ne couvre que les en-têtes (fetch) ou
// l'inactivité de la socket (node:https).
//
// MAX_BODY_BYTES : la plus grosse réponse légitime mesurée est le sitemap du
// Courrier (~0,9 Mo, 5 déc. 2026) ; une réponse WordPress `_embed` pèse ~2,4 Mo.
// 20 Mo laisse dix fois la marge. Au-delà : échec net, pas de nouvel essai.
//
// DEFAULT_DEADLINE_MS : l'échéance de l'appel ENTIER (essais compris) quand
// l'appelant n'en donne pas. Jamais plus courte que les essais qu'autorise déjà
// `timeout` (courrier passe 45 s par essai) : seule la lecture sans fin est
// coupée, un hôte lent mais honnête garde le temps qu'il avait.
export const MAX_BODY_BYTES = 20 * 1024 * 1024
export const DEFAULT_DEADLINE_MS = 90000
export const defaultDeadline = (retries, timeout) => Math.max(DEFAULT_DEADLINE_MS, (retries + 1) * timeout + 5000)

// Lit le corps d'une réponse fetch en s'arrêtant à `max` octets. Rend un
// Buffer. Au-delà : erreur `final` (un corps trop gros ne rapetisse pas au
// second essai) et le flux est annulé, la socket libérée.
export async function readCapped(res, max = MAX_BODY_BYTES, url = '') {
  const tooBig = () => Object.assign(new Error(`body over ${max} bytes for ${url}`), { final: true, tooBig: true })
  const len = Number(res.headers?.get?.('content-length'))
  if (Number.isFinite(len) && len > max) {
    await res.body?.cancel().catch(() => {})
    throw tooBig()
  }
  if (!res.body) return Buffer.alloc(0)
  const reader = res.body.getReader()
  const chunks = []
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    n += value.byteLength
    if (n > max) {
      await reader.cancel().catch(() => {})
      throw tooBig()
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}

// Why a 4xx happened, in the error itself. « HTTP 403 for <url> » is what the
// CI log said for two weeks of ArmRadio failures, and it cannot tell a
// Cloudflare challenge (`cf-mitigated: challenge`) from an upstream WAF or a
// Worker error — three different fixes. Headers plus the first bytes of the
// body, tags stripped, are enough to tell them apart from the log alone.
async function describe(res) {
  const hdr = ['cf-mitigated', 'server', 'cf-ray']
    .map((h) => (res.headers.get(h) ? `${h}=${res.headers.get(h)}` : null))
    .filter(Boolean)
    .join(' ')
  let body = ''
  try {
    // Plafonné lui aussi : une page d'erreur n'a pas à être lue en entier.
    body = new TextDecoder().decode(await readCapped(res, 64 * 1024))
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160)
  } catch {
    /* a body we cannot read is not worth a second failure */
  }
  return ` [${hdr}${body ? ` « ${body} »` : ''}]`
}

// `timeout` ne couvre que l'attente des en-têtes, à chaque essai. `deadline`
// (ms) borne l'appel ENTIER, lecture du corps et essais compris : un hôte qui
// distille ses octets est coupé net, et rien n'est retenté après. Absente, elle
// vaut defaultDeadline(retries, timeout) — jamais « pas d'échéance ». Le corps
// est plafonné à `maxBytes`.
export async function fetchText(url, { retries = 2, timeout = 20000, redirect = 'follow', deadline, maxBytes = MAX_BODY_BYTES } = {}) {
  const overall = AbortSignal.timeout(deadline ?? defaultDeadline(retries, timeout))
  let lastErr
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeout)
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'fr,en;q=0.8,hy;q=0.5',
        },
        signal: AbortSignal.any([ctrl.signal, overall]),
        redirect,
      })
      clearTimeout(timer)
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status} for ${url}${await describe(res)}`)
        err.status = res.status
        err.location = res.headers.get('location')
        // Une redirection ne change pas à la seconde tentative.
        if (err.location) throw Object.assign(err, { final: true })
        throw err
      }
      // TextDecoder retire le BOM, comme res.text() le faisait.
      return new TextDecoder().decode(await readCapped(res, maxBytes, url))
    } catch (err) {
      clearTimeout(timer)
      lastErr = err
      if (err.final) throw err
      if (overall.aborted) throw new Error(`deadline for ${url}`)
      if (attempt < retries) await new Promise((r) => setTimeout(r, 600 * (attempt + 1)))
    }
  }
  throw lastErr
}

// Same GET, over node:https instead of fetch — and that difference is the whole
// point, not a style preference.
//
// Two sources here answer **403 to Node's global fetch (undici)** and **200 to
// node:https**: armenpress.am's rubric pages and every civilnet.am page. Same
// machine, same OpenSSL TLS, same HTTP/1.1, any headers — header names, casing,
// Accept*, and sec-fetch-* were ruled out one at a time on armenpress; only the
// client itself predicts the 403. Both sit behind Cloudflare, which is the most
// likely reason (a TLS/HTTP fingerprint check). They filter on User-Agent too,
// but the other way round from what one expects: a *browser* UA is what gets
// blocked (see UA above). news.am's four hosts joined them in September 2026.
//
// Moving either caller to fetchText 403s every page, and the empty result is
// then silently backfilled from the previous snapshot — it reads as "the site
// went quiet", not as a scraper failure. Do not "simplify" it away.
//
// `timeout` est un délai d'INACTIVITÉ de la socket : un hôte qui envoie un octet
// toutes les quelques secondes ne le déclenche jamais. `deadline` (ms) borne la
// requête entière, essais compris : à l'échéance la socket est détruite, et rien
// n'est retenté. Absente, elle vaut defaultDeadline(retries, timeout). Le corps
// est plafonné à `maxBytes` octets (socket détruite au-delà, sans nouvel essai).
// `request` n'existe que pour les tests (serveur local en http).
export function fetchTextNode(host, path, { retries = 2, timeout = 20000, deadline, maxBytes = MAX_BODY_BYTES, request = https.request } = {}) {
  const end = Date.now() + (deadline ?? defaultDeadline(retries, timeout))
  return new Promise((resolve, reject) => {
    let timer = null
    let expired = false
    let settled = false
    const finish = (fn, v) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn(v)
    }
    const req = request(
      { host, path, method: 'GET', headers: { 'User-Agent': UA, Accept: '*/*' }, timeout },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume()
          const err = new Error(`HTTP ${res.statusCode} for ${path}`)
          err.status = res.statusCode
          err.location = res.headers?.location ?? null
          return finish(reject, err)
        }
        const chunks = []
        let n = 0
        res.on('data', (c) => {
          n += c.length
          if (n > maxBytes) {
            // Rejeté ICI, avant la destruction : un corps déjà reçu en entier
            // émettrait sinon 'end' et passerait pour une réponse complète.
            const err = new Error(`body over ${maxBytes} bytes for ${path}`)
            finish(reject, err)
            req.destroy(err)
            return
          }
          chunks.push(c)
        })
        // Décodé une fois à la fin : un caractère UTF-8 coupé entre deux
        // morceaux ne se casse pas (setEncoding le garantissait aussi).
        res.on('end', () => finish(resolve, Buffer.concat(chunks).toString('utf8')))
        // Une socket détruite en plein corps émet sur la RÉPONSE : sans écouteur,
        // l'échéance ferait planter le processus.
        res.on('error', onError)
        res.on('aborted', () => onError(new Error(`aborted for ${path}`)))
      },
    )
    timer = setTimeout(() => {
      expired = true
      req.destroy(new Error(`deadline for ${path}`))
    }, Math.max(0, end - Date.now()))
    const onError = async (err) => {
      if (settled) return
      if (expired) return finish(reject, new Error(`deadline for ${path}`))
      const left = end - Date.now()
      if (retries > 0 && left > 600) {
        settled = true
        clearTimeout(timer)
        await new Promise((r) => setTimeout(r, 600))
        try {
          resolve(await fetchTextNode(host, path, { retries: retries - 1, timeout, deadline: Math.max(1, end - Date.now()), maxBytes, request }))
        } catch (e) {
          reject(e)
        }
      } else finish(reject, err)
    }
    req.on('timeout', () => req.destroy(new Error(`timeout for ${path}`)))
    req.on('error', onError)
    req.end()
  })
}
