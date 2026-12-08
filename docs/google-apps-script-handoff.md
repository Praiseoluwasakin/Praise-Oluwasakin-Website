# Google Apps Script review backend handoff

This specification is for generating the Google Apps Script backend separately.
It targets the existing Next.js 15.5.7 Pages Router portfolio and its same-origin
API proxy. The browser must never call Apps Script directly.

## Architecture and trust boundaries

- The Next.js app is deployed on Vercel with server/API routes enabled. GitHub
  Pages static hosting cannot run these API routes.
- The Apps Script web app runs as the spreadsheet owner. Its `/exec` URL accepts
  POST JSON requests from the Next.js server.
- Every Apps Script action requires `api_key`, checked against Script Property
  `GAS_API_SECRET`. Admin actions additionally require `admin_key`, checked
  against `GAS_ADMIN_SECRET`. Both keys are sent only in the POST body from the
  Next server; never use query parameters or expose the keys in browser code.
- The public Next.js API exposes invitation validation, review submission, and
  approved reviews only. All invitation/review administration requires the
  Google OAuth allowlisted administrator and is checked in each API handler.
- Do not add a public Apps Script operation that lists invitations or
  unapproved reviews. Do not return spreadsheet IDs, secrets, stack traces, or
  private rows from public responses.

## Spreadsheet

Create a private spreadsheet with these tabs and exact header rows, in order:

`INVITATIONS`

| token | brand | role | project_description | status | created_at |
|---|---|---|---|---|---|

`REVIEWS`

| review_id | invitation_token | client_name | client_position | brand | role | review | rating | submitted_at | approval_status |
|---|---|---|---|---|---|---|---|---|---|

Store UTC timestamps as ISO-8601 strings. Use only these invitation statuses:
`pending`, `submitted`, `expired`, `revoked`. Use only these review statuses:
`pending`, `approved`, `rejected`. The spreadsheet must not be shared publicly.
Treat user-supplied cell strings as literal text; do not let strings beginning
with `=`, `+`, `-`, or `@` become spreadsheet formulas.

## Request and response envelope

Implement `doPost(e)`. Parse JSON from `e.postData.contents`. Every action,
including read actions, is a POST and returns a JSON `ContentService` response.
Do not depend on custom HTTP status codes or CORS headers: Apps Script
`ContentService` cannot reliably supply the status behavior a browser API
expects. The Next.js server follows Apps Script redirects and interprets the
JSON envelope, then maps errors to HTTP status codes for the browser.

All requests contain `api_key`; requests for actions prefixed `admin` also
contain `admin_key`. Example successful envelope:

```json
{"ok":true,"data":{"example":"value"}}
```

Example error envelope:

```json
{"ok":false,"error":{"code":"VALIDATION_ERROR","message":"Rating must be from 1 to 5."}}
```

Never return an HTML login page or a success-shaped response when parsing,
authorization, or spreadsheet operations fail. Keep error messages safe and
stable; do not leak implementation details. GAS can return HTTP 200 for an
application error, so clients must inspect `ok`.

## Actions

Values shown as `…` are placeholders. Real requests must include the server-only
keys.

### `createInvitation` (admin)

The Next.js server generates the token. Apps Script must validate its format
and uniqueness, persist it, and must not replace it.

Request:

```json
{
  "action": "createInvitation",
  "token": "43-character-base64url-token",
  "brand": "Acme",
  "role": "Frontend Developer",
  "project_description": "Checkout redesign",
  "api_key": "…",
  "admin_key": "…"
}
```

On success, set `status` to `pending` and `created_at` to current UTC time:

```json
{
  "ok": true,
  "data": {
    "invitation": {
      "token": "43-character-base64url-token",
      "brand": "Acme",
      "role": "Frontend Developer",
      "project_description": "Checkout redesign",
      "status": "pending",
      "created_at": "2026-12-08T09:00:00.000Z"
    }
  }
}
```

Return `DUPLICATE_TOKEN` if that exact token already exists. The Next server
retries with a newly generated token.

### `validateInvitation` (public through Next.js only)

Look up exactly one token. Before returning, expire an overdue pending record.
Return only the invitation details needed to render the form; never return
other records or the token.

Request:

```json
{"action":"validateInvitation","token":"43-character-base64url-token","api_key":"…"}
```

Response:

```json
{
  "ok": true,
  "data": {
    "invitation": {
      "brand": "Acme",
      "role": "Frontend Developer",
      "project_description": "Checkout redesign",
      "status": "pending"
    }
  }
}
```

