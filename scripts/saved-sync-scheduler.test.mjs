import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createSavedSyncScheduler,
  SAVED_SYNC_FOCUS_THROTTLE_MS,
} from '../src/utils/savedSyncScheduler.mjs'

test('one in-flight sync queues a single follow-up', async () => {
  let now = 1_000
  const scheduler = createSavedSyncScheduler({ now: () => now, throttleMs: 30_000 })
  let runs = 0
  /** @type {Array<() => void>} */
  const waiters = []

  const slow = () =>
    new Promise((resolve) => {
      runs += 1
      waiters.push(() => resolve(undefined))
    })

  const first = scheduler.request(slow, { force: true })
  assert.equal(scheduler.isInFlight(), true)

  const second = await scheduler.request(slow, { force: true })
  assert.deepEqual(second, { started: false, reason: 'queued' })
  assert.equal(scheduler.hasQueued(), true)

  const third = await scheduler.request(slow, { force: false })
  assert.deepEqual(third, { started: false, reason: 'queued' })
  assert.equal(scheduler.hasQueued(), true)

  waiters[0]()
  await Promise.resolve()
  assert.equal(runs, 2)
  waiters[1]()
  await first

  assert.equal(runs, 2)
  assert.equal(scheduler.isInFlight(), false)
  assert.equal(scheduler.hasQueued(), false)
})

test('throttle suppresses focus spam until window elapses', async () => {
  let now = 5_000
  const scheduler = createSavedSyncScheduler({
    now: () => now,
    throttleMs: SAVED_SYNC_FOCUS_THROTTLE_MS,
  })
  let runs = 0
  const task = async () => {
    runs += 1
  }

  assert.deepEqual(await scheduler.request(task, { force: true }), { started: true })
  assert.equal(runs, 1)

  now += 1_000
  assert.deepEqual(await scheduler.request(task, { force: false }), {
    started: false,
    reason: 'throttled',
  })
  assert.equal(runs, 1)

  now += SAVED_SYNC_FOCUS_THROTTLE_MS
  assert.deepEqual(await scheduler.request(task, { force: false }), { started: true })
  assert.equal(runs, 2)
})

test('force bypasses throttle', async () => {
  let now = 10_000
  const scheduler = createSavedSyncScheduler({ now: () => now, throttleMs: 30_000 })
  let runs = 0
  const task = async () => {
    runs += 1
  }

  await scheduler.request(task, { force: true })
  now += 100
  assert.deepEqual(await scheduler.request(task, { force: true }), { started: true })
  assert.equal(runs, 2)
})

test('cancel prevents draining a queued follow-up', async () => {
  const scheduler = createSavedSyncScheduler({ now: () => 1, throttleMs: 30_000 })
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
  scheduler.cancel()
  waiters[0]()
  const result = await first
  assert.deepEqual(result, { started: false, reason: 'cancelled' })
  assert.equal(runs, 1)
})
