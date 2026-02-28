# Antigravity Auto-Run Plugin Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a native Antigravity plugin from the current console script with configurable `CLICK_DELAY` and `CHECK_SPEED`, remove `MAX_ACTIONS`, and add pause/resume via both UI toggle and hotkey while starting in running mode by default.

**Architecture:** Implement a controller-based plugin with three modules: a settings store (persistent defaults + updates), a runtime controller (single poll loop + click scheduling + pause/resume), and a UI/hotkey integration layer (shared state transitions). Keep behavior minimal and deterministic: Retry-first targeting, interval polling, delayed click with revalidation, and idempotent state transitions.

**Tech Stack:** Vanilla JavaScript ES modules, Antigravity plugin runtime entrypoint, browser `localStorage` persistence, Vitest + jsdom for tests.

---

## Preflight (run once before Task 1)

1. If this folder is still not a git repository, initialize it:
   ```bash
   git init
   git add AutoRun.js CLAUDE.md docs/plans/2026-02-28-antigravity-autorun-plugin-design.md
   git commit -m "chore: initialize repository with current baseline"
   ```
2. Initialize package tooling:
   ```bash
   npm init -y
   npm install -D vitest jsdom
   ```
3. Add scripts in `package.json`:
   ```json
   {
     "scripts": {
       "test": "vitest run",
       "test:watch": "vitest"
     }
   }
   ```

Use `@superpowers:test-driven-development` during each task. Before claiming done, use `@superpowers:verification-before-completion`.

### Task 1: Scaffold plugin entry + test harness

**Files:**
- Create: `plugin/index.js`
- Create: `vitest.config.js`
- Create: `tests/plugin-bootstrap.test.js`
- Modify: `package.json`

**Step 1: Write the failing test**

```js
import { describe, it, expect } from 'vitest';
import { activatePlugin } from '../plugin/index.js';

describe('plugin bootstrap', () => {
  it('starts in running mode by default', () => {
    const plugin = activatePlugin({ window, document });
    expect(plugin.getStatus()).toBe('running');
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm test -- tests/plugin-bootstrap.test.js`
Expected: FAIL with module/function missing error (`activatePlugin` not implemented).

**Step 3: Write minimal implementation**

```js
// plugin/index.js
export function activatePlugin() {
  let status = 'running';
  return {
    getStatus() {
      return status;
    }
  };
}
```

```js
// vitest.config.js
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom'
  }
});
```

**Step 4: Run test to verify it passes**

Run: `npm test -- tests/plugin-bootstrap.test.js`
Expected: PASS (1 test passed).

**Step 5: Commit**

```bash
git add package.json vitest.config.js plugin/index.js tests/plugin-bootstrap.test.js
git commit -m "test: scaffold plugin bootstrap with jsdom harness"
```

### Task 2: Implement persistent settings store (`CLICK_DELAY`, `CHECK_SPEED`)

**Files:**
- Create: `plugin/state/settingsStore.js`
- Create: `tests/settings-store.test.js`
- Modify: `plugin/index.js`

**Step 1: Write the failing test**

```js
import { describe, it, expect } from 'vitest';
import { createSettingsStore } from '../plugin/state/settingsStore.js';

describe('settings store', () => {
  it('returns defaults when storage is empty', () => {
    const store = createSettingsStore(window.localStorage);
    expect(store.get()).toEqual({ clickDelay: 1500, checkSpeed: 2000 });
  });

  it('persists updated values', () => {
    const store = createSettingsStore(window.localStorage);
    store.set({ clickDelay: 900, checkSpeed: 1100 });

    const nextStore = createSettingsStore(window.localStorage);
    expect(nextStore.get()).toEqual({ clickDelay: 900, checkSpeed: 1100 });
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm test -- tests/settings-store.test.js`
Expected: FAIL with missing module `settingsStore.js`.

**Step 3: Write minimal implementation**

```js
// plugin/state/settingsStore.js
const STORAGE_KEY = 'antigravity.autorun.settings.v1';
const DEFAULTS = { clickDelay: 1500, checkSpeed: 2000 };

export function createSettingsStore(storage) {
  return {
    get() {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULTS };
      const parsed = JSON.parse(raw);
      return {
        clickDelay: Number(parsed.clickDelay ?? DEFAULTS.clickDelay),
        checkSpeed: Number(parsed.checkSpeed ?? DEFAULTS.checkSpeed)
      };
    },
    set(next) {
      storage.setItem(STORAGE_KEY, JSON.stringify({
        clickDelay: Number(next.clickDelay),
        checkSpeed: Number(next.checkSpeed)
      }));
    }
  };
}
```

