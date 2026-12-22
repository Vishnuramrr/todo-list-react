import test from 'node:test'
import assert from 'node:assert/strict'
import { authErrorMessage } from '../src/lib/authErrors.js'
import { translate } from '../src/lib/i18n.js'

const connectionMessage = 'Cannot reach the sign-in service. Check your connection and try again. If the service was just restored, wait a moment and reload the page.'
test('authentication transport failures explain retry without claiming invalid credentials', () => {
  for (const message of ['Failed to fetch', 'fetch failed', 'Network request failed', 'Load failed']) {
    assert.equal(authErrorMessage(new TypeError(message)), connectionMessage)
  }
  assert.equal(authErrorMessage({ name: 'AuthRetryableFetchError', message: 'Network unavailable' }), connectionMessage)
})
test('ordinary authentication failures keep their useful message', () => {
  assert.equal(authErrorMessage({ message: 'Invalid login credentials' }), 'Invalid login credentials')
  assert.equal(authErrorMessage({ message: 'Email rate limit exceeded' }), 'Email rate limit exceeded')
  assert.equal(authErrorMessage(null), 'Sign-in could not be completed. Please try again.')
})
test('new authentication guidance is available in Hindi offline', () => {
  for (const message of [connectionMessage, 'Sign-in could not be completed. Please try again.', 'Show password', 'Hide password', 'Your day, a little more organized.']) {
    assert.match(translate('hi', message), /[\u0900-\u097f]/)
  }
})
