import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { APP_AUTHOR, APP_NAME, APP_VERSION } from '../src/lib/app.js'

test('identité de l\'application', () => {
  assert.equal(APP_NAME, "Ndao'Iresaka")
  assert.equal(APP_AUTHOR, 'Rijaniaina Andriamandimby')
  assert.match(APP_VERSION, /^V\d+\.\d+$/)          // ex. V1.0
})

test('package.json : nom et version alignés sur l\'affichage', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.name, 'ndao-iresaka')
  assert.equal(`V${pkg.version.split('.').slice(0, 2).join('.')}`, 'V2.0')
})

test('plus aucune trace de l\'ancien nom ni de GitHub dans le code source', async () => {
  const { readdirSync, statSync } = await import('node:fs')
  const { join } = await import('node:path')
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
  for (const f of walk(new URL('../src', import.meta.url).pathname)) {
    const t = readFileSync(f, 'utf8')
    assert.ok(!/ChatApp/.test(t), `ancien nom « ChatApp » trouvé dans ${f}`)
    assert.ok(!/github/i.test(t), `référence GitHub trouvée dans ${f}`)
  }
})

test('plus aucun emoji dans le code source (icônes Lucide à la place)', async () => {
  const { readdirSync, statSync } = await import('node:fs')
  const { join } = await import('node:path')
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
  const emoji = /\p{Extended_Pictographic}/u
  for (const f of walk(new URL('../src', import.meta.url).pathname)) {
    const t = readFileSync(f, 'utf8')
    // © ® ™ sont des symboles texte (le © du pied de page est voulu), pas des emojis
    assert.ok(!emoji.test(t.replace(/[\u00A9\u00AE\u2122]/g, '')), `emoji trouvé dans ${f}`)
  }
})
