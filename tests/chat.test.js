import { test } from 'node:test'
import assert from 'node:assert/strict'
import { convName, isGroup, previewParts, previewText } from '../src/lib/chat.js'

const base = { type: 'direct', last_message_id: 'm1', last_message_type: 'text', last_message_content: 'Salut', last_message_sender_id: 'u2', last_message_deleted: false }

test('previewParts : discussion vide, message supprimé, système', () => {
  assert.equal(previewText({ ...base, last_message_id: null }, 'u1'), 'Nouvelle discussion')
  assert.equal(previewText({ ...base, last_message_deleted: true }, 'u1'), 'Message supprimé')
  assert.equal(previewText({ ...base, last_message_type: 'system', last_message_content: 'Bob a quitté le groupe' }, 'u1'), 'Bob a quitté le groupe')
})

test('previewParts : préfixe « Vous : » et prénom en groupe', () => {
  assert.equal(previewText({ ...base, last_message_sender_id: 'u1' }, 'u1'), 'Vous : Salut')
  assert.equal(previewText(base, 'u1'), 'Salut')
  assert.equal(previewText({ ...base, type: 'group', last_message_sender_name: 'Alice Rakoto' }, 'u1'), 'Alice : Salut')
})

test('previewParts : médias -> clé d\'icône Lucide, plus aucun emoji', () => {
  const img = previewParts({ ...base, last_message_type: 'image', last_message_content: '' }, 'u1')
  assert.deepEqual([img.media, img.text], ['image', 'Photo'])
  assert.equal(previewParts({ ...base, last_message_type: 'audio', last_message_content: '' }, 'u1').text, 'Message vocal')
  const file = previewParts({ ...base, last_message_type: 'file', last_message_content: 'rapport.pdf' }, 'u1')
  assert.deepEqual([file.media, file.text], ['file', 'rapport.pdf'])
  const emoji = /\p{Extended_Pictographic}/u
  for (const t of ['image', 'audio', 'file']) assert.ok(!emoji.test(previewText({ ...base, last_message_type: t, last_message_content: '' }, 'u1')))
})

test('convName / isGroup', () => {
  assert.equal(convName({ type: 'group', title: 'Famille' }), 'Famille')
  assert.equal(convName({ type: 'direct', other_display_name: 'Bob' }), 'Bob')
  assert.equal(convName({ type: 'direct', other_username: 'bob' }), 'bob')
  assert.ok(isGroup({ type: 'group' }) && !isGroup({ type: 'direct' }))
})
