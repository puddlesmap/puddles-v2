/**
 * Pure local ↔ remote save merge helpers (no localStorage).
 * Used by Saved sync after a successful clerk_session response.
 */

function laterIso(a, b) {
  if (!a) return b
  if (!b) return a
  return a > b ? a : b
}

function isRemoteActive(row) {
  if (!row || !row.eventId) return false
  if (!row.removedAt) return true
  const saved = Date.parse(row.savedAt || '')
  const removed = Date.parse(row.removedAt)
  if (Number.isNaN(saved) || Number.isNaN(removed)) return !row.removedAt
  return saved > removed
}

/**
 * @param {{ eventId: string, savedAt: string, removedAt?: string } | undefined} existing
 * @param {{ eventId: string, savedAt: string }} remote
 */
export function shouldApplyRemoteActiveSave(existing, remote) {
  if (!existing) return true
  if (!existing.removedAt) return true
  const remoteSavedAt = remote.savedAt || ''
  return Boolean(remoteSavedAt && existing.removedAt && remoteSavedAt > existing.removedAt)
}

/**
 * Apply a remote tombstone unless the local device re-saved after that removal.
 * @param {{ eventId: string, savedAt: string, removedAt?: string } | undefined} existing
 * @param {{ eventId: string, savedAt: string, removedAt?: string }} remote
 */
export function shouldApplyRemoteTombstone(existing, remote) {
  if (!remote?.removedAt || isRemoteActive(remote)) return false
  if (!existing) return true
  if (!existing.removedAt) {
    // Local still active: keep it only if it was saved strictly after the remote removal.
    return !(existing.savedAt && remote.removedAt && existing.savedAt > remote.removedAt)
  }
  return true
}

/**
 * @param {Array<{ eventId: string, savedAt: string, removedAt?: string, reminderEnabled?: boolean }>} local
 * @param {Array<{ eventId: string, savedAt: string, removedAt?: string, reminderEnabled?: boolean }>} remote
 */
export function applyRemoteActiveSaves(local, remote) {
  const byId = new Map((local || []).map((row) => [row.eventId, row]))
  for (const row of remote || []) {
    const id = typeof row?.eventId === 'string' ? row.eventId.trim() : ''
    if (!id) continue
    const existing = byId.get(id)

    if (row.removedAt && !isRemoteActive(row)) {
      if (!shouldApplyRemoteTombstone(existing, row)) continue
      byId.set(id, {
        eventId: id,
        savedAt: existing?.savedAt || row.savedAt || new Date().toISOString(),
        removedAt: laterIso(existing?.removedAt, row.removedAt),
      })
      continue
    }

    if (!shouldApplyRemoteActiveSave(existing, row)) continue

    const reminderEnabled = row.reminderEnabled === true
    if (!existing || existing.removedAt) {
      byId.set(id, {
        eventId: id,
        savedAt: row.savedAt || new Date().toISOString(),
        ...(reminderEnabled ? { reminderEnabled: true } : {}),
      })
      continue
    }
    byId.set(id, {
      ...existing,
      savedAt: existing.savedAt || row.savedAt,
      ...(reminderEnabled
        ? { reminderEnabled: true }
        : existing.reminderEnabled
          ? { reminderEnabled: true }
          : {}),
    })
  }
  return [...byId.values()]
}

/**
 * @param {Array<{ eventId: string, savedAt: string, removedAt?: string, reminderEnabled?: boolean }>} [saves]
 */
export function toAudienceSavePayloadsFrom(saves = []) {
  return saves.map((row) => ({
    eventId: row.eventId,
    savedAt: row.savedAt,
    ...(row.removedAt ? { removedAt: row.removedAt } : {}),
    ...(row.reminderEnabled ? { reminderEnabled: true } : {}),
  }))
}
