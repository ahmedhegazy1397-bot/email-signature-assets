---
name: fintech-ui-ux
description: Use for any visual or interaction design.
---
# Skill 11 — Premium Fintech UI/UX

## Required knowledge
- Apple HIG, mobile-first, RTL/LTR, dark/light, bento layout, privacy mode, accessible charts, tokens: emerald/charcoal/warm white/mint/gold.

## Implementation procedure
1. Define tokens once (docs/DESIGN-SYSTEM.md); no ad-hoc colours.
2. Design mobile and desktop layouts separately.
3. Every chart has a text/table alternative.

## Security requirements
- Privacy mode hides balances; notification previews hide amounts.

## Common mistakes
- Decorative charts; low contrast; fixed left/right margins.

## Validation checklist
- [ ] Contrast ≥ 4.5:1
- [ ] RTL + LTR screenshots
- [ ] Empty/loading/error states exist

## Official references
- https://developer.apple.com/design/human-interface-guidelines/

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
