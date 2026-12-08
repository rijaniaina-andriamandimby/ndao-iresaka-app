import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hasTurn, parseIceServers } from '../src/lib/ice.js'
import { callLogKind } from '../src/lib/chat.js'

test('parseIceServers : valeur par défaut (STUN public) si absent ou invalide', () => {
  for (const raw of [undefined, '', 'pas du json', '{}', '[]', '[{"foo":1}]']) {
    const s = parseIceServers(raw)
    assert.ok(Array.isArray(s) && s.length === 1 && JSON.stringify(s).includes('stun:'), `défaut attendu pour ${raw}`)
  }
})

test('parseIceServers : accepte une configuration STUN + TURN', () => {
  const raw = JSON.stringify([{ urls: 'stun:s.example.com:3478' }, { urls: ['turn:t.example.com:3478', 'turns:t.example.com:5349'], username: 'u', credential: 'p' }])
  const s = parseIceServers(raw)
  assert.equal(s.length, 2)
  assert.equal(s[1].username, 'u')
})

test('hasTurn : détecte la présence d\'un relais TURN', () => {
  assert.equal(hasTurn(parseIceServers()), false)
  assert.equal(hasTurn([{ urls: 'turn:t.example.com' }]), true)
  assert.equal(hasTurn([{ urls: ['stun:a', 'turns:b'] }]), true)
})

test('callLogKind : reconnaît les journaux d\'appel écrits par la base', () => {
  assert.equal(callLogKind('Appel vocal · 2:05'), 'ok')
  assert.equal(callLogKind('Appel vidéo · 0:10'), 'ok')
  for (const m of ['Appel vocal manqué', 'Appel vidéo refusé', 'Appel vocal échoué', 'Appel vidéo interrompu']) assert.equal(callLogKind(m), 'missed', m)
})

test('callLogKind : ignore les autres messages système', () => {
  assert.equal(callLogKind('Alice a créé le groupe « Appel d\'offres »'), null)
  assert.equal(callLogKind('Appel Jean a quitté le groupe'), null)
  assert.equal(callLogKind(''), null)
  assert.equal(callLogKind(), null)
})
