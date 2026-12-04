#!/usr/bin/env python3
"""Generates .claude/skills/<name>/SKILL.md from the table below (project knowledge, not model training)."""
import os
S = [
("zero-cost-architecture","Zero-Cost Product Architecture","Use before adding any dependency, service, or architectural component, to keep recurring cost at zero.",
 ["Free-tier limits change; every service is recorded in docs/ZERO-COST-POLICY.md with a verification date.","Static frontend + Supabase free + Edge Functions within quota; no always-on server."],
 ["Check the service's free limits and whether a card is required BEFORE adopting it.","Add/update the row in docs/ZERO-COST-POLICY.md (limits, failure behaviour, free alternative).","Define graceful degradation: what the UI shows when the limit is hit.","Prefer browser-native APIs and open-source libs; keep Postgres portable (plain SQL, no vendor-only features in core logic)."],
 ["Never enable usage-based billing, overage, or auto-upgrade.","Never bypass limits or keep-alive ping to evade inactivity pausing."],
 ["Adding a library for a 10-line task.","Polling/realtime where a one-off fetch works.","Assuming a free tier is permanent."],
 ["Cost registry row added","Failure mode documented","No card/billing prompt triggered","Works offline of the paid alternative"],
 ["https://supabase.com/pricing","https://developers.cloudflare.com/pages/","https://docs.github.com/"]),
("pwa","Progressive Web Applications","Use when touching manifest, service worker, caching, install flow, safe areas, or iOS behaviour.",
 ["Web App Manifest, service workers, HTTPS, iOS Add to Home Screen, standalone mode, safe-area insets, IndexedDB limits (iOS may evict storage), Web Push on iOS 16.4+ only for installed home-screen apps."],
 ["Manifest: name, short_name, icons (180 apple-touch-icon, 192, 512 maskable), display=standalone, theme/background colour.","Service worker caches the app SHELL only (hashed assets); network-first for navigation; NEVER cache API responses or tokens.","Update flow: prompt user to reload when a new SW is waiting.","Use env(safe-area-inset-*) and viewport-fit=cover."],
 ["Do not cache Authorization-bearing requests.","Clear local financial caches on logout."],
 ["Assuming native iOS APIs (Face ID, SMS read, background sync) exist.","Relying on SW for background execution on iOS.","Forgetting apple-touch-icon."],
 ["Lighthouse PWA installable","Offline shell loads","Update prompt works","Safe areas respected on notch devices","Real-device iPhone install test recorded"],
 ["https://web.dev/learn/pwa/","https://developer.mozilla.org/docs/Web/Progressive_web_apps"]),
("apple-shortcuts","Apple Shortcuts Automation","Use when designing or documenting the iPhone SMS/Apple Pay ingestion Shortcuts.",
 ["Personal Automations (Message trigger with sender / contains filters, Run Immediately option), Shortcut Input from message, Get Contents of URL (POST JSON), Get Dictionary Value, error handling via If/Otherwise, Share Sheet fallback shortcut.","A website can NOT read the SMS inbox; only a Shortcut on the phone can see an incoming message it is triggered by."],
 ["Automation: When I get a message → filter sender/contains → Run Immediately, Notify off.","Locally reject OTP/verification text (If message contains OTP/رمز) before any network call.","POST {message, received_at, client_id?} with Authorization: Bearer <device token>.","Show result notification; on failure save to a Note/File 'MIZAN retry' and offer the manual shortcut.","Keep a manual fallback shortcut (paste/Share Sheet)."],
 ["Never put the Supabase service-role key in a Shortcut.","Token is limited-scope and revocable; if the phone is lost, revoke it in Settings."],
 ["Claiming real-device behaviour that was not tested.","Sending OTP messages.","Assuming the automation runs while locked without testing on the target iOS version."],
 ["Each capability labelled documented / simulated / device-verified / unknown in docs/POC-VALIDATION.md","OTP filtered locally and server-side","Failure path tested"],
 ["https://support.apple.com/guide/shortcuts/welcome/ios"]),
("react-typescript","React and TypeScript Engineering","Use when writing frontend code.",
 ["React function components, TS strict mode, Vite, TanStack Query, Zustand (only when needed), React Hook Form + Zod, error boundaries, a11y, RTL via logical CSS properties."],
 ["Colocate by feature; shared engine code is framework-free and unit-tested.","Validate every form with Zod; derive types from schemas.","Use logical properties (ms-/me-/start/end) so Arabic RTL works without forks.","Lazy-load heavy modules (PDF.js, Tesseract, charts)."],
 ["Escape all output (React default); never use dangerouslySetInnerHTML with user data.","No secrets in VITE_ variables except the public anon key."],
 ["any types, floating-point money, hard-coded left/right, huge initial bundle."],
 ["tsc strict clean","Keyboard reachable","RTL screenshot checked","Bundle budget respected"],
 ["https://react.dev/","https://vite.dev/","https://www.typescriptlang.org/"]),
("supabase-postgres","Supabase and PostgreSQL","Use for migrations, RLS, RPCs, Edge Functions, and any DB change.",
 ["Migrations in supabase/migrations; RLS on every public table; SECURITY DEFINER functions with fixed search_path; idempotency keys; free plan: 500 MB DB, 2 active projects, pauses after ~1 week of inactivity."],
 ["Inspect existing schema first (read-only). Never touch unrelated projects.","Write migration file, test it on local Postgres (PGlite) before applying to any remote project.","Wrap multi-row financial writes in one function/transaction.","Index every FK and filter column; use (select auth.uid()) in policies."],
 ["service_role key only inside Edge Function env, never in clients or Shortcuts.","REVOKE execute on internal functions from anon/authenticated."],
 ["Forgetting RLS on new tables.","Granting table-wide SELECT that exposes token_hash.","Applying migrations to a shared project without consent."],
 ["RLS cross-user tests pass","Unbalanced ledger rejected","Advisors (security/perf) clean after apply","Rollback noted"],
 ["https://supabase.com/docs","https://www.postgresql.org/docs/"]),
("financial-accounting-engine","Financial Accounting Engine","Use for any balance, transfer, refund, currency, or ledger logic.",
 ["Double-entry: every transaction posts entries that sum to zero; balances derive from the ledger; money is integer minor units; transfers are not income/expense; credit-card limit is not cash."],
 ["Post to ledger only when validated; pending items never change balances.","Reversal = new opposite posting, never UPDATE/DELETE (postings are append-only).","Multi-currency: store original amount, currency, rate and reporting amount; keep historical rates."],
 ["Audit every mutation path; no direct client writes to ledger tables."],
 ["Float arithmetic; counting debit card and its bank account twice; counting transfers as spending."],
 ["Sum(postings)=0 test","Balance derivable from ledger alone","Refund/transfer/credit-card cases tested"],
 ["https://www.postgresql.org/docs/"]),
("personal-finance-budgeting","Personal Finance and Budgeting","Use for budgets, safe-to-spend, goals, commitments, forecasts.",
 ["50/30/20, zero-based, envelope budgeting, safe-to-spend = liquid cash − unpaid commitments − protected savings − reserve, conservative with uncertain income."],
 ["Document every formula in docs/FINANCIAL-ENGINE.md with a worked example.","Do not double count commitments already paid in the cycle.","Virtual allocations never move real money."],
 ["No real transfers or payments are ever executed."],
 ["Treating expected freelance income as guaranteed; ignoring cycle boundaries."],
 ["Deterministic unit tests with fixed dates","Assumptions displayed in UI"],
 ["https://developer.apple.com/design/human-interface-guidelines/"]),
("rule-based-transaction-parsing","Intelligent Transaction Parsing Without AI","Use when changing the SMS parser, merchant dictionary, or categorisation.",
 ["Regex/rule parsing, Arabic+English normalisation, Arabic-Indic digits, currency detection, merchant alias dictionary, fuzzy matching (Levenshtein ≤1), confidence scoring, duplicate detection, human review."],
 ["Add a failing test case to tests/parser.test.ts first, then adjust rules.","Normalise → sanitise (mask card/IBAN/phone, strip balance) → parse → score.","Auto-validate only at confidence ≥ 0.8 with no blocking reasons; else review queue.","Idempotency = hash(device|received_at|sanitised text); near-duplicates within 120 s are flagged, not dropped."],
 ["Reject OTP/PIN/CVV before storing or logging anything.","Never persist raw SMS by default."],
 ["Greedy merchant capture swallowing card text; dropping legitimate repeat purchases as duplicates."],
 ["All parser tests green","New bank template has ≥3 synthetic cases","No real SMS in repo"],
 ["docs/SMS-PARSER-SPEC.md"]),
("free-financial-intelligence","Free Financial Intelligence","Use for insights, anomalies, recurring detection, forecast, health score.",
 ["Moving averages, month-over-month deltas, z-score/IQR anomalies, recurring detection by merchant+interval regularity, explainable scores."],
 ["Every insight carries: calculation, data, comparison period, assumptions, action, limitation.","Suppress insights below a minimum data threshold."],
 ["Insights are computed locally from the user's rows only."],
 ["Insights from <2 periods of data; opaque scores."],
 ["Insufficient-data cases tested","Formulas documented"],
 ["docs/FINANCIAL-ENGINE.md"]),
("optional-local-ai","Optional Local AI and Existing Subscriptions","Use for the Smart Assistant modes B and C.",
 ["Mode A deterministic assistant; Mode B manual export of a reviewed, aggregated prompt for ChatGPT/Claude; Mode C optional Ollama on localhost / WebLLM via WebGPU."],
 ["User reviews/edits exported context before sharing; aggregated by default.","AI never writes to financial records; numbers come from the engine."],
 ["Never store consumer account passwords, cookies or tokens; no unsupported automation of chat websites; no paid AI API fallback."],
 ["Assuming consumer subscriptions include API access; exposing Ollama publicly."],
 ["No network call to AI providers from app code","Export preview shown"],
 ["https://ollama.com/","https://webllm.mlc.ai/","https://help.openai.com/","https://support.claude.com/"]),
("fintech-ui-ux","Premium Fintech UI/UX","Use for any visual or interaction design.",
 ["Apple HIG, mobile-first, RTL/LTR, dark/light, bento layout, privacy mode, accessible charts, tokens: emerald/charcoal/warm white/mint/gold."],
 ["Define tokens once (docs/DESIGN-SYSTEM.md); no ad-hoc colours.","Design mobile and desktop layouts separately.","Every chart has a text/table alternative."],
 ["Privacy mode hides balances; notification previews hide amounts."],
 ["Decorative charts; low contrast; fixed left/right margins."],
 ["Contrast ≥ 4.5:1","RTL + LTR screenshots","Empty/loading/error states exist"],
 ["https://developer.apple.com/design/human-interface-guidelines/"]),
("security-privacy","Security and Privacy","Use for auth, tokens, RLS, CSP, storage, logging.",
 ["OWASP ASVS/API Top 10, RLS, token hashing, rate limiting, replay windows, CSP, data minimisation, audit logs."],
 ["Tokens: random, prefixed, hashed (sha256) server-side, revocable, scoped.","Reject OTPs; never store OTP/PIN/CVV/full card numbers/credentials.","Log outcome codes, never message bodies or amounts in error logs.","Public sign-ups disabled; single owner."],
 ["Secrets only in env/secret stores; .env.example has placeholders."],
 ["Trusting a user_id from the request; verbose errors; logging payloads."],
 ["Cross-user RLS tests pass","Unauthorized/revoked token tests pass","No secrets in git (scan)"],
 ["https://owasp.org/"]),
("testing-qa","Testing and Quality Assurance","Use when adding or running tests.",
 ["Vitest, React Testing Library, Playwright, PGlite for DB/RLS tests, parser regression corpus."],
 ["Run `npm test` and `npm run typecheck`; record real output in docs/TESTING.md.","Mutation sanity check: break the guard and confirm tests fail."],
 ["Tests use synthetic data only."],
 ["Claiming untested items passed; asserting on values the code computed itself."],
 ["All tests executed, results copied verbatim","Unexecuted tests listed as such"],
 ["https://vitest.dev/"]),
("free-deployment-maintenance","Free Deployment and Maintenance","Use for hosting, CI, migrations, backups.",
 ["Cloudflare Pages Free (500 builds/month, 20k files, unlimited bandwidth per its pricing page), GitHub private repo, manual backups, export portability."],
 ["Deploy only after security tests pass.","Env vars: only public Supabase URL/anon key in the frontend.","Manual JSON/SQL backup reminders; document restore."],
 ["Never add a payment method; no paid domain."],
 ["Putting service-role key into Pages env vars."],
 ["Build under limits","Rollback documented"],
 ["https://developers.cloudflare.com/pages/","https://docs.github.com/"]),
]
base=os.path.join(os.path.dirname(__file__),'..','.claude','skills')
for i,(slug,title,desc,know,proc,sec,mist,chk,refs) in enumerate(S,1):
    d=os.path.join(base,slug); os.makedirs(d,exist_ok=True)
    L=lambda xs:"\n".join(f"- {x}" for x in xs)
    open(os.path.join(d,'SKILL.md'),'w').write(f"""---
name: {slug}
description: {desc}
---
# Skill {i:02d} — {title}

## Required knowledge
{L(know)}

## Implementation procedure
{chr(10).join(f"{n}. {x}" for n,x in enumerate(proc,1))}

## Security requirements
{L(sec)}

## Common mistakes
{L(mist)}

## Validation checklist
{chr(10).join(f"- [ ] {x}" for x in chk)}

## Official references
{L(refs)}

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
""")
print(len(S),'skills')