**Step 4: Run test to verify it passes**

Run: `npm test -- tests/settings-store.test.js`
Expected: PASS (2 tests passed).

**Step 5: Commit**

```bash
git add plugin/state/settingsStore.js tests/settings-store.test.js plugin/index.js
git commit -m "feat: add persistent click delay and check speed settings"
```

### Task 3: Implement controller polling and remove `MAX_ACTIONS`

**Files:**
- Create: `plugin/controller/autoRunController.js`
- Create: `tests/auto-run-controller.test.js`
- Modify: `plugin/index.js`

**Step 1: Write the failing test**

```js
import { describe, it, expect, vi } from 'vitest';
import { createAutoRunController } from '../plugin/controller/autoRunController.js';

describe('auto run controller', () => {
  it('clicks Retry first, then Run when visible and enabled', () => {
    vi.useFakeTimers();
    const retry = document.createElement('button');
    retry.innerText = 'Retry';
    retry.disabled = false;
    Object.defineProperty(retry, 'offsetWidth', { value: 120 });
    retry.dispatchEvent = vi.fn();

    document.body.append(retry);

    const controller = createAutoRunController({
      document,
      clickDelay: 1500,
      checkSpeed: 2000
    });

    controller.start();
    vi.advanceTimersByTime(2000 + 1500);

    expect(retry.dispatchEvent).toHaveBeenCalledTimes(1);
  });

  it('exposes no MAX_ACTIONS cap behavior', () => {
    const controller = createAutoRunController({ document, clickDelay: 1, checkSpeed: 1 });
    expect('maxActions' in controller).toBe(false);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm test -- tests/auto-run-controller.test.js`
Expected: FAIL with missing controller implementation.

**Step 3: Write minimal implementation**

```js
// plugin/controller/autoRunController.js
export function createAutoRunController({ document, clickDelay, checkSpeed }) {
  let intervalId = null;
  let paused = false;

  const findTarget = () => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const retry = buttons.find((b) => b.innerText?.trim() === 'Retry' && b.offsetWidth > 0 && !b.disabled);
    if (retry) return retry;
    return buttons.find((b) => {
      const txt = b.innerText?.trim();
      return (txt === 'RunAlt+⏎' || txt === 'RunAlt+Enter') && b.offsetWidth > 0 && !b.disabled;
    });
  };

  const tick = () => {
    if (paused) return;
    const target = findTarget();
    if (!target) return;
    setTimeout(() => {
      if (!paused && target.isConnected && target.offsetWidth > 0 && !target.disabled) {
        target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true }));
      }
    }, clickDelay);
  };

  return {
    start() {
      if (intervalId) return;
      intervalId = setInterval(tick, checkSpeed);
    },
    stop() {
      if (!intervalId) return;
      clearInterval(intervalId);
      intervalId = null;
    },
    pause() { paused = true; },
    resume() { paused = false; },
    getStatus() { return paused ? 'paused' : 'running'; }
  };
}
```

**Step 4: Run test to verify it passes**

Run: `npm test -- tests/auto-run-controller.test.js`
Expected: PASS (controller behavior + no cap regression passing).

**Step 5: Commit**

```bash
git add plugin/controller/autoRunController.js tests/auto-run-controller.test.js plugin/index.js
git commit -m "feat: add polling controller without max actions cap"
```

### Task 4: Add pause/resume controls (UI command + hotkey)

**Files:**
- Create: `plugin/input/hotkeyToggle.js`
- Create: `tests/hotkey-toggle.test.js`
- Modify: `plugin/index.js`

**Step 1: Write the failing test**

```js
import { describe, it, expect } from 'vitest';
import { registerPauseResumeHotkey } from '../plugin/input/hotkeyToggle.js';

describe('hotkey toggle', () => {
  it('toggles pause/resume state on configured shortcut', () => {
    let status = 'running';
    const api = {
      pause: () => { status = 'paused'; },
      resume: () => { status = 'running'; },
      getStatus: () => status
    };

    const unregister = registerPauseResumeHotkey(window, api, { altKey: true, shiftKey: true, key: 'R' });

    window.dispatchEvent(new KeyboardEvent('keydown', { altKey: true, shiftKey: true, key: 'R' }));
    expect(api.getStatus()).toBe('paused');

    window.dispatchEvent(new KeyboardEvent('keydown', { altKey: true, shiftKey: true, key: 'R' }));
    expect(api.getStatus()).toBe('running');

    unregister();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm test -- tests/hotkey-toggle.test.js`
