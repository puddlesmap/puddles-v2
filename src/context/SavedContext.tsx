'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useAuth, useUser } from '@clerk/nextjs'
import { postAudienceDiagClientReconcile, syncClerkAudienceSaves } from '../utils/audienceApi'
import {
  activeLocalEventIds,
  mergeRemoteActiveSaves,
  readLocalSaves,
  readRemindersGloballyEnabled,
  setLocalReminder,
  toggleLocalSave,
  toAudienceSavePayloads,
  turnOffAllLocalReminders,
  writeRemindersGloballyEnabled,
  type LocalSave,
} from '../utils/savedStorage'
import { ANALYTICS_EVENTS, trackEvent } from '../utils/analytics'
import { attributionProps, type SaveSurface } from '../utils/discoveryAttribution'
import { isSavedSyncStillForUser } from '../utils/savedSyncAccountGuard.mjs'
import { createSavedSyncScheduler } from '../utils/savedSyncScheduler.mjs'
import {
  appendClientDiagRing,
  createClientDiagCorrelationId,
  describeReconcileDecisions,
  readAudienceDiagSecret,
  setPendingDiagTrigger,
  takePendingDiagTrigger,
} from '../utils/audienceSyncDiag'

type ToastKind = 'saved' | 'removed'

type ToastState = { eventId: string; visible: boolean; kind: ToastKind } | null

export type SavedAuthMode = 'create' | 'login'

export type ToggleSaveOptions = {
  save_surface: SaveSurface
}

type SavedContextValue = {
  saves: LocalSave[]
  isSaved: (eventId: string) => boolean
  toggleSave: (eventId: string, options?: ToggleSaveOptions) => void
  undoRemove: (eventId: string, options?: ToggleSaveOptions) => void
  toast: ToastState
  dismissToast: () => void
  signInOpen: boolean
  authMode: SavedAuthMode
  openSignIn: () => void
  openAuthSheet: (mode?: SavedAuthMode) => void
  closeSignIn: () => void
  signedInEmail: string | null
  syncError: string | null
  syncNow: () => Promise<void>
  refreshFromStorage: () => void
  setSignedInEmail: (email: string | null) => void
  setSyncError: (error: string | null) => void
  registerSync: (fn: (() => Promise<void>) | null) => void
  remindersGloballyEnabled: boolean
  setReminder: (eventId: string, enabled: boolean) => Promise<void>
  setRemindersGlobal: (enabled: boolean) => Promise<void>
  turnOffAllReminders: () => Promise<void>
}

const SavedContext = createContext<SavedContextValue | null>(null)

function saveAnalyticsProps(eventId: string, saveSurface?: SaveSurface) {
  return {
    event_id: eventId,
    ...(saveSurface ? { save_surface: saveSurface } : {}),
    ...attributionProps(),
  }
}

