import { test } from 'node:test'
import assert from 'node:assert/strict'
import { authErrorMessage, readAuthUrlError } from '../src/lib/authErrors.js'

test('readAuthUrlError : erreur dans la query string', () => {
  const e = readAuthUrlError('http://localhost:5173/?error=access_denied&error_description=User+denied+access')
  assert.deepEqual(e, { code: 'access_denied', description: 'User denied access' })
})

test('readAuthUrlError : erreur dans le fragment, error_code prioritaire', () => {
  const e = readAuthUrlError('http://localhost:5173/#error=access_denied&error_code=otp_expired&error_description=expired')
  assert.equal(e.code, 'otp_expired')
})

test('readAuthUrlError : rien à signaler / URL invalide', () => {
  assert.equal(readAuthUrlError('http://localhost:5173/login'), null)
  assert.equal(readAuthUrlError('pas une url'), null)
})

test('authErrorMessage : messages en français', () => {
  assert.match(authErrorMessage({ code: 'access_denied' }), /Google/)
  assert.match(authErrorMessage({ code: 'otp_expired' }), /expiré/)
  assert.equal(authErrorMessage({ code: 'autre', description: 'Détail serveur' }), 'Détail serveur')
  assert.equal(authErrorMessage(null), '')
})
