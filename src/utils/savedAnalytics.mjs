/** Pure helpers for Saved analytics event names (easy to unit test). */

export const SAVED_ANALYTICS = {
  ACTIVITY_SAVE_CLICKED: 'activity_save_clicked',
  ACTIVITY_SAVE_BLOCKED: 'activity_save_blocked',
  ACTIVITY_SAVED: 'activity_saved',
  ACTIVITY_UNSAVED: 'activity_unsaved',
  ACTIVITY_SYNC_FAILED: 'activity_sync_failed',
  ACTIVITY_SYNC_SUCCEEDED: 'activity_sync_succeeded',
}

/** Local persist success → save vs unsave (never emit activity_saved with saved=false). */
export function localPersistAnalyticsEvent(nowSaved) {
  return nowSaved ? SAVED_ANALYTICS.ACTIVITY_SAVED : SAVED_ANALYTICS.ACTIVITY_UNSAVED
}

/**
 * @param {'persist_failed' | 'persist_error' | 'sync_failed'} reason
 * @param {'save_click' | 'background' | 'focus'} [trigger]
 */
export function syncOrPersistFailureEvent(reason, trigger = 'background') {
  if (reason === 'sync_failed') {
    return {
      event: SAVED_ANALYTICS.ACTIVITY_SYNC_FAILED,
      props: { reason, trigger },
    }
  }
  return {
    event: SAVED_ANALYTICS.ACTIVITY_SAVE_BLOCKED,
    props: { reason },
  }
}
