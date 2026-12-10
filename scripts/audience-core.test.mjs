import assert from 'node:assert/strict'
import test from 'node:test'
import {
  emptyAudience,
  mergeSaveRow,
  reassignSavesUserId,
  syncSaves,
  upsertClerkParent,
  buildAudienceRows,
  isActiveSave,
} from '../src/utils/audienceCore.mjs'

test('upsertClerkParent creates a verified parent and stores saves', () => {
  const result = upsertClerkParent(emptyAudience(), {
    userId: 'user_clerk_1',
    email: 'Parent@Example.com',
    saves: [{ eventId: 'storytime', savedAt: '2026-11-01T12:00:00.000Z' }],
  })
  assert.equal(result.ok, true)
  assert.equal(result.email, 'parent@example.com')
  assert.equal(result.emailVerified, true)
  assert.equal(result.saves.length, 1)
  assert.equal(result.saves[0].eventId, 'storytime')

  const rows = buildAudienceRows(result.state)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].hasAccount, true)
  assert.equal(rows[0].savedCount, 1)
})

test('upsertClerkParent migrates legacy magic-link saves onto the Clerk userId', () => {
  const legacy = {
    parents: [
      {
        userId: 'saved_legacy',
        email: 'parent@example.com',
        emailVerifiedAt: null,
        createdAt: '2026-10-01T00:00:00.000Z',
        lastSeenAt: '2026-10-01T00:00:00.000Z',
      },
    ],
    savedEvents: [
      {
        userId: 'saved_legacy',
        eventId: 'farm-day',
        savedAt: '2026-10-02T00:00:00.000Z',
      },
    ],
    newsletter: [],
    loginTokens: [],
  }

  const result = upsertClerkParent(legacy, {
    userId: 'user_clerk_2',
    email: 'parent@example.com',
    saves: [{ eventId: 'music-class', savedAt: '2026-11-02T00:00:00.000Z' }],
  })

  assert.equal(result.ok, true)
  assert.equal(result.state.parents.length, 1)
  assert.equal(result.state.parents[0].userId, 'user_clerk_2')
  assert.equal(result.state.parents[0].emailVerifiedAt != null, true)

  const rows = buildAudienceRows(result.state)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].savedCount, 2)
  const ids = rows[0].saves.map((row) => row.eventId).sort()
  assert.deepEqual(ids, ['farm-day', 'music-class'])
})

test('reassignSavesUserId merges overlapping event ids', () => {
  const state = {
    ...emptyAudience(),
    savedEvents: [
      { userId: 'old', eventId: 'a', savedAt: '2026-01-01T00:00:00.000Z' },
      { userId: 'new', eventId: 'a', savedAt: '2026-02-01T00:00:00.000Z', reminderEnabled: true },
      { userId: 'old', eventId: 'b', savedAt: '2026-01-02T00:00:00.000Z' },
    ],
  }
  const next = reassignSavesUserId(state, 'old', 'new')
  const forNew = next.savedEvents.filter((row) => row.userId === 'new')
  assert.equal(forNew.length, 2)
  const a = forNew.find((row) => row.eventId === 'a')
  assert.equal(a.reminderEnabled, true)
  assert.equal(a.savedAt, '2026-01-01T00:00:00.000Z')
})

test('upsertClerkParent no-op omits state and preserves lastSeenAt', () => {
  const seeded = upsertClerkParent(emptyAudience(), {
    userId: 'user_clerk_noop',
    email: 'noop@example.com',
    saves: [{ eventId: 'storytime', savedAt: '2026-11-01T12:00:00.000Z' }],
  })
  assert.equal(seeded.ok, true)
  assert.ok(seeded.state)
  const lastSeenAt = seeded.state.parents[0].lastSeenAt

  const again = upsertClerkParent(seeded.state, {
    userId: 'user_clerk_noop',
    email: 'noop@example.com',
    saves: [{ eventId: 'storytime', savedAt: '2026-11-01T12:00:00.000Z' }],
  })
  assert.equal(again.ok, true)
  assert.equal('state' in again && again.state != null, false)
  assert.equal(seeded.state.parents[0].lastSeenAt, lastSeenAt)
  assert.equal(again.saves.length, 1)
})

