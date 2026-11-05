# Tailwind CSS + shadcn/ui in the Study Desk

## What changed
- The hand-written 470-line `<style>` block in `practice/quiz.template.html` is gone. Styling lives in `tailwind/input.css` (Tailwind v4) and is compiled to `tailwind/out.css`, which `practice/build-quiz.mjs` inlines into `quiz.html`. The CSP, offline use and the single-file shape are unchanged (no CDN, no runtime JIT).
- Tokens use shadcn/ui names: `background`, `foreground`, `card`, `secondary`, `muted`, `muted-foreground`, `primary`, `primary-foreground`, `destructive`, `border`, `input` (the stronger 3:1 control border), `ring`. The app adds `success`, `warning` and `subtle-foreground` (shadcn has no equivalents). Values are identical to the verified redesign, in both themes.
- Components are `@apply` recipes (`.btn`, `.badge`, `.panel`, `.chip`, `.field`, `.option`, `.feedback`, `.progress`, dialogs, details) built from Tailwind utilities. Class names are unchanged, so the JS and the 200 tests did not move.
- The ~170 static inline `style="margin-top:16px"`-type attributes are now utility classes (`mt-4`). Only values computed at render time (progress widths, `calc(... * var(--ts))`) stay inline.

## Can we use shadcn/ui components?
Not directly. Every shadcn component is a React component built on Radix/Base UI, `class-variance-authority` and `cn()`; for example `npx shadcn@latest view @shadcn/button` depends on `radix-ui`. This app is vanilla JS in one HTML file with a `default-src 'none'` CSP, so adopting them would mean adding React, a bundler and about a megabyte of runtime for no user-visible gain. What does transfer, and was adopted:

| shadcn | Study Desk |
|---|---|
| Design tokens / CSS variables | same names in `input.css` |
| Button (default, secondary, outline, ghost, destructive, sm) | `.btn`, `.btn.primary`, `.ghost`, `.danger`, `.sm` |
| Badge | `.badge` + `accent/good/warn/bad` |
| Card | `.panel` |
| Alert | `.callout`, `.status`, `.feedback` |
| Progress | `.progress` |
| Input / Textarea / Label | `.field`, `.notewrap textarea`, `.fieldlabel` |
| Toggle (group) | `.chip` / `.chip.active` |
| Dialog | native `<dialog>` + `.dlg` |
| Accordion / Collapsible | native `<details>` |

Native `<dialog>` and `<details>` already supply the focus, keyboard and ARIA behaviour Radix provides, so they were kept.

## Building
`cd tailwind && npm install` once, then `node practice/build-quiz.mjs` (it runs `tailwind/build.mjs`). The repo path contains `#`, which breaks Tailwind's resolver, so `build.mjs` maps a temporary `Q:` drive with `subst` on Windows. Without `tailwind/node_modules` the build skips the CSS step and inlines the committed `out.css` (stale if `input.css` changed), so a built `quiz.html` can be produced and deployed without installing anything.
