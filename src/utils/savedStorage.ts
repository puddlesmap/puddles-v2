import type { AudienceSavePayload } from '../types/audience'
import {
  applyRemoteActiveSaves as applyRemoteActiveSavesPure,
  shouldApplyRemoteActiveSave as shouldApplyRemoteActiveSavePure,
  toAudienceSavePayloadsFrom,
} from './savedStorageMerge.mjs'

export const SAVED_STORAGE_KEY = 'puddles_saved_v1'
export const REMINDERS_GLOBAL_STORAGE_KEY = 'puddles_reminders_global_v1'

export type LocalSave = {
  eventId: string
  savedAt: string
  removedAt?: string
  reminderEnabled?: boolean
}

function asSave(row: unknown): LocalSave | null {
  if (!row || typeof row !== 'object') return null
  const eventId = (row as { eventId?: unknown }).eventId
  const savedAt = (row as { savedAt?: unknown }).savedAt
  if (typeof eventId !== 'string' || !eventId.trim()) return null
  if (typeof savedAt !== 'string' || !savedAt) return null
  const removedAt = (row as { removedAt?: unknown }).removedAt
  const reminderEnabled = (row as { reminderEnabled?: unknown }).reminderEnabled
  return {
    eventId: eventId.trim(),
    savedAt,
    ...(typeof removedAt === 'string' && removedAt ? { removedAt } : {}),
    ...(reminderEnabled === true ? { reminderEnabled: true } : {}),
  }
}

export function isLocalReminderEnabled(eventId: string, saves: LocalSave[] = readLocalSaves()) {
  const id = eventId.trim()
  const row = saves.find((item) => item.eventId === id && !item.removedAt)
  return Boolean(row?.reminderEnabled)
}

export function readRemindersGloballyEnabled(): boolean {
  if (typeof window === 'undefined') return true
  try {
    const raw = window.localStorage.getItem(REMINDERS_GLOBAL_STORAGE_KEY)
    if (raw === null) return true
    return raw !== 'false'
  } catch {
    return true
  }
}

export function writeRemindersGloballyEnabled(enabled: boolean): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(REMINDERS_GLOBAL_STORAGE_KEY, enabled ? 'true' : 'false')
    return true
  } catch {
    return false
  }
}

export function setLocalReminder(eventId: string, enabled: boolean, now = new Date().toISOString()): LocalSave[] {
  const id = eventId.trim()
  const saves = readLocalSaves()
  const next = saves.map((row) => {
    if (row.eventId !== id || row.removedAt) return row
    if (!enabled) {
      const { reminderEnabled: _drop, ...rest } = row
      return rest
    }
    return { ...row, reminderEnabled: true, savedAt: row.savedAt || now }
  })
  writeLocalSaves(next)
  return next
}

export function turnOffAllLocalReminders(): LocalSave[] {
  const next = readLocalSaves().map((row) => {
    if (!row.reminderEnabled) return row
    const { reminderEnabled: _drop, ...rest } = row
    return rest
  })
  writeLocalSaves(next)
  writeRemindersGloballyEnabled(false)
  return next
}

export function readLocalSaves(): LocalSave[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(SAVED_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.map(asSave).filter((row): row is LocalSave => Boolean(row))
  } catch {
    return []
  }
}

export function writeLocalSaves(saves: LocalSave[]): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(saves))
    const raw = window.localStorage.getItem(SAVED_STORAGE_KEY)
    if (!raw) return false
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed)
  } catch {
    return false
  }
}

export function isActiveLocalSave(row: LocalSave) {
  return !row.removedAt
}

export function activeLocalEventIds(saves: LocalSave[] = readLocalSaves()): Set<string> {
  return new Set(saves.filter(isActiveLocalSave).map((row) => row.eventId))
}

export type ToggleLocalSaveResult = {
  saves: LocalSave[]
  persisted: boolean
  nowSaved: boolean
}

export function toggleLocalSave(
  eventId: string,
  now = new Date().toISOString(),
): ToggleLocalSaveResult {
  const id = eventId.trim()
  const saves = readLocalSaves()
  const existing = saves.find((row) => row.eventId === id)
  const wasActive = Boolean(existing && !existing.removedAt)
  let next: LocalSave[]
  if (!existing) {
    next = [...saves, { eventId: id, savedAt: now }]
  } else if (existing.removedAt) {
    next = saves.map((row) =>
      row.eventId === id ? { eventId: id, savedAt: now } : row,
    )
  } else {
    next = saves.map((row) => {
      if (row.eventId !== id) return row
      const { reminderEnabled: _drop, ...rest } = row
      return { ...rest, removedAt: now }
    })
  }
  const persisted = writeLocalSaves(next)
  const nowSaved = !wasActive
  if (persisted) {
    const confirmed = activeLocalEventIds(readLocalSaves()).has(id)
    if (confirmed !== nowSaved) {
      return { saves: readLocalSaves(), persisted: false, nowSaved }
    }
  }
  return { saves: next, persisted, nowSaved }
}

export type RemoteActiveSave = {
  eventId: string
  savedAt: string
  removedAt?: string
  reminderEnabled?: boolean
}

export const shouldApplyRemoteActiveSave = shouldApplyRemoteActiveSavePure
export const applyRemoteActiveSaves = applyRemoteActiveSavesPure as (
  local: LocalSave[],
  remote: RemoteActiveSave[],
) => LocalSave[]

/** Apply active saves and tombstones returned by the server into localStorage. */
export function mergeRemoteActiveSaves(remote: RemoteActiveSave[]) {
  const next = applyRemoteActiveSaves(readLocalSaves(), remote)
  writeLocalSaves(next)
  return next
}

export function toAudienceSavePayloads(saves: LocalSave[] = readLocalSaves()): AudienceSavePayload[] {
  return toAudienceSavePayloadsFrom(saves) as AudienceSavePayload[]
}
