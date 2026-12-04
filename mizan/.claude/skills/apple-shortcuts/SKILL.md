---
name: apple-shortcuts
description: Use when designing or documenting the iPhone SMS/Apple Pay ingestion Shortcuts.
---
# Skill 03 — Apple Shortcuts Automation

## Required knowledge
- Personal Automations (Message trigger with sender / contains filters, Run Immediately option), Shortcut Input from message, Get Contents of URL (POST JSON), Get Dictionary Value, error handling via If/Otherwise, Share Sheet fallback shortcut.
- A website can NOT read the SMS inbox; only a Shortcut on the phone can see an incoming message it is triggered by.

## Implementation procedure
1. Automation: When I get a message → filter sender/contains → Run Immediately, Notify off.
2. Locally reject OTP/verification text (If message contains OTP/رمز) before any network call.
3. POST {message, received_at, client_id?} with Authorization: Bearer <device token>.
4. Show result notification; on failure save to a Note/File 'MIZAN retry' and offer the manual shortcut.
5. Keep a manual fallback shortcut (paste/Share Sheet).

## Security requirements
- Never put the Supabase service-role key in a Shortcut.
- Token is limited-scope and revocable; if the phone is lost, revoke it in Settings.

## Common mistakes
- Claiming real-device behaviour that was not tested.
- Sending OTP messages.
- Assuming the automation runs while locked without testing on the target iOS version.

## Validation checklist
- [ ] Each capability labelled documented / simulated / device-verified / unknown in docs/POC-VALIDATION.md
- [ ] OTP filtered locally and server-side
- [ ] Failure path tested

## Official references
- https://support.apple.com/guide/shortcuts/welcome/ios

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
