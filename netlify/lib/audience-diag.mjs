/**
 * Temporary Preview-only Saved sync diagnostics.
 * Observe-only: no merge/CAS behavior changes.
 */
import crypto from 'node:crypto'
import { hasAdminSession, isAdminAuthEnabled } from './admin-session.mjs'

export const AUDIENCE_DIAG_HEADER = 'x-puddles-audience-diag'
export const AUDIENCE_DIAG_RING_KEY = 'diag/sync-ring'
/**
 * Used only when Deploy Preview has no `AUDIENCE_DIAG_SECRET` Netlify env set.
 * Production CONTEXT never authorizes diag, so this never unlocks prod.
 * Keep in sync with `PREVIEW_DIAG_BOOTSTRAP_SECRET` in audienceSyncDiag.ts.
 */
export const PREVIEW_DIAG_BOOTSTRAP_SECRET = 'puddles-preview-diag-phase1-v1'
const RING_MAX = 40

function readHeader(event, name) {
  const headers = event?.headers || {}
  const lower = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return Array.isArray(value) ? value[0] : value || ''
  }
  return ''
}

function timingSafeEqualString(a, b) {
  const left = Buffer.from(String(a || ''))
  const right = Buffer.from(String(b || ''))
  if (left.length !== right.length) return false
  return crypto.timingSafeEqual(left, right)
}

function audienceDiagUrlHints(env = process.env) {
  return [env.URL, env.DEPLOY_URL, env.DEPLOY_PRIME_URL, env.SITE_URL, env.DEPLOY_ID]
    .filter(Boolean)
    .map((value) => String(value).toLowerCase())
}

function requestHostHint(event) {
  const raw =
    readHeader(event, 'x-forwarded-host') ||
    readHeader(event, 'host') ||
    ''
  return String(raw).split(',')[0].trim().toLowerCase()
}

function looksLikeDeployPreviewHost(value) {
  const text = String(value || '').toLowerCase()
  return text.includes('deploy-preview') || /--[\w-]+\.netlify\.app/.test(text)
}

/**
 * Mirror deploy-scope gate from audience-store (avoid circular import).
 * Production CONTEXT / puddlesmap.com host → diagnostics off.
 * Request Host + deploy-preview URL hints win when CONTEXT/SITE_URL look like production.
 */
export function isAudienceDiagEnvironment(env = process.env, event = null) {
  const host = requestHostHint(event)
  if (looksLikeDeployPreviewHost(host)) return true
  if (host.includes('puddlesmap.com') && !host.includes('netlify.app')) return false

  const context = String(env.CONTEXT || '').trim().toLowerCase()
  const urls = audienceDiagUrlHints(env)
  const joined = urls.join(' ')
  if (looksLikeDeployPreviewHost(joined)) return true
  if (context === 'deploy-preview' || context === 'branch-deploy' || context === 'dev') return true
  if (context === 'production') return false
  if (joined.includes('puddlesmap.com') && !joined.includes('netlify.app')) return false
  if (env.NETLIFY === 'true' || env.AWS_LAMBDA_FUNCTION_NAME || env.LAMBDA_TASK_ROOT) {
    return context !== 'production'
  }
  return false
}

/**
 * Authz: Preview environment AND (admin session cookie OR shared diag secret header).
 * A query string alone must never authorize.
 *
 * On Preview, accept either Netlify `AUDIENCE_DIAG_SECRET` or the Preview bootstrap
 * (so auto-unlocked parent devices work even when a custom env secret is set).
 */
export function authorizeAudienceDiag(event, env = process.env) {
  if (!isAudienceDiagEnvironment(env, event)) return false
  // When admin auth is enabled, a valid admin session authorizes diag on Preview.
  if (isAdminAuthEnabled() && hasAdminSession(event)) return true
  const provided = String(readHeader(event, AUDIENCE_DIAG_HEADER) || '').trim()
  if (!provided) return false
  const envSecret = String(env.AUDIENCE_DIAG_SECRET || '').trim()
  if (envSecret && timingSafeEqualString(provided, envSecret)) return true
  return timingSafeEqualString(provided, PREVIEW_DIAG_BOOTSTRAP_SECRET)
}

/** Observe-only probe for setup verification (no parent data). */
export function describeAudienceDiagProbe(event, env = process.env) {
  const diagEnvironment = isAudienceDiagEnvironment(env, event)
  const envSecretConfigured = Boolean(String(env.AUDIENCE_DIAG_SECRET || '').trim())
  const headerPresent = Boolean(String(readHeader(event, AUDIENCE_DIAG_HEADER) || '').trim())
  const adminSession = isAdminAuthEnabled() && hasAdminSession(event)
  const context = String(env.CONTEXT || '').trim() || null
  const requestHost = requestHostHint(event) || null
  const urlHost = audienceDiagUrlHints(env)
    .map((value) => {
      try {
        return new URL(value).host
      } catch {
        return value.slice(0, 48)
      }
    })
    .filter(Boolean)
    .slice(0, 4)
  return {
    ok: true,
    diagEnvironment,
    context,
    requestHost,
    urlHost,
    envSecretConfigured,
    bootstrapAccepted: diagEnvironment,
    headerPresent,
    adminSession,
    headerAccepted: authorizeAudienceDiag(event, env),
  }
}

