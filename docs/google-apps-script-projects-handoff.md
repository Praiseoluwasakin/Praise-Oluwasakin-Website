# Project CMS: Google Apps Script extension handoff

This is the Phase 2 contract for extending the **existing** testimonial Apps
Script deployment and spreadsheet. Do not create a second web-app deployment or
replace its `doPost` dispatcher. Keep all existing testimonial actions,
authentication, response envelopes, spreadsheet tabs, and email notification
behavior intact while adding the project tabs and actions below.

The repository does not contain Apps Script source. This document specifies
what its project extension must implement; it does not assert that a deployed
script already has these project actions.

## Current Next.js integration

- Next.js 15.5.7, React 19, Pages Router (`src/pages`), Tailwind CSS 4.
- Existing Google OAuth admin authorization: `src/lib/auth.js`. It accepts the
  verified Google account matching `ADMIN_EMAIL`. Every admin API handler must
  use `requireAdmin`; mutating routes also enforce same-origin requests.
- Existing server-only Apps Script proxy: `src/lib/reviews/google-apps-script.js`.
  `callAppsScript(payload, { admin })` POSTs JSON text to the configured
  `GOOGLE_APPS_SCRIPT_URL`, adds `GAS_API_SECRET` and optionally
  `GAS_ADMIN_SECRET`, follows the ContentService redirect, and parses the
  `ok/data` or `ok/error` envelope. It uses no browser CORS calls.
- The live deployment was probed with an intentionally invalid API key. It
  followed the documented redirect and returned
  `{"ok":false,"error":{"code":"UNAUTHORIZED",...}}`. This verifies the
  transport/envelope and API-key rejection, **not** that project actions are
  implemented in the deployed dispatcher.
- The browser calls same-origin Next API routes only. Never return API/admin
  secrets, spreadsheet IDs, Drive file IDs, or unpublished project data from a
  public endpoint.
- Public project routes use `PROJECTS_CMS_ENABLED=true` as a deliberate
  cutover flag. Keep it `false` until migration rows and public image links are
  checked. When the Apps Script project action is unavailable, the currently
  checked-in hardcoded/JSON data remains the fallback.

## Spreadsheet setup

Use the **existing** private spreadsheet and add these tabs with these headers
in the exact order. Do not rename or reorder the existing `INVITATIONS` and
`REVIEWS` sheets.

### `PROJECTS`

```text
project_id, title, slug, short_description, full_description, category,
technologies, live_url, github_url, cover_image_id, cover_image_url,
featured, display_order, status, created_at, updated_at
```

### `PROJECT_IMAGES`

```text
image_id, project_id, drive_file_id, image_url, alt_text, display_order, created_at
```

Conventions:

- `project_id` and `image_id`: UUIDs generated server-side by Apps Script.
- `slug`: lowercase URL-safe `[a-z0-9]+(?:-[a-z0-9]+)*`, unique
  case-insensitively across **all** projects, including drafts.
- `technologies`: JSON string containing an array of strings in the sheet;
  return a JSON array from the API.
- `featured`: Boolean in the JSON API; store as a Boolean (or consistently
  `TRUE`/`FALSE`) in Sheets.
- `display_order`: non-negative integer. Stable public ordering is featured
  first, then ascending `display_order`, then title as deterministic tie-break.
- `status`: only `draft` or `published`.
- `created_at` and `updated_at`: ISO-8601 UTC strings.
- Each cover also has one `PROJECT_IMAGES` row. A gallery image uses
  `display_order >= 1`. There is no `image_role` sheet column: the cover is
  identified by matching `PROJECTS.cover_image_id` to `PROJECT_IMAGES.image_id`.
- Store every untrusted text value as literal text. Reject or neutralize values
  that Sheets could evaluate as a formula (including leading `=`, `+`, `-`, or
  `@`); never interpolate user text into formulas.

## Existing actions and authentication compatibility

The current testimonial contract uses `doPost(e)`, JSON from
`e.postData.contents`, and JSON ContentService envelopes:

