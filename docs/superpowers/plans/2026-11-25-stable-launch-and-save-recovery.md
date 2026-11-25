# Stable Launcher and Save Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep one local game URL and let players recover saves stored under earlier development ports without deleting newer saves.

**Architecture:** The Windows launcher uses 127.0.0.1:5173 exclusively, reuses an existing instance of this game, and locates Node from PATH or the installed Codex runtime. A small same-project bridge page reads saves at old localhost ports and sends them to the canonical page; the player explicitly chooses which snapshot to restore, and the current snapshot is backed up first.

**Tech Stack:** PowerShell, Vite, TypeScript, HTML5 postMessage, LocalStorage, Node test runner and Chrome CDP browser smoke.

**Spec:** User report on 2026-11-25: saves appear to disappear after updates and double-clicking `启动游戏.cmd` does not open the game.

## Global Constraints

- Preserve the current three LocalStorage keys and the existing game logic.
- Do not silently overwrite any saved progress.
- Use a single stable origin for future local play; show an error if its port belongs to another app.
- Verify launcher operation without assuming Node is on the Explorer PATH.

## Review Focus

- An old Vite process already serves the same game at 5173: open it and do not start another port.
- A different app owns 5173: stop with a clear message, preserving the save origin.
- Browser is launched from Explorer without Codex's process PATH: find installed Node or explain the missing dependency.
- Old ports are unreachable or have no save: show this state without overwriting current progress.
- Multiple old saves exist: show their port and progress; import only the player's selection and preserve a backup.

---

### Task 1: Stable Windows launcher

**Files:** Modify `启动游戏.cmd`, create `scripts/start-game.ps1`, update `README.md`.

- [x] Reproduce the variable-port and PATH problems; verify port owners.
- [x] Add a fixed-port launcher with same-game reuse, Node fallback, browser opening and readable errors.
- [x] Test active-server reuse and cold start with a PATH lacking Node.

### Task 2: Recover old save origins

**Files:** Create `public/save-bridge.html`, `src/state/saveTransfer.ts`, `tests/saveTransfer.test.ts`; modify `src/main.ts`, styles, browser smoke.

- [x] Write failing tests for snapshot validation, preview and backup/restore.
- [x] Implement bridge with strict trusted-origin checks and a settings recovery panel.
- [x] Verify cross-port recovery in an isolated Chrome profile, then rerun existing game tests.

### Task 3: Final checks and report

**Files:** Update `PROJECT_STATUS.md`, `README.md`.

- [x] Run TypeScript check, production build and browser smoke at canonical URL.
- [x] Document which old URLs can still contain saves and how to recover them.
- [x] Commit a rollback point and confirm a clean working tree.
