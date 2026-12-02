import type {
  AudienceAdminView,
  AudienceContinueResponse,
  AudienceSavePayload,
  NewsletterSignupSource,
} from '../types/audience'
import { missingClerkTokenResult, resolveClerkSessionToken } from './audienceSessionToken.mjs'
import {
  audienceDiagHeaders,
  createClientDiagCorrelationId,
  type ClientReconcileDecision,
} from './audienceSyncDiag'

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    return (await response.json()) as Record<string, unknown>
  } catch {
    return {}
  }
}

function asContinue(body: Record<string, unknown>, ok: boolean): AudienceContinueResponse {
  return {
    ok,
    error: typeof body.error === 'string' ? body.error : ok ? undefined : 'Request failed.',
    userId: typeof body.userId === 'string' ? body.userId : undefined,
    email: typeof body.email === 'string' ? body.email : undefined,
    emailVerified: Boolean(body.emailVerified),
    saves: Array.isArray(body.saves)
      ? body.saves
          .filter(
            (row): row is { eventId: string; savedAt?: string; removedAt?: string; reminderEnabled?: boolean } =>
              Boolean(
                row &&
                  typeof row === 'object' &&
                  typeof (row as { eventId?: unknown }).eventId === 'string',
              ),
          )
          .map((row) => {
            const savedAt =
              typeof row.savedAt === 'string' && row.savedAt
                ? row.savedAt
                : new Date().toISOString()
            const removedAt =
              typeof row.removedAt === 'string' && row.removedAt ? row.removedAt : undefined
            return {
              eventId: row.eventId,
              savedAt,
              ...(removedAt ? { removedAt } : {}),
              ...(row.reminderEnabled === true ? { reminderEnabled: true as const } : {}),
            }
          })
      : [],
    ...(body._diag && typeof body._diag === 'object'
      ? { _diag: body._diag as Record<string, unknown> }
      : {}),
  }
}

export async function continueAudience(input: {
  email: string
  userId?: string
  saves: AudienceSavePayload[]
}): Promise<AudienceContinueResponse> {
  const response = await fetch('/api/audience', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'continue',
      email: input.email,
      userId: input.userId,
      saves: input.saves,
    }),
  })
  const body = await readJson(response)
  return asContinue(body, response.ok && body.ok !== false)
}

export async function requestAudienceLogin(input: {
  email: string
  userId?: string
  saves: AudienceSavePayload[]
}): Promise<AudienceContinueResponse & { sent?: boolean; throttled?: boolean }> {
  const response = await fetch('/api/audience', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'request_login',
      email: input.email,
      userId: input.userId,
      saves: input.saves,
    }),
  })
  const body = await readJson(response)
  return {
    ...asContinue(body, response.ok && body.ok !== false),
    sent: Boolean(body.sent),
    throttled: Boolean(body.throttled),
  }
}

export async function fetchSavedSession(): Promise<AudienceContinueResponse> {
  const response = await fetch('/api/audience', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'session' }),
  })
  const body = await readJson(response)
  return {
    ...asContinue(body, response.ok && body.ok !== false),
    email: typeof body.email === 'string' ? body.email : undefined,
  }
}

export async function syncAudienceSaves(input: {
  userId: string
  saves: AudienceSavePayload[]
}): Promise<AudienceContinueResponse> {
  const response = await fetch('/api/audience', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'sync_saves',
      userId: input.userId,
      saves: input.saves,
    }),
  })
  const body = await readJson(response)
  return asContinue(body, response.ok && body.ok !== false)
}

/** Merge local saves into Blobs for the signed-in Clerk user. */
export async function syncClerkAudienceSaves(input: {
  saves: AudienceSavePayload[]
  getToken: (options?: { skipCache?: boolean }) => Promise<string | null>
  diagTrigger?: string
  diagCorrelationId?: string
}): Promise<AudienceContinueResponse> {
  // Prefer a fresh token — cached session JWTs expire while the UI still looks signed in.
  const token = await resolveClerkSessionToken(input.getToken)
  if (!token) {
    return missingClerkTokenResult()
  }
  const diagCorrelationId = input.diagCorrelationId || createClientDiagCorrelationId()
  const response = await fetch('/api/audience', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...audienceDiagHeaders(),
    },
    body: JSON.stringify({
      action: 'clerk_session',
      // Body fallback when a proxy/rewrite drops the Authorization header.
      sessionToken: token,
      saves: input.saves,
      diagTrigger: input.diagTrigger || 'clerk_session',
      diagCorrelationId,
    }),
  })
  const body = await readJson(response)
  return asContinue(body, response.ok && body.ok !== false)
}

