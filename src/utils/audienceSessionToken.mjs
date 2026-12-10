/** Pure Clerk token gate for Saved sync — no fetch, easy to unit test. */

export const MISSING_CLERK_TOKEN_ERROR =
  'No Clerk session token on this device — try Sign out, then Log in again.'

/**
 * @param {(options?: { skipCache?: boolean }) => Promise<string | null | undefined>} getToken
 * @returns {Promise<string | null>}
 */
export async function resolveClerkSessionToken(getToken) {
  let token = await getToken({ skipCache: true })
  if (!token) token = await getToken()
  return typeof token === 'string' && token.trim() ? token.trim() : null
}

export function missingClerkTokenResult() {
  return {
    ok: false,
    error: MISSING_CLERK_TOKEN_ERROR,
    saves: [],
  }
}
