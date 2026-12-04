# Apple Shortcuts setup (iPhone)

> **Status: UNVERIFIED on a real device.** A web search did not confirm the Message-trigger details in Apple's docs; items below are marked *documented/commonly reported* but you must confirm each on your iPhone using the test table. A website can never read your SMS inbox; only the automation on the phone sees the message that triggers it.

## Prerequisites
- A dedicated Supabase project with `supabase/migrations/*` applied and the `ingest` function deployed (deploy with **verify_jwt = false**; auth is the device token).
- In MIZAN (Phase 1 UI; until then via SQL as the owner): create a device → you get a token `mzn_…` **once**. Store it only in the Shortcut. Revoke any time.
- Endpoint: `https://<project-ref>.supabase.co/functions/v1/ingest`

## A. Automatic shortcut (Personal Automation)
1. Shortcuts → **Automation** → **+** → **Message**.
2. Sender: choose your bank's sender (an alphanumeric sender like a bank name may need to exist as a contact to be selectable — *unverified*). Message Contains: a word common to purchase SMS (e.g. `SAR` or `شراء`).
3. Select **Run Immediately** (turn off *Notify When Run*) — availability depends on iOS version *(unverified)*.
4. Actions:
   1. **If** `Shortcut Input` *contains* `OTP` **or** `رمز` **or** `code` → **Stop** (local OTP filter; the server also rejects).
   2. **Dictionary**: `message` = Shortcut Input (text), `received_at` = **Format Date** (Current Date, ISO 8601).
   3. **Get Contents of URL**: URL above · Method **POST** · Headers: `Authorization` = `Bearer mzn_…`, `Content-Type` = `application/json` · Request Body **JSON** = the dictionary.
   4. **Get Dictionary Value** `ok` from result. **If** not `true` → **Save File** (text of message + time) to `MIZAN/retry` and **Show Notification** "MIZAN: not saved — retry".
   5. Success: **Show Notification** "MIZAN ✔" (no amounts in notification text).
5. If the request fails with a network error, the Shortcut stops at step 3: the retry file is your recovery path (put step 4's save in an **Otherwise**/error branch; run the *Manual* shortcut later).

## B. Manual fallback shortcut
Create a shortcut enabled in the **Share Sheet** (accepts Text): same steps 4.2–4.5, with `received_at` = Current Date. Share/copy any bank SMS to it. The web app also accepts pasted SMS and manual entry (Phase 2 UI).

## C. Server responses you will see
| HTTP | `code` | Meaning |
|---|---|---|
| 201 | – | created (`status` validated / pending_review) |
| 200 | – | `duplicate:true` (safe retry) |
| 401 | unauthorized | missing/unknown/revoked token |
| 422 | rejected_otp / unparseable / account_unmapped | not stored; use manual entry |
| 429 / 5xx | rate_limited / storage_failure / service_unavailable | `retryable:true` → retry later |

## D. Real-device test checklist (you run these; record results in POC-VALIDATION.md)
| # | Test | Expected |
|---|---|---|
| T1 | Send yourself a synthetic text matching the filter | Automation fires |
| T2 | Phone unlocked vs locked | Record whether it runs while locked |
| T3 | Run Immediately | No confirmation prompt (or note the prompt) |
| T4 | Shortcut Input contains full message text | Yes/No |
| T5 | POST succeeds | HTTP 201, row appears as validated/pending |
| T6 | Resend same message | `duplicate:true` or distinct (different received_at) |
| T7 | Airplane mode, then run manual shortcut later | Retry file recovers it |
| T8 | OTP-like text | Nothing sent / server 422 |
| T9 | Revoke token in DB, resend | 401 |
Use **synthetic** messages only for tests.