If unusable, return `NOT_FOUND`, `INVITATION_EXPIRED`,
`INVITATION_REVOKED`, or `ALREADY_SUBMITTED`. No success response should contain
a form-eligible invitation unless its status is `pending`.

### `submitReview` (public through Next.js only)

The request intentionally has no brand, role, or project fields. Derive those
values from the pending invitation row. Validate again in Apps Script:

- token is a 43-character base64url string and identifies one pending,
  unexpired invitation;
- `client_name` and `client_position`: trimmed text, 1–120 characters;
- `review`: trimmed text, 20–3,000 characters;
- `rating`: integer 1–5;
- `website`: honeypot, which must be empty.

Request:

```json
{
  "action": "submitReview",
  "token": "43-character-base64url-token",
  "client_name": "Alex Example",
  "client_position": "Founder",
  "review": "The collaboration was excellent...",
  "rating": 5,
  "website": "",
  "api_key": "…"
}
```

Acquire a `LockService` script lock before checking state or writing. Under the
lock, verify the invitation is pending and unexpired; check the Reviews tab for
an existing row with the same `invitation_token`; append one review with a
`Utilities.getUuid()` `review_id`, copied `brand`/`role`, current UTC
`submitted_at`, and `approval_status=pending`; then set invitation `status` to
`submitted`. The duplicate-row check is necessary to recover safely if an
execution stops between appending a review and changing the invitation status.
One invitation must never produce two review rows.

After persisting the review, send a Gmail notification. Do not roll back a
review if Gmail fails. If notification delivery fails, log it to Apps Script
executions and return `notification_sent:false`; the owner can still find the
saved review in the admin screen. A retry must not append a second review or
send a second notification.

Success response:

```json
{
  "ok": true,
  "data": {
    "review": {
      "review_id": "00000000-0000-4000-8000-000000000000",
      "submitted_at": "2026-12-08T09:10:00.000Z",
      "approval_status": "pending"
    },
    "notification_sent": true
  }
}
```

### `getApprovedReviews` (public through Next.js only)

Return only rows with `approval_status=approved`, ordered newest first. Do not
include `invitation_token` or any administrative metadata.

Request:

```json
{"action":"getApprovedReviews","api_key":"…"}
```

Response:

```json
{
  "ok": true,
  "data": {
    "reviews": [
      {
        "review_id": "00000000-0000-4000-8000-000000000000",
        "client_name": "Alex Example",
        "client_position": "Founder",
        "brand": "Acme",
        "role": "Frontend Developer",
        "review": "The collaboration was excellent...",
        "rating": 5,
        "submitted_at": "2026-12-08T09:10:00.000Z"
      }
    ]
  }
}
```

### `adminListInvitations` (admin)

Expire overdue pending rows before listing. Sort newest first. `limit` is an
integer 1–100; `offset` is a non-negative integer. The token is returned only
to the authenticated admin so the UI can recreate/copy the share link.

Request:

```json
{"action":"adminListInvitations","limit":50,"offset":0,"api_key":"…","admin_key":"…"}
```

Response:

```json
{
  "ok": true,
  "data": {
    "invitations": [
      {
        "token": "43-character-base64url-token",
        "brand": "Acme",
        "role": "Frontend Developer",
        "project_description": "Checkout redesign",
        "status": "pending",
        "created_at": "2026-12-08T09:00:00.000Z"
      }
    ],
    "total": 1,
    "limit": 50,
    "offset": 0
  }
}
```

### `adminListReviews` (admin)

Sort newest first. Accept optional `approval_status` (`pending`, `approved`, or
`rejected`) and bounded `limit`/`offset`. This is the only list operation that
may return unapproved reviews or invitation tokens.

Request:

```json
{"action":"adminListReviews","approval_status":"pending","limit":50,"offset":0,"api_key":"…","admin_key":"…"}
```

Response:

```json
{
  "ok": true,
  "data": {
    "reviews": [
      {
        "review_id": "00000000-0000-4000-8000-000000000000",
        "invitation_token": "43-character-base64url-token",
        "client_name": "Alex Example",
        "client_position": "Founder",
        "brand": "Acme",
        "role": "Frontend Developer",
        "review": "The collaboration was excellent...",
        "rating": 5,
        "submitted_at": "2026-12-08T09:10:00.000Z",
        "approval_status": "pending"
      }
    ],
    "total": 1,
    "limit": 50,
    "offset": 0
  }
}
```

### `adminSetReviewStatus` (admin)

Accept only `approved` or `rejected`; locate by exact `review_id` and update
`approval_status`.

Request:

```json
{"action":"adminSetReviewStatus","review_id":"00000000-0000-4000-8000-000000000000","approval_status":"approved","api_key":"…","admin_key":"…"}
```

