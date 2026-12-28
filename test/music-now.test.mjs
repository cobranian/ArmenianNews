import test from 'node:test'
import assert from 'node:assert/strict'
import { KEY, FRESH_MS, readNow, writeNow, ytOf, nextPlayable, coverOf, consented, withReprise, readReprise, queueFrom, fromSister, onTestHost } from '../src/music/musicNow.js'
import { fold, findArtist, pickDays } from '../src/music/musicUne.js'
import { MUSIC_STRINGS } from '../src/music/musicStrings.js'

const memory = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }
}
const song = (key, yt) => ({ key, title: key, artist: 'A', slug: 'a', cover: 'yt', links: yt ? { youtube: yt } : { spotify: 'x' } })

test('music-now : écrit puis relu, périmé au-delà de FRESH_MS', () => {
  const store = memory()
  writeNow({ name: 'File', i: 1, pos: 42, playing: true, songs: [song('a/0', 'aaaaaaaaaaa'), song('a/1', 'bbbbbbbbbbb')] }, { store, now: 1000 })
  const s = readNow({ store, now: 2000 })
  assert.equal(s.i, 1)
  assert.equal(s.pos, 42)
  assert.equal(readNow({ store, now: 1000 + FRESH_MS + 1 }), null)
  writeNow(null, { store })
  assert.equal(store.getItem(KEY), null)
  assert.equal(consented({ store }), false)
  store.setItem('music-embeds', 'yes')
  assert.equal(consented({ store }), true)
})

test('music-now : un contenu abîmé ou étranger est refusé', () => {
  const store = memory()
  for (const bad of ['{', '{"v":2}', JSON.stringify({ v: 1, at: 5, i: 3, songs: [] }), JSON.stringify({ v: 1, at: 5, i: 0, songs: [{ key: 1 }] })]) {
    store.setItem(KEY, bad)
    assert.equal(readNow({ store, now: 6 }), null)
  }
})

test('music-now : seules les chansons à vidéo YouTube valide sont jouables', () => {
  assert.equal(ytOf(song('k', 'dQw4w9WgXcQ')), 'dQw4w9WgXcQ')
  assert.equal(ytOf(song('k', 'x"onload=')), null)
  assert.equal(ytOf(song('k', null)), null)
  const songs = [song('0', null), song('1', 'aaaaaaaaaaa'), song('2', null), song('3', 'bbbbbbbbbbb')]
  assert.equal(nextPlayable(songs, 0), 1)
  assert.equal(nextPlayable(songs, 2), 3)
  assert.equal(nextPlayable(songs, 4), -1)
  assert.equal(nextPlayable(songs, 2, -1), 1)
  assert.equal(coverOf(songs[1]), 'https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg')
  assert.equal(coverOf({ cover: 'javascript:alert(1)', links: {} }), null)
})

test('music-une : un artiste n\'est reconnu que cité en entier, le nom le plus long gagne', () => {
  const names = [['Djivan Gasparyan', 'djivan-gasparyan'], ['Djivan Gasparyan Jr', 'djivan-gasparyan-jr'], ['Sirusho', 'sirusho']]
  assert.equal(fold('Érévan : l\'été'), ' erevan l ete ')
  assert.equal(findArtist('Concert de Djivan Gasparyan à Genève', names).slug, 'djivan-gasparyan')
  assert.equal(findArtist('Djivan Gasparyan Jr. en tournée', names).slug, 'djivan-gasparyan-jr')
  assert.equal(findArtist('Les Gasparyan de Lyon', names), null)
  assert.equal(findArtist('Djivan Gasparyants', names), null)
})

