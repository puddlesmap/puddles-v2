/** Serialize Saved sync: one in-flight run, at most one queued follow-up, optional throttle. */

export const SAVED_SYNC_FOCUS_THROTTLE_MS = 30_000

/**
 * @param {{ throttleMs?: number, now?: () => number }} [options]
 */
export function createSavedSyncScheduler(options = {}) {
  const throttleMs =
    typeof options.throttleMs === 'number' ? options.throttleMs : SAVED_SYNC_FOCUS_THROTTLE_MS
  const now = typeof options.now === 'function' ? options.now : () => Date.now()

  let inFlight = false
  /** @type {{ force: boolean } | null} */
  let queued = null
  let lastStartedAt = 0
  let cancelled = false

  /**
   * @param {() => Promise<unknown>} task
   * @param {{ force?: boolean }} [requestOptions]
   * @returns {Promise<{ started: boolean, reason?: 'throttled' | 'queued' | 'cancelled' }>}
   */
  async function request(task, requestOptions = {}) {
    if (cancelled) return { started: false, reason: 'cancelled' }

    const force = Boolean(requestOptions.force)

    if (inFlight) {
      queued = { force: force || Boolean(queued?.force) }
      return { started: false, reason: 'queued' }
    }

    if (!force && lastStartedAt > 0 && now() - lastStartedAt < throttleMs) {
      return { started: false, reason: 'throttled' }
    }

    inFlight = true
    lastStartedAt = now()
    try {
      if (!cancelled) await task()
    } finally {
      inFlight = false
      if (queued && !cancelled) {
        queued = null
        // Drain the single queued follow-up (bypass throttle — something already asked for another pass).
        await request(task, { force: true })
      } else {
        queued = null
      }
    }

    return cancelled ? { started: false, reason: 'cancelled' } : { started: true }
  }

  /** Drop queued work; in-flight run should also check account guards before applying results. */
  function cancel() {
    cancelled = true
    queued = null
  }

  return {
    request,
    cancel,
    isInFlight: () => inFlight,
    hasQueued: () => queued != null,
    isCancelled: () => cancelled,
    lastStartedAt: () => lastStartedAt,
  }
}
