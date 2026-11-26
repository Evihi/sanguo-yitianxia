# GitHub Pages Fallback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a free GitHub Pages fallback URL without changing Vercel gameplay or saves.

**Architecture:** Build Pages with Vite base `/sanguo-yitianxia/`, keep Vercel base `./`, and resolve JSON media paths against the active base. GitHub Actions publishes the static `dist/` artifact.

**Tech Stack:** Vite 7, TypeScript, Phaser 3, pnpm, GitHub Actions, GitHub Pages.

**Spec:** `docs/github-pages-fallback-design.md`

## Global Constraints

- Keep all existing game features, 12 heroes, 12 stages, and LocalStorage keys.
- Preserve existing Vercel URL and build behavior.
- Do not claim mobile access until tested on a real phone.

## Review Focus

- Portraits, enemies, backgrounds, and audio must resolve under the Pages project path.
- CSS landscape background must resolve under both hosting paths.
- Vercel root deployment must still load assets.
- Pages workflow must build only committed source and publish `dist/`.
- Existing saves remain origin-specific and import/export still works.

### Task 1: Resolve media paths

**Files:** Create `src/game/assetUrl.ts`, `tests/assetUrl.test.ts`; modify `src/game/art.ts`, `src/game/audio.ts`, `src/main.ts`, `src/style.css`, `src/game/phase5.css`.

- [x] Write tests for root, relative, and Pages base paths; run to observe failure.
- [x] Add path resolver and use it for image, sound, scene, and landscape URLs.
- [x] Run targeted tests and inspect both builds for root-only media paths.

### Task 2: Build and publish Pages

**Files:** Modify `vite.config.ts`, `package.json`; create `.github/workflows/deploy-pages.yml`.

- [x] Build in Pages mode at `/sanguo-yitianxia/` and verify emitted HTML asset URLs.
- [x] Add Pages build script and deployment workflow with read, Pages, and ID token permissions.
- [x] Run all tests, Vercel build, and Pages build; test Pages path in a local browser.

### Task 3: Report and handoff

**Files:** Modify `PROJECT_STATUS.md`, `README.md`, `docs/deployment-guide.md`.

- [x] Record DNS evidence, fallback build status, and real-device limitations.
- [ ] Commit the tested changes; push if authenticated Git is available, otherwise provide the single GitHub Desktop action.
- [ ] After Pages source is enabled and deployed, verify the real URL before reporting it as playable.