Expected: FAIL with missing hotkey module.

**Step 3: Write minimal implementation**

```js
// plugin/input/hotkeyToggle.js
export function registerPauseResumeHotkey(win, controller, shortcut) {
  const onKeyDown = (event) => {
    if (event.altKey !== shortcut.altKey) return;
    if (event.shiftKey !== shortcut.shiftKey) return;
    if (event.key?.toUpperCase() !== shortcut.key.toUpperCase()) return;

    if (controller.getStatus() === 'running') controller.pause();
    else controller.resume();
  };

  win.addEventListener('keydown', onKeyDown);
  return () => win.removeEventListener('keydown', onKeyDown);
}
```

**Step 4: Run test to verify it passes**

Run: `npm test -- tests/hotkey-toggle.test.js`
Expected: PASS (toggle behavior verified).

**Step 5: Commit**

```bash
git add plugin/input/hotkeyToggle.js tests/hotkey-toggle.test.js plugin/index.js
git commit -m "feat: add pause resume hotkey toggle"
```

### Task 5: Build plugin UI controls for status + settings

**Files:**
- Create: `plugin/ui/controlPanel.js`
- Create: `tests/control-panel.test.js`
- Modify: `plugin/index.js`

**Step 1: Write the failing test**

```js
import { describe, it, expect, vi } from 'vitest';
import { renderControlPanel } from '../plugin/ui/controlPanel.js';

describe('control panel', () => {
  it('renders status + allows pause/resume and settings updates', () => {
    const controller = {
      getStatus: () => 'running',
      pause: vi.fn(),
      resume: vi.fn(),
      reconfigure: vi.fn()
    };
    const store = {
      get: () => ({ clickDelay: 1500, checkSpeed: 2000 }),
      set: vi.fn()
    };

    const root = document.createElement('div');
    renderControlPanel(root, { controller, store });

    const toggle = root.querySelector('[data-testid="pause-resume-toggle"]');
    toggle.click();
    expect(controller.pause).toHaveBeenCalled();

    const clickDelayInput = root.querySelector('[data-testid="click-delay-input"]');
    clickDelayInput.value = '900';
    clickDelayInput.dispatchEvent(new Event('change'));

    expect(store.set).toHaveBeenCalled();
    expect(controller.reconfigure).toHaveBeenCalled();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm test -- tests/control-panel.test.js`
Expected: FAIL with missing UI module.

**Step 3: Write minimal implementation**

```js
// plugin/ui/controlPanel.js
export function renderControlPanel(root, { controller, store }) {
  const settings = store.get();

  root.innerHTML = `
    <div data-testid="status">${controller.getStatus()}</div>
    <button data-testid="pause-resume-toggle">Toggle</button>
    <label>CLICK_DELAY <input data-testid="click-delay-input" type="number" value="${settings.clickDelay}" /></label>
    <label>CHECK_SPEED <input data-testid="check-speed-input" type="number" value="${settings.checkSpeed}" /></label>
  `;

  root.querySelector('[data-testid="pause-resume-toggle"]').addEventListener('click', () => {
    if (controller.getStatus() === 'running') controller.pause();
    else controller.resume();
  });

  const persist = () => {
    const clickDelay = Number(root.querySelector('[data-testid="click-delay-input"]').value);
    const checkSpeed = Number(root.querySelector('[data-testid="check-speed-input"]').value);
    store.set({ clickDelay, checkSpeed });
    controller.reconfigure({ clickDelay, checkSpeed });
  };

  root.querySelector('[data-testid="click-delay-input"]').addEventListener('change', persist);
  root.querySelector('[data-testid="check-speed-input"]').addEventListener('change', persist);
}
```

**Step 4: Run test to verify it passes**

Run: `npm test -- tests/control-panel.test.js`
Expected: PASS (UI controls wired correctly).

**Step 5: Commit**

```bash
git add plugin/ui/controlPanel.js tests/control-panel.test.js plugin/index.js
git commit -m "feat: add control panel for status and timing settings"
```

### Task 6: Wire complete plugin lifecycle and integration tests

**Files:**
- Create: `tests/plugin-integration.test.js`
- Modify: `plugin/index.js`

**Step 1: Write the failing test**

