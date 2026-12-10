import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MISSING_CLERK_TOKEN_ERROR,
  missingClerkTokenResult,
  resolveClerkSessionToken,
} from '../src/utils/audienceSessionToken.mjs'

test('resolveClerkSessionToken prefers skipCache then falls back', async () => {
  const calls = []
  const token = await resolveClerkSessionToken(async (options) => {
    calls.push(options)
    if (options?.skipCache) return null
    return ' sess_abc '
  })
  assert.equal(token, 'sess_abc')
  assert.deepEqual(calls, [{ skipCache: true }, undefined])
})

test('resolveClerkSessionToken returns null when both lookups fail', async () => {
  const token = await resolveClerkSessionToken(async () => null)
  assert.equal(token, null)
})

test('missingClerkTokenResult is a failed sync gate, not a local persist failure', () => {
  const result = missingClerkTokenResult()
  assert.equal(result.ok, false)
  assert.equal(result.error, MISSING_CLERK_TOKEN_ERROR)
  assert.deepEqual(result.saves, [])
})
