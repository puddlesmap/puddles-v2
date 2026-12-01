/**
 * Pure local ↔ remote save merge helpers (no localStorage).
 * Used by Saved sync after a successful clerk_session response.
 */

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
 * @param {Array<{ eventId: string, savedAt: string, removedAt?: string, reminderEnabled?: boolean }>} local
 * @param {Array<{ eventId: string, savedAt: string, reminderEnabled?: boolean }>} remote
 */
export function applyRemoteActiveSaves(local, remote) {
  const byId = new Map((local || []).map((row) => [row.eventId, row]))
  for (const row of remote || []) {
    const id = typeof row?.eventId === 'string' ? row.eventId.trim() : ''
    if (!id) continue
    const existing = byId.get(id)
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
