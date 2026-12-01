import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { emptyAudience, upsertClerkParent } from '../src/utils/audienceCore.mjs'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audience-store-'))
process.env.AUDIENCE_STORE = 'file'
process.env.AUDIENCE_PATH = path.join(dir, 'audience.json')

const {
  applyClerkParent,
  applyContinue,
  applySubscribeNewsletter,
  audienceConsistency,
  mutationConsistency,
  readAudienceView,
  runAudienceCompareAndSwap,
  useDeployScopedAudienceStore,
} = await import('../netlify/lib/audience-store.mjs')

test('edge-only blob context does not request a strong read', () => {
  assert.equal(audienceConsistency({ edgeURL: 'https://edge.example', siteID: 's', token: 't' }), 'eventual')
  assert.equal(
    audienceConsistency({
      edgeURL: 'https://edge.example',
      uncachedEdgeURL: 'https://uncached.example',
      siteID: 's',
      token: 't',
    }),
    'strong',
  )
  assert.equal(audienceConsistency({ apiURL: 'https://api.netlify.com', siteID: 's', token: 't' }), 'strong')
})

test('mutationConsistency never forces strong without uncachedEdgeURL', () => {
  assert.equal(mutationConsistency(null), 'eventual')
  assert.equal(mutationConsistency({ edgeURL: 'https://edge.example', siteID: 's', token: 't' }), 'eventual')
  assert.equal(
    mutationConsistency({
      edgeURL: 'https://edge.example',
      uncachedEdgeURL: 'https://uncached.example',
      siteID: 's',
      token: 't',
    }),
    'strong',
  )
  assert.equal(mutationConsistency({ apiURL: 'https://api.netlify.com', siteID: 's', token: 't' }), 'strong')
})

test('Deploy Preview and branch deploys use deploy-scoped audience blobs', () => {
  assert.equal(useDeployScopedAudienceStore({ CONTEXT: 'deploy-preview' }), true)
  assert.equal(useDeployScopedAudienceStore({ CONTEXT: 'branch-deploy' }), true)
  assert.equal(useDeployScopedAudienceStore({ CONTEXT: 'dev' }), true)
  assert.equal(useDeployScopedAudienceStore({ CONTEXT: 'production' }), false)
  assert.equal(useDeployScopedAudienceStore({}), false)
})

test('missing CONTEXT still isolates Deploy Preview hosts from production blobs', () => {
  assert.equal(
    useDeployScopedAudienceStore({
      URL: 'https://deploy-preview-9--puddlesmap.netlify.app',
      NETLIFY: 'true',
    }),
    true,
  )
  assert.equal(
    useDeployScopedAudienceStore({
      DEPLOY_PRIME_URL: 'https://deploy-preview-9--puddlesmap.netlify.app',
      AWS_LAMBDA_FUNCTION_NAME: 'audience',
    }),
    true,
  )
  assert.equal(
    useDeployScopedAudienceStore({
      URL: 'https://puddlesmap.com',
      CONTEXT: 'production',
      NETLIFY: 'true',
    }),
    false,
  )
  // Unknown Netlify runtime with no production proof → isolate rather than write live store.
  assert.equal(useDeployScopedAudienceStore({ NETLIFY: 'true' }), true)
})

test('file store keeps a parent and a newsletter signup', async () => {
  const parent = await applyContinue({
    email: 'parent@example.com',
    userId: 'saved_store_test',
    saves: [{ eventId: 'storytime', savedAt: '2026-10-22T18:00:00.000Z' }],
  })
  assert.equal(parent.ok, true)

  const subscribed = await applySubscribeNewsletter({
    email: 'list@example.com',
    signupSource: 'puddles_picks',
  })
  assert.equal(subscribed.ok, true)

  const view = await readAudienceView()
  const emails = view.rows.map((row) => row.email).sort()
  assert.deepEqual(emails, ['list@example.com', 'parent@example.com'])
})

test('file store keeps a Clerk account signup and saved events for admin', async () => {
  const synced = await applyClerkParent({
    userId: 'user_clerk_admin',
    email: 'clerk.parent@example.com',
    saves: [
      { eventId: 'pumpkin-patch', savedAt: '2026-11-18T16:00:00.000Z' },
      { eventId: 'storytime', savedAt: '2026-11-19T16:00:00.000Z' },
    ],
  })
  assert.equal(synced.ok, true)
  assert.equal(synced.emailVerified, true)
  assert.equal(synced.saves.length, 2)

  const view = await readAudienceView()
  const row = view.rows.find((item) => item.email === 'clerk.parent@example.com')
  assert.ok(row)
  assert.equal(row.hasAccount, true)
  assert.equal(row.savedCount, 2)
  assert.equal(view.summary.parents >= 1, true)
})

test('identical Clerk sync leaves file payload unchanged', async () => {
  const email = 'noop.store@example.com'
  const saves = [{ eventId: 'library-hour', savedAt: '2026-11-20T16:00:00.000Z' }]
  const first = await applyClerkParent({
    userId: 'user_noop_store',
    email,
    saves,
  })
  assert.equal(first.ok, true)
  const before = fs.readFileSync(process.env.AUDIENCE_PATH, 'utf8')

  const second = await applyClerkParent({
    userId: 'user_noop_store',
    email,
    saves,
  })
  assert.equal(second.ok, true)
  assert.equal(second.saves.length, 1)
  const after = fs.readFileSync(process.env.AUDIENCE_PATH, 'utf8')
  assert.equal(after, before)
})

test('compare-and-swap re-reads after conflict then succeeds', async () => {
  let reads = 0
  let writes = 0
  let etag = 'v1'
  const base = emptyAudience()

  const result = await runAudienceCompareAndSwap({
    maxAttempts: 4,
    read: async () => {
      reads += 1
      return { state: structuredClone(base), etag, backend: 'mock' }
    },
    write: async (loaded) => {
      writes += 1
      if (loaded.etag === 'v1' && writes === 1) {
        etag = 'v2'
        return false
      }
      return true
    },
    apply: (state) =>
      upsertClerkParent(state, {
        userId: 'user_cas',
        email: 'cas@example.com',
        saves: [{ eventId: 'cas-event', savedAt: '2026-11-21T00:00:00.000Z' }],
      }),
  })

  assert.equal(result.ok, true)
  assert.equal(result.saves.length, 1)
  assert.equal(reads, 2)
  assert.equal(writes, 2)
})

test('compare-and-swap fails when strong reads keep erroring', async () => {
  const result = await runAudienceCompareAndSwap({
    maxAttempts: 3,
    read: async () => {
      throw new Error('Strong blob read unavailable')
    },
    write: async () => true,
    apply: () => ({ ok: true, state: emptyAudience() }),
  })
  assert.equal(result.ok, false)
  assert.equal(result.status, 503)
  assert.match(result.error, /Strong blob read unavailable/)
})

