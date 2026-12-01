import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { connectLambda, getDeployStore, getStore, setEnvironmentContext } from '@netlify/blobs'
function onNetlifyRuntime() {
  const cwd = process.cwd()
  if (cwd === '/var/task' || cwd.startsWith('/var/task/')) return true
  const env = process.env
  return env.NETLIFY === 'true' || Boolean(env.AWS_LAMBDA_FUNCTION_NAME) || Boolean(env.LAMBDA_TASK_ROOT)
}
import { sendMagicLinkEmail, setLoopsContactUserId, upsertNewsletterContact } from './loops.mjs'
import {
  buildAudienceRows,
  consumeLoginToken,
  continueWithEmail,
  emptyAudience,
  isActiveSave,
  issueLoginToken,
  mapSaveForClient,
  setNewsletterProviderContactId,
  setSaveReminder,
  subscribeNewsletter,
  summarizeAudience,
  syncSaves,
  unsubscribeNewsletter,
  upsertClerkParent,
  verifyParentEmail,
} from '../../src/utils/audienceCore.mjs'

/**
 * @typedef {object} AudienceMutation
 * @property {boolean} ok
 * @property {string} [error]
 * @property {number} [status]
 * @property {string} [userId]
 * @property {boolean} [emailVerified]
 * @property {unknown} [saves]
 * @property {boolean} [alreadySubscribed]
 * @property {object} [state]
 */

function readBlobContext() {
  const raw = globalThis.netlifyBlobsContext || process.env.NETLIFY_BLOBS_CONTEXT
  if (typeof raw !== 'string' || !raw) return null
  try {
    return JSON.parse(Buffer.from(raw, 'base64').toString('utf8'))
  } catch {
    return null
  }
}

function lambdaBlobPayload(event) {
  if (!event || typeof event.blobs !== 'string' || !event.blobs) return null
  try {
    return JSON.parse(Buffer.from(event.blobs, 'base64').toString('utf8'))
  } catch {
    return null
  }
}

function uncachedEdgeURLFromPayload(payload) {
  if (!payload || typeof payload !== 'object') return ''
  const value = payload.uncached_url || payload.uncachedURL || payload.uncachedEdgeURL
  return typeof value === 'string' ? value : ''
}

/** Strong reads need an uncached edge URL. Edge-only Lambda context cannot do them. */
export function audienceConsistency(context) {
  if (context?.edgeURL && !context?.uncachedEdgeURL) return 'eventual'
  return 'strong'
}

/**
 * CAS / mutation reads: request strong only when the runtime can actually serve it.
 * Deploy Preview and edge-only contexts lack `uncachedEdgeURL`; forcing strong fails with:
 * "Netlify Blobs has failed to perform a read using strong consistency…"
 */
export function mutationConsistency(context = readBlobContext()) {
  if (context?.uncachedEdgeURL || context?.uncachedURL || context?.uncached_url) return 'strong'
  if (context?.apiURL) return 'strong'
  return 'eventual'
}

/**
 * Prefer per-request Lambda Blobs credentials when present.
 *
 * A site-env `NETLIFY_BLOBS_CONTEXT` can go stale ("Failed to decode token: Token
 * expired") and must not block `connectLambda(event)`, which carries a fresh token.
 * After connectLambda, restore uncachedEdgeURL/apiURL so strong admin reads still work.
 */
export function bindAudienceRequest(event) {
  const existing = readBlobContext()
  const payload = lambdaBlobPayload(event)
  const uncached = uncachedEdgeURLFromPayload(payload)

  if (payload) {
    try {
      connectLambda(event)
      const current = readBlobContext() || {}
      const uncachedEdgeURL =
        uncached || existing?.uncachedEdgeURL || current.uncachedEdgeURL || ''
      const next = { ...current }
      if (uncachedEdgeURL) next.uncachedEdgeURL = uncachedEdgeURL
      if (existing?.apiURL && !next.apiURL) next.apiURL = existing.apiURL
      if (next.uncachedEdgeURL || next.apiURL) setEnvironmentContext(next)
    } catch (error) {
      console.error('[audience] Could not connect blob storage', error)
    }
    return
  }

  // Local / non-Lambda: keep whatever env context is already configured.
  if (existing?.siteID && existing?.token) return
}

