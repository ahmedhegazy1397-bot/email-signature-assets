# MIZAN | ميزان
Personal finance PWA (zero additional cost). **Current state: Phase 0 proof of concept** — see docs/PROJECT-STATUS.md.
```
npm install && npm test && npm run typecheck
open preview/index.html   # local parser preview (synthetic messages only)
```
Rebuild preview bundle: `npx esbuild preview/entry.ts --bundle --format=iife --minify --outfile=preview/parser.bundle.js`
