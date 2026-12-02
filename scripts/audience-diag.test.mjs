import assert from 'node:assert/strict'
import test from 'node:test'
import {
  authorizeAudienceDiag,
  classifyPersistProbe,
  createAudienceDiagCorrelationId,
  describeAudienceDiagProbe,
  hashEventIdForDiag,
  isAudienceDiagEnvironment,
  PREVIEW_DIAG_BOOTSTRAP_SECRET,
} from '../netlify/lib/audience-diag.mjs'

test('diag environment is off for production CONTEXT', () => {
  assert.equal(isAudienceDiagEnvironment({ CONTEXT: 'production', URL: 'https://puddlesmap.com' }), false)
})

test('diag environment is on for deploy-preview', () => {
  assert.equal(
    isAudienceDiagEnvironment({
      CONTEXT: 'deploy-preview',
      URL: 'https://deploy-preview-9--puddlesmap.netlify.app',
    }),
    true,
  )
})

test('query param alone cannot authorize — needs admin session or secret', () => {
  const env = {
    CONTEXT: 'deploy-preview',
    URL: 'https://deploy-preview-9--puddlesmap.netlify.app',
    ADMIN_PASSWORD: 'test-admin',
    ADMIN_SESSION_SECRET: 'test-session',
    AUDIENCE_DIAG_SECRET: 'diag-secret',
  }
  assert.equal(authorizeAudienceDiag({ headers: {}, queryStringParameters: { diag: '1' } }, env), false)
  assert.equal(
    authorizeAudienceDiag({ headers: { 'x-puddles-audience-diag': 'diag-secret' } }, env),
    true,
  )
})

test('Preview bootstrap secret authorizes when AUDIENCE_DIAG_SECRET unset', () => {
  const env = {
    CONTEXT: 'deploy-preview',
    URL: 'https://deploy-preview-9--puddlesmap.netlify.app',
  }
  assert.equal(
    authorizeAudienceDiag({ headers: { 'x-puddles-audience-diag': PREVIEW_DIAG_BOOTSTRAP_SECRET } }, env),
    true,
  )
  assert.equal(
    authorizeAudienceDiag({ headers: { 'x-puddles-audience-diag': 'wrong' } }, env),
    false,
  )
})

test('Preview bootstrap still works when AUDIENCE_DIAG_SECRET is also set', () => {
  const env = {
    CONTEXT: 'deploy-preview',
    URL: 'https://deploy-preview-9--puddlesmap.netlify.app',
    AUDIENCE_DIAG_SECRET: 'diag-secret',
  }
  assert.equal(
    authorizeAudienceDiag({ headers: { 'x-puddles-audience-diag': PREVIEW_DIAG_BOOTSTRAP_SECRET } }, env),
    true,
  )
  assert.equal(
    authorizeAudienceDiag({ headers: { 'x-puddles-audience-diag': 'diag-secret' } }, env),
    true,
  )
})

test('deploy-preview URL wins over mis-set CONTEXT=production', () => {
  assert.equal(
    isAudienceDiagEnvironment({
      CONTEXT: 'production',
      URL: 'https://deploy-preview-9--puddlesmap.netlify.app',
      DEPLOY_URL: 'https://deploy-preview-9--puddlesmap.netlify.app',
    }),
    true,
  )
})

test('request Host deploy-preview wins when env looks like production', () => {
  assert.equal(
    isAudienceDiagEnvironment(
      {
        CONTEXT: 'production',
        SITE_URL: 'https://puddlesmap.com',
      },
      { headers: { host: 'deploy-preview-9--puddlesmap.netlify.app' } },
    ),
    true,
  )
  assert.equal(
    isAudienceDiagEnvironment(
      {
        CONTEXT: 'production',
        SITE_URL: 'https://puddlesmap.com',
      },
      { headers: { host: 'puddlesmap.com' } },
    ),
    false,
  )
})

test('production never accepts bootstrap or env secret', () => {
  const env = {
    CONTEXT: 'production',
    URL: 'https://puddlesmap.com',
    AUDIENCE_DIAG_SECRET: 'diag-secret',
  }
  assert.equal(
    authorizeAudienceDiag({ headers: { 'x-puddles-audience-diag': 'diag-secret' } }, env),
    false,
  )
  assert.equal(
    authorizeAudienceDiag(
      { headers: { 'x-puddles-audience-diag': PREVIEW_DIAG_BOOTSTRAP_SECRET } },
      env,
    ),
    false,
  )
})

test('diag_probe reports headerAccepted with bootstrap', () => {
  const env = {
    CONTEXT: 'deploy-preview',
    URL: 'https://deploy-preview-9--puddlesmap.netlify.app',
  }
  const probe = describeAudienceDiagProbe(
    { headers: { 'x-puddles-audience-diag': PREVIEW_DIAG_BOOTSTRAP_SECRET } },
    env,
  )
  assert.equal(probe.diagEnvironment, true)
  assert.equal(probe.envSecretConfigured, false)
  assert.equal(probe.bootstrapAccepted, true)
  assert.equal(probe.headerAccepted, true)
})

test('correlation ids are unique opaque strings', () => {
  const a = createAudienceDiagCorrelationId()
  const b = createAudienceDiagCorrelationId()
  assert.match(a, /^diag_/)
  assert.notEqual(a, b)
})

test('event id hashing does not echo the raw id', () => {
  const hash = hashEventIdForDiag('seasonal-christmas-tree-lane-palo-alto-2026-12')
  assert.equal(hash.length, 12)
  assert.equal(hash.includes('christmas'), false)
})

test('eventual missing tombstone re-read is inconclusive, not lost-write proof', () => {
  const result = classifyPersistProbe({
    writeAttempted: true,
    writeModified: true,
    beforeWrite: {
      eventIdHash: 'abc',
      savedAt: '2026-11-01T00:00:00.000Z',
      removedAt: '2026-12-02T00:00:00.000Z',
      active: false,
    },
    afterWriteReRead: {
      eventIdHash: 'abc',
      savedAt: '2026-11-01T00:00:00.000Z',
      removedAt: null,
      active: true,
    },
    consistency: 'eventual',
  })
  assert.equal(result.persistProbe, 'eventual_re_read_missing_tombstone')
  assert.equal(result.persistVerdict, 'inconclusive_stale_read_or_lost_write')
})
