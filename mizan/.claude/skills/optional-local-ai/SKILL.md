---
name: optional-local-ai
description: Use for the Smart Assistant modes B and C.
---
# Skill 10 — Optional Local AI and Existing Subscriptions

## Required knowledge
- Mode A deterministic assistant; Mode B manual export of a reviewed, aggregated prompt for ChatGPT/Claude; Mode C optional Ollama on localhost / WebLLM via WebGPU.

## Implementation procedure
1. User reviews/edits exported context before sharing; aggregated by default.
2. AI never writes to financial records; numbers come from the engine.

## Security requirements
- Never store consumer account passwords, cookies or tokens; no unsupported automation of chat websites; no paid AI API fallback.

## Common mistakes
- Assuming consumer subscriptions include API access; exposing Ollama publicly.

## Validation checklist
- [ ] No network call to AI providers from app code
- [ ] Export preview shown

## Official references
- https://ollama.com/
- https://webllm.mlc.ai/
- https://help.openai.com/
- https://support.claude.com/

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