test('music-une : ce jour-là, sinon la semaine', () => {
  const artists = { a: ['A', 'https://x/a.jpg'], b: ['B', ''] }
  const jour = { '12-20': [['a', 'b', 1950]], '12-23': [['b', 'd', 2000]], '12-24': [['inconnu', 'b', 1900]] }
  const today = pickDays(jour, artists, new Date(2026, 11, 20))
  assert.deepEqual(today.map((x) => [x.slug, x.today, x.ago]), [['a', true, 76]])
  const week = pickDays(jour, artists, new Date(2026, 11, 21))
  assert.deepEqual(week.map((x) => [x.slug, x.today, x.kind]), [['b', false, 'd']])
  assert.deepEqual(pickDays(jour, artists, new Date(2026, 5, 1)), [])
})

test('music-strings : les sept langues, mêmes clés, mêmes gabarits', () => {
  const keys = Object.keys(MUSIC_STRINGS.fr).sort()
  for (const lang of ['fr', 'de', 'it', 'en', 'es', 'hy', 'ru']) {
    assert.deepEqual(Object.keys(MUSIC_STRINGS[lang] ?? {}).sort(), keys, lang)
    for (const k of keys) {
      const marks = (s) => (s.match(/\{\w+\}/g) ?? []).sort()
      assert.deepEqual(marks(MUSIC_STRINGS[lang][k]), marks(MUSIC_STRINGS.fr[k]), `${lang}.${k}`)
    }
  }
})

test('reprise : la chanson passe dans l adresse vers l autre vitrine seulement', () => {
  const song = { key: 'ruben-matevosyan/2' }
  const here = 'https://a.example'
  const sis = ['https://a.example', 'https://b.example']
  assert.equal(withReprise('https://tiers.example/article', song, 12, here, sis), 'https://tiers.example/article')
  assert.equal(withReprise('https://a.example/de/', song, 12, here, sis), 'https://a.example/de/')
  const out = withReprise('https://b.example/news/?_gl=1#agenda', song, 12.7, here, sis)
  assert.equal(out, 'https://b.example/news/?_gl=1&reprise=ruben-matevosyan%2F2&t=12#agenda')
  assert.deepEqual(readReprise(new URL(out).search), { slug: 'ruben-matevosyan', k: 2, pos: 12, id: '', service: '' })
  assert.equal(withReprise('https://b.example/', { key: '../x' }, 1, here, sis), 'https://b.example/')
  assert.equal(readReprise('?reprise=../../x/1'), null)
  const q = queueFrom({ slug: 'x', name: 'X', songs: [{ t: 'a', l: {} }, { t: 'b', l: { youtube: 'abcdefghijk' } }] }, { slug: 'x', k: 1, pos: 9 })
  assert.equal(q.songs.length, 2)
  assert.equal(q.i, 1)
  assert.equal(q.songs[q.i].key, 'x/1')
  assert.equal(q.pos, 9)
  assert.equal(queueFrom({ slug: 'x', songs: [] }, { k: 3 }), null)
})

test('autre vitrine : accord repris seulement en venant d elle, liens ramenés sur le canal d essai', () => {
  const sisters = ['https://a.example', 'https://b.example']
  assert.equal(fromSister('https://b.example/news/', 'https://a.example', sisters), true)
  assert.equal(fromSister('https://a.example/de/', 'https://a.example', sisters), false)
  assert.equal(fromSister('https://evil.example/', 'https://a.example', sisters), false)
  assert.equal(fromSister('', 'https://a.example', sisters), false)
  const prod = { ch: 'https://ch.example', org: 'https://org.example' }
  const t = { ch: 'https://ch--essai.example', org: 'https://org--essai.example' }
  assert.equal(onTestHost('https://org.example/news/', t.ch, prod, t), 'https://org--essai.example/news/')
  assert.equal(onTestHost('https://ch.example/de/', t.ch, prod, t), 'https://ch--essai.example/de/')
  assert.equal(onTestHost('https://org.example/news/', prod.ch, prod, t), 'https://org.example/news/')
  assert.equal(onTestHost('https://org.example/news/', t.ch, prod, { ch: '', org: '' }), 'https://org.example/news/')
})
test('la barre partagée expose bien link (le clic sur une langue l appelle)', async () => {
  const src = await (await import('node:fs/promises')).readFile(new URL('../src/music/musicBar.js', import.meta.url), 'utf8')
  assert.match(src, /'song', 'link'\]/)
})

