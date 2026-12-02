import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyRemoteActiveSaves,
  shouldApplyRemoteActiveSave,
  shouldApplyRemoteTombstone,
  toAudienceSavePayloadsFrom,
} from '../src/utils/savedStorageMerge.mjs'

test('older remote active does not overwrite a newer local tombstone', () => {
  const local = [
    {
      eventId: 'pumpkin',
      savedAt: '2026-11-01T00:00:00.000Z',
      removedAt: '2026-11-12T12:00:00.000Z',
    },
  ]
  const remote = [{ eventId: 'pumpkin', savedAt: '2026-11-01T00:00:00.000Z' }]
  assert.equal(shouldApplyRemoteActiveSave(local[0], remote[0]), false)
  const next = applyRemoteActiveSaves(local, remote)
  assert.equal(next.length, 1)
  assert.equal(next[0].removedAt, '2026-11-12T12:00:00.000Z')
})

test('newer remote active may clear a local tombstone', () => {
  const local = [
    {
      eventId: 'pumpkin',
      savedAt: '2026-11-01T00:00:00.000Z',
      removedAt: '2026-11-12T12:00:00.000Z',
    },
  ]
  const remote = [{ eventId: 'pumpkin', savedAt: '2026-11-13T00:00:00.000Z' }]
  assert.equal(shouldApplyRemoteActiveSave(local[0], remote[0]), true)
  const next = applyRemoteActiveSaves(local, remote)
  assert.equal(next[0].removedAt, undefined)
  assert.equal(next[0].savedAt, '2026-11-13T00:00:00.000Z')
})

test('remote active for other ids does not drop local tombstones', () => {
  const local = [
    {
      eventId: 'removed-locally',
      savedAt: '2026-11-01T00:00:00.000Z',
      removedAt: '2026-11-12T00:00:00.000Z',
    },
    { eventId: 'kept', savedAt: '2026-11-02T00:00:00.000Z' },
  ]
  const next = applyRemoteActiveSaves(local, [
    { eventId: 'kept', savedAt: '2026-11-02T00:00:00.000Z', reminderEnabled: true },
    { eventId: 'new-from-server', savedAt: '2026-11-14T00:00:00.000Z' },
  ])
  const byId = Object.fromEntries(next.map((row) => [row.eventId, row]))
  assert.ok(byId['removed-locally'].removedAt)
  assert.equal(byId.kept.reminderEnabled, true)
  assert.equal(byId['new-from-server'].savedAt, '2026-11-14T00:00:00.000Z')
})

test('failed sync path keeps pending local saves and tombstones for the next upload', () => {
  const pendingLocal = [
    { eventId: 'new-save', savedAt: '2026-11-15T00:00:00.000Z' },
    {
      eventId: 'unsaved',
      savedAt: '2026-11-01T00:00:00.000Z',
      removedAt: '2026-11-15T01:00:00.000Z',
    },
  ]
  // Simulate sync failure: do not call applyRemoteActiveSaves.
  const payload = toAudienceSavePayloadsFrom(pendingLocal)
  assert.deepEqual(payload, [
    { eventId: 'new-save', savedAt: '2026-11-15T00:00:00.000Z' },
    {
      eventId: 'unsaved',
      savedAt: '2026-11-01T00:00:00.000Z',
      removedAt: '2026-11-15T01:00:00.000Z',
    },
  ])
})

test('desktop unsave tombstone clears the matching active heart on mobile', () => {
  const mobileLocal = [
    { eventId: 'farm', savedAt: '2026-11-01T00:00:00.000Z' },
    { eventId: 'storytime', savedAt: '2026-11-02T00:00:00.000Z' },
  ]
  const desktopSyncResponse = [
    {
      eventId: 'farm',
      savedAt: '2026-11-01T00:00:00.000Z',
      removedAt: '2026-11-15T10:00:00.000Z',
    },
    { eventId: 'storytime', savedAt: '2026-11-02T00:00:00.000Z' },
  ]
  assert.equal(
    shouldApplyRemoteTombstone(mobileLocal[0], desktopSyncResponse[0]),
    true,
  )
  const next = applyRemoteActiveSaves(mobileLocal, desktopSyncResponse)
  const byId = Object.fromEntries(next.map((row) => [row.eventId, row]))
  assert.equal(byId.farm.removedAt, '2026-11-15T10:00:00.000Z')
  assert.equal(byId.storytime.removedAt, undefined)
})

test('mobile unsave tombstone clears the matching active heart on desktop', () => {
  const desktopLocal = [{ eventId: 'pumpkin', savedAt: '2026-11-01T00:00:00.000Z' }]
  const mobileSyncResponse = [
    {
      eventId: 'pumpkin',
      savedAt: '2026-11-01T00:00:00.000Z',
      removedAt: '2026-11-15T11:00:00.000Z',
    },
  ]
  const next = applyRemoteActiveSaves(desktopLocal, mobileSyncResponse)
  assert.equal(next[0].removedAt, '2026-11-15T11:00:00.000Z')
})

test('removing the last saved activity leaves only a local tombstone', () => {
  const local = [{ eventId: 'only', savedAt: '2026-11-01T00:00:00.000Z' }]
  const next = applyRemoteActiveSaves(local, [
    {
      eventId: 'only',
      savedAt: '2026-11-01T00:00:00.000Z',
      removedAt: '2026-11-15T12:00:00.000Z',
    },
  ])
  assert.equal(next.length, 1)
  assert.ok(next[0].removedAt)
  assert.equal(
    next.filter((row) => !row.removedAt).length,
    0,
  )
})

test('explicit re-save after remote tombstone clears removedAt', () => {
  const local = [
    {
      eventId: 'farm',
      savedAt: '2026-11-01T00:00:00.000Z',
      removedAt: '2026-11-12T00:00:00.000Z',
    },
  ]
  const next = applyRemoteActiveSaves(local, [
    { eventId: 'farm', savedAt: '2026-11-16T00:00:00.000Z' },
  ])
  assert.equal(next[0].removedAt, undefined)
  assert.equal(next[0].savedAt, '2026-11-16T00:00:00.000Z')
})

test('local re-save after remote tombstone wins until uploaded', () => {
  const local = [{ eventId: 'farm', savedAt: '2026-11-16T08:00:00.000Z' }]
  const remote = [
    {
      eventId: 'farm',
      savedAt: '2026-11-01T00:00:00.000Z',
      removedAt: '2026-11-15T00:00:00.000Z',
    },
  ]
  assert.equal(shouldApplyRemoteTombstone(local[0], remote[0]), false)
  const next = applyRemoteActiveSaves(local, remote)
  assert.equal(next[0].removedAt, undefined)
  assert.equal(next[0].savedAt, '2026-11-16T08:00:00.000Z')
})
