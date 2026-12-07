# Environments and deployment

Spec references: B8, NFR-6.2, NFR-6.5, NFR-6.6, NFR-1.8, O-8.

| Environment | Where                                      | Database                              | Branch                        |
| ----------- | ------------------------------------------ | ------------------------------------- | ----------------------------- |
| dev         | Local machine                              | Supabase project (dev), Singapore     | any                           |
| staging     | Vercel preview/staging, Singapore (`sin1`) | Supabase project (staging), Singapore | `main`                        |
| prod        | Vercel production, Singapore               | Supabase project (prod), Singapore    | release tag / promoted deploy |

Each environment has its own database, R2 bucket and secrets. Secrets live only in Vercel environment variables and `.env.local`, never in Git (NFR-1.8).

## One-time setup (needs ACL's accounts)

1. **GitHub**: create the private repo, push `main`, protect `main` (require PR review and the `CI / check` status).
2. **Vercel**: import the repo; region is already pinned to `sin1` in `vercel.json`.
   - Set `NEXT_PUBLIC_APP_ENV` to `staging` for Preview and `production` for Production.
   - A custom domain for staging (for example `staging.portal.aclacademysl.com`) and production.
3. **Sentry**: create a Next.js project. In Vercel set `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` (for source maps). Add an alert rule that emails ACL's developer (NFR-6.5). With no DSN set, Sentry stays off.
4. **Supabase** (Phase 1): one project per environment in Singapore (ap-southeast-1). Set `DATABASE_URL` (Transaction pooler, port 6543) and `DIRECT_URL` (Session pooler, port 5432). Turn on Point-in-Time Recovery for production (NFR-3.2). The app does not use Supabase's Data API; migrations turn on RLS with no policies so tables cannot be reached with the publishable key. After `npm run db:deploy`, run `npm run db:check-rls`. Turning the Data API off in Project Settings > API is a further safeguard.
5. **Auth secrets**: `AUTH_SECRET` and `AUTH_ENCRYPTION_KEY`, different per environment (see .env.example).
6. **First admin**: `SEED_ADMIN_EMAIL=... SEED_ADMIN_NAME=... npm run db:seed` prints a set-password link.

## Release

From Phase 1, CI runs `prisma migrate deploy` before each release, and every migration is reviewed in its PR.
