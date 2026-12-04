# Zero-Cost Policy & Cost Registry

**Goal:** zero additional recurring cost under normal personal use. Free plans can change; nothing here is a guarantee. Verified **2026-12-04** via web search of vendor pages (marked ✔ official / ◐ secondary). Re-verify before relying on a number.

| Service | Purpose | Free limits (as verified) | Card required? | Potential future charges | Free alternative | Failure behaviour | Docs |
|---|---|---|---|---|---|---|---|
| Supabase Free | Postgres, Auth, Edge Functions, RLS | 500 MB DB per project, 500,000 Edge Function invocations (org-wide), 5 GB egress, 1 GB file storage, 2 active projects ✔ (supabase.com/pricing; billing docs) | No for Free plan | Only if the org is upgraded or spend-cap is disabled on a paid plan | Any Postgres (local/other host); schema is portable plain SQL | Free projects pause after ~1 week of low activity ✔ (project-pausing FAQ). App shows status banner; local pending queue; restore via dashboard. We do **not** send artificial keep-alive traffic. | https://supabase.com/docs/guides/platform/free-plan-pausing |
| Cloudflare Pages Free | Static hosting (planned) | 500 builds/month, 1 concurrent build, 20-min build timeout, 20,000 files/site, 25 MiB/file, unlimited bandwidth per pricing page ✔ (developers.cloudflare.com/pages/platform/limits) | No | Paid plans only if upgraded | Netlify/GitHub Pages (re-verify) | Builds blocked past 500/month; site keeps serving last deploy | https://developers.cloudflare.com/pages/platform/limits/ |
| GitHub Free | Private repo, Actions (optional) | Free private repos; Actions minutes quota applies (not re-verified) | No | Overage only if billing enabled | Local git | Actions paused at quota | https://docs.github.com/ |
| Apple Shortcuts | iPhone automation | Built into iOS; no cost | No | none | Manual paste / Share Sheet | Failed POST → saved for retry | https://support.apple.com/guide/shortcuts/welcome/ios |
| Open-source libs (vitest, typescript, @electric-sql/pglite; planned: React, Vite, Tailwind, Dexie, Decimal.js, Recharts, i18next, PDF.js, Tesseract.js, Papa Parse, ExcelJS) | dev/runtime | OSS licences (MIT/Apache/BSD — **licence check pending before each is added to the app**) | No | none | — | — | each package repo |
| Fonts (planned) | Inter, IBM Plex Sans Arabic (OFL) | free, self-hosted | No | none | system fonts | falls back to system | — |

## Current usage
Project `mizan` (eu-central-1) on the Free org plan, alongside `stratiq` = 2/2 active free projects. Edge Function invocations are counted org-wide (500,000/month free). The org's Supabase plan was confirmed `free` via the API before creating the project.

## Rules
1. No paid API, domain, Apple Developer, SMS/OCR/email service, or card-required trial.
2. Never set `ANTHROPIC_API_KEY`/`OPENAI_API_KEY` (checked in this session: `ANTHROPIC_API_KEY` is **not** set).
3. On limit hit: pause non-essential features, tell the user, offer the free alternative (e.g. manual backup + local mode).
4. Exchange rates: manual entry first; any free API must be verified before use (none adopted yet).
