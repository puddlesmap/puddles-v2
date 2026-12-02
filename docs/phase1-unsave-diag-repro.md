# Phase 1 — Controlled Unsave diagnostics (Preview)

**Host (both devices + Admin):** https://deploy-preview-9--puddlesmap.netlify.app  

Do **not** use puddlesmap.com for this pass. Do **not** clear localStorage. Do **not** loop logout/login.

## Unlock diagnostics

Diagnostics require **Deploy Preview** plus one of:

1. **Admin session** (signed into Preview `/admin`), or  
2. Shared secret header: Netlify Preview env `AUDIENCE_DIAG_SECRET`, then in Preview Admin → Audience → “Save secret for this browser” (sessionStorage). Paste the **same** secret on Device A and Device B browsers.

A URL query parameter alone does **not** unlock diag.

## One sequence (one event, two devices)

1. **Baseline** — On Device A and Device B, signed in as the same account, save **one** event. Confirm it appears on both (save sync already works).
2. **Unsave on A** — Unsave that event once. Wait for sync (no logout).
3. **Peer sync on B** — Bring Device B to foreground (focus/tab). Wait ~5s. Do **not** unsave/save again.
4. **Preview Admin** — Open `/admin/audience`, Refresh. Note whether that account’s **Saved Events** count / list still shows the event.
5. **Capture** — On Admin Audience page, copy the **Saved sync diagnostics** JSON (`serverRing` + `clientRing`), or from DevTools Network filter `/api/audience` and export the `clerk_session` responses’ `_diag` objects (redact nothing else needed — emails are already omitted from `_diag`).

## What to look for (first failing step)

Use the same `correlationId` across A’s unsave entry and B’s peer entry:

| If you see… | First failing step |
| --- | --- |
| A’s `incoming` lacks `removedAt` | Missing from request |
| A’s `serverAfterMerge` lacks tombstone | Rejected during merge |
| A’s `writeNoop` / `writeModified: false` with tombstone expected | Not persisted (CAS/noop) |
| A’s persist shows tombstone, B’s `serverBeforeMerge` is active, B’s `serverAfterMerge` active | Overwritten by stale peer **or** B never saw tombstone |
| A persist tombstone, B `serverBeforeMerge` has tombstone, B response `outgoing` lacks it | Persisted but not returned |
| B `outgoing` has tombstone, B `clientReconcile` is `kept_active` | Returned but not applied |
| `persistVerdict: inconclusive_stale_read_or_lost_write` | **Not** proof of lost write — compare B before/after + later Admin refresh |

## Path 2 note

Admin has **no** remove-saved-event control. This pass only checks whether Admin **reflects** user Unsave (read path). Do not expect an Admin delete button.