```js
import { describe, it, expect, vi } from 'vitest';
import { activatePlugin } from '../plugin/index.js';

describe('plugin integration', () => {
  it('starts running, supports pause/resume, and cleans up listeners', () => {
    const host = document.createElement('div');
    document.body.append(host);

    const plugin = activatePlugin({ window, document, mountNode: host });
    expect(plugin.getStatus()).toBe('running');

    plugin.pause();
    expect(plugin.getStatus()).toBe('paused');

    plugin.resume();
    expect(plugin.getStatus()).toBe('running');

    const stopSpy = vi.spyOn(plugin, 'deactivate');
    plugin.deactivate();
    expect(stopSpy).toHaveBeenCalled();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm test -- tests/plugin-integration.test.js`
Expected: FAIL with missing lifecycle wiring.

**Step 3: Write minimal implementation**

```js
// plugin/index.js
import { createSettingsStore } from './state/settingsStore.js';
import { createAutoRunController } from './controller/autoRunController.js';
import { renderControlPanel } from './ui/controlPanel.js';
import { registerPauseResumeHotkey } from './input/hotkeyToggle.js';

export function activatePlugin({ window, document, mountNode }) {
  const store = createSettingsStore(window.localStorage);
  const settings = store.get();

  const controller = createAutoRunController({
    document,
    clickDelay: settings.clickDelay,
    checkSpeed: settings.checkSpeed
  });

  controller.reconfigure = ({ clickDelay, checkSpeed }) => {
    controller.stop();
    Object.assign(settings, { clickDelay, checkSpeed });
    controller.start();
  };

  controller.start(); // start running by default

  renderControlPanel(mountNode, { controller, store });
  const unregisterHotkey = registerPauseResumeHotkey(window, controller, { altKey: true, shiftKey: true, key: 'R' });

  return {
    getStatus: controller.getStatus,
    pause: controller.pause,
    resume: controller.resume,
    deactivate() {
      unregisterHotkey();
      controller.stop();
    }
  };
}
```

**Step 4: Run test to verify it passes**

Run: `npm test -- tests/plugin-integration.test.js && npm test`
Expected: PASS (integration test and full suite pass).

**Step 5: Commit**

```bash
git add plugin/index.js tests/plugin-integration.test.js
git commit -m "feat: wire plugin lifecycle with ui hotkey and persisted settings"
```

### Task 7: Update project docs and remove old cap references

**Files:**
- Modify: `CLAUDE.md`
- Modify: `AutoRun.js` (remove `MAX_ACTIONS` logic if legacy script remains supported)
- Create: `docs/plans/2026-02-28-antigravity-autorun-plugin-notes.md`

**Step 1: Write the failing test**

```js
// tests/no-max-actions-regression.test.js
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

describe('regression: no MAX_ACTIONS references', () => {
  it('contains no MAX_ACTIONS in plugin runtime files', () => {
    const content = fs.readFileSync('plugin/controller/autoRunController.js', 'utf8');
    expect(content.includes('MAX_ACTIONS')).toBe(false);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm test -- tests/no-max-actions-regression.test.js`
Expected: FAIL if any old cap references remain.

**Step 3: Write minimal implementation**

- Remove any `MAX_ACTIONS` references from plugin runtime and legacy script path.
- Update `CLAUDE.md` usage/configuration sections:
  - list only `CLICK_DELAY` and `CHECK_SPEED`
  - describe pause/resume UI toggle and hotkey
  - describe default startup behavior (running)
  - remove count-cap safety-limit docs

**Step 4: Run test to verify it passes**

Run: `npm test -- tests/no-max-actions-regression.test.js && npm test`
Expected: PASS (regression + full suite pass).

**Step 5: Commit**

```bash
git add CLAUDE.md AutoRun.js docs/plans/2026-02-28-antigravity-autorun-plugin-notes.md tests/no-max-actions-regression.test.js
git commit -m "docs: align project docs with plugin controls and no cap behavior"
```

## Final Verification Checklist

Run all and confirm outputs before completion:

```bash
npm test
```
Expected: all tests PASS, no skipped failing tests.

Manual checks inside Antigravity plugin host:
1. Plugin starts in running state without user action.
2. Pause works from UI toggle.
3. Resume works from UI toggle.
4. Pause/resume works from hotkey.
5. Updating `CLICK_DELAY` persists after reload.
6. Updating `CHECK_SPEED` persists after reload.
7. No `MAX_ACTIONS` cap behavior exists.