export async function subscribeNewsletter(input: {
  email: string
  signupSource: NewsletterSignupSource
}): Promise<{ ok: boolean; error?: string; alreadySubscribed?: boolean }> {
  const response = await fetch('/api/audience', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'subscribe_newsletter',
      email: input.email,
      signupSource: input.signupSource,
    }),
  })
  const body = await readJson(response)
  return {
    ok: response.ok && body.ok !== false,
    error: typeof body.error === 'string' ? body.error : undefined,
    alreadySubscribed: Boolean(body.alreadySubscribed),
  }
}

/** Preview setup check — no Clerk / no parent data. */
export async function probeAudienceDiag(): Promise<{
  ok: boolean
  diagEnvironment?: boolean
  envSecretConfigured?: boolean
  bootstrapAccepted?: boolean
  headerPresent?: boolean
  adminSession?: boolean
  headerAccepted?: boolean
  context?: string | null
  error?: string
}> {
  const response = await fetch('/api/audience', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...audienceDiagHeaders(),
    },
    body: JSON.stringify({ action: 'diag_probe' }),
  })
  const body = await readJson(response)
  if (!response.ok) {
    return { ok: false, error: typeof body.error === 'string' ? body.error : 'Probe failed.' }
  }
  return {
    ok: body.ok !== false,
    diagEnvironment: Boolean(body.diagEnvironment),
    envSecretConfigured: Boolean(body.envSecretConfigured),
    bootstrapAccepted: Boolean(body.bootstrapAccepted),
    headerPresent: Boolean(body.headerPresent),
    adminSession: Boolean(body.adminSession),
    headerAccepted: Boolean(body.headerAccepted),
    context: typeof body.context === 'string' ? body.context : null,
  }
}

/** Upload client reconcile decisions into the shared Preview server ring (Admin can read both devices). */
export async function postAudienceDiagClientReconcile(input: {
  correlationId: string
  trigger: string
  clientReconcile: ClientReconcileDecision[]
}): Promise<boolean> {
  try {
    const response = await fetch('/api/audience', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...audienceDiagHeaders(),
      },
      body: JSON.stringify({
        action: 'diag_client_reconcile',
        correlationId: input.correlationId,
        trigger: input.trigger,
        clientReconcile: input.clientReconcile,
      }),
    })
    return response.ok
  } catch {
    return false
  }
}

export async function fetchAudienceAdmin(): Promise<AudienceAdminView> {
  const response = await fetch('/api/audience', {
    method: 'GET',
    credentials: 'same-origin',
    headers: {
      ...audienceDiagHeaders(),
    },
  })
  const body = await readJson(response)
  if (!response.ok || body.ok === false) {
    return {
      ok: false,
      error: typeof body.error === 'string' ? body.error : 'Could not load audience.',
      rows: [],
      summary: { total: 0, parents: 0, verified: 0, newsletterOnly: 0, overlap: 0, subscribed: 0 },
    }
  }
  return {
    ok: true,
    rows: Array.isArray(body.rows) ? (body.rows as AudienceAdminView['rows']) : [],
    summary:
      body.summary && typeof body.summary === 'object'
        ? (body.summary as AudienceAdminView['summary'])
        : { total: 0, parents: 0, verified: 0, newsletterOnly: 0, overlap: 0, subscribed: 0 },
    ...(body._diagMeta && typeof body._diagMeta === 'object'
      ? { _diagMeta: body._diagMeta as Record<string, unknown> }
      : {}),
    ...(Array.isArray(body._diagRing) ? { _diagRing: body._diagRing } : {}),
  }
}

export async function patchAudienceAdmin(input: {
  action: 'verify' | 'unsubscribe'
  userId?: string
  email?: string
}): Promise<AudienceAdminView> {
  const response = await fetch('/api/audience', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const body = await readJson(response)
  if (!response.ok || body.ok === false) {
    return {
      ok: false,
      error: typeof body.error === 'string' ? body.error : 'Could not update audience.',
      rows: [],
      summary: { total: 0, parents: 0, verified: 0, newsletterOnly: 0, overlap: 0, subscribed: 0 },
    }
  }
  return {
    ok: true,
    rows: Array.isArray(body.rows) ? (body.rows as AudienceAdminView['rows']) : [],
    summary:
      body.summary && typeof body.summary === 'object'
        ? (body.summary as AudienceAdminView['summary'])
        : { total: 0, parents: 0, verified: 0, newsletterOnly: 0, overlap: 0, subscribed: 0 },
  }
}
