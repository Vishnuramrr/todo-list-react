import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { initializeConnection } from '../src/lib/connectionSetup.js'
import { translate } from '../src/lib/i18n.js'

test('missing or invalid connection settings fail closed without creating a client', () => {
  let calls = 0
  const create = () => { calls++; throw Error('Must not initialize invalid settings') }
  for (const [url,key] of [[undefined,undefined],['', 'public-test'],['https://example.test',undefined],['https://example.test','  '],[false,'public-test'],['invalid','public-test'],['file:///local','public-test'],['https://user:pass@example.test','public-test'],['https://example.test?secret=not-real','public-test'],['https://example.test#fragment','public-test']]) {
    assert.deepEqual(initializeConnection(create,url,key), { client: null, unavailable: true })
  }
  assert.equal(calls, 0)
})

test('valid settings use the existing client factory arguments without changing auth options', () => {
  const client = {}, calls = []
  for (const url of ['https://example.test', 'http://127.0.0.1:54321', 'https://example.test/self-hosted/']) {
    assert.deepEqual(initializeConnection((...args) => { calls.push(args); return client }, url, 'public-test'), { client, unavailable: false })
    assert.deepEqual(calls.at(-1), [url, 'public-test'])
  }
})

test('SDK initialization exceptions return only a generic unavailable state', () => {
  const result = initializeConnection(() => { throw Error('Synthetic confidential details must not escape') }, 'https://example.test', 'public-test')
  assert.deepEqual(result, { client: null, unavailable: true })
  assert.equal(JSON.stringify(result).includes('confidential'), false)
  assert.deepEqual(initializeConnection(() => null, 'https://example.test', 'public-test'), result)
  // Exercise the installed SDK without a network call or a real credential.
  assert.deepEqual(initializeConnection(url => createClient(url, ''), 'https://example.test', 'public-test'), result)
})

test('connection recovery copy has offline Hindi translations', () => {
  for (const text of ['MySpace connection setup needs attention', 'Sign-in is unavailable in this build. Your saved local records and backups have not been cleared.', 'Ask the app maintainer to check the connection settings and rebuild the app, then reopen it.', 'Reloading checks this build again; it does not repair missing settings or clear saved data.', 'Reload MySpace']) {
    assert.match(translate('hi', text), /[\u0900-\u097f]/)
    assert.equal(translate('en', text), text)
  }
})