test('syncSaves no-op omits state when payload unchanged', () => {
  const seeded = upsertClerkParent(emptyAudience(), {
    userId: 'user_sync',
    email: 'sync@example.com',
    saves: [{ eventId: 'farm', savedAt: '2026-11-01T00:00:00.000Z' }],
  })
  const result = syncSaves(seeded.state, {
    userId: 'user_sync',
    saves: [{ eventId: 'farm', savedAt: '2026-11-01T00:00:00.000Z' }],
  })
  assert.equal(result.ok, true)
  assert.equal(result.state, undefined)
})

test('mergeSaveRow keeps tombstone when stale device sends older active row', () => {
  const existing = {
    userId: 'u1',
    eventId: 'evt',
    savedAt: '2026-11-01T00:00:00.000Z',
    removedAt: '2026-11-10T00:00:00.000Z',
  }
  const merged = mergeSaveRow(existing, {
    userId: 'u1',
    eventId: 'evt',
    savedAt: '2026-11-01T00:00:00.000Z',
  })
  assert.equal(merged.removedAt, '2026-11-10T00:00:00.000Z')
  assert.equal(isActiveSave(merged), false)
})

test('mergeSaveRow resurrects when re-save is newer than removedAt', () => {
  const existing = {
    userId: 'u1',
    eventId: 'evt',
    savedAt: '2026-11-01T00:00:00.000Z',
    removedAt: '2026-11-10T00:00:00.000Z',
  }
  const merged = mergeSaveRow(existing, {
    userId: 'u1',
    eventId: 'evt',
    savedAt: '2026-11-11T00:00:00.000Z',
  })
  assert.equal(merged.removedAt, undefined)
  assert.equal(isActiveSave(merged), true)
  // Re-save timestamp must win so peer devices can clear their tombstones.
  assert.equal(merged.savedAt, '2026-11-11T00:00:00.000Z')
})

test('upsertClerkParent does not resurrect from stale active payload', () => {
  const removed = upsertClerkParent(emptyAudience(), {
    userId: 'user_tomb',
    email: 'tomb@example.com',
    saves: [
      {
        eventId: 'pumpkin',
        savedAt: '2026-11-01T00:00:00.000Z',
        removedAt: '2026-11-12T00:00:00.000Z',
      },
    ],
  })
  assert.equal(removed.saves.length, 1)
  assert.equal(removed.saves[0].removedAt, '2026-11-12T00:00:00.000Z')
  assert.equal(buildAudienceRows(removed.state)[0].savedCount, 0)

  const stale = upsertClerkParent(removed.state, {
    userId: 'user_tomb',
    email: 'tomb@example.com',
    saves: [{ eventId: 'pumpkin', savedAt: '2026-11-01T00:00:00.000Z' }],
  })
  const syncTombstone = stale.saves.find((item) => item.eventId === 'pumpkin')
  assert.ok(syncTombstone?.removedAt)
  const row = (stale.state || removed.state).savedEvents.find((item) => item.eventId === 'pumpkin')
  assert.ok(row?.removedAt)
  assert.equal(buildAudienceRows(stale.state || removed.state)[0].savedCount, 0)
})

test('upsertClerkParent sync response includes tombstones for other devices', () => {
  const saved = upsertClerkParent(emptyAudience(), {
    userId: 'user_unsave',
    email: 'unsave@example.com',
    saves: [{ eventId: 'farm', savedAt: '2026-11-01T00:00:00.000Z' }],
  })
  const unsaved = upsertClerkParent(saved.state, {
    userId: 'user_unsave',
    email: 'unsave@example.com',
    saves: [
      {
        eventId: 'farm',
        savedAt: '2026-11-01T00:00:00.000Z',
        removedAt: '2026-11-15T09:00:00.000Z',
      },
    ],
  })
  assert.equal(unsaved.saves.length, 1)
  assert.equal(unsaved.saves[0].eventId, 'farm')
  assert.equal(unsaved.saves[0].removedAt, '2026-11-15T09:00:00.000Z')
  assert.equal(buildAudienceRows(unsaved.state)[0].savedCount, 0)
})

