/**
 * Client helpers for temporary Preview Saved-sync diagnostics.
 * Secret stays in sessionStorage; never logged in full.
 */

export const AUDIENCE_DIAG_HEADER = 'x-puddles-audience-diag'
export const AUDIENCE_DIAG_SECRET_SESSION_KEY = 'puddles_audience_diag_secret_v1'
export const AUDIENCE_DIAG_CLIENT_RING_KEY = 'puddles_audience_diag_client_ring_v1'
/** Keep in sync with netlify/lib/audience-diag.mjs — Preview-only bootstrap when Netlify env unset. */
export const PREVIEW_DIAG_BOOTSTRAP_SECRET = 'puddles-preview-diag-phase1-v1'
const CLIENT_RING_MAX = 30

export function isPreviewDiagHost(hostname = typeof window !== 'undefined' ? window.location.hostname : ''): boolean {
  const host = String(hostname || '').toLowerCase()
  if (!host) return false
  if (host.includes('deploy-preview')) return true
  if (host.includes('--puddlesmap.netlify.app')) return true
  if (host === 'localhost' || host === '127.0.0.1') return true
  return false
}

/** On Preview hosts, auto-install bootstrap secret so mobile/desktop need no DevTools. */
export function ensurePreviewAudienceDiagSecret(): string | null {
  if (typeof window === 'undefined') return null
  const existing = readAudienceDiagSecret()
  if (existing) return existing
  if (!isPreviewDiagHost()) return null
  writeAudienceDiagSecret(PREVIEW_DIAG_BOOTSTRAP_SECRET)
  return PREVIEW_DIAG_BOOTSTRAP_SECRET
}

let pendingDiagTrigger = 'background'

export function setPendingDiagTrigger(trigger: string): void {
  pendingDiagTrigger = trigger || 'background'
}

export function takePendingDiagTrigger(): string {
  const trigger = pendingDiagTrigger
  pendingDiagTrigger = 'background'
  return trigger
}

export function readAudienceDiagSecret(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const value = sessionStorage.getItem(AUDIENCE_DIAG_SECRET_SESSION_KEY)
    return value && value.trim() ? value.trim() : null
  } catch {
    return null
  }
}

export function writeAudienceDiagSecret(secret: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    const trimmed = secret.trim()
    if (!trimmed) {
      sessionStorage.removeItem(AUDIENCE_DIAG_SECRET_SESSION_KEY)
      return false
    }
    sessionStorage.setItem(AUDIENCE_DIAG_SECRET_SESSION_KEY, trimmed)
    return true
  } catch {
    return false
  }
}

export function clearAudienceDiagSecret(): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(AUDIENCE_DIAG_SECRET_SESSION_KEY)
  } catch {
    /* ignore */
  }
}

export function createClientDiagCorrelationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `diag_${crypto.randomUUID()}`
  }
  return `diag_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

export function audienceDiagHeaders(): Record<string, string> {
  const secret = ensurePreviewAudienceDiagSecret() || readAudienceDiagSecret()
  return secret ? { [AUDIENCE_DIAG_HEADER]: secret } : {}
}

export type ClientReconcileDecision = {
  eventIdHash: string
  beforeRemovedAt: string | null
  afterRemovedAt: string | null
  decision: 'applied_tombstone' | 'kept_active' | 'applied_active' | 'unchanged' | 'added_active'
}

function hashEventId(eventId: string): string {
  // Lightweight non-crypto hash for client display (server uses sha256).
  let h = 0
  for (let i = 0; i < eventId.length; i += 1) h = (h * 31 + eventId.charCodeAt(i)) >>> 0
  return `c${h.toString(16).padStart(8, '0')}`
}

export function describeReconcileDecisions(
  before: Array<{ eventId: string; removedAt?: string }>,
  after: Array<{ eventId: string; removedAt?: string }>,
  focusIds: string[],
): ClientReconcileDecision[] {
  const beforeMap = new Map(before.map((row) => [row.eventId, row]))
  const afterMap = new Map(after.map((row) => [row.eventId, row]))
  const ids = focusIds.length
    ? focusIds
    : [...new Set([...beforeMap.keys(), ...afterMap.keys()])]
  return ids.slice(0, 12).map((eventId) => {
    const b = beforeMap.get(eventId)
    const a = afterMap.get(eventId)
    const beforeRemovedAt = b?.removedAt || null
    const afterRemovedAt = a?.removedAt || null
    let decision: ClientReconcileDecision['decision'] = 'unchanged'
    if (!b && a && !a.removedAt) decision = 'added_active'
    else if (b && !b.removedAt && a?.removedAt) decision = 'applied_tombstone'
    else if (b?.removedAt && a && !a.removedAt) decision = 'applied_active'
    else if (b && !b.removedAt && a && !a.removedAt) decision = 'kept_active'
    return {
      eventIdHash: hashEventId(eventId),
      beforeRemovedAt,
      afterRemovedAt,
      decision,
    }
  })
}

export function appendClientDiagRing(entry: Record<string, unknown>): void {
  if (typeof window === 'undefined') return
  try {
    const raw = sessionStorage.getItem(AUDIENCE_DIAG_CLIENT_RING_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    const ring = Array.isArray(parsed) ? parsed : []
    ring.push(entry)
    sessionStorage.setItem(
      AUDIENCE_DIAG_CLIENT_RING_KEY,
      JSON.stringify(ring.slice(-CLIENT_RING_MAX)),
    )
  } catch {
    /* ignore */
  }
}

export function readClientDiagRing(): unknown[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = sessionStorage.getItem(AUDIENCE_DIAG_CLIENT_RING_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}
