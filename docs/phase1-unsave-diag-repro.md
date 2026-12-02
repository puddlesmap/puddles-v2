# Phase 1 — Controlled Unsave diagnostics (Preview)

**Host (both devices + Admin):** https://deploy-preview-9--puddlesmap.netlify.app  

Do **not** use puddlesmap.com for this pass. Do **not** clear localStorage. Do **not** loop logout/login.

## Unlock diagnostics (no DevTools)

On Deploy Preview, parent browsers **auto-install** a Preview bootstrap diag secret into `sessionStorage` the first time Saved sync runs (or when you open Admin → Audience). You do **not** need mobile DevTools or Network inspection.

Optional Netlify env `AUDIENCE_DIAG_SECRET` (Deploy Preview context only) is also accepted when set. Parent devices still auto-use the Preview bootstrap — both unlock diag on Preview. Netlify UI/CLI was not available in this agent session; probe showed an env secret already configured on the site.

A URL query parameter alone does **not** unlock diag.

### Desktop (Admin capture machine)

1. Open https://deploy-preview-9--puddlesmap.netlify.app/admin and sign in with the admin password.
2. Go to **Audience**.
3. Confirm the probe line shows `diagEnvironment=true` and `headerAccepted=true` (click **Verify probe** if needed).
4. Leave this tab open for **Refresh diag ring** after the repro. You do **not** need to enter a secret unless you set a custom Netlify `AUDIENCE_DIAG_SECRET`.

### Desktop parent device (Device A)

1. Open the same Preview host `/saved` (or any page) signed in as the test parent.
2. No secret typing required — bootstrap auto-enables on this hostname.
3. Proceed with the sequence below.

### Mobile parent device (Device B)

1. Open the same Preview host in the phone browser, signed in as the **same** parent account.
2. No DevTools and no secret field — bootstrap auto-enables when Saved sync runs.
3. Keep the phone on `/saved` for the peer sync step.

## Where the secret lives (if you need it)

| Place | What |
| --- | --- |
| Netlify → Site → Environment variables → **Deploy Previews** only | Optional `AUDIENCE_DIAG_SECRET` (not set → bootstrap used) |
| Admin → Audience → “Optional override secret” | Writes `sessionStorage` key `puddles_audience_diag_secret_v1` for **this browser** |
| Auto on Preview | Same sessionStorage key, value = Preview bootstrap |

## One sequence (one event, two devices)

1. **Baseline** — On Device A and Device B, signed in as the same account, save **one** event. Confirm it appears on both (save sync already works).
2. **Unsave on A** — Unsave that event once. Wait for sync (no logout).
3. **Peer sync on B** — Bring Device B to foreground (focus/tab). Wait ~5s. Do **not** unsave/save again.
4. **Preview Admin** — On desktop Admin → Audience, click **Refresh diag ring**. Note whether that account’s **Saved Events** count / list still shows the event.
5. **Capture** — Copy the **Saved sync diagnostics** JSON (`serverRing`). It should include:
   - Device A’s `clerk_session` merge/CAS/persist/`outgoing`
   - Device B’s peer sync entry
   - `kind: "client_reconcile"` entries from **both** devices (uploaded so you need no mobile DevTools)

## Admin panel vs per-device clientRing

| Source | Captures |
| --- | --- |
| **serverRing** (Admin Refresh) | All devices that synced with diag unlocked — server steps **and** mirrored client reconcile |
| **clientRing** in the Admin JSON | **Only the browser** currently viewing Admin (local sessionStorage) |

For this QA pass, **serverRing alone is enough**. You do not need to open Admin on the phone or inspect Network.

## What to look for (first failing step)

Use the same `correlationId` across A’s unsave entry and B’s peer entry:

| If you see… | First failing step |
| --- | --- |
| A’s `incoming` lacks `removedAt` | Missing from request |
| A’s `serverAfterMerge` lacks tombstone | Rejected during merge |
| A’s `writeNoop` / `writeModified: false` with tombstone expected | Not persisted (CAS/noop) |
| A persist tombstone, B’s `serverBeforeMerge` is active, B’s `serverAfterMerge` active | Overwritten by stale peer **or** B never saw tombstone |
| A persist tombstone, B `serverBeforeMerge` has tombstone, B response `outgoing` lacks it | Persisted but not returned |
| B `outgoing` has tombstone, B `client_reconcile` is `kept_active` | Returned but not applied |
| `persistVerdict: inconclusive_stale_read_or_lost_write` | **Not** proof of lost write — compare B before/after + later Admin refresh |

## Path 2 note

Admin has **no** remove-saved-event control. This pass only checks whether Admin **reflects** user Unsave (read path). Do not expect an Admin delete button.