test('reprise : identifiant stable et service choisi voyagent, le rang ne sert que de secours', () => {
  const store = { v: { 'music-service': 'spotify' }, getItem(k) { return this.v[k] ?? null }, setItem(k, x) { this.v[k] = x } }
  const sis = ['https://a.example', 'https://b.example']
  const out = withReprise('https://b.example/news/', { key: 'x/1', id: 'yt:abcdefghijk' }, 30, 'https://a.example', sis, { store })
  const rep = readReprise(new URL(out).search)
  assert.deepEqual(rep, { slug: 'x', k: 1, pos: 30, id: 'yt:abcdefghijk', service: 'spotify' })
  // le catalogue a été refait : la chanson est passée du rang 1 au rang 2
  const artist = { slug: 'x', name: 'X', songs: [{ id: 'a', t: 'a' }, { id: 'new', t: 'n' }, { id: 'yt:abcdefghijk', t: 'b' }] }
  const q = queueFrom(artist, rep)
  assert.equal(q.songs[q.i].title, 'b')
  assert.equal(q.pos, 30)
  // identifiant disparu : le rang, mais depuis le début
  const q2 = queueFrom({ ...artist, songs: artist.songs.slice(0, 2) }, rep)
  assert.equal(q2.songs[q2.i].title, 'n')
  assert.equal(q2.pos, 0)
  assert.equal(readReprise('?reprise=x/1&s=evil&id=<x>').service, '')
  assert.equal(readReprise('?reprise=x/1&s=evil&id=<x>').id, '')
})

// Fichier d'artiste scellé par la Musique (identifiants codés, entrées cachées) : la barre lit les deux formes.
test('reprise : un fichier d artiste scellé donne la même file que le fichier en clair', () => {
  const clair = { slug: 'a', name: 'A', cover: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg', songs: [
    { t: 'Ov sirun', id: 'yt:dQw4w9WgXcQ', c: 'yt', l: { youtube: 'dQw4w9WgXcQ', deezer: '3135556' } },
    { t: 'Dle yaman', id: 'sp:4uLU6hMCjMI75M1A2tKUQC', c: '', l: { spotify: '4uLU6hMCjMI75M1A2tKUQC', soundcloud: 'sirusho/pregomesh' } }] }
  const scelle = JSON.parse('{"~b":"cle-essai","v":["5mjujl","18f7cgd"],"d":{"slug":"a","name":"A","cover":"~HO-4Nv6tyRrZarckpaZ8wMfEGf-7X0ZZ3yj6eR70hRRsJvj-BGcbK6Gok9DVNBCk","songs":[{"t":"Ov sirun","id":"~De_2Itzg0kKJE6kIr5o","c":"yt","l":{"youtube":"~EMq7cvqusVLoJ58","deezer":"~R6r_c7ii0A"}},{"t":"Dle yaman","id":"~B-v2cvjbswPYCY06gYIs2-maNeK5fTxszQ","c":"","l":{"spotify":"~QO6AE7v_q3baCYdn-YYqr5bfP4WcdQ","soundcloud":"~B_K-M_7_iRrANqs3o6Z-ncw"}},{"t":"Faux titre","id":"~De_2Itzg0kKJE6kIr5plmpU","c":"yt","l":{"youtube":"~EMq7cvqusVLoJ58","deezer":"~R6r_c7ii0A"}},{"t":"Vidéo témoin","id":"~De_2EsjaqXz-dP5g_Po","c":"","l":{"youtube":"~IN6BCcTZ1gWAdP8"}}]}}')
  const rep = { slug: 'a', k: 0, pos: 12, id: 'yt:dQw4w9WgXcQ', service: '' }
  const q = queueFrom(scelle, rep)
  assert.deepEqual(q, queueFrom(clair, rep))
  assert.equal(q.songs.length, 2)
  assert.equal(q.songs[0].links.youtube, 'dQw4w9WgXcQ')
})
