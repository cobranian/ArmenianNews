// Invariant gardé (revue de sécurité du 5 déc. 2026, F11) : un lieu scrapé
// qui se plie en « constructor », « __proto__ », « toString »… ne trouve AUCUN
// membre hérité dans COUNTRIES, PLACE_TO_COUNTRY ou PLACES. countryLabel rend
// toujours une chaîne — le tri de /agenda/ appelle `.localeCompare` dessus,
// et une fonction à la place faisait lever le rendu (page blanche, prérendu
// interrompu). Sans réseau.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { COUNTRIES, PLACE_TO_COUNTRY, PLACES, worldCountryKey, countryLabel, countryFlag, placeLabel } from '../src/worldPlace.js'
import { ALL_LANGS } from '../sites.config.js'

const PIEGES = ['constructor', '__proto__', 'Constructor', 'toString', 'hasOwnProperty', 'valueOf', '__defineGetter__']

test('les trois tables sont sans prototype', () => {
  for (const t of [COUNTRIES, PLACE_TO_COUNTRY, PLACES]) {
    assert.equal(Object.getPrototypeOf(t), null)
    for (const k of PIEGES) assert.equal(t[k.toLowerCase()], undefined, k)
  }
})

test('un lieu piège donne une clé et un libellé en chaîne', () => {
  for (const location of PIEGES) {
    for (const ev of [{ location }, { country: location }, { location, country: location }]) {
      const key = worldCountryKey(ev)
      assert.equal(typeof key, 'string', JSON.stringify(ev))
      for (const l of ALL_LANGS) {
        const label = countryLabel(key, l, location)
        assert.equal(typeof label, 'string')
        assert.doesNotThrow(() => label.localeCompare('Suisse'))
        assert.equal(typeof placeLabel(location, l), 'string')
      }
      assert.equal(countryFlag(key), '🌍')
    }
  }
  assert.equal(countryLabel('constructor', 'en'), 'constructor')
  assert.equal(countryLabel(undefined, 'en'), '')
})

test('le tri du sélecteur de /agenda/ ne lève pas sur un lieu piège', () => {
  const events = [{ location: 'Genève' }, { location: 'Constructor' }, { location: '__proto__' }, { location: 'Angleterre' }]
  const groups = new Map()
  for (const ev of events) {
    const k = worldCountryKey(ev)
    if (!groups.has(k)) groups.set(k, { label: countryLabel(k, 'fr', ev.location) })
  }
  assert.doesNotThrow(() => [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, 'fr')))
})

test('les clés connues résolvent comme avant', () => {
  assert.equal(worldCountryKey({ location: 'Genève' }), 'switzerland')
  assert.equal(worldCountryKey({ location: 'Erevan' }), 'armenia')
  assert.equal(worldCountryKey({ country: 'greece', location: 'Angleterre' }), 'unitedkingdom')
  assert.equal(countryLabel('switzerland', 'en'), 'Switzerland')
  assert.equal(placeLabel('Genève', 'en'), 'Geneva')
  assert.equal(placeLabel('Yerevan', 'ru'), PLACES.erevan.ru)
})
