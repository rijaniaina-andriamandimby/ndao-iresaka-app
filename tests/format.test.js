import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatDay, formatDuration, formatLastSeen, formatListTime, normalize, sameDay, uid } from '../src/lib/format.js'

const daysAgo = (n) => new Date(Date.now() - n * 864e5)

test('normalize : minuscules sans accents', () => {
  assert.equal(normalize('Éléonore Ñandry'), 'eleonore nandry')
  assert.equal(normalize(), '')
})

test('formatDuration : m:ss', () => {
  assert.equal(formatDuration(0), '0:00')
  assert.equal(formatDuration(65_000), '1:05')
  assert.equal(formatDuration(-5), '0:00')
})

test('sameDay', () => {
  assert.ok(sameDay(new Date(2026, 11, 5, 1), new Date(2026, 11, 5, 23)))
  assert.ok(!sameDay(new Date(2026, 11, 5), new Date(2026, 11, 6)))
})

test('formatDay : Aujourd\'hui / Hier / date longue', () => {
  assert.equal(formatDay(new Date()), "Aujourd'hui")
  assert.equal(formatDay(daysAgo(1)), 'Hier')
  assert.ok(formatDay(daysAgo(10)).length > 6)
})

test('formatLastSeen : à l\'instant, minutes, vide', () => {
  assert.equal(formatLastSeen(null), '')
  assert.equal(formatLastSeen(new Date()), "Vu(e) à l'instant")
  assert.equal(formatLastSeen(new Date(Date.now() - 5 * 60_000)), 'Vu(e) il y a 5 min')
})

test('formatListTime : heure si aujourd\'hui', () => {
  assert.match(formatListTime(new Date()), /^\d{2}:\d{2}$/)
})

test('uid : court et variable', () => {
  assert.ok(uid().length >= 4)
  assert.notEqual(uid(), uid())
})