```json
{"ok":true,"data":{"example":"value"}}
```

```json
{"ok":false,"error":{"code":"VALIDATION_ERROR","message":"Safe message."}}
```

Every action must validate `api_key` against Script Property `GAS_API_SECRET`.
Every admin action must additionally validate `admin_key` against
`GAS_ADMIN_SECRET`. Keep these values in Script Properties and server-only
Next/Vercel env vars; never accept them from query parameters or expose them to
the browser.

Keep all testimonial actions and semantics unchanged:

`createInvitation`, `validateInvitation`, `submitReview`,
`getApprovedReviews`, `adminListInvitations`, `adminListReviews`,
`adminSetReviewStatus`, `adminRevokeInvitation`.

The project actions below use the **same dispatcher and deployment**. Read
actions are POSTs too. Apps Script may redirect and return HTTP 200 for
application errors; Next must follow redirects and inspect `ok`, not rely on
HTTP status or browser CORS.

## Exact project action contracts

All example requests omit real credentials values. Add `api_key` to every
request, and `admin_key` to every admin request.

### `createProject` — admin

Creates a draft; no client-supplied project ID, status, cover URL, or Drive ID.
Apps Script generates the UUID, checks slug uniqueness under a script lock, and
sets timestamps.

```json
{
  "action": "createProject",
  "title": "Portfolio refresh",
  "slug": "portfolio-refresh",
  "short_description": "A concise project summary.",
  "full_description": "Optional extended project details.",
  "category": "Frontend Development",
  "technologies": ["Next.js", "Tailwind CSS"],
  "live_url": "https://example.com/",
  "github_url": "",
  "featured": false,
  "display_order": 10,
  "api_key": "…",
  "admin_key": "…"
}
```

Response: `data.project` is the complete admin project object, with generated
`project_id`, `status:"draft"`, both timestamps, empty cover fields, and
`images:[]`.

### `updateProject` — admin

The Next route sends the same editable fields plus `project_id`; it may send a
`cover_image_id` already associated with that project after upload. The
`display_order` field may be updated from the edit form. Apps Script must
validate the project exists, image association, and slug uniqueness under a
lock. Do not accept client-supplied `status`, `created_at`, `updated_at`, or
`cover_image_url`.

```json
{
  "action": "updateProject",
  "project_id": "00000000-0000-4000-8000-000000000000",
  "title": "Updated portfolio refresh",
  "slug": "updated-portfolio-refresh",
  "short_description": "Updated summary.",
  "full_description": "",
  "category": "Frontend Development",
  "technologies": ["Next.js", "React"],
  "live_url": "https://example.com/",
  "github_url": "",
  "cover_image_id": "11111111-1111-4111-8111-111111111111",
  "featured": true,
  "display_order": 10,
  "api_key": "…",
  "admin_key": "…"
}
```

Response: `data.project` is the complete updated admin project object with
images and current timestamps.

### `deleteProject` — admin

Under lock, remove the project and its image rows. Move now-unreferenced Drive
files to the owner’s Drive trash (recoverable), never permanently delete. Do
not trash a file still referenced by another project.

```json
{"action":"deleteProject","project_id":"00000000-0000-4000-8000-000000000000","api_key":"…","admin_key":"…"}
```

```json
{"ok":true,"data":{"project_id":"00000000-0000-4000-8000-000000000000","deleted":true,"trashed_file_count":2}}
```

### `getProjects` — public or admin

Public Next route sends only the action and API key; Apps Script must return
published projects only and omit private IDs/timestamps. Admin calls require
`admin_key` and may use bounded filters. Return project fields and `total`.

```json
{"action":"getProjects","api_key":"…"}
```

```json
{"action":"getProjects","status":"draft","category":"Frontend Development","search":"portfolio","limit":100,"offset":0,"api_key":"…","admin_key":"…"}
```

Public response:

