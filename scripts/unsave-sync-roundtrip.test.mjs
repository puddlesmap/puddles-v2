/**
 * End-to-end unsave synchronization: desktop ↔ mobile, Admin, stale device, re-save, last save.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildAudienceRows,
  emptyAudience,
  listUserSavesForSync,
  upsertClerkParent,
} from '../src/utils/audienceCore.mjs'
import {
  applyRemoteActiveSaves,
  toAudienceSavePayloadsFrom,
} from '../src/utils/savedStorageMerge.mjs'

function activeIds(saves) {
  return saves.filter((row) => !row.removedAt).map((row) => row.eventId).sort()
}

function adminActiveIds(state, email) {
  const row = buildAudienceRows(state).find((item) => item.email === email)
  return (row?.saves || []).map((item) => item.eventId).sort()
}

test('desktop unsave → server tombstone → mobile apply; Admin hides activity', () => {
  const email = 'sayee@example.com'
  const userId = 'user_desktop_mobile'

  // Both devices start with the same active save.
  let server = upsertClerkParent(emptyAudience(), {
    userId,
    email,
    saves: [{ eventId: 'farm-day', savedAt: '2026-11-01T00:00:00.000Z' }],
  }).state

  let desktop = [{ eventId: 'farm-day', savedAt: '2026-11-01T00:00:00.000Z' }]
  let mobile = [{ eventId: 'farm-day', savedAt: '2026-11-01T00:00:00.000Z' }]

  // Desktop unsaves locally and syncs the tombstone.
  desktop = desktop.map((row) =>
    row.eventId === 'farm-day'
      ? { ...row, removedAt: '2026-11-15T10:00:00.000Z' }
      : row,
  )
  const desktopSync = upsertClerkParent(server, {
    userId,
    email,
    saves: toAudienceSavePayloadsFrom(desktop),
  })
  assert.ok(desktopSync.state)
  server = desktopSync.state
  assert.ok(desktopSync.saves.some((row) => row.eventId === 'farm-day' && row.removedAt))
  assert.deepEqual(adminActiveIds(server, email), [])

  // Mobile receives the sync response (includes tombstone) and drops the heart.
  mobile = applyRemoteActiveSaves(mobile, desktopSync.saves)
  assert.deepEqual(activeIds(mobile), [])
  assert.ok(mobile.find((row) => row.eventId === 'farm-day')?.removedAt)
})

test('mobile unsave → server tombstone → desktop apply; Admin hides activity', () => {
  const email = 'sayee@example.com'
  const userId = 'user_mobile_desktop'

  let server = upsertClerkParent(emptyAudience(), {
    userId,
    email,
    saves: [
      { eventId: 'storytime', savedAt: '2026-11-02T00:00:00.000Z' },
      { eventId: 'music', savedAt: '2026-11-03T00:00:00.000Z' },
    ],
  }).state

  let desktop = [
    { eventId: 'storytime', savedAt: '2026-11-02T00:00:00.000Z' },
    { eventId: 'music', savedAt: '2026-11-03T00:00:00.000Z' },
  ]
  let mobile = [...desktop]

  mobile = mobile.map((row) =>
    row.eventId === 'storytime'
      ? { ...row, removedAt: '2026-11-15T11:00:00.000Z' }
      : row,
  )
  const mobileSync = upsertClerkParent(server, {
    userId,
    email,
    saves: toAudienceSavePayloadsFrom(mobile),
  })
  server = mobileSync.state
  assert.deepEqual(adminActiveIds(server, email), ['music'])

  desktop = applyRemoteActiveSaves(desktop, mobileSync.saves)
  assert.deepEqual(activeIds(desktop), ['music'])
})

test('stale device reconnect cannot restore a removed activity', () => {
  const email = 'stale@example.com'
  const userId = 'user_stale'

  const removed = upsertClerkParent(emptyAudience(), {
    userId,
    email,
    saves: [
      {
        eventId: 'pumpkin',
        savedAt: '2026-11-01T00:00:00.000Z',
        removedAt: '2026-11-12T00:00:00.000Z',
      },
    ],
  })
  assert.deepEqual(adminActiveIds(removed.state, email), [])

  // Stale phone still has an active heart and uploads it.
  const staleLocal = [{ eventId: 'pumpkin', savedAt: '2026-11-01T00:00:00.000Z' }]
  const staleSync = upsertClerkParent(removed.state, {
    userId,
    email,
    saves: toAudienceSavePayloadsFrom(staleLocal),
  })
  const state = staleSync.state || removed.state
  assert.deepEqual(adminActiveIds(state, email), [])
  const syncPayload = listUserSavesForSync(state, userId)
  assert.ok(syncPayload.find((row) => row.eventId === 'pumpkin')?.removedAt)

  // Stale device applies the response and loses the heart.
  const after = applyRemoteActiveSaves(staleLocal, syncPayload)
  assert.deepEqual(activeIds(after), [])
})

test('explicit re-save after remove restores Admin and peer devices', () => {
  const email = 'resave@example.com'
  const userId = 'user_resave'

  const removed = upsertClerkParent(emptyAudience(), {
    userId,
    email,
    saves: [
      {
        eventId: 'farm',
        savedAt: '2026-11-01T00:00:00.000Z',
        removedAt: '2026-11-12T00:00:00.000Z',
      },
    ],
  })

  const resaveAt = '2026-11-16T09:00:00.000Z'
  const resaved = upsertClerkParent(removed.state, {
    userId,
    email,
    saves: [{ eventId: 'farm', savedAt: resaveAt }],
  })
  assert.deepEqual(adminActiveIds(resaved.state, email), ['farm'])
  assert.ok(!resaved.saves.find((row) => row.eventId === 'farm')?.removedAt)

  const peer = applyRemoteActiveSaves(
    [
      {
        eventId: 'farm',
        savedAt: '2026-11-01T00:00:00.000Z',
        removedAt: '2026-11-12T00:00:00.000Z',
      },
    ],
    resaved.saves,
  )
  assert.deepEqual(activeIds(peer), ['farm'])
})

test('removing the last saved activity clears Admin and peer hearts', () => {
  const email = 'last@example.com'
  const userId = 'user_last'

  const saved = upsertClerkParent(emptyAudience(), {
    userId,
    email,
    saves: [{ eventId: 'only', savedAt: '2026-11-01T00:00:00.000Z' }],
  })
  assert.deepEqual(adminActiveIds(saved.state, email), ['only'])

  const unsaved = upsertClerkParent(saved.state, {
    userId,
    email,
    saves: [
      {
        eventId: 'only',
        savedAt: '2026-11-01T00:00:00.000Z',
        removedAt: '2026-11-15T12:00:00.000Z',
      },
    ],
  })
  assert.deepEqual(adminActiveIds(unsaved.state, email), [])
  assert.equal(unsaved.saves.length, 1)
  assert.ok(unsaved.saves[0].removedAt)

  const peer = applyRemoteActiveSaves(
    [{ eventId: 'only', savedAt: '2026-11-01T00:00:00.000Z' }],
    unsaved.saves,
  )
  assert.deepEqual(activeIds(peer), [])
})
