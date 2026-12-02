/**
 * Abort in-flight Saved sync when the signed-in Clerk user changes or signs out.
 * Prevents uploading one account's local payload with another account's token,
 * and prevents applying another account's remote saves onto shared localStorage.
 */

/**
 * @param {string | null | undefined} expectedUserId user id this sync job was started for
 * @param {string | null | undefined} currentUserId live Clerk user id (ref)
 * @returns {boolean}
 */
export function isSavedSyncStillForUser(expectedUserId, currentUserId) {
  if (typeof expectedUserId !== 'string' || !expectedUserId.trim()) return false
  if (typeof currentUserId !== 'string' || !currentUserId.trim()) return false
  return expectedUserId.trim() === currentUserId.trim()
}