```json
{
  "ok": true,
  "data": {
    "projects": [
      {
        "project_id": "00000000-0000-4000-8000-000000000000",
        "status": "published",
        "title": "Portfolio refresh",
        "slug": "portfolio-refresh",
        "short_description": "A concise project summary.",
        "full_description": "",
        "category": "Frontend Development",
        "technologies": ["Next.js", "Tailwind CSS"],
        "live_url": "https://example.com/",
        "github_url": "",
        "cover_image_url": "https://drive.google.com/uc?export=view&id=DRIVE_FILE_ID",
        "featured": false,
        "display_order": 10,
        "images": [
          {
            "image_url": "https://drive.google.com/uc?export=view&id=GALLERY_FILE_ID",
            "alt_text": "Project landing page",
            "display_order": 1
          }
        ]
      }
    ],
    "total": 1
  }
}
```

Admin response uses the same top-level shape, but full project rows include
`status`, timestamps, `cover_image_id`, and `images` containing
`image_id`, `drive_file_id`, `image_url`, `alt_text`, and `display_order`.
Sort by featured descending, display order ascending, title ascending. Limit is
1–100, offset is non-negative. Public callers cannot request status, search,
category, drafts, or pagination that reveals unpublished rows.

### `getProjectBySlug` — public or admin preview

Public calls return a published project only. Admin preview uses
`preview:true` and requires admin authentication. Unknown and unpublished
public slugs return `NOT_FOUND`.

```json
{"action":"getProjectBySlug","slug":"portfolio-refresh","api_key":"…"}
```

```json
{"action":"getProjectBySlug","slug":"portfolio-refresh","preview":true,"api_key":"…","admin_key":"…"}
```

Success response: `{"ok":true,"data":{"project":<public-or-admin-project>}}`.

### `uploadProjectImage` — admin

Browser preprocessing resizes images to at most 1920 pixels on the longest
edge, encodes the resulting JPEG/PNG/WebP bytes as standard base64, and sends
the request through the authenticated Next API route. The selected original
may be at most 20 MiB; encoded image must be at most **4 MiB**. The Next route
allows an 8 MiB JSON body; Apps Script independently checks actual decoded
bytes, exact MIME signature, dimensions if feasible, project existence,
filename, alt text, image role/order, and upload UUID.

```json
{
  "action": "uploadProjectImage",
  "upload_id": "22222222-2222-4222-8222-222222222222",
  "project_id": "00000000-0000-4000-8000-000000000000",
  "filename": "cover.webp",
  "mime_type": "image/webp",
  "content_base64": "UklGRi...",
  "image_role": "cover",
  "display_order": 0,
  "alt_text": "Portfolio project landing page",
  "api_key": "…",
  "admin_key": "…"
}
```

Use `image_role:"gallery"` with order 1–12 for gallery uploads. Do not store
base64 in Sheets. Under a lock, use `upload_id` for retry idempotency, save the
decoded bytes in the configured Drive folder, and append one image row. For a
cover, update the project’s `cover_image_id` and `cover_image_url` in the same
operation. The response is:

```json
{
  "ok": true,
  "data": {
    "image": {
      "image_id": "11111111-1111-4111-8111-111111111111",
      "project_id": "00000000-0000-4000-8000-000000000000",
      "drive_file_id": "DRIVE_FILE_ID",
      "image_url": "https://drive.google.com/uc?export=view&id=DRIVE_FILE_ID",
      "alt_text": "Portfolio project landing page",
      "display_order": 0,
      "image_role": "cover"
    },
    "cover_image_id": "11111111-1111-4111-8111-111111111111",
    "cover_image_url": "https://drive.google.com/uc?export=view&id=DRIVE_FILE_ID"
  }
}
```

For gallery uploads, return the project’s current cover fields too. `image_role`
is request/response metadata, not a new `PROJECT_IMAGES` column.

### `deleteProjectImage` — admin

The Next route sends `image_id`, and includes `project_id` when available. Check
the association under lock. A published project’s current cover cannot be
removed until the new cover has been set. Remove the sheet row and trash the
Drive file only if no remaining project references it.

```json
{"action":"deleteProjectImage","image_id":"11111111-1111-4111-8111-111111111111","project_id":"00000000-0000-4000-8000-000000000000","api_key":"…","admin_key":"…"}
```

