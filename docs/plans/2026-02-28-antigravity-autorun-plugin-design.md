# Antigravity Auto-Run Plugin Design

Date: 2026-02-28
Status: Approved

## Goal
Convert the existing working console script into a native Antigravity plugin with:
- configurable timing parameters
- removed MAX_ACTIONS behavior
- pause/resume controls

## Confirmed Requirements
- Plugin format: Native Antigravity plugin
- Control model: Both UI toggle and hotkey for pause/resume
- Startup behavior: Start running automatically
- Settings persistence: Remember CLICK_DELAY and CHECK_SPEED across sessions
- Remove: MAX_ACTIONS functionality entirely

## Approach Options Considered

### 1) Minimal wrapper plugin
Wrap existing script in plugin lifecycle and add controls.
- Pros: fastest, low migration risk
- Cons: less maintainable as features grow

### 2) Controller-based plugin (Recommended)
Add a small controller/service layer for state, polling lifecycle, and actions.
- Pros: clean separation, easier testing, maintainable
- Cons: slightly more setup than wrapper

### 3) Event-driven observer model
Use DOM observers to reduce polling.
- Pros: potentially more efficient
- Cons: higher complexity and fragility for current needs

## Recommended Design
Use a controller-based plugin with three parts:

1. Settings Store
   - Persist CLICK_DELAY and CHECK_SPEED.
   - Expose read/write API for plugin UI.

2. Run Controller
   - Own polling timer lifecycle.
   - Track running vs paused state.
   - On each interval, locate eligible Retry/Run target.
   - Apply CLICK_DELAY before dispatching click.
   - Exclude any MAX_ACTIONS counter or cap logic.

3. Plugin UI + Hotkey
   - Toggle control for Pause/Resume.
   - Inputs for CLICK_DELAY and CHECK_SPEED.
   - Hotkey bound to same pause/resume action.
   - Status indicator: Running / Paused.

## Data Flow
1. Plugin initializes and loads persisted settings.
2. Plugin starts in running mode by default.
3. Poll loop executes every CHECK_SPEED.
4. For each cycle:
   - collect visible/enabled buttons
   - choose Retry if available, otherwise Run
5. If target exists, wait CLICK_DELAY and re-validate target.
6. Dispatch click event when still valid.
7. Pause via UI or hotkey stops/suspends polling.
8. Resume via UI or hotkey restarts polling using current settings.
9. Settings updates are persisted and take effect without reload.

## Error Handling
- Ensure a single controller instance (no duplicate intervals).
- Wrap cycle execution in try/catch to prevent hard-stop on one failure.
- Re-check target validity before dispatch.
- Surface selector mismatch as non-blocking warning/status.
- Make pause/resume idempotent.

## Testing Plan
- Startup: starts running by default.
- State controls: UI pause/resume and hotkey pause/resume.
- Interval safety: no duplicate loops after repeated toggles.
- Settings persistence: CLICK_DELAY and CHECK_SPEED persist across sessions.
- Behavioral: no clicks while paused.
- Regression: MAX_ACTIONS logic fully removed.

## Notes
Current workspace is not a git repository, so this design doc is written locally without commit. If git is initialized later, this file can be committed as-is.
