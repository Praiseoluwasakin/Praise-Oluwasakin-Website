This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/pages/api-reference/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `pages/index.js`. The page auto-updates as you edit the file.

[API routes](https://nextjs.org/docs/pages/building-your-application/routing/api-routes) can be accessed on [http://localhost:3000/api/hello](http://localhost:3000/api/hello). This endpoint can be edited in `pages/api/hello.js`.

The `pages/api` directory is mapped to `/api/*`. Files in this directory are treated as [API routes](https://nextjs.org/docs/pages/building-your-application/routing/api-routes) instead of React pages.

This project uses [`next/font`](https://nextjs.org/docs/pages/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn-pages-router) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/pages/building-your-application/deploying) for more details.

## Testimonials and review invitations

The review feature uses the existing Pages Router application, Google Sheets,
and Google Apps Script. It does not use Firebase as a review store or add a
database. The Next.js app must run on Vercel (or another server-capable Next.js
host) because review operations and administrator authentication are handled by
server API routes. The existing `gh-pages -d out` script publishes static
content and cannot run these API routes; use the Vercel deployment for the
review feature.

1. Copy `.env.example` to `.env.local` for local development and fill in the
   server-only variables. Configure the same variables in Vercel.
2. Set up Google OAuth credentials and allow the exact administrator account
   using `ADMIN_EMAIL`. Add `https://<site-origin>/api/auth/callback/google` as
   an authorized redirect URI.
3. Create a private Google spreadsheet with the exact tabs and column order in
   [`docs/google-apps-script-handoff.md`](./docs/google-apps-script-handoff.md).
   Generate and deploy the Apps Script web app described there, set its Script
   Properties, and copy its `/exec` URL into `GOOGLE_APPS_SCRIPT_URL`.
4. Generate separate random values for `NEXTAUTH_SECRET`, `GAS_API_SECRET`, and
   `GAS_ADMIN_SECRET`. `GAS_API_SECRET` and `GAS_ADMIN_SECRET` must match the
   corresponding Apps Script Script Properties. Do not prefix secrets with
   `NEXT_PUBLIC_` or commit `.env.local`.
5. Open `/admin/reviews` to create invitations and review submissions. Only
   approved reviews are returned to the public portfolio.

The approved-review carousel intentionally does not display the old hardcoded
endorsements. Migrate those records into the private sheet with
`approval_status=approved` only if they should remain published. See the
[Apps Script handoff](./docs/google-apps-script-handoff.md) for all request and
response formats, validation rules, state transitions, and operational
constraints.

## Project management CMS

The private `/admin/projects` dashboard uses the same Google OAuth allowlist
and Apps Script deployment as testimonials. Project schemas, all nine Apps
Script actions, image upload format, Drive sharing requirements, and a
source-by-source migration checklist are documented in
[`docs/google-apps-script-projects-handoff.md`](./docs/google-apps-script-projects-handoff.md).

Keep `PROJECTS_CMS_ENABLED=false` until the `PROJECTS` and `PROJECT_IMAGES`
tabs are populated, duplicates are reviewed, required project covers are
available in Drive, and the published list has been checked against the
existing homepage and `src/data/projects.json`. The public homepage and project
pages continue to use their existing local data before cutover or if the
project service is unavailable. After migration, set the flag to `true` in
local `.env.local` and Vercel. Configure `PROJECTS_DRIVE_FOLDER_ID` as an Apps
Script Script Property; it is not a client or Vercel variable.
