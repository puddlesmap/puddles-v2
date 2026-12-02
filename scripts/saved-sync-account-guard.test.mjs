import assert from 'node:assert/strict'
import test from 'node:test'
import { isSavedSyncStillForUser } from '../src/utils/savedSyncAccountGuard.mjs'
import { createSavedSyncScheduler } from '../src/utils/savedSyncScheduler.mjs'

test('sync stays for the same user only', () => {
  assert.equal(isSavedSyncStillForUser('user_a', 'user_a'), true)
  assert.equal(isSavedSyncStillForUser('user_a', 'user_b'), false)
  assert.equal(isSavedSyncStillForUser('user_a', null), false)
  assert.equal(isSavedSyncStillForUser('user_a', undefined), false)
  assert.equal(isSavedSyncStillForUser(null, 'user_a'), false)
  assert.equal(isSavedSyncStillForUser('', 'user_a'), false)
})

test('cancel drops queued follow-up after sign-out / account switch', async () => {
  const scheduler = createSavedSyncScheduler({ throttleMs: 30_000, now: () => 1 })
  let runs = 0
  /** @type {Array<() => void>} */
  const waiters = []
  const slow = () =>
    new Promise((resolve) => {
      runs += 1
      waiters.push(() => resolve(undefined))
    })

  const first = scheduler.request(slow, { force: true })
  await scheduler.request(slow, { force: true })
  assert.equal(scheduler.hasQueued(), true)

  scheduler.cancel()
  assert.equal(scheduler.isCancelled(), true)
  assert.equal(scheduler.hasQueued(), false)

  waiters[0]()
  await first
  assert.equal(runs, 1)
  assert.deepEqual(await scheduler.request(slow, { force: true }), {
    started: false,
    reason: 'cancelled',
  })
})

test('getToken guard returns null after account switch so fetch does not use the new account', async () => {
  let currentUserId = 'user_a'
  const expectedUserId = 'user_a'
  const getToken = async () => {
    if (!isSavedSyncStillForUser(expectedUserId, currentUserId)) return null
    return 'token_for_a'
  }

  assert.equal(await getToken(), 'token_for_a')
  currentUserId = 'user_b'
  assert.equal(await getToken(), null)
})
