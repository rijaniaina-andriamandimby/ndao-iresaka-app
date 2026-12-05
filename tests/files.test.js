import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ALLOWED_TYPES, formatSize, kindOf, mimeOf, safeName, validateFile, MAX_FILE_SIZE } from '../src/lib/files.js'

const file = (name, size = 10, type = '') => ({ name, size, type })

test('mimeOf : type déclaré prioritaire, sinon déduit de l\'extension', () => {
  assert.equal(mimeOf(file('a.png', 1, 'image/png')), 'image/png')
  assert.equal(mimeOf(file('rapport.PDF')), 'application/pdf')
  assert.equal(mimeOf(file('tableau.xlsx')), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  assert.equal(mimeOf(file('doc.docx')), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  assert.equal(mimeOf(file('slides.pptx')), 'application/vnd.openxmlformats-officedocument.presentationml.presentation')
  assert.equal(mimeOf(file('inconnu.xyz')), '')
  assert.equal(mimeOf(file('x', 1, 'audio/webm;codecs=opus')), 'audio/webm')
})

test('kindOf : image / audio / file', () => {
  assert.equal(kindOf('image/webp'), 'image')
  assert.equal(kindOf('audio/mp4'), 'audio')
  assert.equal(kindOf('application/pdf'), 'file')
})

test('validateFile : accepte les types autorisés, refuse le reste', () => {
  assert.equal(validateFile(file('a.pdf')), null)
  assert.equal(validateFile(file('photo.jpg', 100, 'image/jpeg')), null)
  assert.match(validateFile(file('virus.exe')), /non pris en charge/)
  assert.match(validateFile(file('logo.svg', 10, 'image/svg+xml')), /non pris en charge/)
  assert.match(validateFile(file('page.html', 10, 'text/html')), /non pris en charge/)
})

test('validateFile : taille maximale 25 Mo et fichier vide', () => {
  assert.equal(validateFile(file('a.pdf', MAX_FILE_SIZE)), null)
  assert.match(validateFile(file('a.pdf', MAX_FILE_SIZE + 1)), /25 Mo/)
  assert.match(validateFile(file('a.pdf', 0)), /vide/)
})

test('SVG et HTML ne sont jamais autorisés (risque de script)', () => {
  assert.ok(!ALLOWED_TYPES.includes('image/svg+xml'))
  assert.ok(!ALLOWED_TYPES.includes('text/html'))
})

test('formatSize : o / Ko / Mo avec virgule française', () => {
  assert.equal(formatSize(512), '512 o')
  assert.equal(formatSize(2048), '2 Ko')
  assert.equal(formatSize(1.5 * 1024 * 1024), '1,5 Mo')
})

test('safeName : retire accents, espaces et caractères dangereux', () => {
  assert.equal(safeName('Résumé final (v2).pdf'), 'Resume_final_v2_.pdf')
  assert.equal(safeName('../../etc/passwd'), '.._.._etc_passwd')
  assert.ok(!safeName('a/b\\c').includes('/'))
  assert.equal(safeName('???'), '_')
  assert.ok(safeName('x'.repeat(300)).length <= 80)
})