export function createAudienceDiagCorrelationId() {
  if (typeof crypto.randomUUID === 'function') return `diag_${crypto.randomUUID()}`
  return `diag_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`
}

/** Stable opaque id for an event — not reversible to title/PII. */
export function hashEventIdForDiag(eventId) {
  const id = String(eventId || '').trim()
  if (!id) return null
  return crypto.createHash('sha256').update(id).digest('hex').slice(0, 12)
}

export function snapshotSaveRowForDiag(row) {
  if (!row?.eventId) return null
  return {
    eventIdHash: hashEventIdForDiag(row.eventId),
    savedAt: typeof row.savedAt === 'string' ? row.savedAt : null,
    removedAt: typeof row.removedAt === 'string' && row.removedAt ? row.removedAt : null,
    active: !row.removedAt || Boolean(row.savedAt && row.removedAt && row.savedAt > row.removedAt),
  }
}

export function findUserSave(state, userId, eventId) {
  return (state?.savedEvents || []).find(
    (row) => row?.userId === userId && row?.eventId === eventId,
  )
}

/**
 * Classify persistence probe under eventual consistency.
 * eventual_re_read_missing alone is NOT proof of a lost write.
 */
export function classifyPersistProbe(input) {
  const {
    writeAttempted,
    writeModified,
    beforeWrite,
    afterWriteReRead,
    consistency,
  } = input
  if (!writeAttempted) {
    return { persistProbe: 'no_write_attempted', persistVerdict: 'n/a' }
  }
  if (writeModified === false) {
    return { persistProbe: 'cas_not_modified', persistVerdict: 'write_rejected_or_noop_race' }
  }
  if (writeModified !== true) {
    return { persistProbe: 'write_result_unknown', persistVerdict: 'inconclusive' }
  }
  const beforeRemoved = beforeWrite?.removedAt || null
  const afterRemoved = afterWriteReRead?.removedAt || null
  if (beforeRemoved && afterRemoved && afterRemoved >= beforeRemoved) {
    return {
      persistProbe: 're_read_has_tombstone',
      persistVerdict: 'consistent_with_persist',
    }
  }
  if (beforeRemoved && !afterRemoved) {
    return {
      persistProbe:
        consistency === 'eventual' ? 'eventual_re_read_missing_tombstone' : 're_read_missing_tombstone',
      persistVerdict:
        consistency === 'eventual'
          ? 'inconclusive_stale_read_or_lost_write'
          : 'suspect_lost_write_or_overwrite',
    }
  }
  if (!beforeRemoved && afterRemoved) {
    return { persistProbe: 're_read_gained_tombstone', persistVerdict: 'consistent_with_persist' }
  }
  return { persistProbe: 're_read_active', persistVerdict: 'consistent_with_active_or_lag' }
}

export function buildIncomingDiagRows(saves = []) {
  return (Array.isArray(saves) ? saves : [])
    .map((row) => {
      if (!row || typeof row !== 'object') return null
      const eventId = typeof row.eventId === 'string' ? row.eventId.trim() : ''
      if (!eventId) return null
      return {
        eventIdHash: hashEventIdForDiag(eventId),
        savedAt: typeof row.savedAt === 'string' ? row.savedAt : null,
        removedAt: typeof row.removedAt === 'string' && row.removedAt ? row.removedAt : null,
      }
    })
    .filter(Boolean)
}

export function buildOutgoingDiagRows(saves = []) {
  return buildIncomingDiagRows(saves)
}

/**
 * @param {object} entry redacted diag entry
 * @param {{ get: Function, setJSON: Function }} store deploy/site store already opened
 */
export async function appendAudienceDiagRing(store, entry) {
  if (!store || !entry) return
  let ring = []
  try {
    const existing = await store.get(AUDIENCE_DIAG_RING_KEY, { type: 'json', consistency: 'eventual' })
    if (Array.isArray(existing)) ring = existing
    else if (Array.isArray(existing?.entries)) ring = existing.entries
  } catch {
    ring = []
  }
  ring = [...ring, entry].slice(-RING_MAX)
  await store.setJSON(AUDIENCE_DIAG_RING_KEY, {
    updatedAt: new Date().toISOString(),
    entries: ring,
  })
}

export async function readAudienceDiagRing(store) {
  if (!store) return []
  try {
    const existing = await store.get(AUDIENCE_DIAG_RING_KEY, { type: 'json', consistency: 'eventual' })
    if (Array.isArray(existing)) return existing
    if (Array.isArray(existing?.entries)) return existing.entries
  } catch {
    /* ignore */
  }
  return []
}