function useFileStore() {
  if (process.env.AUDIENCE_STORE === 'file') return true
  if (process.env.AUDIENCE_STORE === 'blobs') return false
  return !onNetlifyRuntime()
}

/**
 * Site-scoped getStore('audience') is shared by production AND Deploy Previews.
 * Non-production contexts must use getDeployStore so preview QA cannot rewrite live saves.
 *
 * Important: Netlify Functions sometimes omit CONTEXT at runtime. Empty CONTEXT used to
 * fall through to getStore and write production — detect preview hosts as a backup.
 * @see https://www.netlify.com/knowledge-base/why-your-deploy-preview-can-delete-netlify-blobs-data/
 */
export function useDeployScopedAudienceStore(env = process.env) {
  const context = String(env.CONTEXT || '').trim().toLowerCase()
  if (context === 'production') return false
  if (context === 'deploy-preview' || context === 'branch-deploy' || context === 'dev') {
    return true
  }

  const urls = [env.URL, env.DEPLOY_URL, env.DEPLOY_PRIME_URL, env.SITE_URL]
    .filter(Boolean)
    .map((value) => String(value).toLowerCase())
  const joined = urls.join(' ')
  if (joined.includes('deploy-preview') || /--[\w-]+\.netlify\.app/.test(joined)) {
    return true
  }
  // Custom production domain → shared store. Unknown Netlify runtime → isolate (safe default).
  if (joined.includes('puddlesmap.com') && !joined.includes('netlify.app')) return false
  if (env.NETLIFY === 'true' || env.AWS_LAMBDA_FUNCTION_NAME || env.LAMBDA_TASK_ROOT) {
    return context !== 'production'
  }
  return false
}

function blobsErrorMessage(error) {
  const message = error instanceof Error ? error.message : String(error || 'Audience storage failed.')
  if (/token expired|failed to decode token/i.test(message)) {
    return (
      'Netlify Blobs token expired. In Netlify → Site configuration → Environment variables, ' +
      'delete NETLIFY_BLOBS_CONTEXT if it was set manually — Functions inject a fresh token per request. ' +
      'Then redeploy or retry.'
    )
  }
  return message
}

function openAudienceBlobStore(consistency) {
  if (useDeployScopedAudienceStore()) {
    return getDeployStore({ name: 'audience', consistency })
  }
  return getStore({ name: 'audience', consistency })
}

