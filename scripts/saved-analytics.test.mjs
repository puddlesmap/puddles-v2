import assert from 'node:assert/strict'
import test from 'node:test'
import {
  localPersistAnalyticsEvent,
  SAVED_ANALYTICS,
  syncOrPersistFailureEvent,
} from '../src/utils/savedAnalytics.mjs'

test('local persist maps save vs unsave to distinct events', () => {
  assert.equal(localPersistAnalyticsEvent(true), SAVED_ANALYTICS.ACTIVITY_SAVED)
  assert.equal(localPersistAnalyticsEvent(false), SAVED_ANALYTICS.ACTIVITY_UNSAVED)
})

test('sync failures use activity_sync_failed; persist failures stay blocked', () => {
  assert.deepEqual(syncOrPersistFailureEvent('sync_failed', 'save_click'), {
    event: SAVED_ANALYTICS.ACTIVITY_SYNC_FAILED,
    props: { reason: 'sync_failed', trigger: 'save_click' },
  })
  assert.deepEqual(syncOrPersistFailureEvent('persist_failed'), {
    event: SAVED_ANALYTICS.ACTIVITY_SAVE_BLOCKED,
    props: { reason: 'persist_failed' },
  })
  assert.deepEqual(syncOrPersistFailureEvent('persist_error'), {
    event: SAVED_ANALYTICS.ACTIVITY_SAVE_BLOCKED,
    props: { reason: 'persist_error' },
  })
})