```json
{"ok":true,"data":{"image_id":"11111111-1111-4111-8111-111111111111","deleted":true,"file_trashed":true}}
```

### `updateProjectStatus` — admin

Accept only `draft` or `published`. Publishing requires title, unique valid
slug, short description, category, and a valid associated cover image row.

```json
{"action":"updateProjectStatus","project_id":"00000000-0000-4000-8000-000000000000","status":"published","api_key":"…","admin_key":"…"}
```

```json
{"ok":true,"data":{"project_id":"00000000-0000-4000-8000-000000000000","status":"published","updated_at":"2026-12-08T10:00:00.000Z"}}
```

### `updateProjectOrder` — admin

Under lock, validate that the IDs are unique and exactly match all existing
project records (not only a filtered subset). Assign consecutive order numbers
from zero.

```json
{"action":"updateProjectOrder","ordered_project_ids":["00000000-0000-4000-8000-000000000000","11111111-1111-4111-8111-111111111111"],"api_key":"…","admin_key":"…"}
```

```json
{"ok":true,"data":{"projects":[{"project_id":"00000000-0000-4000-8000-000000000000","display_order":0},{"project_id":"11111111-1111-4111-8111-111111111111","display_order":1}]}}
```

## Next.js route mapping

The Next server maps browser methods to these Apps Script actions:

| Browser route | Method | Apps Script action | Auth |
|---|---|---|---|
| `/api/admin/projects` | GET | `getProjects` | Admin |
| `/api/admin/projects` | POST | `createProject` | Admin |
| `/api/admin/projects/[projectId]` | PATCH | `updateProject` | Admin |
| `/api/admin/projects/[projectId]` | DELETE | `deleteProject` | Admin |
| `/api/admin/projects/[projectId]/status` | PATCH | `updateProjectStatus` | Admin |
| `/api/admin/projects/order` | POST | `updateProjectOrder` | Admin |
| `/api/admin/projects/images` | POST | `uploadProjectImage` | Admin |
| `/api/admin/projects/images` | DELETE | `deleteProjectImage` | Admin |
| `/api/projects` | GET | `getProjects` | Public, published only |
| `/api/projects/[slug]` | GET | `getProjectBySlug` | Public, published only |

The public proxy must allowlist response fields and strip Drive file IDs and all
admin metadata, even if a backend response accidentally contains extra fields.

## Validation and error codes

Validate in Apps Script regardless of browser and Next validation. Suggested
limits: title 1–160 characters; slug 1–100; short description 1–300; full
description 0–10,000; category 1–80; technology labels 1–50 (max 30); live and
GitHub URLs valid HTTPS (GitHub host only for the repository URL); filename
1–180; MIME JPEG/PNG/WebP; alt text max 250; image bytes max 4 MiB; gallery max
12; order integer and non-negative.

Stable error codes:

- Shared: `INVALID_REQUEST`, `VALIDATION_ERROR`, `UNAUTHORIZED`,
  `NOT_FOUND`, `INVALID_TRANSITION`, `RATE_LIMITED`, `INTERNAL_ERROR`.
- Projects: `DUPLICATE_SLUG`, `PROJECT_NOT_PUBLISHABLE`,
  `COVER_IMAGE_REQUIRED`.
- Images: `IMAGE_TOO_LARGE`, `UNSUPPORTED_IMAGE_TYPE`, `INVALID_IMAGE_DATA`,
  `IMAGE_NOT_FOUND`, `DRIVE_SHARING_DISABLED`, `DRIVE_UPLOAD_FAILED`.

Use a script lock for all writes and checks that must be atomic, especially slug
uniqueness, project creation, status changes, order writes, image associations,
and deletion. Never return stack traces, IDs of private spreadsheet resources,
admin credentials, draft records, or Google Drive API errors verbatim.

## Google Drive requirements and image URL validation