function openBlobStore() {
  const consistency = audienceConsistency(readBlobContext())
  try {
    return { store: openAudienceBlobStore(consistency), consistency }
  } catch (error) {
    throw new Error(blobsErrorMessage(error))
  }
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Audience storage timed out')), ms)
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

function rootDir() {
  if (process.env.AUDIENCE_DIR) return process.env.AUDIENCE_DIR
  if (onNetlifyRuntime()) return '/tmp/audience'
  return path.join(process.cwd(), 'data')
}

function statePath() {
  if (process.env.AUDIENCE_PATH) return process.env.AUDIENCE_PATH
  return path.join(rootDir(), 'audience.local.json')
}

function fileReadState() {
  try {
    return { ...emptyAudience(), ...JSON.parse(fs.readFileSync(statePath(), 'utf8')) }
  } catch {
    return emptyAudience()
  }
}

function fileWriteState(state) {
  const file = statePath()
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`
  fs.writeFileSync(temp, `${JSON.stringify(state, null, 2)}\n`)
  fs.renameSync(temp, file)
}

function audiencePayload(state) {
  return {
    parents: state.parents || [],
    savedEvents: state.savedEvents || [],
    newsletter: state.newsletter || [],
    loginTokens: state.loginTokens || [],
  }
}

/**
 * @param {import('@netlify/blobs').Store} store
 * @param {'strong' | 'eventual'} consistency
 * @param {{ allowEventualFallback?: boolean }} [options]
 */
async function readBlobState(store, consistency, options = {}) {
  const allowEventualFallback = options.allowEventualFallback !== false
  try {
    return await withTimeout(store.getWithMetadata('state', { type: 'json', consistency }), 8000)
  } catch (error) {
    // Admin/session reads may fall back so the UI is not stuck empty.
    // Mutation CAS must never fall back — eventual etags cause false conflicts.
    if (
      allowEventualFallback &&
      consistency === 'strong' &&
      !/token expired|failed to decode token/i.test(String(error))
    ) {
      console.error('[audience] Strong blob read failed; retrying eventual', error)
      return withTimeout(store.getWithMetadata('state', { type: 'json', consistency: 'eventual' }), 8000)
    }
    throw new Error(blobsErrorMessage(error))
  }
}

/**
 * @param {{ forMutation?: boolean }} [options]
 * forMutation: prefer strong CAS when available; never request strong without uncachedEdgeURL/apiURL.
 */
export async function readState(options = {}) {
  const forMutation = options.forMutation === true
  if (useFileStore()) {
    return { state: fileReadState(), etag: null, backend: 'file', store: null }
  }

  if (forMutation) {
    const consistency = mutationConsistency()
    let store
    try {
      store = openAudienceBlobStore(consistency)
    } catch (error) {
      throw new Error(blobsErrorMessage(error))
    }
    // Do not fall back across consistency modes mid-CAS (mixed etags). Pick one mode above.
    const saved = await readBlobState(store, consistency, { allowEventualFallback: false })
    if (!saved) return { state: emptyAudience(), etag: null, backend: 'blobs', store }
    return {
      state: { ...emptyAudience(), ...(saved.data || {}) },
      etag: saved.etag || null,
      backend: 'blobs',
      store,
    }
  }

  const { store, consistency } = openBlobStore()
  const saved = await readBlobState(store, consistency, { allowEventualFallback: true })
  if (!saved) return { state: emptyAudience(), etag: null, backend: 'blobs', store }
  return {
    state: { ...emptyAudience(), ...(saved.data || {}) },
    etag: saved.etag || null,
    backend: 'blobs',
    store,
  }
}

export async function writeState(loaded, state) {
  const payload = audiencePayload(state)
  if (loaded.backend !== 'blobs') {
    fileWriteState(payload)
    return true
  }
  const options = loaded.etag ? { onlyIfMatch: loaded.etag } : { onlyIfNew: true }
  const result = await withTimeout(loaded.store.setJSON('state', payload, options), 8000)
  return Boolean(result?.modified)
}

let writeChain = Promise.resolve()
function withWriteLock(fn) {
  const run = writeChain.then(fn, fn)
  writeChain = run.then(
    () => {},
    () => {},
  )
  return run
}

/**
 * Bounded compare-and-swap: re-read before every write attempt.
 * Exported for regression tests with injected IO.
 *
 * @param {{
 *   read: () => Promise<{ state: object, etag?: string | null, backend?: string, store?: unknown }>,
 *   write: (loaded: object, state: object) => Promise<boolean>,
 *   apply: (state: object) => AudienceMutation,
 *   maxAttempts?: number,
 * }} io
 */
export async function runAudienceCompareAndSwap(io) {
  const maxAttempts = typeof io.maxAttempts === 'number' ? io.maxAttempts : 4
  let lastReadError = null
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let loaded
    try {
      loaded = await io.read()
      lastReadError = null
    } catch (error) {
      lastReadError = error
      continue
    }
    const result = io.apply(loaded.state)
    if (!result?.ok) return result
    if (!result.state) return result
    const modified = await io.write(loaded, result.state)
    if (modified) return result
  }
  if (lastReadError) {
    return {
      ok: false,
      error: lastReadError instanceof Error ? lastReadError.message : String(lastReadError),
      status: 503,
    }
  }
  return {
    ok: false,
    error: 'Audience list was updated at the same time. Try again.',
    status: 503,
  }
}

/** @param {(state: ReturnType<typeof emptyAudience>) => AudienceMutation} apply */
async function mutate(apply) {
  return withWriteLock(() =>
    runAudienceCompareAndSwap({
      read: () => readState({ forMutation: true }),
      write: writeState,
      apply,
      maxAttempts: 4,
    }),
  )
}

/** @returns {Promise<AudienceMutation>} */
export async function applyContinue(input) {
  return mutate((state) => continueWithEmail(state, input))
}

/** @returns {Promise<AudienceMutation>} */
export async function applySyncSaves(input) {
  return mutate((state) => syncSaves(state, input))
}

/** @returns {Promise<AudienceMutation>} */
export async function applyClerkParent(input) {
  return mutate((state) => upsertClerkParent(state, input))
}

/** @returns {Promise<AudienceMutation>} */
export async function applySetSaveReminder(input) {
  return mutate((state) => setSaveReminder(state, input))
}

function hashLoginToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function createLoginTokenSecret() {
  return crypto.randomBytes(32).toString('base64url')
}

/** @returns {Promise<AudienceMutation>} */
export async function applySubscribeNewsletter(input) {
  const result = await mutate((state) => subscribeNewsletter(state, input))
  if (!result?.ok) return result
  const parent = (result.state?.parents || []).find((row) => row.email === result.email)
  const loops = await upsertNewsletterContact({
    email: result.email,
    userId: parent?.emailVerifiedAt ? parent.userId : undefined,
    subscribed: true,
    source: input?.signupSource || 'puddles_picks',
  })
  if (loops.id) {
    await mutate((state) => ({
      ok: true,
      state: setNewsletterProviderContactId(state, result.email, loops.id),
    }))
  }
  return result
}

/** @returns {Promise<AudienceMutation>} */
export async function applyVerifyParent(input) {
  return mutate((state) => verifyParentEmail(state, input))
}

/** @returns {Promise<AudienceMutation>} */
export async function applyUnsubscribeNewsletter(input) {
  const result = await mutate((state) => unsubscribeNewsletter(state, input))
  if (result?.ok) {
    await upsertNewsletterContact({
      email: input?.email,
      subscribed: false,
      source: 'admin',
    })
  }
  return result
}

/** @returns {Promise<AudienceMutation>} */
export async function applyRequestLogin(input, { origin } = {}) {
  const secret = createLoginTokenSecret()
  const tokenHash = hashLoginToken(secret)
  const issued = await mutate((state) =>
    issueLoginToken(state, { email: input?.email, userId: input?.userId, tokenHash }),
  )
  if (!issued?.ok) return issued
  if (issued.throttled) return { ...issued, sent: true, throttled: true }

  const loginUrl = `${String(origin || '').replace(/\/$/, '')}/saved/verify?token=${encodeURIComponent(secret)}`
  const sent = await sendMagicLinkEmail({ email: issued.email, loginUrl })
  if (!sent.ok) {
    return { ok: false, error: 'Could not send the sign-in email.', status: 502 }
  }
  return { ok: true, sent: true, skipped: Boolean(sent.skipped), userId: issued.userId, email: issued.email }
}

/** @returns {Promise<AudienceMutation>} */
export async function applyConsumeLoginToken(input) {
  const tokenHash = hashLoginToken(String(input?.token || ''))
  const result = await mutate((state) => consumeLoginToken(state, { tokenHash }))
  if (result?.ok && result.parent?.email) {
    await setLoopsContactUserId({ email: result.parent.email, userId: result.parent.userId })
  }
  return result
}

export async function readParentSessionView(userId) {
  const { state } = await readState()
  const parent = (state.parents || []).find((row) => row.userId === userId)
  if (!parent?.emailVerifiedAt) return { ok: false, error: 'Not signed in.', status: 401 }
  const saves = (state.savedEvents || [])
    .filter((row) => row.userId === userId && isActiveSave(row))
    .map(mapSaveForClient)
    .filter(Boolean)
  return {
    ok: true,
    userId: parent.userId,
    email: parent.email,
    emailVerified: true,
    saves,
    remindersGloballyEnabled: parent.remindersGloballyEnabled !== false,
  }
}

export async function readAudienceView() {
  const { state } = await readState()
  const rows = buildAudienceRows(state)
  return {
    ok: true,
    rows,
    summary: summarizeAudience(rows),
  }
}