export function SavedProvider({ children }: { children: ReactNode }) {
  const [saves, setSaves] = useState<LocalSave[]>(() =>
    typeof window === 'undefined' ? [] : readLocalSaves(),
  )
  const [toast, setToast] = useState<ToastState>(null)
  const [signInOpen, setSignInOpen] = useState(false)
  const [authMode, setAuthMode] = useState<SavedAuthMode>('create')
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [remindersGloballyEnabled, setRemindersGloballyEnabledState] = useState(() =>
    typeof window === 'undefined' ? true : readRemindersGloballyEnabled(),
  )
  const syncFnRef = useRef<(() => Promise<void>) | null>(null)

  const refreshFromStorage = useCallback(() => {
    setSaves(readLocalSaves())
    setRemindersGloballyEnabledState(readRemindersGloballyEnabled())
  }, [])

  const syncNow = useCallback(async () => {
    if (syncFnRef.current) await syncFnRef.current()
  }, [])

  const registerSync = useCallback((fn: (() => Promise<void>) | null) => {
    syncFnRef.current = fn
  }, [])

  const openAuthSheet = useCallback((mode: SavedAuthMode = 'create') => {
    setAuthMode(mode)
    setSignInOpen(true)
  }, [])

  const toggleSave = useCallback(
    (eventId: string, options?: ToggleSaveOptions) => {
      const id = eventId.trim()
      if (!id) return
      const saveSurface = options?.save_surface
      const wasSaved = activeLocalEventIds().has(id)
      const intendedSaved = !wasSaved

      trackEvent(ANALYTICS_EVENTS.ACTIVITY_SAVE_CLICKED, {
        ...saveAnalyticsProps(id, saveSurface),
        intended_saved: intendedSaved ? 'true' : 'false',
      })

      let result: ReturnType<typeof toggleLocalSave>
      try {
        result = toggleLocalSave(id)
      } catch {
        trackEvent(ANALYTICS_EVENTS.ACTIVITY_SAVE_BLOCKED, {
          ...saveAnalyticsProps(id, saveSurface),
          reason: 'persist_error',
        })
        return
      }

      if (!result.persisted) {
        trackEvent(ANALYTICS_EVENTS.ACTIVITY_SAVE_BLOCKED, {
          ...saveAnalyticsProps(id, saveSurface),
          reason: 'persist_failed',
        })
        return
      }

      setSaves(result.saves)
      // Confirmed local persist only — unsaves use activity_unsaved (not activity_saved + saved=false).
      if (result.nowSaved) {
        trackEvent(ANALYTICS_EVENTS.ACTIVITY_SAVED, {
          ...saveAnalyticsProps(id, saveSurface),
          saved: 'true',
        })
      } else {
        trackEvent(ANALYTICS_EVENTS.ACTIVITY_UNSAVED, {
          ...saveAnalyticsProps(id, saveSurface),
          saved: 'false',
        })
      }
      setToast(
        result.nowSaved
          ? { eventId: id, visible: true, kind: 'saved' }
          : { eventId: id, visible: true, kind: 'removed' },
      )
      setPendingDiagTrigger(result.nowSaved ? 'save_click' : 'unsave_click')
      void syncNow().catch(() => {
        trackEvent(ANALYTICS_EVENTS.ACTIVITY_SYNC_FAILED, {
          ...saveAnalyticsProps(id, saveSurface),
          reason: 'sync_failed',
          trigger: 'save_click',
        })
      })
    },
    [syncNow],
  )

  const undoRemove = useCallback(
    (eventId: string, options?: ToggleSaveOptions) => {
      const id = eventId.trim()
      if (!id) return
      if (activeLocalEventIds().has(id)) {
        setToast(null)
        return
      }
      const saveSurface = options?.save_surface
      trackEvent(ANALYTICS_EVENTS.ACTIVITY_SAVE_CLICKED, {
        ...saveAnalyticsProps(id, saveSurface),
        intended_saved: 'true',
      })
      const result = toggleLocalSave(id)
      if (!result.persisted || !result.nowSaved) {
        trackEvent(ANALYTICS_EVENTS.ACTIVITY_SAVE_BLOCKED, {
          ...saveAnalyticsProps(id, saveSurface),
          reason: 'persist_failed',
        })
        return
      }
      setSaves(result.saves)
      trackEvent(ANALYTICS_EVENTS.ACTIVITY_SAVED, {
        ...saveAnalyticsProps(id, saveSurface),
        saved: 'true',
      })
      setToast(null)
      void syncNow()
    },
    [syncNow],
  )

  const setReminder = useCallback(async (eventId: string, enabled: boolean) => {
    const id = eventId.trim()
    if (!id || !activeLocalEventIds().has(id)) return
    const next = setLocalReminder(id, enabled)
    setSaves(next)
    if (enabled && !readRemindersGloballyEnabled()) {
      writeRemindersGloballyEnabled(true)
      setRemindersGloballyEnabledState(true)
    }
    trackEvent(ANALYTICS_EVENTS.REMINDER_REQUESTED, { event_id: id, enabled: enabled ? 'true' : 'false' })
    trackEvent(
      enabled ? ANALYTICS_EVENTS.SAVED_REMINDER_ENABLED : ANALYTICS_EVENTS.SAVED_REMINDER_DISABLED,
      { event_id: id },
    )
    trackEvent(enabled ? ANALYTICS_EVENTS.REMINDER_ENABLED : ANALYTICS_EVENTS.REMINDER_DISABLED, {
      event_id: id,
    })
    void syncNow().catch(() => {})
  }, [syncNow])

  const setRemindersGlobal = useCallback(async (enabled: boolean) => {
    writeRemindersGloballyEnabled(enabled)
    setRemindersGloballyEnabledState(enabled)
    trackEvent(
      enabled ? ANALYTICS_EVENTS.SAVED_REMINDERS_GLOBAL_ON : ANALYTICS_EVENTS.SAVED_REMINDERS_GLOBAL_OFF,
    )
  }, [])

  const turnOffAllReminders = useCallback(async () => {
    const next = turnOffAllLocalReminders()
    setSaves(next)
    setRemindersGloballyEnabledState(false)
    trackEvent(ANALYTICS_EVENTS.SAVED_REMINDERS_ALL_OFF)
    void syncNow().catch(() => {})
  }, [syncNow])

  const value = useMemo<SavedContextValue>(
    () => ({
      saves,
      isSaved: (eventId: string) => activeLocalEventIds(saves).has(eventId.trim()),
      toggleSave,
      undoRemove,
      toast,
      dismissToast: () => setToast(null),
      signInOpen,
      authMode,
      openSignIn: () => openAuthSheet('create'),
      openAuthSheet,
      closeSignIn: () => setSignInOpen(false),
      signedInEmail,
      syncError,
      syncNow,
      refreshFromStorage,
      setSignedInEmail,
      setSyncError,
      registerSync,
      remindersGloballyEnabled,
      setReminder,
      setRemindersGlobal,
      turnOffAllReminders,
    }),
    [
      authMode,
      openAuthSheet,
      refreshFromStorage,
      registerSync,
      remindersGloballyEnabled,
      saves,
      setReminder,
      setRemindersGlobal,
      signInOpen,
      signedInEmail,
      syncError,
      syncNow,
      toast,
      toggleSave,
      turnOffAllReminders,
      undoRemove,
    ],
  )

  return <SavedContext.Provider value={value}>{children}</SavedContext.Provider>
}