Add Script Property `PROJECTS_DRIVE_FOLDER_ID` for a dedicated folder owned by
the script account. The supplied folder ID should be configured there, not
embedded in the public frontend or source code. The spreadsheet and parent
folder stay private. Each project image file must be shared as
`ANYONE_WITH_LINK` / `VIEWER`; if organizational policy blocks that permission,
return `DRIVE_SHARING_DISABLED` and do not publish an unusable image.

Construct the initial display URL as
`https://drive.google.com/uc?export=view&id=<DRIVE_FILE_ID>`. After upload,
test the actual response from an unauthenticated browser/curl request, confirm
an image content type and image bytes rather than login HTML, and verify that
the URL renders in a normal `<img>`. Drive may impose access/quota limits and is
not a CDN; do not assume public rendering without this test.

## Migration audit and staged rollout

Current checked-in sources:

- Homepage in `src/pages/index.js`: 25 entries (20 curated + 5 legacy), 18
  cover assets, seven entries without a cover asset.
- `src/data/projects.json`: 28 entries, five local cover assets, 23 entries
  without a cover. Its URLs include Markdown-formatted strings; normalize
  `[text](https://…)` to plain HTTPS before import.
- Five obvious overlaps are the legacy homepage records and the first five
  JSON records: Wancemo, Modern-Mensch, Tbells 4 Fresh, Xpense, and the existing
  portfolio. Merge each pair into one record, preserve the homepage card's
  published copy/available local media, and preserve the JSON slug so existing
  `/projects/[slug]` links remain valid.
- Keep other possibly similar records (including the Examplifyam/Exemplifyam
  variants) separate until the owner confirms whether they are duplicates.
- That leaves **48 candidate records** before any owner decisions. Do not
  delete/overwrite either original source during import. Existing available
  local assets are under `public/`; upload those to Drive before using their
  Drive IDs in Sheets. No attempted or deployed Apps Script migration has been
  performed.
- Several old homepage records have no cover. They can be imported as drafts
  and remain out of CMS public results until a Drive cover is uploaded. Do not
  publish a project without its cover.

Recommended cutover:

1. Make a private backup copy of the spreadsheet and append/verify both new
   headers.
2. Reconcile the 48 candidates, preserve the 25 homepage projects and all 28
   JSON routes, normalize URLs, confirm the two similar Exemplifyam records,
   and import records as drafts or published only after a cover passes the
   Drive visibility test.
3. Check counts, slugs, cover IDs, URLs, and duplicate collisions in the sheet
   against both original sources. Confirm each existing `/projects/<slug>` URL
   works against the published API.
4. Test draft/public separation, create/edit/delete, publish/unpublish,
   concurrent slug creation, image upload/retry/replacement/deletion, ordering,
   Drive permissions, and all testimonial actions.
5. Only then set `PROJECTS_CMS_ENABLED=true` in Vercel. Until this cutover,
   homepage and project pages continue to use their existing local data and
   display the existing design. Keep the local files as a rollback source.

## Configuration

No new Vercel secret is needed for Phase 2. Use server-only variables already
used by the testimonial proxy:

- `SITE_URL`
- `GOOGLE_APPS_SCRIPT_URL` — the existing web-app `/exec` URL.
- `GAS_API_SECRET`
- `GAS_ADMIN_SECRET`
- `NEXTAUTH_URL`, `NEXTAUTH_SECRET`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `ADMIN_EMAIL`
- `PROJECTS_CMS_ENABLED` — keep `false` until migration/cutover checks pass.

Apps Script Script Properties remain `SPREADSHEET_ID`, `GAS_API_SECRET`,
`GAS_ADMIN_SECRET`, and `ADMIN_NOTIFICATION_EMAIL`; add
`PROJECTS_DRIVE_FOLDER_ID`. Do not put the spreadsheet or folder ID in
`NEXT_PUBLIC_` variables. The user must set the private credentials in local
`.env.local` and Vercel; never commit them.

The image proxy allows 8 MiB JSON requests and uses a bounded longer timeout
than normal read calls. The Vercel project must use the existing server-capable
Next runtime; GitHub Pages static export cannot host these routes.
