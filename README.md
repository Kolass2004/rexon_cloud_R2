# Rexon Cloud (`cloud.rexonspace.in`)

Minimal file upload & short-link cloud storage built with **Next.js (App Router)**, **Cloudflare R2**, **SQLite + Prisma**, and **Gmail SMTP**.

## Features

- **Direct-to-R2 Uploads**: Uses presigned PUT URLs so the browser uploads directly to Cloudflare R2 with real-time progress (with automatic server-relay fallback up to 25 MB if R2 CORS is not yet configured).
- **Short Direct File Links (`cloud.rexonspace.in/***********`)**:
  - Public files are directly accessible at `https://cloud.rexonspace.in/<slug>`.
  - Private files require an authenticated session belonging to the owner or an `ADMIN`.
  - Supports HTTP `Range` streaming (audio/video seeking) and `?download=1` attachment mode.
  - Toggle **Public / Private**, rename files, or customize the URL slug anytime.
- **Admin-Only Account Creation**: Public signup is disabled. Only `ADMIN` users can create accounts in `/admin` (either with an initial password or by sending a 24-hour Gmail password-setup invite).
- **Gmail Password Reset**: `/forgot-password` and `/reset-password` send 30-minute expiring reset links via Gmail SMTP (`smtp.gmail.com`).
- **Admin Panel (`/admin`)**: User creation, role & active-status management, one-click password reset email dispatch, global file manager, storage stats, Gmail SMTP test tool, and R2 CORS policy helper.

## Quick Start

1. **Configure environment**
   ```bash
   cp .env.example .env
   ```
   Fill in:
   - `APP_URL="https://cloud.rexonspace.in"` (or `http://localhost:3000` locally)
   - `AUTH_SECRET` (generate with `openssl rand -hex 32`)
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (Google Account -> Security -> 2-Step Verification -> App passwords)
   - `ADMIN_EMAIL` & `ADMIN_PASSWORD`

2. **Initialize database & seed initial admin**
   ```bash
   npm run db:push
   npm run db:seed
   ```

3. **Run development or production server**
   ```bash
   npm run dev
   # or for production:
   npm run build
   npm run start
   ```

## Cloudflare R2 CORS Setup

In the Cloudflare Dashboard -> **R2** -> your bucket -> **Settings** -> **CORS Policy**, add:

```json
[
  {
    "AllowedOrigins": ["https://cloud.rexonspace.in", "http://localhost:3000"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

## Notes on `R2_SERVE_MODE`

- `R2_SERVE_MODE="proxy"` (default): Streams files directly from R2 through `cloud.rexonspace.in/<slug>` with `Range` support, keeping your R2 bucket URL hidden and your short URL clean.
- `R2_SERVE_MODE="redirect"`: Responds with `302` to a 5-minute presigned R2 URL so traffic goes straight from R2 edge to the client.

## Deploy on Vercel

`vercel.json` and `scripts/vercel-build.mjs` are pre-configured for Vercel:

1. **Attach a PostgreSQL Database** (required on Vercel because SQLite files are read-only/ephemeral on serverless functions):
   - In Vercel Dashboard → **Storage** (or Neon / Supabase), create a Postgres database and set `DATABASE_URL="postgresql://..."`.
   - When `DATABASE_URL` starts with `postgres://` or `postgresql://`, `npm run vercel-build` automatically generates Prisma Client using `prisma/schema.postgres.prisma` and runs `prisma db push` during build.
2. **Set Environment Variables in Vercel Project Settings**:
   - `DATABASE_URL`: your PostgreSQL connection string
   - `APP_URL`: `https://cloud.rexonspace.in`
   - `AUTH_SECRET`: random 32+ char hex string (`openssl rand -hex 32`)
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
   - `R2_SERVE_MODE`: recommended `"redirect"` on Vercel for large files (avoids Vercel's 4.5 MB serverless response limit; `"proxy"` works for smaller files)
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
   - `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (the first admin is auto-created on first login if the `User` table is empty)
3. **Domain & R2 CORS**:
   - Add `cloud.rexonspace.in` under **Vercel Project → Settings → Domains**.
   - Ensure your R2 bucket CORS policy allows `https://cloud.rexonspace.in` so browser uploads go straight to R2 without hitting Vercel's 4.5 MB request body limit. For large API uploads, use `POST /api/v1/upload/presign` + `PUT` + `POST /api/v1/upload/complete` (see `rexon_cloud_api_guide.md`).
