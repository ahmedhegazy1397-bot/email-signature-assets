---
name: pwa
description: Use when touching manifest, service worker, caching, install flow, safe areas, or iOS behaviour.
---
# Skill 02 — Progressive Web Applications

## Required knowledge
- Web App Manifest, service workers, HTTPS, iOS Add to Home Screen, standalone mode, safe-area insets, IndexedDB limits (iOS may evict storage), Web Push on iOS 16.4+ only for installed home-screen apps.

## Implementation procedure
1. Manifest: name, short_name, icons (180 apple-touch-icon, 192, 512 maskable), display=standalone, theme/background colour.
2. Service worker caches the app SHELL only (hashed assets); network-first for navigation; NEVER cache API responses or tokens.
3. Update flow: prompt user to reload when a new SW is waiting.
4. Use env(safe-area-inset-*) and viewport-fit=cover.

## Security requirements
- Do not cache Authorization-bearing requests.
- Clear local financial caches on logout.

## Common mistakes
- Assuming native iOS APIs (Face ID, SMS read, background sync) exist.
- Relying on SW for background execution on iOS.
- Forgetting apple-touch-icon.

## Validation checklist
- [ ] Lighthouse PWA installable
- [ ] Offline shell loads
- [ ] Update prompt works
- [ ] Safe areas respected on notch devices
- [ ] Real-device iPhone install test recorded

## Official references
- https://web.dev/learn/pwa/
- https://developer.mozilla.org/docs/Web/Progressive_web_apps

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