Response:

```json
{"ok":true,"data":{"review_id":"00000000-0000-4000-8000-000000000000","approval_status":"approved"}}
```

### `adminRevokeInvitation` (admin)

Under a script lock, revoke only a pending invitation. Do not change submitted
or expired invitations to revoked.

Request:

```json
{"action":"adminRevokeInvitation","token":"43-character-base64url-token","api_key":"…","admin_key":"…"}
```

Response:

```json
{"ok":true,"data":{"token":"43-character-base64url-token","status":"revoked"}}
```

## Error codes and transitions

Return the standard error envelope with one of:

- `INVALID_REQUEST` — missing action, invalid JSON, or unsupported fields.
- `VALIDATION_ERROR` — invalid values or lengths.
- `UNAUTHORIZED` — invalid/missing API or admin key.
- `NOT_FOUND` — unknown token or review ID.
- `DUPLICATE_TOKEN` — token collision on invitation creation.
- `INVITATION_EXPIRED`, `INVITATION_REVOKED`, `ALREADY_SUBMITTED` — invitation
  cannot accept a review.
- `INVALID_TRANSITION` — e.g. revoking a non-pending invitation.
- `RATE_LIMITED` — basic abuse limit exceeded.
- `INTERNAL_ERROR` — unexpected spreadsheet/Gmail/backend failure; safe message
  only, with details in Apps Script execution logs.

The normal transitions are `pending → submitted|expired|revoked` for
invitations and `pending → approved|rejected` for reviews. Do not accept
`brand`, `role`, or project overrides in a review submission. Use locks for all
state-changing operations. A 90-day expiry is computed from `created_at` (there
is no `expires_at` column); use Script Property `INVITATION_TTL_DAYS` to
override the default.

## Gmail notification

Use the private Script Property `ADMIN_NOTIFICATION_EMAIL` as the sole
recipient. Send exactly one email after a review is persisted, including
reviewer name, brand, project role, rating, and review text. Do not accept a
recipient address in a request. Do not expose the recipient in any public
response. Gmail/MailApp quota or delivery failure must not discard the review;
log it and set `notification_sent:false`.

## Script Properties and deployment

Set these Script Properties:

- `SPREADSHEET_ID` — ID of the private Google Spreadsheet.
- `GAS_API_SECRET` — strong random shared key, matching Vercel.
- `GAS_ADMIN_SECRET` — separate strong random key, matching Vercel.
- `ADMIN_NOTIFICATION_EMAIL` — private email address for notifications.
- `INVITATION_TTL_DAYS` — optional integer; default `90`.

Deploy Apps Script as a web app that executes as the owner and can be invoked
by anyone; the application-level keys and the Next.js proxy protect operations.
The GAS URL itself is not a credential. Keep the spreadsheet private. Test the
deployed endpoint from the Next.js proxy, including an invalid API key, invalid
admin key, unknown/expired/revoked/submitted token, duplicate submission,
approval, rejection, revocation, and Gmail failure.

Set these server-only Vercel environment variables:

- `SITE_URL` — canonical origin used to construct invitation links.
- `GOOGLE_APPS_SCRIPT_URL` — deployed Apps Script `/exec` URL.
- `GAS_API_SECRET` and `GAS_ADMIN_SECRET` — match Script Properties.
- `NEXTAUTH_URL` and `NEXTAUTH_SECRET`.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- `ADMIN_EMAIL` — exact Google account allowlist.

Configure Google's OAuth redirect URI to
`https://<site-origin>/api/auth/callback/google`. Never expose any of these
values through a `NEXT_PUBLIC_` variable. The admin Google OAuth configuration
uses stateless JWT sessions and does not require an auth database.

## Apps Script runtime constraints

- Avoid browser-origin calls to the GAS endpoint. Next.js server fetches it with
  `Content-Type: text/plain;charset=utf-8` and JSON text, so no browser CORS
  preflight is required.
- Apps Script may redirect POST traffic to a `script.googleusercontent.com`
  URL; the server fetch follows redirects. Parse the final response as JSON and
  fail closed if the response is HTML or malformed.
- Do not depend on Apps Script request headers for authentication; validate
  `api_key` and `admin_key` in the JSON body.
- `CacheService`/Apps Script quotas are best-effort protections, not
  transactional storage. The invitation lock, invitation status, and duplicate
  review-row check are the authoritative single-use controls.
- The Next.js proxy also has a lightweight per-process submission rate limit
  and honeypot. These are basic abuse controls, not a distributed rate-limiting
  guarantee.
