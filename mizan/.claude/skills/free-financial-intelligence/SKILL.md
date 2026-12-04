---
name: free-financial-intelligence
description: Use for insights, anomalies, recurring detection, forecast, health score.
---
# Skill 09 — Free Financial Intelligence

## Required knowledge
- Moving averages, month-over-month deltas, z-score/IQR anomalies, recurring detection by merchant+interval regularity, explainable scores.

## Implementation procedure
1. Every insight carries: calculation, data, comparison period, assumptions, action, limitation.
2. Suppress insights below a minimum data threshold.

## Security requirements
- Insights are computed locally from the user's rows only.

## Common mistakes
- Insights from <2 periods of data; opaque scores.

## Validation checklist
- [ ] Insufficient-data cases tested
- [ ] Formulas documented

## Official references
- docs/FINANCIAL-ENGINE.md

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