/** Mount only under ClerkProvider. */
export function SavedClerkBridge() {
  const saved = useSavedOptional()
  const { isLoaded, isSignedIn, userId, getToken } = useAuth()
  const { user } = useUser()
  const savedRef = useRef(saved)
  const getTokenRef = useRef(getToken)
  const userIdRef = useRef(userId)

  savedRef.current = saved
  getTokenRef.current = getToken
  userIdRef.current = userId

  useEffect(() => {
    saved?.setSignedInEmail(user?.primaryEmailAddress?.emailAddress ?? null)
  }, [saved, user?.primaryEmailAddress?.emailAddress])

  useEffect(() => {
    const bridge = savedRef.current
    if (!bridge) return
    if (!isLoaded || !isSignedIn || !userId) {
      bridge.registerSync(null)
      bridge.setSyncError(null)
      return
    }

    const scheduler = createSavedSyncScheduler()
    // Capture the account this effect owns — in-flight work must not continue for another user.
    const expectedUserId = userId

    const runSyncAttempt = async (attempt: number): Promise<boolean> => {
      const current = savedRef.current
      if (!current) return false
      if (!isSavedSyncStillForUser(expectedUserId, userIdRef.current)) return false
      try {
        const ph = (
          window as unknown as { posthog?: { identify?: (id: string, props?: object) => void } }
        ).posthog
        ph?.identify?.(expectedUserId, { user_type: 'parent' })
      } catch {
        /* ignore */
      }
      // Snapshot local payloads before the network call. On failure we leave localStorage alone
      // so the next successful sync still uploads pending saves/tombstones.
      const localPayload = toAudienceSavePayloads()
      const beforeLocal = readLocalSaves()
      const diagTrigger =
        takePendingDiagTrigger() || (attempt === 1 ? 'focus_or_background' : 'background_retry')
      const correlationId = createClientDiagCorrelationId()
      const result = await syncClerkAudienceSaves({
        saves: localPayload,
        diagTrigger,
        diagCorrelationId: correlationId,
        getToken: async (options) => {
          if (!isSavedSyncStillForUser(expectedUserId, userIdRef.current)) return null
          return getTokenRef.current(options)
        },
      })
      // Sign-out / switch after the response: do not merge another account into shared local saves.
      if (!isSavedSyncStillForUser(expectedUserId, userIdRef.current)) return false
      if (result.ok && Array.isArray(result.saves)) {
        const focusIds = localPayload
          .filter((row) => row.removedAt)
          .map((row) => row.eventId)
        mergeRemoteActiveSaves(result.saves)
        const afterLocal = readLocalSaves()
        if (readAudienceDiagSecret() || result._diag) {
          const reconcile = describeReconcileDecisions(beforeLocal, afterLocal, focusIds)
          const entryCorrelationId = (result._diag?.correlationId as string) || correlationId
          const entryTrigger = (result._diag?.trigger as string) || diagTrigger
          appendClientDiagRing({
            at: new Date().toISOString(),
            correlationId: entryCorrelationId,
            trigger: entryTrigger,
            serverDiag: result._diag || null,
            clientReconcile: reconcile,
          })
          // Mirror into server ring so Admin desktop captures mobile without DevTools.
          void postAudienceDiagClientReconcile({
            correlationId: entryCorrelationId,
            trigger: entryTrigger,
            clientReconcile: reconcile,
          })
        }
        current.refreshFromStorage()
        current.setSyncError(null)
        trackEvent(ANALYTICS_EVENTS.ACTIVITY_SYNC_SUCCEEDED, {
          trigger: attempt === 1 ? 'background' : 'background_retry',
          attempt: String(attempt),
        })
        return true
      }
      const error = result.error || 'Could not sync saves.'
      trackEvent(ANALYTICS_EVENTS.ACTIVITY_SYNC_FAILED, {
        reason: 'sync_failed',
        trigger: 'background',
        attempt: String(attempt),
        error,
      })
      if (attempt >= 2) current.setSyncError(error)
      return false
    }

    const runSyncJob = async () => {
      if (!isSavedSyncStillForUser(expectedUserId, userIdRef.current)) return
      const ok = await runSyncAttempt(1)
      if (!ok) {
        if (!isSavedSyncStillForUser(expectedUserId, userIdRef.current)) return
        await new Promise((resolve) => setTimeout(resolve, 800))
        if (!isSavedSyncStillForUser(expectedUserId, userIdRef.current)) return
        await runSyncAttempt(2)
      }
    }

    const syncForced = async () => {
      await scheduler.request(runSyncJob, { force: true })
    }

    const onVisibleOrFocus = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return
      setPendingDiagTrigger('focus')
      void scheduler.request(runSyncJob, { force: false })
    }

    bridge.registerSync(syncForced)
    setPendingDiagTrigger('sign_in_or_mount')
    void syncForced()
    window.addEventListener('focus', onVisibleOrFocus)
    document.addEventListener('visibilitychange', onVisibleOrFocus)
    return () => {
      scheduler.cancel()
      savedRef.current?.registerSync(null)
      window.removeEventListener('focus', onVisibleOrFocus)
      document.removeEventListener('visibilitychange', onVisibleOrFocus)
    }
  }, [isLoaded, isSignedIn, userId])

  return null
}

export function useSaved(): SavedContextValue {
  const context = useContext(SavedContext)
  if (!context) {
    throw new Error('useSaved must be used within SavedProvider')
  }
  return context
}

export function useSavedOptional(): SavedContextValue | null {
  return useContext(SavedContext)
}
